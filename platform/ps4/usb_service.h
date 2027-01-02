#pragma once
#include <atomic>
#include <array>
#include <cstdio>
#include <cstring>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <memory>
#include <string>
#include <system_error>

namespace cane::ps4 {
// The lifetime of the returned path owns the OS mapping. Only a selected
// image needs to retain it while inspecting or converting disc sectors.
using UsbMount = std::shared_ptr<const std::filesystem::path>;
inline constexpr const char* usbFolders[] = {"/SafeHouse/PS2", "/SafeHouse", "/"};
struct UsbServiceStatus {
    int devices = -1;
    std::string step;
    int32_t code = 0;
    std::array<std::array<std::string, 3>, 8> results{};
    void record(size_t device, size_t folder, int32_t rc) {
        char value[12]{};
        std::snprintf(value, sizeof(value), "%08X", unsigned(rc));
        results[device][folder] = value;
    }
};
enum class UsbVisit { Failed, Empty, Found };
using UsbVisitor = std::function<UsbVisit(const UsbMount&)>;

inline bool usbMountName(const std::string& path) {
    // Accept only the application's assigned USB mount, never a path from
    // the disc, another title's directory or an arbitrary system location.
    if (path.size() == 9 && path.compare(0, 8, "/mnt/usb") == 0)
        return path[8] >= '0' && path[8] <= '7';
    return path.size() >= 5 && path.size() <= 127 && path.compare(0, 4, "/usb") == 0 &&
           path[4] >= '0' && path[4] <= '9' &&
           path.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-", 4) == std::string::npos;
}
inline bool onUsbMount(const std::filesystem::path& file, const UsbMount& mount) {
    if (!file.is_absolute() || file != file.lexically_normal() || file.filename().empty()) return false;
    if (mount) {
        if (!usbMountName(mount->generic_string())) return false;
        const auto relative = file.lexically_relative(*mount);
        return !relative.empty() && *relative.begin() != ".." && *relative.begin() != ".";
    }
    const auto relative = file.lexically_relative("/mnt");
    if (relative.empty() || !relative.has_parent_path()) return false;
    const auto name = relative.begin()->string();
    return name.size() == 4 && name.compare(0, 3, "usb") == 0 && name[3] >= '0' && name[3] <= '7';
}

void visitUsbStorage(const std::atomic<bool>& stop, UsbServiceStatus& status, const UsbVisitor& visit);
using UsbFileVisitor = std::function<bool(const std::filesystem::path&)>;

// OpenOrbis uses the BSD dirent layout. Bound each variable-sized record
// before reading its name. A short read during removal must end the scan.
inline bool usbRecords(const char* data, size_t size, const std::filesystem::path& dir,
                       std::error_code& ec, const UsbFileVisitor& visit) {
    while (size) {
        uint16_t length = 0;
        if (size >= 8) std::memcpy(&length, data + 4, sizeof(length));
        if (length < 9 || length > size) break;
        const auto n = static_cast<unsigned char>(data[7]);
        const char* name = data + 8;
        if (8u + n >= length || name[n] || std::memchr(name, 0, n) || std::memchr(name, '/', n)) break;
        if (n && !(n == 1 && name[0] == '.') && !(n == 2 && name[0] == '.' && name[1] == '.') &&
            !visit(dir / std::string(name, n))) return false;
        data += length;
        size -= length;
    }
    if (!size) return true;
    ec = std::make_error_code(std::errc::io_error);
    return false;
}

#ifdef CANE_PS4_VIDEOOUT
bool usbDirectory(const std::filesystem::path& dir, std::error_code& ec);
void visitUsbDirectory(const std::filesystem::path& dir, std::error_code& ec, const UsbFileVisitor& visit);
#else
inline bool usbDirectory(const std::filesystem::path& dir, std::error_code& ec) {
    return std::filesystem::is_directory(std::filesystem::symlink_status(dir, ec));
}
inline void visitUsbDirectory(const std::filesystem::path& dir, std::error_code& ec, const UsbFileVisitor& visit) {
    if (!usbDirectory(dir, ec)) return;
    std::filesystem::directory_iterator it(dir, ec), end;
    for (; !ec && it != end && visit(it->path()); it.increment(ec)) {}
}
#endif
} // namespace cane::ps4
