"""Exercise the actual glob shaders in a private GL 4.3 context.

Run with Python, ModernGL, NumPy and Pillow. No game installation or assets
are required. The optional argument is an output directory for pixel evidence.
"""
import json
from pathlib import Path
import struct
import sys
import tempfile

import moderngl as gl
import numpy as np
from PIL import Image
from material_range import verify_range

source = Path(__file__).resolve().parents[2]
out = Path(tempfile.mkdtemp(prefix="material-gpu-", dir=sys.argv[1] if len(sys.argv) > 1 else None))
ctx = gl.create_standalone_context(require=430)
target = ctx.simple_framebuffer((192, 192), components=4)
target.use()
identity = np.eye(4, dtype="f4").tobytes()
vertices = [(x, y, 0, (x + 1) / 2, (y + 1) / 2, 200, 200, 200, 128, 0, 0, 0, 0, .185, -.205, .96)
            for x, y in ((-1,-1), (1,-1), (-1,1), (1,1))]
geometry = ctx.buffer(np.array(vertices, dtype="f4").tobytes())
records = ctx.buffer(reserve=160)
records.bind_to_storage_buffer(0)
draw = ctx.buffer(struct.pack("<3fI", 0, 0, 1, 0))
draw.bind_to_storage_buffer(1)
dummy = ctx.buffer(reserve=256)
for slot in (2, 3, 4):
    dummy.bind_to_storage_buffer(slot)
atlas = ctx.texture((4, 4), 4, alignment=1)
atlas.use(0)
atlas.filter = (gl.LINEAR, gl.LINEAR)
atlas.repeat_x = atlas.repeat_y = False
report = {"renderer": ctx.info["GL_RENDERER"]}


def shaders(with_material, clip):
    def stage(extension):
        defines = ("#define SLY_MATERIAL 1\n" if with_material else "") + ("#define GEOM 1\n" if clip else "")
        return (source / ("glob." + extension)).read_text().replace("#version 430 core\n", "#version 430 core\n" + defines)
    program = ctx.program(vertex_shader=stage("vert"), fragment_shader=stage("frag"),
                          geometry_shader=stage("geom") if clip else None)
    program["matWorldToClip"].write(identity)
    program["posCamera"].value = (0, 0, 2)
    program["dirCamera"].value = (0, 0, -1)
    program["icolor"].value = 0
    program["fTextured"].value = 1
    program["tex"].value = 0
    return program, ctx.vertex_array(program, [(geometry, "3f 2f 4f 4f 3f", "aPos", "aUv", "aRgbaA", "aRgbaB", "aNormal")])


def render(vao, active=True, base=(255, 255, 255, 255), normal=(128, 128, 255, 255),
           orm=(255, 255, 255, 255), emission=(0, 0, 0, 255), rough=.6, metal=.15, tint=(1, 1, 1, 1)):
    tiles = np.array([[base, normal], [orm, emission]], dtype="u1")
    atlas.write(tiles.repeat(2, 0).repeat(2, 1).tobytes())
    params = struct.pack("<4f4I12f4I", 0, 0, 0, 0, 0, 0, 0, int(active), *tint, metal, rough, 0, 1,
                         .25, .25, 1, 1 / 255, 0, 0, 0, 0)
    records.write(identity + params)
    target.clear()
    vao.render(gl.TRIANGLE_STRIP)
    assert ctx.error == "GL_NO_ERROR"
    return np.frombuffer(target.read(components=4), dtype=np.uint8).reshape((192, 192, 4))


def range_test(program, vao):
    mesh = np.array(vertices, dtype="f4")
    mesh[:, 5:13] = (86, 90, 94, 128, 45, 38, 33, 128)
    mesh[:, 13:] = (0, 0, 1)
    geometry.write(mesh.tobytes())
    tile = ctx.texture((128, 128), 4, alignment=1)
    tile.filter = (gl.LINEAR, gl.LINEAR)
    tile.repeat_x = tile.repeat_y = False
    tile.use(0)

    def paint(pixels, color, layout, params, camera, height, added, flags):
        tile.write(pixels.tobytes())
        program["posCamera"].value = camera
        program["icolor"].value = added
        word = flags | (round(height * 65536) << 1)
        records.write(identity + struct.pack("<4f4I12f4I", 0, 0, 0, 0, 0, 0, 0, word, *color, *params,
                                             *layout, 0, 0, 0, 0))
        target.clear()
        vao.render(gl.TRIANGLE_STRIP)
        assert ctx.error == "GL_NO_ERROR"
        return np.frombuffer(target.read(components=4), dtype=np.uint8).reshape((192, 192, 4))

    try:
        return verify_range(paint)
    finally:
        tile.release()
        atlas.use(0)
        geometry.write(np.array(vertices, dtype="f4").tobytes())


for clipped in (False, True):
    _, legacy = shaders(False, clipped)
    program, mod = shaders(True, clipped)
    before = render(legacy, active=False)
    assert np.array_equal(before, render(mod, active=False))
    plain = render(mod)
    samples = dict(
        roughness=render(mod, rough=.13),
        metallic=render(mod, metal=.95),
        normal=render(mod, normal=(200, 80, 112, 255)),
        orm=render(mod, orm=(127, 100, 0, 255)),
        emission=render(mod, emission=(0, 255, 0, 255)),
        factors=render(mod, tint=(1, .2, .2, 1)),
        base=render(mod, base=(255, 0, 0, 255)),
        override=render(mod, base=(0, 0, 255, 255)),
        cutout=render(mod, base=(255, 255, 255, 0)))
    changes = {name: int(np.count_nonzero(np.any(np.abs(pixels.astype(int) - plain) > 3, axis=2)))
               for name, pixels in samples.items()}
    assert min(changes.values()) > 100, changes
    assert samples["base"][:, :, 0].mean() > 5 * samples["base"][:, :, 2].mean()
    assert samples["override"][:, :, 2].mean() > 5 * samples["override"][:, :, 0].mean()
    assert not np.any(samples["cutout"])
    assert np.array_equal(samples["base"], render(mod, base=(255, 0, 0, 255)))
    assert np.array_equal(before, render(mod, active=False))
    key = "nearclip" if clipped else "direct"
    report[key] = changes
    report["range_" + key] = range_test(program, mod)
    Image.fromarray(np.concatenate([before, plain, *samples.values()], axis=1)).save(out / (key + ".png"))
(out / "report.json").write_text(json.dumps(report, indent=2))
print("PASS", out, report)
