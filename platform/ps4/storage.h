#pragma once
#include <cstdint>
#include <filesystem>
#include <optional>

#if defined(__ORBIS__) || defined(__linux__)
#include <fcntl.h>
#include <sys/statfs.h>
#include <unistd.h>
#endif

namespace cane::ps4 {
// The SDK's statvfs can report success without populating its output.
// Use the volume containing the actual staging directory, in 64-bit bytes.
inline std::optional<uintmax_t> availableSpace(const std::filesystem::path& dir) {
#if defined(__ORBIS__) || defined(__linux__)
    const int fd = open(dir.c_str(), O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
    if (fd < 0) return {};
    struct statfs info{};
    const int result = fstatfs(fd, &info);
    close(fd);
    if (result != 0 || !info.f_bsize || !info.f_blocks) return {};
    if (info.f_bavail <= 0) return 0;
    const uintmax_t blocks = info.f_bavail;
    if (blocks > info.f_blocks || blocks > UINTMAX_MAX / info.f_bsize) return {};
    return blocks * info.f_bsize;
#else
    std::error_code ec;
    const auto bytes = std::filesystem::space(dir, ec).available;
    if (ec || bytes == uintmax_t(-1)) return {};
    return bytes;
#endif
}
} // namespace cane::ps4
