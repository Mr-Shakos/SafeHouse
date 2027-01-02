#pragma once
#include <string>

namespace cane::ps4 {
// Called before the game opens its window. Only returns an installed directory.
bool chooseDisc(std::string& path, bool installed = false);
bool directLaunch();
bool setDirectLaunch(bool enabled);
}
