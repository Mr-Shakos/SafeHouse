#pragma once
#include <string>

extern "C" void ps4_boot_trace(const char* line);
extern "C" void ps4_start_log();

namespace cane::ps4 {
// Called before the game opens its window. Only returns an installed directory.
bool chooseDisc(std::string& path, bool installed = false);
bool directLaunch();
bool setDirectLaunch(bool enabled);
}
