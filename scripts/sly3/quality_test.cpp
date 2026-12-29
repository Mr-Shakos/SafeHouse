// Run against the same settings reader and atmosphere code as the game.
#include "../../Sly3-Release/mod_shader_options.h"
#include "quality_limits_test.h"
#include "quality_material_test.h"

#include <cstdio>

namespace q = sly3::quality;
namespace st = cane::settings;
using Mode = q::Mode;

#define CHECK(test) do { if (!(test)) { std::fprintf(stderr, "quality:%d: %s\n", __LINE__, #test); return 1; } } while (0)

int main() {
    CHECK(q::test::ProbeChecks());
    CHECK(q::read(st::sly3FromIni("")) == Mode::Custom);
    CHECK(q::read(st::sly3FromIni("[Sly 3 Quality]\nPreset=UltraPlus\n")) == Mode::Custom);
    CHECK(q::cycle(Mode::Ultra, {}) == Mode::Custom);
    CHECK(q::cycle(Mode::Ultra, {true, 4}) == Mode::Cinematic);
    CHECK(q::resolve(Mode::Cinematic, {true, 3}) == Mode::Ultra);
    CHECK(q::resolve(Mode::Cinematic, {true, 4, 800, true, 799}) == Mode::Ultra);
    CHECK(q::resolve(Mode::Cinematic, {true, 4, 800, true, 800}) == Mode::Cinematic);
    CHECK(q::resolve(Mode::High, {false}) == Mode::High);

    auto s = st::sly3FromIni("[Sly 3 Quality]\nUnrelated=keep\n[Other]\nFuture=keep\n");
    s.system.internalResolutionHeight = 900;
    s.system.msaaSamples = 8;
    s.system.msaaEnabled = 1;
    s.system.drawDistance = 3.f;
    s.upscale.preset = st::UpscalePreset_Performance;
    s.upscale.sharpness = 30;
    const auto custom = q::Display::capture(s.system, s.upscale);
    CHECK(custom.with(Mode::Custom).height == 900);
    CHECK(custom.with(Mode::Low).fsr == st::UpscalePreset_Balanced);
    CHECK(custom.with(Mode::Medium).fsr == st::UpscalePreset_UltraQuality);
    CHECK(custom.with(Mode::High).samples == 2);
    CHECK(custom.with(Mode::Ultra).samples == 4);
    CHECK(custom.with(Mode::Ultra, 2).samples == 2);
    CHECK(!custom.with(Mode::Ultra, 1).aaEnabled);

    for (int i = 0; i < int(q::names.size()); ++i) {
        const auto mode = Mode(i);
        s.unknown.set(q::section, q::key, q::names[i]);
        const auto copy = st::sly3FromIni(st::sly3ToIni(s));
        CHECK(q::read(copy) == mode);
        CHECK(copy.unknown.find("Other", "Future") && *copy.unknown.find("Other", "Future") == "keep");
        CHECK(copy.unknown.find(q::section, "Unrelated") && *copy.unknown.find(q::section, "Unrelated") == "keep");
        const auto level = custom.with(mode);
        level.apply(s.system, s.upscale);
        CHECK(s.upscale.sharpness == 30);
        custom.apply(s.system, s.upscale);
        CHECK(s.system.internalResolutionHeight == 900 && s.system.msaaSamples == 8);
        CHECK(s.system.drawDistance == 3.f && s.upscale.preset == st::UpscalePreset_Performance);
        CHECK(q::policy(mode).mesh == (i ? i - 1 : 2));
    }

    // Editing a preset starts with its actual ceilings, without writing any
    // display value into the old custom profile merely by viewing it.
    auto base = st::sly3FromIni("[Other]\nKeep = yes\n[Shader Studio]\nLook = untouched\n"
                               "[Sly 3 Quality]\nPreset = High\nRender Scale = 150\nAnisotropy = 3\n"
                               "[Graphics]\nDraw Distance = 3.00\nInternal Resolution = 480\nRenderer = Vulkan\n");
    const auto high = q::Profile::capture(base);
    const auto advanced = high.editable({});
    CHECK(advanced.mode == Mode::Custom && advanced.display.height == 0 && advanced.display.samples == 2);
    CHECK(advanced.extra.scale == 100 && advanced.extra.anisotropy == 8 && advanced.extra.lamps == 32);
    CHECK(high.extra.scale == 150 && high.extra.anisotropy == 3 && high.display.height == 480);
    CHECK(!high.extra.meshExplicit && high.display.distance == 3.f);
    CHECK(!q::recall(base.unknown, q::previous));
    q::rememberCustomSettings(base);
    advanced.apply(base);
    auto previous = q::recall(st::sly3FromIni(st::sly3ToIni(base)).unknown, q::previous);
    CHECK(previous && previous->mode == Mode::Custom && previous->display.height == 480);
    CHECK(previous->extra.scale == 150 && previous->display.distance == 3.f);
    CHECK(previous->extra.anisotropy == 3 && !previous->extra.meshExplicit);
    previous->apply(base);
    CHECK(*base.unknown.find("Other", "Keep") == "yes" && *base.unknown.find("Shader Studio", "Look") == "untouched");

    auto preview = advanced;
    preview.display.distance = 2.75f;
    preview.display.upscale = 1;
    preview.display.fsr = st::UpscalePreset_Performance;
    preview.renderer = 2;
    preview.sharpness = 35;
    auto& p = preview.extra;
    p.scale = 200; p.anisotropy = 16; p.mipFilter = 0; p.mipBias = -4;
    p.pomRange = 7950; p.pomFade = 5; p.parallax = 190; p.pbr = 45;
    p.mesh = 4; p.meshExplicit = true; p.lamps = 128; p.water = 0;
    p.fog = 0; p.clouds = 0; p.foam = 5; p.reflections = 90;
    p.v2Limits = 1; p.ao = 15; p.ssr = 85;
    q::stage(base, preview);
    auto staged = st::sly3FromIni(st::sly3ToIni(base));
    CHECK(q::trialIs(staged, "Pending") && staged.system.renderer == 1 && staged.system.internalResolutionHeight == 480);
    CHECK(!q::consumeTrial(staged, [](const auto&) { return false; }));
    CHECK(q::trialIs(staged, "Pending") && q::Profile::capture(staged).extra.scale == 150);
    st::Sly3Settings durable;
    CHECK(q::consumeTrial(staged, [&](const auto& saved) {
        durable = st::sly3FromIni(st::sly3ToIni(saved)); return true;
    }));
    CHECK(q::trialIs(durable, "Used") && durable.system.renderer == 1 && durable.system.internalResolutionHeight == 480);
    CHECK(!q::consumeTrial(durable, [](const auto&) { return true; }));
    const auto applied = q::Profile::capture(staged);
    CHECK(applied.display.distance == 2.75f && applied.renderer == 2 && applied.sharpness == 35);
    CHECK(applied.display.upscale && applied.display.fsr == st::UpscalePreset_Performance);
    for (const auto& f : q::fields) CHECK(applied.extra.*f.member == p.*f.member);
    CHECK(applied.extra.meshExplicit && q::bounded(applied.extra, {}).lamps == 64);
    CHECK(q::bounded(applied.extra, {true, 4, 800, true, 799}).mesh == 3);
    CHECK(q::bounded(applied.extra, {true, 4, 800, true, 800}).lamps == 128);
    CHECK(q::bounded(applied.extra, {true, 1}).mesh == 1);
    CHECK(q::Profile::capture(durable).extra.scale == 150);
    CHECK(*durable.unknown.find("Shader Studio", "Look") == "untouched");

    auto invalid = st::sly3FromIni("[Sly 3 Quality]\nRender Scale = 201\nLamp Budget = 18\n"
        "Mesh Quality = 4oops\nParallax Range = 249\nMip Bias = -5\nParallax Fade = 0\nLimit Studio v2 = 2\n");
    const auto fallback = q::Profile::capture(invalid).extra;
    CHECK(fallback.scale == 100 && fallback.lamps == 32 && !fallback.meshExplicit);
    CHECK(!fallback.pomRange && !fallback.mipBias && fallback.pomFade == 25 && !fallback.v2Limits);
    q::stage(invalid, preview);
    invalid.unknown.set(q::trial, "Render Scale", "200xyz");
    CHECK(!q::consumeTrial(invalid, [](const auto&) { return true; }));
    CHECK(q::trialIs(invalid, "Invalid") && q::Profile::capture(invalid).extra.scale == 100);

    const int lampCounts[] = {32, 8, 16, 32, 64, 128};
    for (int i = 0; i < int(q::names.size()); ++i) {
        const auto limits = q::policy(Mode(i));
        CHECK(limits.lamps == lampCounts[i] && !limits.v2Limits && limits.ao == 100 && limits.ssr == 100);
        CHECK(limits.mipFilter == 1 && !limits.mipBias && !limits.pomRange);
    }
    q::readLimits(staged.unknown, q::section, q::customPolicy);
    q::select(Mode::Custom);
    slyforge::Atmosphere trialSource;
    trialSource.fog = trialSource.water = trialSource.clouds = true;
    const auto hidden = slyforge::applyShaderOptions(trialSource);
    CHECK(!hidden.enabled() && !slyforge::guardLightFog());
    q::select(Mode::High);
    CHECK(slyforge::applyShaderOptions(trialSource).enabled() && slyforge::guardLightFog());
    q::select(Mode::Custom);
    CHECK(!slyforge::applyShaderOptions(trialSource).enabled());
    q::customPolicy = q::policy(Mode::Custom);
    q::select(Mode::Custom);

    slyforge::Atmosphere source;
    source.water = source.fog = source.clouds = true;
    source.waterReflection = source.fogDensity = source.foam = source.cloudDensity = .5f;
    source.post.warmth = .1f;
    const auto before = slyforge::shaderOptions;
    q::select(Mode::Low);
    auto adjusted = slyforge::applyShaderOptions(source);
    CHECK(!adjusted.sky && !adjusted.moon && adjusted.water && adjusted.foam == 0.f);
    CHECK(adjusted.waterReflection == 0.f && adjusted.fogDensity == .25f && adjusted.cloudDensity == .125f);
    CHECK(adjusted.post.warmth == source.post.warmth && slyforge::shaderOptions == before);
    q::select(Mode::Medium);
    CHECK(slyforge::applyShaderOptions(source).waterReflection == .25f);
    q::select(Mode::High);
    CHECK(slyforge::applyShaderOptions(source).waterReflection == .375f);
    slyforge::shaderOptions.reflections = 150;
    q::select(Mode::Ultra);
    CHECK(slyforge::applyShaderOptions(source).waterReflection == .75f);
    q::select(Mode::Custom);
    CHECK(slyforge::applyShaderOptions(source).waterReflection == .75f);
    slyforge::shaderOptions.reflections = 25;
    CHECK(slyforge::applyShaderOptions(source).waterReflection == .125f);
    slyforge::shaderOptions.enabled = 0;
    CHECK(!slyforge::applyShaderOptions(source).enabled());
    std::puts("Sly 3 graphics quality, INI round trip, disabled effects and mesh limits passed.");
    return 0;
}
