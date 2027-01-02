#include "extract.h"
#include "storage.h"
#include "../install.h"

#include <algorithm>
#include <chrono>
#include <fstream>
#include <mutex>

namespace cane::ps4 {
namespace {
const fs::path home = "/data/SafeHouse/Sly3";
const fs::path destination = home / "game";

bool sameSource(const UsbDisc& disc) {
    const auto& file = disc.path;
    if (disc.source != DiscSource::Internal || !allowedDiscSource(disc)) return false;
    fs::path parent = file.root_path();
    for (const auto& part : file.parent_path().relative_path()) {
        parent /= part;
        if (!fs::is_directory(fs::symlink_status(parent))) return false;
    }
    return fs::is_regular_file(fs::symlink_status(file)) &&
           fs::file_size(file) == disc.size && fs::last_write_time(file) == disc.modified;
}

bool validLayout(const fs::path& stage, const DiscVariant& variant) {
    for (size_t i = 0; i < variant.systemFileCount; ++i) {
        const auto file = stage / variant.systemFiles[i];
        if (!fs::is_regular_file(fs::symlink_status(file)) || !fs::file_size(file)) return false;
    }
    const auto path = stage / "extraction_manifest.json";
    if (!fs::is_regular_file(fs::symlink_status(path))) return false;
    const auto doc = readJson(path);
    if (doc.at("game") != "sly3" || doc.at("format") != "sly3-files" ||
        doc.at("format_version") != SLY2_FILES_FORMAT || doc.at("executable") != variant.bootFile ||
        !doc.at("worlds").is_array() || doc.at("worlds").empty() ||
        !doc.at("files").is_array() || doc.at("files").empty()) return false;
    for (const auto& world : doc.at("worlds"))
        if (world.contains("path") && !fs::is_regular_file(safeAssetPath(stage, world.at("path").get<std::string>())))
            return false;
    return true;
}

// Keep the desktop installer's schema and per-file digests so its normal
// verification and region detection also work on a console installation.
bool inventory(const fs::path& stage, const DiscImageInstall& install, const DiscVariant& variant,
               const UsbDisc& disc, const CaneConvertProgress& progress) {
    std::vector<fs::path> paths;
    if (!progress(0, 0, "Listing files", "")) return false;
    for (const auto& entry : fs::recursive_directory_iterator(stage)) {
        const auto status = entry.symlink_status();
        if (fs::is_directory(status)) continue;
        if (!fs::is_regular_file(status)) throw std::runtime_error("Invalid extracted file");
        paths.push_back(entry.path());
        if (paths.size() % 256 == 0 && !progress(paths.size(), 0, "Listing files",
                                               entry.path().lexically_relative(stage).generic_string().c_str())) return false;
    }
    std::sort(paths.begin(), paths.end());
    json files = json::array();
    size_t done = 0;
    for (const auto& file : paths) {
        const auto name = file.lexically_relative(stage).generic_string();
        if (done % 100 == 0 && !progress(done, paths.size(), "Checking files", name.c_str())) return false;
        files.push_back({{"path", name}, {"size", fs::file_size(file)}, {"sha256", hashFile(file)}});
        ++done;
    }
    if (!progress(done, paths.size(), "Saving installation", "installation.json")) return false;
    json manifest = {{"schema", 1}, {"game", game(install.game).key}, {"asset_version", install.assetVersion},
                     {"extractor_version", "0.3.0"}, {"layout", "files"}, {"disc", variant.bootFile},
                     {"serial", variant.serial}, {"region", variant.region}, {"disc_sha1", variant.executableSha1},
                     {"iso_path", utf8(disc.path)}};
    manifest["files"] = std::move(files);
    writeJson(stage / "installation.json", manifest);
    return true;
}

struct Staging {
    fs::path path;
    bool created = false;
    ~Staging() {
        if (!created) return;
        std::error_code ec;
        fs::remove_all(path, ec);
    }
};
} // namespace

std::string extract(const UsbDisc& disc, const CaneConvertProgress& progress, bool spaceConfirmed) {
    static std::mutex installer;
    std::unique_lock<std::mutex> lock(installer, std::try_to_lock);
    if (!lock) return "Installation already running";
    try {
        if (!progress || !progress(0, 1, "Checking disc image", "")) return "cancelled";
        const auto* install = discImageInstall(GameId::Sly3);
        if (!install || disc.identity.game != GameId::Sly3 || disc.identity.kind != DiscIdentity::Kind::Supported)
            return "Select a supported Sly 3 ISO";
        if (!sameSource(disc)) return "ISO changed. Scan again";
        std::ifstream input(disc.path, std::ios::binary);
        const auto reader = discReader(input);
        const auto id = identifyDisc(reader);
        if (id.game != GameId::Sly3 || id.bootFile != disc.identity.bootFile)
            return "ISO changed. Scan again";
        const auto* variant = matchDiscImageVariant(*install, readIsoVolume(reader), reader, disc.size, id.bootFile);
        input.close();
        if (!variant) return "Damaged or unsupported Sly 3 ISO";

        fs::path parent = home.root_path();
        for (const auto& part : home.relative_path()) {
            parent /= part;
            const auto type = fs::symlink_status(parent).type();
            if (type == fs::file_type::directory) continue;
            if (type != fs::file_type::not_found || !fs::create_directory(parent)) return "Cannot access internal storage";
        }
        if (fs::symlink_status(destination).type() != fs::file_type::not_found) return "Game folder already exists";
        const auto space = availableSpace(home);
        const auto decision = spaceDecision(space, installNeedBytes(*variant), spaceConfirmed);
        if (decision == SpaceDecision::Insufficient) return "Not enough internal free space";
        if (decision == SpaceDecision::Confirm) return confirmSpace;
        if (!progress(0, 1, "Preparing internal storage", "")) return "cancelled";

        // Same filesystem as the final folder. Never claim or remove data
        // left by a different installation, even after an interrupted run.
        Staging stage{home / (".game-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()))};
        stage.created = fs::create_directory(stage.path);
        if (!stage.created) return "Cannot create staging folder";
        if (!sameSource(disc)) return "ISO changed. Scan again";
        const auto error = CaneConvertDisc(utf8(disc.path), utf8(stage.path), progress);
        if (!error.empty()) return error;
        if (!sameSource(disc)) return "ISO removed or changed";
        if (!validLayout(stage.path, *variant)) return "Incomplete converted game data";
        if (!inventory(stage.path, *install, *variant, disc, progress)) return "cancelled";
        if (fs::symlink_status(destination).type() != fs::file_type::not_found) return "Game folder already exists";
        fs::rename(stage.path, destination);
        stage.created = false;
        return {};
    } catch (const std::exception&) {
        return "Install failed. Check ISO and storage";
    }
}
} // namespace cane::ps4
