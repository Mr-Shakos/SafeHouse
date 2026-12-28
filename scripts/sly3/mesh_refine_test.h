#pragma once

#include "../../Sly3-Release/mesh_refine.h"

namespace sly3::mesh::test {

inline bool RefineChecks() {
    SHD shader{};
    auto body = []() {
        GLOB g;
        g.abone = {{37, 2}, {37, 8}};
        g.cbone = 2;
        g.sRadius = 3.f;
        g.fDraw = true;
        g.iSpec = 1;
        g.n0 = 18;
        return g;
    };
    auto vertex = [](glm::vec3 p, glm::vec3 n, glm::vec2 uv) {
        VTXGLOB v{};
        v.pos = p;
        v.normal = glm::normalize(n);
        v.uv = uv;
        v.abone[0] = p.x > 0.f ? 1 : 0;
        v.aw[0] = 255;
        v.rgbaSrc = v.rgbaA = v.rgbaB = p.x > 0.f ? 0x40506070u : 0x20304050u;
        v.fUnbaked = 1;
        return v;
    };
    auto part = [&](GLOB& g, bool quad) {
        SUBGLOB s;
        s.pshd = &shader;
        s.ibatch = int(g.asubglob.size());
        s.grf = 3;
        s.cvtx = quad ? 4 : 3;
        s.ivtxFirst = uint32_t(g.avtx.size()) - s.cvtx;
        s.firstIndex = uint32_t(g.aindex.size());
        s.indexCount = quad ? 6 : 3;
        g.asubglob.push_back(s);
        const uint32_t a = s.ivtxFirst;
        g.aindex.insert(g.aindex.end(),{a,a+1,a+2});
        if (quad) g.aindex.insert(g.aindex.end(),{a,a+2,a+3});
    };
    auto windows = [&](const GLOB& g) {
        size_t nv = 0, ni = 0;
        for (const auto& s : g.asubglob) {
            if (s.ivtxFirst != nv || s.firstIndex != ni || s.indexCount%3 || s.grf != 3 ||
                s.pshd != &shader || nv+s.cvtx > g.avtx.size() || ni+s.indexCount > g.aindex.size()) return false;
            for (size_t j = ni; j < ni+s.indexCount; ++j)
                if (g.aindex[j] < nv || g.aindex[j] >= nv+s.cvtx) return false;
            nv += s.cvtx;
            ni += s.indexCount;
        }
        for (const auto& v : g.avtx) {
            unsigned total = 0;
            for (int k = 0; k < 4; ++k) {
                if (v.aw[k] && v.abone[k] >= g.abone.size()) return false;
                total += v.aw[k];
            }
            if (total != 255 || v.fUnbaked != 1 || !(std::abs(glm::length(v.normal)-1.f) < 1e-5f)) return false;
        }
        return nv == g.avtx.size() && ni == g.aindex.size() && g.iSpec == 1 && g.n0 == 18 && g.sRadius == 3.f;
    };
    auto rejected = [](GLOB g, unsigned method, size_t limit) {
        const auto* v = g.avtx.data();
        const auto* s = g.asubglob.data();
        const auto indices = g.aindex;
        const auto pos = g.avtx.front().pos;
        const auto first = g.asubglob.front().indexCount;
        return !Refine(g,method,1,80,65,limit) && g.avtx.data() == v && g.asubglob.data() == s &&
               g.aindex == indices && g.avtx.front().pos == pos && g.asubglob.front().indexCount == first;
    };

    // Opposite copies of the central edge have different UVs and reversed bones.
    auto patch = body();
    for (int i = 0; i < 2; ++i) {
        const float y = float(i), sign = i ? -1.f : 1.f;
        for (float x : {-sign,sign})
            patch.avtx.push_back(vertex({x,0,0},{.5f*x,0,1},{.5f*(x+1),y}));
        patch.avtx.push_back(vertex({0,sign,-.5f},{0,.5f*sign,1},{.5f,1-y}));
        part(patch,false);
    }
    if (!rejected(patch,1,3) || !rejected(patch,2,500)) return false;
    auto smooth = patch;
    if (!Refine(smooth,1,1,80,0,4) || !windows(smooth) || smooth.avtx.size() != 8 ||
        smooth.aindex.size() != 12 || smooth.asubglob.size() != 2) return false;
    const auto& a = smooth.avtx[3];
    const auto& b = smooth.avtx[7];
    if (a.pos != b.pos || !(a.pos.z > .01f) || a.uv != glm::vec2(.5f,0) || b.uv != glm::vec2(.5f,1) ||
        a.rgbaSrc != 0x30405060u || b.rgbaA != a.rgbaSrc || b.rgbaB != a.rgbaSrc ||
        a.abone[0] || b.abone[0] || a.aw[0] != 128 || b.aw[0] != 128 || b.aw[1] != 127) return false;
    auto bad = patch;
    bad.avtx[2].pos.z = bad.avtx[5].pos.z = 0.f;
    if (!rejected(bad,1,32)) return false;
    bad = patch;
    bad.avtx[4].normal = glm::vec3(0,1,0);
    if (!rejected(bad,1,32)) return false;
    bad = patch;
    bad.aindex[5] = 0; // outside this shader's vertex window
    if (!rejected(bad,1,32)) return false;
    bad = patch;
    bad.avtx[0].aw[0] = 254;
    if (!rejected(bad,1,32)) return false;
    bad = patch;
    bad.avtx[1].uv.x = std::numeric_limits<float>::quiet_NaN();
    if (!rejected(bad,1,32)) return false;
    bad = patch;
    bad.abone.resize(5);
    bad.cbone = 5;
    for (int k : {0,4}) {
        auto& v = bad.avtx[k];
        for (int j = 0; j < 4; ++j) { v.abone[j] = uint8_t(j+1); v.aw[j] = j ? 64 : 63; }
    }
    bad.avtx[1].abone[0] = bad.avtx[3].abone[0] = 0;
    if (!rejected(bad,1,32)) return false;

    // Closed octahedron, then one missing triangle. The three boundary
    // triangles in the latter must split only their two shared edges.
    auto shell = body();
    const glm::vec3 poles[] = {{1,0,0},{0,1,0},{-1,0,0},{0,-1,0},{0,0,1},{0,0,-1}};
    for (auto p : poles) shell.avtx.push_back(vertex(p,p,{p.x,p.y}));
    shell.aindex = {0,1,4, 1,2,4, 2,3,4, 3,0,4, 1,0,5, 2,1,5, 3,2,5, 0,3,5};
    shell.asubglob.push_back(patch.asubglob.front());
    shell.asubglob[0].cvtx = 6;
    shell.asubglob[0].indexCount = 24;
    auto complete = shell;
    if (!Refine(complete,1,4,80,0,200) || complete.aindex.size() != 600 ||
        complete.avtx.size() != 102 || !windows(complete)) return false;
    shell.aindex.resize(21);
    shell.asubglob[0].indexCount = 21;
    if (!Refine(shell,1,2,80,0,51) || shell.aindex.size() != 153 || !windows(shell)) return false;

    // Six separate charts. A chamfer must not split at a face diagonal or
    // crack across different UVs. Count *both* orientations of every edge.
    auto box = body();
    for (int axis = 0; axis < 3; ++axis) for (float sign : {-1.f,1.f}) {
        glm::vec3 n(0), u(0), v(0);
        n[axis] = sign;
        u[(axis+1)%3] = sign;
        v[(axis+2)%3] = 1;
        for (int k = 0; k < 4; ++k) {
            const float x = k == 1 || k == 2 ? 1.f : 0.f, y = k >= 2 ? 1.f : 0.f;
            const auto p = (n + u*(2*x-1) + v*(2*y-1)) * glm::vec3(2,1,1);
            box.avtx.push_back(vertex(p,n,{x+2.f*float(box.asubglob.size()),y}));
        }
        part(box,true);
    }
    auto open = box;
    open.avtx.resize(20);
    open.aindex.resize(30);
    open.asubglob.pop_back();
    if (!rejected(open,2,500) || !rejected(box,2,107) || !rejected(box,1,500)) return false;
    for (unsigned q = 1; q <= 4; ++q) {
        auto rounded = box;
        const unsigned expected = 12+96*q;
        if (!Refine(rounded,2,q,0,65,expected) || !windows(rounded) ||
            rounded.aindex.size() != expected*3 || rounded.asubglob.size() != 6) return false;
        using Point = std::array<float,4>;
        std::map<std::pair<Point,Point>,std::pair<int,int>> incidence;
        auto at = [&](size_t i) {
            const auto& v = rounded.avtx[rounded.aindex[i]];
            return Point{v.pos.x,v.pos.y,v.pos.z,float(v.abone[0])};
        };
        bool inset = false;
        for (size_t j = 0; j < rounded.aindex.size(); j += 3) {
            const auto p = rounded.avtx[rounded.aindex[j]].pos;
            const auto r = rounded.avtx[rounded.aindex[j+1]].pos;
            const auto s = rounded.avtx[rounded.aindex[j+2]].pos;
            if (!(glm::dot(glm::cross(r-p,s-p),p) > 0.f)) return false;
            for (unsigned k = 0; k < 3; ++k) {
                const Point x = at(j+k), y = at(j+(k+1)%3);
                if (x == y || std::abs(x[0]) > 2 || std::abs(x[1]) > 1 || std::abs(x[2]) > 1) return false;
                inset |= std::abs(x[0]) < 2 && std::abs(x[1]) < 1 && std::abs(x[2]) < 1;
                auto& edge = incidence[std::minmax(x,y)];
                ++edge.first;
                edge.second += x < y ? 1 : -1;
            }
        }
        if (!inset) return false;
        for (const auto& item : incidence)
            if (item.second.first != 2 || item.second.second != 0) return false;
    }
    return true;
}
} // namespace sly3::mesh::test
