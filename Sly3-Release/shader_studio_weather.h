#pragma once
#include <algorithm>
#include <cstdio>
#include <cstdlib>

// Read only visible submissions for the main camera. A replay, a preview, a
// second view or a paused emitter cannot keep a previous sky flash alive.
// The renderer and the post pass share the calling thread.
namespace slyforge::packs::weather {
enum class Kind { dry, rain, snow };
struct Frame {
    int record{-1};
    float strength{};
    bool inSky{}, inParticles{};
    unsigned drops{}, flakes{};
    float flash{};

    Kind identify(int shader, int texture, int draw) const {
        // Canonical USA ids after regional conversion. The museum rain and
        // fireflies share a parent. Never identify weather by parent alone.
        if (draw == 1 && texture == 22872 &&
            ((record == 35 && shader == 39427) || (record == 15 && shader == 116025) ||
             (record == 21 && shader == 96619))) return Kind::rain;
        if (draw == 2 && texture == 11856 && record == 23 && shader == 91464) return Kind::snow;
        return Kind::dry;
    }
    void skyFade(int oid, float alpha) {
        if (inSky && record == 35 && oid == 32233)
            flash = std::max(flash, std::clamp((alpha - 1.f) / 38.f, 0.f, 1.f));
    }
    float precipitation() const {
        // Signed coverage, not an hour, a random timer or the machine clock.
        if (drops) return std::min(1.f, float(drops) / 80.f);
        return -std::min(1.f, float(flakes) / 48.f);
    }
    void trace() const {
        static const bool logging = std::getenv("SLYFORGE_WEATHER_TRACE") != nullptr;
        if (logging && strength > 0.f)
            std::printf("studio-weather: world=%d drops=%u flakes=%u flash=%.3f coverage=%.3f\n",
                        record,drops,flakes,flash,precipitation());
    }
};
inline thread_local Frame frame;
} // namespace slyforge::packs::weather

// Host-owned optics and rain. AIR is defined. WORLD is optional.
// The lens response acts on the final scene-linearised display colour,
// after temporal reconstruction and before intensity or HUD composition.
namespace slyforge::packs {
inline constexpr auto studioWeather = R"GLSL(
vec3 canePixelRay(vec2 uv) {
    vec4 inf=clipToWorld*vec4(uv*2.-1.,0.,1.);
    vec3 ray=inf.xyz-camera.xyz*inf.w;
    return ray*inversesqrt(max(1.e-16,dot(ray,ray)));
}

// One texel per view. Reproject a finite disk against actual visible SKY
// ownership. Silhouettes, particles and even off-screen samples block energy.
vec3 caneAperture() {
    vec3 direction=caneAirDirection();
    float r=tan(radians(canePassData[14].w));
    if(r<=0. || direction.z<=0.) return vec3(0.);
    mat4 vp=mat4(canePassData[4],canePassData[5],canePassData[6],canePassData[7]);
    vec3 right=normalize(cross(direction,abs(direction.z)>.997?vec3(1.,0.,0.):vec3(0.,0.,1.)));
    vec3 up=cross(right,direction);
    // A clipped disc is rarely symmetric. Integrate the visible part in
    // nine sectors so a cloud covering the centre need not hide a thin rim.
    vec3 sector[9];
    for(int i=0;i<9;++i) sector[i]=vec3(0.);
    float openDots=0., total=0.;
    for(int y=-5;y<=5;++y) for(int x=-5;x<=5;++x) {
        vec2 d=vec2(x,y)/5.5;
        float frac=dot(d,d);
        if(frac>1.) continue;
        float w=1.-.33*frac;
        total+=w;
        vec4 c=vp*vec4(direction+r*(right*d.x+up*d.y),0.);
        if(c.w<.001) continue;
        vec2 st=.5+.5*c.xy/c.w;
        if(any(lessThan(st,vec2(0.)))||any(greaterThanEqual(st,vec2(1.)))) continue;
        if(caneAirOpening(st)) {
            int cell=(x+5)*3/11+3*((y+5)*3/11);
            sector[cell]+=w*vec3(d,1.);
            openDots+=w;
        }
    }
    if(openDots<=0.) return vec3(0.);
    float trans=1.;
    if(canePassData[15].x>0. && canePassData[15].y>0.) {
        float a=radians(canePassData[16].y), rangeM;
        vec2 wind=vec2(cos(a),sin(a));
        float weighted=0.;
        for(int i=0;i<9;++i) {
            vec3 patchData=sector[i];
            if(patchData.z<=0.) continue;
            vec2 offset=patchData.xy/patchData.z;
            vec3 ray=normalize(direction+r*(right*offset.x+up*offset.y));
            vec4 cloud=caneAirVolume(camera.xyz*.01,ray,2000.,wind,caneAirSource(ray),rangeM);
            weighted+=max(0.,1.-cloud.a)*patchData.z;
        }
        trans=weighted/openDots;
    }
    // Preserve the geometric fraction and cloud transmission separately.
    float geometric=openDots/max(1.,total);
    return vec3(geometric,trans,geometric*trans);
}

// A compact forward lobe and a weak six-blade diffraction response.
// No full-frame additive veil. A completely occluded source is an exact bypass.
vec3 caneSolarGlare(vec2 uv) {
    vec3 src=texture(caneA,uv).rgb;
    float visibility=texelFetch(caneB,ivec2(0),0).b;
    if(visibility<=0.) return src;
    vec3 dir=caneAirDirection();
    vec3 ray=canePixelRay(uv);
    float distance2=dot(ray-dir,ray-dir);
    if(distance2>=.34*.34) return src;
    float radius=radians(canePassData[14].w);
    float d=sqrt(max(0.,distance2));
    float angle=d/max(.0025,radius);
    float tail=1.-smoothstep(.15,.34,d);
    float core=1.6*exp2(-.37*angle*angle);
    float halo=.44*exp(-12.*d)/(1.+.034*angle*angle);
    float day=1.-canePassData[14].z;
    mat4 vp=mat4(canePassData[4],canePassData[5],canePassData[6],canePassData[7]);
    vec4 projected=vp*vec4(dir,0.);
    vec2 shift=(uv-(.5+.5*projected.xy/max(.001,projected.w)))*vec2(pixel.y/pixel.x,1.);
    float a=atan(shift.y,shift.x+1.e-7);
    float spokes=.075*pow(abs(cos(a*3.+.24)),72.)*smoothstep(.7,1.9,angle)*exp(-17.*d);
    vec3 energy=caneAirSource(ray).direct;
    float low=1.-smoothstep(.07,.62,dir.z);
    vec3 warm=mix(vec3(1.),vec3(1.,.80,.54),day*low);
    vec3 peak=energy*mix(warm,vec3(1.),exp2(-.7*angle*angle));
    vec3 flare=peak*(.78*core+halo+spokes)*tail*sqrt(visibility)*smoothstep(0.,.02,visibility)*canePassData[98].x;
    vec3 result=caneDecode(src);
    return caneEncode(result+(1.-result)*(1.-exp(-3.8*flare)));
}

#ifdef CANE_STUDIO_WORLD
// Drops fall along the chosen wind in world metres. Two perpendicular
// families of planes parallel to gravity yield finite, moving segments.
// The nearest opaque scene depth clips each segment. Keep the brightest
// candidate and query the scene triangles above it for shelter.
vec2 caneRainPlane(vec3 eye,vec3 ray,float limit,float speed,float density,uint seed) {
    if(abs(ray.x)<.035) return vec2(0.);
    const float stepM=1.65;
    const float lane=.68;
    const float repeatM=2.7;
    vec2 best=vec2(0.);
    float stepSign=sign(ray.x);
    float base=floor(eye.x/stepM);
    for(int i=0;i<10;++i) {
        float slice=base+float(i)*stepSign;
        float offset=caneAirCorners(uint(int(slice))+seed).x;
        float t=((slice+.08+.84*offset)*stepM-eye.x)/ray.x;
        if(t>=limit || t>=16.) break;
        if(t<=.34) continue;
        vec2 st=eye.yz+ray.yz*t;
        float cell=floor(st.x/lane);
        vec4 rand=caneAirCorners(uint(int(slice))*11719u+uint(int(cell))*9629u+seed);
        if(rand.y>density) continue;
        float sizeM=max(.003,t*pixel.y*length(clipToWorld[1].xyz));
        float dx=abs(st.x-(cell+.11+.78*rand.x)*lane);
        float width=.0024+.84*sizeM;
        if(dx>=width) continue;
        // A faster fall extends the shutter interval, not the drop radius.
        float v=speed*(.84+.32*rand.z);
        float z=abs(fract((st.y-v*time)/repeatM+rand.w)-.5)*repeatM;
        float len=.015+.011*v;
        float weight=(1.-smoothstep(.0,width,dx))*(1.-smoothstep(.08*len,len,z));
        weight*=min(1.,.006/sizeM)*smoothstep(.34,1.,t)*(1.-smoothstep(8.,16.,t));
        if(weight>best.x) best=vec2(weight,t);
    }
    return best;
}
vec3 caneRain(vec2 uv) {
    vec3 src=texture(caneA,uv).rgb;
    float density=canePassData[98].z;
    float speed=canePassData[98].w;
    if(density<=0. || speed<=0.) return src;
    vec3 ray=canePixelRay(uv), eye=camera.xyz*.01;
    float limit=sfDepth(uv)>1.e-6 ? length(.01*sfWorld(uv)-eye)-.02 : 16.;
    if(limit<=.34) return src;
    float heading=radians(canePassData[16].y);
    vec2 wind=vec2(cos(heading),sin(heading));
    vec3 down=normalize(vec3(wind*min(6.,canePassData[16].x*.24),-speed));
    vec3 u=vec3(-wind.y,wind.x,0.);
    mat3 basis=transpose(mat3(u,cross(down,u),down));
    vec3 localEye=basis*eye;
    vec3 localRay=basis*ray;
    vec2 a=caneRainPlane(localEye,localRay,limit,speed,density,17309u);
    vec2 b=caneRainPlane(localEye.yxz,localRay.yxz,limit,speed,density,789221u);
    vec2 drop=a.x>b.x?a:b;
    if(drop.x<.012) return src;
    vec3 p=(eye+ray*drop.y)*100.;
    CaneBHit roof=caneBWalk(p,-down,min(2400.,canePassData[21].w),true);
    if(roof.incomplete || roof.id>=0) return src;
    vec3 c=caneDecode(src);
    vec3 tint=mix(vec3(.32,.44,.58),vec3(.11,.18,.28),canePassData[14].z);
    // Lamp highlights use the same positions and units as surface lighting.
    for(int i=0;i<sfLightCount();++i) {
        vec4 lamp=caneLightData[1+2*i];
        vec3 delta=p-lamp.xyz;
        float ratio=dot(delta,delta)/max(1.,lamp.w*lamp.w);
        if(ratio>=1.) continue;
        vec4 e=caneLightData[2+2*i];
        tint+=e.rgb*e.a*(1.-ratio)*(1.-ratio);
    }
    float energy=drop.x*mix(.09,.45,density);
    return caneEncode(clamp(mix(c,caneAirSoftPeak(tint),energy),0.,1.));
}
#endif
)GLSL";
} // namespace slyforge::packs
