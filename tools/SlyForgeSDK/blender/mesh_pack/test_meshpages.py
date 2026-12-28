"""Synthetic fixtures only. Run with Python's unittest or as a script."""
from pathlib import Path
import io
import json
import struct
import tempfile
import unittest
import zipfile

if __package__:
    from . import meshpages as pages, meshwire as wire
else:
    import meshpages as pages
    import meshwire as wire


def quad():
    a,b,c,d = [wire.CORNER.pack(i, 0, 0, i % 2, i//2, 0, 0, 0, 32767, 0) for i in range(4)]
    return wire.SECTION.pack(0,4,4,1,2) + a+b+c+c+b+d


def rows():
    return [
        wire.Rule('1'*64, 16, 1, 3, 2, 4, surfaces=quad()),
        wire.Rule('3'*64, 16, 2, 3, 2, 4, surfaces=quad()),
        wire.Rule('2'*64, 16, 3, 1, 1, 3, curvature=50),
        wire.Rule('4'*64, 16, 3, 4, 2, 3, surfaces=wire.ARCH.pack(3,0,1.25,0)),
    ]


ARGS = dict(version='1.0.0',pack_id='roof',author='Studio',description='Fixture',title='Test')


class TestPages(unittest.TestCase):
    def test_lossless(self):
        raw = quad()
        indexed = pages.compact(raw)
        self.assertEqual(len(indexed), 140)
        self.assertEqual(pages.expand(indexed), raw)
        raw2 = wire.SECTION.pack(1,2,3,0,1)+raw[12:96]
        self.assertEqual(pages.compact(raw2),raw2)
        self.assertEqual(pages.expand(pages.compact(raw+raw2)),raw+raw2)

    def test_seams(self):
        # Same position, different source corner must not be welded.
        raw = bytearray(quad())
        raw[12+3*28] = 4
        self.assertEqual(pages.expand(pages.compact(bytes(raw))),raw)

    def test_canonical(self):
        valid = pages.compact(quad())
        for i,k in ((12,3),(12,5),(128,1),(130,0),(138,0),(138,4),(139,1)):
            with self.subTest(field=(i,k)), self.assertRaises(ValueError):
                pages.expand(valid[:i]+bytes([k])+valid[i+1:])
        for size in range(len(valid)):
            with self.subTest(length=size), self.assertRaises(ValueError):
                pages.expand(valid[:size])

    def test_strands(self):
        from types import SimpleNamespace
        g = SimpleNamespace(slot=0, face=0, b=16000, c=0, zone=1, x=.25, y=0, z=0,
                            nx=0, ny=0, nz=1, dx=.8, dy=0, dz=.6, length=.2, triangle=0)
        coat = pages.fiber_data([g])
        packed = pages.compact(quad(),coat)
        recovered = {}
        self.assertEqual(pages.expand(packed,recovered),quad())
        self.assertEqual(recovered,coat)
        self.assertEqual(len(packed),188)
        raw = pages.archive(rows(),coats={'1'*64:coat},**ARGS)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            self.assertEqual(z.read('ResourcePacks/roof/Meshes/1.bin'),packed)
            self.assertEqual(z.read('ResourcePacks/roof/Meshes/2.bin'),pages.compact(quad()))
        with self.assertRaises(ValueError):
            pages.archive(rows(),coats={'2'*64:coat},**ARGS)
        with self.assertRaises(ValueError):
            pages.compact(quad(),{1:coat[0]})
        for i,k in ((140,0),(142,1),(170,33),(184,2),(178,0),(179,0)):
            if packed[i]==k: continue
            with self.subTest(field=(i,k)), self.assertRaises(ValueError):
                bad = bytearray(packed)
                if i==178: bad[179]=0
                bad[i] = k
                pages.expand(bytes(bad))
        for n in range(140,188):
            with self.subTest(truncated=n), self.assertRaises(ValueError):
                pages.expand(packed[:n])
        g.length = float('nan')
        with self.assertRaises(ValueError):
            pages.fiber_data([g])

    def test_portable(self):
        a = pages.archive(rows(), **ARGS)
        self.assertEqual(pages.archive(reversed(rows()), **ARGS),a)
        self.assertEqual(pages.archive(rows(), **ARGS),a)
        with zipfile.ZipFile(io.BytesIO(a)) as z:
            self.assertIsNone(z.testzip())
            receipt = z.read('SHA256SUMS')
            config = json.loads(z.read('mod.json'))['resource_pack']
            self.assertEqual(config, dict(format=3, meshes=4, pages=1,index_sha256=wire.sha(receipt)))
            names = ['ResourcePacks/roof/Meshes.bin','ResourcePacks/roof/Meshes/1.bin']
            self.assertEqual(receipt, ''.join(f'{wire.sha(z.read(k))}  {k}\n' for k in names).encode())
            self.assertEqual(z.namelist(),[names[1],names[0],'mod.json','SHA256SUMS'])
            data = z.read(names[0])
            self.assertEqual(pages.HEADER.unpack_from(data), (pages.MAGIC,4,0,1))
            table = [wire.INDEX.unpack_from(data, 32+64*i) for i in range(4)]
            self.assertEqual([r[2:4] for r in table], [(1,140),(0,0),(1,140),(288,16)])
            self.assertEqual(data[288:],rows()[-1].surfaces)
        with tempfile.TemporaryDirectory() as d:
            target = Path(d)/'roof.sly3mod'
            info = pages.write(target, rows(), **ARGS)
            self.assertEqual(info['sha256'], wire.sha(a))
            self.assertEqual(target.read_bytes(),a)
            first = target.stat().st_mtime_ns
            pages.write(target, rows(), **ARGS)
            self.assertEqual(first, target.stat().st_mtime_ns)
            for bad in ([], rows()*2, rows()[2:], [wire.Rule('4'*64,0,0,3,1,4,surfaces=quad())]):
                with self.assertRaises(ValueError):
                    pages.write(target, bad, **ARGS)
                self.assertEqual(target.read_bytes(),a)
                self.assertEqual(list(target.parent.iterdir()),[target])


if __name__ == '__main__':
    unittest.main()
