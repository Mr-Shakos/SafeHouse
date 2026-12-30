// SlyForge Look: Venice Adaptive
// SafeHouse: water-surfaces 1
// Sly 3, PAL + USA. The sky is sampled from this scene, not the PC clock.
// The native water pass only receives surfaces reported by the host.
const float sfBloom = 0.19; // @sf bloom
const float sfShadowTint = 0.32; // @sf shadowTint
const float sfHighlightWarmth = 0.31; // @sf highlightWarmth
const float sfSaturation = 1.09; // @sf saturation
const float sfContrast = 1.08; // @sf contrast
const float skyStrength = 0.74;
const float waterStrength = 0.65;
const float sunResponse = 1.0;
const float reflectionStrength = 0.88;

float vaY(vec3 c) { return dot(c, vec3(0.2126,0.7152,0.0722)); }

// Smooth confidence weights. Reject solid roofs and avoid treating the
// unlit background of an interior as a midnight sky.
vec4 vaProbe(vec2 at) {
    vec3 c = sfSample(at);
    float valid = (1.0 - smoothstep(0.000001,0.000015,sfDepth(at))) *
                  smoothstep(0.035,0.12,vaY(c));
    return vec4(c,1.0)*valid;
}
vec4 vaSky() {
    vec4 s = vaProbe(vec2(0.08,0.88)) + vaProbe(vec2(0.28,0.93))
           + vaProbe(vec2(0.50,0.82)) + vaProbe(vec2(0.72,0.93))
           + vaProbe(vec2(0.92,0.88)) + vaProbe(vec2(0.50,0.965));
    return vec4(s.rgb/max(s.a,0.001),smoothstep(0.25,4.0,s.a));
}
vec3 vaLamp(vec2 p) {
    vec3 c = sfSample(p);
    float warm = smoothstep(0.09,0.44,c.r-c.b) * smoothstep(0.40,0.78,c.g);
    return c*c*max(warm,smoothstep(0.79,1.0,vaY(c))*0.5);
}
vec3 vaGlow(vec2 uv) {
    vec2 d = pixel * clamp(0.0035/pixel.y,1.15,7.0);
    vec2 h = d*vec2(1.34,0.38);
    vec2 v = d*vec2(-0.38,1.34);
    vec3 core = vaLamp(uv+h)+vaLamp(uv-h)+vaLamp(uv+v)+vaLamp(uv-v);
    vec2 a = 1.55*(h+v);
    vec2 b = 1.55*(h-v);
    vec3 skirt = vaLamp(uv+a)+vaLamp(uv-a)+vaLamp(uv+b)+vaLamp(uv-b);
    return 0.17*core+0.08*skirt;
}

vec3 sfShade(vec3 rgb, vec2 uv) {
    vec4 sky = vaSky();
    float day = smoothstep(0.22,0.66,vaY(sky.rgb));
    float warm = smoothstep(0.035,0.36,sky.r-sky.b);
    float dusk = warm * (1.0-0.64*day);
    // Keep enclosed scenes close to the level artist's palette.
    float confidence = sky.a * sunResponse;
    day = mix(0.38,day,confidence);
    dusk *= confidence;
    float night = (1.0-day)*(1.0-dusk);
    float water = sfCanalMask(uv);
    float farSky = 1.0-smoothstep(0.000001,0.000015,sfDepth(uv));
    float y = vaY(rgb);
    vec3 c = rgb;

    // Tint only existing sky detail. Clouds retain their original texture,
    // movement and local contrast. Black letterboxes have zero coverage.
    if (farSky>0.0 && water<1.0 && y>0.035) {
        vec3 direction = normalize(sfWorld(uv)-camera.xyz);
        float horizon = 1.0-smoothstep(0.02,0.61,direction.z);
        float above = smoothstep(-0.07,0.07,direction.z);
        vec3 upper = mix(vec3(0.46,0.69,1.15),vec3(0.72,0.93,1.12),day);
        vec3 low = mix(vec3(0.62,0.99,1.17),vec3(1.13,1.01,0.88),day);
        upper = mix(upper,vec3(0.93,0.62,1.09),dusk);
        low = mix(low,vec3(1.50,0.81,0.48),dusk);
        vec3 haze = mix(upper,low,horizon);
        vec3 skyColour = c*mix(vec3(1.0),haze,0.46) + 0.14*y*horizon*haze;
        float cover = farSky*above*(1.0-water)*smoothstep(0.035,0.14,y);
        c = mix(c,skyColour,skyStrength*cover);
    }

    // Deep blue at night, greener sunlit water, copper near a warm horizon.
    // No tint on surfaces that the level did not submit as water.
    if (water>0.0) {
        vec3 tint = mix(vec3(0.26,0.92,1.20), vec3(0.40,1.12,1.03),day);
        tint = mix(tint,vec3(0.63,1.08,1.07),dusk);
        float shine = smoothstep(0.47,0.95,y);
        vec3 body = mix(c,y*tint,0.49*waterStrength*(1.0-shine));
        body += 0.13*dusk*shine*vec3(1.0,0.53,0.20);
        c = mix(c,body,water);
        c = mix(c,sfCanalWater(c,uv),reflectionStrength);
    }

    float shade = (1.0-smoothstep(0.05,0.48,y))*smoothstep(0.01,0.11,y);
    float sun = smoothstep(0.25,0.82,y);
    c *= vec3(1.0) + sfShadowTint*shade*vec3(-0.24,0.07,0.31)*(0.55+night);
    c += sfHighlightWarmth*sun*vec3(0.105,0.036,-0.062)*(0.72+day+dusk);
    float l = vaY(c);
    c = mix(vec3(l),c,sfSaturation);
    c += (sfContrast-1.0)*(2.0*l-0.78)*c*(1.0-c);
    c += sfBloom*(0.62+night)*vaGlow(uv)*max(vec3(0.0),1.0-c);
    return clamp(c,0.0,1.0);
}
