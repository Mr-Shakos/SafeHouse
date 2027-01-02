// Runtime glue shared by the OpenOrbis game and display test.
#include <orbis/libkernel.h>
#include <pthread.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <unistd.h>
#include <fcntl.h>
#include <atomic>

namespace {
std::atomic<int> bootFile{-1};
std::atomic<unsigned> bootLines{0};
}

extern "C" void ps4_start_log()
{
    // Called after the writable profile directory exists. A read-only
    // profile must not make diagnostics a new startup dependency.
#ifdef O_NOFOLLOW
    int fd = open("/data/SafeHouse/Sly3/boot.log", O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, 0600);
    if (fd >= 0) bootFile.store(fd);
#endif
}
extern "C" void ps4_boot_trace(const char* line)
{
    if (!line) return;
    char buf[384];
    const size_t n = strnlen(line, sizeof(buf) - 1);
    std::memcpy(buf, line, n);
    buf[n] = '\n';
    (void)write(STDERR_FILENO, buf, n + 1);
    int fd = bootFile.load();
    if (fd >= 0 && bootLines.fetch_add(1) < 32)
        (void)write(fd, buf, n + 1);
}

extern "C" void ps4_boost_thread()
{
    // Match PS4 Kit's submit-thread default, without lowering an existing priority.
    auto self = scePthreadSelf();
    int32_t priority = 0;
    if (scePthreadGetprio(self, &priority) == 0 && priority > 650)
        scePthreadSetprio(self, 650);
}

namespace {
struct Destructor {
    void (*fn)(void*);
    void* arg;
    Destructor* next;
};
pthread_key_t key;
pthread_once_t once = PTHREAD_ONCE_INIT;
int keyError = -1;

// POSIX clears the key before this callback. Restore the rest of the stack
// before calling user code, so a destructor can register a new one in turn.
void drain(void* value)
{
    auto* entry = static_cast<Destructor*>(value);
    while (entry) {
        if (pthread_setspecific(key, entry->next) != 0) std::abort();
        entry->fn(entry->arg);
        std::free(entry);
        entry = static_cast<Destructor*>(pthread_getspecific(key));
    }
}
void createKey() { keyError = pthread_key_create(&key, drain); }
}

// The probe is statically linked and never unloads a module.
extern "C" int __cxa_thread_atexit_impl(void (*fn)(void*), void* arg, void*)
{
    if (!fn || pthread_once(&once, createKey) != 0 || keyError != 0) return -1;
    auto* entry = static_cast<Destructor*>(std::malloc(sizeof(Destructor)));
    if (!entry) return -1;
    *entry = {fn, arg, static_cast<Destructor*>(pthread_getspecific(key))};
    if (pthread_setspecific(key, entry) == 0) return 0;
    std::free(entry);
    return -1;
}
