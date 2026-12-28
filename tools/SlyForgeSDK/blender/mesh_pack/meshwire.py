"""SlyForge mesh pack v1. Deterministic output, no Blender dependency.
Keys are SHA256 of the installed loader's local mesh records. A mesh file
contains only rules and replacement surfaces. It cannot change the gameplay
geometry, skeleton or materials of the original object.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import struct
import tempfile
import zipfile

HEADER = struct.Struct("<8sII16x")
INDEX = struct.Struct("<32sQIIBBBBBB10x")
SECTION = struct.Struct("<HBBII")
CORNER = struct.Struct("<IHH3f3hH")
LIMIT = 48 << 20
MAGIC = b"SHMESH\1\0"

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def bary16(weights):
    """Largest remainder, stable on ties. Cumulative weight is always 65535."""
    w = tuple(float(v) for v in weights)
    require(len(w)==3 and min(w)>=-1e-6 and abs(sum(w)-1)<1e-5, "invalid interpolation")
    w = tuple(max(0.,v) for v in w)
    exact = [v*65535/sum(w) for v in w]
    codes = list(map(int,exact))
    for j in sorted(range(3),key=lambda j: codes[j]-exact[j])[:65535-sum(codes)]:
        codes[j] += 1
    require(sum(codes)==65535, "invalid fixed-point conversion")
    return codes

def encode_triangle(corners, source_count):
    require(len(corners)==3,"triangle required")
    out = bytearray()
    for pos, normal, face, weights in corners:
        require(len(pos)==3 and all(abs(v)<=16777216 for v in pos),"invalid position")
        require(len(normal)==3 and abs(math.hypot(*normal)-1)<.001,"normal must be normalized")
        require(0<=face<min(source_count,1048576),"source triangle outside material slot")
        _, b, c = bary16(weights)
        out.extend(CORNER.pack(face,b,c,*pos,*(round(float(v)*32767) for v in normal),0))
    p,q,r = [struct.unpack_from('<3f',out,i*CORNER.size+8) for i in range(3)]
    u,v = [tuple(x-y for x,y in zip(k,p)) for k in (q,r)]
    area = math.hypot(*(u[i]*v[(i+1)%3]-v[i]*u[(i+1)%3] for i in range(3)))
    require(area>1e-9,"degenerate replacement triangle")
    return out

def encode_sections(parts, sections):
    """sections maps (source slot, first level, last level, replace) to triangles."""
    out = bytearray()
    prev_slot, prev_high, total = -1, 0, 0
    for (slot,low,high,replace),tris in sorted(sections.items()):
        require(0<=slot<len(parts) and 1<=low<=high<=4 and replace in (0,1),"invalid slot or level")
        require(slot!=prev_slot or low>prev_high,"overlapping LODs")
        prev_slot, prev_high = slot, high
        total += len(tris)
        require(tris and total<=65536,"invalid replacement triangle count")
        out.extend(SECTION.pack(slot,low,high,replace,len(tris)))
        count = len(parts[slot].faces)
        for corners in tris:
            out.extend(encode_triangle(corners,count))
    return bytes(out)

@dataclass(frozen=True)
class Rule:
    sha256: str
    worlds: int
    regions: int
    method: int
    low: int
    high: int
    curvature: int = 0
    bevel: int = 0
    surfaces: bytes = b''

def check_sections(data, low, high):
    pos, total, last, last_level = 0,0,-1,0
    film = False
    while pos < len(data):
        require(pos + SECTION.size <= len(data),'truncated section')
        slot,lo,hi,replace,n = SECTION.unpack_from(data,pos)
        require(slot>last or (slot==last and lo>last_level),'unordered overrides')
        require(low<=lo<=hi<=high and replace<=1 and 0<n<=65536-total,'invalid override')
        film |= lo==4
        last,last_level,total = slot,hi,total+n
        start = pos+SECTION.size
        pos = start+3*n*CORNER.size
        require(pos<=len(data),'truncated geometry')
        for f,b,c,x,y,z,nx,ny,nz,pad in CORNER.iter_unpack(memoryview(data)[start:pos]):
            require(f<1048576 and b+c<=65535 and pad==0 and
                    all(abs(v)<=16777216 for v in (x,y,z)) and
                    .98<=(nx*nx+ny*ny+nz*nz)/(32767**2)<=1.02,'invalid surface data')
    require(high!=4 or film,'Cinematic needs a dedicated authored variant')

ARCH=struct.Struct('<Ifff')
def check_arches(blob):
    require(0<len(blob)<=196608*ARCH.size and len(blob)%ARCH.size==0,'invalid curve table')
    previous=-1
    for side,x,y,z in ARCH.iter_unpack(blob):
        require(previous<side<3*1048576 and any((x,y,z)) and
                all(abs(d)<=16777216.0 for d in (x,y,z)), 'invalid curve control')
        previous=side

def encode_arches(controls):
    """The first half-edge in triangle order, followed by its bind-space midpoint shift."""
    payload=bytearray()
    for control in controls:
        require(len(payload)<196608*ARCH.size,'too many controls')
        payload.extend(ARCH.pack(*control))
    check_arches(payload)
    return bytes(payload)

def encode(rules, cinematic_mib=0):
    rows = sorted(rules, key=lambda rule:rule.sha256)
    require(1<=len(rows)<=524288 and 0<=cinematic_mib<=65536,"invalid count or budget")
    index = bytearray(HEADER.pack(MAGIC,len(rows),cinematic_mib))
    body = bytearray()
    start = HEADER.size+len(rows)*INDEX.size
    previous = '0'*64
    for rule in rows:
        key = rule.sha256
        require(re.fullmatch("[0-9a-f]{64}",key) and key>previous,"duplicate or invalid source")
        previous = key
        require(1<=rule.worlds<1<<40 and rule.regions in (1,2,3) and rule.method in (1,2,3,4,5)
                and 1<=rule.low<=rule.high<=4 and 0<=rule.curvature<=100 and 0<=rule.bevel<=100,
                "invalid rule")
        require(rule.surfaces or (rule.method==1 and rule.curvature) or (rule.method in (2,5) and rule.bevel),
                "empty rule")
        if rule.method==5:
            require(not rule.surfaces and not rule.curvature and rule.high<=3,'invalid crease rule')
        if rule.method==4:
            require(rule.high<=3 and not rule.bevel,'unsupported curve level')
            check_arches(rule.surfaces)
        else:
            check_sections(rule.surfaces,rule.low,rule.high)
        loc = start+len(body)
        size = len(rule.surfaces)
        require(loc+size<=LIMIT,"mesh pack exceeds the verified runtime memory limit")
        index.extend(INDEX.pack(bytes.fromhex(key),rule.worlds,loc if size else 0,size,rule.regions,
                                rule.method,rule.low,rule.high,rule.curvature,rule.bevel))
        body.extend(rule.surfaces)
    return bytes(index+body)

def archive(rules, *, version, pack_id, title, author, description, cinematic_mib=0):
    require(re.fullmatch('[a-z][a-z0-9-]{0,30}',pack_id),'invalid package ID')
    require(re.fullmatch(r'(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}',version),'invalid version')
    require(all(s and len(s.encode('utf-8'))<=100 and '##' not in s and s.isprintable()
                for s in (title,author)),'invalid title or author')
    binary = encode(rules,cinematic_mib)
    path = f'ResourcePacks/{pack_id}/Meshes.bin'
    sums = f'{sha(binary)}  {path}\n'.encode('ascii')
    mod = dict(format="safehouse-mod",format_version=1,game="sly3",regions=["Europe","USA"],
               id=pack_id,name=title,author=author,version=version,description=description,
               resource_pack=dict(format=2,meshes=HEADER.unpack_from(binary)[1],index_sha256=sha(sums)))
    manifest = json.dumps(mod,ensure_ascii=False,indent=2).encode('utf-8')+b'\n'
    buf = io.BytesIO()
    entries = {'mod.json':manifest,'SHA256SUMS':sums,path:binary}
    with zipfile.ZipFile(buf,'w') as z:
        for name,data in entries.items():
            info = zipfile.ZipInfo(name,(2000,1,1,0,0,0))
            info.create_system,info.external_attr = 3,0o100644<<16
            z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
    with zipfile.ZipFile(buf,'r') as z:
        require(z.namelist()==list(entries) and all(z.read(k)==v for k,v in entries.items()),
                'archive readback failed')
    return buf.getvalue()

def save(path,data):
    """Only replace a target after the new file is completely written."""
    path = Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.is_file() and path.stat().st_size==len(data) and path.read_bytes()==data:
        return False
    fd, name = tempfile.mkstemp(prefix=path.name+'.',dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as out:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
        os.replace(name,path)
        return True
    finally:
        Path(name).unlink(missing_ok=True)
