#pragma once

#include "usb_discs.h"
#include "../../Sly3-Release/convert.h"

namespace cane::ps4 {
// Run on the installer worker before opening a game. Return "" on success,
// "cancelled" on user cancellation, otherwise a message for the installer.
inline constexpr char confirmSpace[] = "Free space unknown. Check at least 10 GB free in PS4 Settings, then press Square.";
std::string extract(const UsbDisc& disc, const CaneConvertProgress& progress, bool spaceConfirmed = false);
}
