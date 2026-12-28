#pragma once

#include "glob.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <map>
#include <utility>
#include <vector>

namespace sly3::mesh {
namespace refine_detail {

// Work in the group's bind space. Topology is shared by position only, never
// by texture coordinate. Every draw retains its own vertices and attributes.
using P = glm::dvec3;
using UV = glm::dvec2;
using Id = std::uint32_t;
constexpr Id none = std::numeric_limits<Id>::max();
inline double squared(P v) { return glm::dot(v, v); }
inline P unit(P v) { return v / std::sqrt(squared(v)); }
inline bool finite(P v) { return std::isfinite(v.x) && std::isfinite(v.y) && std::isfinite(v.z); }
inline bool finiteUV(UV v) { return std::isfinite(v.x) && std::isfinite(v.y); }

struct Arch {
    Id side;
    P offset;
};
struct Face {
    Id v[3]{}, node[3]{}, edge[3]{};
    P normal{0};
    double altitude = 0;
    int winding = 1;
};
struct Edge {
    Id first = none, second = none;  // 3 * triangle + local side
    P offset{0};                    // Phong midpoint offset or bevel bisector
    bool active = false;
    bool authored = false;
};
struct Node {
    Id source;
    bool locked = false;
};

// A palette can repeat a joint or list joints in a different order at a seam.
inline unsigned weightOf(const VTXGLOB& v, unsigned joint) {
    unsigned w = 0;
    for (int i = 0; i < 4; ++i) if (v.abone[i] == joint) w += v.aw[i];
    return w;
}
inline bool sameSkin(const VTXGLOB& a, const VTXGLOB& b) {
    for (int i = 0; i < 4; ++i)
        if (a.aw[i] && weightOf(a, a.abone[i]) != weightOf(b, a.abone[i])) return false;
    return true; // validated totals are equal
}

struct Topology {
    const GLOB& g;
    std::vector<Face> faces;
    std::vector<Edge> edges;
    std::vector<Node> nodes;

    explicit Topology(const GLOB& source) : g(source) {}
    const VTXGLOB& vertex(Id side, unsigned step = 0) const {
        return g.avtx[faces[side / 3].v[(side + step) % 3]];
    }
    Id point(Id side, unsigned step = 0) const {
        return faces[side / 3].node[(side + step) % 3];
    }
    P pos(Id node) const { return P(g.avtx[nodes[node].source].pos); }

    bool read() {
        std::map<std::array<float, 3>, Id> weld;
        std::map<std::pair<Id, Id>, Id> links;
        std::vector<Id> at(g.avtx.size());
        size_t nv = 0, ni = 0;
        faces.reserve(g.aindex.size() / 3);
        for (const auto& sub : g.asubglob) {
            if (sub.pgpu || sub.ivtxFirst != nv || sub.firstIndex != ni || sub.indexCount % 3 ||
                sub.cvtx > g.avtx.size() - nv || sub.indexCount > g.aindex.size() - ni) return false;
            nv += sub.cvtx;
            for (Id i = sub.ivtxFirst; i < nv; ++i) {
                const auto& v = g.avtx[i];
                if (!finite(P(v.pos)) || !finiteUV(UV(v.uv)) || !finite(P(v.normal)) ||
                    squared(P(v.normal)) < 1e-10 || v.fUnbaked > 2) return false;
                unsigned total = 0;
                for (int k = 0; k < 4; ++k) {
                    if (v.aw[k] && v.abone[k] >= g.abone.size()) return false;
                    total += v.aw[k];
                }
                if (total != (g.abone.empty() ? 0u : 255u)) return false;
                const auto it = weld.emplace(std::array<float, 3>{v.pos.x, v.pos.y, v.pos.z}, Id(nodes.size()));
                if (it.second) nodes.push_back({i});
                at[i] = it.first->second;
                auto& node = nodes[at[i]];
                if (!sameSkin(g.avtx[node.source], v)) node.locked = true;
            }
            const size_t end = ni + sub.indexCount;
            for (; ni < end; ni += 3) {
                Face f;
                for (unsigned j = 0; j < 3; ++j) {
                    Id ix = g.aindex[ni + j];
                    if (ix < sub.ivtxFirst || ix >= nv) return false;
                    f.v[j] = ix;
                    f.node[j] = at[ix];
                }
                const P a = pos(f.node[0]), b = pos(f.node[1]), c = pos(f.node[2]);
                const P cross = glm::cross(b - a, c - a);
                const double longest = std::max({squared(b-a), squared(c-b), squared(a-c)});
                if (squared(cross) <= 1e-16 * longest * longest) return false;
                f.altitude = std::sqrt(squared(cross) / longest);
                f.normal = unit(cross);
                if (glm::dot(f.normal, P(g.avtx[f.v[0]].normal)) < 0) {
                    f.winding = -1;
                    f.normal = -f.normal;
                }
                for (unsigned j = 0; j < 3; ++j) {
                    const Id u = f.node[j], v = f.node[(j+1)%3];
                    const auto it = links.emplace(std::minmax(u, v), Id(edges.size()));
                    if (it.second) edges.emplace_back();
                    f.edge[j] = it.first->second;
                    auto& edge = edges[f.edge[j]];
                    if (it.second) edge.first = Id(ni + j);
                    else {
                        if (edge.second != none || point(edge.first) != v) return false;
                        edge.second = Id(ni + j);
                    }
                }
                faces.push_back(f);
            }
        }
        return nv == g.avtx.size() && ni == g.aindex.size();
    }
};

// The game uses a triangle list for drawing and the per-shader vertex window
// for forward lighting. Only publish both lists once every face has passed.
struct Output {
    std::vector<VTXGLOB> vertices;
    std::vector<Id> indices;
    std::vector<SUBGLOB> parts;
    explicit Output(const GLOB& g) : parts(g.asubglob) {}
    void begin(SUBGLOB& s) const {
        s.ivtxFirst = Id(vertices.size());
        s.firstIndex = Id(indices.size());
    }
    void end(SUBGLOB& s) const {
        s.cvtx = Id(vertices.size()) - s.ivtxFirst;
        s.indexCount = Id(indices.size()) - s.firstIndex;
    }
    Id add(const VTXGLOB& v) {
        vertices.push_back(v);
        return Id(vertices.size() - 1);
    }
    bool triangle(Id a, Id b, Id c, P outward, int winding) {
        const P p(vertices[a].pos), q(vertices[b].pos), r(vertices[c].pos);
        const P cross = glm::cross(q - p, r - p);
        if (!finite(cross) || !(winding * glm::dot(cross, outward) > 0.1 * glm::length(cross))) return false;
        indices.insert(indices.end(), {a,b,c});
        return true;
    }
};

inline Id colour(Id a, Id b, Id c, unsigned i, unsigned j, unsigned k) {
    const unsigned n = i+j+k;
    Id result = 0;
    for (int shift = 0; shift < 32; shift += 8) {
        unsigned sum = ((a >> shift) & 255u)*i + ((b >> shift) & 255u)*j + ((c >> shift) & 255u)*k;
        result |= ((sum + n/2) / n) << shift;
    }
    return result;
}

// Integer barycentrics and palette-order tie breaks make independently drawn
// copies of a seam deform identically. Never discard a fifth influence.
inline bool interpolate(const GLOB& g, const Face& f, const unsigned w[3], VTXGLOB& v) {
    const unsigned n = w[0]+w[1]+w[2];
    P normal(0);
    UV uv(0);
    unsigned joints[4]{}, sums[4]{}, count = 0;
    bool first = true;
    for (int i = 0; i < 3; ++i) {
        if (!w[i]) continue;
        const auto& s = g.avtx[f.v[i]];
        if (!first && s.fUnbaked != v.fUnbaked) return false;
        first = false;
        v.fUnbaked = s.fUnbaked;
        normal += unit(P(s.normal)) * double(w[i]);
        uv += UV(s.uv) * double(w[i]);
        for (unsigned k = 0; k < 4; ++k) {
            if (!s.aw[k]) continue;
            unsigned h = 0;
            while (h < count && joints[h] != s.abone[k]) ++h;
            if (h == count) {
                if (count == 4) return false;
                joints[count++] = s.abone[k];
            }
            sums[h] += s.aw[k] * w[i];
        }
    }
    if (squared(normal) < 1e-10) return false;
    v.normal = glm::vec3(unit(normal));
    v.uv = glm::vec2(uv / double(n));
    const auto& a = g.avtx[f.v[0]];
    const auto& b = g.avtx[f.v[1]];
    const auto& c = g.avtx[f.v[2]];
    v.rgbaA = colour(a.rgbaA,b.rgbaA,c.rgbaA,w[0],w[1],w[2]);
    v.rgbaB = colour(a.rgbaB,b.rgbaB,c.rgbaB,w[0],w[1],w[2]);
    v.rgbaSrc = colour(a.rgbaSrc,b.rgbaSrc,c.rgbaSrc,w[0],w[1],w[2]);
    v.isrc = std::numeric_limits<uint16_t>::max();
    unsigned total = 0;
    for (unsigned h = 0; h < count; ++h) {
        v.abone[h] = uint8_t(joints[h]);
        v.aw[h] = uint8_t(sums[h] / n);
        total += v.aw[h];
    }
    for (; count && total < 255; ++total) {
        unsigned best = 0;
        for (unsigned h = 1; h < count; ++h)
            if (sums[h] % n > sums[best] % n ||
                (sums[h] % n == sums[best] % n && joints[h] < joints[best])) best = h;
        ++v.aw[best];
        sums[best] = 0;
    }
    // Keep shader accumulation order identical across a seam, too.
    for (unsigned i = 1; i < count; ++i)
        for (unsigned j = i; j && v.abone[j] < v.abone[j-1]; --j) {
            std::swap(v.abone[j], v.abone[j-1]);
            std::swap(v.aw[j], v.aw[j-1]);
        }
    return true;
}

inline bool organic(Topology& t, Output& out, unsigned n, unsigned curvature, size_t limit,
                    const std::vector<Arch>& controls) {
    if (curvature) for (Edge& e : t.edges) {
        const Id i = e.first, j = e.second;
        if (j == none || t.nodes[t.point(i)].locked || t.nodes[t.point(j)].locked) continue;
        const Face& a = t.faces[i/3];
        const Face& b = t.faces[j/3];
        const double crease = glm::dot(a.normal, b.normal);
        if (a.winding != b.winding || crease > 0.9998 || crease < 0.12) continue;
        const P na = unit(P(t.vertex(i).normal)), nb = unit(P(t.vertex(i,1).normal));
        const P ma = unit(P(t.vertex(j,1).normal)), mb = unit(P(t.vertex(j).normal));
        if (glm::dot(na, ma) < .998 || glm::dot(nb, mb) < .998 || glm::dot(na, nb) < -.05 ||
            std::min({glm::dot(a.normal,na), glm::dot(a.normal,nb),
                      glm::dot(b.normal,ma), glm::dot(b.normal,mb)}) < .18) continue;
        const P d = P(t.vertex(i,1).pos) - P(t.vertex(i).pos);
        const P start = unit(na + ma), finish = unit(nb + mb);
        // Phong projection onto both end tangent planes. Suppress tangential
        // motion, preserve a flat patch, and bound sag by both face heights.
        const double x = glm::dot(d, start), y = glm::dot(d, finish);
        if (x*y >= 0) continue;
        P h = .125 * (y * finish - x * start);
        h -= d * (glm::dot(h, d) / squared(d));
        const double len = glm::length(d);
        if (squared(h) <= 1e-14 * len * len) continue;
        const double cap = std::min(.09 * len, .15 * std::min(a.altitude, b.altitude));
        h *= std::min(1.0, cap / glm::length(h)) * (double(curvature) / 100.0);
        if (std::min(std::abs(glm::dot(h,a.normal)), std::abs(glm::dot(h,b.normal))) <= .00005 * len)
            continue;
        e.active = true;
        e.offset = h;
    }
    // A fitted cylinder has coplanar diagonals and open or capped ends.
    // Neighbouring planes alone cannot identify its visible curvature.
    // Store one control per position edge, including the shared diagonal,
    // so UV seams can use independent vertices without opening a crack.
    for (const Arch& curve : controls) {
        const Id s = curve.side;
        if (s >= t.g.aindex.size() || !finite(curve.offset)) return false;
        Edge& e = t.edges[t.faces[s/3].edge[s%3]];
        if (e.first != s || e.authored || t.nodes[t.point(s)].locked ||
            t.nodes[t.point(s,1)].locked) return false;
        const P chord = t.pos(t.point(s,1)) - t.pos(t.point(s));
        const double depth = squared(curve.offset);
        if (!(depth>0) || depth>squared(chord)*.0625) return false;
        e.offset = curve.offset;
        e.active = e.authored = true;
    }
    const size_t cost[] = {1, n, 2*n-1, n*n};
    size_t count = 0;
    for (const Face& f : t.faces) {
        unsigned split = 0;
        for (Id edge : f.edge) split += t.edges[edge].active;
        if (cost[split] > limit - count) return false;
        count += cost[split];
    }
    if (count == t.faces.size()) return false;
    out.indices.reserve(count*3);
    bool changed = false;
    size_t face = 0;
    for (auto& s : out.parts) {
        const Id old = s.ivtxFirst, width = s.cvtx, nf = s.indexCount / 3;
        out.begin(s);
        out.vertices.insert(out.vertices.end(), t.g.avtx.begin()+old, t.g.avtx.begin()+old+width);
        std::map<std::array<Id,4>, Id> seam;
        for (Id m = 0; m < nf; ++m, ++face) {
            const Face& f = t.faces[face];
            Id base[3];
            bool split[3];
            unsigned sides = 0;
            for (int i = 0; i < 3; ++i) {
                base[i] = s.ivtxFirst + (f.v[i] - old);
                split[i] = t.edges[f.edge[i]].active;
                sides += split[i];
            }
            const auto& e0=t.edges[f.edge[0]];
            const auto& e1=t.edges[f.edge[1]];
            const auto& e2=t.edges[f.edge[2]];
            const bool wall=int(e0.authored)+int(e1.authored)+int(e2.authored)>=2;
            auto normalAt = [&](VTXGLOB& dst, double a, double b, double c) {
                // Derivatives of the same quadratic triangle used for position.
                // End caps with one curved edge keep their planar normals.
                const P dp = t.pos(f.node[1])-t.pos(f.node[0]) +
                    4.0*((a-b)*e0.offset+c*(e1.offset-e2.offset));
                const P dq = t.pos(f.node[2])-t.pos(f.node[0]) +
                    4.0*((a-c)*e2.offset+b*(e1.offset-e0.offset));
                const P area = glm::cross(dp,dq) * double(f.winding);
                if (squared(area) < 1e-14) return;
                const P surface=unit(area);
                if (glm::dot(surface,f.normal)>.55 && glm::dot(surface,P(dst.normal))>.25)
                    dst.normal=glm::vec3(surface);
            };
            if (wall) {
                for (int j=0;j<3;++j) {
                    VTXGLOB v=t.g.avtx[f.v[j]];
                    normalAt(v,j==0,j==1,j==2);
                    // A shared index can also belong to a flat cap.
                    if (squared(P(v.normal)-P(t.g.avtx[f.v[j]].normal))>1.e-10) base[j]=out.add(v);
                }
            }
            auto tri = [&](Id a, Id b, Id c) {
                return a != none && b != none && c != none && out.triangle(a,b,c,f.normal,f.winding);
            };
            auto sample = [&](unsigned origin, unsigned u, unsigned v) -> Id {
                unsigned w[3];
                w[origin] = n-u-v;
                w[(origin+1)%3] = u;
                w[(origin+2)%3] = v;
                for (int j = 0; j < 3; ++j) if (w[j] == n) return base[j];
                std::array<Id,4> key{};
                bool onEdge = false;
                for (int j = 0; j < 3; ++j) if (!w[j]) {
                    unsigned a = (j+1)%3, b = (j+2)%3;
                    if (f.v[a] > f.v[b]) std::swap(a,b);
                    key = {f.v[a], f.v[b], w[b], Id(wall)};
                    const auto it = seam.find(key);
                    if (it != seam.end()) return it->second;
                    onEdge = true;
                }
                VTXGLOB dst{};
                if (!interpolate(t.g, f, w, dst)) return none;
                if (wall) normalAt(dst,double(w[0])/n,double(w[1])/n,double(w[2])/n);
                P p(0), h(0);
                for (int j = 0; j < 3; ++j) {
                    p += t.pos(f.node[j]) * double(w[j]);
                    h += t.edges[f.edge[j]].offset * double(4*w[j]*w[(j+1)%3]);
                }
                p /= double(n);
                dst.pos = glm::vec3(p + h / double(n*n));
                if (!finite(P(dst.pos)) || !finiteUV(UV(dst.uv))) return none;
                if (dst.pos != glm::vec3(p) &&
                    std::abs(glm::dot(P(dst.pos)-p, f.normal)) > .00001*f.altitude) changed = true;
                const Id id = out.add(dst);
                if (onEdge) seam.emplace(key, id);
                return id;
            };

            if (!sides) {
                if (!tri(base[0],base[1],base[2])) return false;
            } else if (sides == 1) {
                unsigned a = split[0] ? 0u : (split[1] ? 1u : 2u);
                Id last = base[a];
                for (unsigned j = 1; j <= n; ++j) {
                    const Id p = sample(a,j,0);
                    if (!tri(last,p,base[(a+2)%3])) return false;
                    last = p;
                }
            } else if (sides == 2) {
                // Both split sides emanate from a. Leave the opposite edge whole.
                const unsigned a = !split[1] ? 0u : (!split[2] ? 1u : 2u);
                Id left = base[a], right = left;
                for (unsigned j = 1; j <= n; ++j) {
                    const Id l = sample(a,j,0), r = sample(a,0,j);
                    if (!tri(left,l,r) || (j > 1 && !tri(left,r,right))) return false;
                    left = l;
                    right = r;
                }
            } else {
                Id grid[6][6]{};
                for (unsigned j = 0; j <= n; ++j)
                    for (unsigned k = 0; k+j <= n; ++k)
                        grid[j][k] = sample(0,j,k);
                for (unsigned j = 0; j < n; ++j)
                    for (unsigned k = 0; k+j < n; ++k) {
                        if (!tri(grid[j][k],grid[j+1][k],grid[j][k+1])) return false;
                        if (j+k+1 < n && !tri(grid[j+1][k],grid[j+1][k+1],grid[j][k+1])) return false;
                    }
            }
        }
        out.end(s);
    }
    return changed && out.indices.size() == count*3;
}

// A chamfer on an open piece of scenery must end before a joint with
// another mesh. Each half-round returns to the two original end points.
// Faces with several such edges share the same untouched perimeter and
// one central fan. UVs, colors and material ownership follow each side.
inline bool rolled(Topology& t, Output& out, unsigned segments, unsigned bevel, size_t limit) {
    if (!t.g.abone.empty()) return false;
    struct Side {
        P axis{0}, inside[2]{}, outer{0}, middle{0};
        double length{}, width{}, radius{}, start{}, end{};
        double fraction[2]{}, depth[2]{};
    };
    std::vector<Side> shape(t.edges.size());
    for (size_t idx=0;idx<t.edges.size();++idx) {
        auto& e=t.edges[idx];
        if (e.second==none) continue;
        const Face& first=t.faces[e.first/3];
        const Face& second=t.faces[e.second/3];
        const P a=t.pos(t.point(e.first)), b=t.pos(t.point(e.first,1));
        const P c=t.pos(t.point(e.first,2)), d=t.pos(t.point(e.second,2));
        if (first.winding!=second.winding || glm::dot(first.normal,d-a)>=0 ||
            glm::dot(second.normal,c-a)>=0) continue;
        const double cosine=glm::dot(first.normal,second.normal);
        if (cosine<=-.65 || cosine>=.865) continue;
        Side& s=shape[idx];
        s.length=glm::length(b-a);
        s.axis=(b-a)/s.length;
        double slope=1,scale=.081*s.length;
        for (int j=0;j<2;++j) {
            const P delta=(j?d:c)-a;
            const double x=glm::dot(delta,s.axis);
            const P side=delta-s.axis*x;
            const double y=glm::length(side);
            s.fraction[j]=x/s.length;
            s.depth[j]=y;
            s.inside[j]=side/y;
            scale=std::min(scale,.11*y);
            slope=std::max({slope,std::abs(x)/y,std::abs(s.length-x)/y});
        }
        s.width=double(bevel)*.01*std::min(scale,.065*s.length/slope);
        s.start=s.end=.08;
        for (int j=0;j<2;++j) {
            const double k=s.width/s.depth[j];
            s.start=std::max(s.start,k*(std::max(0.,s.fraction[j])+1.4));
            s.end=std::max(s.end,k*(std::max(0.,1.-s.fraction[j])+1.4));
        }
        if (!(s.width>1.e-6 && s.start+s.end<.95)) continue;
        s.radius=s.width*std::sqrt((1.+cosine)/(1.-cosine));
        s.outer=unit(first.normal+second.normal);
        s.middle=(s.inside[0]+s.inside[1])*(s.width*.5/(1.+std::sqrt(.5*(1.+cosine))));
        e.active=true;
    }
    size_t triangles=0;
    for (const auto& f:t.faces) {
        unsigned cuts=0;
        for (Id k:f.edge) cuts+=t.edges[k].active;
        const size_t count=cuts?3u+cuts*(2u+4u*segments):1u;
        if (count>limit-triangles) return false;
        triangles+=count;
    }
    if (triangles==t.faces.size()) return false;
    out.indices.reserve(triangles*3);
    size_t face=0;
    for (auto& sub:out.parts) {
        const Id old=sub.ivtxFirst, width=sub.cvtx, nf=sub.indexCount/3;
        out.begin(sub);
        out.vertices.insert(out.vertices.end(),t.g.avtx.begin()+old,t.g.avtx.begin()+old+width);
        for (Id m=0;m<nf;++m,++face) {
            const Face& f=t.faces[face];
            auto tri=[&](Id a,Id b,Id c) {
                return a!=none && b!=none && c!=none && out.triangle(a,b,c,f.normal,f.winding);
            };
            Id original[3];
            unsigned cuts=0;
            for (int k=0;k<3;++k) {
                original[k]=sub.ivtxFirst+f.v[k]-old;
                cuts+=t.edges[f.edge[k]].active;
            }
            if (!cuts) {
                if (!tri(original[0],original[1],original[2])) return false;
                continue;
            }
            const unsigned third[3]={1,1,1};
            VTXGLOB center{};
            if (!interpolate(t.g,f,third,center)) return false;
            center.pos=glm::vec3((t.pos(f.node[0])+t.pos(f.node[1])+t.pos(f.node[2]))/3.);
            const Id hub=out.add(center);
            for (unsigned k=0;k<3;++k) {
                const Id a=original[k],b=original[(k+1)%3];
                const auto& edge=t.edges[f.edge[k]];
                if (!edge.active) {
                    if (!tri(hub,a,b)) return false;
                    continue;
                }
                const Side& s=shape[f.edge[k]];
                const unsigned side=(face*3+k==edge.first)?0:1;
                const P base=t.pos(t.point(edge.first));
                auto corner=[&](unsigned endpoint,unsigned step) -> Id {
                    const double along=(endpoint^side)?1.-s.end:s.start;
                    const double u=double(step)/segments;
                    // Sample the original material up to the exact old edge
                    // at the join, never spilling into the adjacent atlas UV.
                    const double z=(1.-u)*s.width/s.depth[side];
                    const double second=along-z*s.fraction[side];
                    const double y=side?1.-second-z:second;
                    if (y<0 || y+z>1) return none;
                    unsigned w[3];
                    w[(k+1)%3]=unsigned(y*65535.+.5);
                    w[(k+2)%3]=unsigned(z*65535.+.5);
                    const unsigned sum=w[(k+1)%3]+w[(k+2)%3];
                    if (sum>65535) return none;
                    w[k]=65535-sum;
                    VTXGLOB v{};
                    if (!interpolate(t.g,f,w,v)) return none;
                    const P n=step==segments?s.outer:unit((1.-u)*f.normal+u*s.outer);
                    const P delta=step==segments?s.middle:
                        s.inside[side]*s.width+s.radius*(n-f.normal);
                    v.pos=glm::vec3(base+s.axis*(s.length*along)+delta);
                    v.normal=glm::vec3(n);
                    if (!finite(P(v.pos)) || !finiteUV(UV(v.uv))) return none;
                    return out.add(v);
                };
                Id p=corner(0,0),q=corner(1,0);
                if (!tri(hub,a,p) || !tri(hub,p,q) || !tri(hub,q,b)) return false;
                for (unsigned j=1;j<=segments;++j) {
                    const Id prevP=p,prevQ=q;
                    p=corner(0,j);
                    q=corner(1,j);
                    if (!tri(prevP,p,prevQ) || !tri(p,q,prevQ) ||
                        !tri(a,p,prevP) || !tri(b,prevQ,q)) return false;
                }
            }
        }
        out.end(sub);
    }
    return out.indices.size()==triangles*3;
}

// A planar fan may contain several triangle diagonals. All incidents in the
// same plane meet at one inset point. A UV seam across a crease stays split.
struct Plane {
    P normal{0};
    UV original{0}, inset{0};
    bool found = false;
};
struct Corner {
    Plane planes[3]{};
    unsigned count = 0, creases = 0;
    double radius = std::numeric_limits<double>::max();
    P inward{0}, axis{0};
    bool enabled = false;

    Plane* find(P n) {
        for (unsigned i = 0; i < count; ++i)
            if (squared(planes[i].normal-n) < 1e-12) return &planes[i];
        return nullptr;
    }
};

inline bool hard(Topology& t, Output& out, unsigned segments, unsigned bevel, size_t limit) {
    std::vector<Corner> corners(t.nodes.size());
    std::vector<Id> parent(t.nodes.size());
    for (Id i = 0; i < t.nodes.size(); ++i) parent[i] = i;
    auto root = [&](Id i) {
        while (parent[i] != i) { parent[i] = parent[parent[i]]; i = parent[i]; }
        return i;
    };
    for (const Face& f : t.faces) {
        for (unsigned j = 0; j < 3; ++j) {
            const Id i = f.node[j];
            auto& c = corners[i];
            const auto& v = t.g.avtx[f.v[j]];
            c.radius = std::min(c.radius, f.altitude);
            if (glm::dot(unit(P(v.normal)),f.normal) < .15) t.nodes[i].locked = true;
            if (auto* plane = c.find(f.normal)) {
                if (UV(v.uv) != plane->original) t.nodes[i].locked = true;
            } else if (c.count < 3) {
                c.planes[c.count++] = Plane{f.normal,UV(v.uv)};
            } else t.nodes[i].locked = true;
        }
    }
    for (auto& e : t.edges) {
        const Id i = e.first, j = e.second;
        const Id u = t.point(i), v = t.point(i,1);
        auto lock = [&]() { t.nodes[u].locked = t.nodes[v].locked = true; };
        if (j == none) { lock(); continue; }
        const auto& a = t.faces[i/3];
        const auto& b = t.faces[j/3];
        if (a.winding != b.winding) { lock(); continue; }
        if (squared(a.normal - b.normal) < 1e-12) continue;
        const double cosine = glm::dot(a.normal, b.normal);
        if (cosine < -.72 || cosine > .88 ||
            glm::dot(a.normal, t.pos(t.point(j,2)) - t.pos(u)) >= 0 ||
            glm::dot(b.normal, t.pos(t.point(i,2)) - t.pos(u)) >= 0) {
            lock();
            continue;
        }
        // Never stop a bevel halfway down a connected chain of sharp edges.
        parent[root(u)] = root(v);
        e.active = true;
        e.offset = unit(a.normal + b.normal);
        ++corners[u].creases;
        ++corners[v].creases;
    }
    for (Id i = 0; i < corners.size(); ++i) {
        auto& c = corners[i];
        if (t.nodes[i].locked || c.count < 2 || c.creases != c.count) continue;
        const P a = c.planes[0].normal, b = c.planes[1].normal;
        // Intersect the inward parallel planes at unit distance. Rolling a
        // sphere about this centre rounds a corner without bowing the faces.
        P solve;
        if (c.count == 2) {
            solve = (a+b) / (1.0+glm::dot(a,b));
        } else {
            const P d = c.planes[2].normal;
            const double det = glm::dot(a,glm::cross(b,d));
            if (std::abs(det) < .08) continue;
            solve = (glm::cross(b,d)+glm::cross(d,a)+glm::cross(a,b)) / det;
        }
        if (!finite(solve) || squared(solve) > 16.0) continue;
        c.axis = unit(solve);
        c.inward = -solve;
        c.radius *= .0008 * double(bevel) / std::max(1.0, glm::length(solve)*.6);
        c.enabled = true;
    }

    // Sample the original UV chart in the triangle containing the new face
    // corner. A diagonal of a rectangular face need not bisect its angle.
    for (const Face& f : t.faces) {
        for (unsigned k = 0; k < 3; ++k) {
            const Id i = f.node[k];
            auto& c = corners[i];
            if (!c.enabled) continue;
            auto* match = c.find(f.normal);
            if (!match) return false;
            auto& plane = *match;
            const unsigned j = (k+1)%3, l = (k+2)%3;
            const P a = t.pos(f.node[j])-t.pos(i), b = t.pos(f.node[l])-t.pos(i);
            const P d = (c.inward + plane.normal) * c.radius;
            const double area = glm::dot(glm::cross(a,b), f.normal);
            const double x = glm::dot(glm::cross(d,b), f.normal) / area;
            const double y = glm::dot(glm::cross(a,d), f.normal) / area;
            if (std::min(x,y) < -1e-6 || x+y > 1.0) continue;
            const UV uv = plane.original + x*(UV(t.g.avtx[f.v[j]].uv)-plane.original)
                                         + y*(UV(t.g.avtx[f.v[l]].uv)-plane.original);
            if (!finiteUV(uv) || (plane.found && glm::length(uv-plane.inset) > 1e-5)) c.enabled = false;
            plane.inset = uv;
            plane.found = true;
        }
    }
    for (Id i = 0; i < corners.size(); ++i) {
        auto& c = corners[i];
        for (unsigned j = 0; j < c.count; ++j) if (!c.planes[j].found) c.enabled = false;
        if (!c.enabled) t.nodes[root(i)].locked = true;
    }
    for (Id i = 0; i < corners.size(); ++i)
        if (t.nodes[root(i)].locked) corners[i].enabled = false;

    size_t count = t.faces.size();
    for (auto& e : t.edges) {
        if (!e.active) continue;
        const auto& a = corners[t.point(e.first)];
        const auto& b = corners[t.point(e.first,1)];
        if (!a.enabled || !b.enabled) { e.active = false; continue; }
        const size_t extra = 2*segments*(2u + (a.count == 3) + (b.count == 3));
        if (extra > limit-count) return false;
        count += extra;
    }
    if (count == t.faces.size()) return false;
    out.indices.reserve(count*3);
    size_t face = 0;
    for (auto& s : out.parts) {
        const Id nf = s.indexCount/3;
        const Id old = s.ivtxFirst;
        out.begin(s);
        bool affected = false;
        for (size_t j = face; j < face+nf && !affected; ++j)
            for (Id i : t.faces[j].node) affected |= corners[i].enabled;
        if (!affected) {
            out.vertices.insert(out.vertices.end(),t.g.avtx.begin()+old,t.g.avtx.begin()+old+s.cvtx);
            for (size_t j = 3*face; j < 3*(face+nf); ++j)
                out.indices.push_back(s.ivtxFirst + (t.g.aindex[j]-old));
            face += nf;
            out.end(s);
            continue;
        }
        std::vector<Id> unchanged(s.cvtx,none);
        for (Id m = 0; m < nf; ++m, ++face) {
            const Face& f = t.faces[face];
            // Keep each bevel section attached to its original vertex. Its
            // normals and UVs vary around the arc, its skin and light inputs
            // stay identical on both sides, even across a material seam.
            auto emit = [&](unsigned k, P normal, UV uv) -> Id {
                auto v = t.g.avtx[f.v[k]];
                const P p = t.pos(f.node[k]);
                const Corner& c = corners[f.node[k]];
                v.pos = glm::vec3(p + c.radius*(c.inward + normal));
                v.normal = glm::vec3(normal);
                v.uv = glm::vec2(uv);
                if (!finite(P(v.pos)) || !finiteUV(UV(v.uv))) return none;
                return out.add(v);
            };
            Id inner[3], cap[3]{none,none,none};
            for (unsigned k = 0; k < 3; ++k) {
                auto& c = corners[f.node[k]];
                if (!c.enabled) {
                    Id& index = unchanged[f.v[k]-old];
                    if (index == none) index = out.add(t.g.avtx[f.v[k]]);
                    inner[k] = index;
                    continue;
                }
                const auto& p = *c.find(f.normal);
                inner[k] = emit(k,p.normal,p.inset);
                if (inner[k] == none) return false;
                if (c.count == 3 && (t.edges[f.edge[k]].active || t.edges[f.edge[(k+2)%3]].active)) {
                    cap[k] = emit(k,c.axis,p.original);
                    if (cap[k] == none) return false;
                }
            }
            if (!out.triangle(inner[0],inner[1],inner[2],f.normal,f.winding)) return false;
            for (unsigned k = 0; k < 3; ++k) {
                const auto& edge = t.edges[f.edge[k]];
                if (!edge.active) continue;
                const unsigned j = (k+1)%3;
                auto arc = [&](unsigned u, unsigned v, unsigned step) -> Id {
                    auto& c = corners[f.node[u]];
                    const auto& plane = *c.find(f.normal);
                    const P vec = t.pos(f.node[v])-t.pos(f.node[u]);
                    const double along = glm::dot(c.inward,vec)*c.radius / squared(vec);
                    if (along < -1e-6 || along > .25) return none;
                    const UV target = plane.original + (UV(t.g.avtx[f.v[v]].uv)-plane.original) * std::max(0.0,along);
                    const double z = double(step)/segments;
                    // Identical end coordinates at both halves of a crease.
                    const P end = c.count == 2 ? c.axis : edge.offset;
                    const P direction = step == segments ? end : unit((1.0-z)*plane.normal + z*end);
                    return emit(u,direction,(1.0-z)*plane.inset + z*target);
                };
                Id a = inner[k], b = inner[j];
                for (unsigned step = 1; step <= segments; ++step) {
                    const Id p = arc(k,j,step), q = arc(j,k,step);
                    if (p == none || q == none) return false;
                    if (!out.triangle(a,q,b,f.normal,f.winding) || !out.triangle(a,p,q,f.normal,f.winding)) return false;
                    if (cap[k] != none && !out.triangle(p,a,cap[k],corners[f.node[k]].axis,f.winding)) return false;
                    if (cap[j] != none && !out.triangle(b,q,cap[j],corners[f.node[j]].axis,f.winding)) return false;
                    a = p;
                    b = q;
                }
            }
        }
        out.end(s);
    }
    return out.indices.size() == count*3;
}
} // namespace refine_detail

// copy is a fresh scene-side clone, never a live arena or the actor's model.
// A failure leaves every array, range and cache in the input unchanged.
inline bool Refine(GLOB& copy, unsigned method, unsigned quality, unsigned curvature,
                   unsigned bevel, size_t maxTriangles,
                   const std::vector<refine_detail::Arch>& controls = {}) {
    using namespace refine_detail;
    if ((method != 1 && method != 2 && method != 5) || quality < 1 || quality > 4 || curvature > 100 || bevel > 100 ||
        (method == 1 ? (!curvature && controls.empty()) : (!bevel || !controls.empty())) || copy.meshk != MESHK_Strips || copy.fNoMesh ||
        copy.pgl || copy.fHistoryWorld || copy.pwrbg || copy.pidxtab || (copy.grfMesh & 12) ||
        (copy.grfMesh3 & 0x60) || copy.iglobTemplate >= 0 || copy.cbone < 0 ||
        size_t(copy.cbone) != copy.abone.size() || copy.avtx.empty() || copy.avtx.size() >= none ||
        copy.aindex.empty() || copy.aindex.size() % 3 || copy.asubglob.empty()) return false;
    const size_t limit = std::min(maxTriangles, (size_t(none)-1-copy.avtx.size())/3);
    if (copy.aindex.size()/3 >= limit) return false;
    try {
        Topology mesh(copy);
        if (!mesh.read()) return false;
        Output out(copy);
        if (method == 1 ? !organic(mesh,out,quality+1,curvature,limit,controls)
                        : method==5 ? !rolled(mesh,out,quality,bevel,limit)
                                    : !hard(mesh,out,quality,bevel,limit)) return false;
        // Never expand a native culling sphere. Some bind poses already
        // exceed it, so allow up to the original envelope in that case.
        auto fits = [&](P center, double radius) {
            if (!finite(center) || !std::isfinite(radius) || radius < 0) return false;
            double bound = radius*radius;
            for (const auto& v : copy.avtx) bound = std::max(bound,squared(P(v.pos)-center));
            for (const auto& v : out.vertices) if (squared(P(v.pos)-center) > bound*1.00001) return false;
            return true;
        };
        if ((copy.fDraw && !fits(P(copy.posCenter),copy.sRadius)) ||
            (copy.fSphere && !fits(P(copy.posSphere),copy.sRadiusSphere))) return false;
        copy.avtx.swap(out.vertices);
        copy.aindex.swap(out.indices);
        copy.asubglob.swap(out.parts);
        copy.pvtxLitKey = nullptr;
        copy.cvtxLitKey = 0;
        copy.fLitKey = false;
        copy.sRadiusLight = -1.f;
        return true;
    } catch (...) {
        return false;
    }
}
} // namespace sly3::mesh
