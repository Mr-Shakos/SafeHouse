#pragma once

// A small CPU-only policy, independent of the upload backend. Occluded
// instances are not requests. A stable rank and hysteresis keep a camera
// rocking near a transition from re-uploading geometry every frame.
#include <glm/glm.hpp>
#include <map>
#include <vector>
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>

namespace sly3::mesh::view_detail {
// A changing texture is always read through its original vertex and
// index range. An authored kit can replace neighbouring static parts.
// Operations which would rebuild the complete object cannot opt in.
constexpr bool mayUseMaterial(unsigned method,bool animated,bool targeted) {
    return !animated || (method==3 && !targeted);
}
// Closed relief fixed to a one-sided surface can be visible through its
// back when the camera goes inside a building. Match the native front faces.
// Test transformed edges so a mirrored or non-uniform instance is handled
// exactly as it is by the rasterizer. Leave silhouette and ambiguous views
// alone. Input ranges were validated when loading the source.
template<class Point>
bool behindSurface(const glm::mat4& model,const glm::vec3& eye,uint32_t count,Point point) {
    if (!count || count%3) return false;
    bool valid=false;
    const glm::mat3 basis(model);
    for (uint32_t j=0;j<count;j+=3) {
        const auto a=point(j);
        const auto n=glm::cross(basis*(point(j+1)-a),basis*(point(j+2)-a));
        const auto n2=glm::dot(n,n);
        if (!std::isfinite(n2)) return false;
        if (n2<=1.e-18f) continue;
        const auto dist=glm::dot(n,eye-glm::vec3(model*glm::vec4(a,1.f)));
        if (!(dist<0.f) || !std::isfinite(dist) || dist*dist<=1.e-6f*n2) return false;
        valid=true;
    }
    return valid;
}

constexpr size_t noSpace=size_t(-1);
constexpr size_t maxItems=256;
constexpr uint64_t keepFrames=45;
inline unsigned choose(unsigned ceiling,unsigned current,float distance) {
    if (!(distance>=0.f)) return 0;
    if (distance>(ceiling>=3?48.f:ceiling==2?32.f:20.f)) return 0;
    if (ceiling==4 && distance>(current==4?16.f:14.f)) return 3;
    return ceiling;
}
inline float priority(float distance,float axis,bool authored,bool resident) {
    if (!(std::isfinite(distance) && std::isfinite(axis))) return 0;
    const float centre=.55f+.45f*std::clamp(axis,0.f,1.f);
    return centre*(authored?2.5f:1.f)*(resident?1.12f:1.f)/(1.f+distance);
}
constexpr size_t propLimit(size_t bytes) { return bytes/16*13; }
inline float propScore(const glm::vec3& delta,float radius,const glm::vec3& forward,bool resident) {
    if (!std::isfinite(radius) || !(radius>.001f)) return 0.f;
    float d=glm::length(delta);
    if (!std::isfinite(d) || d>radius*(resident?52.f:48.f)) return 0.f;
    float facing=glm::dot(delta,forward)/std::max(.001f,d);
    if (d>2.f*radius && facing<(resident?.22f:.39f)) return 0.f;
    return priority(d/radius,facing,true,resident);
}
struct Allowance {
    size_t available,items=0,staged=0,count=0;
    bool warm;
    Allowance(size_t limit,size_t committed,bool steady)
      :available(limit>committed?limit-committed:0),warm(steady) {}
    bool admit(size_t bytes,bool upload) const {
        if (!bytes || bytes>available || items>=maxItems) return false;
        if (!upload) return true;
        // Allow a single large, near object even when it exceeds a normal
        // per-frame slice. Initial population can use the whole reserve.
        return !warm || !count || (count<12 && staged<(size_t(8)<<20));
    }
    void assign(size_t bytes,bool upload) {
        available-=bytes;
        ++items;
        if (upload) {staged+=bytes;++count;}
    }
};

// Opt-in coverage estimate for the mesh QA view. Rasterize the original
// strips at a fixed low resolution with reversed depth. Do not equate this
// to final shaded pixels: transparency and effects are deliberately absent.
class Coverage {
    static constexpr int w=192,h=108;
    struct Pixel {float depth=-1.f; uint32_t slot=0;};
    std::vector<Pixel> grid;
    std::vector<glm::vec4> clip;
    void put(glm::vec4 a,glm::vec4 b,glm::vec4 c,uint32_t slot) {
        if (!(a.w>.00001f && b.w>.00001f && c.w>.00001f)) return;
        auto proj=[](const glm::vec4& p) {
            glm::vec3 q=glm::vec3(p)/p.w;
            q.x=(q.x+1.f)*(.5f*w)-.5f;
            q.y=(q.y+1.f)*(.5f*h)-.5f;
            return q;
        };
        auto p=proj(a),q=proj(b),r=proj(c);
        auto lo=glm::max(glm::vec2(0),glm::min(glm::vec2(p),glm::min(glm::vec2(q),glm::vec2(r))));
        auto hi=glm::min(glm::vec2(w-1,h-1),glm::max(glm::vec2(p),glm::max(glm::vec2(q),glm::vec2(r))));
        const auto e=q-p,f=r-p;
        float area=e.x*f.y-e.y*f.x;
        if (!(lo.x<=hi.x && lo.y<=hi.y && std::isfinite(area) && std::abs(area)>1.e-6f)) return;
        const float k=1.f/area;
        for (int y=int(std::ceil(lo.y));y<=hi.y;++y) for (int x=int(std::ceil(lo.x));x<=hi.x;++x) {
            const float dx=x-p.x,dy=y-p.y;
            const float u=k*(dx*f.y-dy*f.x),v=k*(dy*e.x-dx*e.y);
            const float z=p.z+u*e.z+v*f.z;
            if (!(u>=0 && v>=0 && u+v<=1.f && z>=-1.f && z<=1.f)) continue;
            auto& at=grid[size_t(y*w+x)];
            if (z>at.depth) at={z,slot};
        }
    }
public:
    Coverage():grid(w*h) {}
    void triangle(glm::vec4 a,glm::vec4 b,glm::vec4 c,uint32_t slot) {
        // Near-plane clipping matters on the floor, particularly under a
        // close camera. The two sides of the plane use z <= w.
        if (a.z<=a.w && b.z<=b.w && c.z<=c.w) { put(a,b,c,slot);return; }
        glm::vec4 points[4];
        int n=0;
        auto step=[&](glm::vec4 v,glm::vec4 t) {
            const float x=v.w-v.z,y=t.w-t.z;
            if (x>=0.f) points[n++]=v;
            if ((x>=0.f)!=(y>=0.f)) points[n++]=glm::mix(v,t,x/(x-y));
        };
        step(a,b);step(b,c);step(c,a);
        for (int i=2;i<n;++i) put(points[0],points[i-1],points[i],slot);
    }
    template<class Geometry> void add(const Geometry& g,const glm::mat4& vp,const glm::mat4& model,
                                     const std::vector<glm::mat4>* bones) {
        clip.clear();
        clip.reserve(g.avtx.size());
        for (const auto& v:g.avtx) {
            const auto p=glm::vec4(v.pos,1);
            auto world=model*p;
            if (bones && !bones->empty()) {
                auto accum=glm::vec4(0.f);
                int total=0;
                for (int j=0;j<4;++j) if (v.aw[j] && size_t(v.abone[j])<bones->size()) {
                    accum+=(*bones)[v.abone[j]]*p*float(v.aw[j]);
                    total+=v.aw[j];
                }
                if (total) world=accum/float(total);
            }
            clip.push_back(vp*world);
        }
        for (size_t j=0;j+2<g.aindex.size();j+=3) {
            const auto a=g.aindex[j],b=g.aindex[j+1],c=g.aindex[j+2];
            if (a<clip.size() && b<clip.size() && c<clip.size())
                triangle(clip[a],clip[b],clip[c],g.meshSlot);
        }
    }
    std::map<uint32_t,size_t> result() const {
        std::map<uint32_t,size_t> areas;
        for (const auto& entry:grid) if (entry.slot) ++areas[entry.slot];
        return areas;
    }
};
}
