// Optional close-up coats. One guide describes a tapered strip whose root
// is attached to a triangle of the replacement skin. Guides in a small
// anatomical zone share a damped inertial response, not a global wind clock.
#pragma once
#include <glm/glm.hpp>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace sly3::mesh::coat {
inline bool valid(glm::vec3 v) {
    return std::isfinite(v.x) && std::isfinite(v.y) && std::isfinite(v.z);
}
inline glm::vec3 unit(glm::vec3 v,glm::vec3 fallback) {
    const float d=glm::dot(v,v);
    return d>1.e-12f && std::isfinite(d)?v*(1.f/std::sqrt(d)):fallback;
}
inline glm::vec3 clampLength(glm::vec3 x,float limit) {
    const float d=glm::dot(x,x);
    return d>limit*limit?x*(limit/std::sqrt(d)):x;
}
struct Response {
    glm::vec3 previous{},speed{},bend{},rate{};
    bool initialized=false;
    // Integrate in world space so turning around the head as well as running
    // produces inertia. A pause preserves the pose. A cut resets the history.
    glm::vec3 step(glm::vec3 target,float scale,float dt) {
        if (!valid(target) || !std::isfinite(scale) || scale<1.e-5f ||
            !std::isfinite(dt)) {
            *this={};
            return {};
        }
        if (initialized && dt<=0.f) return bend;
        if (!initialized || dt<1.e-4f || dt>.12f ||
            glm::length(target-previous)>scale*14.f) {
            previous=target;speed=rate=bend=glm::vec3(0.f);initialized=true;
            return {};
        }
        const glm::vec3 velocity=(target-previous)/dt;
        const glm::vec3 impulse=(velocity-speed)/dt;
        speed=velocity;
        previous=target;
        const auto drive=clampLength(-.14f*impulse-.35f*speed,scale*490.f);
        const int steps=std::max(1,int(std::ceil(dt*150.f)));
        const float h=dt/float(steps);
        for (int i=0;i<steps;++i) {
            rate+=(drive-1500.f*bend-51.f*rate)*h;
            bend=clampLength(bend+rate*h,scale*.21f);
        }
        if (glm::dot(bend,bend)<scale*scale*1.e-10f &&
            glm::dot(rate,rate)<scale*scale*1.e-8f) rate=bend=glm::vec3(0.f);
        return bend;
    }
};
struct Zone {
    Response response;
    glm::vec3 shift{};
    uint32_t guide{};
};
struct Strand {
    glm::vec3 root{},axis{},normal{},side{};
    float length=0,width=0,loft=0,flex=0,turn=0;
    uint32_t start=0,zone=0;
    // A soft bow maintains volume as tips follow the movement. Clamp the
    // inward component to avoid pushing guides through the carrier skin.
    glm::vec3 centre(float t,glm::vec3 lag) const {
        const auto deflection=clampLength(lag*flex,length*.22f);
        auto tip=axis*length+deflection;
        tip+=normal*std::max(0.f,.025f*length-glm::dot(normal,tip));
        tip=unit(tip,axis)*length;
        const auto lift=normal*(4.f*loft)+side*turn;
        return root+t*(axis*length+t*(tip-axis*length)+(1.f-t)*length*lift);
    }
    template<class Vertices>
    void pose(Vertices& v,glm::vec3 drift) const {
        constexpr float ts[3]={0.f,.39f,.74f}, scales[3]={1.f,.82f,.47f};
        for (unsigned j=0;j<3;++j) {
            const auto pt=centre(ts[j],drift);
            const auto across=side*(width*.5f*scales[j]);
            v[start+2*j].pos=pt-across;
            v[start+2*j+1].pos=pt+across;
        }
        v[start+6].pos=centre(1.f,drift);
    }
};
struct Layer {
    std::vector<Strand> guides;
    std::vector<Zone> zones;
    size_t bytes() const {
        return guides.capacity()*sizeof(Strand)+zones.capacity()*sizeof(Zone);
    }
};
// Deterministic microvariation: the same strand receives the same tint and
// curl at every frame, with either graphics API, and irrespective of time.
inline uint32_t scramble(uint32_t x) {
    x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu;
    return x^(x>>16);
}
inline uint32_t tint(uint32_t rgba,float factor) {
    uint32_t result=rgba&0xff000000u;
    for (unsigned i=0;i<24;i+=8)
        result|=uint32_t(std::clamp(float((rgba>>i)&255u)*factor+.5f,0.f,255.f))<<i;
    return result;
}
} // namespace sly3::mesh::coat
