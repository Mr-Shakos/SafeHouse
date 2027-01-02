# OpenOrbis PS4 configuration.
#
# This exposes both the verified USB/VideoOut diagnostic and an explicit full
# Sly 3 target. The latter uses only OpenOrbis-compatible platform layers and
# fails closed when a real PS4 multimedia dependency is missing; it never
# silently substitutes desktop services or a no-audio stub.

if(NOT CMAKE_HOST_SYSTEM_NAME STREQUAL "Linux")
  message(FATAL_ERROR "CANE_PS4 requires a Linux host with the OpenOrbis tools")
endif()

set(OO_PS4_TOOLCHAIN "$ENV{OO_PS4_TOOLCHAIN}" CACHE PATH
    "OpenOrbis PS4 toolchain root (must contain link.x and include/orbis)")
if(NOT OO_PS4_TOOLCHAIN OR NOT EXISTS "${OO_PS4_TOOLCHAIN}/link.x" OR
   NOT EXISTS "${OO_PS4_TOOLCHAIN}/include/orbis/Pad.h")
  message(FATAL_ERROR
    "Set OO_PS4_TOOLCHAIN to an OpenOrbis toolchain containing link.x and include/orbis/Pad.h")
endif()

set(SAFEHOUSE_PS4_DRIVER_ROOT "${CMAKE_BINARY_DIR}/ps4-driver" CACHE PATH
    "Directory containing the previously built PS4 RADV libraries")
if(NOT EXISTS "${SAFEHOUSE_PS4_DRIVER_ROOT}/lib/radv.o")
  message(FATAL_ERROR
    "Missing ${SAFEHOUSE_PS4_DRIVER_ROOT}/lib/radv.o; run the pinned PS4 driver build first")
endif()

find_program(SAFEHOUSE_PS4_BASH bash REQUIRED)
find_program(SAFEHOUSE_PS4_PYTHON python3 REQUIRED)
find_program(SAFEHOUSE_PS4_GLSLANG glslangValidator REQUIRED)
set(_safehouse_ps4_diag_default ON)
if(CANE_PS4_GAME)
  set(_safehouse_ps4_diag_default OFF)
endif()
option(SAFEHOUSE_PS4_BUILD_DIAGNOSTIC "Build the standalone PS4 diagnostic" ${_safehouse_ps4_diag_default})
option(SAFEHOUSE_PS4_BUILD_PKG "Build the OpenOrbis diagnostic PKG" ON)
if(SAFEHOUSE_PS4_BUILD_PKG)
  find_program(SAFEHOUSE_PS4_CREATE_FSELF create-fself HINTS "${OO_PS4_TOOLCHAIN}/bin/linux" REQUIRED)
  find_program(SAFEHOUSE_PS4_CREATE_GP4 create-gp4 HINTS "${OO_PS4_TOOLCHAIN}/bin/linux" REQUIRED)
  find_program(SAFEHOUSE_PS4_PKGTOOL PkgTool.Core HINTS "${OO_PS4_TOOLCHAIN}/bin/linux" REQUIRED)
endif()

set(SAFEHOUSE_PS4_KIT_ROOT "${CMAKE_CURRENT_LIST_DIR}/../build/ps4-kit" CACHE PATH
    "PS4 Kit checkout containing gpu/ps4_vk_wsi.cpp and its headers")
if(NOT EXISTS "${SAFEHOUSE_PS4_KIT_ROOT}/gpu/ps4_vk_wsi.cpp")
  message(FATAL_ERROR
    "Missing ${SAFEHOUSE_PS4_KIT_ROOT}/gpu/ps4_vk_wsi.cpp; fetch the pinned PS4 Kit before configuring")
endif()

set(SAFEHOUSE_PS4_BUILD_ROOT "${CMAKE_BINARY_DIR}/ps4-build" CACHE PATH
    "Output directory for the PS4 port-check and package-input artifacts")
file(MAKE_DIRECTORY "${SAFEHOUSE_PS4_BUILD_ROOT}")

set(_ps4_env
  "BUILD_ROOT=${SAFEHOUSE_PS4_BUILD_ROOT}"
  "OPENORBIS=${OO_PS4_TOOLCHAIN}"
  "PSB=${SAFEHOUSE_PS4_DRIVER_ROOT}"
  "PS4_KIT_ROOT=${SAFEHOUSE_PS4_KIT_ROOT}"
  "GLSLANG_VALIDATOR=${SAFEHOUSE_PS4_GLSLANG}"
  "CREATE_FSELF=${SAFEHOUSE_PS4_CREATE_FSELF}"
  "CREATE_GP4=${SAFEHOUSE_PS4_CREATE_GP4}"
  "PKGTOOL_CORE=${SAFEHOUSE_PS4_PKGTOOL}"
  "GITHUB_SHA=${CANE_GIT_HASH}")
set(_ps4_package_step)
set(_ps4_package_dependency)
if(SAFEHOUSE_PS4_BUILD_PKG)
  set(_ps4_package_step
    COMMAND ${CMAKE_COMMAND} -E env ${_ps4_env}
            "${SAFEHOUSE_PS4_BASH}" "${CMAKE_SOURCE_DIR}/scripts/playstation/package-openorbis.sh")
  set(_ps4_package_dependency "${CMAKE_SOURCE_DIR}/scripts/playstation/package-openorbis.sh")
endif()

if(SAFEHOUSE_PS4_BUILD_DIAGNOSTIC)
add_custom_command(
  OUTPUT "${SAFEHOUSE_PS4_BUILD_ROOT}/ps4-package-input/SafeHouse-PS4-USB-Test.elf"
  COMMAND ${CMAKE_COMMAND} -E env ${_ps4_env}
          "${SAFEHOUSE_PS4_BASH}" "${CMAKE_SOURCE_DIR}/scripts/playstation/check-port.sh" ps4
  COMMAND ${CMAKE_COMMAND} -E env ${_ps4_env}
          "${SAFEHOUSE_PS4_BASH}" "${CMAKE_SOURCE_DIR}/scripts/playstation/link-probe.sh"
  COMMAND ${CMAKE_COMMAND} -E env ${_ps4_env}
          "${SAFEHOUSE_PS4_BASH}" "${CMAKE_SOURCE_DIR}/scripts/playstation/package-input.sh"
  ${_ps4_package_step}
  COMMAND ${CMAKE_COMMAND} -E echo
          "PS4 package input is ready; any PKG is diagnostic-only, not the full SafeHouse game."
  DEPENDS
    "${CMAKE_SOURCE_DIR}/scripts/playstation/check-port.sh"
    "${CMAKE_SOURCE_DIR}/scripts/playstation/link-probe.sh"
    "${CMAKE_SOURCE_DIR}/scripts/playstation/package-input.sh"
    ${_ps4_package_dependency}
    "${CMAKE_SOURCE_DIR}/scripts/playstation/videoout_probe.cpp"
    "${CMAKE_SOURCE_DIR}/scripts/playstation/probe_runtime.cpp"
    "${CMAKE_SOURCE_DIR}/platform/ps4/installer.h"
    "${CMAKE_SOURCE_DIR}/platform/ps4/usb_discs.h"
    "${CMAKE_SOURCE_DIR}/platform/ps4/usb_service.h"
    "${CMAKE_SOURCE_DIR}/platform/ps4/usb_service.cpp"
    "${CMAKE_SOURCE_DIR}/platform/ps4/filesystem_compat.cpp"
  WORKING_DIRECTORY "${CMAKE_SOURCE_DIR}"
  VERBATIM)

add_custom_target(SafeHouse-PS4-PackageInput ALL
  DEPENDS "${SAFEHOUSE_PS4_BUILD_ROOT}/ps4-package-input/SafeHouse-PS4-USB-Test.elf")
set_property(TARGET SafeHouse-PS4-PackageInput PROPERTY DESCRIPTION
  "Build the verified OpenOrbis PS4 diagnostic and package-input manifest")
endif()

if(CANE_PS4_GAME)
  # OpenOrbis 0.5.4 only collects unsuffixed data and constructor sections.
  # Follow ps4-kit.cmake for libc++ priorities and per-symbol Mesa/TLS data,
  # leaving the installed toolchain and the diagnostic target untouched.
  set(_ps4_ld_input "${OO_PS4_TOOLCHAIN}/link.x")
  set(_ps4_ld_output "${CMAKE_BINARY_DIR}/sly3-link.x")
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${_ps4_ld_input}")
  file(READ "${_ps4_ld_input}" _ps4_ld)
  foreach(_section IN ITEMS .init_array .data .tdata .tbss)
    set(_match "*(${_section})")
    string(FIND "${_ps4_ld}" "${_match}" _position)
    if(_position EQUAL -1)
      message(FATAL_ERROR "Unexpected OpenOrbis linker script, missing ${_match}")
    endif()
    if(_section STREQUAL ".init_array")
      set(_replacement "KEEP(*(SORT_BY_INIT_PRIORITY(.init_array.*))); KEEP(*(.init_array))")
    else()
      set(_replacement "*(${_section} ${_section}.*)")
    endif()
    string(REPLACE "${_match}" "${_replacement}" _ps4_ld "${_ps4_ld}")
  endforeach()
  file(CONFIGURE OUTPUT "${_ps4_ld_output}" CONTENT "@_ps4_ld@" @ONLY)
  string(REPLACE "--script=${_ps4_ld_input}" "--script=${_ps4_ld_output}"
    CMAKE_EXE_LINKER_FLAGS "${CMAKE_EXE_LINKER_FLAGS}")
  string(FIND "${CMAKE_EXE_LINKER_FLAGS}" "--script=${_ps4_ld_output}" _position)
  if(_position EQUAL -1)
    message(FATAL_ERROR "Sly 3 must use the PS4 game linker script")
  endif()
  # This is the real Sly 3 target, separate from the USB diagnostic.  Its
  # configure step fails loudly when PS4 FFmpeg or the Orbis SDL dependency is
  # absent; it never falls back to desktop libraries or silent stubs.
  set(SLY3_GUEST_PLATFORM ps4 CACHE STRING "Sly 3 guest platform" FORCE)
  set(SLY3_VULKAN ON CACHE BOOL "Sly 3 Vulkan renderer" FORCE)
  set(SLY_RUNTIME ON CACHE BOOL "Native Sly 3 services" FORCE)
  set(SLY_RUNTIME_WASM ON CACHE BOOL "Metered WAMR interpreter" FORCE)
  set(SLY_RUNTIME_BEHAVIOR ON CACHE BOOL "Approved guest packages" FORCE)
  add_subdirectory("${CMAKE_SOURCE_DIR}/Sly3-Release" "${CMAKE_BINARY_DIR}/sly3-ps4")
  set_property(TARGET Sly3-Release APPEND PROPERTY LINK_DEPENDS "${_ps4_ld_output}")
  if(NOT TARGET Sly3-Release)
    message(FATAL_ERROR "CANE_PS4_GAME did not create the Sly3-Release target")
  endif()
  add_custom_target(SafeHouse-PS4-Sly3 ALL DEPENDS Sly3-Release)
  set_property(TARGET SafeHouse-PS4-Sly3 PROPERTY DESCRIPTION
    "Build the full Sly 3 OpenOrbis executable (package staging is separate)")
  option(SAFEHOUSE_PS4_BUILD_SLY3_PKG "Package the full Sly 3 OpenOrbis executable" ON)
  if(SAFEHOUSE_PS4_BUILD_SLY3_PKG)
    find_program(SAFEHOUSE_PS4_CONVERT NAMES magick convert REQUIRED)
    set(_ps4_art "${CMAKE_SOURCE_DIR}/launcher/assets/steam/sly3")
    set(_ps4_profiles "${CMAKE_SOURCE_DIR}/downloads/slyforge-sdk/samples/shader-studio/profiles")
    set(SAFEHOUSE_PS4_GAME_DATA "" CACHE PATH
        "Private Sly 3 data directory to include in the PS4 package (never committed)")
    # Keep the full-game package beside the diagnostic output.  The workflow
    # uploads SAFEHOUSE_PS4_BUILD_ROOT/ps4-sly3-package, so do not silently
    # nest this artifact below CMAKE_BINARY_DIR when the two roots differ.
    set(SAFEHOUSE_PS4_SLY3_PKG_ROOT "${SAFEHOUSE_PS4_BUILD_ROOT}/ps4-sly3-package")
    add_custom_command(
      OUTPUT "${SAFEHOUSE_PS4_SLY3_PKG_ROOT}/SafeHouse-Sly3-PS4.pkg"
      COMMAND ${CMAKE_COMMAND} -E env
              "BUILD_ROOT=${SAFEHOUSE_PS4_BUILD_ROOT}"
              "OPENORBIS=${OO_PS4_TOOLCHAIN}"
              "CREATE_FSELF=${SAFEHOUSE_PS4_CREATE_FSELF}"
              "CREATE_GP4=${SAFEHOUSE_PS4_CREATE_GP4}"
              "PKGTOOL_CORE=${SAFEHOUSE_PS4_PKGTOOL}"
              "PS4_CONVERT=${SAFEHOUSE_PS4_CONVERT}"
              "PS4_KIT_ROOT=${SAFEHOUSE_PS4_KIT_ROOT}"
              "SAFEHOUSE_PS4_GAME_ELF=$<TARGET_FILE:Sly3-Release>"
              "SAFEHOUSE_PS4_GAME_DATA=${SAFEHOUSE_PS4_GAME_DATA}"
              "${SAFEHOUSE_PS4_BASH}" "${CMAKE_SOURCE_DIR}/scripts/playstation/package-sly3-openorbis.sh"
      DEPENDS Sly3-Release "${CMAKE_SOURCE_DIR}/scripts/playstation/package-sly3-openorbis.sh"
              "${CMAKE_SOURCE_DIR}/scripts/playstation/package_tree.py"
              "${CMAKE_SOURCE_DIR}/scripts/playstation/check_package.py"
              "${SAFEHOUSE_PS4_KIT_ROOT}/toolchain/check-oelf.cmake"
              "${OO_PS4_TOOLCHAIN}/src/modules/libc.prx"
              "${OO_PS4_TOOLCHAIN}/src/modules/libSceFios2.prx"
              "${OO_PS4_TOOLCHAIN}/src/modules/right.sprx"
              "${_ps4_art}/icon.png" "${_ps4_art}/hero.jpg"
              "${CMAKE_SOURCE_DIR}/downloads/slyforge-sdk/samples/astra-jetpack-pro/dist/astra-jetpack-pro.sly3mod"
              "${_ps4_profiles}/laguna-dorata/post.frag"
              "${_ps4_profiles}/laguna-storm/post.frag"
      VERBATIM)
    add_custom_target(SafeHouse-PS4-Sly3-PKG ALL
      DEPENDS "${SAFEHOUSE_PS4_SLY3_PKG_ROOT}/SafeHouse-Sly3-PS4.pkg")
    add_dependencies(SafeHouse-PS4-Sly3-PKG Sly3-Release)
    set_property(TARGET SafeHouse-PS4-Sly3-PKG PROPERTY DESCRIPTION
      "Build the Sly 3 OpenOrbis development PKG; private game data is optional")
  endif()
  message(STATUS "SafeHouse PS4: full Sly 3 target enabled")
endif()

if(SAFEHOUSE_PS4_BUILD_DIAGNOSTIC)
  message(STATUS "SafeHouse PS4: OpenOrbis diagnostic target enabled")
endif()
message(STATUS "SafeHouse PS4: package output is ${SAFEHOUSE_PS4_BUILD_ROOT}/ps4-package-input")
