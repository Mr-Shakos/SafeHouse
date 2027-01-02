#pragma once
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <optional>

#if defined(__ORBIS__) || defined(__linux__)
#include <fcntl.h>
#include <sys/statfs.h>
#include <unistd.h>
#endif

namespace cane::ps4 {
enum class SpaceDecision { Enough, Insufficient, Confirm };
inline SpaceDecision spaceDecision(std::optional<uintmax_t> available, uintmax_t required, bool confirmed) {
    if (!available) return confirmed ? SpaceDecision::Enough : SpaceDecision::Confirm;
    return *available < required ? SpaceDecision::Insufficient : SpaceDecision::Enough;
}

// FreeBSD statfs version 0x20030518, used by Orbis. Only read the stable
// prefix. The SDK's libc view of statfs may have a different layout.
struct VolumeInfo {
    uint32_t version, type;
    uint64_t flags, blockSize, ioSize, total, free;
    int64_t available;
};
static_assert(sizeof(VolumeInfo) == 56);
inline std::optional<uintmax_t> volumeBytes(const VolumeInfo& info) {
    if (info.version != 0x20030518 || !info.blockSize || !info.total ||
        info.free > info.total || info.total > UINTMAX_MAX / info.blockSize) return {};
    if (info.available <= 0) return 0;
    if (uint64_t(info.available) > info.free) return {};
    return uint64_t(info.available) * info.blockSize;
}

// The SDK's statvfs can report success without populating its output.
// Use the volume containing the actual staging directory, in 64-bit bytes.
inline std::optional<uintmax_t> availableSpace(const std::filesystem::path& dir) {
#if defined(__ORBIS__) || defined(__linux__)
    const int fd = open(dir.c_str(), O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
    if (fd < 0) return {};
#ifdef __ORBIS__
    // Reserve room for the kernel's complete record including mount names.
    struct Buffer { struct statfs value; unsigned char padding[4096]; } buffer{};
    const int result = fstatfs(fd, &buffer.value);
    close(fd);
    VolumeInfo prefix{};
    if (result == 0) {
        std::memcpy(&prefix, &buffer, sizeof(prefix));
        if (auto bytes = volumeBytes(prefix)) return bytes;
    }
    buffer = {};
    if (statfs(dir.c_str(), &buffer.value) != 0) return {};
    std::memcpy(&prefix, &buffer, sizeof(prefix));
    return volumeBytes(prefix);
#else
    struct statfs info{};
    const int result = fstatfs(fd, &info);
    close(fd);
    if (result != 0 || !info.f_bsize || !info.f_blocks) return {};
    if (info.f_bavail <= 0) return 0;
    const uintmax_t blocks = info.f_bavail;
    if (blocks > info.f_blocks || blocks > UINTMAX_MAX / info.f_bsize) return {};
    return blocks * info.f_bsize;
#endif
#else
    std::error_code ec;
    const auto bytes = std::filesystem::space(dir, ec).available;
    if (ec || bytes == uintmax_t(-1)) return {};
    return bytes;
#endif
}
} // namespace cane::ps4
