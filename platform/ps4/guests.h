#pragma once
#include <string>
#include <vector>

namespace ps4guests {
struct Entry {
    std::string name;
    bool usb, active, supported;
    std::vector<std::string> permissions;
};
void refresh();
void seedAstra();
const std::vector<Entry>& entries();
std::string install(size_t index);
std::string setEnabled(size_t index, bool enabled);
}
