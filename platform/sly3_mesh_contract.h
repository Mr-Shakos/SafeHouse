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
inline bool patches(Bytes data, unsigned first, unsigned last) {
    unsigned previousSlot = 0, previousLevel = 0;
    bool film = false;
    size_t triangles = 0;
    while (!data.empty()) {
        if (data.size()<section) return false;
        const unsigned slot=u16(data,0), low=u8(data,2), high=u8(data,3);
        const auto count=u32(data,8);
        if (low<first || high>last || low>high || u32(data,4)>1 || count==0 ||
            slot<previousSlot || (slot==previousSlot && low<=previousLevel) ||
            count>65536-triangles || count>(data.size()-section)/(3*vertex)) return false;
        previousSlot=slot;
        previousLevel=high;
        triangles+=count;
        if (low==4) film=true;
        data.remove_prefix(section);
        for (size_t n=0;n<3*count;++n,data.remove_prefix(vertex)) {
            if (u32(data,0)>=1048576 || unsigned(u16(data,4))+u16(data,6)>65535 ||
                u16(data,26)!=0) return false;
            double normal2=0;
            for (int k=0;k<3;++k) {
                // Check exponent bits too, including builds with finite-math optimizations.
                if ((u32(data,8+4*k)&0x7fffffffu)>0x4b800000u) return false;
                const double c=double(snorm(data,20+2*k))/32767.0;
                normal2+=c*c;
            }
            if (normal2<0.98 || normal2>1.02) return false;
        }
    }
    // A generic rule or a reused Ultra shape cannot unlock Cinematic.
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
inline bool inspect(Bytes data,unsigned count,unsigned region,Capabilities& caps) {
    if (!count || count>maxRecords || data.size()>limit || data.size()<header+stride*count ||
        data.substr(0,8)!=Bytes("SHMESH\1\0",8) || u32(data,8)!=count ||
        u32(data,12)>65536 || !zero(data.substr(16,16))) return false;
    size_t cursor=header+stride*count;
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
            !zero(row.substr(54)) || (length ? offset!=cursor : offset!=0) ||
            length>data.size()-cursor || (!length && method==3) ||
            (method==5 && (length || !u8(row,53) || u8(row,52) || high>3)) ||
            (method==4 ? high==4 || u8(row,53)!=0 || !arches(data.substr(cursor,length))
                       : !patches(data.substr(cursor,length),low,high))) return false;
        cursor+=length;
        prior=key;
        if (regions & region) {
            caps.enabled=true;
            caps.maxQuality=std::max(caps.maxQuality,high);
        }
    }
    if (caps.maxQuality==4) caps.minCinematicMiB=u32(data,12);
    return cursor==data.size();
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
          d.is_object() && d.size()==3 && d.at("format")==2 && d.at("meshes").is_number_unsigned() &&
          d.at("meshes")>=1 && d.at("meshes")<=wire::maxRecords);
    const auto index=read(dir/"SHA256SUMS",256);
    check(d.at("index_sha256")==digest(index));
    Selection pack;
    pack.id=id;
    pack.region=region=="pal"?1u:2u;
    pack.data=read(dir/"Meshes.bin",wire::limit);
    check(index==digest(pack.data)+"  ResourcePacks/"+id+"/Meshes.bin\n");
    check(wire::inspect(pack.data,d.at("meshes").get<unsigned>(),pack.region,pack.capabilities));
    return pack;
}
inline Capabilities Query(const std::filesystem::path& root,std::string_view region) noexcept {
    try { return Load(root,region).capabilities; }
    catch (...) { return {}; }
}

} // namespace sly3::mesh
