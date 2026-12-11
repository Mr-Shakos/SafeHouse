# Materials, shaders, and texture packs

SlyForge previews a GLB's base color and UVs and exports replacement PNGs for SafeHouse. A new in-game shader or changes to water, reflections, or sky animation require renderer support in the SafeHouse runtime.

## Inspect a material in SlyForge

1. Choose **Start → Mod Examples**, select **Harbor Workshop**, and create the example project. Open **Assets → Models**, select **Project assets** as the source, and select a GLB. Open **Material and UV** to inspect its UV layout and material. To see an embedded base color image on a model, import a textured GLB. [Model guide](Models.md)
2. Turn on **Unlit** to inspect base color without the preview lighting. Turn on **UV grid** to check how the texture maps to the mesh. If the model has multiple materials, choose a material swatch to inspect each one.
3. Open **Assets → Textures** and choose **Import PNG…**. Use `Assets\Textures\purple-fabric-albedo.png` from the directory containing `SlySdk.exe` or use your own PNG. Select the imported texture under **Project assets** and switch between RGBA, R, G, B, and A to inspect the channels. The matching `purple-fabric-normal.png` is a separate sample file in the same folder.

The material preview uses glTF's `baseColorFactor`, `baseColorTexture`, and alpha settings. Use a game playtest to check the final appearance under the game's lighting, fog, and filtering. To reuse a Blender material as a static texture, bake its base color to a PNG and use the PNG in a GLB or as a replacement texture.

## Export a replacement texture for SafeHouse

1. Connect the extracted game data for the target edition. Open **Assets → Textures** and choose **Import PNG…**. Use an edited copy of the texture you want to replace so you can recognize the change in the game. [SDK setup](../README.md)
2. Right-click the imported PNG and choose **Map to a game texture…**. Select the original PNG from the connected installation's `Textures` directory. SafeHouse matches the original's exact file name, which has the format `<width>x<height>_<16-digit-hex-hash>.png`. Your replacement PNG can have a different file name.
3. In **Mapped replacements**, use **Original** and **Replacement** to compare the images. Save the mappings in your `.slyn` project, then choose **Export texture pack…** and save as `Harbor-Textures.sly3mod`. The texture pack is a ZIP containing a `safehouse-mod` manifest named `mod.json` and the replacement PNGs under `files/Textures/`.
4. Enable the texture pack for the same game and edition in SafeHouse and play a scene that uses the original texture. If two packages replace the same texture, the later package wins. A loose file in `Mods/Textures` takes precedence. Test with one replacement active if you need to isolate a conflict.

Run this in PowerShell from the folder containing your exported texture pack to list the target editions and packaged replacements.

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$file = (Resolve-Path -LiteralPath '.\Harbor-Textures.sly3mod').Path
$archive = [IO.Compression.ZipFile]::OpenRead($file)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry('mod.json').Open())
    try { $manifest = $reader.ReadToEnd() | ConvertFrom-Json }
    finally { $reader.Dispose() }
    $manifest | Select-Object format, game, regions, id
    $archive.Entries |
        Where-Object FullName -like 'files/Textures/*.png' |
        Select-Object FullName, Length
}
finally { $archive.Dispose() }
```

With a separately obtained matching SafeHouse checkout, read `docs/MODDING.md` for the overlay format. The runtime implements water and sky rendering in `Sly3-Release/water.cpp` and `Sly3-Release/sky.cpp`.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The PNG opens and the model stays a flat color | In the authoring tool, connect the PNG to **Base Color** and export the relevant UVs in the GLB. |
| The texture picker shows no original PNGs | Check the connected game's data folder and whether the installation contains exported originals under `Textures`. |
| The texture pack loads and the game still shows the original image | Check the edition, original file name, and enabled packages. Visit a scene that uses the mapped texture. |
| Transparency differs between the preview and the game | Inspect the alpha channel and GLB alpha settings. In the game, check which material controls blending for the original surface. |
