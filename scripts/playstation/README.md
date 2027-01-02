# SafeHouse for PS4

The full PS4 target runs a controller launcher and Sly 3 in one application.
Sly 1 and Sly 2 are unavailable in this build. The PC editor is excluded.
GitHub builds without any game disc, extracted files, user saves or HD packs.
Compilation alone cannot confirm VideoOut, USB access or gameplay on PS4.

The full build checks the executable entry point, data segments and the
finished package's public metadata and artwork. The download includes
`source-commit.txt`, `SHA256SUMS.txt`, `package-inputs.txt` and `elf-report.txt`.
If startup fails, record the last visible screen and the console error code
if shown. Once the writable profile is ready, a short startup trace is
attempted in `/data/SafeHouse/Sly3/boot.log` on builds with no-follow support.
It is replaced on launch. A missing trace alone cannot identify the cause.

## Install and play

Before installing, choose **Install from USB** or **Install from internal storage**.
For internal storage, launch once to create `/data/SafeHouse/Sly3/ISO/`.
Place your own full PAL or USA PS2 image directly in that folder, for example
`/data/SafeHouse/Sly3/ISO/Sly3.iso`. Finish copying before scanning.
Select **Install from internal storage** and continue at step 2. Triangle
rescans the chosen source. The ISO stays in place. Allow space for both
the image and the extracted files. No USB device is required for this option.


1. Put your own full Sly 3 PS2 ISO (Europe or USA) on the root of an exFAT
   USB drive or in `SafeHouse/PS2/`. Any name ending in `.iso` works during
   normal discovery. Connect it and select **Install from USB**.
   The scan checks `/mnt/usb0` through `/mnt/usb7` and two subfolder levels.
   If normal USB paths are inaccessible, it asks the PS4 USB storage service
   for `/SafeHouse/PS2` first, then `/SafeHouse` and the root. A failed
   request is shown separately for each folder and device. This is
   optional and depends on console support. Directories are opened read-only.
   On an empty result, **Readable** counts accessible roots, **PS4 devices** counts
   devices reported by the service when available. Any error follows the
   counts. Leave the drive connected until the application has closed.
   If a drive opens but its directory listing fails, the scanner also tries
   `Sly3.iso` directly at the root. All image and executable checks still apply.
2. Select the image with the D-pad and Cross. Triangle rescans drives.
   If the system cannot report free space, check that at least 10 GB is
   free on internal storage after copying the ISO. Press Square to confirm
   for that attempt. Cross checks again. A measured shortage blocks setup.
   The installer checks the executable and available space, converts the
   game into a staging directory and records an inventory before committing
   the installation to `/data/SafeHouse/Sly3/game`. Leave USB connected
   until installation finishes. The source ISO stays on the drive.
3. Use **Play** to start the installed region. This version supports one
   installation at a time. It refuses to overwrite an existing game folder.
4. **Settings** offers **Debug menu** and **Direct to Sly 3**. The latter
   skips the launcher on startup. Turn it off again in the game's Options.
   With debug enabled, hold R1 and click the touchpad to open the menu.

## Optional content

A fresh PS4 profile starts with Astra Jetpack Pro and Laguna Dorata enabled.
Switch to Laguna Storm in **Shaders** or disable either feature from the launcher.
Only the exact bundled Astra module receives the initial grant. USB modules
require explicit permission. Existing selections are kept.

| Launcher page | USB location | Behaviour |
| --- | --- | --- |
| Mods | `Mods/<name>.sly3mod` | Open a compatible SlyForge guest, review its permissions and approve to install. Cancel grants no rights. |
| Shaders | `ShaderPacks/<name>/post.frag` | Laguna Dorata and Laguna Storm ship with the application. Only matching precompiled profiles are accepted. |
| Resource packs | `ResourcePacks/<name>/Textures/` or `Textures.pak` | Select a folder from USB or install a private copy internally. |

Data archives in supported `.sly3mod` or `.zip` layouts need installation
before use. Keep the drive connected while using a loose USB folder.
Changes made during gameplay take effect on restart. The guest host uses
the metered WAMR interpreter. Standalone sessions and arbitrary shader
compilation are unavailable.

## Optional display and USB diagnostic

The separate read-only test contains no disc data, game launcher or installer.

Select **PlayStation port checks** in Actions and disable **Build the full Sly 3 OpenOrbis ELF and development PKG** for a diagnostic run. Keep **ps4** and **Link the PS4 display and USB test** selected.

When **Export the PS4 package input and manifest** is enabled, the run also saves
`SafeHouse-PS4-package-input`. This is a verified package-input bundle containing
the diagnostic ELF, an OpenOrbis-built development `.pkg`, compiler report,
manifest and checksums. The diagnostic package contains only the USB/VideoOut
diagnostic and has not been tested on physical hardware by CI.

The same target is available locally through CMake on Linux:

```sh
cmake -S . -B build/ps4-cmake -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE=cmake/openorbis-ps4-toolchain.cmake -DCANE_PS4=ON
cmake --build build/ps4-cmake --target SafeHouse-PS4-PackageInput
```

The OpenOrbis toolchain and the already-built RADV library must be supplied by
the environment; CMake does not download a console runtime or game data. The
OpenOrbis package tools create the development package when they are present.

## Full Sly 3 target

The full target is deliberately separate from the small USB diagnostic.  It
uses the real `orbis-ports/SDL2` drivers for `sceAudioOut`, `scePad` and
VideoOut, and requires a PS4-built FFmpeg prefix for the game's MPEG-2/FLAC
path. Use **PlayStation port checks** with the default PS4 options.
For a local Linux build with the same prerequisites and checkout layout, run

```sh
bash scripts/playstation/build-ffmpeg-openorbis.sh
xxd -i -n probe_font launcher/assets/AtkinsonHyperlegible-Bold.ttf > scripts/playstation/probe_font.h
cmake -S . -B build/ps4-sly3 -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE=cmake/openorbis-ps4-toolchain.cmake \
  -DCANE_PS4=ON -DCANE_PS4_GAME=ON -DSAFEHOUSE_PS4_BUILD_PKG=ON \
  -DSAFEHOUSE_PS4_KIT_ROOT="$PWD/build/ps4-kit" \
  -DSAFEHOUSE_PS4_DRIVER_ROOT="$PWD/build/ps4-driver" \
  -DSAFEHOUSE_PS4_FFMPEG_ROOT="$PWD/build/ps4-ffmpeg"
cmake --build build/ps4-sly3 --target SafeHouse-PS4-Sly3-PKG
```

The build requires FFmpeg, ImageMagick, Python 3, xxd and glslangValidator.

## Diagnostic behaviour on supported hardware

1. VideoOut displays black and teal. The test checks a framebuffer readback of both colours and counts submitted flips.
2. The disc list searches accessible USB mounts 0 through 7. Use a complete PS2 ISO at the root or in SafeHouse/PS2. Each drive is searched up to two directories deep, 2,500 entries and 25 recognised images. Hidden entries and symlinks are skipped.
3. Up and Down move the selection. Triangle rescans after inserting or removing a drive. Circle exits. The screen closes after 90 seconds of inactivity.
4. The list identifies supported releases by SYSTEM.CNF and checks file bounds. Identification alone does not establish that the full game data is intact. This test never extracts, modifies or starts an image.

Exit codes 1 and 2 indicate renderer startup or missing clear functions. Codes 3 and 4 indicate failed readback or too few flips. Codes 5 through 8 cover the font, drawing functions, viewport and framebuffer respectively.

## Sources

The toolchain and driver source versions are pinned in the workflow and build scripts. The PS4 Kit VideoOut interface is used with the OpenOrbis runtime, Mesa RADV and the existing SafeHouse shader table. The embedded Atkinson Hyperlegible font comes from launcher/assets.
