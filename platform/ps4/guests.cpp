#include "guests.h"
#include "../sha256.h"
#include <cstdio>
#include "../../launcher/editor/mod_guest.h"
#include <algorithm>
#include <filesystem>
#include <fstream>
#include <nlohmann/json.hpp>

namespace ps4guests {
namespace fs = std::filesystem;
namespace guest = cane::ui::modguest;
namespace {
const fs::path home = "/data/SafeHouse/Sly3";
const fs::path mods = home / "Mods";
using Review = std::shared_ptr<guest::Review>;
struct Source { fs::path path; Review review; };
std::vector<Entry> rows;
std::vector<Source> sources;
Review pending;
std::string reviewedRegion;

bool safeParents(const fs::path& path) {
    std::error_code ec;
    auto dir = path.root_path();
    for (const auto& part : path.parent_path().relative_path()) {
        dir /= part;
        if (!fs::is_directory(fs::symlink_status(dir, ec))) return false;
    }
    return true;
}

bool safeFile(const fs::path& path) {
    std::error_code ec;
    return safeParents(path) && fs::is_regular_file(fs::symlink_status(path, ec));
}

std::string region() {
    // The converter's sorted manifest may have a very large "files" array.
    // Parse incrementally, ignoring any nested region metadata.
    const auto path = home / "game/extraction_manifest.json";
    if (!safeFile(path)) return {};
    std::error_code ec;
    const auto modified = fs::last_write_time(path, ec);
    if (ec) return {};
    const auto size = fs::file_size(path, ec);
    if (ec) return {};
    // The library worker also checks this before each grant. Do not reparse
    // thousands of audio records every time the player changes one toggle.
    static fs::file_time_type stamp;
    static uintmax_t bytes = 0;
    static std::string cached;
    if (!cached.empty() && stamp == modified && size == bytes) return cached;
    cached.clear();
    std::ifstream in(path, std::ios::binary);
    if (!in) return {};
    bool key = false;
    struct Found { std::string value; };
    using Json = nlohmann::json;
    try {
        auto result = Json::parse(in, [&](int depth, Json::parse_event_t event, Json& value) {
            if (depth == 1 && event == Json::parse_event_t::key) key = value == "region";
            if (depth == 1 && key && event == Json::parse_event_t::value && value.is_string())
                throw Found{value.get<std::string>()};
            return depth < 1;
        }, false);
        (void)result;
    } catch (const Found& match) {
        if (match.value == "Europe" || match.value == "USA" || match.value == "Korea") {
            stamp = modified;
            bytes = size;
            cached = match.value;
            return cached;
        }
    }
    return {};
}

void add(const Review& r, bool active) {
    auto details = r->permissions;
    details.insert(details.begin(), r->id + " " + r->version);
    if (!r->levels.empty()) details.push_back("Replaces level files");
    rows.push_back({r->name, false, active, r->runsHere && !r->standalone, std::move(details)});
    sources.push_back({{}, r});
}

void scan(const fs::path& dir) {
    std::error_code ec;
    if (!fs::is_directory(fs::symlink_status(dir, ec))) return;
    size_t visited = 0;
    for (fs::directory_iterator it(dir, ec), end; !ec && it != end && ++visited <= 2048 && rows.size() < 256; it.increment(ec)) {
        const auto& file = it->path();
        if (!fs::is_regular_file(it->symlink_status(ec))) continue;
        std::string ext = file.extension().string();
        for (auto& ch : ext) if (ch >= 'A' && ch <= 'Z') ch += 'a' - 'A';
        if (ext != ".sly3mod") continue;
        rows.push_back({file.stem().string(), true, false, true, {}});
        sources.push_back({file, {}});
    }
}
}

void seedAstra() {
    // Only the pinned, immutable application sample is a default. Never grant
    // a USB import, restore a revoked grant or replace a user's own version.
    try {
        const auto marker = mods / ".samples/astra-jetpack-pro";
        const auto edition = region();
        if (edition != "Europe" && edition != "USA") return;
        if (!safeParents(mods)) return;
        for (const auto& dir : {mods, marker.parent_path()}) {
            if (fs::symlink_status(dir).type() == fs::file_type::not_found) fs::create_directory(dir);
            if (!fs::is_directory(fs::symlink_status(dir))) return;
        }
        if (fs::symlink_status(marker).type() != fs::file_type::not_found) return;
        const fs::path file = "/app0/Mods/astra-jetpack-pro.sly3mod";
        if (!safeFile(file) || fs::file_size(file) != 1282417) throw std::runtime_error("Missing Astra sample");
        std::ifstream input(file, std::ios::binary);
        std::vector<char> bytes(1282417);
        if (!input.read(bytes.data(), bytes.size()) ||
            cane::sha256Hex(bytes.data(), bytes.size()) !=
            "b634f3da7d1c6bf03996a3d2e35ba42dc2dbeba5d15d08f99926de0b6513fd49")
            throw std::runtime_error("Astra sample changed");
        auto review = guest::reviewArchive(file, mods, edition);
        if (review->id != "astra-jetpack-pro" || !review->runsHere || review->standalone) return;
        if (!review->replaces) guest::approve(mods, *review);
        std::ofstream(marker) << "PS4 bundled sample offered\n";
    } catch (const std::exception& e) {
        std::fprintf(stderr, "PS4 Astra installation: %.180s\n", e.what());
    }
}

void refresh() {
    rows.clear();
    sources.clear();
    const auto edition = region();
    if (edition != reviewedRegion) pending.reset();
    reviewedRegion = edition;
    if (edition.empty()) return;
    if (pending) add(pending, false);
    std::error_code ec;
    if (safeParents(mods) && fs::is_directory(fs::symlink_status(mods, ec))) {
        for (const auto& [id, state] : guest::list(mods, edition)) {
            if (pending && pending->id == id) continue;
            if (state.digest.empty()) continue;
            try {
                auto review = guest::reviewInstalled(mods, id, edition);
                if (state.digest == review->digest) add(review, state.approved);
            }
            catch (const std::exception&) { /* invalid packages never receive a grant */ }
        }
    }
    for (unsigned port=0; port<8; ++port) {
        const fs::path drive = "/mnt/usb" + std::to_string(port);
        if (!fs::is_directory(fs::symlink_status(drive, ec))) continue;
        scan(drive / "Mods");
        scan(drive);
    }
}
const std::vector<Entry>& entries() { return rows; }

std::string install(size_t index) {
    if (index >= sources.size() || !rows[index].usb) return "Rescan USB";
    try {
        if (!safeFile(sources[index].path)) return "USB changed. Rescan USB";
        const auto edition = region();
        if (edition.empty() || edition != reviewedRegion) return "Rescan USB";
        const auto type = fs::symlink_status(mods).type();
        if (type != fs::file_type::not_found && type != fs::file_type::directory) return "Invalid Mods folder";
        auto r = guest::reviewArchive(sources[index].path, mods, edition);
        if (!r->runsHere || r->standalone) return "Unsupported game or region";
        if (r->replaces) return "Already installed";
        // Keep this exact staged review, without a grant, until confirmed.
        pending = std::move(r);
        return {};
    } catch (const std::exception& e) { return e.what(); }
}

std::string setEnabled(size_t index, bool enabled) {
    if (index >= sources.size() || !sources[index].review) return "Review mod again";
    const auto& r = sources[index].review;
    try {
        if (reviewedRegion.empty() || region() != reviewedRegion || !safeParents(mods) ||
            !fs::is_directory(fs::symlink_status(mods))) return "Review mod again";
        if (enabled) {
            if (!rows[index].supported || rows[index].active) return "Review mod again";
            guest::approve(mods, *r);
            if (pending == r) pending.reset();
        } else {
            if (!rows[index].active) return "Review mod again";
            guest::disable(mods, r->id);
        }
        return {};
    } catch (const std::exception& e) { return e.what(); }
}
}
