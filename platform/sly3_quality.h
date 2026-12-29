#pragma once

// A Sly 3 preset is a reversible layer above the persistent Custom settings.
// The user's display values, the selected shader, the package library and the
// authored scene are independent. Quality limits must never enable a mod.
#include "sly3_settings.h"
#include "sly3_quality_limits.h"

#include <algorithm>
#include <array>
#include <charconv>
#include <optional>
#include <string_view>
#include <utility>

namespace sly3::quality {

enum class Mode : int { Custom, Low, Medium, High, Ultra, Cinematic };
inline constexpr const char* section = "Sly 3 Quality";
inline constexpr const char* key = "Preset";
inline constexpr std::array<const char*, 6> names{"Custom", "Low", "Medium", "High", "Ultra", "Cinematic"};

inline Mode read(const cane::settings::Sly3Settings& file) {
    if (const auto* value = file.unknown.find(section, key))
        for (size_t i = 0; i < names.size(); ++i)
            if (*value == names[i]) return Mode(i);
    return Mode::Custom;
}

inline Mode resolve(Mode requested, const Availability& available) {
    return requested == Mode::Cinematic && !available.cinematic() ? Mode::Ultra : requested;
}

inline Mode cycle(Mode current, const Availability& available) {
    const auto last = available.cinematic() ? Mode::Cinematic : Mode::Ultra;
    return current >= last ? Mode::Custom : Mode(int(current) + 1);
}

struct Policy {
    // When FSR 1 is unavailable, the height is a ceiling. 0 means native.
    int height, fsr, samples;
    float distance;
    bool longShadows, fastShadows;
    int anisotropy, parallax, pbr, reflections, fog, clouds, foam, mesh;
    int lamps = 32; // Native v2, independent of the legacy eight-lamp buffer.
    int scale = 100, mipFilter = 1, mipBias = 0; // %, trilinear, quarter-levels
    int pomRange = 0, pomFade = 25;           // cm (0 = original), % of range
    int water = 1;                           // Permission to draw authored water
    int v2Limits = 0, ao = 100, ssr = 100;    // Studio v2 opt-in, ceilings in %
    bool meshExplicit = false;               // Respect an external override on legacy Custom.
};

inline constexpr Policy policy(Mode mode) {
    using namespace cane::settings;
    // Material values are upper bounds on the selected pack's percentages.
    // Ultra and Cinematic preserve the whole range of the material sliders.
    switch (mode) {
    case Mode::Low:       return { 720, UpscalePreset_Balanced,     0, .75f, false, true,   1,   0,   0,   0,  50,  25,   0, 0, 8};
    case Mode::Medium:    return {1080, UpscalePreset_UltraQuality, 0, 1.0f, true,  false,  4,   0,  75,  50,  75,  50,  50, 1, 16};
    case Mode::High:      return {   0, -1,                         2, 1.5f, true,  false,  8,  50, 100,  75, 100, 100, 100, 2, 32};
    case Mode::Ultra:     return {   0, -1,                         4, 2.0f, true,  false, 16, 200, 200, 150, 150, 150, 150, 3, 64};
    case Mode::Cinematic: return {   0, -1,                         4, 2.0f, true,  false, 16, 200, 200, 150, 150, 150, 150, 4, 128};
    default:              return {   0, -1,                         0, 1.0f, true,  false,  8, 200, 200, 150, 150, 150, 150, 2};
    }
}

// These are the only native controls a preset owns. The underlying INI remains
// the source for Custom. An unrelated save must not bake the layer into it.
struct Display {
    int height, aaEnabled, samples, longShadows, fastShadows;
    float distance;
    int upscale, fsr;

    static Display capture(const cane::settings::SystemSettings& s, const cane::settings::Sly2UpscaleOptions& u) {
        return {s.internalResolutionHeight, s.msaaEnabled, s.msaaSamples, s.longShadows,
                s.fastShadows, s.drawDistance, u.enabled, u.preset};
    }
    void apply(cane::settings::SystemSettings& s, cane::settings::Sly2UpscaleOptions& u) const {
        s.internalResolutionHeight = height;
        s.msaaEnabled = aaEnabled;
        s.msaaSamples = samples;
        s.longShadows = longShadows;
        s.fastShadows = fastShadows;
        s.drawDistance = distance;
        u.enabled = upscale;
        u.preset = fsr;
    }
    Display with(Mode mode, int maxSamples = 0) const {
        if (mode == Mode::Custom) return *this;
        const auto p = policy(mode);
        int aa = p.samples;
#ifdef __SWITCH__
        (void)maxSamples;
        aa = 0;
#else
        if (maxSamples > 0) while (aa > maxSamples) aa /= 2;
#endif
        return {p.height, aa > 1, std::max(1, aa), p.longShadows, p.fastShadows, p.distance,
                p.fsr >= 0, p.fsr >= 0 ? p.fsr : fsr};
    }
};


// Native display values keep their existing keys. Only additional ceilings
// live in [Sly 3 Quality]. Unknown fields remain owned by their original author.
struct Limit {
    const char* name;
    int Policy::*member;
    int low, high;
    bool valid(int n) const {
        if (n < low || n > high) return false;
        if (member == &Policy::lamps) return (n & (n - 1)) == 0;
        if (member == &Policy::pomRange) return !n || (n >= 200 && n % 50 == 0);
        return true;
    }
};
inline constexpr Limit fields[] = {
    {"Render Scale", &Policy::scale, 50, 200}, {"Anisotropy", &Policy::anisotropy, 1, 16},
    {"Mip Filter", &Policy::mipFilter, 0, 1}, {"Mip Bias", &Policy::mipBias, -4, 4},
    {"Parallax", &Policy::parallax, 0, 200}, {"PBR", &Policy::pbr, 0, 200},
    {"Parallax Range", &Policy::pomRange, 0, 8000}, {"Parallax Fade", &Policy::pomFade, 5, 100},
    {"Mesh Quality", &Policy::mesh, 0, 4}, {"Lamp Budget", &Policy::lamps, 8, 128},
    {"Limit Studio v2", &Policy::v2Limits, 0, 1}, {"Ambient Occlusion", &Policy::ao, 0, 100},
    {"Screen Reflections", &Policy::ssr, 0, 100},
    {"Water", &Policy::water, 0, 1}, {"Water Reflections", &Policy::reflections, 0, 150},
    {"Fog", &Policy::fog, 0, 150}, {"Clouds", &Policy::clouds, 0, 150}, {"Foam", &Policy::foam, 0, 150},
};

inline bool readLimits(const cane::ini::Document& doc, const char* slot, Policy& p) {
    bool complete = true;
    p = policy(Mode::Custom);
    for (const auto& field : fields) {
        const auto* raw = doc.find(slot, field.name);
        if (!raw) { complete = false; continue; }
        if (field.member == &Policy::mesh && *raw == "Auto") continue;
        int n{};
        const auto end = raw->data() + raw->size();
        const auto result = std::from_chars(raw->data(), end, n);
        if (result.ec != std::errc{} || result.ptr != end || !field.valid(n)) {
            complete = false;
            continue;
        }
        p.*field.member = n;
        if (field.member == &Policy::mesh) p.meshExplicit = true;
    }
    return complete;
}

inline Policy bounded(Policy p, const Availability& caps) {
    if (!caps.cinematic()) {
        p.lamps = std::min(p.lamps, 64);
        p.mesh = std::min(p.mesh, 3);
    }
    if (caps.meshEnabled && caps.maxMesh < 4)
        p.mesh = std::min(p.mesh, static_cast<int>(caps.maxMesh));
    return p;
}

using Settings = cane::settings::Sly3Settings;
struct Profile {
    Mode mode = Mode::Custom;
    Display display{};
    Policy extra = policy(Mode::Custom);
    int sharpness{}, renderer{}, presentation{};

    static Profile capture(const Settings& s) {
        Profile result;
        result.mode = read(s);
        result.display = Display::capture(s.system, s.upscale);
        readLimits(s.unknown, section, result.extra);
        result.sharpness = s.upscale.sharpness;
        result.renderer = s.system.renderer;
        result.presentation = s.game.nativeOpenGLPresentation;
        return result;
    }
    // Editing a preset starts with its actual settings. Cycling the preset
    // itself never replaces the underlying Custom values.
    Profile editable(const Availability& caps) const {
        if (mode == Mode::Custom) return *this;
        auto out = *this;
        const auto resolved = resolve(mode, caps);
        out.mode = Mode::Custom;
        out.display = display.with(resolved);
        out.extra = policy(resolved);
        out.extra.meshExplicit = true;
        return out;
    }
    void applyNative(Settings& s) const {
        display.apply(s.system, s.upscale);
        s.upscale.sharpness = sharpness;
        s.system.renderer = renderer;
        s.game.nativeOpenGLPresentation = presentation;
    }
    void write(cane::ini::Document& doc, const char* slot) const {
        doc.set(slot, key, names[static_cast<size_t>(mode)]);
        for (const auto& f : fields)
            doc.set(slot, f.name, f.member == &Policy::mesh && !extra.meshExplicit
                                  ? "Auto" : std::to_string(extra.*f.member));
    }
    void apply(Settings& s) const {
        applyNative(s);
        write(s.unknown, section);
    }
};

// A trial lives in its own INI section. The ordinary settings are never
// replaced until the user explicitly keeps it. Use the same native parsers
// and require complete, canonical snapshots before applying any field.
inline constexpr const char* trial = "Sly 3 Graphics Trial";
inline constexpr const char* previous = "Sly 3 Previous Custom";
inline constexpr const char* stateKey = "State";
inline bool snapshotField(const cane::settings::Sly2Key& f) {
    const std::string_view group(f.section), name(f.key);
    if (group == "Display")
        return name == "Upscaling" || name == "Upscaling Preset" || name == "Upscaling Sharpness";
    return group == "Graphics" && (name == "Internal Resolution" || name == "Anti-Aliasing" ||
        name == "Draw Distance" || name == "Long Shadows" || name == "Fast Shadows" ||
        name == "Renderer" || name == "OpenGL Presentation");
}

inline void store(cane::ini::Document& doc, const char* slot, const Profile& profile) {
    Settings native;
    profile.applyNative(native);
    for (const auto& f : cane::settings::sly3Schema())
        if (snapshotField(f)) doc.set(slot, f.key, f.write(native));
    profile.write(doc, slot);
}

inline std::optional<Profile> recall(const cane::ini::Document& doc, const char* slot) {
    const auto* raw = doc.find(slot, key);
    if (!raw) return {};
    const auto mode = std::find(names.begin(), names.end(), *raw);
    if (mode == names.end()) return {};
    Settings native;
    for (const auto& f : cane::settings::sly3Schema()) if (snapshotField(f)) {
        const auto* value = doc.find(slot, f.key);
        if (!value || !f.read(native, *value) || f.write(native) != *value) return {};
    }
    auto result = Profile::capture(native);
    result.mode = static_cast<Mode>(mode - names.begin());
    if (!readLimits(doc, slot, result.extra)) return {};
    return result;
}

inline void rememberCustomSettings(Settings& s) {
    auto before = Profile::capture(s);
    before.mode = Mode::Custom;
    store(s.unknown, previous, before);
}
inline bool trialIs(const Settings& s, std::string_view state) {
    const auto* raw = s.unknown.find(trial, stateKey);
    return raw && *raw == state;
}
inline void stage(Settings& s, const Profile& profile) {
    store(s.unknown, trial, profile);
    s.unknown.set(trial, stateKey, "Pending");
}
template<class Write>
inline bool consumeTrial(Settings& s, Write persist) {
    if (!trialIs(s, "Pending")) return false;
    const auto pending = recall(s.unknown, trial);
    // Retire the ticket atomically BEFORE the renderer starts. A failed
    // write must not run a trial that would repeat after a crash.
    auto restored = s;
    restored.unknown.set(trial, stateKey, pending ? "Used" : "Invalid");
    if (!persist(restored)) return false;
    s = std::move(restored);
    if (!pending) return false;
    pending->apply(s);
    return true;
}

} // namespace sly3::quality
