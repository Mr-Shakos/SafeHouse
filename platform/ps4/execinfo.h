#pragma once

// Stack traces are optional desktop diagnostics.  OpenOrbis does not ship
// execinfo.h; keep callers source-compatible while leaving the game path
// independent of an unavailable unwinder.
static inline int backtrace(void**, int) { return 0; }
static inline void backtrace_symbols_fd(void* const*, int, int) {}
