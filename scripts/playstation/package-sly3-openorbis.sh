#!/usr/bin/env bash
# Package the real Sly 3 OpenOrbis executable.  Game data is intentionally
# supplied from a private local directory; this repository never contains or
# uploads disc data, saves, or derived asset packs.
set -euo pipefail
export LC_ALL=C

source_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
art="$source_root/launcher/assets/steam/sly3"
profiles="$source_root/downloads/slyforge-sdk/samples/shader-studio/profiles"
converter="${PS4_CONVERT:-convert}"
build_root="${BUILD_ROOT:-$PWD/build}"
elf="${SAFEHOUSE_PS4_GAME_ELF:?SAFEHOUSE_PS4_GAME_ELF must point to the built Sly3-Release ELF}"
toolchain="${OPENORBIS:?OPENORBIS must point to OpenOrbis}"
# LibOrbisPkg is a bundled .NET application.  Keep it deterministic on Linux
# runners and allow callers to provide a private OpenSSL 1.1 compatibility
# directory without altering the host's system libraries.
export DOTNET_SYSTEM_GLOBALIZATION_INVARIANT="${DOTNET_SYSTEM_GLOBALIZATION_INVARIANT:-1}"
export DOTNET_BUNDLE_EXTRACT_BASE_DIR="${DOTNET_BUNDLE_EXTRACT_BASE_DIR:-$build_root/dotnet_extract}"
if [[ -n "${OPENSSL11_LIBDIR:-}" ]]; then
    export LD_LIBRARY_PATH="${OPENSSL11_LIBDIR}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
# OpenOrbis' packaging helpers read the canonical variable themselves.  The
# build system uses OPENORBIS for all other stages, so provide the alias here
# instead of requiring every caller (and local invocations) to remember both.
export OO_PS4_TOOLCHAIN="${OO_PS4_TOOLCHAIN:-$toolchain}"
toolbin="${OPENORBIS_BIN:-$toolchain/bin/linux}"
create_fself="${CREATE_FSELF:-$toolbin/create-fself}"
create_gp4="${CREATE_GP4:-$toolbin/create-gp4}"
pkgtool="${PKGTOOL_CORE:-$toolbin/PkgTool.Core}"
title_id="SLSH00001"
# The base package uses the same zero-padded version for both SFO fields.
readonly package_version="01.00"
[[ "$package_version" =~ ^[0-9]{2}\.[0-9]{2}$ ]] || { echo "Expected PS4 version NN.NN" >&2; exit 1; }
# PS4 content IDs are exactly 36 characters: the 16-character suffix is
# validated by LibOrbisPkg before it derives the package keys.
content_id="IV0000-SLSH00001_00-SAFEHOUSESLY3000"
stage="$build_root/ps4-sly3-stage"
out="$build_root/ps4-sly3-package"

for tool in "$create_fself" "$create_gp4" "$pkgtool"; do
    test -x "$tool" || { echo "Missing OpenOrbis packaging tool: $tool" >&2; exit 1; }
done
test -s "$elf"
rm -rf "$stage" "$out"
mkdir -p "$stage/sce_sys" "$out"

# Inspect the game itself, independent of the standalone USB probe.
readelf -hW -lW -dW "$elf" > "$out/elf-report.txt"
grep -Eq 'Type:.*DYN ' "$out/elf-report.txt"
grep -Eq 'Machine:.*X86-64' "$out/elf-report.txt"
grep -Eq 'Entry point address: +0x[1-9a-fA-F]' "$out/elf-report.txt"
grep -E 'NEEDED|Entry point address' "$out/elf-report.txt"
if readelf -SW "$elf" | grep -E '\] +\.(init_array|data|tdata|tbss)\.[^ ]+ ' | grep -vE '\.data\.(sce_process_param|sce_module_param|rel.ro) '; then
    echo "Uncollected PS4 initialization or data sections" >&2
    exit 1
fi

"$create_fself" -in="$elf" -out="$stage/sly3.oelf" --eboot "$stage/eboot.bin" --paid 0x3800000000000011
test -s "$stage/eboot.bin"
llvm-readelf-18 -h -l -W "$stage/sly3.oelf" | tee -a "$out/elf-report.txt"
CLANG_VER=18 cmake -DOELF="$stage/sly3.oelf" -P "${PS4_KIT_ROOT:?}/toolchain/check-oelf.cmake"

if [[ -n "${SAFEHOUSE_PS4_GAME_DATA:-}" ]]; then
    test -d "$SAFEHOUSE_PS4_GAME_DATA" || { echo "SAFEHOUSE_PS4_GAME_DATA is not a directory" >&2; exit 1; }
    mkdir -p "$stage/data"
    cp -a "$SAFEHOUSE_PS4_GAME_DATA"/. "$stage/data/"
fi

"$pkgtool" sfo_new "$stage/sce_sys/param.sfo"
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" APP_TYPE --type Integer --maxsize 4 --value 1
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" APP_VER --type Utf8 --maxsize 8 --value "$package_version"
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" ATTRIBUTE --type Integer --maxsize 4 --value 0
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" CATEGORY --type Utf8 --maxsize 4 --value gd
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" CONTENT_ID --type Utf8 --maxsize 48 --value "$content_id"
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" DOWNLOAD_DATA_SIZE --type Integer --maxsize 4 --value 0
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" SYSTEM_VER --type Integer --maxsize 4 --value 0
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" TITLE --type Utf8 --maxsize 128 --value 'Sly3 Safehouse'
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" TITLE_ID --type Utf8 --maxsize 12 --value "$title_id"
"$pkgtool" sfo_setentry "$stage/sce_sys/param.sfo" VERSION --type Utf8 --maxsize 8 --value "$package_version"

files=(eboot.bin sce_sys/param.sfo sce_sys/icon0.png sce_sys/pic1.png)
# Use the runtime modules shipped in the pinned OpenOrbis SDK, just like
# its SDL2 application. These go in the app, not beside the finished PKG.
for path in sce_module/libc.prx sce_module/libSceFios2.prx sce_sys/about/right.sprx; do
    module="$toolchain/src/modules/${path##*/}"
    test -s "$module" || { echo "Missing OpenOrbis module: $module" >&2; exit 1; }
    install -Dm644 "$module" "$stage/$path"
    files+=("$path")
done
# Keep the trio on the right of the ultrawide launcher banner in frame.
package_art() {
    local dest="$stage/sce_sys/$1.png" size="$2" src="$3"
    "$converter" "$src" -resize "${size}^" -gravity East -extent "$size" \
        -alpha off -strip -interlace none "PNG24:$dest"
    if [[ $("$converter" "$dest" -format '%wx%h %z' info:) != "$size 8" ]]; then
        echo "Invalid PS4 artwork: $dest" >&2
        exit 1
    fi
}
package_art icon0 512x512 "$art/icon.png"
package_art pic1 1920x1080 "$art/hero.jpg"

astra="$source_root/downloads/slyforge-sdk/samples/astra-jetpack-pro/dist/astra-jetpack-pro.sly3mod"
echo "b634f3da7d1c6bf03996a3d2e35ba42dc2dbeba5d15d08f99926de0b6513fd49  $astra" | sha256sum --check
install -Dm644 "$astra" "$stage/Mods/astra-jetpack-pro.sly3mod"
files+=(Mods/astra-jetpack-pro.sly3mod)

for id in laguna-dorata laguna-storm; do
    path="ShaderPacks/$id/post.frag"
    test -s "$profiles/$id/post.frag"
    install -Dm644 "$profiles/$id/post.frag" "$stage/$path"
    files+=("$path")
done
(cd "$stage" && "$create_gp4" -out pkg.gp4 --content-id="$content_id" --files "${files[*]}")
python3 "$source_root/scripts/playstation/package_tree.py" "$stage/pkg.gp4"
for path in "${files[@]}"; do
    grep -Fq "targ_path=\"$path\"" "$stage/pkg.gp4" || { echo "Missing GP4 entry: $path" >&2; exit 1; }
done
(cd "$stage" && sha256sum "${files[@]}") > "$out/package-inputs.txt"
(cd "$stage" && "$pkgtool" pkg_build pkg.gp4 .)

pkg=$(find "$stage" -maxdepth 1 -type f -name '*.pkg' -print -quit)
test -n "$pkg" || { echo "OpenOrbis did not produce the Sly 3 PKG" >&2; exit 1; }
python3 "$source_root/scripts/playstation/check_package.py" "$pkg" "$content_id" "$package_version"
cp "$pkg" "$out/SafeHouse-Sly3-PS4.pkg"
cat > "$out/PKG-README.txt" <<'EOF'
This is an OpenOrbis development package for the Sly 3 runtime target.
Put your own Sly 3 PS2 ISO (Europe or USA) at the root of an exFAT drive.
Choose Install from USB. Triangle rescans. Leave USB connected until exit.
If the PS4 detects a drive but cannot share the root, try SafeHouse/PS2/Sly3.iso.
If the directory cannot be listed, try Sly3.iso at the root of the drive.
Astra Jetpack Pro and Laguna Dorata are on by default for a fresh profile.
Use Mods to disable Astra and Shaders to switch to Laguna Storm or turn effects off.
It contains no game data unless SAFEHOUSE_PS4_GAME_DATA was explicitly supplied
by the local build owner. Install only on a compatible homebrew-enabled device.
The package has not been declared a retail-compatible build by this repository.
EOF
(cd "$out" && sha256sum SafeHouse-Sly3-PS4.pkg PKG-README.txt > SHA256SUMS.txt)
