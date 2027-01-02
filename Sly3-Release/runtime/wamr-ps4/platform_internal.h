#pragma once

#include <assert.h>
#include <ctype.h>
#include <errno.h>
#include <inttypes.h>
#include <limits.h>
#include <math.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define BH_HAS_DLFCN 0
#define BH_APPLET_PRESERVED_STACK_SIZE (32 * 1024)
#define BH_THREAD_DEFAULT_PRIORITY 0
#define OS_THREAD_MUTEX_INITIALIZER PTHREAD_MUTEX_INITIALIZER
#define os_getpagesize() 16384

typedef uintptr_t korp_tid;
typedef korp_tid korp_thread;
typedef pthread_mutex_t korp_mutex;
typedef pthread_cond_t korp_cond;

// Opaque types for declarations in platform_api_extension.h. No guest
// threads, sockets, file descriptors, shared memories or WASI are enabled.
typedef struct OrbisWamrRwLock korp_rwlock;
typedef struct OrbisWamrSem korp_sem;
typedef int os_file_handle;
typedef int os_raw_file_handle;
typedef void *os_dir_stream;

static inline os_file_handle os_get_invalid_handle(void)
{
    return -1;
}
