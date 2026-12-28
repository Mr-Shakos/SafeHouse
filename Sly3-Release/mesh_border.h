#pragma once

#include "glob.h"
#include "mesh3.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <utility>
#include <vector>

namespace sly3::mesh::border_detail {
using XYZ=std::array<float,3>;
inline XYZ key(const glm::vec3& p) { return {p.x,p.y,p.z}; }

// A single actor can have several costumes, weapons and shadow layers. An
// owner's ID alone is insufficient to identify the matching silhouette.
inline bool compatible(const GLOB& cel,const GLOB& body) {
    if (cel.meshk!=MESHK_CelBorder || cel.asubcel.empty() || cel.fNoMesh ||
        cel.oidOwner!=body.oidOwner || cel.n0!=body.n0 || cel.fMatrix!=body.fMatrix ||
        cel.abone.size()!=body.abone.size() || (cel.fMatrix && cel.dmat!=body.dmat)) return false;
    for (size_t i=0;i<cel.abone.size();++i)
        if (cel.abone[i].oid!=body.abone[i].oid || cel.abone[i].ibone!=body.abone[i].ibone) return false;
    std::set<XYZ> points;
    for (const auto& v:body.avtx) points.insert(key(v.pos));
    size_t matches=0,total=0;
    for (const auto& s:cel.asubcel) {
        for (const auto& p:s.apos) if (points.count(key(p))) ++matches;
        total+=s.apos.size();
    }
    return total>=3 && matches*10>=total*9;
}

// The same n0 can describe a material pass, an effect and a silhouette.
// Establish a one-to-one relationship before installing any new surfaces.
// End denotes a mesh with no contour, end + 1 a related but ambiguous one.
inline std::vector<size_t> match(const GLOBSET& set) {
    struct Group { std::vector<size_t> bodies, borders; };
    std::map<std::pair<int,int>,Group> groups;
    const auto end=set.aglob.size();
    std::vector<size_t> result(end,end);
    for (size_t i=0;i<end;++i) {
        const auto& g=set.aglob[i];
        if (g.fNoMesh || g.iglobTemplate>=0) continue;
        if (g.meshk==MESHK_CelBorder && !g.asubcel.empty())
            groups[{g.oidOwner,g.n0}].borders.push_back(i);
        if (g.meshk==MESHK_Strips && !g.avtx.empty())
            groups[{g.oidOwner,g.n0}].bodies.push_back(i);
    }
    for (const auto& entry:groups) {
        const auto& rows=entry.second;
        if (rows.borders.empty() || rows.bodies.empty()) continue;
        if (std::none_of(rows.bodies.begin(),rows.bodies.end(),[&](size_t i){return set.aglob[i].meshSlot;})) continue;
        bool ambiguous=rows.bodies.size()>256 || rows.borders.size()>256;
        if (!ambiguous) for (size_t j:rows.borders) {
            size_t owner=end;
            for (size_t i:rows.bodies) {
                if (!compatible(set.aglob[j],set.aglob[i])) continue;
                if (owner!=end) { ambiguous=true;break; }
                owner=i;
            }
            if (owner==end || result[owner]!=end) { ambiguous=true;break; }
            result[owner]=j;
        }
        if (ambiguous) for (auto i:rows.bodies) result[i]=end+1;
    }
    return result;
}

// Two slots can quantize a joint differently by one unit. Compare the
// effective weights per bone, independently of palette slot ordering.
inline bool compatibleSkin(const VTXGLOB& a,const VTXGLOB& b,int tolerance=1) {
    for (auto* u:{&a,&b}) for (int j=0;j<4;++j) if (u->aw[j]) {
        int diff=0;
        for (int k=0;k<4;++k) {
            if (a.abone[k]==u->abone[j]) diff+=a.aw[k];
            if (b.abone[k]==u->abone[j]) diff-=b.aw[k];
        }
        if (diff < -tolerance || diff > tolerance) return false;
    }
    return true;
}

// The shader tests two adjacent faces per segment. Weld by bind position,
// so a UV split does not become an artificial black line. Each emitted
// point keeps the weight bytes of the actual drawn vertex.
inline bool append(Border& result,Range& range,const GLOB& body,
                   const Range* surfaces,size_t maxEdges,bool& capacity) {
    struct Side {
        uint32_t first,second,opposite,other;
        unsigned count;
    };
    using Pair=std::pair<uint32_t,uint32_t>;
    std::map<XYZ,uint32_t> welded;
    std::map<Pair,Side> sides;
    size_t triangles=0;
    for (size_t i=0;i<body.asubglob.size();++i) {
        const auto& part=body.asubglob[i];
        const Range r=surfaces?surfaces[i]:Range{part.firstIndex,part.indexCount};
        if (r.count%3 || size_t(r.first)+r.count>body.aindex.size()) return false;
        triangles+=r.count/3;
        if (triangles>65536) return false;
        for (size_t j=r.first;j<size_t(r.first)+r.count;j+=3) {
            uint32_t index[3],pos[3];
            for (int k=0;k<3;++k) {
                index[k]=body.aindex[j+k];
                if (index[k]>=body.avtx.size()) return false;
                const auto& p=body.avtx[index[k]].pos;
                pos[k]=welded.emplace(key(p),uint32_t(welded.size())).first->second;
            }
            if (pos[0]==pos[1] || pos[1]==pos[2] || pos[2]==pos[0]) continue;
            for (int k=0;k<3;++k) {
                const int next=(k+1)%3,opp=(k+2)%3;
                auto it=sides.emplace(std::minmax(pos[k],pos[next]),
                                      Side{index[k],index[next],index[opp],0,1});
                if (!it.second) {
                    auto& s=it.first->second;
                    if (body.avtx[s.first].pos!=body.avtx[index[next]].pos ||
                        body.avtx[s.second].pos!=body.avtx[index[k]].pos) s.count=3;
                    else if (!compatibleSkin(body.avtx[s.first],body.avtx[index[next]]) ||
                             !compatibleSkin(body.avtx[s.second],body.avtx[index[k]])) return false;
                    s.other=index[opp];
                    ++s.count;
                }
            }
        }
    }
    range.first=result.stock.count+uint32_t(result.points.size()/4);
    range.count=0;
    for (const auto& kv:sides) {
        const Side& e=kv.second;
        if (e.count!=2) continue;
        const auto& a=body.avtx[e.first];
        const auto& b=body.avtx[e.second];
        const auto& c=body.avtx[e.opposite];
        const auto& d=body.avtx[e.other];
        if (body.abone.empty() || (compatibleSkin(a,b,0) && compatibleSkin(a,c,0) && compatibleSkin(a,d,0))) {
            const auto v=b.pos-a.pos;
            const auto ca=glm::cross(v,c.pos-a.pos),da=glm::cross(d.pos-a.pos,v);
            // A rigid, exactly planar pair never contributes a silhouette.
            const float aa=glm::dot(ca,ca),bb=glm::dot(da,da),ab=glm::dot(ca,da);
            if (!(aa>0 && bb>0) || ab*ab>=aa*bb*.999999f) continue;
        }
        if (result.points.size()/4>=maxEdges) { capacity=true;return false; }
        for (auto v:{&a,&b,&c,&d}) {
            Border::Point pt;
            pt.position=v->pos;
            std::copy_n(v->abone,4,pt.joints);
            std::copy_n(v->aw,4,pt.weights);
            result.points.push_back(pt);
        }
        ++range.count;
    }
    return range.count>0;
}

constexpr size_t edgeBytes(bool skinned) {
    // Includes both the CPU and staging copies. In the rigid shader path
    // PosWorld exits before the vertex weights are fetched.
    return 4*(2*sizeof(Border::Point)+2*(sizeof(glm::vec4)+
              (skinned ? sizeof(glm::vec4)+sizeof(glm::uvec4) : 0u)));
}
inline std::shared_ptr<Border> make(const GLOB& cel,const GLOB& body,
                                    const Range* mid,size_t remaining,bool& capacity,size_t texels=0,
                                    const Range* surfaceOnly=nullptr) {
    const bool skinned=!body.abone.empty() || body.cbone>0 || !cel.abone.empty() ||
                       cel.cbone>0 || body.iglobTemplate>=0 || cel.iglobTemplate>=0;
    const size_t cost=edgeBytes(skinned);
    if (remaining<sizeof(Border)+cost) { capacity=true;return {}; }
    auto border=std::make_shared<Border>();
    border->skinned=skinned;
    size_t maxEdges=std::min<size_t>(65536,(remaining-sizeof(Border))/cost);
    for (const auto& s:cel.asubcel) border->stock.count+=uint32_t(s.aedge.size()/4);
    if (!border->stock.count || !maxEdges) return {};
    if (texels) {
        // The native skin stream stays intact, including on rigid draws.
        const size_t stride=skinned?8u:4u;
        if (border->stock.count>texels/8 || border->stock.count>=texels/stride)
            { capacity=true;return {}; }
        maxEdges=std::min(maxEdges,texels/stride-border->stock.count);
    }
    if (mid && !append(*border,border->hd,body,mid,maxEdges,capacity)) return {};
    if (!append(*border,border->close,body,surfaceOnly,maxEdges,capacity)) return {};
    if (!mid) border->hd=border->close;
    return border;
}
} // namespace sly3::mesh::border_detail
