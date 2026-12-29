// Generated from tools/SlyForgeSDK/shaders. Regenerate with generate.py.
(() => {
"use strict";
const data = {
  "version": 1,
  "section": "slyforge.shaders.1",
  "fileBytes": 16384,
  "sectionBytes": 65536,
  "paths": [
    "src/screen.vert",
    "src/common.glsl",
    "src/post.frag"
  ],
  "targets": [
    "webgl2",
    "opengl",
    "vulkan"
  ],
  "params": [
    {
      "id": "threshold",
      "en": "Glow threshold",
      "nl": "Gloeidrempel",
      "min": 0,
      "max": 1,
      "step": 0.01,
      "unit": "",
      "group": "Glow",
      "help": {
        "en": "Set the light level where the soft knee starts to pick up highlights.",
        "nl": "Kies vanaf welke helderheid lichtpunten zacht beginnen te gloeien."
      }
    },
    {
      "id": "radius",
      "en": "Radius",
      "nl": "Straal",
      "min": 0.5,
      "max": 12,
      "step": 0.25,
      "unit": "px",
      "group": "Glow",
      "help": {
        "en": "Sampling distance in source pixels, including at 100% zoom.",
        "nl": "Afstand tussen de monsters in pixels van het bronbeeld, ook bij 100% zoom."
      }
    },
    {
      "id": "bloom",
      "en": "Glow amount",
      "nl": "Gloed",
      "min": 0,
      "max": 2,
      "step": 0.01,
      "unit": "",
      "group": "Glow",
      "help": {
        "en": "Spread energy from bright neighbours while keeping outlines visible.",
        "nl": "Laat licht uit naburige pixels uitvloeien met behoud van donkere lijnen."
      }
    },
    {
      "id": "shadowTint",
      "en": "Cool shadows",
      "nl": "Koele schaduwen",
      "min": 0,
      "max": 1,
      "step": 0.01,
      "unit": "",
      "group": "Colour",
      "help": {
        "en": "Lift the blue in dark stones. Black stays black.",
        "nl": "Geef donkere stenen een blauwere tint. Zwart blijft zwart."
      }
    },
    {
      "id": "highlightWarmth",
      "en": "Warm highlights",
      "nl": "Warme lichtpunten",
      "min": 0,
      "max": 1,
      "step": 0.01,
      "unit": "",
      "group": "Colour",
      "help": {
        "en": "Warm the brightest light and its halo.",
        "nl": "Maak de felste lichtpunten en hun gloed warmer."
      }
    },
    {
      "id": "saturation",
      "en": "Saturation",
      "nl": "Verzadiging",
      "min": 0,
      "max": 1.8,
      "step": 0.01,
      "unit": "×",
      "group": "Colour",
      "help": {
        "en": "Adjust muted colours more than strong ones. Neutral at 1.",
        "nl": "Pas zachte kleuren sterker aan dan felle. Neutraal op 1."
      }
    },
    {
      "id": "contrast",
      "en": "Contrast",
      "nl": "Contrast",
      "min": 0.65,
      "max": 1.4,
      "step": 0.01,
      "unit": "×",
      "group": "Colour",
      "help": {
        "en": "Expand the range around middle grey. Neutral at 1.",
        "nl": "Spreid lichte en donkere tinten rond middengrijs. Neutraal op 1."
      }
    },
    {
      "id": "sharpen",
      "en": "Fine detail",
      "nl": "Fijne details",
      "min": 0,
      "max": 1,
      "step": 0.01,
      "unit": "",
      "group": "Detail",
      "help": {
        "en": "Sharpen fine edges without adding bright lines around silhouettes.",
        "nl": "Verscherp fijne randen en vermijd lichte lijnen langs silhouetten."
      }
    }
  ],
  "presets": [
    {
      "id": "bypass",
      "en": "Bypass",
      "nl": "Origineel",
      "description": {
        "en": "Pass the original colour through unchanged.",
        "nl": "Geef de originele kleuren ongewijzigd weer."
      },
      "intensity": 1,
      "samples": 0,
      "defaults": {},
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: bypass\nvec3 sfShade(vec3 rgb, vec2 uv) { return rgb; }\n"
      }
    },
    {
      "id": "original-plus",
      "en": "Original+",
      "nl": "Origineel+",
      "description": {
        "en": "Small corrections for clean stone and subtle local contrast.",
        "nl": "Lichte correcties voor helder metselwerk en subtiel lokaal contrast."
      },
      "intensity": 1,
      "samples": 4,
      "defaults": {
        "threshold": 0.78,
        "radius": 1.5,
        "bloom": 0.12,
        "shadowTint": 0.08,
        "highlightWarmth": 0.07,
        "saturation": 1.02,
        "contrast": 1.01,
        "sharpen": 0.22
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: original-plus\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.78; // @sf threshold\nconst float sfRadius = 1.5; // @sf radius\nconst float sfBloom = 0.12; // @sf bloom\nconst float sfShadowTint = 0.08; // @sf shadowTint\nconst float sfHighlightWarmth = 0.07; // @sf highlightWarmth\nconst float sfSaturation = 1.02; // @sf saturation\nconst float sfContrast = 1.01; // @sf contrast\nconst float sfSharpen = 0.22; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 4; ++i) {\n        float a = float(i) * 1.5707963268;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = 0.0;\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 4.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "performance",
      "en": "Performance",
      "nl": "Prestatie",
      "description": {
        "en": "Four directions, a short glow and a gentle colour lift.",
        "nl": "Vier richtingen, een korte gloed en iets levendigere kleuren."
      },
      "intensity": 1,
      "samples": 4,
      "defaults": {
        "threshold": 0.7,
        "radius": 2,
        "bloom": 0.26,
        "shadowTint": 0.14,
        "highlightWarmth": 0.21,
        "saturation": 1.04,
        "contrast": 1.02,
        "sharpen": 0.16
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: performance\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.7; // @sf threshold\nconst float sfRadius = 2.0; // @sf radius\nconst float sfBloom = 0.26; // @sf bloom\nconst float sfShadowTint = 0.14; // @sf shadowTint\nconst float sfHighlightWarmth = 0.21; // @sf highlightWarmth\nconst float sfSaturation = 1.04; // @sf saturation\nconst float sfContrast = 1.02; // @sf contrast\nconst float sfSharpen = 0.16; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 4; ++i) {\n        float a = float(i) * 1.5707963268;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = 0.0;\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 4.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "balanced",
      "en": "Balanced",
      "nl": "Gebalanceerd",
      "description": {
        "en": "A clear all-round grade for street lamps and daylight.",
        "nl": "Een heldere basis voor straatverlichting en daglicht."
      },
      "intensity": 1,
      "samples": 8,
      "defaults": {
        "threshold": 0.68,
        "radius": 2.5,
        "bloom": 0.38,
        "shadowTint": 0.2,
        "highlightWarmth": 0.25,
        "saturation": 1.06,
        "contrast": 1.03,
        "sharpen": 0.26
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: balanced\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.68; // @sf threshold\nconst float sfRadius = 2.5; // @sf radius\nconst float sfBloom = 0.38; // @sf bloom\nconst float sfShadowTint = 0.2; // @sf shadowTint\nconst float sfHighlightWarmth = 0.25; // @sf highlightWarmth\nconst float sfSaturation = 1.06; // @sf saturation\nconst float sfContrast = 1.03; // @sf contrast\nconst float sfSharpen = 0.26; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 8; ++i) {\n        float a = float(i) * 0.7853981634;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = mod(float(i), 2.0);\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 8.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "cinematic",
      "en": "Cinematic",
      "nl": "Filmisch",
      "description": {
        "en": "A film look with soft warm highlights. Geometry quality stays independent.",
        "nl": "Een filmische kleurstijl met warme lichtpunten. De meshkwaliteit blijft apart."
      },
      "intensity": 1,
      "samples": 8,
      "defaults": {
        "threshold": 0.6,
        "radius": 5,
        "bloom": 0.62,
        "shadowTint": 0.56,
        "highlightWarmth": 0.67,
        "saturation": 0.95,
        "contrast": 1.08,
        "sharpen": 0.12
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: cinematic\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.6; // @sf threshold\nconst float sfRadius = 5.0; // @sf radius\nconst float sfBloom = 0.62; // @sf bloom\nconst float sfShadowTint = 0.56; // @sf shadowTint\nconst float sfHighlightWarmth = 0.67; // @sf highlightWarmth\nconst float sfSaturation = 0.95; // @sf saturation\nconst float sfContrast = 1.08; // @sf contrast\nconst float sfSharpen = 0.12; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 8; ++i) {\n        float a = float(i) * 0.7853981634;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = mod(float(i), 2.0);\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 8.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "luna-notte",
      "en": "Luna Notte",
      "nl": "Luna Notte",
      "description": {
        "en": "Warm pools of light, cool shadows and clear stone detail.",
        "nl": "Warme lichtkringen, koele schaduwen en scherp metselwerk."
      },
      "intensity": 0.65,
      "samples": 8,
      "defaults": {
        "threshold": 0.61,
        "radius": 3,
        "bloom": 0.72,
        "shadowTint": 0.44,
        "highlightWarmth": 0.53,
        "saturation": 1.07,
        "contrast": 1.03,
        "sharpen": 0.3
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: luna-notte\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.61; // @sf threshold\nconst float sfRadius = 3.0; // @sf radius\nconst float sfBloom = 0.72; // @sf bloom\nconst float sfShadowTint = 0.44; // @sf shadowTint\nconst float sfHighlightWarmth = 0.53; // @sf highlightWarmth\nconst float sfSaturation = 1.07; // @sf saturation\nconst float sfContrast = 1.03; // @sf contrast\nconst float sfSharpen = 0.3; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 8; ++i) {\n        float a = float(i) * 0.7853981634;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = mod(float(i), 2.0);\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 8.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "world-real",
      "en": "World Real",
      "nl": "World Real",
      "description": {
        "en": "Neutral colour and fine texture contrast. Works with original materials.",
        "nl": "Neutrale kleuren en fijn textuurcontrast. Werkt met originele materialen."
      },
      "intensity": 1,
      "samples": 8,
      "defaults": {
        "threshold": 0.72,
        "radius": 2.5,
        "bloom": 0.29,
        "shadowTint": 0.12,
        "highlightWarmth": 0.2,
        "saturation": 1.01,
        "contrast": 1.04,
        "sharpen": 0.42
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: world-real\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.72; // @sf threshold\nconst float sfRadius = 2.5; // @sf radius\nconst float sfBloom = 0.29; // @sf bloom\nconst float sfShadowTint = 0.12; // @sf shadowTint\nconst float sfHighlightWarmth = 0.2; // @sf highlightWarmth\nconst float sfSaturation = 1.01; // @sf saturation\nconst float sfContrast = 1.04; // @sf contrast\nconst float sfSharpen = 0.42; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 8; ++i) {\n        float a = float(i) * 0.7853981634;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = mod(float(i), 2.0);\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 8.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "world-real-extreme",
      "en": "World Real Extreme",
      "nl": "World Real Extreme",
      "description": {
        "en": "Strong surface detail. This portable look only processes colour.",
        "nl": "Nadruk op oppervlaktedetail. Deze draagbare stijl bewerkt alleen de kleur."
      },
      "intensity": 1,
      "samples": 8,
      "defaults": {
        "threshold": 0.65,
        "radius": 3.5,
        "bloom": 0.38,
        "shadowTint": 0.25,
        "highlightWarmth": 0.3,
        "saturation": 1.04,
        "contrast": 1.08,
        "sharpen": 0.65
      },
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// SlyForge Look: world-real-extreme\n// Colour only. Distances use source texels, not window pixels.\n// Keep each @sf tag with its constant to edit it in the inspector.\nconst float sfThreshold = 0.65; // @sf threshold\nconst float sfRadius = 3.5; // @sf radius\nconst float sfBloom = 0.38; // @sf bloom\nconst float sfShadowTint = 0.25; // @sf shadowTint\nconst float sfHighlightWarmth = 0.3; // @sf highlightWarmth\nconst float sfSaturation = 1.04; // @sf saturation\nconst float sfContrast = 1.08; // @sf contrast\nconst float sfSharpen = 0.65; // @sf sharpen\n\n// Continuous signal around the threshold. Weight by luminance, keep hue.\nvec3 sfLobe(vec3 c) {\n    float y = luminance(c);\n    float k = 0.095;\n    float t = clamp(y - sfThreshold + k, 0.0, 2.0 * k);\n    float energy = max(y - sfThreshold, t * t / (4.0 * k));\n    return c * (energy / max(y, 0.0001));\n}\n\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    float y = luminance(rgb);\n    vec3 glow = 2.0 * sfLobe(rgb);\n    float norm = 2.0;\n    float average = 0.0;\n    float low = y;\n    float high = y;\n    // One bounded loop across common.glsl and post.frag.\n    for (int i = 0; i < 8; ++i) {\n        float a = float(i) * 0.7853981634;\n        vec2 axis = vec2(cos(a), sin(a));\n        float nearTap = mod(float(i), 2.0);\n        float w = 1.0 + 0.5 * nearTap;\n        vec2 offset = axis * pixel * sfRadius * (1.0 - 0.45 * nearTap);\n        glow += w * sfLobe(sfSample(uv + offset));\n        norm += w;\n        float p = luminance(sfSample(uv + axis * pixel));\n        average += p;\n        low = min(low, p);\n        high = max(high, p);\n    }\n    glow /= norm;\n    average /= 8.0;\n\n    // Limit local detail to the sampled range and protect ink silhouettes.\n    float detail = clamp(y - average, low - y, high - y);\n    float edge = 1.0 - smoothstep(0.10, 0.36, high - low);\n    float ink = smoothstep(0.015, 0.145, y);\n    vec3 c = rgb + vec3(detail * sfSharpen * edge * ink);\n    float dark = 1.0 - smoothstep(0.06, 0.47, y);\n    float bright = smoothstep(0.54, 0.94, y);\n    c += dark * sfShadowTint * vec3(-0.020, 0.029, 0.085) * ink;\n    c += bright * sfHighlightWarmth * vec3(0.096, 0.026, -0.084);\n    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n    float vibrance = 1.0 + (sfSaturation - 1.0) * (1.0 - 0.56 * chroma);\n    c = mix(vec3(luminance(c)), c, vibrance);\n    c = (c - 0.36) * sfContrast + 0.36;\n    vec3 warmth = vec3(1.0) + sfHighlightWarmth * vec3(0.31, 0.015, -0.28);\n    c += glow * warmth * (sfBloom * mix(0.27, 1.0, ink));\n\n    // Soft shoulder only above 0.84, RGB scaled together to retain hue.\n    float peak = max(c.r, max(c.g, c.b));\n    float excess = max(peak - 0.84, 0.0);\n    float shoulder = 0.84 + excess / (1.0 + excess / 0.16);\n    c *= min(1.0, shoulder / max(peak, 0.0001));\n    return clamp(c, 0.0, 1.0);\n}\n"
      }
    },
    {
      "id": "lantern",
      "en": "Lantern",
      "nl": "Lantaarn",
      "description": {
        "en": "The original six-sample starter.",
        "nl": "Het originele startproject met zes lichtmonsters."
      },
      "intensity": 1,
      "samples": 0,
      "defaults": {},
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// Warm highlights, cool shadows. Try changing the radius or the tint.\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    vec2 radius = pixel * 2.5;\n    vec3 glow = vec3(0.0);\n    for (int i = 0; i < 6; ++i) {\n        float a = float(i) * 1.04719755;\n        vec3 light = sfSample(uv + radius * vec2(cos(a), sin(a)));\n        glow += max(light - vec3(0.62), vec3(0.0));\n    }\n    vec3 tint = mix(vec3(0.76, 0.93, 1.12), vec3(1.16, 1.02, 0.86),\n                    smoothstep(0.14, 0.78, luminance(rgb)));\n    return rgb * tint + glow * vec3(0.19, 0.15, 0.09);\n}\n"
      }
    },
    {
      "id": "ink",
      "en": "Ink",
      "nl": "Inkt",
      "description": {
        "en": "Find outlines in neighbouring colours.",
        "nl": "Zoek contouren met behulp van de omringende kleuren."
      },
      "intensity": 1,
      "samples": 0,
      "defaults": {},
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// Compare neighbouring colours to find edges.\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    vec3 dx = sfSample(uv + vec2(pixel.x, 0.0)) - rgb;\n    vec3 dy = sfSample(uv + vec2(0.0, pixel.y)) - rgb;\n    float edge = smoothstep(0.07, 0.34, length(dx) + length(dy));\n    vec3 print = floor(rgb * 7.0 + 0.5) / 7.0;\n    return mix(print, vec3(0.018, 0.025, 0.07), edge * 0.82);\n}\n"
      }
    },
    {
      "id": "ripple",
      "en": "Ripple",
      "nl": "Rimpeling",
      "description": {
        "en": "Use time and UV coordinates to ripple the image.",
        "nl": "Laat het beeld golven met tijd en UV-coördinaten."
      },
      "intensity": 1,
      "samples": 0,
      "defaults": {},
      "targets": [
        "webgl2",
        "opengl",
        "vulkan"
      ],
      "files": {
        "screen.vert": "vec2 sfVertex(vec2 uv) { return uv; }\n",
        "common.glsl": "// Shared by the fragment stage.\nfloat luminance(vec3 c) {\n    return dot(c, vec3(0.2126, 0.7152, 0.0722));\n}\n",
        "post.frag": "// Time is in seconds. Use pixel for a resolution-independent offset.\nvec3 sfShade(vec3 rgb, vec2 uv) {\n    vec2 wave = vec2(sin(72.0 * uv.y + time * 2.5),\n                     cos(44.0 * uv.x + time * 1.8));\n    vec3 wet = sfSample(uv + wave * pixel * 2.2);\n    return mix(rgb, wet * vec3(0.72, 1.03, 1.13), 0.76);\n}\n"
      }
    }
  ],
  "graph": {
    "version": 2,
    "id": "portable-bloom",
    "source": "scene.sdr",
    "requires": [
      "rgba16f.render",
      "rgba16f.linear"
    ],
    "targets": [
      "webgl2",
      "gl330",
      "vk450"
    ],
    "parameters": {
      "threshold": {
        "default": 0.45,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "linear"
      },
      "knee": {
        "default": 0.08,
        "min": 0.01,
        "max": 0.3,
        "step": 0.01,
        "unit": "linear"
      },
      "radius": {
        "default": 4,
        "min": 1,
        "max": 12,
        "step": 0.5,
        "unit": "px"
      },
      "amount": {
        "default": 0.4,
        "min": 0,
        "max": 2,
        "step": 0.05,
        "unit": "gain"
      }
    },
    "format": "rgba16f",
    "histories": [],
    "fallback": "luna-notte",
    "passes": [
      {
        "id": "threshold",
        "op": "soft-knee",
        "inputs": [
          "scene.sdr"
        ],
        "scale": 1
      },
      {
        "id": "downsample",
        "op": "box",
        "inputs": [
          "threshold"
        ],
        "scale": 0.5
      },
      {
        "id": "quarter",
        "op": "box",
        "inputs": [
          "downsample"
        ],
        "scale": 0.25
      },
      {
        "id": "x2",
        "op": "blur-x",
        "inputs": [
          "downsample"
        ],
        "scale": 0.5
      },
      {
        "id": "blur",
        "op": "blur-y",
        "inputs": [
          "x2"
        ],
        "scale": 0.5
      },
      {
        "id": "x4",
        "op": "blur-x",
        "inputs": [
          "quarter"
        ],
        "scale": 0.25
      },
      {
        "id": "wide",
        "op": "blur-y",
        "inputs": [
          "x4"
        ],
        "scale": 0.25
      },
      {
        "id": "upsample",
        "op": "combine",
        "inputs": [
          "blur",
          "wide"
        ],
        "scale": 1
      },
      {
        "id": "final",
        "op": "composite",
        "inputs": [
          "scene.sdr",
          "upsample"
        ],
        "scale": 1,
        "format": "rgba8"
      }
    ]
  },
  "pipeline": {
    "version": 2,
    "section": "slyforge.shaders.2",
    "file": "src/pipeline.json",
    "techniques": [
      {
        "id": "raster",
        "en": "Original raster",
        "nl": "Origineel raster"
      },
      {
        "id": "screen",
        "en": "Enhanced screen space",
        "nl": "Schermruimte met diepte"
      },
      {
        "id": "hybrid",
        "en": "Hybrid · world + screen",
        "nl": "Hybride · wereld en scherm"
      },
      {
        "id": "software",
        "en": "Software tracing · BVH",
        "nl": "Softwaretracering · BVH"
      }
    ],
    "passes": [
      {
        "id": "look",
        "en": "GLSL look",
        "nl": "GLSL-stijl",
        "requires": [
          "scene.sdr"
        ],
        "help": {
          "en": "Run the three project sources on the original image, before all other passes.",
          "nl": "Voer de drie bronbestanden uit op het originele beeld, vóór de andere stappen."
        },
        "preview": "colour",
        "io": {
          "inputs": [
            "scene.sdr",
            "source.uv",
            "frame.s"
          ],
          "outputs": [
            "current"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material"
          ],
          "fallback": {
            "en": "Retain the last valid source on a compile error.",
            "nl": "Bewaar bij een compileerfout de laatste geldige bron."
          }
        }
      },
      {
        "id": "lights",
        "en": "Local lights",
        "nl": "Lokale lichten",
        "requires": [
          "depth",
          "lightgrid.v2"
        ],
        "help": {
          "en": "Add surface lighting from registered lights using depth and reconstructed normals. Requires Enhanced screen space.",
          "nl": "Gebruik echte lichtbronnen met diepte en berekende normalen. Vereist schermruimte met diepte."
        },
        "preview": "native",
        "io": {
          "inputs": [
            "current",
            "position.cm",
            "normal.world",
            "lightgrid.v2",
            "world.bvh"
          ],
          "outputs": [
            "current",
            "diffuse",
            "specular",
            "tiles",
            "lights"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Raster skips the grid. A still photo has no surface data. Without valid triangles, up to four selected lamps can use contact shadows.",
            "nl": "Raster slaat het lichtrooster over. Een losse foto heeft geen diepte. Zonder geldige driehoeken kunnen tot vier gekozen lampen contactschaduw geven."
          }
        }
      },
      {
        "id": "bloom",
        "en": "Multiscale glow",
        "nl": "Meerlagige gloed",
        "requires": [
          "rgba16f.render",
          "rgba16f.linear"
        ],
        "help": {
          "en": "Blur bright pixels at half and quarter resolution in linear light and blend them back.",
          "nl": "Verzacht helder licht op halve en kwartresolutie in lineaire kleuren en meng het weer in het beeld."
        },
        "preview": "colour",
        "io": {
          "inputs": [
            "current"
          ],
          "outputs": [
            "current",
            "threshold",
            "blur",
            "wide"
          ],
          "format": "RGBA16F → RGBA8",
          "scale": "1× · ½× · ¼×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Choose the single-pass look on devices without filterable float targets.",
            "nl": "Kies de enkelvoudige stijl wanneer het apparaat geen zwevendekommafilters ondersteunt."
          }
        }
      },
      {
        "id": "grade",
        "en": "Colour grade",
        "nl": "Kleurcorrectie",
        "preview": "colour",
        "requires": [
          "scene.sdr"
        ],
        "help": {
          "en": "Adjust the current SDR image in linear light. Defaults preserve the source. Clipped detail cannot be recovered.",
          "nl": "Pas het SDR-beeld aan in lineair licht. De standaardwaarden behouden het bronbeeld. Uitgebeten detail blijft verloren."
        },
        "io": {
          "inputs": [
            "current",
            "colour.lut"
          ],
          "outputs": [
            "current"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Preserve the encoded SDR input when all controls are neutral.",
            "nl": "Neutrale regelaars behouden de SDR-bron."
          }
        }
      },
      {
        "id": "lens",
        "en": "Lens effects",
        "nl": "Lenseffecten",
        "preview": "colour",
        "requires": [
          "scene.sdr"
        ],
        "help": {
          "en": "Add light spread, grain or lens distortion. For distortion, start at 100% overall strength to avoid double edges.",
          "nl": "Voeg lichtspreiding, korrel of lensvervorming toe. Begin bij vervorming met 100% totale sterkte om dubbele randen te voorkomen."
        },
        "io": {
          "inputs": [
            "current",
            "source.uv",
            "frame.s"
          ],
          "outputs": [
            "current"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Zero weights preserve the input.",
            "nl": "Met alle gewichten op nul blijft het invoerbeeld behouden."
          }
        }
      },
      {
        "id": "material",
        "en": "Surface materials",
        "nl": "Oppervlaktematerialen",
        "preview": "native",
        "requires": [
          "material.atlas"
        ],
        "help": {
          "en": "Shade authored single-layer or paired palette atlases on geometry, before screen effects. Unmapped and luma-only surfaces keep their native response.",
          "nl": "Bewerk enkelvoudige of gekoppelde materiaalatlassen op de geometrie vóór de schermeffecten. Vlakken zonder atlas of met alleen luminantie blijven ongewijzigd."
        },
        "io": {
          "inputs": [
            "material.atlas",
            "source.uv"
          ],
          "outputs": [
            "scene.sdr"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [],
          "fallback": {
            "en": "Keep existing shading on missing atlases, transparent or replaced surfaces.",
            "nl": "Behoud de oorspronkelijke belichting op transparante of vervangen oppervlakken en bij een ontbrekende atlas."
          }
        }
      },
      {
        "id": "occlusion",
        "en": "Ambient occlusion",
        "nl": "Omgevingsschaduw",
        "preview": "native",
        "requires": [
          "scene.sdr",
          "depth"
        ],
        "help": {
          "en": "Requires Enhanced screen space. Darken corners using visible depth and reconstructed normals. Use a low strength where shadows are already baked in.",
          "nl": "Vereist schermruimte met diepte. Verduister hoeken met zichtbare diepte en berekende normalen. Kies een lage sterkte waar al schaduwen in de textures zitten."
        },
        "io": {
          "inputs": [
            "current",
            "depth",
            "normal.world",
            "position.cm"
          ],
          "outputs": [
            "current",
            "aoRaw",
            "aoFiltered"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Keep sky and invalid depth unchanged.",
            "nl": "Sla lucht en ongeldige diepte over."
          }
        }
      },
      {
        "id": "reflection",
        "en": "Screen reflections",
        "nl": "Schermreflecties",
        "preview": "native",
        "requires": [
          "scene.sdr",
          "depth"
        ],
        "help": {
          "en": "Reflect visible surfaces with depth and optionally add one diffuse bounce. Rays outside the image contribute nothing. With active world geometry these settings control the SSR buffers and the fallback if world tracing is unavailable.",
          "nl": "Spiegel zichtbare oppervlakken met diepte en voeg desgewenst één diffuse kaatsing toe. Stralen buiten beeld dragen niets bij. Bij actieve wereldgeometrie gelden deze instellingen voor de SSR-buffers en voor terugval als wereldtracering uitvalt."
        },
        "io": {
          "inputs": [
            "current",
            "depth",
            "normal.world",
            "position.cm"
          ],
          "outputs": [
            "current",
            "ssrSpecular",
            "ssrDiffuse",
            "ssrConfidence"
          ],
          "format": "RGBA16F → RGBA8",
          "scale": "¼× · 1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "A ready world pass takes precedence. Without a hit keep the source.",
            "nl": "Bij werkende wereldtracering krijgt die voorrang. Zonder treffer blijft de bron behouden."
          }
        }
      },
      {
        "id": "atmosphere",
        "en": "Atmosphere",
        "nl": "Atmosfeer",
        "preview": "native",
        "requires": [
          "depth",
          "camera"
        ],
        "help": {
          "en": "Requires Enhanced screen space. Fog follows visible distance and height. Sky changes and clouds start off. Existing level atmospheres take priority.",
          "nl": "Vereist schermruimte met diepte. Mist volgt de zichtbare afstand en hoogte. Luchtwijzigingen en wolken staan eerst uit. Bestaande levelsferen krijgen voorrang."
        },
        "io": {
          "inputs": [
            "current",
            "depth",
            "position.cm",
            "camera",
            "frame.s",
            "sky.mask",
            "world.bvh",
            "lightgrid.v2"
          ],
          "outputs": [
            "current",
            "airClouds",
            "airFog"
          ],
          "format": "RGBA8 · RGBA16F",
          "scale": "1×",
          "history": [
            "air"
          ],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Level atmosphere takes priority. Glare needs an unobstructed sky disc. Ground shadows and rain require scene triangles and a detected outdoor sky.",
            "nl": "De levelsfeer heeft voorrang. Gloed vereist zicht op de zon of maan. Voor slagschaduw en regen zijn wereldgeometrie en een herkende buitenlucht nodig."
          }
        }
      },
      {
        "id": "water",
        "en": "Canal water",
        "nl": "Kanaalwater",
        "requires": [
          "scene.sdr",
          "depth",
          "canal-mask"
        ],
        "help": {
          "en": "Requires a depth-enabled technique. Venice uses the canal mask. Holland checks the upper and lower water contours separately. Other surfaces keep their original result.",
          "nl": "Vereist diepte. Venetië gebruikt het kanaalmasker. Holland controleert beide waterniveaus apart. Andere oppervlakken behouden hun uiterlijk."
        },
        "preview": "native",
        "io": {
          "inputs": [
            "current",
            "canal-mask",
            "position.cm",
            "camera",
            "depth",
            "frame.s"
          ],
          "outputs": [
            "current",
            "waterMask"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Preserve unclassified water and all dry surfaces.",
            "nl": "Behoud onbekende wateroppervlakken en droog terrein."
          }
        }
      },
      {
        "id": "world",
        "en": "World lighting",
        "nl": "Wereldbelichting",
        "preview": "native",
        "requires": [
          "scene.sdr",
          "depth",
          "world.bvh",
          "rgba16f.render",
          "rgba16f.linear"
        ],
        "help": {
          "en": "Choose Hybrid or Software tracing. Rays can hit loaded geometry behind the camera. The local tree holds 16,384 opaque triangles. Cutouts, unloaded areas and some deformations are excluded.",
          "nl": "Kies Hybride of Softwaretracering. Stralen kunnen geladen objecten achter de camera raken. De lokale boom bevat hoogstens 16.384 ondoorzichtige driehoeken. Uitgesneden vormen, ongeladen gebieden en sommige vervormingen vallen weg."
        },
        "io": {
          "inputs": [
            "current",
            "world.bvh",
            "depth",
            "normal.world",
            "position.cm"
          ],
          "outputs": [
            "current",
            "worldDiffuse",
            "worldSpecular",
            "worldConfidence",
            "worldBudget"
          ],
          "format": "RGBA16F → RGBA8",
          "scale": "¼× / ½× / ⅔× → 1×",
          "history": [
            "diffuse",
            "specular"
          ],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Use screen reflections if enabled when no scene tree is ready. Otherwise retain colour.",
            "nl": "Gebruik ingeschakelde schermreflecties zolang de wereldgeometrie ontbreekt. Behoud anders de invoerkleur."
          }
        }
      },
      {
        "id": "adapt",
        "en": "Eye adaptation",
        "nl": "Oogadaptatie",
        "help": {
          "en": "Meter the centre of the current SDR frame in 16 brightness ranges. Uses a filtered 1-pixel exposure history.",
          "nl": "Meet de helderheid in 16 klassen en pas de belichting geleidelijk aan. Het bronbeeld is SDR."
        },
        "preview": "native",
        "requires": [
          "scene.sdr",
          "rgba16f.render",
          "history"
        ],
        "io": {
          "inputs": [
            "current",
            "frame.s"
          ],
          "outputs": [
            "current",
            "meter"
          ],
          "format": "RGBA16F → RGBA8",
          "scale": "1 × 1 px · 1×",
          "history": [
            "exposure"
          ],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Start with a fresh exposure measurement after a reset.",
            "nl": "Meet de belichting opnieuw na een reset."
          }
        }
      },
      {
        "id": "focus",
        "en": "Lens focus",
        "nl": "Scherpstelling",
        "help": {
          "en": "Depth-guided defocus with a round aperture. Use a distance in metres or focus on the centre.",
          "nl": "Gebruik diepte voor onscherpte rond het scherpstelvlak. Kies een afstand in meter of stel automatisch scherp in het midden."
        },
        "preview": "native",
        "requires": [
          "depth"
        ],
        "io": {
          "inputs": [
            "current",
            "depth",
            "camera"
          ],
          "outputs": [
            "current",
            "blurSize"
          ],
          "format": "RGBA8",
          "scale": "1×",
          "history": [],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "Defocus needs reconstructed distance. Raster skips it.",
            "nl": "Scherpstelling gebruikt gereconstrueerde afstand. Raster slaat deze stap over."
          }
        }
      },
      {
        "id": "resolve",
        "en": "Edge treatment",
        "nl": "Randverzachting",
        "help": {
          "en": "Choose native AA, spatial smoothing or temporal reprojection. TAA runs at the internal resolution. Turn off MSAA and FSR to use it.",
          "nl": "Kies de ingebouwde AA, ruimtelijke verzachting of temporele herprojectie. TAA werkt op de interne resolutie. Zet MSAA en FSR uit om TAA te gebruiken."
        },
        "preview": "native",
        "requires": [
          "scene.sdr"
        ],
        "io": {
          "inputs": [
            "current",
            "depth",
            "motion.camera"
          ],
          "outputs": [
            "current",
            "motion",
            "history",
            "edges"
          ],
          "format": "RGBA16F · RGBA8",
          "scale": "1×",
          "history": [
            "colourDepth"
          ],
          "after": [
            "material",
            "look"
          ],
          "fallback": {
            "en": "MSAA, FSR and Raster use the existing renderer. Temporal AA uses camera motion and tracked rigid surfaces when available.",
            "nl": "MSAA, FSR en Raster gebruiken de bestaande renderer. Temporele AA gebruikt camerabeweging en waar mogelijk beweging van starre objecten."
          }
        }
      }
    ],
    "debug": [
      {
        "id": "final",
        "en": "Final image",
        "nl": "Eindbeeld"
      },
      {
        "id": "scene",
        "en": "Original colour",
        "nl": "Oorspronkelijke kleur"
      },
      {
        "id": "depth",
        "en": "View distance",
        "nl": "Kijkafstand"
      },
      {
        "id": "normals",
        "en": "Reconstructed normals",
        "nl": "Berekende normalen"
      },
      {
        "id": "tiles",
        "en": "Lights per tile",
        "nl": "Lichten per tegel"
      },
      {
        "id": "lights",
        "en": "Local irradiance",
        "nl": "Invallend licht"
      },
      {
        "id": "diffuse",
        "en": "Diffuse lighting",
        "nl": "Diffuus licht"
      },
      {
        "id": "specular",
        "en": "Specular lighting",
        "nl": "Glanslicht"
      },
      {
        "id": "threshold",
        "en": "Bright pixels",
        "nl": "Heldere pixels"
      },
      {
        "id": "blur",
        "en": "Half-size blur",
        "nl": "Halve resolutie"
      },
      {
        "id": "wide",
        "en": "Wide blur",
        "nl": "Brede vervaging"
      },
      {
        "id": "aoRaw",
        "en": "Unfiltered visibility",
        "nl": "Zichtbaarheid zonder filter"
      },
      {
        "id": "aoFiltered",
        "en": "Filtered visibility",
        "nl": "Gefilterde zichtbaarheid"
      },
      {
        "id": "ssrSpecular",
        "en": "Reflected light",
        "nl": "Gespiegeld licht"
      },
      {
        "id": "ssrConfidence",
        "en": "Reflection confidence",
        "nl": "Betrouwbaarheid van reflecties"
      },
      {
        "id": "ssrDiffuse",
        "en": "Diffuse bounce",
        "nl": "Diffuse lichtkaatsing"
      },
      {
        "id": "airFog",
        "en": "Fog opacity",
        "nl": "Mistdekking"
      },
      {
        "id": "airClouds",
        "en": "Cloud opacity",
        "nl": "Wolkendekking"
      },
      {
        "id": "waterMask",
        "en": "Canal mask",
        "nl": "Kanaalmasker"
      },
      {
        "id": "worldDiffuse",
        "en": "World indirect light",
        "nl": "Indirect wereldlicht"
      },
      {
        "id": "worldSpecular",
        "en": "World reflections",
        "nl": "Wereldreflecties"
      },
      {
        "id": "worldConfidence",
        "en": "Hit confidence",
        "nl": "Betrouwbaarheid van treffers"
      },
      {
        "id": "worldBudget",
        "en": "Incomplete rays",
        "nl": "Onvolledige stralen"
      },
      {
        "id": "blurSize",
        "en": "Defocus radius",
        "nl": "Onscherptestraal"
      },
      {
        "id": "meter",
        "en": "Adapted exposure",
        "nl": "Aangepaste belichting"
      },
      {
        "id": "motion",
        "en": "Camera motion",
        "nl": "Camerabeweging"
      },
      {
        "id": "history",
        "en": "History acceptance",
        "nl": "Aanvaarde historiek"
      },
      {
        "id": "edges",
        "en": "Edges",
        "nl": "Randen"
      }
    ],
    "params": [
      {
        "id": "threshold",
        "en": "Threshold",
        "nl": "Drempel",
        "min": 0,
        "max": 1,
        "default": 0.45,
        "step": 0.01,
        "unit": "linear",
        "group": "bloom",
        "help": {
          "en": "Linear luminance to pick out.",
          "nl": "Helderheid in lineair licht."
        }
      },
      {
        "id": "knee",
        "en": "Transition",
        "nl": "Overgang",
        "min": 0.01,
        "max": 0.3,
        "default": 0.08,
        "step": 0.01,
        "unit": "linear",
        "group": "bloom",
        "help": {
          "en": "Soften the threshold near light sources.",
          "nl": "Maak de overgang bij lichtbronnen zachter."
        }
      },
      {
        "id": "radius",
        "en": "Blur radius",
        "nl": "Vervagingsstraal",
        "min": 1,
        "max": 12,
        "default": 4,
        "step": 0.5,
        "unit": "px",
        "group": "bloom",
        "help": {
          "en": "Blur radius at the narrower scale in source pixels.",
          "nl": "Straal van de smalle gloed in bronpixels."
        }
      },
      {
        "id": "amount",
        "en": "Amount",
        "nl": "Hoeveelheid",
        "min": 0,
        "max": 2,
        "default": 0.4,
        "step": 0.05,
        "unit": "×",
        "group": "bloom",
        "help": {
          "en": "Intensity of both bloom scales.",
          "nl": "Sterkte van de twee lagen gloed."
        }
      },
      {
        "id": "power",
        "en": "Diffuse strength",
        "nl": "Diffuse sterkte",
        "min": 0,
        "max": 2,
        "default": 0.65,
        "step": 0.05,
        "unit": "×",
        "group": "lights",
        "help": {
          "en": "Additional energy from local lights. Zero preserves the original diffuse result.",
          "nl": "Extra licht uit lokale bronnen. Op nul blijft de diffuse kleur behouden."
        }
      },
      {
        "id": "specular",
        "en": "Specular strength",
        "nl": "Glanssterkte",
        "min": 0,
        "max": 1,
        "default": 0.15,
        "step": 0.01,
        "unit": "×",
        "group": "lights",
        "help": {
          "en": "Screen-space highlights from local light directions.",
          "nl": "Glans op basis van lokale lichtrichting en schermdiepte."
        }
      },
      {
        "id": "scatter",
        "en": "Scattering",
        "nl": "Verstrooiing",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "lights",
        "help": {
          "en": "Approximate light scattering along the view ray inside a lamp radius.",
          "nl": "Benader verstrooiing langs de kijklijn binnen het bereik van een lamp."
        }
      },
      {
        "id": "contact",
        "en": "Contact shadow",
        "nl": "Contactschaduw",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "lights",
        "help": {
          "en": "Trace short occluders in visible depth for selected nearby lights.",
          "nl": "Zoek in de zichtbare diepte naar hindernissen voor de dichtstbijzijnde lichten."
        }
      },
      {
        "id": "gradeExposure",
        "en": "Exposure (EV)",
        "nl": "Belichting (EV)",
        "min": -3,
        "max": 3,
        "default": 0,
        "step": 0.05,
        "unit": "EV",
        "group": "grade",
        "help": {
          "en": "One extra stop doubles the light before tone mapping.",
          "nl": "Eén stop extra verdubbelt het licht vóór de tooncurve."
        }
      },
      {
        "id": "gradeTemperature",
        "en": "Warmth",
        "nl": "Warmte",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Shift white balance from cool blue to warm amber.",
          "nl": "Verschuif de witbalans van koel blauw naar warm amber."
        }
      },
      {
        "id": "gradeTint",
        "en": "White tint",
        "nl": "Wittint",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Balance a green cast against magenta.",
          "nl": "Corrigeer een kleurzweem tussen groen en magenta."
        }
      },
      {
        "id": "gradeLift",
        "en": "Black lift",
        "nl": "Zwartniveau",
        "min": -0.04,
        "max": 0.04,
        "default": 0,
        "step": 0.001,
        "unit": "linear",
        "group": "grade",
        "help": {
          "en": "Set the black level. Small positive values lift darks.",
          "nl": "Stel het zwartniveau in. Kleine positieve waarden maken donkere tinten lichter."
        }
      },
      {
        "id": "gradeGamma",
        "en": "Midtone gamma",
        "nl": "Gamma middentonen",
        "min": 0.5,
        "max": 2,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "grade",
        "help": {
          "en": "Larger values brighten midtones while retaining black and white.",
          "nl": "Hogere waarden verhelderen middentonen met behoud van zwart en wit."
        }
      },
      {
        "id": "gradeGain",
        "en": "Gain",
        "nl": "Versterking",
        "min": 0,
        "max": 2,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "grade",
        "help": {
          "en": "Scale the linear RGB channels together after black lift.",
          "nl": "Vermenigvuldig de lineaire kleurkanalen na de zwartcorrectie."
        }
      },
      {
        "id": "gradeRecover",
        "en": "Shadow recovery",
        "nl": "Schaduwherstel",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Open dark areas without lifting pure black.",
          "nl": "Maak donkere delen beter leesbaar en houd zuiver zwart intact."
        }
      },
      {
        "id": "gradeShoulder",
        "en": "Highlight roll-off",
        "nl": "Lichtafvlakking",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Ease strong highlights into white while retaining their hue.",
          "nl": "Verzacht felle lichtpunten richting wit met behoud van de tint."
        }
      },
      {
        "id": "gradeContrast",
        "en": "Contrast",
        "nl": "Contrast",
        "min": 0.5,
        "max": 1.5,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "grade",
        "help": {
          "en": "Adjust brightness contrast around 18% linear grey.",
          "nl": "Regel het contrast rond 18% lineair grijs."
        }
      },
      {
        "id": "gradeSaturation",
        "en": "Saturation",
        "nl": "Verzadiging",
        "min": 0,
        "max": 2,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "grade",
        "help": {
          "en": "Scale colour relative to luminance. Zero produces greyscale.",
          "nl": "Regel de kleursterkte rond de helderheid. Nul geeft grijstinten."
        }
      },
      {
        "id": "gradeVibrance",
        "en": "Vibrance",
        "nl": "Levendigheid",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Adjust muted colours more than vivid ones.",
          "nl": "Pas zachte kleuren sterker aan dan felle."
        }
      },
      {
        "id": "gradeCurve",
        "en": "Tone curve",
        "nl": "Tooncurve",
        "min": 0,
        "max": 4,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Choose a display curve. ACES and AgX options are creative approximations for SDR.",
          "nl": "Kies een tooncurve. De ACES- en AgX-stijlen zijn creatieve benaderingen voor SDR."
        },
        "choices": [
          {
            "id": 0,
            "en": "Off",
            "nl": "Uit"
          },
          {
            "id": 1,
            "en": "Reinhard",
            "nl": "Reinhard"
          },
          {
            "id": 2,
            "en": "Filmic",
            "nl": "Filmisch"
          },
          {
            "id": 3,
            "en": "ACES-inspired",
            "nl": "ACES-stijl"
          },
          {
            "id": 4,
            "en": "AgX-inspired",
            "nl": "AgX-stijl"
          }
        ]
      },
      {
        "id": "gradeShadows",
        "en": "Shadow tint",
        "nl": "Schaduwtint",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Tint only the shadows from cool teal to warm amber.",
          "nl": "Geef alleen schaduwen een tint van koel blauwgroen tot warm amber."
        }
      },
      {
        "id": "gradeHighlights",
        "en": "Light tint",
        "nl": "Lichttint",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Tint only highlights from cool teal to warm amber.",
          "nl": "Kleur alleen lichte delen van koel blauwgroen tot warm amber."
        }
      },
      {
        "id": "gradeLocal",
        "en": "Local contrast",
        "nl": "Lokaal contrast",
        "min": -1,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Soften or reinforce nearby tone changes. Strong contours are protected.",
          "nl": "Verzacht of versterk lokale toonverschillen. Sterke contouren blijven beschermd."
        }
      },
      {
        "id": "gradeSharpen",
        "en": "Adaptive sharpness",
        "nl": "Adaptieve scherpte",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Enhance fine detail within the local range to limit halos.",
          "nl": "Versterk fijne details binnen het lokale toonbereik om randen te beschermen."
        }
      },
      {
        "id": "gradeDeband",
        "en": "Smooth gradients",
        "nl": "Egale verlopen",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Blend neighbouring pixels only across shallow gradients.",
          "nl": "Meng naburige pixels alleen bij kleine kleurverschillen."
        }
      },
      {
        "id": "gradeDither",
        "en": "Blue-noise dither",
        "nl": "Blauwe ruis",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Apply a fixed blue-noise pattern near the final 8-bit quantisation step.",
          "nl": "Gebruik een vast patroon van blauwe ruis bij de laatste stap naar 8-bit kleur."
        }
      },
      {
        "id": "gradeGamut",
        "en": "Gamut compression",
        "nl": "Kleurbereik",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "grade",
        "help": {
          "en": "Pull out-of-range colours toward equal luminance grey before clipping.",
          "nl": "Trek kleuren buiten het bereik naar grijs met dezelfde helderheid vóór begrenzing."
        }
      },
      {
        "id": "lensDistortion",
        "en": "Distortion",
        "nl": "Vervorming",
        "min": -0.2,
        "max": 0.2,
        "default": 0,
        "step": 0.005,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Bend the image around the centre. Set overall strength to 100% and adjust distortion here. Lower strength blends the shifted edges with the original.",
          "nl": "Buig het beeld rond het midden. Zet de totale sterkte op 100% en regel de vervorming hier. Lagere sterkte mengt de verschoven randen met het origineel."
        }
      },
      {
        "id": "lensDispersion",
        "en": "Dispersion (px)",
        "nl": "Kleurschifting (px)",
        "min": 0,
        "max": 4,
        "default": 0,
        "step": 0.05,
        "unit": "px",
        "group": "lens",
        "help": {
          "en": "Separate red and blue toward the corners by this many source pixels per side.",
          "nl": "Verschuif rood en blauw bij de hoeken met dit aantal bronpixels per kant."
        }
      },
      {
        "id": "lensVignette",
        "en": "Vignette",
        "nl": "Vignet",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Darken the edges gradually, keeping the centre untouched.",
          "nl": "Maak beeldranden geleidelijk donkerder en houd het midden ongewijzigd."
        }
      },
      {
        "id": "lensGrain",
        "en": "Film grain",
        "nl": "Filmkorrel",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Add fine monochrome grain to the midtones.",
          "nl": "Voeg fijne monochrome korrel toe aan de middentonen."
        }
      },
      {
        "id": "lensHalation",
        "en": "Warm halation",
        "nl": "Warme lichtkrans",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Diffuse a warm fringe just outside highlights.",
          "nl": "Verspreid warm licht net buiten felle delen."
        }
      },
      {
        "id": "lensDiffusion",
        "en": "Light diffusion",
        "nl": "Lichtspreiding",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Spread the original colour of nearby highlights.",
          "nl": "Verspreid de eigen kleur van nabije lichtpunten."
        }
      },
      {
        "id": "lensStreak",
        "en": "Horizontal streaks",
        "nl": "Horizontale strepen",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Stretch bright reflections horizontally for an anamorphic effect.",
          "nl": "Rek felle reflecties horizontaal uit voor een anamorf effect."
        }
      },
      {
        "id": "lensGhost",
        "en": "Lens flare",
        "nl": "Lensreflectie",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "",
        "group": "lens",
        "help": {
          "en": "Mirror a faint, softened copy of highlights across the optical centre.",
          "nl": "Spiegel een zachte, zwakke kopie van lichtpunten rond het optische midden."
        }
      },
      {
        "id": "lensGrainRate",
        "en": "Grain rate (Hz)",
        "nl": "Korreltempo (Hz)",
        "min": 0,
        "max": 30,
        "default": 0,
        "step": 1,
        "unit": "Hz",
        "group": "lens",
        "help": {
          "en": "With film grain enabled, change the seed at this rate. Zero freezes the pattern.",
          "nl": "Laat de filmkorrel zo vaak per seconde veranderen. Nul zet het patroon vast."
        }
      },
      {
        "id": "lensRadius",
        "en": "Spread radius (px)",
        "nl": "Spreiding (px)",
        "min": 1,
        "max": 16,
        "default": 4,
        "step": 0.25,
        "unit": "px",
        "group": "lens",
        "help": {
          "en": "Set the reach of diffusion, halation and streaks in source pixels.",
          "nl": "Stel het bereik van lichtspreiding, lichtkransen en strepen in bronpixels in."
        }
      },
      {
        "id": "lensThreshold",
        "en": "Light threshold",
        "nl": "Lichtdrempel",
        "min": 0,
        "max": 1,
        "default": 0.55,
        "step": 0.01,
        "unit": "linear",
        "group": "lens",
        "help": {
          "en": "Set the linear light threshold for diffusion, halation, streaks and flare.",
          "nl": "Kies de lineaire lichtdrempel voor spreiding, kransen, strepen en lensreflectie."
        }
      },
      {
        "id": "materialGGX",
        "en": "GGX energy balance",
        "nl": "Energiebalans van GGX",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Balance diffuse and reflected skylight with Smith visibility and Schlick Fresnel. Requires PBR.",
          "nl": "Verdeel het hemellicht over diffuse en spiegelende reflectie met Smith en Schlick. Vereist PBR."
        }
      },
      {
        "id": "materialOren",
        "en": "Rough diffuse",
        "nl": "Ruwe diffuse reflectie",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Blend in Oren–Nayar diffuse shading using the authored roughness. Requires PBR.",
          "nl": "Meng diffuse reflectie volgens Oren–Nayar in op basis van de ingestelde ruwheid. Vereist PBR."
        }
      },
      {
        "id": "materialRelief",
        "en": "Parallax refinement",
        "nl": "Fijner reliëf",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Refine the height intersection and soften displacement near tile edges. Requires a height map, height scale and parallax.",
          "nl": "Verfijn het snijpunt met de hoogtekaart en verzacht de verschuiving aan tegelranden. Vereist een hoogtekaart, hoogteschaal en parallax."
        }
      },
      {
        "id": "materialShadow",
        "en": "Relief shadow",
        "nl": "Reliëfschaduw",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Refine the horizon shadow in the height field. Requires height, parallax and PBR. Paired palettes follow their local light or the selected sky direction.",
          "nl": "Verfijn de schaduw in het reliëf. Vereist hoogte, parallax en PBR. Gekoppelde paletten volgen de plaatselijke lamp of de ingestelde lichtrichting."
        }
      },
      {
        "id": "materialSpecular",
        "en": "Specular mask",
        "nl": "Glansmasker",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Use the ORM tile's alpha to reduce dielectric reflectance. White retains the original response. Requires PBR.",
          "nl": "Gebruik het alfakanaal van de ORM-tegel om glans op niet-metalen te verminderen. Wit behoudt de oorspronkelijke glans. Vereist PBR."
        }
      },
      {
        "id": "aoMethod",
        "en": "Occlusion method",
        "nl": "Schaduwmethode",
        "min": 0,
        "max": 1,
        "default": 1,
        "step": 1,
        "unit": "",
        "group": "occlusion",
        "choices": [
          {
            "id": 0,
            "en": "SSAO · samples",
            "nl": "SSAO · meetpunten"
          },
          {
            "id": 1,
            "en": "GTAO · horizons",
            "nl": "GTAO · horizonten"
          }
        ],
        "help": {
          "en": "SSAO samples nearby geometry. GTAO integrates the visible angles between depth horizons.",
          "nl": "SSAO meet nabije geometrie. GTAO integreert de zichtbare hoeken tussen dieptehorizonten."
        }
      },
      {
        "id": "aoRadius",
        "en": "Occlusion radius",
        "nl": "Schaduwstraal",
        "min": 5,
        "max": 240,
        "default": 72,
        "step": 1,
        "unit": "cm",
        "group": "occlusion",
        "help": {
          "en": "Maximum distance to geometry that can darken a corner.",
          "nl": "Maximale afstand tot geometrie die een hoek kan verduisteren."
        }
      },
      {
        "id": "aoStrength",
        "en": "Occlusion strength",
        "nl": "Schaduwsterkte",
        "min": 0,
        "max": 1,
        "default": 0.55,
        "step": 0.01,
        "unit": "×",
        "group": "occlusion",
        "help": {
          "en": "Scale darkening once in linear light. Zero keeps the current colour.",
          "nl": "Schaal de verduistering één keer in lineair licht. Nul behoudt de huidige kleur."
        }
      },
      {
        "id": "aoBias",
        "en": "Surface bias",
        "nl": "Oppervlaktedrempel",
        "min": 0,
        "max": 0.35,
        "default": 0.06,
        "step": 0.01,
        "unit": "",
        "group": "occlusion",
        "help": {
          "en": "Ignore shallow angles to prevent a nearly flat surface from shadowing itself.",
          "nl": "Negeer kleine hoeken om te voorkomen dat een bijna vlak oppervlak zichzelf beschaduwt."
        }
      },
      {
        "id": "aoFilter",
        "en": "Edge-aware filter",
        "nl": "Randbewust filter",
        "min": 0,
        "max": 1,
        "default": 0.8,
        "step": 0.01,
        "unit": "×",
        "group": "occlusion",
        "help": {
          "en": "Smooth visibility only across neighbours with matching depth and normals.",
          "nl": "Verzacht de zichtbaarheid alleen tussen naburige pixels met passende diepte en normalen."
        }
      },
      {
        "id": "ssrStrength",
        "en": "Reflection strength",
        "nl": "Reflectiesterkte",
        "min": 0,
        "max": 1,
        "default": 0.45,
        "step": 0.01,
        "unit": "×",
        "group": "reflection",
        "help": {
          "en": "Control the reflected contribution. A missed ray keeps the current colour.",
          "nl": "Regel de bijdrage van reflecties. Een gemiste straal behoudt de huidige kleur."
        }
      },
      {
        "id": "ssrRoughness",
        "en": "Reflection roughness",
        "nl": "Ruwheid van reflecties",
        "min": 0,
        "max": 1,
        "default": 0.32,
        "step": 0.01,
        "unit": "",
        "group": "reflection",
        "help": {
          "en": "Soften and attenuate reflections globally. This pass has no per-pixel material map.",
          "nl": "Verzacht en verzwak alle reflecties. Deze stap heeft geen materiaalkaart per pixel."
        }
      },
      {
        "id": "ssrThickness",
        "en": "Hit thickness",
        "nl": "Trefferdikte",
        "min": 0.5,
        "max": 60,
        "default": 12,
        "step": 0.5,
        "unit": "cm",
        "group": "reflection",
        "help": {
          "en": "Reject large gaps between a ray and the visible surface. Lower this to reduce reflection leaks.",
          "nl": "Verwerp grote afstanden tussen een straal en het zichtbare oppervlak. Verlaag dit bij lekkende reflecties."
        }
      },
      {
        "id": "ssrReach",
        "en": "Ray length",
        "nl": "Straallengte",
        "min": 50,
        "max": 5000,
        "default": 1800,
        "step": 25,
        "unit": "cm",
        "group": "reflection",
        "help": {
          "en": "Maximum reflected ray distance. The screen boundary and a fixed step limit can shorten it.",
          "nl": "Maximale afstand voor een gereflecteerde straal. De beeldrand en een vast aantal stappen kunnen die verkorten."
        }
      },
      {
        "id": "ssrEdge",
        "en": "Edge fade",
        "nl": "Vervaging aan de rand",
        "min": 1,
        "max": 25,
        "default": 7,
        "step": 1,
        "unit": "%",
        "group": "reflection",
        "help": {
          "en": "Fade hits near the screen edge to avoid stretching silhouettes.",
          "nl": "Verzwak treffers aan de beeldrand om uitgerekte contouren te voorkomen."
        }
      },
      {
        "id": "ssrIndirect",
        "en": "Diffuse bounce",
        "nl": "Diffuse lichtkaatsing",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "reflection",
        "help": {
          "en": "Add one colour bounce from visible surfaces. When active this replaces the look’s legacy bounce for this graph.",
          "nl": "Voeg één kleurkaatsing van zichtbare oppervlakken toe. Deze optie vervangt de bestaande lichtkaatsing van de stijl in dit schema."
        }
      },
      {
        "id": "airHaze",
        "en": "Distance haze",
        "nl": "Afstandsnevel",
        "min": 0,
        "max": 3,
        "default": 0.18,
        "step": 0.01,
        "unit": "τ/100 m",
        "group": "atmosphere",
        "help": {
          "en": "Add uniform optical depth per 100 m of visible terrain. Zero removes this contribution.",
          "nl": "Voeg een uniforme optische dikte per 100 m zichtbare wereld toe. Nul schakelt deze bijdrage uit."
        }
      },
      {
        "id": "airFog",
        "en": "Low fog",
        "nl": "Lage mist",
        "min": 0,
        "max": 6,
        "default": 0.42,
        "step": 0.02,
        "unit": "τ/100 m",
        "group": "atmosphere",
        "help": {
          "en": "Set the fog optical depth at and below the reference height. Density falls exponentially above it.",
          "nl": "Kies de optische dikte van de mist op en onder de basishoogte. De dichtheid neemt erboven exponentieel af."
        }
      },
      {
        "id": "airBase",
        "en": "Fog base",
        "nl": "Mistbasis",
        "min": -300,
        "max": 400,
        "default": 0,
        "step": 1,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "World height of the dense fog layer. The level origin is zero.",
          "nl": "Wereldhoogte van de dichte mistlaag. Het nulpunt van het level is de referentie."
        }
      },
      {
        "id": "airHeight",
        "en": "Fog falloff height",
        "nl": "Afnamehoogte",
        "min": 1,
        "max": 200,
        "default": 14,
        "step": 1,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "Each rise by this distance above the base leaves 37% of the previous fog density.",
          "nl": "Per stap van deze hoogte boven de mistbasis blijft 37% van de vorige dichtheid over."
        }
      },
      {
        "id": "airStart",
        "en": "Clear foreground",
        "nl": "Vrije voorgrond",
        "min": 0,
        "max": 200,
        "default": 4,
        "step": 0.5,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "Keep this distance from the camera free of additional fog and haze.",
          "nl": "Houd deze afstand vanaf de camera vrij van extra mist en nevel."
        }
      },
      {
        "id": "airSky",
        "en": "Sky scattering",
        "nl": "Luchtverstrooiing",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Blend scattering over pixels with clear depth. Zero preserves the sky. Clouds have their own switch.",
          "nl": "Meng verstrooiing in pixels zonder geometrie. Nul behoudt de lucht. Wolken hebben een eigen instelling."
        }
      },
      {
        "id": "airRayleigh",
        "en": "Rayleigh scattering",
        "nl": "Rayleighverstrooiing",
        "min": 0,
        "max": 3,
        "default": 1,
        "step": 0.05,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scale wavelength-dependent scattering of sky light. Affects the sky and the tint of the directional light.",
          "nl": "Regel kleurafhankelijke verstrooiing van het hemellicht. Dit beïnvloedt de lucht en de tint van het gerichte licht."
        }
      },
      {
        "id": "airMie",
        "en": "Aerosol scattering",
        "nl": "Aerosolverstrooiing",
        "min": 0,
        "max": 3,
        "default": 0.6,
        "step": 0.05,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scale the forward scattering lobe and attenuation from atmospheric particles.",
          "nl": "Regel voorwaartse verstrooiing en verzwakking van licht door deeltjes in de lucht."
        }
      },
      {
        "id": "airAzimuth",
        "en": "Light direction",
        "nl": "Lichtrichting",
        "min": -180,
        "max": 180,
        "default": -82,
        "step": 1,
        "unit": "°",
        "group": "atmosphere",
        "help": {
          "en": "Set the sky light direction in world space. Zero points along +X and 90° along +Y.",
          "nl": "Kies de richting van het hemellicht in de wereld. Nul wijst langs +X en 90° langs +Y."
        }
      },
      {
        "id": "airElevation",
        "en": "Light elevation",
        "nl": "Hoogtehoek",
        "min": -12,
        "max": 90,
        "default": 25,
        "step": 1,
        "unit": "°",
        "group": "atmosphere",
        "help": {
          "en": "Place the light relative to the horizon. Direct light fades below the horizon.",
          "nl": "Stel de hoek met de horizon in. Onder de horizon neemt het directe licht af."
        }
      },
      {
        "id": "airLight",
        "en": "Light source",
        "nl": "Lichtbron",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "atmosphere",
        "help": {
          "en": "Choose daylight or moonlight for sky, shafts and eligible world and water lighting.",
          "nl": "Kies zon of maan voor de lucht, lichtbundels en ondersteunde wereld- en waterbelichting."
        },
        "choices": [
          {
            "id": 0,
            "en": "Sun",
            "nl": "Zon"
          },
          {
            "id": 1,
            "en": "Moon",
            "nl": "Maan"
          }
        ]
      },
      {
        "id": "airDisc",
        "en": "Disc radius",
        "nl": "Schijfstraal",
        "min": 0,
        "max": 4,
        "default": 0,
        "step": 0.05,
        "unit": "°",
        "group": "atmosphere",
        "help": {
          "en": "Show a sun or moon on clear sky when Sky scattering is active. Zero hides the disc.",
          "nl": "Toon de zon of maan op vrije lucht bij actieve luchtverstrooiing. Nul verbergt de schijf."
        }
      },
      {
        "id": "cloudCover",
        "en": "Cloud cover",
        "nl": "Bewolking",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Raise the fraction of the weather field that forms clouds. Zero disables clouds and their shadows.",
          "nl": "Vergroot het aandeel van het weerveld waar wolken ontstaan. Nul schakelt wolken en hun schaduwen uit."
        }
      },
      {
        "id": "cloudDensity",
        "en": "Cloud optical depth",
        "nl": "Optische wolkendikte",
        "min": 0,
        "max": 8,
        "default": 2,
        "step": 0.1,
        "unit": "τ",
        "group": "atmosphere",
        "help": {
          "en": "Set the vertical optical depth through a completely filled cloud layer.",
          "nl": "Kies de verticale optische dikte van een volledig gevulde wolkenlaag."
        }
      },
      {
        "id": "cloudBase",
        "en": "Cloud base",
        "nl": "Wolkenbasis",
        "min": -100,
        "max": 600,
        "default": 90,
        "step": 1,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "Set the lower boundary of the moving cloud volume in world space.",
          "nl": "Kies de ondergrens van het bewegende wolkenvolume in wereldcoördinaten."
        }
      },
      {
        "id": "cloudThickness",
        "en": "Cloud layer height",
        "nl": "Dikte wolkenlaag",
        "min": 5,
        "max": 300,
        "default": 42,
        "step": 1,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "Set the distance from the cloud base to the highest tops. Also scales the cloud shapes.",
          "nl": "Kies de afstand van de wolkenbasis tot de hoogste toppen. Dit verandert ook de grootte van de wolken."
        }
      },
      {
        "id": "cloudSpeed",
        "en": "Wind speed",
        "nl": "Windsnelheid",
        "min": 0,
        "max": 25,
        "default": 2,
        "step": 0.25,
        "unit": "m/s",
        "group": "atmosphere",
        "help": {
          "en": "Move the field in world space. Zero freezes clouds and their projected shadows.",
          "nl": "Verplaats de wolken in de wereld. Nul zet de wolken en hun schaduwen stil."
        }
      },
      {
        "id": "cloudHeading",
        "en": "Wind direction",
        "nl": "Windrichting",
        "min": -180,
        "max": 180,
        "default": 25,
        "step": 1,
        "unit": "°",
        "group": "atmosphere",
        "help": {
          "en": "Wind travels along this direction from +X towards +Y. Cirrus aligns with the wind.",
          "nl": "De wind waait in deze richting vanaf +X naar +Y. Cirrus volgt de windrichting."
        }
      },
      {
        "id": "cloudShape",
        "en": "Cloud type",
        "nl": "Wolkentype",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "atmosphere",
        "help": {
          "en": "Choose billowing cumulus or thin wind-stretched cirrus within the same volume.",
          "nl": "Kies stapelwolken of dunne, langgerekte sluierwolken in hetzelfde volume."
        },
        "choices": [
          {
            "id": 0,
            "en": "Cumulus",
            "nl": "Stapelwolken"
          },
          {
            "id": 1,
            "en": "Cirrus",
            "nl": "Sluierwolken"
          }
        ]
      },
      {
        "id": "cloudShadow",
        "en": "Cloud shadows",
        "nl": "Wolkenschaduw",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Estimate shadows on visible sun-facing surfaces from the same cloud field. Interior roofs are unknown.",
          "nl": "Benader schaduw aan de lichtzijde van zichtbare oppervlakken met hetzelfde wolkenveld. Binnenruimtes zijn onbekend."
        }
      },
      {
        "id": "airLayer",
        "en": "Existing atmosphere",
        "nl": "Bestaande sfeer",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "atmosphere",
        "help": {
          "en": "Preserve skips this pass when a level atmosphere is active or unknown. Combine explicitly layers both.",
          "nl": "Behoud slaat deze bewerking over bij een actieve of onbekende levelsfeer. Combineren past beide toe."
        },
        "choices": [
          {
            "id": 0,
            "en": "Preserve",
            "nl": "Behoud"
          },
          {
            "id": 1,
            "en": "Combine",
            "nl": "Combineren"
          }
        ]
      },
      {
        "id": "airShafts",
        "en": "Light shafts",
        "nl": "Lichtbundels",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scatter light through visible gaps toward an on-screen light. Requires fog or haze and clear sky pixels.",
          "nl": "Verstrooi licht via zichtbare openingen naar een lichtbron in beeld. Vereist mist of nevel en vrije luchtpixels."
        }
      },
      {
        "id": "waterReflection",
        "en": "Reflections",
        "nl": "Reflecties",
        "min": 0,
        "max": 1,
        "default": 0.8,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Reflect visible geometry. World reflections may fill gaps left by rays outside the screen.",
          "nl": "Spiegel zichtbare geometrie. Wereldreflecties kunnen stralen buiten het scherm aanvullen."
        }
      },
      {
        "id": "waterWaves",
        "en": "Swell",
        "nl": "Deining",
        "min": 0,
        "max": 2,
        "default": 0.75,
        "step": 0.05,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Tilt the surface normals with two long waves. Water geometry and collision stay unchanged.",
          "nl": "Kantel de oppervlaktenormalen met twee lange golven. Geometrie en botsingen blijven gelijk."
        }
      },
      {
        "id": "waterRipples",
        "en": "Fine ripples",
        "nl": "Fijne rimpels",
        "min": 0,
        "max": 1,
        "default": 0.35,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Add short waves fixed in world space. Fine detail fades before it becomes smaller than a pixel.",
          "nl": "Voeg korte golven toe op vaste wereldcoördinaten. Details vervagen voordat ze kleiner worden dan één pixel."
        }
      },
      {
        "id": "waterRain",
        "en": "Rain rings",
        "nl": "Regenkringen",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Create expanding raindrop rings only on the canal. Dry surfaces and the sky stay unchanged.",
          "nl": "Laat regendruppels kringen vormen op het kanaal. Droge oppervlakken en de lucht blijven gelijk."
        }
      },
      {
        "id": "waterRefraction",
        "en": "Surface distortion",
        "nl": "Vervorming",
        "min": 0,
        "max": 8,
        "default": 1.5,
        "step": 0.25,
        "unit": "px",
        "group": "water",
        "help": {
          "en": "Limit displacement of existing water colour in source pixels. Only wave and rain slopes move samples. No submerged depth is available.",
          "nl": "Begrens de verschuiving van de waterkleur in bronpixels. Alleen golven en regen verschuiven die kleur. Onderwaterdiepte ontbreekt."
        }
      },
      {
        "id": "waterFoam",
        "en": "Edge foam",
        "nl": "Schuimrand",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Brighten water beside visible geometry close to the surface. Hidden shores produce no foam.",
          "nl": "Maak het water lichter naast zichtbare geometrie vlak boven het oppervlak. Verborgen oevers geven geen schuim."
        }
      },
      {
        "id": "waterRoughness",
        "en": "Reflection softness",
        "nl": "Zachtere reflecties",
        "min": 0,
        "max": 1,
        "default": 0.25,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Soften valid reflections using nearby samples on the same visible surface. Requires Reflections.",
          "nl": "Verzacht geldige reflecties met nabije pixels van hetzelfde zichtbare oppervlak. Vereist reflecties."
        }
      },
      {
        "id": "waterSpeed",
        "en": "Animation speed",
        "nl": "Animatiesnelheid",
        "min": 0,
        "max": 2,
        "default": 1,
        "step": 0.05,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Scale wave and rain time. Zero fixes the procedural pattern at its initial phase.",
          "nl": "Verander de snelheid van golven en regen. Nul zet het patroon vast in de beginstand."
        }
      },
      {
        "id": "worldDiffuse",
        "en": "Indirect light",
        "nl": "Indirect licht",
        "min": 0,
        "max": 1,
        "default": 0.22,
        "step": 0.01,
        "unit": "×",
        "group": "world",
        "help": {
          "en": "Add one diffuse bounce and sample emissive surfaces. Keep the gain low where lighting is already baked into the scene.",
          "nl": "Voeg één diffuse weerkaatsing toe en bemonster lichtgevende vlakken. Houd deze waarde laag als het licht al in de scène is verwerkt."
        }
      },
      {
        "id": "worldSpecular",
        "en": "Reflections",
        "nl": "Reflecties",
        "min": 0,
        "max": 1,
        "default": 0.2,
        "step": 0.01,
        "unit": "×",
        "group": "world",
        "help": {
          "en": "Trace reflected rays up to 30 m. Behind the camera, colour is estimated from source textures and vertex lighting.",
          "nl": "Volg spiegelstralen tot 30 m. Achter de camera wordt de kleur geschat uit de oorspronkelijke texturen en de belichting op de hoekpunten."
        }
      },
      {
        "id": "worldRoughness",
        "en": "Reflection roughness",
        "nl": "Ruwheid van reflecties",
        "min": 0,
        "max": 1,
        "default": 0.32,
        "step": 0.01,
        "unit": "×",
        "group": "world",
        "help": {
          "en": "Spread reflected rays using GGX. This value applies to all receivers. Rough reflections may look grainy.",
          "nl": "Spreid spiegelstralen met GGX. Deze waarde geldt voor alle ontvangende vlakken. Ruwe reflecties kunnen korrelig ogen."
        }
      },
      {
        "id": "adaptKey",
        "en": "Target grey",
        "nl": "Doelgrijs",
        "min": 0.04,
        "max": 0.5,
        "default": 0.18,
        "step": 0.01,
        "unit": "linear",
        "group": "adapt",
        "help": {
          "en": "Desired linear luminance for the middle range.",
          "nl": "Gewenste lineaire helderheid van de middentonen."
        }
      },
      {
        "id": "adaptLimit",
        "en": "Maximum change",
        "nl": "Maximumverschil",
        "min": 0,
        "max": 4,
        "default": 1.5,
        "step": 0.1,
        "unit": "EV",
        "group": "adapt",
        "help": {
          "en": "Bound the exposure change either side of the original.",
          "nl": "Beperk de stijging en daling tegenover het originele beeld."
        }
      },
      {
        "id": "adaptUp",
        "en": "Brighten",
        "nl": "Lichter maken",
        "min": 0.1,
        "max": 8,
        "default": 1.2,
        "step": 0.1,
        "unit": "/s",
        "group": "adapt",
        "help": {
          "en": "Rate when entering a darker space.",
          "nl": "Snelheid bij de overgang naar een donkere ruimte."
        }
      },
      {
        "id": "adaptDown",
        "en": "Darken",
        "nl": "Donkerder maken",
        "min": 0.1,
        "max": 8,
        "default": 3,
        "step": 0.1,
        "unit": "/s",
        "group": "adapt",
        "help": {
          "en": "Rate when leaving a dark space.",
          "nl": "Snelheid bij het verlaten van een donkere ruimte."
        }
      },
      {
        "id": "focusDistance",
        "en": "Focus distance",
        "nl": "Scherpstelafstand",
        "min": 0.5,
        "max": 100,
        "default": 10,
        "step": 0.5,
        "unit": "m",
        "group": "focus",
        "help": {
          "en": "Distance from the camera to the sharp plane.",
          "nl": "Afstand van de camera tot het scherpe vlak."
        }
      },
      {
        "id": "focusAuto",
        "en": "Centre focus",
        "nl": "Automatisch midden",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "focus",
        "help": {
          "en": "Prefer the centre depth if valid.",
          "nl": "Gebruik de diepte in het midden, indien beschikbaar."
        },
        "choices": [
          {
            "id": 0,
            "en": "Off",
            "nl": "Uit"
          },
          {
            "id": 1,
            "en": "On",
            "nl": "Aan"
          }
        ]
      },
      {
        "id": "focusRange",
        "en": "In focus",
        "nl": "Scherp bereik",
        "min": 0.05,
        "max": 1,
        "default": 0.25,
        "step": 0.05,
        "unit": "×",
        "group": "focus",
        "help": {
          "en": "Relative depth range that stays sharp.",
          "nl": "Relatief dieptebereik dat scherp blijft."
        }
      },
      {
        "id": "focusRadius",
        "en": "Aperture blur",
        "nl": "Lensonscherpte",
        "min": 0,
        "max": 10,
        "default": 3,
        "step": 0.25,
        "unit": "px",
        "group": "focus",
        "help": {
          "en": "Limit the defocus radius and reject foreground leaks.",
          "nl": "Beperk de straal en vermijd kleurlekken langs de voorgrond."
        }
      },
      {
        "id": "aaMode",
        "en": "Method",
        "nl": "Methode",
        "min": 0,
        "max": 3,
        "default": 1,
        "step": 1,
        "unit": "",
        "group": "resolve",
        "help": {
          "en": "Subpixel AA estimates edge coverage. Temporal AA follows the camera and matched rigid triangles. Unreliable moving regions reject history.",
          "nl": "Subpixel-AA schat de dekking langs randen. Temporele AA volgt de camera en herkende vaste driehoeken. Onzekere beweging wist de plaatselijke beeldhistoriek."
        },
        "choices": [
          {
            "id": 0,
            "en": "Native",
            "nl": "Origineel"
          },
          {
            "id": 1,
            "en": "FXAA-inspired",
            "nl": "FXAA-stijl"
          },
          {
            "id": 2,
            "en": "Subpixel morphological",
            "nl": "Morfologisch op subpixelniveau"
          },
          {
            "id": 3,
            "en": "Temporal",
            "nl": "Temporeel"
          }
        ]
      },
      {
        "id": "aaEdge",
        "en": "Edge threshold",
        "nl": "Randdrempel",
        "min": 0.02,
        "max": 0.3,
        "default": 0.1,
        "step": 0.01,
        "unit": "sRGB",
        "group": "resolve",
        "help": {
          "en": "Ignore low-contrast detail.",
          "nl": "Laat details met weinig contrast intact."
        }
      },
      {
        "id": "aaWeight",
        "en": "History weight",
        "nl": "Vorige beelden",
        "min": 0,
        "max": 0.95,
        "default": 0.75,
        "step": 0.05,
        "unit": "×",
        "group": "resolve",
        "help": {
          "en": "Trusted previous-frame contribution before disocclusion checks.",
          "nl": "Gewicht van het vorige beeld vóór de zichtbaarheidscontrole."
        }
      },
      {
        "id": "aaJitter",
        "en": "Projection jitter",
        "nl": "Subpixelvariatie",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "resolve",
        "help": {
          "en": "Vary projection at subpixel scale in compatible temporal views.",
          "nl": "Varieer de projectie met minder dan een pixel bij ondersteunde tijdsfiltering."
        },
        "choices": [
          {
            "id": 0,
            "en": "Off",
            "nl": "Uit"
          },
          {
            "id": 1,
            "en": "On",
            "nl": "Aan"
          }
        ]
      },
      {
        "id": "aaMotion",
        "en": "Camera motion blur",
        "nl": "Cameravervaging",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.05,
        "unit": "×",
        "group": "resolve",
        "help": {
          "en": "Short depth-checked blur from camera motion only.",
          "nl": "Korte vervaging op basis van camerabeweging en diepte."
        }
      },
      {
        "id": "aaDenoise",
        "en": "Light history",
        "nl": "Lichthistoriek",
        "min": 0,
        "max": 0.9,
        "default": 0,
        "step": 0.05,
        "unit": "×",
        "group": "resolve",
        "help": {
          "en": "Separate histories for traced diffuse, specular and atmosphere.",
          "nl": "Filter getraceerd diffuus licht, spiegelingen en sfeer met afzonderlijke beelden."
        }
      },
      {
        "id": "airDrift",
        "en": "Drifting mist",
        "nl": "Mistflarden",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Vary existing haze or fog in world space, up to the nearest visible surface. Zero keeps the original density.",
          "nl": "Varieer de bestaande nevel of mist in de wereld, tot aan het eerste zichtbare oppervlak. Nul behoudt de oorspronkelijke dichtheid."
        }
      },
      {
        "id": "airWind",
        "en": "Mist speed",
        "nl": "Mistsnelheid",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "default": 0.35,
        "unit": "m/s",
        "group": "atmosphere",
        "help": {
          "en": "Move mist along Wind direction independently of cloud speed. Zero freezes the pattern. Requires Drifting mist.",
          "nl": "Verplaats de mist volgens de windrichting, onafhankelijk van de wolkensnelheid. Nul zet de mist stil. Vereist mistflarden."
        }
      },
      {
        "id": "airScale",
        "en": "Mist scale",
        "nl": "Grootte mistflarden",
        "min": 1.5,
        "max": 18,
        "step": 0.5,
        "default": 6,
        "unit": "m",
        "group": "atmosphere",
        "help": {
          "en": "Set the width of the broad mist pattern in metres. Smaller values make finer patches near the camera.",
          "nl": "Kies de breedte van het mistpatroon in meter. Een lagere waarde geeft fijnere flarden dicht bij de camera."
        }
      },
      {
        "id": "airLamp",
        "en": "Lamp light in mist",
        "nl": "Lamplicht in mist",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scatter active local lights in existing fog or haze. Requires Local lights. Set its Scattering to zero because that control takes priority.",
          "nl": "Verstrooi licht van actieve lampen in bestaande mist of nevel. Vereist Lokale lichten. Zet Verstrooiing daar op nul, want die instelling krijgt voorrang."
        }
      },
      {
        "id": "worldRays",
        "en": "Samples per lobe",
        "nl": "Monsters per lichtsoort",
        "min": 0,
        "max": 2,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "world",
        "help": {
          "en": "Trace one, two or four diffuse and specular directions per pixel of the indirect buffer.",
          "nl": "Traceer per pixel van het lichtbeeld één, twee of vier richtingen voor diffuus en spiegelend licht."
        },
        "choices": [
          {
            "id": 0,
            "en": "1 ray",
            "nl": "1 straal"
          },
          {
            "id": 1,
            "en": "2 rays",
            "nl": "2 stralen"
          },
          {
            "id": 2,
            "en": "4 rays",
            "nl": "4 stralen"
          }
        ]
      },
      {
        "id": "worldResolution",
        "en": "Ray resolution",
        "nl": "Resolutie van stralen",
        "min": 0,
        "max": 2,
        "default": 0,
        "step": 1,
        "unit": "",
        "group": "world",
        "help": {
          "en": "Choose the dimensions of the indirect buffers relative to the rendered scene. The debug output remains full size.",
          "nl": "Kies de afmetingen van de lichtbeelden ten opzichte van het spelbeeld. De inspectieweergave blijft op volledige grootte."
        },
        "choices": [
          {
            "id": 0,
            "en": "Quarter",
            "nl": "Kwart"
          },
          {
            "id": 1,
            "en": "Half",
            "nl": "Half"
          },
          {
            "id": 2,
            "en": "Two thirds",
            "nl": "Twee derde"
          }
        ]
      },
      {
        "id": "worldSecond",
        "en": "Second bounce",
        "nl": "Tweede lichtkaatsing",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "world",
        "help": {
          "en": "From the first opaque diffuse hit, trace one more cosine-weighted ray through loaded geometry. Zero disables the extra bounce.",
          "nl": "Traceer bij een eerste diffuus raakpunt één extra straal door geladen geometrie. Nul schakelt de tweede lichtkaatsing uit."
        }
      },
      {
        "id": "worldSky",
        "en": "Sky illumination",
        "nl": "Licht uit de lucht",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "world",
        "help": {
          "en": "Use the selected atmosphere on upward misses. Requires the atmosphere pass, sky strength and an available sky profile.",
          "nl": "Gebruik de ingestelde lucht voor opwaartse stralen zonder treffer. Vereist een actieve atmosfeer met luchtsterkte."
        }
      },
      {
        "id": "waterWorld",
        "en": "Reflections beyond the frame",
        "nl": "Reflecties buiten beeld",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Use the active world tree when a reflection leaves the image. No artificial sky or surface is added when no hit or sky is available.",
          "nl": "Gebruik de actieve wereldgeometrie voor stralen buiten beeld. Zonder treffer of ingestelde lucht blijft de waterkleur behouden."
        }
      },
      {
        "id": "waterMedium",
        "en": "Optical water depth",
        "nl": "Optische waterdiepte",
        "min": 0,
        "max": 8,
        "default": 0,
        "step": 0.05,
        "unit": "m",
        "group": "water",
        "help": {
          "en": "Set an artistic depth for absorption and scattering. The scene only supplies the surface, not the bed.",
          "nl": "Stel een optische diepte voor absorptie en verstrooiing in. Het spelbeeld toont alleen het wateroppervlak."
        }
      },
      {
        "id": "waterClarity",
        "en": "Water scattering",
        "nl": "Verstrooiing in water",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Diffuse some of the absorbed light through the water. Requires an optical water depth.",
          "nl": "Laat een deel van het geabsorbeerde licht in het water verstrooien. Vereist optische waterdiepte."
        }
      },
      {
        "id": "waterCaustics",
        "en": "Underwater glints",
        "nl": "Lichtpatronen in water",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Animate a stylised caustic pattern within the confirmed water mask. No projection onto objects or the ground.",
          "nl": "Beweeg een lichtpatroon binnen het bevestigde watermasker. Het wordt alleen in het water getekend."
        }
      },
      {
        "id": "airLocal",
        "en": "Fog lighting",
        "nl": "Mistbelichting",
        "group": "atmosphere",
        "min": 0,
        "max": 1,
        "step": 1,
        "default": 0,
        "unit": "",
        "choices": [
          {
            "id": 0,
            "en": "Standard",
            "nl": "Standaard"
          },
          {
            "id": 1,
            "en": "Local",
            "nl": "Lokaal"
          }
        ],
        "help": {
          "en": "Local protects dark colours and the first four metres. Light shafts need visible sky, fog or haze and a light direction on screen. Set Scattering under Local lights to zero to avoid a separate glow.",
          "nl": "Lokaal beschermt donkere kleuren en de eerste vier meter. Lichtbundels vereisen zichtbare hemel, mist of nevel en een lichtbron in beeld. Zet Verstrooiing bij Lokale lichten op nul om een aparte gloed te vermijden."
        }
      },
      {
        "id": "materialScale",
        "en": "Relief scale",
        "nl": "Reliëfschaal",
        "min": 0,
        "max": 1,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Retain a fraction of the material's declared height. Both palette draws use the same displaced UV. The game parallax limit still applies.",
          "nl": "Gebruik een deel van de opgegeven reliëfhoogte. Beide kleurlagen verschuiven gelijk. De parallaxlimiet van het spel blijft gelden."
        }
      },
      {
        "id": "materialWet",
        "en": "Wet stone",
        "nl": "Natte steen",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "material",
        "help": {
          "en": "Darken exposed, upward-facing paired materials and narrow their highlights. Requires PBR. This is an explicit wet-surface override.",
          "nl": "Maak naar boven gerichte vlakken met gekoppelde materialen donkerder en hun lichtreflectie scherper. Vereist PBR. Deze knop maakt het oppervlak bewust nat."
        }
      },
      {
        "id": "airKey",
        "en": "Directional light",
        "nl": "Gericht licht",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Relight opaque surfaces from the sun or moon. World lighting tests loaded triangles for shadow. A visible sky and a supported world pass are required.",
          "nl": "Belicht dekkende vlakken vanuit de zon of maan. Wereldbelichting toetst geladen driehoeken op schaduw. Vereist een herkende hemel en actieve wereldbelichting."
        }
      },
      {
        "id": "airPenumbra",
        "en": "Shadow softness",
        "nl": "Zachtheid van schaduw",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Widen the light source for softer shadow edges. Nearby blockers cast sharper shadows. Requires directional light.",
          "nl": "Vergroot de lichtbron voor zachtere schaduwen. Een voorwerp vlak boven de grond geeft een scherpere rand. Vereist gericht licht."
        }
      },
      {
        "id": "waterGlints",
        "en": "Light on ripples",
        "nl": "Licht op rimpels",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "water",
        "help": {
          "en": "Reflect local lights and a visible sun or moon in validated water. Enable Local lights for lamp glints. Roughness spreads highlights across ripples.",
          "nl": "Weerkaats lokale lampen en een zichtbare zon of maan op herkend water. Schakel Lokale lichten in voor lampreflecties. Ruwheid spreidt de glans over golfjes."
        }
      },
      {
        "id": "gradeLut",
        "en": "3D LUT mix",
        "nl": "3D-LUT mengen",
        "min": 0,
        "max": 1,
        "default": 1,
        "step": 0.01,
        "unit": "×",
        "group": "grade",
        "help": {
          "en": "Blend the project’s 9 × 9 × 9 colour table into graded SDR before dithering. Import a .cube in the grade pass. Zero or no table leaves colours unchanged.",
          "nl": "Meng de kleurentabel van het project (9 × 9 × 9) met het SDR-beeld vóór dithering. Importeer een .cube bij kleurcorrectie. Nul of een ontbrekende tabel laat de kleuren intact."
        }
      },
      {
        "id": "airCorona",
        "en": "Sun and moon glare",
        "nl": "Gloed van zon en maan",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Local glare around the visible disc. Native sky coverage, roofs and cloud transmission control the source. Zero disables the optics pass.",
          "nl": "Plaatselijke gloed rond de zichtbare schijf. De originele hemel, daken en bewolking bepalen hoeveel licht doorvalt. Nul schakelt de gloed uit."
        }
      },
      {
        "id": "cloudRim",
        "en": "Cloud backlight",
        "nl": "Tegenlicht op wolken",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Warm rims from forward scattering in sunlit cloud cells. Requires visible volumetric clouds.",
          "nl": "Warm tegenlicht valt door de randen van verlichte wolken. Vereist zichtbare volumetrische wolken."
        }
      },
      {
        "id": "airRain",
        "en": "Rain streaks",
        "nl": "Regenstrepen",
        "min": 0,
        "max": 1,
        "default": 0,
        "step": 0.01,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Windblown drops near the camera. Requires exterior sky and scene triangles in Hybrid or Software mode. Set surface wetness and water rings separately.",
          "nl": "Wind blaast regendruppels langs de camera. Vereist een buitenlucht en scènegeometrie in de hybride of softwaremodus. Stel natte oppervlakken en waterkringen apart in."
        }
      },
      {
        "id": "airRainSpeed",
        "en": "Rain fall speed",
        "nl": "Valsnelheid regen",
        "min": 1,
        "max": 16,
        "default": 9,
        "step": 0.1,
        "unit": "m/s",
        "group": "atmosphere",
        "help": {
          "en": "Fall speed and streak length in metres per second. Cloud speed and heading set the wind.",
          "nl": "De valsnelheid in meter per seconde bepaalt de lengte van de strepen. De snelheid en richting van de wolken bepalen de wind."
        }
      },
      {
        "id": "lightOcclusion",
        "en": "Geometry shadows",
        "nl": "Geometrieschaduwen",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "default": 0,
        "unit": "×",
        "group": "lights",
        "help": {
          "en": "Trace shadows for up to four local lights against the World geometry. Hybrid or Software required. Contact shadow handles unavailable rays and custom sfIrradiance looks.",
          "nl": "Volg schaduwstralen voor maximaal vier lokale lampen in de wereldgeometrie. Vereist Hybride of Software. Contactschaduw vangt ontbrekende stralen en eigen stijlen met sfIrradiance op."
        }
      },
      {
        "id": "lightSource",
        "en": "Source radius",
        "nl": "Straal lichtbron",
        "min": 0,
        "max": 100,
        "step": 1,
        "default": 0,
        "unit": "cm",
        "group": "lights",
        "help": {
          "en": "Zero casts one sharp shadow ray. Larger sources use four samples on a disc for softer geometry shadows. The range of the light stays the same.",
          "nl": "Nul geeft één scherpe schaduwstraal. Grotere bronnen gebruiken vier monsters op een schijf voor zachtere geometrieschaduwen. Het lichtbereik blijft gelijk."
        }
      },
      {
        "id": "airRayRed",
        "en": "Light shafts · red",
        "nl": "Lichtbundels · rood",
        "min": 0,
        "max": 2,
        "step": 0.01,
        "default": 1,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scale red in sun and moon shafts only. 1 keeps the light source colour.",
          "nl": "Regel rood in zon- en maanstralen. 1 bewaart de kleur van de lichtbron."
        }
      },
      {
        "id": "airRayGreen",
        "en": "Light shafts · green",
        "nl": "Lichtbundels · groen",
        "min": 0,
        "max": 2,
        "step": 0.01,
        "default": 1,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scale green in sun and moon shafts only. 1 keeps the light source colour.",
          "nl": "Regel groen in zon- en maanstralen. 1 bewaart de kleur van de lichtbron."
        }
      },
      {
        "id": "airRayBlue",
        "en": "Light shafts · blue",
        "nl": "Lichtbundels · blauw",
        "min": 0,
        "max": 2,
        "step": 0.01,
        "default": 1,
        "unit": "×",
        "group": "atmosphere",
        "help": {
          "en": "Scale blue in sun and moon shafts only. 1 keeps the light source colour.",
          "nl": "Regel blauw in zon- en maanstralen. 1 bewaart de kleur van de lichtbron."
        }
      }
    ],
    "defaults": {
      "version": 2,
      "technique": "screen",
      "passes": [
        "look",
        "lights",
        "bloom"
      ],
      "params": {
        "amount": 0.4,
        "radius": 4,
        "power": 0.65,
        "specular": 0.15
      },
      "debug": "final"
    },
    "debugPasses": {
      "tiles": "lights",
      "lights": "lights",
      "diffuse": "lights",
      "specular": "lights",
      "threshold": "bloom",
      "blur": "bloom",
      "wide": "bloom",
      "aoRaw": "occlusion",
      "aoFiltered": "occlusion",
      "ssrSpecular": "reflection",
      "ssrConfidence": "reflection",
      "ssrDiffuse": "reflection",
      "airFog": "atmosphere",
      "airClouds": "atmosphere",
      "worldDiffuse": "world",
      "worldSpecular": "world",
      "worldConfidence": "world",
      "worldBudget": "world",
      "waterMask": "water",
      "blurSize": "focus",
      "meter": "adapt",
      "motion": "resolve",
      "history": "resolve",
      "edges": "resolve"
    },
    "examples": [
      {
        "id": "glow",
        "en": "Soft glow",
        "nl": "Zachte gloed",
        "passes": [
          "look",
          "bloom"
        ],
        "params": {
          "threshold": 0.52,
          "amount": 0.28
        }
      },
      {
        "id": "lanterns",
        "en": "Lantern walk",
        "nl": "Lantaarnwandeling",
        "passes": [
          "look",
          "lights",
          "bloom"
        ],
        "params": {
          "amount": 0.36,
          "contact": 0.45,
          "scatter": 0.12
        }
      },
      {
        "id": "lagoon",
        "en": "Lagoon",
        "nl": "Lagune",
        "passes": [
          "look",
          "water",
          "lights",
          "bloom"
        ],
        "params": {
          "waterRain": 0.25,
          "waterWaves": 0.95,
          "amount": 0.35
        }
      },
      {
        "id": "bounce",
        "en": "World light",
        "nl": "Wereldlicht",
        "passes": [
          "look",
          "world",
          "bloom"
        ],
        "params": {
          "worldDiffuse": 0.28,
          "worldSpecular": 0.22,
          "amount": 0.25
        }
      }
    ],
    "resources": {
      "version": 2,
      "project": {
        "format": "slyn",
        "author": "mod.json#/author",
        "stages": [
          "src/screen.vert",
          "src/common.glsl",
          "src/post.frag"
        ],
        "definition": "src/pipeline.json",
        "libraryRoot": "src/pipeline.json#/libraries",
        "units": {
          "position": "cm",
          "radius": "cm",
          "colour": "encoded SDR",
          "workingColour": "linear sRGB",
          "alpha": "source",
          "frame": "pre-HUD",
          "depth": "reversed 0..1"
        },
        "libraryPattern": "lib/name.glsl"
      },
      "order": {
        "unique": true,
        "firstIfPresent": "look",
        "geometryBeforeScreen": [
          "material"
        ],
        "feedback": false,
        "scene": "read-only",
        "current": "previous enabled colour, otherwise scene",
        "composition": "mix(scene, current, strength) before HUD"
      },
      "profiles": {
        "webgl2": {
          "portable": [
            "look",
            "grade",
            "lens",
            "bloom"
          ],
          "capture": [
            "depth",
            "lightgrid.v2",
            "camera"
          ],
          "nativeProof": false
        },
        "gl330": {
          "native": true
        },
        "vk450": {
          "native": true
        }
      },
      "inputs": {
        "scene.sdr": "native",
        "current": "computed",
        "camera": "native",
        "depth": "native",
        "position.cm": "reconstructed",
        "normal.world": "reconstructed",
        "motion.camera": "reconstructed",
        "motion.object": "unavailable",
        "lightgrid.v2": "native",
        "material.atlas": "authored",
        "roughness": "authored material only",
        "metallic": "authored material only",
        "ambientOcclusion": "authored material only or reconstructed in occlusion",
        "emissive": "material or palette estimate on BVH hits",
        "canal-mask": "regional water surface and depth coverage",
        "world.bvh": "bounded scene geometry",
        "frame.s": "native",
        "source.uv": "native",
        "light.shadowMaps": "unavailable",
        "colour.lut": "optional authored 9³ sRGB table",
        "sky.mask": "native pre-world colour and depth equality"
      }
    }
  },
  "colourGLSL": "// Portable v2 SDR operations. caneA is the current full-size encoded input.\n// The host applies the project mix once, after all colour operations.\n// 32 by 32 toroidal blue-noise ranks. Byte order runs left to right.\n// Generated with blue-noise.cjs. No external texture or sampler is required.\nconst uint caneBlueTable[256] = uint[256](\n    0x44b41d81u,0x0663ba98u,0x729e16d7u,0x0ffc60c6u,0x29bb69deu,0xd82ff463u,0x8d317f9fu,0xd9996d17u,\n    0x6cde93acu,0x49ea7f0eu,0x41ee5aafu,0x734aaad9u,0x84993fb0u,0x3f8ec315u,0xcff21bb5u,0x5c3bc0a4u,\n    0xc91530e9u,0x951f39fdu,0x8bbd2780u,0xd0812e0cu,0xcdf95f19u,0x0472ad52u,0x567445e6u,0x11f17d29u,\n    0x88527a68u,0xb6d55ba4u,0x4f1a6df3u,0x27be97f6u,0x3a0d7eebu,0x5ff821ddu,0xa90ec598u,0xcf4e04e0u,\n    0x3decb739u,0x4c7501c1u,0xd19bdc32u,0x44e05970u,0x9fb9538fu,0xd235856au,0x34fe8650u,0xa08cb663u,\n    0x229b07c6u,0x12a7e46au,0xaa0562c7u,0x03b11e3au,0xf132d5a5u,0x12a5c108u,0x926a22b2u,0x1bf544cdu,\n    0xd755fb80u,0x7ef83794u,0x83fe4292u,0x7b64efc4u,0x617820fcu,0x72ee4895u,0xebc141dbu,0x59712e14u,\n    0x4775ab27u,0x2858b815u,0x542bbddeu,0xcc2d8e0du,0x17c34258u,0x315b26deu,0x7858078fu,0xd2e4b2a1u,\n    0xe8c00c96u,0x6e0ace87u,0x759d19adu,0x15dba3e7u,0x8aec9ab8u,0xbe7fd1aeu,0x25e1a7f9u,0x378b014bu,\n    0x233d68ebu,0x4be6a15eu,0xd05ef08au,0x3e6c4e33u,0x38690985u,0x169f034du,0xb9854662u,0x51c265f6u,\n    0xf49bd5afu,0x307c3ab3u,0xb14204d6u,0xf87dc01du,0xc727e4a9u,0x3ee571feu,0x36cd1fd7u,0x117ed795u,\n    0x0381572bu,0x97fb1c6fu,0xfa8467b5u,0x2c01dd93u,0xa57c51cbu,0xb5932f5au,0x0e77a36eu,0xff451c5cu,\n    0x4bcb1391u,0x0e5cc4dcu,0x16a729cau,0x56a6603cu,0x0bd81b89u,0xf51a86bfu,0xb0ea4e09u,0x6eb89df2u,\n    0x31efa8c2u,0x7647a28bu,0x70e74ddfu,0xbdf07acdu,0x66f33b99u,0x57cadf45u,0x4124da82u,0x38da2d86u,\n    0x627322e7u,0x23ea17bbu,0xb9355f90u,0x13294a0au,0x20aa6fd2u,0xac6c2a9eu,0x6bc59432u,0x5f7c04ceu,\n    0x0ba0438au,0xa98237f8u,0xf49d06bfu,0x83e6b088u,0xbbe3074fu,0x4702fa8eu,0x540bb4edu,0x184de3a2u,\n    0x53dfc8abu,0x3e5dcc91u,0x1c7bd1feu,0xa03764dbu,0x3d7b5ef7u,0x88c57454u,0xf37e611au,0xf9be8e22u,\n    0x781d3565u,0x75e101b4u,0x2f466613u,0x1dcc9654u,0x11c830b4u,0x9ce823d5u,0x47d138bfu,0x087233aeu,\n    0xd49aef85u,0x2d9e4926u,0xa3ed8db3u,0x497910c3u,0xeb9b8bddu,0x4f3464a9u,0x109afb77u,0x40d85de9u,\n    0x6c550fb1u,0xe9c887f6u,0x80bc2056u,0x61fd28e0u,0x43246b05u,0xe1b50b82u,0x896b2507u,0xcb9d1abcu,\n    0x14c1e22du,0x0d6432abu,0x023cd496u,0xd090b05cu,0x55bbf0a7u,0x68d492fdu,0xdf53c4a6u,0x4afc7c3fu,\n    0x40907762u,0x77bf52dau,0xf37a4ff9u,0x1334466eu,0x7317407du,0x4a182acau,0xac2cec8cu,0x941f6900u,\n    0xa21ef20au,0x2be2067du,0x2fb61ba8u,0xbaeac99cu,0xa5d3e458u,0xf57bb23cu,0xd679123bu,0xafc7e89cu,\n    0x68c935d6u,0x408fb8ffu,0xe68dce6bu,0x6f23820au,0x02872b97u,0xa157e769u,0x44b665cfu,0x834c2660u,\n    0x46b35b9cu,0x9e195b24u,0x485d10edu,0xf752a6d8u,0xf550b10fu,0x08be2198u,0x0dff962eu,0x3cf7ba91u,\n    0x9408ed21u,0x4ccc74e5u,0xb32683bau,0x3ac01870u,0x3065dcc9u,0xda8948c6u,0x36c74e73u,0x6d0579e0u,\n    0xd27187dcu,0x00f6ad2eu,0x98fdd967u,0x8f5eef38u,0x81a32576u,0xad6016e3u,0xae8414e9u,0xa8c55a21u,\n    0x1455b731u,0x2a803d9au,0x09593493u,0x05ab7fc3u,0x410cff49u,0x3ffa70b2u,0xd466a425u,0x508df145u,\n    0xe142fb10u,0xe257bc67u,0xd379aecau,0xd0e81e43u,0x5dd3b799u,0x9706cb95u,0x11f753cfu,0xd3199f74u,\n    0xc68ca17au,0xa20cee1fu,0xf2124b20u,0x5a336da4u,0xee2c7118u,0xb756361cu,0xbd913978u,0x673ee32au,\n    0x760236ecu,0x6f894da8u,0x88b966fau,0x84bcdd51u,0xac8c50f1u,0xf08ad676u,0xaa00e51eu,0xafc28659u,\n    0xf461ce51u,0xc433d928u,0x2ce23b90u,0xa0249203u,0xe500c839u,0x6a0fa648u,0xdb63c24cu,0x2809fc43u\n);\nfloat caneBlue(uvec2 coord) {\n    uint i=(coord.y&31u)*32u+(coord.x&31u);\n    uint v=(caneBlueTable[int(i>>2u)]>>((i&3u)*8u))&255u;\n    return (float(v)+.5)/256.-.5;\n}\nfloat caneColourY(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }\nfloat canePeak(vec3 c) { return max(max(c.x,c.y),c.z); }\nvec3 caneColourAt(vec2 uv) { return texture(caneA,clamp(uv,pixel*.5,1.-pixel*.5)).rgb; }\n\n// Narrow detail and wider contrast in encoded space. Compression contours\n// and ink outlines are excluded from smoothing. Bound the amplified result\n// by the observed neighbours instead of creating new light or dark fringes.\nvec3 caneDetail(vec2 uv,vec3 c,float localAmount,float sharp,float deband) {\n    if(localAmount==0. && sharp==0. && deband==0.) return c;\n    float y=caneColourY(c),nearMean=0.,wideMean=0.,lo=y,hi=y;\n    vec3 smoothColour=c;\n    float weight=1.;\n    for(int i=0;i<4;i++) {\n        vec2 d=(i<2?vec2(1.,0.):vec2(0.,1.))*(i%2==0?1.:-1.)*pixel;\n        vec3 n=caneColourAt(uv+d);\n        float yn=caneColourY(n);\n        nearMean+=yn*.25;\n        lo=min(lo,yn);hi=max(hi,yn);\n        if(localAmount!=0.) wideMean+=.25*caneColourY(caneColourAt(uv+d*3.5));\n        if(deband>0.) {\n            float w=1.-smoothstep(.007,.045,canePeak(abs(c-n)));\n            smoothColour+=w*n;weight+=w;\n        }\n    }\n    vec3 clean=mix(c,smoothColour/weight,deband);\n    float edge=1.-smoothstep(.10,.36,hi-lo);\n    float detail=(y-nearMean)*sharp+(y-wideMean)*localAmount*.48;\n    detail=clamp(detail*edge,lo-y,hi-y);\n    return clamp(clean+vec3(detail),0.,1.);\n}\n\n// Original display approximations. The two inspired curves do not implement\n// a colour-management standard, camera transform or HDR output transform.\nvec3 caneTone(vec3 c,int curve) {\n    if(curve==0) return c;\n    float y=max(caneColourY(c),.000001);\n    if(curve==1) return c/(1.+y); // Luminance Reinhard\n    if(curve==2) {\n        float mapped=y*(y+.12)/(y*(y+.50)+.04);\n        return c*(mapped/y);\n    }\n    if(curve==3) {\n        // ACES-inspired channel shoulders with highlights trending to neutral.\n        vec3 x=mix(c,vec3(y),.09);\n        vec3 mapped=x*(1.9*x+.18)/(x*(1.95*x+.45)+.11);\n        return mix(mapped,vec3(caneColourY(mapped)),.13*smoothstep(.45,2.,y));\n    }\n    // AgX-inspired log exposure and smooth sigmoid with a soft chroma taper.\n    float stops=log2(y/.18);\n    float u=clamp((stops+9.)/14.5,0.,1.);\n    float mapped=pow(u*u*(3.-2.*u),4.3);\n    return mix(c*(mapped/y),vec3(mapped),.57*smoothstep(.46,1.,mapped));\n}\nvec3 caneLimitGamut(vec3 c,float strength) {\n    if(strength==0.) return c;\n    float y=clamp(caneColourY(c),0.,1.);\n    vec3 delta=c-vec3(y);\n    float t=min((1.-y)/max(.000001,canePeak(delta)),y/max(.000001,canePeak(-delta)));\n    return mix(c,vec3(y)+delta*clamp(t,0.,1.),strength);\n}\n// A 9³ sRGB cube is stored in nine adjacent slices of a sampled image.\n// Index arithmetic is identical in WebGL, core GL and Vulkan. No filtering\n// outside a slice and no file or resource identifier is exposed to a guest.\nvec3 caneCubeRGB(ivec3 cell) {\n    return texelFetch(caneB,ivec2(cell.x+cell.z*9,cell.y),0).rgb;\n}\nvec3 caneCube9(vec3 encoded) {\n    vec3 at=clamp(encoded,0.,1.)*8.;\n    ivec3 cell=min(ivec3(floor(at)),ivec3(7));\n    vec3 f=at-vec3(cell);\n    vec3 lo=mix(mix(caneCubeRGB(cell),caneCubeRGB(cell+ivec3(1,0,0)),f.x),\n                mix(caneCubeRGB(cell+ivec3(0,1,0)),caneCubeRGB(cell+ivec3(1,1,0)),f.x),f.y);\n    vec3 hi=mix(mix(caneCubeRGB(cell+ivec3(0,0,1)),caneCubeRGB(cell+ivec3(1,0,1)),f.x),\n                mix(caneCubeRGB(cell+ivec3(0,1,1)),caneCubeRGB(cell+ivec3(1,1,1)),f.x),f.y);\n    return mix(lo,hi,f.z);\n}\nvec3 caneGrade(vec2 uv,vec3 current) {\n    vec4 white=canePassData[30],levels=canePassData[31],tone=canePassData[32];\n    vec4 split=canePassData[33],detail=canePassData[34];\n    if(all(equal(white,vec4(0.))) && all(equal(levels,vec4(1.,1.,0.,0.))) &&\n       all(equal(tone,vec4(1.,1.,0.,0.))) && all(equal(split,vec4(0.))) &&\n       all(equal(detail,vec4(0.)))) return current;\n    vec3 c=caneDecode(caneDetail(uv,current,split.z,split.w,detail.x));\n    vec3 balance=exp2(vec3(.30*white.y+.12*white.z,-.12*white.z,-.32*white.y+.12*white.z));\n    c*=balance*(exp2(white.x)/caneColourY(balance));\n    c=max(vec3(0.),c+white.w*clamp(1.-c,0.,1.))*levels.y;\n    if(levels.x!=1.) c=pow(c,vec3(1./max(.5,levels.x)));\n    float y=caneColourY(c);\n    // Keep absolute black fixed. The soft recovery is strongest above black.\n    c*=1.+levels.z*.75*smoothstep(.001,.02,y)*(1.-smoothstep(.02,.35,y));\n    if(tone.x!=1.) c*=pow(max(caneColourY(c),.0001)/.18,tone.x-1.);\n    y=caneColourY(c);\n    float warmth=mix(split.x,split.y,smoothstep(.055,.64,y));\n    c*=vec3(1.)+warmth*vec3(.18,-.033,-.20);\n    c=caneTone(c,int(tone.w+.5));\n    float peak=canePeak(c);\n    if(peak>.70 && levels.w>0.) {\n        float d=peak-.70;\n        float compressed=.70+d/(1.+d/.30);\n        c*=mix(1.,compressed/peak,levels.w);\n    }\n    y=caneColourY(c);\n    float chroma=(canePeak(c)+canePeak(-c))/max(.05,canePeak(c));\n    float saturation=tone.y*(1.+tone.z*pow(1.-clamp(chroma,0.,1.),2.));\n    c=vec3(y)+(c-vec3(y))*saturation;\n    c=caneEncode(clamp(caneLimitGamut(c,detail.z),0.,1.));\n    if(detail.w>0.) c=mix(c,caneCube9(c),detail.w);\n    if(detail.y>0.) c+=vec3(caneBlue(uvec2(floor(uv/pixel)))*detail.y/255.);\n    return clamp(c,0.,1.);\n}\n\n// Luminance soft knee in linear light. The ghost and streak terms are\n// screen-space approximations and do not imply an identified light source.\nvec3 caneLensLight(vec2 uv,float threshold) {\n    vec3 c=caneDecode(caneColourAt(uv));\n    float y=caneColourY(c);\n    float d=y-threshold,q=clamp((d+.075)/.15,0.,1.);\n    return c*(max(d,.075*q*q)/max(.0001,y));\n}\nfloat caneGrain(uvec2 coord,uint frame) {\n    uint h=coord.x*2654435761u+coord.y*1597334677u+frame*2246822519u+127u;\n    h=(h^(h>>13u))*3266489917u;\n    h=h^(h>>16u);\n    return float(h&65535u)/65535.-.5;\n}\nvec3 caneLens(vec2 uv,vec3 current) {\n    vec4 optics=canePassData[35],effects=canePassData[36],tuning=canePassData[37];\n    if(all(equal(optics,vec4(0.))) && all(equal(effects,vec4(0.)))) return current;\n    // Distance in source pixels keeps circles round on non-square images.\n    vec2 p=(uv-.5)/pixel,corner=vec2(.5)/pixel;\n    float radial=clamp(dot(p,p)/dot(corner,corner),0.,1.);\n    vec2 st=.5+(uv-.5)*(1.+optics.x*radial)/(1.+max(0.,optics.x));\n    vec3 colour=optics.x!=0.?caneColourAt(st):current;\n    if(optics.y>0.) {\n        vec2 shift=p/max(length(p),1.)*pixel*(radial*optics.y);\n        colour.r=caneColourAt(st+shift).r;\n        colour.b=caneColourAt(st-shift).b;\n    }\n    vec3 c=caneDecode(colour),spread=vec3(0.);\n    float radius=tuning.y,threshold=tuning.z;\n    if(effects.x>0. || effects.y>0.) {\n        vec3 halo=vec3(0.);\n        for(int i=0;i<4;i++) {\n            vec2 axis=i<2?vec2(1.,0.):vec2(0.,1.);\n            vec2 d=axis*(i%2==0?1.:-1.);\n            vec2 diagonal=vec2(d.x+d.y,d.y-d.x);\n            halo+=.15*caneLensLight(st+d*pixel*(radius*.47),threshold);\n            halo+=.10*caneLensLight(st+diagonal*pixel*(radius*.7071),threshold);\n        }\n        spread+=effects.y*halo*.68;\n        spread+=effects.x*vec3(.82,.19,.055)*caneColourY(halo);\n    }\n    if(effects.z>0.) {\n        vec3 streak=vec3(0.);\n        for(int i=1;i<=6;i++) {\n            float k=float(i);\n            vec2 d=vec2(k*k*(radius/4.)*pixel.x,0.);\n            streak+=(7.-k)*(caneLensLight(st-d,threshold)+caneLensLight(st+d,threshold));\n        }\n        spread+=effects.z*vec3(.74,.87,1.)*streak/42.;\n    }\n    if(effects.w>0.) {\n        vec2 ghost=.5-(st-.5)*.84;\n        vec2 d=pixel*1.5;\n        vec3 reflection=caneLensLight(ghost+d,threshold)+caneLensLight(ghost-d,threshold);\n        d.x=-d.x;\n        reflection+=caneLensLight(ghost+d,threshold)+caneLensLight(ghost-d,threshold);\n        spread+=effects.w*vec3(.046,.070,.080)*reflection*(1.-smoothstep(.7,1.,radial));\n    }\n    c+=spread*(1.-c);\n    c*=1.-.83*optics.z*smoothstep(.04,1.,radial);\n    c=caneEncode(clamp(c,0.,1.));\n    if(optics.w>0.) {\n        uint phase=uint(mod(floor(max(time,0.)*tuning.x),65536.));\n        float n=caneGrain(uvec2(floor(uv/pixel)),phase);\n        float y=caneColourY(c);\n        c+=vec3(n*optics.w*.085*(4.*y*(1.-y)));\n    }\n    return clamp(c,0.,1.);\n}\n",
  "cinematic": {
    "preset": "cinematic",
    "intensity": 0.9,
    "pipeline": {
      "version": 2,
      "technique": "hybrid",
      "passes": [
        "look",
        "material",
        "lights",
        "occlusion",
        "water",
        "atmosphere",
        "world",
        "bloom",
        "grade",
        "lens",
        "resolve"
      ],
      "debug": "final",
      "params": {
        "power": 1.1,
        "amount": 0.15,
        "contact": 0.89,
        "specular": 0.21,
        "scatter": 0,
        "waterFoam": 0.13,
        "threshold": 0.61,
        "knee": 0.1,
        "radius": 5,
        "materialGGX": 0.8,
        "materialOren": 0.36,
        "materialRelief": 0.36,
        "materialShadow": 0.27,
        "materialSpecular": 0.15,
        "aoStrength": 0.56,
        "aoRadius": 75,
        "aoFilter": 0.85,
        "waterReflection": 0.94,
        "waterWaves": 0.65,
        "waterRain": 0,
        "waterRipples": 0.45,
        "waterRefraction": 1.5,
        "waterRoughness": 0.17,
        "airLight": 0,
        "airElevation": 12,
        "airAzimuth": -110,
        "airDisc": 1.1,
        "airSky": 0.96,
        "airFog": 0.06,
        "airHaze": 0.05,
        "airStart": 6,
        "airHeight": 7,
        "cloudCover": 0.22,
        "cloudShadow": 0.82,
        "airShafts": 0.61,
        "worldDiffuse": 0.1,
        "worldSpecular": 0.07,
        "worldRoughness": 0.36,
        "gradeShadows": 0.03,
        "gradeHighlights": 0.38,
        "gradeLocal": 0.34,
        "gradeShoulder": 0.16,
        "gradeTemperature": 0.65,
        "gradeTint": 0.21,
        "gradeContrast": 1.13,
        "gradeSharpen": 0.36,
        "gradeVibrance": 0.15,
        "gradeExposure": 0,
        "gradeGamut": 0.69,
        "gradeCurve": 4,
        "gradeDeband": 0.03,
        "gradeDither": 0.24,
        "lensVignette": 0.22,
        "lensStreak": 0.08,
        "lensHalation": 0.11,
        "lensDiffusion": 0.05,
        "lensThreshold": 0.57,
        "aaMode": 3,
        "aaJitter": 1,
        "aaWeight": 0.6,
        "aaDenoise": 0.75,
        "gradeGamma": 0.88,
        "worldSecond": 0,
        "worldRays": 0,
        "worldResolution": 0,
        "worldSky": 0.33,
        "airDrift": 0.6,
        "airWind": 0.4,
        "airScale": 5.5,
        "airLamp": 0.64,
        "waterWorld": 0.25,
        "waterMedium": 2.55,
        "waterClarity": 0.62,
        "waterCaustics": 0.35,
        "cloudDensity": 2.1,
        "cloudThickness": 34,
        "gradeSaturation": 0.78,
        "airLocal": 1,
        "airKey": 0.69,
        "airPenumbra": 0.72,
        "waterGlints": 0.66,
        "materialScale": 0.13,
        "materialWet": 0.29,
        "airCorona": 0.75,
        "cloudRim": 0.88,
        "airRain": 0,
        "airRainSpeed": 9,
        "gradeLut": 0.61,
        "gradeGain": 1.01,
        "gradeRecover": 0.18,
        "airMie": 1.2,
        "lightOcclusion": 0.75,
        "lightSource": 0
      },
      "points": [
        [
          1,
          4,
          513,
          -2862,
          471,
          405,
          255,
          165,
          83,
          135
        ],
        [
          2,
          4,
          -487,
          -5074,
          499,
          380,
          255,
          172,
          78,
          143
        ],
        [
          3,
          4,
          -726,
          -4238,
          350,
          340,
          255,
          182,
          117,
          70
        ],
        [
          4,
          4,
          746,
          -2205,
          160,
          180,
          255,
          166,
          86,
          95
        ],
        [
          5,
          4,
          291,
          -3171,
          43,
          315,
          79,
          159,
          255,
          78
        ],
        [
          6,
          4,
          698,
          -2396,
          181,
          148,
          255,
          147,
          55,
          50
        ],
        [
          7,
          4,
          678,
          -2000,
          175,
          275,
          255,
          158,
          78,
          37
        ],
        [
          8,
          4,
          221,
          -3900,
          442,
          630,
          115,
          171,
          255,
          75
        ],
        [
          9,
          4,
          -295,
          -4240,
          180,
          460,
          252,
          131,
          69,
          32
        ]
      ],
      "lut": "0000001b02013c0300610400820500a10600c00700de0700fc0801151f003221004b2400682400862401a42501c22602e02703ff2804183f013440024f42036a4402894503a74604c64706e54908ff4c0d1361033162045064056f65078d6708ad690bcc6b0deb6e10ff731e17830736850955870c75890e948c11b38e14d29117f1931aff99341da80f3daa125cad157baf189ab21bb9b41ed8b621f6b823ffbc5024cd1943d01c62d21f80d4229fd624bed829dbd931f6da3bffdc7529f22248f42669f52c89f534a8f53fc5f54adff657f5f562fff29664ff6383ff6f9fff7eb8ff8dcaff95d7ff95e3ff8defff7efefe780101171d03183e041b62041d83061da2061dc0071dde071efc081e1720163522154e241668251b86251ea4251fc22620e12721ff282218401c3c3f1b55411d6c4420894521a84622c64824e54926ff4d2b1361203961225662247265268e6826ad6a29cd6c2cec6f2eff743a18842537862756882a758a2d958d30b48f32d39235f29438ff9a4e1ea92e3dab315cae337cb0369bb239b9b53cd8b73ff7b942ffbe6824ce3743d13a62d33d81d540a0d743bed848dbda4ff6db58ffdd8a29f34149f4456af54b8bf553aaf55cc6f566e0f671f5f57afff2a268ff7a87ff85a3ff93baff9ecaffa3d7ffa1e1ff98eeff89fdfd8801013620033640053563053b84063aa3063ac0073bde073bfc083c11223633232f4f242e68253686253ca4263cc3263de1283eff29401940373c40325642336e443789463ca84740c74842e64a44ff4e4814623e3a613d5e613d786540906844ae6a47cd6d4aec6f4dff75561884433786455e87497b8a4c988d50b49051d39354f39557ff9b691fa94c3eac4f5dae527cb1559bb358bab55ad9b85df7ba60ffbf8025cf5644d15963d45b81d65ea0d761bfd967dcda6df6dc75ffdf9f2af45f4bf4636cf5698df570abf578c8f681e0f68af4f490fff2ae6dff908bff9aa7ffa6bcffaecaffb0d6fface0ffa2edfe9afdfd9901015921025a430459650558850658a30758c00758de0859fc085a09245c2a25564b2552682651872559a5265ac3275be1285cff2a5d10425a33425454434e6f454e894758a9475ec84960e74b62ff4f6514625c3a62585f62557a655792695cae6c63ce6e68ed706bff76721985613887645f88658289679c8d6cb59170d49372f39675ff9d821faa6a3fad6d5eaf7083b0759fb379bcb67cd9b87bf7ba7effc09725d07444d27763d47a82d67ca1d880bfd985dcdb8af6dc91ffe0b22bf47d4df5816ef5868ff58dadf593c9f69be0f5a1f4f4a6fff1ba71ffa58fffaeaaffb8bdffbdcaffbdd4ffb8dfffaeedfeaafdfda9020176210378420578650676850675a30775c10776df0876fd097709247a27257b46257a682577872577a52678c32779e2287aff2a7b0c437b2a447c4a45766c46728a4773a9487cc84a7ee74c80ff508213637a32647c566577776773936a75ae6d7fce6f86ee7189ff788d19867f398882608980838a7f9e8e83b69289d3958ff49793ff9e9c20ab893fae8b5eb08e84b191a5b295beb699d8b99bf7bb9cffc2ad26d19245d39563d59883d79aa7d7a1c2d9a5dcdbaaf6ddacffe1c42df49c4ef59f70f5a391f5a8aff5aecaf6b3e0f5b7f3f3bafff1c675ffb994ffc1acffc8bdffcac9ffc9d3ffc4ddffbbecfdbafdfdba030294220495420597620797840794a30793c10793df0894fd0995092498272598452599642698862695a52695c42896e22998ff2b980b439a29449a48459b67469b8a4799aa489ac94a9ce84c9eff519f10649c2e659d4d679f6e699b916b99af6e9bcf70a5ee72a8ff79a819879e3889a1588ba47c8da19c909eb794a2d396abf497b1ff9fb421aca740aeaa5fb1ad84b2aca6b4adbfb7b1d8bbb6f4bdbaffc3c226d1b145d4b364d6b683d7b8a7d7bcc6d8c1dddbc6f4dec8ffe2d42ef5b951f5bc72f5bf93f5c3b1f6c7cef4cde2f4cff2f2d0fff0d37affcd98ffd3aeffd7bdffd8c8ffd6d1ffd1ddfeccecfdcbfdfdcb0303b22304b34306b46107b58007b5a207b1c108b1df08b2fd09b20a25b52725b64525b66326b78227b7a427b4c428b4e329b5ff2cb60c44b72a44b84845b96747ba8648bba949b9c94bbae94dbcff53bb0f64bb2e66bc4d68be6c6ac08d6cc2b06ec1d070c3ef73c6ff7ac31688c0368ac3558dc5758fc89692c4b694c4d497c7f598d0ffa1cc20adc640afc95fb2cc7eb4cea0b6cdbfb8cbd8bccef4bed5ffc5d727d2cf46d4d265d6d484d8d6a9d8d6c7d9d7dedcdbf3dfdfffe3e330f5d753f5d875f5da95f5dcb2f6dfcef4e1e3f2e3f1f1e3fff0e07fffdf9cffe2b0ffe4bdffe4c6ffe2ceffdfdefddeedfcdefdfddf0403d02405d14306d26207d37f08d39e08d3c008d0df09cffe09d00a25d32825d34526d46326d48227d5a128d5c329d3e32ad3ff2dd30c44d52a45d64846d76747d88649d9a64adac94cd9e94edbff54d71065d82e67da4e68dc6d6bde8d6de1ad6fe2d071e2f074e4ff7cdd1689df358be2558ee47590e79493e9b495ebd697ecf599eeffa2e41eaee73eb1ea5db3ec7cb5ef9cb7f1bbbaedd9bceef4bfefffc6eb27d3ee46d5f065d7f285d8f3a5daf4c5dbf1dfddeff3e0f2ffe4f133f5f356f5f477f5f497f5f5b4f6f6cff4f4e3f2f2f1f1f1fdefef84ffef9ffff1b0fff2bcfff2c4fff0ccffeedefcedeffceffefef10504ed2505ef4407f06207f08008f19d08f1bc09f1de09eefe0aee0a25f02825f14626f16427f28227f3a028f4c02af4e32bf2ff2ef00c44f22a45f34946f46748f68649f7a64bf9c64dfbe94ffaff55f31065f62f67f84e69fa6e6bfc8d6effac71ffcb74ffec76ffff7df7178afd378cff578eff7791ff9694ffb397ffcf9bffeb9effffa4fb26aeff46b0ff66b2ff84b5ffa1b8ffbcbbffd5bfffedc3ffffc8fe3ccfff5cd1ff7ad3ff97d5ffb1d8ffcadbffdfdffff1e2ffffe4ff5bebff7aecff97eeffb2f0ffc8f1ffd8f2ffe4f2fff0f0fefceffc8affffa1ffffb0ffffbaffffc1ffffccfefedefcfceffcfcffffff"
    }
  },
  "studioLook": {
    "preset": "balanced",
    "intensity": 0.95,
    "pipeline": {
      "version": 2,
      "technique": "screen",
      "passes": [
        "look",
        "material",
        "lights",
        "occlusion",
        "reflection",
        "water",
        "atmosphere",
        "bloom",
        "grade",
        "lens",
        "resolve"
      ],
      "debug": "final",
      "params": {
        "power": 1.15,
        "amount": 0.25,
        "threshold": 0.65,
        "knee": 0.14,
        "radius": 5,
        "contact": 0.78,
        "specular": 0.21,
        "scatter": 0,
        "materialGGX": 0.88,
        "materialOren": 0.4,
        "materialRelief": 0.81,
        "materialShadow": 0.64,
        "materialSpecular": 0.2,
        "materialScale": 0.35,
        "materialWet": 0.21,
        "aoMethod": 1,
        "aoRadius": 65,
        "aoStrength": 0.56,
        "aoFilter": 0.8,
        "ssrStrength": 0.26,
        "ssrRoughness": 0.36,
        "ssrThickness": 9,
        "ssrReach": 1250,
        "ssrEdge": 8,
        "ssrIndirect": 0.08,
        "waterReflection": 0.94,
        "waterWaves": 0.75,
        "waterRain": 0,
        "waterRipples": 0.4,
        "waterRefraction": 1.25,
        "waterFoam": 0.13,
        "waterRoughness": 0.17,
        "waterClarity": 0.66,
        "waterMedium": 2.55,
        "waterCaustics": 0.32,
        "waterGlints": 0.69,
        "waterWorld": 0,
        "airLight": 1,
        "airElevation": 21,
        "airAzimuth": -112,
        "airDisc": 0.85,
        "airSky": 0.29,
        "airFog": 0.04,
        "airHaze": 0.05,
        "airStart": 9,
        "airHeight": 7,
        "airLayer": 0,
        "airLocal": 1,
        "airLamp": 0.71,
        "airShafts": 0.47,
        "airRayRed": 0.89,
        "airRayGreen": 0.96,
        "airRayBlue": 1.03,
        "airCorona": 0.29,
        "airKey": 0,
        "cloudShadow": 0.26,
        "cloudCover": 0.17,
        "cloudDensity": 1.6,
        "cloudThickness": 34,
        "cloudRim": 0.56,
        "airDrift": 0.6,
        "airWind": 0.4,
        "airScale": 5.5,
        "gradeShadows": 0.08,
        "gradeHighlights": 0.24,
        "gradeLocal": 0.23,
        "gradeShoulder": 0.14,
        "gradeTemperature": 0.24,
        "gradeTint": 0.07,
        "gradeContrast": 1.08,
        "gradeSharpen": 0.25,
        "gradeVibrance": 0.12,
        "gradeExposure": 0,
        "gradeGamut": 0.58,
        "gradeCurve": 4,
        "gradeDeband": 0.03,
        "gradeDither": 0.15,
        "gradeGamma": 0.92,
        "gradeGain": 1,
        "gradeRecover": 0.19,
        "gradeSaturation": 0.89,
        "lensVignette": 0.16,
        "lensStreak": 0.07,
        "lensHalation": 0.11,
        "lensDiffusion": 0.07,
        "lensThreshold": 0.63,
        "aaMode": 2,
        "aaJitter": 0,
        "aaWeight": 0.65,
        "aaDenoise": 0.65
      }
    }
  }
};
// An explicit source tag binds exactly one ordinary float declaration.
// The parser never changes whitespace, comments or other declarations.
const definitions = new Map(data.params.map(p => [p.id, p]));
const symbol = id => 'sf' + id.slice(0, 1).toUpperCase() + id.slice(1);
const pattern = /^([ \t]*const[ \t]+float[ \t]+(sf[A-Za-z]+)[ \t]*=[ \t]*)([0-9]{1,3}\.[0-9]{1,8})([ \t]*;[ \t]*\/\/[ \t]*@sf[ \t]+([a-zA-Z]+)(?:[ \t].*)?)$/;
function bindings(source) {
    const found = new Map(), used = new Set(), duplicate = new Set();
    let block = false;
    for (const match of source.matchAll(/[^\r\n]+/g)) {
        const line = match[0], candidate = block ? null : pattern.exec(line);
        // No strings in the v1 source grammar. Skip block comments. Ignore // tails.
        let code = '';
        for (let i=0; i<line.length; i++) {
            if (block) {
                if (line.startsWith('*/', i)) { block=false; i++; code += ' '; }
            } else if (line.startsWith('//', i)) break;
            else if (line.startsWith('/*', i)) { block=true; i++; code += ' '; }
            else code += line[i];
        }
        for (const m of code.matchAll(/\bfloat\s+(sf[A-Za-z]+)\b/g)) {
            if (used.has(m[1])) duplicate.add(m[1]);
            used.add(m[1]);
        }
        if (!candidate) continue;
        const id=candidate[5], p=definitions.get(id), value=Number(candidate[3]);
        if (p && candidate[2]===symbol(id) && value>=p.min && value<=p.max)
            found.set(id, {at:match.index+candidate[1].length, len:candidate[3].length, value});
    }
    for (const id of found.keys()) if (duplicate.has(symbol(id))) found.delete(id);
    return found;
}
function read(source) {
    return Object.fromEntries([...bindings(source)].map(([key,b]) => [key,b.value]));
}
function set(source,id,value) {
    const p=definitions.get(id), b=bindings(source).get(id);
    if (!p || !b || !Number.isFinite(value) || value<p.min || value>p.max)
        throw new Error('Invalid or missing shader control: ' + id);
    const literal=value.toFixed(8).replace(/0+$/, '').replace(/\.$/, '.0');
    return source.slice(0,b.at)+literal+source.slice(b.at+b.len);
}
function identify(source) {
    const name=/^\uFEFF?\/\/ SlyForge Look: ([a-z0-9-]+)[ \t]*(?:\r?\n|$)/.exec(source);
    if (name && data.presets.some(p=>p.id===name[1] && p.samples>0)) return name[1];
    const clean = source.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trimEnd();
    return data.presets.find(p=>p.files['post.frag'].trimEnd()===clean)?.id || '';
}
window.studioCatalog = Object.freeze({...data, read, set, identify});
})();
