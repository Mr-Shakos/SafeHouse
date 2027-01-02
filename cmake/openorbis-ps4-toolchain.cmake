# OpenOrbis toolchain description used by the SafeHouse PS4 targets.  The ELF
# link deliberately mirrors the official OpenOrbis sample: crt1/crti/crtn,
# link.x and the PS4 runtime archives are explicit, so CMake cannot silently
# produce a host ELF or inject Linux/FreeBSD startup objects.

set(CMAKE_SYSTEM_NAME FreeBSD)
set(CMAKE_SYSTEM_PROCESSOR x86_64)
# orbis-ports' SDL2 and other console ports use this explicit platform
# switch; CMAKE_SYSTEM_NAME alone is intentionally not enough for the
# x86_64-pc-freebsd12-elf target.
set(PS4 TRUE CACHE BOOL "OpenOrbis PS4 target" FORCE)
set(OO_PS4_TOOLCHAIN "$ENV{OO_PS4_TOOLCHAIN}" CACHE PATH
    "OpenOrbis PS4 toolchain root")
if(NOT OO_PS4_TOOLCHAIN)
  message(FATAL_ERROR "Set OO_PS4_TOOLCHAIN to the OpenOrbis toolchain root")
endif()

set(CMAKE_C_COMPILER clang-18 CACHE FILEPATH "OpenOrbis C compiler")
set(CMAKE_CXX_COMPILER clang++-18 CACHE FILEPATH "OpenOrbis C++ compiler")
set(CMAKE_C_COMPILER_TARGET x86_64-pc-freebsd12-elf)
set(CMAKE_CXX_COMPILER_TARGET x86_64-pc-freebsd12-elf)
set(CMAKE_SYSROOT "${OO_PS4_TOOLCHAIN}" CACHE PATH
    "OpenOrbis sysroot used for headers and library discovery" FORCE)
set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)
set(CMAKE_POSITION_INDEPENDENT_CODE OFF CACHE BOOL
    "OpenOrbis uses the PS4 link script for the final executable" FORCE)
set(CMAKE_C_FLAGS_INIT
    "--target=x86_64-pc-freebsd12-elf -fPIC -funwind-tables -march=btver2 -D_BSD_SOURCE=1 -isystem${OO_PS4_TOOLCHAIN}/include")
set(CMAKE_CXX_FLAGS_INIT
    "--target=x86_64-pc-freebsd12-elf -fPIC -funwind-tables -march=btver2 -D_BSD_SOURCE=1 -nostdinc++ -isystem${OO_PS4_TOOLCHAIN}/include/c++/v1 -isystem${OO_PS4_TOOLCHAIN}/include")
set(CMAKE_EXE_LINKER_FLAGS_INIT
    "-nostdlib -fuse-ld=lld -Wl,--no-dynamic-linker -Wl,-m,elf_x86_64 -Wl,-pie -Wl,--script=${OO_PS4_TOOLCHAIN}/link.x -Wl,--eh-frame-hdr -L${OO_PS4_TOOLCHAIN}/lib")

# CMake normally adds the host C/C++ runtime after the target objects.  That is
# unsafe for Orbis, so provide the exact static runtime group used by the
# OpenOrbis samples.  The group is repeated on every executable link by CMake;
# static archives remain order-independent inside it.
set(CMAKE_C_STANDARD_LIBRARIES_INIT
    "${OO_PS4_TOOLCHAIN}/lib/crt1.o ${OO_PS4_TOOLCHAIN}/lib/crti.o -Wl,--start-group -lc -lkernel -lSceLibcInternal ${OO_PS4_TOOLCHAIN}/lib/libclang_rt.builtins-x86_64.a -Wl,--end-group ${OO_PS4_TOOLCHAIN}/lib/crtn.o")
set(CMAKE_CXX_STANDARD_LIBRARIES_INIT
    "${OO_PS4_TOOLCHAIN}/lib/crt1.o ${OO_PS4_TOOLCHAIN}/lib/crti.o -Wl,--start-group -lc++ -lc++abi -lunwind -lc -lkernel -lSceLibcInternal ${OO_PS4_TOOLCHAIN}/lib/libclang_rt.builtins-x86_64.a -Wl,--end-group ${OO_PS4_TOOLCHAIN}/lib/crtn.o")
