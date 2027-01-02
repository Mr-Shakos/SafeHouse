#!/usr/bin/env bash
# Build only the FFmpeg libraries used by Sly3's PSS/FLAC path for OpenOrbis.
# This is a build dependency, not a game-data or asset downloader.  The
# resulting prefix is local to the build directory and is never committed.
set -euo pipefail
export LC_ALL=C

: "${OPENORBIS:?Set OPENORBIS to the OpenOrbis toolchain root}"
build_root="${BUILD_ROOT:-$PWD/build}"
prefix="${SAFEHOUSE_PS4_FFMPEG_ROOT:-$build_root/ps4-ffmpeg}"
src_root="$build_root/third_party"
src="$src_root/ffmpeg-6.1.1"
mkdir -p "$src_root" "$prefix"

if [[ ! -f "$src/configure" ]]; then
    rm -rf "$src" "$src_root/ffmpeg-src"
    git clone --filter=blob:none --no-checkout https://github.com/FFmpeg/FFmpeg.git "$src_root/ffmpeg-src"
    git -C "$src_root/ffmpeg-src" checkout --detach 6f4048827982a8f48f71f551a6e1ed2362816eec
    mv "$src_root/ffmpeg-src" "$src"
fi

cc="clang --target=x86_64-pc-freebsd12-elf --sysroot=$OPENORBIS"
cxx="clang++ --target=x86_64-pc-freebsd12-elf --sysroot=$OPENORBIS"
common="-fPIC -funwind-tables -march=btver2 -D_BSD_SOURCE=1 -isystem $OPENORBIS/include"
export CC="$cc $common"
export CXX="$cxx $common -nostdinc++ -isystem $OPENORBIS/include/c++/v1"

# Ubuntu's runner installs the versioned LLVM 18 tools.  Resolve those names
# explicitly so configure never falls back to the host binutils by accident.
llvm_tool() {
    command -v "$1-18" 2>/dev/null || command -v "$1" 2>/dev/null
}
export AR="${AR:-$(llvm_tool llvm-ar)}"
export NM="${NM:-$(llvm_tool llvm-nm)}"
export RANLIB="${RANLIB:-$(llvm_tool llvm-ranlib)}"
export STRIP="${STRIP:-$(llvm_tool llvm-strip)}"
for tool in "$AR" "$NM" "$RANLIB" "$STRIP"; do
    test -x "$tool"
done

cd "$src"
if [[ ! -f "$prefix/lib/libavcodec.a" || "${SAFEHOUSE_PS4_FFMPEG_RECONFIGURE:-0}" == 1 ]] ||
   ! grep -qx '#define CONFIG_FLAC_ENCODER 1' config_components.h; then
    make distclean >/dev/null 2>&1 || true
    ./configure \
        --prefix="$prefix" \
        --enable-cross-compile --cross-prefix= \
        --arch=x86_64 --cpu=btver2 --target-os=freebsd \
        --disable-shared --enable-static \
        --disable-programs --disable-doc --disable-debug \
        --disable-avdevice --disable-avformat --disable-avfilter --disable-postproc \
        --disable-network --disable-hwaccels --disable-muxers \
        --disable-x86asm --disable-runtime-cpudetect \
        --disable-everything \
        --enable-avcodec --enable-avutil --enable-swscale \
        --enable-decoder=mpeg2video --enable-decoder=flac \
        --enable-encoder=flac \
        --enable-parser=mpeg2video --enable-parser=flac \
        --enable-protocol=file \
        --cc="$CC" --cxx="$CXX" --ar="$AR" --nm="$NM" --ranlib="$RANLIB" --strip="$STRIP" \
        --extra-cflags="$common" \
        --extra-ldflags="-nostdlib -fuse-ld=lld -Wl,--no-dynamic-linker -Wl,-m,elf_x86_64 -Wl,-pie -Wl,--script=$OPENORBIS/link.x -Wl,--eh-frame-hdr -L$OPENORBIS/lib $OPENORBIS/lib/crt1.o -lc -lkernel -lSceLibcInternal $OPENORBIS/lib/libclang_rt.builtins-x86_64.a"

    # The OpenOrbis libc has no BSD sysctl header or implementation.  FFmpeg's
    # FreeBSD probe enables it by target default, but CPU-count probing is not
    # needed (runtime cpudetect is disabled above).  Keep the generated config
    # honest instead of carrying a host-only include into the console build.
    sed -i -E 's/^#define HAVE_SYSCTL 1$/#define HAVE_SYSCTL 0/' config.h
fi
# PAL converts dialogue and movie audio to FLAC during installation.
grep -qx '#define CONFIG_FLAC_ENCODER 1' config_components.h
grep -q 'ff_flac_encoder' libavcodec/codec_list.c
make -j"${JOBS:-$(nproc)}" libavcodec/libavcodec.a libavutil/libavutil.a libswscale/libswscale.a
make install-libs install-headers
test -s "$prefix/lib/libavcodec.a"
test -s "$prefix/lib/libavutil.a"
test -s "$prefix/lib/libswscale.a"
"$NM" --defined-only "$prefix/lib/libavcodec.a" | grep -E '[[:space:]]ff_flac_encoder$'
printf 'OpenOrbis FFmpeg prefix: %s\n' "$prefix"
