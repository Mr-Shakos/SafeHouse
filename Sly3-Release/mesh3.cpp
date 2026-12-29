// Optional visual geometry, applied after actor and outfit selection. Keeping
// the link to the original GLOBSET on the ALO is essential for collision,
// scripted visibility, the bone cache, and replacement/removal on a reload.
#include "mesh3.h"
#include "glob.h"
#include "scene.h"
#include "shd.h"
#include "graphics_quality.h"
#include "mesh_refine.h"
#include "mesh_border.h"
#include "mesh_view.h"
#include "mesh_fiber.h"
#include "render.h"
#include "../platform/render/gl_vertex_storage.h"
#include "../platform/sly3_mesh_contract.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <limits>
#include <unordered_map>
#include <utility>

namespace sly3::mesh {

struct Detail {
    std::vector<Range> stock, hd, skin;
    // Close-range slots with extra relief on a one-sided native surface.
    std::vector<uint32_t> relief;
    mutable coat::Layer layer;
    mutable unsigned samples=0;
    // Sum of weighted bind-space vertices, divided by the vertex count.
    // Applying a pose to these moments yields the actual animated centroid.
    std::vector<glm::vec4> moments;
    glm::vec3 centre{};
    float radius=0;
    int object=0;
    unsigned level=0;
    mutable unsigned reported=0;
};

namespace {
using namespace wire;
struct State {
    Selection pack;
    unsigned level=0;
    size_t budget=0;
    bool trace=false,fur=true;
    int watch=0;
    unsigned bindings=0, draws=0;
    std::vector<uint8_t> census;
    size_t peak=0;
    unsigned currentPage=0;
    std::string contents;
    std::vector<uint8_t> unreadable;
};
State state;
enum Observation : uint8_t {
    eligible=1, rejected=2, overBudget=4, missingBorder=8,
    placed=16, seenHD=32, seenFilm=64, seenStock=128
};
void observe(uint32_t slot,Observation flag) {
    if (slot && slot<=state.census.size()) state.census[slot-1]|=uint8_t(flag);
}

bool finite3(const glm::vec3& v) {
    return std::abs(v.x)<=16777216.f && std::abs(v.y)<=16777216.f && std::abs(v.z)<=16777216.f;
}
bool bounds(const GLOB& g,glm::vec3& centre,float& radius) {
    if (g.avtx.empty()) return false;
    glm::vec3 lo=g.avtx.front().pos,hi=lo;
    for (const auto& v:g.avtx) {
        if (!finite3(v.pos) || !finite3(v.normal)) return false;
        lo=glm::min(lo,v.pos);
        hi=glm::max(hi,v.pos);
    }
    centre=.5f*(lo+hi);
    radius=.5f*glm::length(hi-lo);
    return radius>1.e-4f;
}
bool validParts(const GLOB& g) {
    if (g.aindex.empty() || g.asubglob.empty() || g.avtx.size()>1048576 ||
        g.aindex.size()>3*1048576) return false;
    for (const auto& part:g.asubglob) {
        if (part.indexCount%3 || size_t(part.firstIndex)+part.indexCount>g.aindex.size() ||
            size_t(part.ivtxFirst)+part.cvtx>g.avtx.size()) return false;
        for (size_t j=part.firstIndex;j<size_t(part.firstIndex)+part.indexCount;++j) {
            const auto idx=g.aindex[j];
            if (idx<part.ivtxFirst || idx-part.ivtxFirst>=part.cvtx) return false;
        }
    }
    return true;
}

uint32_t mixColour(uint32_t a,uint32_t b,uint32_t c,const glm::vec3& w) {
    uint32_t result=0;
    for (int j=0;j<32;j+=8) {
        const float k=w.x*((a>>j)&255u)+w.y*((b>>j)&255u)+w.z*((c>>j)&255u);
        result|=uint32_t(std::clamp(k+.5f,0.f,255.f))<<j;
    }
    return result;
}

// A material batch has at most four local bones. Barycentric transfer is
// independent of any Blender bone naming, joint order or axis conversions.
bool corner(const GLOB& src,const SUBGLOB& sub,Bytes d,VTXGLOB& v) {
    const auto face=u32(d,0);
    if (face>=sub.indexCount/3) return false;
    const auto first=sub.firstIndex+3*face;
    const auto& a=src.avtx[src.aindex[first]];
    const auto& b=src.avtx[src.aindex[first+1]];
    const auto& c=src.avtx[src.aindex[first+2]];
    const uint32_t wb=u16(d,4),wc=u16(d,6),wa=65535-wb-wc;
    const glm::vec3 w=glm::vec3(float(wa),float(wb),float(wc))*(1.f/65535.f);
    v=a;
    v.pos={scalar(d,8),scalar(d,12),scalar(d,16)};
    v.normal=glm::normalize(glm::vec3(snorm(d,20),snorm(d,22),snorm(d,24)));
    v.uv=a.uv*w.x+b.uv*w.y+c.uv*w.z;
    v.rgbaSrc=mixColour(a.rgbaSrc,b.rgbaSrc,c.rgbaSrc,w);
    v.rgbaA=mixColour(a.rgbaA,b.rgbaA,c.rgbaA,w);
    v.rgbaB=mixColour(a.rgbaB,b.rgbaB,c.rgbaB,w);
    v.fAdc=0;
    if (a.fUnbaked!=b.fUnbaked || a.fUnbaked!=c.fUnbaked) return false;
    if (!src.abone.empty()) {
        // Quantize cumulative weights, so the four output bytes still sum
        // to exactly 255. Do not repair malformed input rigs.
        unsigned sum=0,previous=0;
        for (int j=0;j<4;++j) {
            if (a.abone[j]!=b.abone[j] || a.abone[j]!=c.abone[j]) return false;
            sum+=wa*a.aw[j]+wb*b.aw[j]+wc*c.aw[j];
            const unsigned cumulative=(sum+32767)/65535;
            if (cumulative>255 || (cumulative!=previous && a.abone[j]>=src.abone.size())) return false;
            v.aw[j]=uint8_t(cumulative-previous);
            previous=cumulative;
        }
        if (sum!=65535*255) return false;
    }
    return true;
}

// Close-up strips are attached only after validating their native UVs,
// their replacement carrier triangle and its actual root position. Hair
// is never included in the shell's ink edges or the collision mesh.
bool groom(GLOB& out,const GLOB& src,const SUBGLOB& old,Bytes fibers,
           size_t skinFirst,size_t skinEnd,Detail& detail) {
    auto& coatLayer=detail.layer;
    auto& guides=coatLayer.guides;
    if (fibers.size()/fiber>maxFibers-guides.size()) return false;
    guides.reserve(guides.size()+fibers.size()/fiber);
    std::array<unsigned,32> zones{};
    for (auto h=fibers;!h.empty();h.remove_prefix(fiber)) {
        const auto start=uint32_t(out.avtx.size());
        const auto carrier=skinFirst+size_t(u32(h,40))*3;
        if (carrier+3>skinEnd) return false;
        const auto& a=out.avtx[out.aindex[carrier]];
        const auto& b=out.avtx[out.aindex[carrier+1]];
        const auto& c=out.avtx[out.aindex[carrier+2]];
        const auto v0=b.pos-a.pos,v1=c.pos-a.pos;
        const auto plane=glm::cross(v0,v1);
        const auto area=glm::dot(plane,plane);
        VTXGLOB root{};
        if (!corner(src,old,h,root) || !(area>1.e-18f)) return false;
        const auto delta=root.pos-a.pos;
        // Project to the carrier, including along very thin triangles.
        float wb=glm::dot(glm::cross(delta,v1),plane)/area;
        float wc=glm::dot(glm::cross(v0,delta),plane)/area;
        if (!std::isfinite(wb) || !std::isfinite(wc)) return false;
        wb=std::clamp(wb,0.f,1.f);
        wc=std::clamp(wc,0.f,1.f-wb);
        const float wa=1.f-wb-wc;
        const auto attached=a.pos+v0*wb+v1*wc;
        const float error=glm::length(root.pos-attached);
        if (!(error<=std::max(.0002f,detail.radius*.0005f))) return false;
        if (!src.abone.empty()) {
            float cumulative=0.f;
            unsigned previous=0;
            for (int j=0;j<4;++j) {
                if (a.abone[j]!=b.abone[j] || a.abone[j]!=c.abone[j]) return false;
                cumulative+=float(a.aw[j])*wa+float(b.aw[j])*wb+float(c.aw[j])*wc;
                const auto next=unsigned(std::clamp(cumulative+.5f,0.f,255.f));
                root.abone[j]=a.abone[j];
                root.aw[j]=uint8_t(next-previous);
                previous=next;
            }
            if (previous!=255) return false;
        }
        coat::Strand strand;
        strand.start=start;
        const auto& n=root.normal;
        strand.normal=n;
        const float length=scalar(h,36);
        if (!(length>0 && length<=detail.radius*.4f)) return false;
        auto tangent=glm::normalize(glm::vec3(snorm(h,28),snorm(h,30),snorm(h,32)));
        tangent=coat::unit(tangent+n*std::max(0.f,.04f-glm::dot(tangent,n)),n);
        auto across=coat::unit(glm::cross(tangent,n),
            coat::unit(glm::cross(n,glm::vec3(0,0,1)),glm::vec3(1,0,0)));
        const auto seed=coat::scramble(uint32_t(guides.size()+239u));
        auto random=[seed](unsigned k) {return float((seed>>k)&255)/255.f;};
        strand.root=attached-n*(.008f*length);
        strand.axis=tangent;
        strand.side=across;
        strand.length=length;
        strand.width=length*(float(u16(h,34))/65535.f)*(.81f+.38f*random(0));
        strand.loft=.060f+.080f*random(8);
        strand.flex=.63f+.54f*random(16);
        strand.turn=(random(24)-.5f)*.38f;
        const auto region=u16(h,26);
        if (!region || region>zones.size()) return false;
        auto& handle=zones[region-1];
        if (!handle) {
            coat::Zone zone;
            zone.guide=uint32_t(guides.size());
            coatLayer.zones.push_back(zone);
            handle=unsigned(coatLayer.zones.size());
        }
        strand.zone=handle-1;
        const float hue=.87f+.23f*random(24);
        for (unsigned j=0;j<7;++j) {
            const float edge=j==6?0.f:((j&1)?.18f:-.18f);
            const float factor=hue*(j<2?.83f:j<4?1.f:j<6?1.06f:1.13f);
            VTXGLOB v=root;
            v.normal=coat::unit(n+across*edge-tangent*(.09f*float(j)/6.f),n);
            v.rgbaSrc=coat::tint(v.rgbaSrc,factor);
            v.rgbaA=coat::tint(v.rgbaA,factor);
            v.rgbaB=coat::tint(v.rgbaB,factor);
            out.avtx.push_back(v);
        }
        strand.pose(out.avtx,glm::vec3(0.f));
        const bool flip=glm::dot(plane,n)<0.f;
        for (uint32_t i=0;i<5;++i) {
            const bool backwards=bool(i&1)!=flip;
            out.aindex.push_back(start+i+uint32_t(backwards));
            out.aindex.push_back(start+i+uint32_t(!backwards));
            out.aindex.push_back(start+i+2);
        }
        guides.push_back(strand);
    }
    return true;
}

bool animatedSurface(const GLOB& g,const SUBGLOB& sub) {
    return sub.psaa || (sub.pshd &&
        (FSaaForShader(g.psaa,sub.pshd) || FSaaForShader(sub.pshd->psaa,sub.pshd)));
}

// Rebuild per-material ranges, including the unmodified far LOD in the
// same vertex buffer. RelightForward expects all of one part's vertices in
// one contiguous interval. Source face references never cross intervals.
bool build(GLOB& result,const GLOB& src,Bytes row,unsigned level,int oid,size_t maxTriangles,bool hasBorder=false) {
    const unsigned method=u8(row,49);
    if (!maxTriangles || !validParts(src)) return false;
    auto detail=std::make_shared<Detail>();
    if (!bounds(src,detail->centre,detail->radius)) return false;
    if (!src.abone.empty()) {
        std::vector<glm::dvec4> sum(src.abone.size(),glm::dvec4(0));
        for (const auto& v:src.avtx) {
            unsigned total=0;
            for (unsigned j=0;j<4;++j) {
                if (!v.aw[j]) continue;
                if (v.abone[j]>=sum.size()) return false;
                sum[v.abone[j]]+=glm::dvec4(v.pos,1.)*double(v.aw[j]);
                total+=v.aw[j];
            }
            if (total!=255) return false;
        }
        detail->moments.reserve(sum.size());
        for (const auto& weight:sum)
            detail->moments.emplace_back(weight/(255.*double(src.avtx.size())));
    }
    detail->level=level;
    detail->object=oid;
    const auto nparts=src.asubglob.size();
    std::vector<Bytes> additions(nparts),film(nparts);
    bool hasFilm=false,hasHD=false;
    Bytes edits;
    const bool separate=method==3 && !state.pack.pages.empty();
    if (separate) {
        const unsigned page=u32(row,40);
        if (!page || page>state.pack.pages.size() || state.unreadable[page-1]) return false;
        if (state.currentPage!=page) {
            state.currentPage=0;
            std::string{}.swap(state.contents);
            try {
                state.contents=ReadPage(state.pack,page);
                state.currentPage=page;
            } catch (const std::bad_alloc&) {
                throw;
            } catch (const std::exception&) {
                state.unreadable[page-1]=1;
                std::fprintf(stderr,"meshes: page %u damaged or unavailable, using native surfaces\n",page);
                return false;
            }
        }
        edits=state.contents;
    } else edits=Bytes(state.pack.data).substr(u32(row,40),u32(row,44));
    std::vector<refine_detail::Arch> controls;
    if (method==4) {
        if (edits.size()/16>src.aindex.size() || edits.size()/16>maxTriangles) return false;
        controls.reserve(edits.size()/16);
        while (!edits.empty()) {
            controls.push_back({u32(edits,0),{scalar(edits,4),scalar(edits,8),scalar(edits,12)}});
            edits.remove_prefix(16);
        }
    }
    while (!edits.empty()) {
        const auto i=u16(edits,0);
        const auto low=u8(edits,2),high=u8(edits,3);
        if (i>=nparts || !src.asubglob[i].indexCount ||
            !view_detail::mayUseMaterial(method,animatedSurface(src,src.asubglob[i]),true)) return false;
        Patch sectionData;
        if (!parsePatch(edits,separate,sectionData)) return false;
        const auto bytes=sectionData.size;
        const auto baseLevel=std::min(level,3u);
        if (low<=baseLevel && baseLevel<=high) { additions[i]=edits.substr(0,bytes);hasHD=true; }
        if (level==4 && low==4) { film[i]=edits.substr(0,bytes);hasFilm=true; }
        edits.remove_prefix(bytes);
    }
    if (!hasFilm && !hasHD && method==3) return false;
    GLOB smooth;
    bool shaped=false;
    if (method!=3) {
        smooth=src;
        // The loader has already resolved this instance's colour indices.
        // Refine only the detached copy and keep the real template intact.
        smooth.pidxtab.reset();
        smooth.iglobTemplate=-1;
        smooth.pgl=nullptr;
        for (auto& sub:smooth.asubglob) sub.pgpu=nullptr;
        shaped=Refine(smooth,method==4?1:method,std::min(level,3u),u8(row,52),u8(row,53),maxTriangles,controls);
        if (shaped && (smooth.asubglob.size()!=nparts || !validParts(smooth))) return false;
    }
    if (!(shaped||hasFilm||hasHD)) return false;
    const auto& hdSource=shaped?smooth:src;
    auto& out=result;
    out.avtx.clear(); out.aindex.clear();
    detail->stock.resize(nparts);
    if (hasFilm) detail->hd.resize(nparts);
    glm::vec3 lo=src.avtx.front().pos,hi=lo;
    for (auto& v:src.avtx) { lo=glm::min(lo,v.pos);hi=glm::max(hi,v.pos); }
    // A replacement may round an edge. It cannot reach across the scene.
    const auto margin=glm::vec3(.06f*detail->radius);
    size_t extra=0;
    for (size_t i=0;i<nparts;++i) {
        const auto& old=src.asubglob[i];
        auto& dst=out.asubglob[i];
        dst.pgpu=nullptr;
        dst.cvtxBase=old.cvtx;
        dst.ivtxFirst=uint32_t(out.avtx.size());
        auto append=[&](const GLOB& from,Bytes patch,Range& range)->bool {
            range.first=uint32_t(out.aindex.size());
            const auto& piece=from.asubglob[i];
            const bool replace=!patch.empty() && (u32(patch,4)&1u);
            if (&range!=&detail->stock[i]) {
                const size_t native=replace?0:piece.indexCount;
                const size_t authored=patch.empty()?0:3*size_t(u32(patch,8));
                if (extra+native+authored>3*maxTriangles) return false;
            }
            if (!replace) {
                const auto base=uint32_t(out.avtx.size());
                out.avtx.insert(out.avtx.end(),from.avtx.begin()+piece.ivtxFirst,
                                from.avtx.begin()+piece.ivtxFirst+piece.cvtx);
                for (uint32_t k=0;k<piece.indexCount;++k)
                    out.aindex.push_back(base+(from.aindex[piece.firstIndex+k]-piece.ivtxFirst));
            }
            uint32_t hairIndices=0;
            if (!patch.empty()) {
                const size_t skinFirst=out.aindex.size();
                // Corner records are immutable slices of the active pack. A
                // repeated corner in the same slot and LOD has identical UV,
                // position, normal, weights and light transfer. Reuse it.
                Patch view;
                if (!parsePatch(patch,separate,view)) return false;
                std::unordered_map<Bytes,uint32_t> remap;
                std::vector<uint32_t> indexed;
                if (view.indices.empty()) remap.reserve(std::min<size_t>(u32(patch,8),16384));
                else indexed.reserve(view.vertices.size()/vertex);
                for (unsigned k=0;k<view.corners;k+=3) {
                    const auto first=out.aindex.size();
                    for (unsigned j=k;j<k+3;++j) {
                        auto v=view.corner(j);
                        const auto nextIndex=uint32_t(out.avtx.size());
                        if (view.indices.empty()) {
                            auto found=remap.emplace(v,nextIndex);
                            if (!found.second) {
                                out.aindex.push_back(found.first->second);
                                continue;
                            }
                        } else {
                            const unsigned which=view.index(j);
                            if (which<indexed.size()) {
                                out.aindex.push_back(indexed[which]);
                                continue;
                            }
                            if (which!=indexed.size()) return false;
                            indexed.push_back(nextIndex);
                        }
                        VTXGLOB next{};
                        if (!corner(src,old,v,next) ||
                            glm::any(glm::lessThan(next.pos,lo-margin)) ||
                            glm::any(glm::greaterThan(next.pos,hi+margin))) return false;
                        out.aindex.push_back(nextIndex);
                        out.avtx.push_back(next);
                    }
                    const auto& a=out.avtx[out.aindex[first]].pos;
                    const auto n=glm::cross(out.avtx[out.aindex[first+1]].pos-a,out.avtx[out.aindex[first+2]].pos-a);
                    if (!(glm::dot(n,n)>1.e-18f)) return false;
                }
                if (!view.fibers.empty() && state.fur) {
                    const size_t count=view.fibers.size()/fiber;
                    if (extra+out.aindex.size()-range.first+count*15>3*maxTriangles) return false;
                    if (!groom(out,src,old,view.fibers,skinFirst,out.aindex.size(),*detail)) return false;
                    hairIndices=uint32_t(count*15);
                }
            }
            range.count=uint32_t(out.aindex.size())-range.first;
            if (hairIndices) {
                if (detail->skin.empty()) detail->skin.resize(nparts);
                detail->skin[i]={range.first,range.count-hairIndices};
            }
            return (range.count!=0)==(old.indexCount!=0);
        };
        auto& original=detail->stock[i];
        if (!append(src,{},original)) return false;
        Range mid=original;
        if (shaped || !additions[i].empty()) {
            if (!append(hdSource,additions[i],mid)) return false;
            extra+=mid.count;
        }
        Range nearRange=mid;
        if (hasFilm) {
            detail->hd[i]=mid;
            if (!film[i].empty()) {
                if (!append(hdSource,film[i],nearRange)) return false;
                extra+=nearRange.count;
            }
        }
        if (method==3 && !hasBorder && src.abone.empty() && !src.cbone &&
            !(src.grfMesh&0x10) && old.indexCount) {
            const auto patch=film[i].empty()?additions[i]:film[i];
            if (!patch.empty() && !(u32(patch,4)&1u)) detail->relief.push_back(uint32_t(i));
        }
        if (extra>3*maxTriangles || out.avtx.size()>1048576) return false;
        dst.firstIndex=nearRange.first;
        dst.indexCount=nearRange.count;
        dst.cvtx=uint32_t(out.avtx.size())-dst.ivtxFirst;
    }
    if (!detail->skin.empty()) {
        for (size_t k=0;k<nparts;++k)
            if (!detail->skin[k].count) detail->skin[k]={out.asubglob[k].firstIndex,out.asubglob[k].indexCount};
    }
    if (!extra) return false;
    out.pgl=nullptr;
    out.pvtxLitKey=nullptr;
    out.cvtxLitKey=0;
    out.sRadiusLight=-1.f;
    out.meshDetail=std::move(detail);
    return true;
}

size_t bytesOf(const GLOB& g) {
    // Includes the CPU copy and a conservative vertex/index staging and
    // resident cost, even if a backend can share its original index buffer.
    size_t size=sizeof(GLOB)+g.avtx.size()*(sizeof(VTXGLOB)+96)+g.aindex.size()*12u+
        g.asubglob.size()*(sizeof(SUBGLOB)+80)+g.abone.size()*sizeof(GLOBBONE);
    if (g.meshBorder)
        size+=sizeof(Border)+g.meshBorder->points.size()/4*border_detail::edgeBytes(g.meshBorder->skinned);
    if (g.meshDetail)
        size+=sizeof(Detail)+g.meshDetail->moments.size()*sizeof(glm::vec4)+
              (g.meshDetail->stock.size()+g.meshDetail->hd.size()+g.meshDetail->skin.size())*sizeof(Range)+
              g.meshDetail->layer.bytes()+g.meshDetail->relief.capacity()*sizeof(uint32_t);
    // Cel borders expand each group of four indices to four positions and
    // four (weight, bone ID) pairs, even for rigid groups. Include staging.
    for (const auto& c:g.asubcel)
        size+=sizeof(SUBCEL)+c.apos.size()*sizeof(glm::vec3)+c.aw.size()+c.aedge.size()+
              (c.aedge.size()/4)*4*2*(2*sizeof(glm::vec4)+sizeof(glm::uvec4));
    for (const auto& fx:g.asubfx)
        size+=sizeof(SUBFX)+fx.apos.size()*(sizeof(glm::vec3)+96)+fx.aipos.size()*128u+
            fx.amask.size()*4+fx.arec.size()*16u+fx.aw.size();
    return size;
}

bool litAlias(const GLOBSET& set,const GLOB& g) {
    return g.meshk==MESHK_Strips && g.avtx.empty() && g.iglobTemplate>=0 &&
           size_t(g.iglobTemplate)<set.aglob.size() && FGlobLit(set.aglob[size_t(g.iglobTemplate)]);
}

size_t cloneBytes(const GLOBSET& set) {
    size_t size=sizeof(GLOBSET)+set.apsaa.size()*sizeof(SAA*)+set.aids.size()*4+
        set.asphereset.size()*sizeof(set.asphereset[0]);
    for (const auto& g:set.aglob) {
        size+=bytesOf(g);
        if (litAlias(set,g))
            size+=bytesOf(set.aglob[size_t(g.iglobTemplate)]);
    }
    return size;
}

Bytes ruleFor(const GLOB& g,int world) {
    if (!g.meshSlot || g.meshSlot>u32(state.pack.data,8) || g.meshk!=MESHK_Strips || g.avtx.empty() ||
        g.fNoMesh || g.pwrbg || g.fHistoryWorld || (g.grfMesh3&0x60) || g.rtck>=0 ||
        g.meshDetail || g.aindex.empty() || (g.grfMesh & 12)) return {};
    const auto r=record(state.pack.data,g.meshSlot-1);
    // A group may carry its actor's eye animation even when none of this
    // surface's materials reference an eye. Only explicit geometry can opt
    // into such groups. A real animated material always keeps its own mesh.
    if (g.psaa && u8(r,49)!=3) return {};
    for (const auto& sub:g.asubglob)
        if (!sub.pshd || sub.pshd->shdk==3 ||
            !view_detail::mayUseMaterial(u8(r,49),animatedSurface(g,sub),false)) return {};
    if (!(u64(r,32)&(uint64_t(1)<<world)) || state.level<u8(r,50)) return {};
    return r;
}
} // namespace

Session::Session(const std::filesystem::path& mods,std::string_view region) {
    state=State{};
    quality::resources={};
    try {
        state.pack=Load(mods,region);
        state.unreadable.resize(state.pack.pages.size());
        const auto& cap=state.pack.capabilities;
        if (!cap.enabled) return;
        quality::resources=quality::detail::checkBudget({true,cap.maxQuality,cap.minCinematicMiB});
        state.trace=std::getenv("SLY3_MESH_TRACE")!=nullptr;
        if (state.trace)
            if (const auto* oid=std::getenv("SLY3_MESH_OID")) state.watch=std::atoi(oid);
    } catch (const std::exception&) {
        state=State{};
        quality::resources={};
        std::fprintf(stderr,"meshes: invalid or unavailable pack, using the original models\n");
    }
}
Session::~Session() {
    // Opt-in regression data only. Fixed-size masks by sorted pack index
    // distinguish a match at load from an HD or Cinematic draw selection.
    if (!state.census.empty()) {
        std::printf("meshes: peak=%zu census=%zu\n",state.peak,state.census.size());
        for (size_t i=0;i<state.census.size();i+=64) {
            char buffer[129]{};
            const char hex[]="0123456789abcdef";
            for (size_t j=0;j<64 && i+j<state.census.size();++j) {
                unsigned v=state.census[i+j];
                buffer[j*2]=hex[v>>4];buffer[j*2+1]=hex[v&15u];
            }
            std::printf("mesh-census %zu %s\n",i,buffer);
        }
    }
    state=State{};quality::resources={};
}
void Session::start() {
    state.fur=std::getenv("SLY3_COAT_OFF")==nullptr;
    if (!state.pack.capabilities.enabled) return;
    const auto* v=std::getenv("SLY3_MESH_QUALITY");
    const auto& cap=quality::resources;
    const unsigned request=v && v[0]>='0' && v[0]<='4' && !v[1] ? unsigned(v[0]-'0') : 2;
    state.level=std::min(request,cap.cinematic()?4u:std::min(3u,cap.maxMesh));
    const unsigned mib=state.level>=4?256:state.level==3?160:state.level==2?96:40;
    state.budget=size_t(cap.budgetKnown?std::min(mib,cap.freeMiB/4):mib)<<20;
    if (!state.budget) state.level=0;
    if (state.trace && std::getenv("SLY3_MESH_AUDIT"))
        state.census.resize(wire::u32(state.pack.data,8));
    if (state.trace)
        std::printf("meshes: pack=%s region=%u requested=%u level=%u budget=%zu\n",
                    state.pack.id.c_str(),state.pack.region,request,state.level,state.budget);
}
bool Active() { return state.level!=0; }
uint32_t Lookup(const uint8_t* source,size_t size) {
    if (!Active() || size==0 || size>(64u<<20)) return 0;
    const auto hash=cane::sha256Hex(source,size);
    const auto digit=[](char c){ return c>='a' ? c-'a'+10 : c-'0'; };
    std::array<char,32> key;
    for (unsigned i=0;i<32;++i) key[i]=char(16*digit(hash[i*2])+digit(hash[i*2+1]));
    const Bytes data=state.pack.data,needle(key.data(),key.size());
    const unsigned count=u32(data,8);
    unsigned a=0,b=count;
    while (a<b) {
        const unsigned m=a+(b-a)/2;
        if (record(data,m).substr(0,32)<needle) a=m+1;
        else b=m;
    }
    if (a>=count) return 0;
    const auto row=record(data,a);
    return row.substr(0,32)==needle && (u8(row,48)&state.pack.region) ? a+1 : 0;
}

namespace {
// Work on detached sets; only commit an entire surface with all of its
// material variants and, where applicable, the matching animated outline.
struct Plan {
    std::shared_ptr<GLOBSET> out;
    std::vector<size_t> borders,aliases;
    std::map<size_t,std::vector<size_t>> tinted;
    size_t baseCost=0;

    explicit Plan(const GLOBSET& source)
        : borders(border_detail::match(source)), aliases(source.aglob.size(),1),
          baseCost(cloneBytes(source)) {
        for (size_t j=0;j<source.aglob.size();++j) {
            const auto& g=source.aglob[j];
            if (g.iglobTemplate<0 || size_t(g.iglobTemplate)>=source.aglob.size()) continue;
            const size_t owner=size_t(g.iglobTemplate);
            if (litAlias(source,g)) ++aliases[owner];
            else if (!g.avtx.empty() && borders[owner]!=source.aglob.size()) {
                tinted[owner].push_back(j);
                ++aliases[owner];
            }
        }
    }

    // Each IDXTAB copy retains its own colours. A large world can have
    // hundreds of instances sharing the same positions and different
    // palettes. Decide proximity only after native culling, never by ordinal.
    bool stream(const GLOBSET& source,size_t i) const {
        const auto& g=source.aglob[i];
        const size_t base=g.iglobTemplate>=0?size_t(g.iglobTemplate):i;
        return base<borders.size() && borders[i]==borders.size() && borders[base]==borders.size() &&
               aliases[base]==1 && g.abone.empty() && !g.cbone && !(g.grfMesh&1) &&
               !g.meshBorder && !FGlobLit(g);
    }

    Observation apply(const Placement& entry,size_t i,Bytes row,unsigned level,int world,
                      size_t vertexLimit,size_t& used,size_t budget) {
        const auto& source=*entry.geometry;
        const auto& g=source.aglob[i];
        const size_t clone=out?0:baseCost;
        if (used>=budget || clone>=budget-used) return overBudget;
        const size_t remaining=budget-used-clone;
        const size_t contour=borders[i];
        if (contour>source.aglob.size()) return missingBorder;
        const size_t limit=std::min<size_t>(remaining/aliases[i]/120,65536);
        if (!limit) return overBudget;
        GLOB candidate=g;
        if (!build(candidate,g,row,level,entry.object,limit,contour<source.aglob.size()))
            return limit<65536?overBudget:rejected;
        if (vertexLimit && candidate.avtx.size()>vertexLimit) return overBudget;
        const auto after=bytesOf(candidate),before=bytesOf(g);
        const size_t growth=after>before?after-before:0;
        if (growth>remaining/aliases[i]) return overBudget;
        size_t extra=growth*aliases[i];
        std::vector<std::pair<size_t,GLOB>> copies;
        const auto batch=tinted.find(i);
        if (batch!=tinted.end()) {
            for (auto j:batch->second) {
                const auto& original=source.aglob[j];
                if (original.meshSlot!=g.meshSlot || ruleFor(original,world).empty()) return rejected;
                copies.emplace_back(j,original);
                auto& copy=copies.back().second;
                if (!build(copy,original,row,level,entry.object,limit,contour<source.aglob.size()) ||
                    copy.aindex!=candidate.aindex || copy.avtx.size()!=candidate.avtx.size())
                    return rejected;
                const auto size=bytesOf(copy), previous=bytesOf(original);
                extra-=growth;
                if (size>previous && size-previous>remaining-extra) return overBudget;
                extra+=size>previous?size-previous:0;
                copy.meshDetail=candidate.meshDetail;
            }
        }
        // Charge every lit alias for its extra vertices. The outline uses
        // the shared geometry, so it only needs one allocation per pair.
        std::shared_ptr<Border> lines;
        if (contour<source.aglob.size()) {
            const auto& lod=candidate.meshDetail->hd;
            bool capacity=false;
            const auto& skin=candidate.meshDetail->skin;
            lines=border_detail::make(source.aglob[contour],candidate,lod.empty()?nullptr:lod.data(),
                                      remaining-extra,capacity,cane::gl::vtxstore::TexelLimit(),skin.empty()?nullptr:skin.data());
            if (!lines) return capacity?overBudget:missingBorder;
            extra+=sizeof(Border)+lines->points.size()/4*border_detail::edgeBytes(lines->skinned);
        }
        if (!out) {
            out=std::make_shared<GLOBSET>(source);
            out->fMeshVisual=true;
            for (auto& item:out->aglob) {
                item.pgl=nullptr;
                item.pvtxLitKey=nullptr;
                for (auto& sub:item.asubglob) sub.pgpu=nullptr;
            }
        }
        if (lines) {
            auto& cel=out->aglob[contour];
            if (state.trace && state.watch==entry.object)
                std::printf("meshes: ink oid=%d group=%zu cel=%zu edges=%u/%u/%u\n",entry.object,i,contour,
                            lines->stock.count,lines->hd.count,lines->close.count);
            cel.meshBorder=std::move(lines);
            cel.meshDetail=candidate.meshDetail;
        }
        if (state.trace && ((state.watch && entry.object==state.watch) || state.bindings++<80))
            std::printf("meshes: bind world=%d oid=%d group=%zu key=%u level=%u bones=%zu original=%zu resident=%zu bytes=%zu cost=%zu\n",
                world,entry.object,i,g.meshSlot,level,g.abone.size(),g.aindex.size()/3,candidate.aindex.size()/3,after,clone+extra);
        if (state.trace && !candidate.meshDetail->layer.guides.empty())
            std::printf("meshes: coat bind oid=%d group=%zu roots=%zu zones=%zu\n",entry.object,i,
                        candidate.meshDetail->layer.guides.size(),candidate.meshDetail->layer.zones.size());
        out->aglob[i]=std::move(candidate);
        for (auto& copy:copies) out->aglob[copy.first]=std::move(copy.second);
        used+=clone+extra;
        return placed;
    }

    void finish() {
        if (!out) return;
        // A rebuild can do only ApproximateBakeLighting. Materialize lit
        // instances here too so each can be relit on the very first frame.
        for (auto& g:out->aglob) {
            if (!litAlias(*out,g)) continue;
            const auto& base=out->aglob[size_t(g.iglobTemplate)];
            if (!base.meshDetail) continue;
            g.avtx=base.avtx;
            g.aindex=base.aindex;
            g.asubglob=base.asubglob;
            g.meshSlot=base.meshSlot;
            g.meshDetail=base.meshDetail;
            g.grfMesh=base.grfMesh;
            g.sRadiusLight=-1.f;
            g.pvtxLitKey=nullptr;
        }
    }
};
} // namespace

void Place(std::vector<Placement>& batch,int world,size_t& sceneBytes,Pass pass) {
    // Limit preloads in chapters with several playable actors. Additional
    // characters use the available space only once the player is resident.
    size_t budget=pass==Pass::Environment ? state.budget/4 :
                        pass==Pass::Companion ? state.budget/8*5 :
                        pass==Pass::Prop ? view_detail::propLimit(state.budget) : state.budget;
    if (!Active() || world<0 || world>=40 || sceneBytes>=budget) return;
    try {
        struct Item { size_t owner,group; Bytes row; unsigned rank; };
        std::vector<Item> tasks;
        std::vector<std::unique_ptr<Plan>> plans(batch.size());
        std::vector<size_t> owners;
        owners.reserve(batch.size());
        std::unordered_map<const GLOBSET*,size_t> shared;
        // This cache lasts only for one scene build. Share exactly those
        // placements which already share a native, unlit immutable template.
        for (size_t j=0;j<batch.size();++j) {
            const auto& ref=batch[j];
            owners.push_back(j);
            if (!ref.geometry || ref.geometry->fMeshVisual) continue;
            const auto& source=*ref.geometry;
            if (ref.share) {
                auto p=shared.emplace(&source,j);
                owners.back()=p.first->second;
                if (!p.second) continue;
            }
            for (size_t i=0;i<source.aglob.size();++i) {
                const auto& g=source.aglob[i];
                const auto row=ruleFor(g,world);
                if (row.empty()) continue;
                if (!plans[j]) plans[j]=std::make_unique<Plan>(source);
                if (g.iglobTemplate>=0 && plans[j]->tinted.count(size_t(g.iglobTemplate))) continue;
                if ((pass==Pass::Environment || pass==Pass::All) && plans[j]->stream(source,i)) {
                    batch[j].stream.push_back(uint32_t(i));
                    observe(g.meshSlot,eligible);
                    continue;
                }
                const unsigned method=u8(row,49);
                const unsigned rank=method==3?0u:method==4?1u:method==5?2u:!g.abone.empty()?3u:4u;
                tasks.push_back({j,i,row,rank});
            }
        }
        if ((pass==Pass::All || pass==Pass::Environment) &&
            std::any_of(batch.begin(),batch.end(),[](const auto& p){return !p.stream.empty();})) {
            // Reserve room for the surfaces the player can actually see.
            // A companion never displaces the controlled character.
            budget=std::min(budget,pass==Pass::All?state.budget/2:state.budget/6);
        }
        std::stable_sort(tasks.begin(),tasks.end(),[](const Item& a,const Item& b){return a.rank<b.rank;});
        const size_t vertexLimit=VertexLimit();
        size_t used=sceneBytes,lower=0,original=0;
        for (const auto& task:tasks) {
            const auto& ref=batch[task.owner];
            const auto& g=ref.geometry->aglob[task.group];
            auto& plan=*plans[task.owner];
            const unsigned ceiling=pass==Pass::Companion ? std::min(state.level,3u) : state.level;
            const unsigned top=std::min(ceiling,unsigned(u8(task.row,51)));
            const unsigned minimum=u8(task.row,50);
            Observation result=overBudget;
            unsigned level=top;
            for (;;) {
                result=plan.apply(ref,task.group,task.row,level,world,vertexLimit,used,budget);
                // A valid close-up can be too large for this device. Choose
                // a complete lower LOD rather than dropping the whole object.
                if (result==placed || level<=minimum) break;
                --level;
            }
            observe(g.meshSlot,eligible);
            observe(g.meshSlot,result);
            if (result!=placed) {
                ++original;
                if (state.trace && ref.object==state.watch)
                    std::printf("meshes: stock oid=%d group=%zu key=%u reason=%u remaining=%zu\n",
                        ref.object,task.group,g.meshSlot,unsigned(result),budget-used);
            } else if (level!=top) ++lower;
        }
        for (auto& plan:plans) if (plan) plan->finish();
        // Keep the entire batch atomic, including late failures in the lit
        // aliases above. Do not disturb the native submission order.
        for (size_t j=0;j<batch.size();++j) {
            const auto& plan=plans[owners[j]];
            if (plan && plan->out) batch[j].geometry=plan->out;
        }
        sceneBytes=used;
        state.peak=std::max(state.peak,used);
        if (state.trace && !tasks.empty())
            std::printf("meshes: planned=%zu lower=%zu stock=%zu used=%zu budget=%zu\n",
                        tasks.size(),lower,original,used,budget);
    } catch (const std::bad_alloc&) {
        state.budget=0;
        state.level=0;
        std::fprintf(stderr,"meshes: memory budget reached, retaining stock geometry\n");
    }
}

// An episode loads every member of the team, including inactive costumes.
// Defer high-detail actor sets until the scene has chosen a player and posed
// its characters. No level or model record is edited in place.
bool DeferActor(const GLOBSET& source,int object,int world) {
    if (!Active() || state.pack.pages.empty() || world<0 || world>=40 ||
        !((object>=24 && object<=26) || (object>=28 && object<=31) || object==27899))
        return false;
    for (const auto& g:source.aglob) {
        const auto row=ruleFor(g,world);
        if (!row.empty() && u8(row,49)==3) return true;
    }
    return false;
}

static void resetLighting(SCENEGLOBSET& item) {
    item.aiglobLit.clear();
    item.pglobLitKey=nullptr;
    item.cglobLitKey=0;
    item.apglInst.clear();
    item.amatLit.clear();
    item.aalLit.clear();
    item.aamatBoneLit.clear();
    item.akeyBake.clear();
    item.akeyBakeLights.clear();
    item.aversionKey.clear();
    item.worldShaderLit=glm::vec4(-1.f);
    item.versionLit=0;
    item.fPosLightMoved=true;
}

// The original geometry is already lit and uploaded. Retain its exact
// pointer while the visual override lives. Releasing the last override
// lets the normal GPU collection pass retire its complete upload.
bool FocusActors(SCENE& scene,int world,size_t player) {
    auto& cast=scene.modelActors;
    if (cast.empty() || !Active() || world<0 || world>=40) return false;
    constexpr auto none=size_t(-1);
    auto visible=[&](size_t k) {
        if (k>=scene.aglobset.size()) return false;
        const auto& group=scene.aglobset[k];
        return std::any_of(group.afVisible.begin(),group.afVisible.end(),[](uint8_t v){return v!=0;});
    };
    if (std::none_of(cast.begin(),cast.end(),[&](const auto& a){return a.index==player;}))
        player=none;
    if (player==none) {
        if (visible(scene.modelFocus)) player=scene.modelFocus;
        else for (const auto& a:cast) if (visible(a.index)) { player=a.index;break; }
    }
    if (player==none) return false;
    const bool switched=player!=scene.modelFocus;
    bool changed=false;
    if (switched) {
        for (auto& a:cast) {
            if (a.original && a.index<scene.aglobset.size()) {
                auto& item=scene.aglobset[a.index];
                item.pglobset=std::move(a.original);
                resetLighting(item);
                changed=true;
            }
            a.tried=false;
        }
        scene.modelActorBytes=0;
        scene.modelFocus=player;
    }
    for (int pass=0;pass<2;++pass) for (auto& a:cast) {
        const bool main=a.index==player;
        if ((pass==0)!=main || a.tried || a.index>=scene.aglobset.size() ||
            (!main && !visible(a.index))) continue;
        auto& current=scene.aglobset[a.index];
        const size_t previous=scene.modelBytes+scene.modelActorBytes;
        if (previous>=state.budget) return changed;
        size_t used=previous;
        std::vector<Placement> one{{current.pglobset,a.index,current.oid,false,false}};
        Place(one,world,used,main?Pass::Player:Pass::Companion);
        a.tried=true;
        if (one.front().geometry==current.pglobset) continue;
        a.original=std::move(current.pglobset);
        current.pglobset=std::move(one.front().geometry);
        scene.modelActorBytes+=used-previous;
        resetLighting(current);
        changed=true;
        if (state.trace)
            std::printf("meshes: actor oid=%d focus=%d actor-bytes=%zu used=%zu budget=%zu\n",
                current.oid,int(main),scene.modelActorBytes,used,state.budget);
    }
    return changed;
}

// Rigid props with animated materials, dynamic lighting, or silhouette
// pairs require their complete group during the CPU lighting pass.
// Defer these kits until the scene has a camera. Large world sets and
// individually immutable surfaces are handled in SelectViews instead.
bool DeferProp(const GLOBSET& source,int object,int world) {
    if (!Active() || world<0 || world>=40 || object==1 || source.aglob.size()>=128 ||
        source.fMeshVisual) return false;
    bool authored=false,whole=false;
    for (const auto& g:source.aglob) {
        if (!g.abone.empty() || g.cbone) return false;
        whole|=g.meshk!=MESHK_Strips || (g.grfMesh&1) || FGlobLit(g) || g.iglobTemplate>=0;
        const auto row=ruleFor(g,world);
        authored|=!row.empty() && u8(row,49)==3;
    }
    return authored && whole;
}

bool FocusProps(SCENE& scene,int world,const glm::vec3& eye,const glm::vec3& forward) {
    if (scene.modelProps.empty() || !Active() || world<0 || world>=40) return false;
    const auto frame=++scene.propFrame;
    const auto committed=scene.modelBytes+scene.modelActorBytes;
    const auto cap=view_detail::propLimit(state.budget);
    const auto free=cap>committed?cap-committed:size_t(0);
    // Stagger searches. A cut, teleport, or newly populated character
    // budget always invalidates the previous choice immediately.
    if (frame>1 && frame%12 && scene.modelPropBytes<=free &&
        glm::distance(eye,scene.propEye)<125.f && glm::dot(forward,scene.propAxis)>.96f)
        return false;
    scene.propEye=eye;
    scene.propAxis=forward;
    bool changed=false;
    auto clear=[&](auto& it) {
        if (it.original && it.index<scene.aglobset.size()) {
            auto& target=scene.aglobset[it.index];
            target.pglobset=std::move(it.original);
            resetLighting(target);
            changed=true;
        }
    };
    try {
        struct Request { size_t id;float score; };
        std::vector<Request> requests;
        requests.reserve(scene.modelProps.size());
        for (size_t j=0;j<scene.modelProps.size();++j) {
            auto& p=scene.modelProps[j];
            if (p.index>=scene.aglobset.size()) continue;
            const auto& s=scene.aglobset[p.index];
            const bool shown=std::any_of(s.afVisible.begin(),s.afVisible.end(),[](auto mask){return mask!=0;});
            float weight=0;
            if (shown && free) {
                if (s.fBounds && s.sBoundsRadius>.001f)
                    weight=view_detail::propScore(s.posBounds-eye,s.sBoundsRadius,forward,bool(p.original));
                else if (!s.amatGlob.empty() && s.pglobset) {
                    const auto& obj=*s.pglobset;
                    const auto& m=s.amatGlob.front();
                    const auto delta=glm::vec3(m*glm::vec4(obj.posCenter,1.f))-eye;
                    weight=view_detail::propScore(delta,obj.sRadius,forward,bool(p.original));
                }
            }
            if (weight>0) requests.push_back({j,weight});
            else clear(p);
        }
        std::stable_sort(requests.begin(),requests.end(),[](auto a,auto b){return a.score>b.score;});
        size_t used=committed;
        unsigned fresh=0;
        for (auto r:requests) {
            auto& p=scene.modelProps[r.id];
            const auto left=used<cap?cap-used:size_t(0);
            if (p.original) {
                if (p.cost<=left) used+=p.cost;
                else clear(p);
                continue;
            }
            if (!left || left<=p.failedAt || (frame>1 && fresh>=4)) continue;
            auto& target=scene.aglobset[p.index];
            if (!target.pglobset) continue;
            const auto previous=used;
            std::vector<Placement> one{{target.pglobset,p.index,target.oid,false,false}};
            Place(one,world,used,Pass::Prop);
            if (one.front().geometry==target.pglobset) {
                p.failedAt=left;
                continue;
            }
            p.original=std::move(target.pglobset);
            target.pglobset=std::move(one.front().geometry);
            p.cost=used-previous;
            p.failedAt=0;
            resetLighting(target);
            ++fresh;
            changed=true;
        }
        scene.modelPropBytes=used-committed;
        if (changed && state.trace)
            std::printf("meshes: props candidates=%zu new=%u bytes=%zu committed=%zu free=%zu\n",
                requests.size(),fresh,scene.modelPropBytes,committed,free);
    } catch (const std::bad_alloc&) {
        for (auto& p:scene.modelProps) clear(p);
        scene.modelProps.clear();
        scene.modelPropBytes=0;
    }
    return changed;
}

// Called once per simulation advance, after the final camera and poses are
// known. Reflection, shadow and secondary passes reuse this same vertex data.
void AnimateCoats(SCENE& scene,const glm::vec3& cam,float dt,int frame) {
    if (!Active() || state.level!=4 || !(dt>0.f)) return;
    static const bool rigid=std::getenv("SLY3_COAT_STILL")!=nullptr;
    if (rigid) return;
    for (const auto& actor:scene.modelActors) {
        if (!actor.original || actor.index>=scene.aglobset.size()) continue;
        auto& current=scene.aglobset[actor.index];
        auto& props=current.pglobset->aglob;
        for (size_t i=0;i<props.size();++i) {
            auto& g=props[i];
            if (!g.meshDetail || g.meshBorder || !g.pgl) continue;
            const auto& d=*g.meshDetail;
            auto& layer=d.layer;
            if (layer.guides.empty() || i>=current.amatGlob.size() ||
                i>=current.aamatBone.size() || i>=current.afVisible.size()) continue;
            bool changed=false;
            const auto& bones=current.aamatBone[i];
            float peak=0.f;
            for (auto& zone:layer.zones) {
                const auto& sample=layer.guides[zone.guide];
                const auto& v=g.avtx[sample.start];
                glm::mat4 world=current.amatGlob[i];
                if (!bones.empty()) {
                    world=glm::mat4(0.f);
                    for (int j=0;j<4;++j)
                        if (v.aw[j] && v.abone[j]<bones.size())
                            world+=bones[v.abone[j]]*(float(v.aw[j])/255.f);
                }
                const auto basis=glm::mat3(world);
                const auto target=glm::vec3(world*glm::vec4(sample.root+sample.axis*sample.length,1.f));
                const auto radius=d.radius*std::max({glm::length(basis[0]),glm::length(basis[1]),glm::length(basis[2])});
                if (!current.afVisible[i] || !coat::valid(target) ||
                    !(glm::length(cam-target)<radius*17.f) ||
                    !(std::abs(glm::determinant(basis))>1.e-9f)) {
                    zone.response={};
                    continue;
                }
                const auto scale=glm::length(basis*sample.axis)*sample.length;
                auto offset=glm::inverse(basis)*zone.response.step(target,scale,dt);
                if (!coat::valid(offset)) offset=glm::vec3(0.f);
                peak=std::max(peak,glm::length(offset));
                if (glm::length(offset-zone.shift)<1.e-5f && (offset!=glm::vec3(0.f) || zone.shift==offset)) continue;
                changed=true;
                zone.shift=offset;
            }
            if (!changed) continue;
            for (const auto& strand:layer.guides)
                strand.pose(g.avtx,layer.zones[strand.zone].shift);
            UpdateGlobVerticesGpu(g);
            if (state.trace && state.watch==current.oid && d.samples++<180)
                std::printf("meshes: coat frame=%d oid=%d group=%zu roots=%zu zones=%zu drift=%.6f\n",
                    frame,current.oid,i,layer.guides.size(),layer.zones.size(),peak);
        }
    }
}

// The per-scene table contains only references to fixed, unlit source
// surfaces. Cells are physical instances: the same position/index stream
// can have a different pair of day/night palettes on every house.
struct ViewCache {
    struct Cell {
        std::weak_ptr<GLOBSET> owner;
        uint32_t group=0;
        int oid=0;
        glm::vec3 centre{};
        float radius=0;
        unsigned level=0;
        std::array<size_t,5> cost{};
        std::shared_ptr<GLOBSET> asset;
        std::vector<std::array<uint32_t,3>> colours;
        uint64_t seen=0,chosen=0;
        bool same(const GLOB& g) const {
            if (colours.size()!=g.avtx.size()) return false;
            for (size_t j=0;j<g.avtx.size();++j) {
                const auto& v=g.avtx[j];
                if (v.rgbaSrc!=colours[j][0] || v.rgbaA!=colours[j][1] || v.rgbaB!=colours[j][2])
                    return false;
            }
            return true;
        }
        void retire() {
            asset.reset();
            decltype(colours){}.swap(colours);
            level=0;
        }
    };
    struct Request {
        const GLOB* native;
        Cell* cell;
        float rank;
        unsigned level;
    };
    std::unordered_map<const GLOB*,Cell> cells;
    std::vector<Request> demand;
    std::vector<Cell*> resident;
    int world=0;
    uint64_t frame=0;
    bool disabled=false;
};

void AttachViews(SCENE& scene,int world,size_t index,const std::vector<uint32_t>& groups) {
    if (!Active() || index>=scene.aglobset.size() || groups.empty()) return;
    const auto& source=scene.aglobset[index];
    if (!source.pglobset || world<0 || world>=40) return;
    try {
        if (!scene.modelViews) {
            scene.modelViews=std::make_shared<ViewCache>();
            scene.modelViews->world=world;
        }
        auto& table=*scene.modelViews;
        if (table.disabled || table.world!=world) return;
        for (auto k:groups) {
            if (k>=source.pglobset->aglob.size()) continue;
            const auto& g=source.pglobset->aglob[k];
            if (ruleFor(g,world).empty() || FGlobLit(g)) continue;
            ViewCache::Cell item;
            if (!bounds(g,item.centre,item.radius)) continue;
            item.group=k;
            item.owner=source.pglobset;
            item.oid=source.oid;
            table.cells.try_emplace(&g,std::move(item));
        }
    } catch (const std::bad_alloc&) {
        if (scene.modelViews) scene.modelViews->disabled=true;
    }
}

namespace {
void retain(const GLOB& g,ViewCache::Cell& cell,std::shared_ptr<GLOBSET> fresh,unsigned level) {
    cell.colours.resize(g.avtx.size());
    for (size_t k=0;k<g.avtx.size();++k) {
        const auto& v=g.avtx[k];
        cell.colours[k]={v.rgbaSrc,v.rgbaA,v.rgbaB};
    }
    cell.asset=std::move(fresh);
    cell.level=level;
}
}

void SelectViews(const SCENE& scene,const glm::vec3& eye,const glm::vec3& direction,
                 std::vector<Visible>& visible,UploadView upload,void(*collect)()) {
    if (!Active() || !scene.modelViews || scene.modelViews->disabled) return;
    using namespace view_detail;
    auto& table=*scene.modelViews;
    const auto frame=++table.frame;
    const auto committed=scene.modelBytes+scene.modelActorBytes+scene.modelPropBytes;
    Allowance space(state.budget,committed,frame>1);
    auto& demand=table.demand;
    demand.clear();
    bool retired=false;
    try {
        for (auto& draw:visible) {
            if (!draw.native || !draw.model) continue;
            const auto found=table.cells.find(draw.native);
            if (found==table.cells.end()) continue;
            auto& cell=found->second;
            auto owner=cell.owner.lock();
            if (!owner || cell.group>=owner->aglob.size() || &owner->aglob[cell.group]!=draw.native) continue;
            const auto& g=*draw.native;
            const auto row=ruleFor(g,table.world);
            if (row.empty() || FGlobLit(g)) continue;
            const auto& m=*draw.model;
            const float size=cell.radius*std::max({glm::length(glm::vec3(m[0])),glm::length(glm::vec3(m[1])),glm::length(glm::vec3(m[2]))});
            if (!(size>1.e-5f && std::isfinite(size))) continue;
            const auto delta=glm::vec3(m*glm::vec4(cell.centre,1.f))-eye;
            const auto d=glm::length(delta);
            const float distance=d/size;
            const auto ceiling=std::min(state.level,unsigned(u8(row,51)));
            const unsigned variant=choose(ceiling,cell.level,distance);
            if (variant<u8(row,50)) continue;
            const float score=priority(distance,glm::dot(direction,delta)/std::max(d,.001f),u8(row,49)==3,cell.level!=0);
            if (score>0.f) demand.push_back({&g,&cell,score,variant});
        }
        std::stable_sort(demand.begin(),demand.end(),[](const auto& a,const auto& b){return a.rank>b.rank;});
        const auto vertexLimit=VertexLimit();
        for (const auto& request:demand) {
            auto& cell=*request.cell;
            if (cell.seen==frame) continue;
            cell.seen=frame;
            const auto& g=*request.native;
            const auto row=record(state.pack.data,g.meshSlot-1);
            const auto minimum=unsigned(u8(row,50));
            const bool listed=bool(cell.asset);
            if (cell.asset && !cell.same(g)) {
                cell.retire();
                retired=true;
            }
            bool invalid=false;
            for (unsigned level=request.level;level>0 && level>=minimum;--level) {
                const auto known=cell.cost[level];
                if (known==noSpace) { invalid=true;continue; }
                if (!space.admit(known?known:sizeof(GLOB),level!=cell.level)) continue;
                if (level!=cell.level) {
                    // One upload lives and retires as a unit. The original
                    // group and the first-index offsets in the game never change.
                    auto fresh=std::make_shared<GLOBSET>();
                    fresh->fMeshVisual=true;
                    auto& p=fresh->aglob.emplace_back(g);
                    if (!build(p,g,row,level,cell.oid,65536)) {
                        cell.cost[level]=noSpace;
                        invalid=true;
                        continue;
                    }
                    const size_t cost=sizeof(GLOBSET)+bytesOf(p)+sizeof(std::array<uint32_t,3>)*g.avtx.size();
                    if (vertexLimit && p.avtx.size()>vertexLimit) {
                        cell.cost[level]=std::numeric_limits<size_t>::max()-1;
                        continue;
                    }
                    cell.cost[level]=cost;
                    if (!space.admit(cost,true)) continue;
                    if (!listed) table.resident.push_back(&cell);
                    else retired=true;
                    retain(g,cell,std::move(fresh),level);
                    space.assign(cost,true);
                    if (state.trace && (state.bindings++<120 || state.watch==cell.oid)) {
                        std::printf("meshes: bind world=%d oid=%d group=%u key=%u level=%u bones=0 original=%zu resident=%zu bytes=%zu view=1\n",
                            table.world,cell.oid,cell.group,g.meshSlot,level,g.aindex.size()/3,p.aindex.size()/3,cost);
                    }
                } else space.assign(known,false);
                cell.chosen=frame;
                observe(g.meshSlot,placed);
                break;
            }
            if (cell.chosen!=frame && cell.asset && space.admit(cell.cost[cell.level],false)) {
                // A fine version can remain hot as it already contains its
                // middle and far ranges. No update is necessary this frame.
                cell.chosen=frame;
                space.assign(cell.cost[cell.level],false);
            }
            if (cell.chosen!=frame) observe(g.meshSlot,invalid?rejected:overBudget);
        }
        auto& items=table.resident;
        items.erase(std::remove_if(items.begin(),items.end(),[&](auto* cell) {
            if (!cell->asset) return true;
            if (cell->chosen==frame) return false;
            const size_t cost=cell->cost[cell->level];
            if (cell->seen!=frame && frame-cell->seen<keepFrames && space.admit(cost,false)) {
                space.assign(cost,false);
                return false;
            }
            cell->retire();
            retired=true;
            return true;
        }),items.end());
        if (retired) collect();
        for (const auto& cell:items) {
            if (cell->chosen==frame && !cell->asset->aglob.front().pgl) upload(cell->asset);
        }
        for (auto& draw:visible) {
            if (!draw.native) continue;
            const auto found=table.cells.find(draw.native);
            if (found==table.cells.end()) continue;
            const auto& cell=found->second;
            if (cell.chosen==frame && cell.asset && cell.asset->aglob.front().pgl)
                draw.selected=&cell.asset->aglob.front();
        }
        state.peak=std::max(state.peak,state.budget-space.available);
        if (state.trace && (frame<=2 || (space.count && frame%45==0)))
            std::printf("meshes: visible=%zu held=%zu uploaded=%zu bytes=%zu committed=%zu available=%zu\n",
                        demand.size(),items.size(),space.count,space.staged,committed,space.available);
    } catch (const std::bad_alloc&) {
        table.disabled=true;
        for (auto* cell:table.resident) cell->retire();
        table.resident.clear();
        std::fprintf(stderr,"meshes: scene cache unavailable, using native surfaces\n");
    }
}

// Select the coarsest useful range at distance. The renderer still applies
// the game's own culling, visibility, camera, costume and animation rules.
const Range* Ranges(const GLOB& g,const glm::mat4& m,const glm::vec3& camera,
                    const std::vector<glm::mat4>* bones,std::vector<Range>* scratch) {
    const auto& detail=*g.meshDetail;
    const auto extent=[](const glm::mat4& pose) {
        return std::max({glm::length(glm::vec3(pose[0])),glm::length(glm::vec3(pose[1])),glm::length(glm::vec3(pose[2]))});
    };
    auto centre=glm::vec3(m*glm::vec4(detail.centre,1.f));
    auto scale=extent(m);
    if (bones && !detail.moments.empty() && bones->size()==detail.moments.size()) {
        centre=glm::vec3(0.f);
        scale=0.f;
        for (size_t j=0;j<detail.moments.size();++j) {
            const auto& w=detail.moments[j];
            if (w.w==0.f) continue;
            centre+=glm::vec3((*bones)[j]*w);
            scale=std::max(scale,extent((*bones)[j]));
        }
    }
    const auto radius=std::max(1.e-5f,scale*detail.radius);
    const auto distance=glm::length(centre-camera);
    const bool farModel=distance>radius*(detail.level>=3?48.f:detail.level==2?32.f:20.f);
    const auto* ranges=farModel?detail.stock.data():
        (!detail.hd.empty() && distance>radius*14.f?detail.hd.data():nullptr);
    if (!state.census.empty() && !g.meshBorder)
        observe(g.meshSlot,farModel?seenStock:(!ranges && detail.level==4)?seenFilm:seenHD);
    if (state.trace && !g.meshBorder && (state.draws<140 || (state.watch && state.watch==detail.object))) {
        const unsigned flag=farModel?1u:ranges?2u:4u;
        if (!(detail.reported&flag)) {
            detail.reported|=flag;
            ++state.draws;
            size_t count=0;
            for (size_t i=0;i<g.asubglob.size();++i) count+=ranges?ranges[i].count:g.asubglob[i].indexCount;
            std::printf("meshes: draw oid=%d key=%u level=%u triangles=%zu pose=%zu centre=%.3f,%.3f,%.3f radius=%.3f range=%.3f\n",
                detail.object,g.meshSlot,farModel?0:ranges?3:detail.level,count/3,bones?bones->size():0,
                centre.x,centre.y,centre.z,radius,distance);
        }
    }
    // Only the affected material uses its native indices. An adjacent wall
    // or a roof facing the camera still gets its full detail. No shared
    // geometry is mutated between cameras or palette instances.
    if (scratch && !ranges && !bones && !detail.relief.empty() && distance<=radius*1.1f) {
        bool copied=false;
        for (const auto i:detail.relief) {
            const auto src=detail.stock[i];
            if (!view_detail::behindSurface(m,camera,src.count,[&](uint32_t j) {
                    return g.avtx[g.aindex[src.first+j]].pos;
                })) continue;
            if (!copied) {
                scratch->resize(g.asubglob.size());
                for (size_t k=0;k<scratch->size();++k) {
                    const auto& sub=g.asubglob[k];
                    (*scratch)[k]=Range{sub.firstIndex,sub.indexCount};
                }
                copied=true;
            }
            (*scratch)[i]=src;
        }
        if (copied) return scratch->data();
    }
    return ranges;
}
Range BorderRange(const GLOB& g,const glm::mat4& m,const glm::vec3& camera,
                  const std::vector<glm::mat4>* bones) {
    const auto& border=*g.meshBorder;
    const auto* ranges=Ranges(g,m,camera,bones);
    return ranges==g.meshDetail->stock.data()?border.stock:
           ranges?border.hd:border.close;
}
} // namespace sly3::mesh
