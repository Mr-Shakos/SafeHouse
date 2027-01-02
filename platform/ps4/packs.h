#pragma once
// PS4 imports data only. No package code, scripts or shader compiler.
#include "../texture_pak.h"
#include "../sha256.h"
#include "../../launcher/editor/resource_package.h"
#include <nlohmann/json.hpp>
#include <map>
#include <algorithm>
#include <cstdlib>
#include <system_error>

namespace ps4packs {
namespace fs = std::filesystem;

struct Entry {
    std::string name;
    bool shader, usb, active, supported, builtin;
    fs::path root;
    bool archive = false;
};

// Provided by the renderer. Match the actual file to a compiled profile.
bool supportedShader(const std::string& path);

namespace detail {
namespace resource = cane::mods::resource;
inline fs::path internal = "/data/SafeHouse/Sly3", app = "/app0", mounts = "/mnt";
inline std::vector<Entry> list;
inline const char* folder(bool shader) { return shader ? "ShaderPacks" : "ResourcePacks"; }
inline fs::path preference(bool shader) { return internal / (shader ? "shader.txt" : "resource.txt"); }
inline fs::file_type type(const fs::path& path) {
    std::error_code ec;
    return fs::symlink_status(path, ec).type();
}
inline bool directory(const fs::path& path, bool create = false) {
    fs::path base = path.root_path();
    for (const auto& part : path.relative_path()) {
        base /= part;
        if (type(base) == fs::file_type::directory) continue;
        std::error_code ec;
        if (!create || !fs::create_directory(base, ec)) return false;
    }
    return true;
}
inline bool validName(const std::string& name) {
    return !name.empty() && name.size() <= 96 && name.front() != '.' && name.front() != ' ' &&
           name.back() != '.' && name.back() != ' ' &&
           name.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-.()") == std::string::npos;
}
inline std::string saved(bool shader) {
    auto path = preference(shader);
    // An empty settings file means an explicit Off. Never undo that choice.
    if (shader && type(path) == fs::file_type::not_found)
        return (app / "ShaderPacks/laguna-dorata").generic_string();
    if (!directory(internal) || type(path) != fs::file_type::regular) return {};
    std::ifstream input(path);
    char line[512];
    return input.getline(line, sizeof line) ? std::string(line) : std::string();
}
inline std::string save(bool shader, const fs::path& pack) {
    const auto dest = preference(shader);
    const auto temp = internal / (shader ? ".shader.tmp" : ".resource.tmp");
    if (!directory(internal, true) || type(temp) != fs::file_type::not_found ||
        (type(dest) != fs::file_type::not_found && type(dest) != fs::file_type::regular))
        return "Cannot write pack settings";
    std::ofstream out(temp);
    out << pack.generic_string() << '\n';
    out.close();
    if (out && cane::atomicReplace(temp, dest)) return {};
    std::error_code ec;
    fs::remove(temp, ec);
    return "Could not save pack choice";
}

// Only the texture reader's actual inputs are installed. Bound the reader's
// index allocation before parsing a removable drive's untrusted .pak.
inline bool validPak(const fs::path& path, resource::Index* index = nullptr) {
    std::ifstream in(path, std::ios::binary);
    uint32_t header[3];
    if (!in.read(reinterpret_cast<char*>(header), sizeof header) || !header[2] || header[2] > 65536) return false;
    cane::TexturePakReader pak;
    if (!pak.Open(path)) return false;
    for (const auto& name : pak.Names()) {
        uint64_t offset;
        uint32_t bytes;
        if (!pak.Find(name, &offset, &bytes) || !bytes || bytes > 256u * 1024 * 1024 ||
            offset > 16ull * 1024 * 1024 * 1024) return false;
        if (index) index->emplace("ResourcePacks/local/Textures/" + name, "");
    }
    return !pak.Names().empty();
}

inline bool copy(const fs::path& source, const fs::path& target, uint64_t& remaining,
                 resource::PngStream* image = nullptr, bool headerOnly = false) {
    std::ifstream in(source, std::ios::binary | std::ios::ate);
    const auto bytes = in.tellg();
    if (bytes <= 0 || uint64_t(bytes) > remaining || !in.seekg(0)) return false;
    remaining -= uint64_t(bytes);
    std::ofstream out;
    if (!target.empty()) {
        out.open(target, std::ios::binary);
        if (!out) return false;
    }
    std::vector<char> buffer(128 * 1024);
    uint64_t left = headerOnly ? 33 : uint64_t(bytes);
    while (left) {
        const auto n = std::min<uint64_t>(left, buffer.size());
        if (!in.read(buffer.data(), n)) return false;
        if (image && !image->feed(reinterpret_cast<const unsigned char*>(buffer.data()), n)) return false;
        if (out.is_open() && !out.write(buffer.data(), n)) return false;
        left -= n;
    }
    if (image && !headerOnly && !image->complete()) return false;
    if (!out.is_open()) return true;
    out.close();
    return bool(out);
}

// Use the launcher's rule validator for both staged archives and loose USB
// packs. The synthetic index contains only files actually available to PS4.
inline bool checkMaterials(const fs::path& root, const fs::path& stage, resource::Index& index,
                           uint64_t& remaining, bool headerOnly) {
    try {
        resource::Info info;
        info.id = "local";
        info.textures = unsigned(index.size());
        const auto prefix = info.resources() + "/Materials/";
        const auto dir = root / "Materials";
        const auto data = slyforge::packs::read(root / "Materials.json", resource::rulesLimit);
        if (data.size() > remaining) return false;
        remaining -= data.size();
        if (type(dir) != fs::file_type::not_found) {
            if (type(dir) != fs::file_type::directory) return false;
            for (const auto& file : fs::directory_iterator(dir)) {
                const auto& path = file.path();
                if (++info.materials > 8192 || file.symlink_status().type() != fs::file_type::regular ||
                    path.extension() != ".png" || !resource::validName(path.stem().string())) return false;
                index.emplace(prefix + path.filename().string(), "");
            }
        }
        resource::Paired paired;
        resource::validateRules(info, index, data, paired);
        if (!stage.empty() && info.materials && !fs::create_directory(stage / "Materials")) return false;
        for (auto it = index.lower_bound(prefix); it != index.end() && it->first.starts_with(prefix); ++it) {
            const auto leaf = it->first.substr(prefix.size());
            const auto src = dir / leaf;
            if (type(src) != fs::file_type::regular || fs::file_size(src) > resource::layerLimit) return false;
            resource::PngStream png;
            auto dest = stage.empty() ? fs::path{} : stage / "Materials" / leaf;
            if (!copy(src, dest, remaining, &png, headerOnly) || !png.alpha || png.width % 2 || png.height % 2)
                return false;
            auto expected = paired.find(it->first);
            if (expected != paired.end() && expected->second != resource::Dimensions{png.width, png.height})
                return false;
        }
        if (!stage.empty()) {
            std::ofstream out(stage / "Materials.json", std::ios::binary);
            out.write(data.data(), data.size());
            out.close();
            if (!out) return false;
        }
        return true;
    } catch (const std::exception&) {
        return false;
    }
}

// Discovery checks the layout. Validate every relevant file again at commit
// and startup, including if the USB stick was exchanged after opening the menu.
inline bool check(const fs::path& root, bool shader, const fs::path& stage = {}, bool quick = false,
                  bool headerOnly = false) {
    if (!directory(root)) return false;
    uint64_t remaining = 16ull * 1024 * 1024 * 1024;
    if (shader) {
        const auto p = root / "post.frag";
        remaining = 1024 * 1024;
        return type(p) == fs::file_type::regular && supportedShader(p.string()) &&
               (stage.empty() || copy(p, stage / "post.frag", remaining));
    }
    const auto rules = type(root / "Materials.json");
    const auto layers = type(root / "Materials");
    if ((rules != fs::file_type::not_found && rules != fs::file_type::regular) ||
        (layers != fs::file_type::not_found && (layers != fs::file_type::directory || rules != fs::file_type::regular)))
        return false;
    const bool materials = rules == fs::file_type::regular && !quick;
    resource::Index index;
    const auto pak = root / "Textures.pak";
    if (type(pak) != fs::file_type::not_found)
        return type(pak) == fs::file_type::regular && validPak(pak, materials ? &index : nullptr) &&
               (stage.empty() || copy(pak, stage / "Textures.pak", remaining)) &&
               (!materials || checkMaterials(root, stage, index, remaining, headerOnly));
    const auto textures = root / "Textures";
    if (type(textures) != fs::file_type::directory) return false;
    std::error_code ec;
    if (!stage.empty() && !fs::create_directory(stage / "Textures", ec)) return false;
    size_t visited = 0, pngs = 0;
    fs::directory_iterator it(textures, ec), end;
    for (; !ec && it != end; it.increment(ec)) {
        const auto& file = it->path();
        if (++visited > 65536) return false;
        if (file.extension() != ".png") continue;
        if (!validName(file.filename().string()) || type(file) != fs::file_type::regular) return false;
        if (quick) return true;
        if (materials) index.emplace("ResourcePacks/local/Textures/" + file.filename().string(), "");
        if (!stage.empty() && !copy(file, stage / "Textures" / file.filename(), remaining)) return false;
        ++pngs;
    }
    return !ec && pngs != 0 && (!materials || checkMaterials(root, stage, index, remaining, headerOnly));
}

// Cap central-directory allocations before miniz reads untrusted ZIP metadata.
struct Archive {
    mz_zip_archive zip{};
    ~Archive() { if (zip.m_pState) mz_zip_reader_end(&zip); }
    bool open(const fs::path& path) {
        if (!directory(path.parent_path()) || type(path) != fs::file_type::regular) return false;
        zip.m_pAlloc = [](void*, size_t n, size_t size) -> void* {
            return size && n <= (16u << 20) / size ? std::malloc(n * size) : nullptr;
        };
        zip.m_pRealloc = [](void*, void* p, size_t n, size_t size) -> void* {
            return size && n <= (16u << 20) / size ? std::realloc(p, n * size) : nullptr;
        };
        zip.m_pFree = [](void*, void* p) { std::free(p); };
        return mz_zip_reader_init_file(&zip, path.string().c_str(), MZ_ZIP_FLAG_DO_NOT_SORT_CENTRAL_DIRECTORY) &&
               zip.m_archive_size <= (4ull << 30) && zip.m_total_files <= 50000;
    }
    bool read(unsigned i, size_t limit, std::string& data) {
        mz_zip_archive_file_stat s;
        if (!mz_zip_reader_file_stat(&zip, i, &s) || !s.m_uncomp_size || s.m_uncomp_size > limit) return false;
        data.resize(size_t(s.m_uncomp_size));
        return mz_zip_reader_extract_to_mem(&zip, i, data.data(), data.size(), 0);
    }
};
struct Sink {
    std::ofstream out;
    cane::Sha256 hash;
    cane::mods::resource::PngStream png;
    bool image = false;
    uint64_t count = 0, limit = 0;
    static size_t write(void* ctx, mz_uint64 offset, const void* data, size_t size) {
        auto& sink = *static_cast<Sink*>(ctx);
        if (offset != sink.count || size > sink.limit - sink.count) return 0;
        if (sink.image && !sink.png.feed(static_cast<const unsigned char*>(data), size)) return 0;
        if (sink.out.is_open() && !sink.out.write(static_cast<const char*>(data), size)) return 0;
        sink.hash.update(data, size);
        sink.count += size;
        return size;
    }
};

// Accept a single data pack. A resource pack can include an optional shader
// preset and material maps. Check their hashes but only install PS4 inputs.
inline bool archive(const fs::path& path, Entry& item, const fs::path& stage = {}) {
    Archive reader;
    if (!reader.open(path)) return false;
    auto& zip = reader.zip;
    std::string owner, preset, manifest, sums;
    std::map<std::string, std::string> files;
    uint64_t remaining = 4ull << 30;
    unsigned textures = 0, materials = 0;
    for (unsigned i = 0; i < zip.m_total_files; ++i) {
        mz_zip_archive_file_stat st;
        if (!mz_zip_reader_file_stat(&zip, i, &st) || !st.m_is_supported || st.m_is_encrypted ||
            st.m_uncomp_size > remaining || st.m_uncomp_size > (96u << 20)) return false;
        remaining -= st.m_uncomp_size;
        const unsigned mode = (st.m_external_attr >> 16) & 0170000;
        if (mode && mode != (st.m_is_directory ? 0040000u : 0100000u)) return false;
        std::string name(st.m_filename);
        if (mz_zip_reader_get_filename(&zip, i, nullptr, 0) != name.size() + 1 || name.size() > 240) return false;
        if (st.m_is_directory) continue; // Directory entries are never used as paths.
        if (name == "mod.json") {
            if (!manifest.empty() || !reader.read(i, 32768, manifest)) return false;
            continue;
        }
        if (name == "SHA256SUMS") {
            if (!sums.empty() || !reader.read(i, 8u << 20, sums)) return false;
            continue;
        }
        if (!st.m_uncomp_size || !files.emplace(name, "").second) return false;
        const auto sep = name.find('/');
        const auto next = name.find('/', sep + 1);
        if (sep == name.npos || next == name.npos) return false;
        const auto id = name.substr(sep + 1, next - sep - 1);
        if (!validName(id)) return false;
        auto leaf = name.substr(next + 1);
        fs::path target;
        Sink sink;
        if (name.substr(0, sep) == "ResourcePacks") {
            if (!owner.empty() && owner != id) return false;
            owner = id;
            if (leaf == "Materials.json") {
                if (st.m_uncomp_size > resource::rulesLimit) return false;
                if (!stage.empty()) target = stage / "Materials.json";
            } else {
                const bool texture = leaf.find("Textures/") == 0;
                if (!texture && leaf.find("Materials/") != 0) return false;
                leaf.erase(0, texture ? 9 : 10);
                if (!validName(leaf) || fs::path(leaf).extension() != ".png") return false;
                sink.image = true;
                if (texture) {
                    if (++textures > 32768) return false;
                    if (!stage.empty()) target = stage / "Textures" / leaf;
                } else {
                    if (++materials > 8192 || !resource::validName(fs::path(leaf).stem().string())) return false;
                    if (!stage.empty()) {
                        if (materials == 1 && !fs::create_directory(stage / "Materials")) return false;
                        target = stage / "Materials" / leaf;
                    }
                }
            }
        } else if (name.substr(0, sep) == "ShaderPacks" && leaf == "post.frag") {
            if (!preset.empty() || st.m_uncomp_size > (128u << 10)) return false;
            preset = id;
            if (!stage.empty() && item.shader) target = stage / leaf;
        } else return false;
        if (stage.empty()) continue;
        if (!target.empty()) {
            if (type(target) != fs::file_type::not_found) return false;
            sink.out.open(target, std::ios::binary);
            if (!sink.out) return false;
        }
        sink.limit = st.m_uncomp_size;
        if (!mz_zip_reader_extract_to_callback(&zip, i, Sink::write, &sink, 0) ||
            sink.count != sink.limit || (sink.image && !sink.png.complete())) return false;
        if (sink.out.is_open()) {
            sink.out.close();
            if (!sink.out) return false;
        }
        files[name] = sink.hash.hex();
    }
    const bool shader = owner.empty();
    if (shader ? preset.empty() : !textures) return false;
    const auto& id = shader ? preset : owner;
    if (!stage.empty() && (item.name != id || item.shader != shader)) return false;
    if (!manifest.empty() || !sums.empty()) {
        using Json = nlohmann::json;
        const auto doc = Json::parse(manifest, [](int depth, Json::parse_event_t, Json&) {
            if (depth > 6) throw std::invalid_argument("Pack manifest too deep");
            return true;
        }, false);
        if (!doc.is_object() || doc.at("format") != "safehouse-mod" || doc.at("format_version") != 1 ||
            doc.at("game") != "sly3" || doc.at("id") != id || !doc.contains("resource_pack")) return false;
        const auto& p = doc.at("resource_pack");
        if (p.at("format") != 1 || p.at("textures") != textures || p.at("materials") != materials ||
            p.at("preset") != preset || p.at("index_sha256") != cane::sha256Hex(sums.data(), sums.size())) return false;
        if (!stage.empty()) {
            std::string expected;
            for (const auto& pair : files) expected += pair.second + "  " + pair.first + "\n";
            if (expected != sums) return false;
        }
    }
    item = {id, shader, true, false, true, false, path, true};
    return true;
}

inline bool inspectArchive(const fs::path& path, Entry& item, const fs::path& stage = {}) {
    try {
        return archive(path, item, stage);
    } catch (const std::exception&) {
        return false;
    }
}

inline void scanArchives(const fs::path& dir) {
    if (!directory(dir)) return;
    std::error_code ec;
    unsigned count = 0, archives = 0;
    fs::directory_iterator it(dir, ec), end;
    for (; !ec && it != end && ++count <= 512 && archives < 16; it.increment(ec)) {
        const auto ext = it->path().extension();
        if (ext != ".sly3mod" && ext != ".zip") continue;
        ++archives;
        Entry item{};
        if (inspectArchive(it->path(), item)) list.push_back(item);
    }
}


inline void scan(bool shader, const std::string& choice, bool onlySelected, std::vector<Entry>& result) {
    auto add = [&](const fs::path& source, bool usb, bool builtin) {
        const auto parent = source / folder(shader);
        if (!directory(parent)) return;
        std::error_code ec;
        size_t seen = 0;
        fs::directory_iterator it(parent, ec), end;
        for (; !ec && it != end && ++seen <= 256; it.increment(ec)) {
            const auto& path = it->path();
            const bool active = !choice.empty() && choice == path.generic_string();
            if (onlySelected && !active) continue;
            const auto name = path.filename().string();
            if (!validName(name) || type(path) != fs::file_type::directory) continue;
            if (shader && type(path / "post.frag") != fs::file_type::regular) continue;
            const bool supported = check(path, shader, {}, !onlySelected, onlySelected);
            if (supported || shader)
                result.push_back({name, shader, usb, active && supported, supported, builtin, path});
        }
    };
    if (shader) add(app, false, true);
    add(internal, false, false);
    for (unsigned port = 0; port < 8; ++port) add(mounts / ("usb" + std::to_string(port)), true, false);
}
} // namespace detail

inline void refresh() {
    detail::list.clear();
    for (bool shader : {true, false}) detail::scan(shader, detail::saved(shader), false, detail::list);
    for (unsigned port = 0; port < 8; ++port) {
        const auto drive = detail::mounts / ("usb" + std::to_string(port));
        detail::scanArchives(drive);
        for (const auto& part : {"SafeHouse", "ShaderPacks", "ResourcePacks"}) detail::scanArchives(drive / part);
    }
}
inline const std::vector<Entry>& entries() { return detail::list; }
inline std::string selectedPath(bool shader) {
    const auto choice = detail::saved(shader);
    if (choice.empty()) return {};
    // Never open a path taken directly from a preference file.
    std::vector<Entry> selected;
    detail::scan(shader, choice, true, selected);
    return !selected.empty() && selected.front().active ? choice : std::string();
}
inline std::string disable(bool shader) { return detail::save(shader, {}); }
inline std::string select(size_t index, bool install) {
    if (index >= entries().size()) return "Refresh the pack list";
    auto item = entries()[index];
    if (item.archive && !install) return "Archives need installation";
    if (!item.supported || (!item.archive && !detail::check(item.root, item.shader, {}, install)))
        return "Pack missing or unsupported";
    if (!install) return detail::save(item.shader, item.root);
    if (!item.usb) return "Already on console";
    auto dest = detail::internal / detail::folder(item.shader) / item.name;
    auto stage = dest.parent_path() / ("." + item.name + ".partial");
    std::error_code ec;
    if (!detail::directory(dest.parent_path(), true)) return "Cannot access internal storage";
    if (detail::type(dest) != fs::file_type::not_found) return "Pack already installed";
    if (!fs::create_directory(stage, ec)) return "Cannot start installation";
    const bool ready = item.archive
        ? (item.shader || fs::create_directory(stage / "Textures", ec)) && detail::inspectArchive(item.root, item, stage)
        : detail::check(item.root, item.shader, stage);
    if (ready && detail::check(stage, item.shader, {}, false, true) &&
        detail::type(dest) == fs::file_type::not_found) {
        fs::rename(stage, dest, ec);
        if (!ec) return detail::save(item.shader, dest);
    }
    fs::remove_all(stage, ec);
    return "Install failed. Check USB and space";
}
} // namespace ps4packs
