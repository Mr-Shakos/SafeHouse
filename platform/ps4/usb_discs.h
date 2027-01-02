#pragma once
// Read-only discovery. The installer still verifies the selected disc executable.
#include "games.h"
#include "usb_service.h"
#include <atomic>
#include <cstdio>
#include <system_error>

namespace cane::ps4 {
namespace fs = std::filesystem;
inline constexpr char internalIsoDir[] = "/data/SafeHouse/Sly3/ISO";
enum class DiscSource { Usb, Internal };

// Keep the ISO outside both the staging directory and the committed game.
inline bool ensureIsoFolder(const fs::path& dir, std::error_code& ec) {
    fs::path parent = dir.root_path();
    for (const auto& part : dir.relative_path()) {
        parent /= part;
        const auto type = fs::symlink_status(parent, ec).type();
        if (type == fs::file_type::directory) continue;
        if (type == fs::file_type::not_found && fs::create_directory(parent, ec)) continue;
        if (!ec) ec = std::make_error_code(std::errc::not_a_directory);
        return false;
    }
    ec.clear();
    return true;
}
struct UsbDisc {
    fs::path path;
    uintmax_t size;
    fs::file_time_type modified;
    DiscIdentity identity;
    UsbMount mount{};
    DiscSource source = DiscSource::Usb;
};

struct UsbScanReport {
    enum class Issue { None, Read, Invalid, Incomplete, Unsupported };
    Issue issue = Issue::None;
    unsigned drives = 0, entries = 0, images = 0;
    int error = 0;
    bool limited = false;
    std::string serial;
    UsbServiceStatus service;
    bool internal = false;

    void failed(const std::error_code& ec) {
        if (!error && ec && ec != std::errc::no_such_file_or_directory) error = ec.value();
    }
    void reject(Issue why, const std::string& boot = {}) {
        if (why <= issue) return;
        issue = why;
        if (boot.size() == 11 && boot.find_first_not_of("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.") == std::string::npos)
            serial = boot;
    }
    std::string heading() const {
        if (internal && !drives) return "Cannot open the ISO folder";
        if (!drives && service.devices > 0) return "USB detected";
        if (!drives) return error ? "Cannot access USB" : "No USB drive visible";
        switch (issue) {
        case Issue::Unsupported: return "Unsupported disc";
        case Issue::Incomplete: return "Incomplete ISO";
        case Issue::Invalid: return "Unrecognized ISO";
        case Issue::Read: return "Cannot read ISO";
        default: return error ? "ISO scan incomplete" : "No ISO found";
        }
    }
    std::string detail() const {
        if (internal && (!drives || issue == Issue::None)) return internalIsoDir;
        if (!drives && service.devices > 0) return "The PS4 sees a drive but could not share its folder with SafeHouse.";
        if (!drives && service.devices == 0) return "The PS4 storage service found no USB drives.";
        if (!drives) return "SafeHouse could not open any USB drive on ports 0 to 7.";
        switch (issue) {
        case Issue::Unsupported: return serial.empty() ? "The disc does not match Sly 3 Europe or USA." :
            "Disc " + serial + " does not match Sly 3 Europe or USA.";
        case Issue::Incomplete: return "The ISO is too small or its disc data is incomplete.";
        case Issue::Invalid: return "The file has no readable PS2 disc or boot record.";
        case Issue::Read: return "SafeHouse found an ISO but could not read it completely.";
        default:
            if (limited) return "The scan reached its limit before finding a compatible ISO.";
            if (error) return "Some folders could not be read on this drive.";
            return "No .iso file found at the root or up to two folders deep.";
        }
    }
    std::string hint() const {
        if (internal && !drives) return "Check internal storage and folder access, then press Triangle.";
        if (internal && issue == Issue::None) return error ? "Check folder access and press Triangle to rescan." :
            "Copy your complete Sly 3 PS2 ISO here, then press Triangle.";
        if (!drives && service.devices > 0) return "Use SafeHouse/PS2/Sly3.iso. Leave USB connected until the app closes.";
        if (!drives) return "Keep the drive connected. Press Triangle to scan again.";
        if (issue != Issue::None) return "Use a complete, uncompressed Sly 3 PS2 ISO from Europe or the USA.";
        return "Try Sly3.iso at the top of the USB drive, then press Triangle.";
    }
    std::string summary() const {
        auto s = "Readable " + std::to_string(drives) + "   Entries " + std::to_string(entries)
               + "   ISO files " + std::to_string(images);
        if (error) s += "   Error " + std::to_string(error);
        if (service.devices >= 0) s += "   PS4 devices " + std::to_string(service.devices);
        if (!service.step.empty()) {
            char code[16]{};
            if (service.code) std::snprintf(code, sizeof(code), " %08X", unsigned(service.code));
            s += "   " + service.step + code;
        }
        return s;
    }
};

inline DiscIdentity inspectIso(const fs::path& path, uintmax_t size, UsbScanReport* report = nullptr) {
    using Issue = UsbScanReport::Issue;
    auto reject = [&](Issue issue, const std::string& serial = {}) {
        if (report) report->reject(issue, serial);
        return DiscIdentity{};
    };
    if (size < 64ull * 1024 * 1024 || size % kIsoSector) return reject(Issue::Incomplete);
    std::ifstream in(path, std::ios::binary);
    if (!in) return reject(Issue::Read);
    auto reader = discReader(in);
    const auto volume = readIsoVolume(reader);
    if (!volume.valid || volume.blocks < 17) return reject(in ? Issue::Invalid : Issue::Read);
    const auto end = uint64_t(volume.blocks) * kIsoSector;
    if (end > size) return reject(Issue::Incomplete);
    for (const auto& file : volume.root)
        if (uint64_t(file.sector) * kIsoSector + file.size > end) return reject(Issue::Incomplete);
    auto id = identifyDisc(reader);
    if (id.bootFile.empty()) return reject(in ? Issue::Invalid : Issue::Read);
    if (id.kind != DiscIdentity::Kind::Supported || id.game != GameId::Sly3 ||
        (id.bootFile != "SCES_534.09" && id.bootFile != "SCUS_974.64"))
        return reject(Issue::Unsupported, id.bootFile);
    const auto* exe = volume.find(id.bootFile);
    if (!exe || !exe->size) return reject(Issue::Incomplete);
    return id;
}

inline bool isoExtension(const fs::path& path) {
    auto ext = path.extension().native();
    for (auto& ch : ext) if (ch >= 'A' && ch <= 'Z') ch += 'a' - 'A';
    return ext == fs::path(".iso").native();
}
inline bool allowedDiscSource(const UsbDisc& disc) {
    if (disc.source == DiscSource::Usb) return onUsbMount(disc.path, disc.mount);
    return !disc.mount && disc.path.parent_path() == internalIsoDir &&
           disc.path.lexically_normal() == disc.path && isoExtension(disc.path);
}

// Each drive has a separate budget. Keep the report and results together so
// a rescan after hot removal never reuses a stale path or an old error.
inline std::vector<UsbDisc> scanDiscs(const std::atomic<bool>& stop, DiscSource source,
                                     const fs::path& mounts, UsbScanReport* report) {
    UsbScanReport scan;
    scan.internal = source == DiscSource::Internal;
    std::vector<UsbDisc> found;
    auto visit = [&](const fs::path& drive, const UsbMount& mounted) {
        std::error_code ec;
        if (!usbDirectory(drive, ec)) {
            scan.failed(ec);
            return false;
        }
        ++scan.drives;
        size_t entries = 0, accepted = 0;
        const auto initialImages = scan.images;
        auto inspect = [&](const fs::path& file) {
            ++scan.images;
            std::error_code err;
            const auto bytes = fs::file_size(file, err);
            if (!err) {
                auto id = inspectIso(file, bytes, &scan);
                if (id.kind != DiscIdentity::Kind::Supported) return;
                const auto stamp = fs::last_write_time(file, err);
                if (!err) {
                    found.push_back({file, bytes, stamp, std::move(id), mounted, source});
                    ++accepted;
                    return;
                }
            }
            scan.failed(err);
            scan.reject(UsbScanReport::Issue::Read);
        };
        std::vector<fs::path> folders{drive};
        for (int depth = 0; depth <= 2 && !stop && !folders.empty(); ++depth) {
            std::vector<fs::path> next;
            for (const auto& dir : folders) {
                if (stop || entries >= 2500 || accepted >= 25) break;
                visitUsbDirectory(dir, ec, [&](const fs::path& file) {
                    if (stop || entries >= 2500 || accepted >= 25) return false;
                    ++entries;
                    ++scan.entries;
                    if (file.filename().empty() || file.filename().native().front() == '.') return true;
                    std::error_code err;
                    const auto status = fs::symlink_status(file, err);
                    if (err) {
                        scan.failed(err);
                        return true;
                    }
                    if (!scan.internal && fs::is_directory(status) && depth < 2) next.push_back(file);
                    if (fs::is_regular_file(status) && isoExtension(file)) inspect(file);
                    return true;
                });
                scan.failed(ec);
                if (entries >= 2500 || accepted >= 25) scan.limited = true;
                // Some volumes accept an exact lookup even if listing failed.
                // Keep the normal no-link checks and the full ISO validation.
                if (!depth && initialImages == scan.images && !stop) {
                    for (const char* name : {"Sly3.iso", "Sly 3.iso", "SCES_534.09.iso", "SCUS_974.64.iso",
                             "Sly 3 - Honour Among Thieves (Europe) (En,Fr,De,Es,It,Nl,Pt,Sv,No,Da,Fi).iso"}) {
                        if (stop) break;
                        auto file = drive / name;
                        if (fs::is_regular_file(fs::symlink_status(file, ec))) inspect(file);
                        else scan.failed(ec);
                    }
                }
            }
            folders = std::move(next);
        }
        return true;
    };
    if (scan.internal) {
        std::error_code ec;
        if (!stop && ensureIsoFolder(mounts, ec)) visit(mounts, {});
        else scan.failed(ec);
        if (report) *report = std::move(scan);
        return found;
    }
    for (unsigned port = 0; port < 8 && !stop; ++port) {
        const auto drive = mounts / ("usb" + std::to_string(port));
        visit(drive, {});
    }
#ifdef CANE_PS4_VIDEOOUT
    // On some systems a game sees only a storage-service mapping.
    // Never use a guessed path as a substitute for that grant.
    if (!stop && mounts == "/mnt" && found.empty())
        visitUsbStorage(stop, scan.service, [&](const UsbMount& root) {
            const auto before = found.size();
            if (!visit(*root, root)) return UsbVisit::Failed;
            return found.size() > before ? UsbVisit::Found : UsbVisit::Empty;
        });
#endif
    if (report) *report = std::move(scan);
    return found;
}
inline std::vector<UsbDisc> scanUsb(const std::atomic<bool>& stop, const fs::path& mounts = "/mnt",
                                    UsbScanReport* report = nullptr) {
    return scanDiscs(stop, DiscSource::Usb, mounts, report);
}
} // namespace cane::ps4
