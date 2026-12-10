# SlyForge SDK — design handoff

A design reference kit for Codex, with editable UI assets and actual 3D demo files. Unofficial concept, not a functional SDK or a collection of extracted Sly game assets.

## Start here
1. Extract the ZIP into a design-reference folder in the existing repository (or next to it).
2. Open Codex in that repository and provide `CODEX_PROMPT.md` as the implementation brief. Tell it the folder's actual path.
3. Use the screenshots as reference and the SVG/GLB/PNG assets as prototype input. Keep any engine-specific implementation based on verified repository code.

## Folders
- `references/` — six full application screenshots (welcome, hub, world, object, code, assets).
- `assets/icons/` — 29 outline UI SVG icons plus a provisional logo. Icons use currentColor; set a foreground color in the UI.
- `assets/models/` — six procedural, low-poly GLB test objects (simple geometry/materials; no rigging or UVs).
- `assets/textures/` — four procedural 512×512 albedo/normal pairs; separate from models.
- `assets/previews/` — four screenshot crops, only for visual reference.
- `design/` — theme tokens and actual model statistics.

The visuals are concept art. They do not prove any SafeHouse features are implemented. The screenshot examples contain fictional formats, APIs and build logs, and are not hardware specifications. The models were generated for this handoff and structurally reopened with trimesh; they have not been tested inside SafeHouse or a game runtime. The name, palette and logo are provisional choices.
