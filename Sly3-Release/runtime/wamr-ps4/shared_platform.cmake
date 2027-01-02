# OpenOrbis uses a FreeBSD target triple but has its own libc and thread API.
add_definitions(-DBH_PLATFORM_PS4)
include_directories("${CMAKE_CURRENT_LIST_DIR}" "${SHARED_DIR}/platform/include")
set(PLATFORM_SHARED_SOURCE "${CMAKE_CURRENT_LIST_DIR}/platform.c")
