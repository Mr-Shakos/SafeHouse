"""Paged SafeHouse model packs for Blender and the Studio bridge.

The launcher installs one ordinary .sly3mod. The index stays small and shape
data is loaded independently. A PAL and a USA binding with identical surface
data share one file even when their original materials have different IDs.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
from pathlib import Path
import re
import struct
import tempfile
import zipfile

if __package__:
    from . import meshwire as wire
else:
    import meshwire as wire

require = wire.require
HEADER = struct.Struct('<8sIII12x')
MAGIC = b'SHMESH\2\0'
MAX_PAGES = 32768
MAX_PAGE = 6 << 20
SHORT = struct.Struct('<H')
COUNT = struct.Struct('<I')


FIBER = struct.Struct('<IHH3f3hH3hHfI')
MAX_FIBERS = 8192


def fiber_data(guides, width=0.052):
    """Hair roots in the authored close-up skin, ordered from sparse to dense.

    Each also addresses the native material via its original face and weights.
    Width is the full base width as a fraction of strand length.
    """
    import math
    def normal(x,y,z):
        n = math.hypot(x,y,z)
        require(0.99 <= n <= 1.01, 'invalid guide axis')
        return [round(32767*u/n) for u in (x,y,z)]
    result = {}
    require(0.005 <= width <= 0.25, 'invalid guide width')
    for count,g in enumerate(guides,1):
        require(count<=MAX_FIBERS, 'too many fibers per mesh')
        require(0<=g.slot<=65535 and 0<=g.face<1048576 and 0<=g.b<=65535-g.c<=65535 and
                0<=g.triangle<65536 and 1<=g.zone<=32 and 0<g.length<=64 and
                all(abs(x)<=16777216 for x in (g.x,g.y,g.z)), 'invalid fiber metadata')
        target = result.setdefault(g.slot,bytearray())
        target.extend(FIBER.pack(g.face,g.b,g.c,g.x,g.y,g.z,*normal(g.nx,g.ny,g.nz),g.zone,
                                 *normal(g.dx,g.dy,g.dz),round(65535*width),g.length,g.triangle))
    return {k:bytes(v) for k,v in result.items()}


def _validate_fibers(data, triangles):
    require(0<len(data)<=MAX_FIBERS*FIBER.size and len(data)%FIBER.size==0,
            'invalid fiber table length')
    for a in FIBER.iter_unpack(data):
        require(a[0]<1048576 and a[1]+a[2]<=65535 and
                all(abs(v)<=16777216 for v in a[3:6]) and
                all(0.98<=sum((x/32767)**2 for x in a[i:i+3])<=1.02 for i in (6,10)) and
                1<=a[9]<=32 and 327<=a[13]<=16384 and 0<a[14]<=64 and a[15]<triangles,
                'invalid fiber values')


def compact(data, coats=None):
    """Deduplicate identical whole corners. Splits on UVs, skin and normals survive."""
    result = bytearray()
    coats = dict(coats or {})
    position = 0
    fibers = 0
    size = wire.CORNER.size
    while position < len(data):
        require(position + wire.SECTION.size <= len(data), 'truncated section')
        slot, lo, hi, mode, triangles = wire.SECTION.unpack_from(data, position)
        require(0 < triangles <= 65536 and mode <= 1, 'invalid section')
        start = position + wire.SECTION.size
        end = start + 3 * triangles * size
        require(end <= len(data), 'truncated corners')
        lookup = {}
        ids = bytearray()
        for i in range(start, end, size):
            v = data[i:i+size]
            number = lookup.setdefault(v, len(lookup))
            if number >= 65536:
                break
            ids.extend(SHORT.pack(number))
        coat = coats.pop(slot,None) if lo==hi==4 else None
        if coat is not None:
            mode |= 4
        if len(lookup) <= 65536 and COUNT.size + len(lookup)*size + len(ids) < end-start:
            result.extend(wire.SECTION.pack(slot, lo, hi, mode | 2, triangles))
            result.extend(COUNT.pack(len(lookup)))
            result.extend(b''.join(lookup))
            result.extend(ids)
        else:
            result.extend(wire.SECTION.pack(slot,lo,hi,mode,triangles))
            result.extend(data[start:end])
        if coat is not None:
            _validate_fibers(coat,triangles)
            count = len(coat)//FIBER.size
            fibers += count
            require(fibers<=MAX_FIBERS,'too many fibers per mesh')
            result.extend(COUNT.pack(count))
            result.extend(coat)
        position = end
    require(not coats,'no matching cinematic surface for hair')
    require(0 < len(result) <= MAX_PAGE, 'invalid model page size')
    return bytes(result)


def expand(data, coats=None):
    """Lossless inverse for the authoring & regression checks, one page at a time."""
    require(0 < len(data) <= MAX_PAGE, 'invalid page size')
    result = bytearray()
    cursor = total = total_fibers = 0
    size = wire.CORNER.size
    while cursor < len(data):
        require(cursor + wire.SECTION.size <= len(data), 'incomplete header')
        slot, lo, hi, mode, triangles = wire.SECTION.unpack_from(data, cursor)
        require(mode <= 7 and 0 < triangles <= 65536-total, 'invalid section')
        total += triangles
        cursor += wire.SECTION.size
        result.extend(wire.SECTION.pack(slot, lo, hi, mode & 1, triangles))
        if not (mode & 2):
            end = cursor + 3 * triangles * size
            require(end <= len(data), 'incomplete corners')
            result.extend(data[cursor:end])
            cursor = end
        else:
            require(cursor + COUNT.size <= len(data), 'incomplete dictionary size')
            n, = COUNT.unpack_from(data, cursor)
            require(3 <= n <= min(triangles * 3, 65536), 'invalid dictionary size')
            first = cursor + COUNT.size
            refs = first + size*n
            cursor = refs + triangles*3*SHORT.size
            require(cursor <= len(data), 'incomplete dictionary')
            used = 0
            for a,b,c in struct.iter_unpack('<HHH', memoryview(data)[refs:cursor]):
                require(a != b and a != c and b != c, 'degenerate triangle')
                for k in (a,b,c):
                    require(k <= used and k < n, 'invalid model index')
                    if k == used:
                        used += 1
                    offset = first + k*size
                    result.extend(data[offset:offset+size])
            require(used == n, 'unused corners')
        if mode & 4:
            require(lo==hi==4 and cursor+4<=len(data),'invalid coat header')
            count, = COUNT.unpack_from(data,cursor)
            total_fibers += count
            require(0<count and total_fibers<=MAX_FIBERS,'invalid fiber count')
            cursor += 4
            end = cursor + count*FIBER.size
            require(end<=len(data),'incomplete fibers')
            _validate_fibers(data[cursor:end],triangles)
            if coats is not None:
                require(slot not in coats,'duplicate coat')
                coats[slot] = data[cursor:end]
            cursor = end
    return bytes(result)


def _entry(z, name, data):
    info = zipfile.ZipInfo(name, (2000,1,1,0,0,0))
    info.create_system, info.external_attr = 3, 0o100644 << 16
    z.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)


def _pack(file, rules, *, version, pack_id, title, author, description, cinematic_mib=0, coats=None):
    coats = dict(coats or {})
    require(re.fullmatch('[a-z][a-z0-9-]{0,30}', pack_id), 'invalid package ID')
    require(re.fullmatch(r'(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}', version), 'invalid version')
    require(all(s and len(s.encode('utf-8')) <= 100 and '##' not in s and s.isprintable()
                for s in (title, author)), 'invalid title or author')
    rows = sorted(rules, key=lambda rule:rule.sha256)
    require(1 <= len(rows) <= 524288 and 0 <= cinematic_mib <= 65536, 'invalid count or budget')
    start = HEADER.size + wire.INDEX.size * len(rows)
    previous = '0'*64
    pages, digests = {}, {}
    root = f'ResourcePacks/{pack_id}/'
    index, body = bytearray(), bytearray()
    with zipfile.ZipFile(file, 'w', allowZip64=True) as z:
        for rule in rows:
            require(previous < rule.sha256, 'duplicate or invalid source')
            previous = rule.sha256
            # Reuse revision 1 checks for shape metadata, normals, topology and weights.
            wire.encode([rule])
            size = len(rule.surfaces)
            where = start+len(body) if size else 0
            if rule.method == 3:
                coat = coats.pop(rule.sha256,{})
                coat_id = tuple((slot, wire.sha(raw)) for slot,raw in sorted(coat.items()))
                key = (wire.sha(rule.surfaces), rule.low, rule.high,coat_id)
                if key not in pages:
                    require(len(pages) < MAX_PAGES, 'too many shape pages')
                    block = compact(rule.surfaces,coat)
                    readback = {}
                    require(expand(block,readback) == rule.surfaces and readback == coat,
                            'lossy model encoding')
                    number = len(pages) + 1
                    name = f'{root}Meshes/{number}.bin'
                    _entry(z, name, block)
                    pages[key] = number, len(block)
                    digests[name] = wire.sha(block)
                where, size = pages[key]
            else:
                require(start + len(body) + size <= wire.LIMIT, 'inline index too large')
                body.extend(rule.surfaces)
            index.extend(wire.INDEX.pack(bytes.fromhex(rule.sha256), rule.worlds, where, size,
                                         rule.regions, rule.method, rule.low, rule.high,
                                         rule.curvature, rule.bevel))
        require(not coats,'no matching model for coat')
        require(pages, 'no independent surfaces, use meshwire for an inline pack')
        geometry = HEADER.pack(MAGIC, len(rows), cinematic_mib, len(pages)) + index + body
        name = root + 'Meshes.bin'
        _entry(z, name, geometry)
        sums = {name:wire.sha(geometry), **digests}
        receipt = ''.join(f'{digest}  {path}\n' for path,digest in sums.items()).encode('ascii')
        mod = dict(format='safehouse-mod', format_version=1, game='sly3', regions=['Europe','USA'],
                   id=pack_id, name=title, author=author, version=version, description=description,
                   resource_pack=dict(format=3, meshes=len(rows), pages=len(pages),
                                      index_sha256=wire.sha(receipt)))
        manifest = json.dumps(mod, ensure_ascii=False, indent=2).encode('utf-8') + b'\n'
        require(len(manifest) <= 32768, 'manifest too large')
        _entry(z, 'mod.json', manifest)
        _entry(z, 'SHA256SUMS', receipt)
    with zipfile.ZipFile(file, 'r') as z:
        require(len(z.infolist()) == len(sums)+2 and z.read('mod.json') == manifest and
                z.read('SHA256SUMS') == receipt, 'manifest readback failed')
        for path, digest in sums.items():
            require(wire.sha(z.read(path)) == digest, 'model readback failed')
    return mod['resource_pack']


def archive(rules, **kw):
    """In-memory interface for small previews."""
    buf = io.BytesIO()
    _pack(buf, rules, **kw)
    return buf.getvalue()


def _hashfile(file):
    with open(file, 'rb') as src:
        sha = hashlib.sha256()
        for data in iter(lambda: src.read(1048576), b''):
            sha.update(data)
        return sha.hexdigest()


def write(path, rules, **kw):
    """Stream a large release to disk, read back and atomically replace on success."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=path.name+'.', dir=path.parent)
    try:
        with os.fdopen(fd, 'w+b') as out:
            info = _pack(out, rules, **kw)
            out.flush()
            os.fsync(out.fileno())
        digest = _hashfile(name)
        if not path.is_file() or _hashfile(path) != digest:
            os.replace(name, path)
        return {**info, 'sha256':digest, 'bytes':path.stat().st_size}
    finally:
        Path(name).unlink(missing_ok=True)
