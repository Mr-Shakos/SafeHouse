// Synthetic files only, no game data or console volumes.
#include "ps4/packs.h"
#include <cassert>
#include <chrono>
#include <iostream>

namespace fs = std::filesystem;
namespace ps4packs {
bool supportedShader(const std::string& path) {
    std::ifstream in(path);
    std::string line;
    return bool(std::getline(in, line)) && line == "compiled";
}
}
static void put(const fs::path& path, const std::string& data) {
    fs::create_directories(path.parent_path());
    std::ofstream out(path, std::ios::binary);
    out.write(data.data(), data.size());
    out.close();
    assert(out);
}

static void packZip(const fs::path& path, const std::map<std::string,std::string>& files) {
    mz_zip_archive zip{};
    assert(mz_zip_writer_init_file(&zip, path.string().c_str(), 0));
    for (const auto& file : files)
        assert(mz_zip_writer_add_mem(&zip, file.first.c_str(), file.second.data(),
                                    file.second.size(), MZ_DEFAULT_COMPRESSION));
    assert(mz_zip_writer_finalize_archive(&zip));
    assert(mz_zip_writer_end(&zip));
}

int main() {
    namespace p = ps4packs;
    const auto base = fs::temp_directory_path() /
        ("safehouse-packs-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
    if (!fs::create_directory(base)) return 1;
    struct Cleanup { fs::path root; ~Cleanup() { std::error_code ec; fs::remove_all(root, ec); } } cleanup{base};
    p::detail::mounts = base / "mnt";
    p::detail::internal = base / "data/SafeHouse/Sly3";
    p::detail::app = base / "app0";
    const auto builtin = p::detail::app / "ShaderPacks/laguna-dorata";
    const auto usb = p::detail::mounts / "usb0";
    const auto shader = usb / "ShaderPacks/Laguna Storm";
    const auto pack = p::detail::mounts / "usb7/ResourcePacks/World Real";
    const auto dest = p::detail::internal / "ResourcePacks/World Real";
    const auto tex = "Textures/128x64_0123456789abcdef.png";
    put(builtin / "post.frag", "compiled");
    put(shader / "post.frag", "compiled");
    put(usb / "ShaderPacks/Unsupported/post.frag", "unknown");
    put(usb / "ResourcePacks/Bad/Textures.pak", "bad");
    put(pack / tex, std::string(500000, 'a'));
    put(pack / "script.wasm", "untrusted");
    const auto pak = usb / "ResourcePacks/Native";
    fs::create_directories(pak);
    cane::TexturePakWriter writer;
    assert(writer.Open(pak / "Textures.pak"));
    assert(writer.Add("128x64_abcdef0123456789.png", "sample", 6));
    assert(writer.Close());
    std::error_code ec;
    fs::create_directory_symlink(pack, usb / "ResourcePacks/Linked", ec);
    p::refresh();
    assert(p::entries().size() == 5);
    assert(p::selectedPath(true) == builtin.generic_string());
    assert(p::disable(true).empty());
    p::refresh();
    assert(p::selectedPath(true).empty());
    auto index = [&](const fs::path& path) {
        size_t i = 0;
        for (auto& e : p::entries()) {
            if (e.root == path) return i;
            ++i;
        }
        return i;
    };
    assert(!p::select(index(usb / "ShaderPacks/Unsupported"), false).empty());
    assert(p::select(index(builtin), false).empty());
    assert(p::selectedPath(true) == builtin.generic_string());
    assert(p::select(index(shader), false).empty());
    assert(p::selectedPath(true) == shader.generic_string());
    assert(p::select(index(pak), false).empty());
    assert(p::selectedPath(false) == pak.generic_string());
    assert(p::select(index(pack), true).empty());
    assert(p::selectedPath(false) == dest.generic_string());
    assert(!fs::exists(dest / "script.wasm") && fs::file_size(dest / tex) == 500000);
    put(pack / tex, "other");
    assert(!p::select(index(pack), true).empty() && fs::file_size(dest / tex) == 500000);
    fs::rename(usb, base / "removed");
    assert(!p::select(index(shader), true).empty() && p::selectedPath(true).empty());
    p::refresh();
    assert(p::entries()[index(dest)].active);
    assert(p::disable(false).empty() && p::selectedPath(false).empty() && fs::exists(dest / tex));
    put(p::detail::preference(false), (base / "removed/ResourcePacks/Native").generic_string());
    assert(p::selectedPath(false).empty());
    const auto drive = p::detail::mounts / "usb2";
    fs::create_directories(drive / "SafeHouse");
    const auto standalone = drive / "shader.sly3mod";
    const auto resource = drive / "SafeHouse/art.sly3mod";
    packZip(standalone, {{"ShaderPacks/Golden/post.frag", "compiled"}});
    packZip(drive / "escape.sly3mod", {{"ShaderPacks/../post.frag", "compiled"}});
    packZip(drive / "code.sly3mod", {{"ShaderPacks/Test/post.frag", "compiled"}, {"entry.wasm", "untrusted"}});
    packZip(drive / "other.zip", {{"ShaderPacks/Unknown/post.frag", "uncompiled"}});
    unsigned char rgba[] = {50, 180, 90, 255};
    size_t bytes = 0;
    auto* data = tdefl_write_image_to_png_file_in_memory(rgba, 1, 1, 4, &bytes);
    assert(data);
    std::string png(static_cast<char*>(data), bytes);
    mz_free(data);
    std::string key = std::string("ResourcePacks/art/") + tex;
    const auto sums = cane::sha256Hex(png.data(), png.size()) + "  " + key + "\n";
    nlohmann::json doc = {{"format","safehouse-mod"},{"format_version",1},{"id","art"},{"game","sly3"},
        {"resource_pack",{{"format",1},{"textures",1},{"materials",0},{"preset",""},
                          {"index_sha256",cane::sha256Hex(sums.data(), sums.size())}}}};
    packZip(resource, {{key, png}, {"mod.json",doc.dump()}, {"SHA256SUMS",sums}});
    p::refresh();
    assert(index(drive / "escape.sly3mod") == p::entries().size());
    assert(index(drive / "code.sly3mod") == p::entries().size());
    assert(!p::select(index(drive / "other.zip"), true).empty());
    assert(p::entries().at(index(standalone)).archive);
    assert(!p::select(index(standalone), false).empty());
    assert(p::select(index(standalone), true).empty());
    assert(p::selectedPath(true) == (p::detail::internal / "ShaderPacks/Golden").generic_string());
    const auto installed = p::detail::internal / "ResourcePacks/art";
    packZip(resource, {{key, png}, {"mod.json",doc.dump()}, {"SHA256SUMS",sums + "bad"}});
    assert(!p::select(index(resource), true).empty() && !fs::exists(installed));
    packZip(resource, {{key, "bad PNG"}});
    assert(!p::select(index(resource), true).empty() && !fs::exists(installed));
    packZip(resource, {{key, png}, {"mod.json",doc.dump()}, {"SHA256SUMS",sums}});
    assert(p::select(index(resource), true).empty());
    assert(p::selectedPath(false) == installed.generic_string() && fs::file_size(installed / tex) == bytes);
    // Both import paths retain material maps. Each quadrant is a 4x
    // replacement for the 1x1 source and the upper right holds height.
    unsigned char pixels[8 * 8 * 4]{};
    data = tdefl_write_image_to_png_file_in_memory(pixels, 8, 8, 4, &bytes);
    assert(data);
    std::string atlas(static_cast<char*>(data), bytes);
    mz_free(data);
    const std::string diffuse = "Textures/1x1_0123456789abcdef.png";
    const std::string surface = "Materials/stone.png";
    const std::string rules = R"({"format":1,"applyToReplacements":true,"materials":{"1x1_0123456789abcdef.png":{"atlas":"stone","palettePair":true,"tileAxes":"x","heightScale":0.1}}})";
    const std::string unsafe = R"({"format":1,"materials":{"1x1_0123456789abcdef.png":{"atlas":"../stone"}}})";
    const auto loose = drive / "ResourcePacks/Canal";
    put(loose / diffuse, png);
    put(loose / surface, atlas);
    put(loose / "Materials.json", unsafe);
    p::refresh();
    assert(!p::select(index(loose), false).empty());
    put(loose / "Materials.json", rules);
    put(loose / surface, atlas.substr(0, atlas.size() - 3));
    assert(!p::select(index(loose), true).empty());
    put(loose / surface, atlas);
    assert(p::select(index(loose), false).empty() && p::selectedPath(false) == loose.generic_string());
    assert(p::select(index(loose), true).empty());
    const auto local = p::detail::internal / "ResourcePacks/Canal";
    assert(slyforge::packs::read(local / surface, 4096) == atlas);
    assert(slyforge::packs::read(local / "Materials.json", 4096) == rules);
    const auto packed = drive / "walls.sly3mod";
    const std::string prefix = "ResourcePacks/walls/";
    const auto out = p::detail::internal / "ResourcePacks/walls";
    auto build = [&](const std::string& config, const std::string& img) {
        std::map<std::string,std::string> files = {{prefix + diffuse, png}, {prefix + surface, img},
            {prefix + "Materials.json", config}, {"ShaderPacks/evening/post.frag", "unsupported"}};
        std::string indexText;
        for (const auto& [name, content] : files)
            indexText += cane::sha256Hex(content.data(), content.size()) + "  " + name + "\n";
        doc["id"] = "walls";
        doc["resource_pack"]["materials"] = 1;
        doc["resource_pack"]["preset"] = "evening";
        doc["resource_pack"]["index_sha256"] = cane::sha256Hex(indexText.data(), indexText.size());
        files.emplace("mod.json", doc.dump());
        files.emplace("SHA256SUMS", indexText);
        packZip(packed, files);
    };
    build(unsafe, atlas);
    p::refresh();
    assert(!p::select(index(packed), true).empty() && !fs::exists(out));
    build(rules, png);
    assert(!p::select(index(packed), true).empty() && !fs::exists(out));
    build(rules, atlas);
    assert(p::select(index(packed), true).empty());
    assert(slyforge::packs::read(out / surface, 4096) == atlas);
    assert(slyforge::packs::read(out / "Materials.json", 4096) == rules);
    assert(!fs::exists(p::detail::internal / "ShaderPacks/evening"));
    assert(p::selectedPath(true) == (p::detail::internal / "ShaderPacks/Golden").generic_string());
    fs::remove(out / surface);
    assert(p::selectedPath(false).empty());
    std::cout << "PS4 pack tests passed\n";
}
