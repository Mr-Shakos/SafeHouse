#pragma once

// Small compatibility shims for the libc++ shipped with OpenOrbis.  The
// compiler supports the C++20 builtins, but this SDK revision does not expose
// std::bit_cast in <bit> yet.  Keep the shim confined to the PS4 forced-include
// path so desktop and mobile builds use their normal standard library.
#if defined(__ORBIS__)
#include <type_traits>

#if !defined(__cpp_lib_bit_cast)
namespace std {
template <class To, class From,
          typename enable_if<sizeof(To) == sizeof(From) &&
                                 is_trivially_copyable<To>::value &&
                                 is_trivially_copyable<From>::value,
                             int>::type = 0>
constexpr To bit_cast(const From& from) noexcept {
    return __builtin_bit_cast(To, from);
}
} // namespace std
#endif
#endif
