#!/usr/bin/env bash
# Build the launcher's immutable, tightly sized RGBA sprites from shared artwork.
set -euo pipefail
out=$1
assets=$2
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
converter=convert
if command -v magick >/dev/null; then converter=magick; fi
sprite() {
    local id=$1 path=$2 size=$3 w h
    "$converter" "$assets/$path" -trim +repage -resize "$size" -colorspace sRGB -alpha on -depth 8 "$tmp/$id.png"
    read -r w h < <("$converter" "$tmp/$id.png" -format '%w %h\n' info:)
    "$converter" "$tmp/$id.png" -depth 8 "rgba:$tmp/$id.bin"
    test "$(wc -c < "$tmp/$id.bin")" -eq "$((4*w*h))"
    xxd -i -n "${id}Bytes" "$tmp/$id.bin" | sed -e 's/^unsigned char/inline constexpr unsigned char/' -e '/^unsigned int/d'
    echo "inline constexpr Image $id{$w, $h, ${id}Bytes};"
}
{
    echo '#pragma once'
    echo 'namespace ps4art { struct Image { int width, height; const unsigned char* rgba; };'
    sprite safehouse safehouse-logo.png 145x80
    sprite sly1 games/sly1-logo.png 145x80
    sprite sly2 games/sly2-logo.png 145x80
    sprite sly3 games/sly3-logo.png 460x270
    echo '}'
} > "$tmp/art.h"
mv "$tmp/art.h" "$out"
