// libc++ also uses lstat internally for directory entries, manifest checks
// and staging cleanup. OpenOrbis v0.5.4 can resolve it to musl's fstatat
// stub. Keep a working native lstat and never silently follow a link.
#include <cerrno>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

extern "C" int __real_lstat(const char*, struct stat*);

extern "C" int __wrap_lstat(const char* path, struct stat* out) {
    const int result = __real_lstat(path, out);
    if (result == 0 || errno != ENOSYS) return result;

    const int fd = open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
    if (fd < 0) return -1;
    const int rc = fstat(fd, out);
    const int saved = errno;
    close(fd);
    errno = saved;
    return rc;
}
