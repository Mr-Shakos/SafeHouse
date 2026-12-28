// Optional visual geometry, applied after actor and outfit selection. Keeping
// the link to the original GLOBSET on the ALO is essential for collision,
// scripted visibility, the bone cache, and replacement/removal on a reload.
#include "mesh3.h"
#include "glob.h"
#include "graphics_quality.h"
#include "mesh_refine.h"
#include "../platform/sly3_mesh_contract.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <limits>
#include <utility>

namespace sly3::mesh {

struct Detail {
    std::vector<Range> stock, hd;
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
    bool trace=false;
    int watch=0;
    size_t reserved=0;
    unsigned bindings=0, draws=0;
};
State state;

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

// Rebuild per-material ranges, including the unmodified far LOD in the
// same vertex buffer. RelightForward expects all of one part's vertices in
// one contiguous interval. Source face references never cross intervals.
bool build(GLOB& result,const GLOB& src,Bytes row,unsigned level,int oid,size_t maxTriangles) {
    const unsigned method=u8(row,49);
    if (!maxTriangles || !validParts(src)) return false;
    auto detail=std::make_shared<Detail>();
    if (!bounds(src,detail->centre,detail->radius)) return false;
    detail->level=level;
    detail->object=oid;
    const auto nparts=src.asubglob.size();
    std::vector<Bytes> additions(nparts),film(nparts);
    bool hasFilm=false,hasHD=false;
    Bytes edits=Bytes(state.pack.data).substr(u32(row,40),u32(row,44));
    while (!edits.empty()) {
        const auto i=u16(edits,0);
        const auto low=u8(edits,2),high=u8(edits,3);
        if (i>=nparts || !src.asubglob[i].indexCount) return false;
        const auto bytes=section+3*vertex*u32(edits,8);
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
        shaped=Refine(smooth,method,std::min(level,3u),u8(row,52),u8(row,53),maxTriangles);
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
            if (patch.empty() || u32(patch,4)==0) {
                const auto base=uint32_t(out.avtx.size());
                out.avtx.insert(out.avtx.end(),from.avtx.begin()+piece.ivtxFirst,
                                from.avtx.begin()+piece.ivtxFirst+piece.cvtx);
                for (uint32_t k=0;k<piece.indexCount;++k)
                    out.aindex.push_back(base+(from.aindex[piece.firstIndex+k]-piece.ivtxFirst));
            }
            if (!patch.empty()) {
                patch.remove_prefix(section);
                while (!patch.empty()) {
                    const auto first=uint32_t(out.avtx.size());
                    for (int j=0;j<3;++j) {
                        VTXGLOB next;
                        if (!corner(src,old,patch,next) ||
                            glm::any(glm::lessThan(next.pos,lo-margin)) ||
                            glm::any(glm::greaterThan(next.pos,hi+margin))) return false;
                        out.aindex.push_back(uint32_t(out.avtx.size()));
                        out.avtx.push_back(next);
                        patch.remove_prefix(vertex);
                    }
                    const auto& a=out.avtx[first].pos;
                    const auto n=glm::cross(out.avtx[first+1].pos-a,out.avtx[first+2].pos-a);
                    if (!(glm::dot(n,n)>1.e-18f)) return false;
                }
            }
            range.count=uint32_t(out.aindex.size())-range.first;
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
        if (extra>3*maxTriangles || out.avtx.size()>1048576) return false;
        dst.firstIndex=nearRange.first;
        dst.indexCount=nearRange.count;
        dst.cvtx=uint32_t(out.avtx.size())-dst.ivtxFirst;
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
    for (const auto& c:g.asubcel)
        size+=sizeof(SUBCEL)+c.apos.size()*(sizeof(glm::vec3)+96)+c.aw.size()+c.aedge.size()*16u;
    for (const auto& fx:g.asubfx)
        size+=sizeof(SUBFX)+fx.apos.size()*(sizeof(glm::vec3)+96)+fx.aipos.size()*128u+
            fx.amask.size()*4+fx.arec.size()*16u+fx.aw.size();
    return size;
}

size_t cloneBytes(const GLOBSET& set) {
    size_t size=sizeof(GLOBSET)+set.apsaa.size()*sizeof(SAA*)+set.aids.size()*4+
        set.asphereset.size()*sizeof(set.asphereset[0]);
    for (const auto& g:set.aglob) {
        size+=bytesOf(g);
        if (g.avtx.empty() && g.iglobTemplate>=0 && size_t(g.iglobTemplate)<set.aglob.size())
            size+=bytesOf(set.aglob[size_t(g.iglobTemplate)]);
    }
    return size;
}

Bytes ruleFor(const GLOB& g,int world) {
    if (!g.meshSlot || g.meshSlot>u32(state.pack.data,8) || g.meshk!=MESHK_Strips || g.avtx.empty() ||
        g.fNoMesh || g.pwrbg || g.fHistoryWorld || (g.grfMesh3&0x60) || g.rtck>=0 || g.psaa ||
        g.meshDetail || g.aindex.empty() || (g.grfMesh & 12)) return {};
    for (const auto& sub:g.asubglob)
        if (sub.psaa || (sub.pshd && sub.pshd->shdk==3)) return {};
    const auto r=record(state.pack.data,g.meshSlot-1);
    if (!(u64(r,32)&(uint64_t(1)<<world)) || state.level<u8(r,50)) return {};
    return r;
}
} // namespace

Session::Session(const std::filesystem::path& mods,std::string_view region) {
    state=State{};
    quality::resources={};
    try {
        state.pack=Load(mods,region);
        const auto& cap=state.pack.capabilities;
        if (!cap.enabled) return;
        quality::resources=quality::detail::checkBudget({true,cap.maxQuality,cap.minCinematicMiB});
        state.trace=std::getenv("SLY3_MESH_TRACE")!=nullptr;
        if (state.trace)
            if (const auto* oid=std::getenv("SLY3_MESH_OID")) state.watch=std::atoi(oid);
    } catch (const std::exception&) {
        std::fprintf(stderr,"meshes: invalid or unavailable pack, using the original models\n");
    }
}
Session::~Session() { state=State{};quality::resources={}; }
void Session::start() {
    if (!state.pack.capabilities.enabled) return;
    const auto* v=std::getenv("SLY3_MESH_QUALITY");
    const auto& cap=quality::resources;
    const unsigned request=v && v[0]>='0' && v[0]<='4' && !v[1] ? unsigned(v[0]-'0') : 2;
    state.level=std::min(request,cap.cinematic()?4u:std::min(3u,cap.maxMesh));
    const unsigned mib=state.level>=4?256:state.level==3?160:state.level==2?96:40;
    state.budget=size_t(cap.budgetKnown?std::min(mib,cap.freeMiB/4):mib)<<20;
    // Keep headroom for authored models even when a large world loads
    // thousands of scenery batches before the player. The file header and
    // fixed-size index do not count as authored geometry.
    const auto payload=state.pack.data.size()-32-64*size_t(wire::u32(state.pack.data,8));
    state.reserved=std::min(state.budget/3,payload*6);
    if (!state.budget) state.level=0;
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

void Place(std::shared_ptr<GLOBSET>& placement,int world,int object,size_t& sceneBytes) {
    if (!Active() || world<0 || world>=40 || sceneBytes>=state.budget) return;
    if (!placement || placement->fMeshVisual) return;
    const auto& source=*placement;
    if (std::none_of(source.aglob.begin(),source.aglob.end(),[&](const GLOB& g){return !ruleFor(g,world).empty();})) return;
    try {
        std::shared_ptr<GLOBSET> out;
        size_t used=cloneBytes(source);
        if (used>=state.budget-sceneBytes) return;
        std::vector<size_t> aliases(source.aglob.size(),1);
        for (const auto& g:source.aglob)
            if (g.avtx.empty() && g.iglobTemplate>=0 && size_t(g.iglobTemplate)<aliases.size())
                ++aliases[size_t(g.iglobTemplate)];
        for (size_t i=0;i<source.aglob.size();++i) {
            const auto& g=source.aglob[i];
            const auto row=ruleFor(g,world);
            if (row.empty()) continue;
            const auto budget=state.budget-(u32(row,44)?0:state.reserved);
            if (sceneBytes+used>=budget) continue;
            const size_t remaining=(budget-sceneBytes-used)/aliases[i];
            if (remaining<bytesOf(g)) continue;
            const unsigned level=std::min(state.level,unsigned(u8(row,51)));
            GLOB candidate=g;
            const size_t limit=std::min<size_t>(remaining/160,65536);
            if (!build(candidate,g,row,level,object,limit) || bytesOf(candidate)>remaining) continue;
            if (!out) {
                out=std::make_shared<GLOBSET>(source);
                out->fMeshVisual=true;
                for (auto& item:out->aglob) {
                    item.pgl=nullptr;
                    item.pvtxLitKey=nullptr;
                    for (auto& sub:item.asubglob) sub.pgpu=nullptr;
                }
            }
            if (bytesOf(candidate)>bytesOf(g))
                used+=aliases[i]*(bytesOf(candidate)-bytesOf(g));
            if (state.trace && ((state.watch && object==state.watch) || state.bindings++<80))
                std::printf("meshes: bind world=%d oid=%d group=%zu key=%u level=%u bones=%zu original=%zu resident=%zu bytes=%zu\n",
                    world,object,i,g.meshSlot,level,g.abone.size(),g.aindex.size()/3,candidate.aindex.size()/3,bytesOf(candidate));
            out->aglob[i]=std::move(candidate);
        }
        if (out) { placement=std::move(out);sceneBytes+=used; }
    } catch (const std::bad_alloc&) {
        state.budget=sceneBytes;
        std::fprintf(stderr,"meshes: memory budget reached, retaining stock geometry\n");
    }
}

// Select the coarsest useful range at distance. The renderer still applies
// the game's own culling, visibility, camera, costume and animation rules.
const Range* Ranges(const GLOB& g,const glm::mat4& m,const glm::vec3& camera,
                    const std::vector<glm::mat4>* bones) {
    const auto& detail=*g.meshDetail;
    const auto& pose=bones && !bones->empty()?bones->front():m;
    const auto centre=glm::vec3(pose*glm::vec4(detail.centre,1.f));
    const auto scale=std::max({glm::length(glm::vec3(pose[0])),glm::length(glm::vec3(pose[1])),glm::length(glm::vec3(pose[2]))});
    const auto radius=std::max(1.e-5f,scale*detail.radius);
    const auto distance=glm::length(centre-camera);
    const bool farModel=distance>radius*(detail.level>=3?48.f:detail.level==2?32.f:20.f);
    const auto* ranges=farModel?detail.stock.data():
        (!detail.hd.empty() && distance>radius*14.f?detail.hd.data():nullptr);
    if (state.trace && (state.draws<140 || (state.watch && state.watch==detail.object))) {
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
    return ranges;
}
} // namespace sly3::mesh
