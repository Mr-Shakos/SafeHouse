// Checked interpreter on OpenOrbis. Only the game thread can enter a guest.
// Nothing here is an import available to a guest.
#include "platform_api_vmcore.h"
#include "platform_api_extension.h"
#include <orbis/libkernel.h>

#if !defined(__ORBIS__) || !defined(__x86_64__) || !defined(BUILD_TARGET_X86_64)
#error The OpenOrbis runtime requires the PS4 x86-64 import bridge
#endif

#if !WASM_ENABLE_INTERP || !WASM_ENABLE_INSTRUCTION_METERING || \
    !WASM_DISABLE_HW_BOUND_CHECK || WASM_CONFIGURABLE_BOUNDS_CHECKS || \
    WASM_ENABLE_SHARED_MEMORY || WASM_ENABLE_SHARED_HEAP || \
    WASM_ENABLE_LIB_PTHREAD || WASM_ENABLE_LIB_WASI_THREADS || \
    WASM_ENABLE_LIBC_BUILTIN || WASM_ENABLE_UVWASI || \
    WASM_ENABLE_THREAD_MGR || WASM_ENABLE_LIBC_WASI || WASM_ENABLE_AOT || \
    WASM_ENABLE_JIT || WASM_ENABLE_FAST_JIT || WASM_ENABLE_FAST_INTERP
#error This OpenOrbis adapter only supports the metered interpreter with software bounds checks
#endif

int bh_platform_init(void)
{
    return os_thread_get_stack_boundary() ? BHT_OK : BHT_ERROR;
}

void bh_platform_destroy(void) {}

// No /proc statistics in OpenOrbis. Let the optional WAMR debug logger skip it.
int os_dumps_proc_mem_info(char *out, unsigned size)
{
    if (out && size)
        out[0] = 0;
    return BHT_ERROR;
}

void *os_malloc(unsigned size) { return malloc(size); }
void *os_realloc(void *ptr, unsigned size) { return realloc(ptr, size); }
void os_free(void *ptr) { free(ptr); }

int os_vprintf(const char *format, va_list args) { return vprintf(format, args); }

int os_printf(const char *format, ...)
{
    va_list args;
    va_start(args, format);
    int result = os_vprintf(format, args);
    va_end(args);
    return result;
}

static uint64 clock_us(clockid_t clock)
{
    struct timespec now;
    if (clock_gettime(clock, &now) != 0)
        return 0;
    return (uint64)now.tv_sec * 1000000 + now.tv_nsec / 1000;
}

uint64 os_time_get_boot_us(void) { return clock_us(CLOCK_MONOTONIC); }

uint64 os_time_thread_cputime_us(void)
{
#ifdef CLOCK_THREAD_CPUTIME_ID
    return clock_us(CLOCK_THREAD_CPUTIME_ID);
#else
    return 0; // Profiling only. The interpreter meters instructions directly.
#endif
}

korp_tid os_self_thread(void) { return (korp_tid)scePthreadSelf(); }

uint8 *os_thread_get_stack_boundary(void)
{
    // WAMR asks again on guest entry. Cache only a validated boundary for
    // this thread so a later attribute allocation cannot drop stack checks.
    static _Thread_local uint8 *boundary;
    if (boundary)
        return boundary;

    // Use the live thread's stack, including the console-created main thread.
    // Reject a failed query or an attribute that does not contain our frame.
    OrbisPthreadAttr attr;
    if (scePthreadAttrInit(&attr) != 0)
        return NULL;
    void *base = NULL;
    size_t size = 0;
    bool ok = scePthreadAttrGet(scePthreadSelf(), &attr) == 0 &&
              scePthreadAttrGetstack(&attr, &base, &size) == 0;
    scePthreadAttrDestroy(&attr);
    uintptr_t low = (uintptr_t)base, sp = (uintptr_t)&attr;
    if (!ok || !base || sp < low || sp - low >= size ||
        sp - low <= BH_APPLET_PRESERVED_STACK_SIZE)
        return NULL;
    boundary = (uint8 *)base;
    return boundary;
}

int os_mutex_init(korp_mutex *mutex) { return pthread_mutex_init(mutex, NULL); }

int os_recursive_mutex_init(korp_mutex *mutex)
{
    pthread_mutexattr_t attr;
    if (pthread_mutexattr_init(&attr) != 0)
        return BHT_ERROR;
    int rc = pthread_mutexattr_settype(&attr, PTHREAD_MUTEX_RECURSIVE);
    if (!rc)
        rc = pthread_mutex_init(mutex, &attr);
    pthread_mutexattr_destroy(&attr);
    return rc;
}

int os_mutex_lock(korp_mutex *mutex) { return pthread_mutex_lock(mutex); }
int os_mutex_unlock(korp_mutex *mutex) { return pthread_mutex_unlock(mutex); }
int os_mutex_destroy(korp_mutex *mutex) { return pthread_mutex_destroy(mutex); }
int os_cond_init(korp_cond *cond) { return pthread_cond_init(cond, NULL); }
int os_cond_destroy(korp_cond *cond) { return pthread_cond_destroy(cond); }
int os_cond_signal(korp_cond *cond) { return pthread_cond_signal(cond); }
int os_cond_broadcast(korp_cond *cond) { return pthread_cond_broadcast(cond); }

int os_cond_wait(korp_cond *cond, korp_mutex *mutex)
{
    return pthread_cond_wait(cond, mutex);
}

int os_cond_reltimedwait(korp_cond *cond, korp_mutex *mutex, uint64 usec)
{
    if (usec == BHT_WAIT_FOREVER)
        return os_cond_wait(cond, mutex);
    struct timespec deadline;
    if (clock_gettime(CLOCK_REALTIME, &deadline) != 0)
        return BHT_ERROR;
    deadline.tv_nsec += (long)(usec % 1000000) * 1000;
    deadline.tv_sec += (time_t)(usec / 1000000) + deadline.tv_nsec / 1000000000;
    deadline.tv_nsec %= 1000000000;
    int rc = pthread_cond_timedwait(cond, mutex, &deadline);
    if (rc == ETIMEDOUT)
        return BHT_TIMED_OUT;
    return rc ? BHT_ERROR : BHT_OK;
}

// With hardware traps and shared memory disabled WAMR reserves exactly the
// current linear memory and then asks for read/write access. Use zeroed
// non-executable heap storage. Never accept file, fixed, or code mappings.
void *os_mmap(void *hint, size_t size, int prot, int flags, os_file_handle file)
{
    if (hint || !size || flags != MMAP_MAP_NONE || file != os_get_invalid_handle() ||
        (prot != MMAP_PROT_NONE && prot != (MMAP_PROT_READ | MMAP_PROT_WRITE)))
        return NULL;
    return calloc(1, size);
}

int os_mprotect(void *ptr, size_t size, int prot)
{
    return ptr && size && prot == (MMAP_PROT_READ | MMAP_PROT_WRITE) ? BHT_OK : BHT_ERROR;
}

void *os_mremap(void *ptr, size_t old_size, size_t new_size)
{
    if (!ptr || !old_size || new_size < old_size)
        return NULL;
    uint8 *grown = realloc(ptr, new_size);
    if (grown && new_size > old_size)
        memset(grown + old_size, 0, new_size - old_size);
    return grown;
}

void os_munmap(void *ptr, size_t size)
{
    (void)size;
    free(ptr);
}
