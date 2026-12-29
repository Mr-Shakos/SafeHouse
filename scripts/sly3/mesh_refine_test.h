#pragma once

#include <cstdio>

#include "../../Sly3-Release/mesh_refine.h"
#include "../../Sly3-Release/mesh_border.h"
#include "../../Sly3-Release/mesh_fiber.h"
#include "../../Sly3-Release/mesh_view.h"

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

    auto fail=[](int line){ std::fprintf(stderr,"mesh regression on line %d\n",line);return false; };
    // Position controls operate on a shared edge even when a seam uses
    // two charts with different texture coordinates and bone order.
    auto arc = patch;
    if (!Refine(arc,1,1,0,0,4,{{0,{0.,0.,.125}}}) || !windows(arc) ||
        arc.avtx.size()!=8 || arc.avtx[3].pos!=glm::vec3(0,0,.125f) ||
        arc.avtx[3].pos!=arc.avtx[7].pos || arc.avtx[3].uv==arc.avtx[7].uv) return fail(__LINE__);
    for (unsigned side : {3u,6u}) {
        auto wrong = patch;
        if (Refine(wrong,1,1,0,0,8,{{side,{0.,0.,.125}}})) return fail(__LINE__);
    }
    auto excessive = patch;
    if (Refine(excessive,1,1,0,0,8,{{0,{0.,0.,.51}}}) ||
        Refine(excessive,1,1,0,0,8,{{0,{0.,0.,.1}},{0,{0.,0.,.1}}})) return fail(__LINE__);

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
        complete.avtx.size() != 102 || !windows(complete)) return fail(__LINE__);
    shell.aindex.resize(21);
    shell.asubglob[0].indexCount = 21;
    if (!Refine(shell,1,2,80,0,51) || shell.aindex.size() != 153 || !windows(shell)) return fail(__LINE__);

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
    if (!rejected(open,2,500) || !rejected(box,2,107) || !rejected(box,1,500)) return fail(__LINE__);
    for (unsigned q = 1; q <= 4; ++q) {
        auto rounded = box;
        const unsigned expected = 12+96*q;
        if (!Refine(rounded,2,q,0,65,expected) || !windows(rounded) ||
            rounded.aindex.size() != expected*3 || rounded.asubglob.size() != 6) return fail(__LINE__);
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
            if (!(glm::dot(glm::cross(r-p,s-p),p) > 0.f)) return fail(__LINE__);
            for (unsigned k = 0; k < 3; ++k) {
                const Point x = at(j+k), y = at(j+(k+1)%3);
                if (x == y || std::abs(x[0]) > 2 || std::abs(x[1]) > 1 || std::abs(x[2]) > 1) return fail(__LINE__);
                inset |= std::abs(x[0]) < 2 && std::abs(x[1]) < 1 && std::abs(x[2]) < 1;
                auto& edge = incidence[std::minmax(x,y)];
                ++edge.first;
                edge.second += x < y ? 1 : -1;
            }
        }
        if (!inset) return fail(__LINE__);
        for (const auto& item : incidence)
            if (item.second.first != 2 || item.second.second != 0) return fail(__LINE__);
    }
    // Local roundovers end at the original corners. They may shape
    // open scenery but must not move any neighbouring piece's endpoints.
    if (!rejected(box,5,500)) return fail(__LINE__);
    auto removeSkin = [](GLOB& g) {
        g.abone.clear();
        g.cbone=0;
        for (auto& v:g.avtx) for (auto& w:v.aw) w=0;
    };
    removeSkin(box);
    removeSkin(open);
    for (unsigned q=1; q<=3; ++q) {
        auto closed=box, partial=open;
        const size_t count=84+96*q;
        if (Refine(closed,5,q,0,100,count-1) ||
            !Refine(closed,5,q,0,100,count) || closed.aindex.size()!=3*count ||
            !Refine(partial,5,q,0,100,count)) return fail(__LINE__);
        for (const auto* g:{&closed,&partial}) {
            for (size_t j=0;j<g->aindex.size();j+=3) {
                const auto p=g->avtx.at(g->aindex[j]).pos;
                const auto r=g->avtx.at(g->aindex[j+1]).pos;
                const auto s=g->avtx.at(g->aindex[j+2]).pos;
                if (!(glm::dot(glm::cross(r-p,s-p),p)>0)) return fail(__LINE__);
            }
            for (const auto& sub:g->asubglob) {
                const size_t chart=&sub-g->asubglob.data();
                for (int k=0;k<4;++k)
                    if (g->avtx.at(sub.ivtxFirst+k).pos!=box.avtx.at(chart*4+k).pos) return fail(__LINE__);
            }
        }
    }

    // One silhouette may only follow one matching surface. Reserve the
    // stock edges as well when the backend reads bones as texture data.
    GLOB ink;
    ink.n0=box.n0; ink.oidOwner=box.oidOwner;
    ink.meshk=MESHK_CelBorder;
    ink.asubcel.resize(1);
    auto& line=ink.asubcel.front();
    for (auto& v:box.avtx) line.apos.push_back(v.pos);
    line.aedge={0,1,2,3};
    box.meshSlot=1;
    GLOBSET set;
    set.aglob={box,ink};
    if (border_detail::match(set)[0]!=1) return fail(__LINE__);
    set.aglob.push_back(box);
    if (border_detail::match(set)[0]!=4) return fail(__LINE__);
    bool cap=false;
    const auto border=border_detail::make(ink,box,nullptr,1u<<20,cap,13*4);
    if (cap || !border || border->stock.count!=1 || border->close.first!=1 ||
        border->close.count!=12 || border->points.size()!=48) return fail(__LINE__);
    if (border->skinned || border_detail::make(ink,box,nullptr,1u<<20,cap,12*4) || !cap) return fail(__LINE__);
    ink.cbone=box.cbone=1;
    cap=false;
    const auto skin=border_detail::make(ink,box,nullptr,1u<<20,cap,13*8);
    if (cap || !skin || !skin->skinned || skin->points.size()!=48 ||
        border_detail::make(ink,box,nullptr,1u<<20,cap,12*8) || !cap) return fail(__LINE__);
    {
        // A guide is attached at both base vertices, including under lateral
        // shocks. No drift in a static pose, no response while paused, no
        // attraction across a teleport, and no camera-dependent phase.
        coat::Response response;
        const auto zero=glm::vec3(0.f);
        constexpr float step=1.f/60.f;
        if (response.step(zero,1.f,step)!=zero) return fail(__LINE__);
        const auto atRest=glm::vec3(.8f,0.f,0.f);
        const auto lag=response.step(atRest,1.f,step);
        if (!(lag.x<-.001f && glm::length(lag)<=.2101f) ||
            response.step(atRest,1.f,0.f)!=lag) return fail(__LINE__);
        for (unsigned j=0;j<90;++j) response.step(atRest,1.f,step);
        if (glm::length(response.bend)>1.e-5f ||
            response.step(glm::vec3(1000.f),1.f,step)!=zero) return fail(__LINE__);
        coat::Strand hair;
        hair.axis={1,0,0}; hair.normal={0,0,1}; hair.side={0,-1,0};
        hair.width=.08f; hair.length=hair.flex=1.f; hair.loft=.1f;
        std::array<VTXGLOB,7> sample{};
        hair.pose(sample,zero);
        const auto tips=sample[6].pos;
        const auto anchored=sample[0].pos;
        hair.pose(sample,{0,.2f,-1.f});
        if (sample[0].pos!=anchored || sample[6].pos==tips ||
            sample[6].pos.z<0.f || std::abs(glm::length(sample[6].pos)-1.f)>1.e-5f ||
            (coat::tint(0x80776f31u,.7f)>>24)!=128) return fail(__LINE__);
        for (unsigned i=0;i<5;++i)
            if (!(glm::length(glm::cross(sample[i+1].pos-sample[i].pos,sample[i+2].pos-sample[i].pos))>1.e-5f))
                return fail(__LINE__);
    }
    {
        using namespace view_detail;
        {
            glm::mat4 model(1.f);
            const glm::vec3 corners[]={{0,0,0},{1,0,0},{0,1,0},
                                      {0,0,0},{0,1,0},{1,0,0}};
            auto hidden=[&](glm::vec3 eye,unsigned n=3) {
                return behindSurface(model,eye,n,[&](uint32_t i){return corners[i];});
            };
            if (!hidden({0,0,-1}) || hidden({0,0,1}) || hidden({0,0,0}) ||
                hidden({0,0,-.0001f}) || hidden({0,0,-1},6) || hidden({0,0,-1},0))
                return fail(__LINE__);
            model[0].x=-1.f;
            model[1].y=3.f;
            model[3].z=80.f;
            if (hidden({0,0,79}) || !hidden({0,0,81})) return fail(__LINE__);
            model[1].y=0.f;
            if (hidden({0,0,81})) return fail(__LINE__);
        }
        for (unsigned method=1;method<=5;method++) {
            if (mayUseMaterial(method,true,true) ||
                mayUseMaterial(method,true,false)!=(method==3) ||
                !mayUseMaterial(method,false,true) || !mayUseMaterial(method,false,false))
                return fail(__LINE__);
        }
        if (choose(4,4,15.f)!=4 || choose(4,3,15.f)!=3 || choose(4,4,17.f)!=3 ||
            choose(2,0,33.f) || choose(3,0,49.f) || choose(1,0,21.f) ||
            !(priority(1.f,.9f,true,false)>priority(9.f,.4f,true,true))) return fail(__LINE__);
        const glm::vec3 viewAxis(1,0,0);
        if (propLimit(256)!=208 || propLimit(0)!=0 ||
            propScore({-3,0,0},1,viewAxis,false)!=0 ||
            propScore({49,0,0},1,viewAxis,false)!=0 ||
            propScore({49,0,0},1,viewAxis,true)<=0 ||
            propScore({1,0,0},0,viewAxis,true)!=0 ||
            !(propScore({4,0,0},1,viewAxis,false)>propScore({8,0,0},1,viewAxis,true)))
            return fail(__LINE__);
        Allowance a(128,96,false);
        if (!a.admit(32,true) || a.admit(33,false)) return fail(__LINE__);
        a.assign(32,true);
        if (a.admit(1,false) || a.staged!=32 || a.count!=1 || a.available) return fail(__LINE__);
        Allowance b(96,128,true);
        if (b.admit(1,true)) return fail(__LINE__);
        Allowance c(size_t(16)<<20,0,true);
        c.assign(size_t(9)<<20,true);
        if (c.admit(1,true) || !c.admit(1,false)) return fail(__LINE__);
        Coverage view;
        auto half=[&](uint32_t slot,float z) {
            view.triangle({-1,-1,z,1},{1,-1,z,1},{1,1,z,1},slot);
        };
        half(1,.7f);half(2,.2f);
        const auto first=view.result();
        if (first.size()!=1 || first.begin()->first!=1 || first.begin()->second<9900) return fail(__LINE__);
        view.triangle({-1,-1,.9f,1},{1,-1,.9f,1},{1,1,1.3f,1},3);
        auto second=view.result();
        if (!second[1] || !second[3] || second[1]+second[3]!=first.begin()->second)
            return fail(__LINE__);
    }
    return true;
}
} // namespace sly3::mesh::test
