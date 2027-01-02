// Synthetic ISO9660 fixtures, no disc data. Run only on the host.
#include "ps4/usb_discs.h"
#include "ps4/storage.h"
#include <cassert>
#include <chrono>
#include <iostream>
#ifdef __linux__
#include <cerrno>
#include <sys/stat.h>

// Simulate the pinned SDK's unimplemented lstat, then a real access error.
static int mockError = ENOSYS;
extern "C" int __real_lstat(const char*, struct stat*) {
    errno = mockError;
    return -1;
}
extern "C" int __wrap_lstat(const char*, struct stat*);
#endif

namespace fs = std::filesystem;
constexpr size_t sector = cane::kIsoSector;

static void image(const fs::path& file, const std::string& serial, bool complete = true, uint32_t sectors = 32768)
{
    fs::create_directories(file.parent_path());
    std::vector<char> data(21 * sector);
    auto put = [](char* p, uint32_t v) {
        for (int i = 0; i < 4; ++i) p[i] = char(v >> (8 * i));
    };
    auto pvd = data.data() + 16 * sector;
    std::memcpy(pvd, "\1CD001\1", 7);
    put(pvd + 80, complete ? sectors : sectors + 1);
    put(pvd + 158, 18);
    put(pvd + 166, sector);
    auto rec = data.data() + 18 * sector;
    auto add = [&](const std::string& name, unsigned block, unsigned size) {
        rec[0] = 48;
        put(rec + 2, block);
        put(rec + 10, size);
        rec[32] = char(name.size());
        std::memcpy(rec + 33, name.data(), name.size());
        rec += 48;
    };
    const auto cnf = "BOOT2 = cdrom0:\\" + serial + ";1\r\n";
    add("SYSTEM.CNF;1", 19, unsigned(cnf.size()));
    add(serial + ";1", 20, 1);
    std::memcpy(data.data() + 19 * sector, cnf.data(), cnf.size());
    std::ofstream out(file, std::ios::binary);
    out.write(data.data(), data.size());
    out.seekp(std::streamoff(sectors) * sector - 1);
    out.put(0);
    out.close();
    assert(out);
}

int main()
{
    using namespace cane::ps4;
    VolumeInfo vol{0x20030518, 0, 0, 4096, 65536, 20000000, 6000000, 5000000};
    assert(volumeBytes(vol) == 20480000000ull);
    vol.available = 0;
    assert(volumeBytes(vol) == 0);
    vol.available = 6000001;
    assert(!volumeBytes(vol));
    vol.available = 1;
    vol.version = 0;
    assert(!volumeBytes(vol));
    vol.version = 0x20030518;
    vol.total = UINT64_MAX;
    assert(!volumeBytes(vol));
    constexpr uint64_t need = 8232036906ull + (256ull << 20);
    for (bool confirmed : {false, true}) {
        assert(spaceDecision(0, need, confirmed) == SpaceDecision::Insufficient);
        assert(spaceDecision(need - 1, need, confirmed) == SpaceDecision::Insufficient);
        assert(spaceDecision(need, need, confirmed) == SpaceDecision::Enough);
    }
    assert(spaceDecision({}, need, false) == SpaceDecision::Confirm);
    assert(spaceDecision({}, need, true) == SpaceDecision::Enough);
    std::cout << "PS4 free space tests passed\n";
    UsbServiceStatus service;
    service.record(0, 2, int32_t(0x80F40014u));
    service.record(1, 0, int32_t(0x80F4000Au));
    assert(service.results[0][2] == "80F40014" && service.results[1][0] == "80F4000A");
    assert(service.results[0][0].empty() && std::string(usbFolders[0]) == "/SafeHouse/PS2");
    assert(usbMountName("/usb00_") && usbMountName("/usb00000002_SafeHouse"));
    assert(usbMountName("/mnt/usb7") && !usbMountName("/mnt/usb8"));
    assert(!usbMountName("/usb00/../app0") && !usbMountName("/data/SafeHouse"));
#ifndef _WIN32
    {
        UsbMount mount = std::make_shared<const fs::path>("/usb01_SafeHouse");
        assert(onUsbMount("/usb01_SafeHouse/PS2/Sly3.iso", mount));
        assert(!onUsbMount("/usb01_SafeHouseElse/Sly3.iso", mount));
        assert(!onUsbMount("/usb01_SafeHouse/../usb02/Sly3.iso", mount));
        assert(!onUsbMount("/usb01_SafeHouse/Sly3.iso", {}));
        assert(onUsbMount("/mnt/usb3/Sly3.iso", {}));
        assert(!onUsbMount("/mnt/usb3/../usb4/Sly3.iso", {}));
        assert(!onUsbMount("/mnt/usb30/Sly3.iso", {}));
    }
#endif
    {
        // A removed device can leave a short final directory record.
        char record[20]{};
        record[4] = sizeof record;
        record[7] = 8;
        std::memcpy(record + 8, "Sly3.iso", 8);
        std::error_code ec;
        unsigned seen = 0;
        auto read = [&](size_t n) {
            ec.clear();
            return usbRecords(record, n, "usb", ec, [&](const fs::path& path) {
                assert(path == fs::path("usb/Sly3.iso"));
                ++seen;
                return true;
            });
        };
        assert(read(sizeof record) && !ec && seen == 1);
        for (size_t i = 1; i < sizeof record; ++i) assert(!read(i) && ec);
        record[4] = 0;
        assert(!read(sizeof record) && ec);
        record[4] = sizeof record;
        record[16] = 'x';
        assert(!read(sizeof record) && ec);
        record[16] = 0;
        record[8] = '/';
        assert(!read(sizeof record) && ec && seen == 1);
        std::cout << "USB mount scope and partial directory tests passed\n";
    }
    const auto root = fs::temp_directory_path() /
        ("safehouse-usb-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
    if (!fs::create_directory(root)) return 1;
    struct Cleanup { fs::path root; ~Cleanup() { std::error_code ec; fs::remove_all(root, ec); } } cleanup{root};
    std::atomic<bool> stop{false};
    cane::ps4::UsbScanReport report;
    using Issue = cane::ps4::UsbScanReport::Issue;
    auto scan = [&] { return cane::ps4::scanUsb(stop, root, &report); };
    assert(scan().empty() && !report.drives && !report.error);
    assert(cane::ps4::availableSpace(root).has_value());
    assert(!cane::ps4::availableSpace(root / "absent").has_value());
    fs::create_directory(root / "usb0");
    assert(scan().empty() && report.drives == 1 && !report.images && !report.error);
    const auto sample = root / "usb0/Sly3.iso";
    std::ofstream(sample) << "short copy";
    assert(scan().empty() && report.issue == Issue::Incomplete && report.images == 1);
    image(sample, "SCES_534.09", false);
    assert(scan().empty() && report.issue == Issue::Incomplete);
    image(sample, "SCUS_973.16");
    assert(scan().empty() && report.issue == Issue::Unsupported && report.serial == "SCUS_973.16");
    image(sample, "SCKA_200.63");
    assert(scan().empty() && report.detail().find("SCKA_200.63") != std::string::npos);
    fs::remove(sample);
#ifdef __linux__
    // Same size as the PAL image. The test file is sparse and contains
    // only synthetic ISO records.
    auto large = root / "usb7/Sly 3 (Europe) [test].iSo";
    image(large, "SCES_534.09", true, 2161648);
    const auto hits = scan();
    assert(hits.size() == 1 && hits.front().size == 4427055104ull && report.drives == 2);
    struct stat status{};
    assert(__wrap_lstat(large.c_str(), &status) == 0 && uint64_t(status.st_size) == hits.front().size);
    assert(__wrap_lstat(root.c_str(), &status) == 0 && S_ISDIR(status.st_mode));
    assert(__wrap_lstat(sample.c_str(), &status) != 0 && errno == ENOENT);
    mockError = EACCES;
    assert(__wrap_lstat(large.c_str(), &status) != 0 && errno == EACCES);
    mockError = ENOSYS;
    fs::create_symlink(large, sample);
    fs::create_directory_symlink(large.parent_path(), root / "usb2");
    assert(__wrap_lstat(sample.c_str(), &status) != 0 && errno == ELOOP);
    assert(!cane::ps4::availableSpace(root / "usb2"));
    assert(scan().size() == 1 && report.images == 1);
    fs::remove(sample);
    fs::remove(root / "usb2");
    fs::remove_all(root / "usb7");
    std::cout << "USB 64-bit PAL, no-follow and space checks passed\n";
#endif
    const auto pal = root / "usb0/SafeHouse/PS2/My Disc.ISO";
    const auto usa = root / "usb1/Sly3.iso";
    image(pal, "SCES_534.09");
    image(usa, "SCUS_974.64");
    image(root / "usb0/demo.iso", "SCED_538.02");
    image(root / "usb0/bad.iso", "SCES_534.09", false);
    image(root / "usb0/one/two/three/ignored.iso", "SCES_534.09");
    image(root / "usb0/.hidden/a.iso", "SCES_534.09");
    image(root / "usb0/renamed.txt", "SCES_534.09");
    std::error_code ec;
    fs::create_symlink(usa, root / "usb0/link.iso", ec);
    const auto discs = scan();
    assert(discs.size() == 2 && discs[0].path == pal && discs[1].path == usa);
    assert(discs[0].identity.bootFile == "SCES_534.09" && discs[1].identity.bootFile == "SCUS_974.64");
    stop = true;
    assert(scan().empty() && !report.drives && !report.images && report.issue == Issue::None);
    stop = false;
    fs::rename(root / "usb0", root / "removed");
    assert(scan().size() == 1);
    const auto stamp = fs::last_write_time(usa);
    image(usa, "SCES_534.09");
    fs::last_write_time(usa, stamp);
    assert(scan().at(0).identity.bootFile == "SCES_534.09");
    fs::remove(usa);
    assert(scan().empty() && report.drives == 1 && report.images == 0 && report.serial.empty());
    std::cout << "USB discovery tests passed\n";
    const auto inbox = root / "Sly3/ISO";
    auto internal = [&] { return scanDiscs(stop, DiscSource::Internal, inbox, &report); };
    assert(internal().empty() && report.internal && fs::is_directory(inbox));
    const auto local = inbox / "Sly3.iso";
    image(inbox / "Nested/Game.iso", "SCES_534.09");
    image(inbox / "Other.iso.part", "SCUS_974.64");
    image(root / "Sly3/game/Bad.iso", "SCES_534.09");
    assert(internal().empty() && !report.images);
    std::ofstream(local) << "partial";
    assert(internal().empty() && report.issue == Issue::Incomplete);
    image(local, "SCES_534.09");
    auto localDiscs = internal();
    assert(localDiscs.size() == 1 && localDiscs[0].source == DiscSource::Internal);
    auto disc = localDiscs.front();
    assert(disc.path == local && !disc.mount && !allowedDiscSource(disc));
    disc.path = fs::path(internalIsoDir) / "Sly3.iso";
    assert(allowedDiscSource(disc));
    disc.path = fs::path(internalIsoDir) / "../game/Sly3.iso";
    assert(!allowedDiscSource(disc));
    stop = true;
    assert(internal().empty() && report.internal && report.images == 0);
    stop = false;
    image(local, "SCUS_974.64");
    assert(internal().at(0).identity.bootFile == "SCUS_974.64");
    assert(scan().empty() && !report.internal && fs::exists(local));
#ifndef _WIN32
    fs::create_directory_symlink(inbox, root / "alias");
    assert(scanDiscs(stop, DiscSource::Internal, root / "alias", &report).empty() && report.error);
#endif
    std::cout << "Internal ISO tests passed\n";
}
