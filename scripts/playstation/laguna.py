"""Bake the two PS4 surface profiles using the shared Vulkan post-pass ABI."""
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[2]
game = root / 'Sly3-Release'
profiles = root / 'downloads/slyforge-sdk/samples/shader-studio/profiles'


def chunk(file, marker):
    text = (game / file).read_text(encoding='utf-8')
    match, = [s for s in re.findall(r'R"GLSL\((.*?)\)GLSL"', text, re.S) if marker in s]
    return match


def host(marker):
    return chunk('shader_compile.h', marker)


def fragment(profile):
    assert '// SafeHouse: water-surfaces 1' in profile
    block = chunk('shader_studio_glsl.h', 'layout(offset=400)')
    frame = host('layout(offset=0) uvec2 colorIndex;')
    return '\n'.join([
        '#version 450', frame.replace('};', block + '};', 1),
        chunk('shader_studio_glsl.h', '#define caneA '),
        '#define caneWaterMap caneA', '#define caneWaterParams canePassData[103]',
        '#define SF_WATER_SURFACES 1', host('#define pixel frameData.xy'),
        host('vec3 sfFinishingPass'), chunk('shader_paths.h', 'vec3 sfPathLighting'),
        chunk('shader_canal_glsl.h', 'sfCanalWater'), profile, host('vec4 initial=texture')
    ])


def compile_shader(tool, temp, name, source):
    src = temp / name
    src.write_text(source, encoding='utf-8')
    out = src.with_suffix('.spv')
    subprocess.run([tool, '-V', '--target-env', 'vulkan1.1', '-o', out, src], check=True)
    words = struct.iter_unpack('<I', out.read_bytes())
    return ','.join(str(word) + 'u' for word, in words)


def generate(tool, dest):
    vs = ('#version 450\nlayout(location=0) out vec2 vertexUV;\n'
          '#define SF_ID gl_VertexIndex\nvec2 sfVertex(vec2 p){return p;}\n'
          + host('vertexUV=sfVertex(p)'))
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder)
        lines = ['#pragma once', 'namespace laguna {',
                 'constexpr uint32_t vertex[]={' + compile_shader(tool, temp, 'screen.vert', vs) + '};']
        for name in ('dorata', 'storm'):
            profile = (profiles / ('laguna-' + name) / 'post.frag').read_text(encoding='utf-8')
            frag = compile_shader(tool, temp, name + '.frag', fragment(profile))
            lines += [f'constexpr char {name}Source[]=R"LAGUNA({profile})LAGUNA";',
                      f'constexpr uint32_t {name}[]={{' + frag + '};']
        dest.write_text('\n'.join(lines + ['}', '']), encoding='utf-8')


if __name__ == '__main__':
    generate(sys.argv[1], Path(sys.argv[2]))
