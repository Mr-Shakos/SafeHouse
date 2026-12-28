#pragma once

// A mesh choice belongs to the Mods library, independently of the texture
// pack and shaders. Only the renderer may construct objects from this data.
// The launcher, importer and runtime all validate the same on-disk format.
#include "sha256.h"
#include <nlohmann/json.hpp>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>
#include <utility>
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#endif

namespace sly3::mesh {

inline constexpr unsigned ContractVersion = 1;
struct Capabilities {
    bool enabled{};
    unsigned maxQuality{};
    unsigned minCinematicMiB{};
};

namespace wire {
using Bytes = std::string_view;
inline constexpr size_t header = 32, stride = 64, section = 12, vertex = 28;
inline constexpr size_t limit = 48u << 20;
inline constexpr unsigned maxRecords = 524288;
inline uint8_t u8(Bytes s, size_t i) { return static_cast<uint8_t>(s[i]); }
inline uint16_t u16(Bytes s, size_t i) { return uint16_t(u8(s,i) | (unsigned(u8(s,i+1)) << 8)); }
inline uint32_t u32(Bytes s, size_t i) { return u16(s,i) | (uint32_t(u16(s,i+2)) << 16); }
inline uint64_t u64(Bytes s, size_t i) { return u32(s,i) | (uint64_t(u32(s,i+4)) << 32); }
inline float scalar(Bytes s, size_t i) {
    auto bits = u32(s,i);
    float v;
    static_assert(sizeof(v)==sizeof(bits));
    std::memcpy(&v,&bits,sizeof(v));
    return v;
}
inline int snorm(Bytes s, size_t i) {
    const int v = u16(s,i);
    return v < 32768 ? v : v - 65536;
}
inline bool zero(Bytes s) { return s.find_first_not_of('\0') == Bytes::npos; }

// Each corner references one original triangle *within the same material*.
// Only the new shape and its normals are supplied. Barycentric coordinates
// transfer UVs, colours and skin weights from that face at load time.
// File revision 2 adds separately checked model pages. Several native
// colour variants may share a page. Every use is still checked against
// that variant's material, animation, weights and spatial envelope.
inline constexpr unsigned maxPages=32768;
inline constexpr size_t pageLimit=6u<<20, receiptLimit=8u<<20;
struct Page {
    size_t length{};
    unsigned low{}, high{};
    std::string hash;
};
using Pages=std::vector<Page>;
inline std::string name(unsigned page) {
    return page ? "Meshes/"+std::to_string(page)+".bin" : "Meshes.bin";
}
template<class Fn>
bool checksums(Bytes listing,const std::string& id,unsigned pages,Fn visit) {
    if (pages>maxPages || listing.size()>receiptLimit) return false;
    const auto prefix="ResourcePacks/"+id+"/";
    for (unsigned i=0;i<=pages;++i) {
        const auto key=prefix+name(i);
        const auto suffix="  "+key+"\n";
        if (listing.size()<64+suffix.size() || listing.substr(64,suffix.size())!=suffix ||
            listing.substr(0,64).find_first_not_of("0123456789abcdef")!=Bytes::npos) return false;
        visit(i,key,std::string(listing.substr(0,64)));
        listing.remove_prefix(64+suffix.size());
    }
    return listing.empty();
}

// Indexed sections share *whole* corners only. The key therefore includes
// original triangle, barycentric location, normal and position. A split UV,
// colour or skin seam is never welded merely because its positions match.
// Optional close-up coats bind to an authored triangle and a native
// source face. Other levels and older readers never interpret the suffix.
inline constexpr size_t fiber=44, maxFibers=8192;
struct Patch {
    Bytes vertices, indices, fibers;
    size_t size{};
    unsigned corners{};
    uint32_t index(unsigned i) const {
        return indices.empty()?i:u16(indices,size_t(i)*2);
    }
    Bytes corner(unsigned i) const {
        return vertices.substr(size_t(index(i))*vertex,vertex);
    }
};
inline bool parsePatch(Bytes data,bool allowIndexed,Patch& p) {
    if (data.size()<section) return false;
    const auto count=u32(data,8);
    const auto mode=u32(data,4);
    if (!count || count>65536 || mode>(allowIndexed?7u:1u)) return false;
    size_t start=section;
    p.corners=3*count;
    size_t n=p.corners;
    const bool indexed=(mode&2u)!=0;
    if (indexed) {
        if (data.size()<start+4) return false;
        n=u32(data,start);
        if (n<3 || n>65536 || n>p.corners) return false;
        start+=4;
    }
    p.size=start+n*vertex+(indexed ? size_t(p.corners)*2 : 0u);
    if (p.size>data.size()) return false;
    p.vertices=data.substr(start,n*vertex);
    p.indices=data.substr(start+n*vertex,p.size-start-n*vertex);
    p.fibers={};
    if (mode&4u) {
        if (u8(data,2)!=4 || u8(data,3)!=4 || data.size()-p.size<4) return false;
        const auto guides=u32(data,p.size);
        p.size+=4;
        if (!guides || guides>maxFibers || guides>(data.size()-p.size)/fiber) return false;
        p.fibers=data.substr(p.size,guides*fiber);
        p.size+=guides*fiber;
    }
    return true;
}
inline bool patches(Bytes data, unsigned first, unsigned last,bool allowIndexed=false) {
    unsigned previousSlot = 0, previousLevel = 0;
    bool film = false;
    size_t triangles = 0, guides = 0;
    while (!data.empty()) {
        Patch p;
        if (!parsePatch(data,allowIndexed,p)) return false;
        const unsigned slot=u16(data,0), low=u8(data,2), high=u8(data,3);
        const auto count=u32(data,8);
        if (low<first || high>last || low>high ||
            slot<previousSlot || (slot==previousSlot && low<=previousLevel) ||
            count>65536-triangles) return false;
        previousSlot=slot;
        previousLevel=high;
        triangles+=count;
        if (low==4) film=true;
        if (!p.indices.empty()) {
            // Canonical first-use order proves every entry is referenced,
            // in range, with constant storage even for untrusted input.
            size_t next=0;
            for (unsigned i=0;i<p.corners;i+=3) {
                unsigned tri[3]{p.index(i),p.index(i+1),p.index(i+2)};
                if (tri[0]==tri[1] || tri[0]==tri[2] || tri[1]==tri[2]) return false;
                for (auto k:tri) {
                    if (k>next) return false;
                    if (k==next) ++next;
                }
            }
            if (next!=p.vertices.size()/vertex) return false;
        }
        for (auto v=p.vertices;!v.empty();v.remove_prefix(vertex)) {
            if (u32(v,0)>=1048576 || unsigned(u16(v,4))+u16(v,6)>65535 ||
                u16(v,26)!=0) return false;
            double normal2=0;
            for (int k=0;k<3;++k) {
                if ((u32(v,8+4*k)&0x7fffffffu)>0x4b800000u) return false;
                const double c=double(snorm(v,20+2*k))/32767.0;
                normal2+=c*c;
            }
            if (normal2<0.98 || normal2>1.02) return false;
        }
        if (p.fibers.size()/fiber>maxFibers-guides) return false;
        guides+=p.fibers.size()/fiber;
        for (auto h=p.fibers;!h.empty();h.remove_prefix(fiber)) {
            if (u32(h,0)>=1048576 || unsigned(u16(h,4))+u16(h,6)>65535 ||
                u16(h,26)<1 || u16(h,26)>32 || u16(h,34)<327 || u16(h,34)>16384 ||
                !(scalar(h,36)>0.f && scalar(h,36)<=64.f) || u32(h,40)>=count)
                return false;
            double n2=0, d2=0;
            for (int k=0;k<3;++k) {
                if ((u32(h,8+4*k)&0x7fffffffu)>0x4b800000u) return false;
                const double n=double(snorm(h,20+2*k))/32767.0;
                const double d=double(snorm(h,28+2*k))/32767.0;
                n2+=n*n;
                d2+=d*d;
            }
            if (n2<0.98 || n2>1.02 || d2<0.98 || d2>1.02) return false;
        }
        data.remove_prefix(p.size);
    }
    return last!=4 || film;
}

// Method 4 stores control vectors only. Each index is the first oriented
// half-edge of one undirected edge in the original triangle stream.
// A sorted, bounded list keeps both the importer and renderer linear.
inline bool arches(Bytes d) {
    if (d.empty() || (d.size() % 16) || d.size()/16 > 196608) return false;
    uint32_t previous=0;
    for (;!d.empty();d.remove_prefix(16)) {
        const auto side=u32(d,0);
        if (side>=3*1048576u || side+1<=previous) return false;
        previous=side+1;
        uint32_t largest=0;
        for (size_t j=4;j<16;j+=4)
            largest=std::max<uint32_t>(largest,u32(d,j)&0x7fffffffu);
        if (!largest || largest>0x4b800000u) return false;
    }
    return true;
}

inline Bytes record(Bytes data, size_t i) { return data.substr(header+i*stride,stride); }
inline bool inspect(Bytes data,unsigned count,unsigned region,Capabilities& caps,Pages* pages=nullptr) {
    const bool external=pages && !pages->empty();
    if (!count || count>maxRecords || data.size()>limit || data.size()<header+stride*count ||
        data.substr(0,8)!=(external?Bytes("SHMESH\2\0",8):Bytes("SHMESH\1\0",8)) ||
        u32(data,8)!=count || u32(data,12)>65536 || !zero(data.substr(20,12)) ||
        u32(data,16)!=(external?pages->size():0u) || u32(data,16)>std::min(maxPages,count)) return false;
    size_t cursor=header+stride*count,used=0;
    Bytes prior;
    for (unsigned i=0;i<count;++i) {
        const auto row=record(data,i);
        const auto key=row.substr(0,32);
        const auto worlds=u64(row,32);
        const auto offset=u32(row,40),length=u32(row,44);
        const unsigned regions=u8(row,48),method=u8(row,49),low=u8(row,50),high=u8(row,51);
        if (zero(key) || key<=prior || !worlds || (worlds>>40) ||
            regions<1 || regions>3 || !method || method>5 ||
            low<1 || low>high || high>4 || u8(row,52)>100 || u8(row,53)>100 ||
            !zero(row.substr(54)) || (!length && method==3) ||
            (method==5 && (length || !u8(row,53) || u8(row,52) || high>3))) return false;
        if (external && method==3) {
            if (!offset || offset>pages->size() || length>pageLimit || length<section+3*vertex) return false;
            auto& page=(*pages)[offset-1];
            if (!page.length) {
                if (offset!=++used) return false;
                page.length=length;page.low=low;page.high=high;
            }
            if (page.length!=length || page.low!=low || page.high!=high) return false;
        } else {
            if ((length ? offset!=cursor : offset!=0) || length>data.size()-cursor ||
                (method==4 ? high==4 || u8(row,53)!=0 || !arches(data.substr(cursor,length))
                           : !patches(data.substr(cursor,length),low,high))) return false;
            cursor+=length;
        }
        prior=key;
        if (regions & region) {
            caps.enabled=true;
            caps.maxQuality=std::max(caps.maxQuality,high);
        }
    }
    if (caps.maxQuality==4) caps.minCinematicMiB=u32(data,12);
    return cursor==data.size() && (!external || used==pages->size());
}
inline bool validatePage(const Page& page,Bytes bytes) {
    return !bytes.empty() && page.length==bytes.size() && page.length<=pageLimit &&
        page.hash==cane::sha256Hex(bytes.data(),bytes.size()) && patches(bytes,page.low,page.high,true);
}
} // namespace wire

inline bool Validate(std::string_view bytes,unsigned meshes) {
    Capabilities ignored;
    return wire::inspect(bytes,meshes,0,ignored);
}

struct Selection {
    std::string id;
    std::string data;
    Capabilities capabilities;
    unsigned region{};
    std::filesystem::path directory;
    wire::Pages pages;
};
namespace library {
namespace fs=std::filesystem;
using Json=nlohmann::json;
inline void check(bool valid) {
    if (!valid) throw std::runtime_error("Invalid mesh pack");
}
inline void plain(const fs::path& path,bool folder) {
    const auto stat=fs::symlink_status(path);
    check(folder?fs::is_directory(stat):fs::is_regular_file(stat));
#ifdef _WIN32
    check((GetFileAttributesW(path.c_str())&FILE_ATTRIBUTE_REPARSE_POINT)==0);
#endif
#if defined(_WIN32) || defined(__APPLE__) || defined(__linux__)
    if (!folder) check(fs::hard_link_count(path)==1);
#endif
}
inline std::string read(const fs::path& path,size_t limit) {
    plain(path,false);
    std::ifstream in(path,std::ios::binary|std::ios::ate);
    const auto end=in.tellg();
    check(end>0 && end<=std::streamoff(limit));
    std::string data(static_cast<size_t>(end),'\0');
    in.seekg(0);
    check(bool(in.read(data.data(),static_cast<std::streamsize>(data.size()))));
    return data;
}
inline Json parse(const std::string& data) {
    return Json::parse(data,[](int depth,auto,auto&) { check(depth<=6);return true; });
}
inline std::string digest(const std::string& data) { return cane::sha256Hex(data.data(),data.size()); }
} // namespace library

// No global cache. Toggling, repairing or removing a package must affect the
// very next launch, even when another region uses the same Mods root.
inline Selection Load(const std::filesystem::path& root,std::string_view region) {
    using namespace library;
    if (root.empty() || (region!="pal" && region!="usa")) return {};
    plain(root,true);
    const auto prefs=root/".slyforge";
    if (!fs::exists(prefs)) return {};
    plain(prefs,true);
    if (!fs::exists(prefs/"mesh-pack.json")) return {};
    const auto choice=parse(read(prefs/"mesh-pack.json",512));
    check(choice.is_object() && choice.size()==2);
    const auto id=choice.at("selected").get<std::string>();
    const auto identity=choice.at("identity").get<std::string>();
    if (id.empty() && identity.empty()) return {};
    check(!id.empty() && id.size()<=31 && id.front()!='-' &&
          id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-")==std::string::npos);
    const auto dir=root/"ResourcePacks"/id;
    plain(dir.parent_path(),true);
    plain(dir,true);
    const auto raw=read(dir/"mod.json",32768);
    check(identity==digest(raw));
    const auto manifest=parse(raw);
    const auto& d=manifest.at("resource_pack");
    const auto& regions=manifest.at("regions");
    check(manifest.at("format")=="safehouse-mod" && manifest.at("format_version")==1 &&
          manifest.at("game")=="sly3" && manifest.at("id")==id && regions.is_array() && regions.size()==2 &&
          ((regions[0]=="Europe" && regions[1]=="USA") || (regions[1]=="Europe" && regions[0]=="USA")) &&
          d.is_object() && d.at("format").is_number_unsigned() && d.at("meshes").is_number_unsigned() &&
          d.at("meshes")>=1 && d.at("meshes")<=wire::maxRecords);
    const bool paged=d.at("format")==3;
    check(paged ? d.size()==4 && d.at("pages").is_number_unsigned() && d.at("pages")>=1 &&
                   d.at("pages")<=wire::maxPages && d.at("pages")<=d.at("meshes")
                : d.size()==3 && d.at("format")==2);
    const unsigned pages=paged ? d.at("pages").get<unsigned>() : 0;
    const auto index=read(dir/"SHA256SUMS",paged?wire::receiptLimit:256);
    check(d.at("index_sha256")==digest(index));
    Selection pack;
    pack.id=id;
    pack.region=region=="pal"?1u:2u;
    pack.directory=dir;
    pack.pages.resize(pages);
    pack.data=read(dir/"Meshes.bin",wire::limit);
    check(wire::inspect(pack.data,d.at("meshes").get<unsigned>(),pack.region,pack.capabilities,&pack.pages));
    check(wire::checksums(index,id,pages,[&](unsigned i,const std::string&,std::string hash) {
        if (i) pack.pages[i-1].hash=std::move(hash);
        else check(hash==digest(pack.data));
    }));
    if (pages) {
        plain(dir/"Meshes",true);
        for (unsigned n=1;n<=pages;++n) {
            const auto path=dir/wire::name(n);
            plain(path,false);
            check(fs::file_size(path)==pack.pages[n-1].length);
        }
    }
    return pack;
}
// Recheck the file immediately before use. The manifest determines the path,
// length and hash. An edit or replacement can never redirect a lookup.
inline std::string ReadPage(const Selection& pack,unsigned n) {
    using namespace library;
    check(n && n<=pack.pages.size());
    const auto& d=pack.directory;
    plain(d.parent_path().parent_path(),true);
    plain(d.parent_path(),true);
    plain(d,true);
    plain(d/"Meshes",true);
    const auto& page=pack.pages[n-1];
    auto data=read(d/wire::name(n),page.length);
    check(wire::validatePage(page,data));
    return data;
}
inline Capabilities Query(const std::filesystem::path& root,std::string_view region) noexcept {
    try { return Load(root,region).capabilities; }
    catch (...) { return {}; }
}

} // namespace sly3::mesh
