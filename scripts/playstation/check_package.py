"""Read back the public header and SFO of a finished SafeHouse PS4 package."""

from pathlib import Path
import struct
import sys


def check(pkg, content_id, version):
    length = pkg.stat().st_size
    with pkg.open('rb') as stream:
        header = stream.read(0x80)
        if header[:4] != b'\x7fCNT' or header[0x40:0x64] != content_id.encode('ascii'):
            raise ValueError('Unexpected PKG header or content ID')
        count, table = struct.unpack_from('>I4xI', header, 0x10)
        if not 1 <= count <= 4096 or table + count * 32 > length:
            raise ValueError('Invalid PKG entry table')
        stream.seek(table)
        entries = {}
        for item, offset, size in struct.iter_unpack('>I12xII8x', stream.read(count * 32)):
            if offset + size > length or item in entries:
                raise ValueError(f'Invalid directory entry {item:#x}')
            entries[item] = (offset, size)
        for item, expected in [(0x1200, (512, 512)), (0x1006, (1920, 1080))]:
            offset, size = entries[item]
            stream.seek(offset)
            png = stream.read(26)
            if (size < 26 or png[:8] != b'\x89PNG\r\n\x1a\n' or
                    struct.unpack_from('>II', png, 16) != expected or png[24:] != b'\x08\x02'):
                raise ValueError(f'Invalid artwork {item:#x}')
        offset, size = entries[0x1000]
        if not 20 <= size <= 65536:
            raise ValueError('Invalid SFO size')
        stream.seek(offset)
        sfo = stream.read(size)

    magic, keys, values, n = struct.unpack_from('<4s4xIII', sfo)
    if magic != b'\0PSF' or not 20 + 16 * n <= keys <= values <= size:
        raise ValueError('Invalid SFO header')
    fields = {}
    for i in range(n):
        k, fmt, used, capacity, pos = struct.unpack_from('<HHIII', sfo, 20 + 16 * i)
        end = sfo.index(0, keys + k, values)
        name = sfo[keys + k:end].decode('ascii')
        if name in fields or used > capacity or values + pos + capacity > size:
            raise ValueError(f'Invalid SFO field {name}')
        fields[name] = (fmt, sfo[values + pos:values + pos + used])
    expected = dict(APP_VER=version, VERSION=version, TITLE_ID=content_id[7:16],
                    CONTENT_ID=content_id, TITLE='Sly3 Safehouse', CATEGORY='gd')
    for key, value in expected.items():
        if fields.get(key) != (0x204, value.encode() + b'\0'):
            raise ValueError(f'SFO mismatch for {key}, expected {value}')
    if fields.get('SYSTEM_VER') != (0x404, bytes(4)):
        raise ValueError('Unexpected minimum firmware field')
    print(f'PS4 package verified: {length} bytes, {count} entries, {content_id}, version {version}')


if __name__ == '__main__':
    check(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
