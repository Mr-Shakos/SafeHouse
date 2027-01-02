// Minimal SDL timer entry points for the OpenOrbis title link.
//
// The pinned orbis-ports SDL archive contains the timer implementation, but
// its static archive can omit the Unix timer object when consumed by a title
// with the OpenOrbis config.  Keep these ABI-compatible fallbacks in the game
// target so SDL users (FAudio, renderer and event waits) never leave unresolved
// symbols at the final link.  No SDL state is duplicated here: the functions
// only provide the monotonic clock and delay primitives SDL exposes publicly.

#include <cstdint>
#include <ctime>
#include <cerrno>

extern "C" std::uint64_t SDL_GetTicks64()
{
    timespec now{};
    if (clock_gettime(CLOCK_MONOTONIC, &now) != 0)
        return 0;
    return static_cast<std::uint64_t>(now.tv_sec) * 1000u +
           static_cast<std::uint64_t>(now.tv_nsec) / 1000000u;
}

extern "C" void SDL_Delay(std::uint32_t milliseconds)
{
    timespec remaining{};
    remaining.tv_sec = static_cast<time_t>(milliseconds / 1000u);
    remaining.tv_nsec = static_cast<long>(milliseconds % 1000u) * 1000000L;
    while (nanosleep(&remaining, &remaining) != 0 && errno == EINTR) {
        // Continue with the remainder after a signal interrupts the sleep.
    }
}
