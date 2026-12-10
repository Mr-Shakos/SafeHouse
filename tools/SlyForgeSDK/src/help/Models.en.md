# Models, characters and vehicles

The native Windows Sly SDK opens self-contained glTF 2.0 files (`.glb`). Inspect geometry, UVs and base color in the asset library, then place models in an editable project scene. The SDK stores the GLB and its placement in your `.slyn` project. A new playable character, vehicle or object in Sly 3 requires a separate integration with the SafeHouse runtime.

## Start with the Harbor demo

1. Choose **File → New project…** and select **Practice scene**. Save the project as `Harbor.slyn`.
2. Under **Worlds → Project scene**, select **Wooden crate**. Move the crate along X, rotate it around the vertical Y axis or adjust its uniform scale. Use **Apply** in the inspector to confirm the new values. Use **Frame all** to bring the whole scene back into view.
3. Choose **Assets → GLB models**. Select a tile to inspect the model, dimensions, materials and UVs when available. Choose **Add to scene** to place a second **wooden-barrel**, for example.
4. Save with **Ctrl+S** and reopen the project to check the placements. The demo has seven placements from six original sample models in the design kit. The kit includes separate PNG files. Its bundled GLBs use simple material colors and contain no UVs or armatures.

## Import a model from Blender

1. Open your own model in Blender or start with `docs/SlyForge-Design-Kit/assets/models/hanging-banner.glb` from the SDK source tree. Adjust its shape in **Edit Mode**. For a textured model, unwrap the mesh and connect a PNG or JPEG through **Image Texture** to **Base Color** on **Principled BSDF**. The design kit includes `purple-fabric-albedo.png` for this exercise. Keep the image with your Blender project.
2. Select the model and its armature if it has one. Choose **File → Export → glTF 2.0**, **glTF Binary (.glb)** and **Selected Objects**. Keep the glTF output **+Y Up**. Check the scale in meters and embed the PNG or JPEG. Keep the `.blend` file for editing the mesh, rig or materials later. [Blender manual for glTF](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)
3. In the SDK, choose **Tools → Import GLB…**. A successful import copies the original GLB to `assets/models/` in the project and places it at the origin. Open **Material and UV** in the asset library to inspect the base color. Use **Unlit** to view it without preview lighting and **Wireframe** to check the triangulation.
4. Give each approved revision a clear file name. If you change the shape or UVs in Blender, export again and import that version as a new asset. Copy the values from the previous scene instance to keep its placement.

The GLB preview reads the active glTF scene and applies local node transforms. Buffers and images must be embedded in the GLB for project import. The GLB file limit is 128 MB. [Native GLB reader](../../native/SlySdk.Native/GltfModels.cs) · [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)

## Skeletons and characters

Keep the armature, skin weights and animation clips with your mesh in Blender. Give clips and joints stable names. When editing an already rigged model, retain its existing joint hierarchy and rest pose. Check the revised mesh in Blender while playing a clip to confirm that it still deforms as intended.

Open a rigged model in **Assets** and choose **Skeleton**. Select a joint, change its local X, Y or Z coordinate and choose **Apply joint position**. The SDK deforms the preview using the model's skin weights and bind matrices and stores the edit in your project copy. To open the copy in Blender, choose **Export model as GLB…**. Use Blender to play or edit animation clips. Playable Sly 3 animations need support in the game runtime.

For inspection of your own PAL installation, the SDK also reads the local catalog in `%LOCALAPPDATA%/SlyModTools/PAL Catalog`. The catalog tool `Build-LocalPalCatalog.ps1` requires local SafeHouse and Sly3Recomp sources, your PAL data, MSVC and the local Python texture decoders. Once the catalog is available, Bentley, Murray and Doberman Guard appear under **GLB models**. Bentley's local GLTF contains the exported ASEG 535 clip. Doberman shows the body and face with the original eye texture at its startup frame. The WPF viewport shows both as static previews. These local GLTF files are for inspection. The installer provides sample models from the design kit. [Build the local PAL catalog](../../tools/Build-LocalPalCatalog.ps1)

## Ships, cannons and props

Build your first custom boat as a project asset. In Blender, make the hull, deck, mast and two cannons separate mesh parts. Put the hull origin at your intended placement height. To move a cannon independently, put its origin at the pivot and also export it as a separate GLB. Import the hull and cannons separately to adjust their placements independently in the SDK. Place them beside the Harbor demo crate to check their proportions.

For comparison, connect a SafeHouse Sly 3 installation and open **Worlds → Original worlds**. Look for the pirate worlds `p_ext`, `p_at_sea`, `p_dive` and `p_island_map` if your installation includes them. Open **Objects** and filter by the name, group or class the installation displays. Record the world code, group and object ID for an existing ship. The world index in the SDK is read-only.

In the SafeHouse source, `Sly3-Release/game/ship3.h` identifies sailing ships as class `0x58`. `Sly3-Release/game/ship3.cpp` also handles deck cannons, their muzzles, steering and battles. Rowboats use a separate class `0x53` in `Sly3-Release/game/rowboat3.h`. For a GLB from your project to sail, the runtime needs to connect its model to the relevant game class, object references, collision and behavior. Name visual parts clearly so you can verify those bindings later.

## Check what you export

**Build → Validate project** checks Lua and JSON syntax and verifies that the scene's GLBs are in the archive. **Export SDK project package** shares the result as a ZIP with SDK sources and placements. Use **Textures → Export texture pack…** for replacement textures that a compatible SafeHouse Sly 3 build can load. [Mod package format](../../docs/package-format.md) · [Materials and texture packs](./Shaders.en.md)

This PowerShell example reads the placements in `Harbor.slyn`. Change the path to the folder where you saved the project.

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = (Resolve-Path -LiteralPath '.\Harbor.slyn').Path
$archive = [IO.Compression.ZipFile]::OpenRead($project)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry('data/NativeScene.json').Open())
    try { $scene = $reader.ReadToEnd() | ConvertFrom-Json }
    finally { $reader.Dispose() }
    $scene | Select-Object Name, Asset, @{Name='Scale'; Expression={$_.Place.Scale}}
}
finally { $archive.Dispose() }
```

### Troubleshooting

| Symptom | Check |
|---|---|
| The scene is empty after import | Choose **Frame all**. Check that the Blender export includes the intended meshes in the active scene and exports triangle geometry. |
| The GLB reports an external buffer or image | Export as **glTF Binary (.glb)**. Embed PNG or JPEG images and keep the file under 128 MB. |
| **No UV coordinates** or a flat color | Check the UV layout, selected UV set and **Base Color** connection in Blender. Separate library images affect a GLB after you bind them to its material. |
| The character stands still | Check the clip in Blender. The native SDK previews the existing static geometry. |
| The demo asset cannot behave like an original ship | Compare the model and object class in the world index. The runtime must connect the visual model to sailing, collision and cannon behavior. |

## Place a local PAL mesh

Choose **Assets → Meshes → Local PAL mesh exports**. Search by model name or world code, such as `v_door_apt` from `v_ext`. **Add to scene** writes a GLB copy into the project with the scene’s orientation and scale. The source OBJ stays in the exports directory. This source supplies static geometry and any available UVs. Original textures, animated rigs and replacement in the game world require separate assets or SafeHouse support.
