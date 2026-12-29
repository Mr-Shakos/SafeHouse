# Shader Studio browser tests

Run these commands from `slyforge/lab` in the Pages checkout. Use Node.js 22. Browser checks also need `playwright-core` and Chromium. Set `PLAYWRIGHT_CORE` to the installed package path and `CHROMIUM` to the executable if they are outside the defaults.

```sh
node --test tests/package.test.mjs
node tests/preview.cjs
node tests/editor.cjs
```

The preview suite runs WebGL 2 on SwiftShader with the synthetic quay. Set `WEBGL_PROOF` to an existing empty directory outside Pages to retain images and measurements. The Luna Notte example deliberately changes the look radius to four texels.

## Compare archived Windows frames

Use the matching Windows source checkout to create a fresh synthetic capture with both native backends. In PowerShell, set `$exe` to an existing game build with the Studio self-test and `$native` to a new absolute directory. Run the capture from the Windows source root.

```powershell
python -B scripts/sly3/run_shader_studio.py --exe $exe --out $native --case luna --case bloom --case look-bloom
```

For the four-texel edit, append `--radius4` and use a separate output directory. Choose a new absolute directory `$browser` for the WebGL evidence. Run the comparison from `slyforge/lab`.

```powershell
node tests/compare-native.cjs $native $browser gl
```

The third argument selects Chromium's ANGLE backend. Choose `gl`, `vulkan`, `d3d11` or `swiftshader`. Each run compares against both archived OpenGL and Vulkan frames. For a partial archive, append the exact case names, for example `luna look-bloom`. Omit them to check all three cases.

The test reads the archived GLSL, pipeline and image data from `sessions/gl` and `sessions/vk`. It verifies identical inputs and the quay pixel digest. The look radius in `post.frag` is independent of the bloom radius in `pipeline.json`. Inspect both in `proof.json` before comparing other captures.

The output directory must be new. It receives only rendered PNGs and a report. A mismatch retains the evidence and exits with an error. At 0% the image must match exactly. At 65% and 100% the tolerance is one RGB8 code per channel, with unchanged alpha. Read the actual renderer name in the report. Software rasterisation can accumulate two codes across the combined look and bloom, which fails the same strict check.
