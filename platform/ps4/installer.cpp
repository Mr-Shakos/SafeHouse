#include "installer.h"
#include "extract.h"
#include "usb_discs.h"
#include "../install.h"
#include "../../Sly3-Release/ps4_options.h"
#include "gl_vulkan.h"
#include <GLFW/glfw3.h>
#include <chrono>
#include <cstdio>
#include <future>
#include <mutex>
#include <stdexcept>
#include <thread>

// Keep stb private to this translation unit. Only the embedded launcher font
// is parsed, never a font or artwork from removable media.
#define STBTT_STATIC
#include "usb_panel.h"
#include "probe_font.h"
#include "installer_art.h"

namespace cane::ps4 {
bool directLaunch() {
    std::ifstream in(userDirectory() / "direct-launch.ini");
    std::string line;
    return std::getline(in, line) && line == "DirectLaunch=1";
}

bool setDirectLaunch(bool enabled) {
    const auto temp = userDirectory() / ".direct-launch.tmp";
    std::ofstream out(temp);
    out << "DirectLaunch=" << (enabled ? 1 : 0) << '\n';
    out.close();
    if (out && atomicReplace(temp, userDirectory() / "direct-launch.ini")) return true;
    std::error_code ec;
    fs::remove(temp, ec);
    return false;
}

namespace {
using Clock = std::chrono::steady_clock;
enum class Mode { Scan, Choose, Install, Home };
struct ScanResult {
    UsbScanReport report;
    std::vector<UsbDisc> discs;
};
struct InstallStatus {
    std::string stage, file;
    size_t done = 0, total = 0;
    Clock::time_point started = Clock::now(), phaseStart = started;
};
struct Progress {
    std::mutex lock;
    InstallStatus status;
    std::atomic<bool> stop{false};
    bool update(size_t done, size_t total, const char* stage, const char* file) {
        std::lock_guard<std::mutex> guard(lock);
        const char* label = stage ? stage : "";
        if (status.stage != label) status.phaseStart = Clock::now();
        status.stage = label;
        status.file = file ? file : "";
        status.done = done;
        status.total = total;
        return !stop.load();
    }
    InstallStatus snapshot() {
        std::lock_guard<std::mutex> guard(lock);
        return status;
    }
};

struct Browser : probe::Panel {
    static constexpr uint32_t blue = 0xffebb467, line = 0xff543720;
    void logo(const ps4art::Image& image, int x, int y, int w, int h, int opacity = 255) {
        const float scale = std::min(float(w) / image.width, float(h) / image.height);
        const int dw = int(image.width * scale), dh = int(image.height * scale);
        x += (w - dw) / 2;
        y += (h - dh) / 2;
        for (int j = 0; j < dh; ++j) {
            for (int i = 0; i < dw; ++i) {
                const auto* src = image.rgba + 4 * (j * image.height / dh * image.width + i * image.width / dw);
                const int alpha = src[3] * opacity / 255;
                auto& dst = pixels[(j + y) * width + x + i];
                uint32_t mixed = 0xff000000;
                for (int k = 0; k < 3; ++k)
                    mixed |= ((src[k] * alpha + ((dst >> (8*k)) & 255) * (255-alpha)) / 255) << (8*k);
                dst = mixed;
            }
        }
    }
    void rounded(int left, int top, int w, int h, uint32_t color) {
        box(left, top + 5, w, h - 10, color);
        constexpr int edges[] = {5, 3, 2, 1, 1};
        for (int i = 0; i < 5; ++i) {
            box(left + edges[i], top + i, w - edges[i]*2, 1, color);
            box(left + edges[i], top + h-1-i, w - edges[i]*2, 1, color);
        }
    }
    void backdrop() {
        box(0, 0, width, height, 0xff100906);
        for (int y = 0; y < 632; ++y) {
            const float dy = (y - 188) / 285.f;
            const float tint = 1.f - float(y) / 632;
            for (int x = 222; x < width; ++x) {
                const float dx = (x - 747) / 475.f;
                const float halo = std::max(0.f, 1.f - dx*dx - dy*dy);
                const float glow = halo * halo;
                pixels[y * width + x] = 0xff000000u | unsigned(8 + 8*tint + 31*glow) |
                    (unsigned(12 + 28*tint + 75*glow) << 8) | (unsigned(24 + 14*tint + 52*glow) << 16);
            }
        }
        logo(ps4art::safehouse, 38, 48, 47, 49);
        text(90, 81, 25, white, "SafeHouse");
        text(50, 153, 20, muted, "GAMES");
        logo(ps4art::sly1, 45, 176, 113, 81, 110);
        logo(ps4art::sly2, 45, 278, 113, 81, 110);
        for (int y : {212, 314}) {
            box(173, y - 6, 12, 12, muted);
            box(175, y - 4, 8, 8, 0xff100906);
            box(171, y + 1, 16, 11, muted);
        }
        rounded(21, 378, 187, 111, 0xff342216);
        box(21, 393, 5, 81, gold);
        logo(ps4art::sly3, 42, 384, 141, 98);
        box(0, 632, width, 88, 0xff22170e);
    }
    // Measure instead of counting glyphs. Wide filenames should never overlap
    // the disc ID, even at the edge of the TV safe area.
    size_t fitting(int size, int span, const std::string& s) {
        const float scale = stbtt_ScaleForPixelHeight(&font, float(size));
        float widthPx = 0;
        for (size_t i = 0; i < s.size(); ++i) {
            unsigned char c = s[i];
            if (c < 32 || c > 126) c = '?';
            int advance, lsb;
            stbtt_GetCodepointHMetrics(&font, c, &advance, &lsb);
            widthPx += advance * scale;
            if (widthPx > span - size) return i;
        }
        return s.size();
    }
    void fit(int x, int y, int size, int span, uint32_t color, std::string s) {
        const auto limit = fitting(size, span, s);
        if (limit < s.size()) { s.resize(limit); s += "..."; }
        text(x, y, size, color, s);
    }
    void message(int y, int size, uint32_t color, const std::string& s) {
        const auto limit = fitting(size, 1050, s);
        if (limit == s.size()) { text(112, y, size, color, s); return; }
        auto split = s.rfind(' ', limit);
        if (split == std::string::npos || split < limit / 2) split = limit;
        text(112, y, size, color, s.substr(0, split));
        fit(112, y + size + 4, size, 1050, color, s.substr(split + (s[split] == ' ')));
    }

    static std::string number(size_t value) {
        auto str = std::to_string(value);
        for (size_t i = str.size(); i > 3; i -= 3) str.insert(i - 3, 1, ',');
        return str;
    }
    void installation(const UsbDisc& disc, const InstallStatus& s, bool stopping) {
        const bool worlds = s.stage == "Reading the worlds";
        const bool unpack = s.stage == "Converting the files";
        const bool index = s.stage == "Writing file index";
        const bool listing = s.stage == "Listing files";
        const bool verify = s.stage == "Checking files";
        const bool saving = s.stage == "Saving installation";
        const int phase = saving ? 4 : (verify || listing) ? 3 : (unpack || index) ? 2 : worlds ? 1 : 0;
        const auto now = Clock::now();
        const auto seconds = std::chrono::duration_cast<std::chrono::seconds>(now - s.started).count();
        const auto phaseSeconds = std::chrono::duration_cast<std::chrono::seconds>(now - s.phaseStart).count();
        char timer[56];
        std::snprintf(timer, sizeof(timer), "Elapsed    %02lld:%02lld:%02lld",
                      (long long)(seconds/3600), (long long)(seconds/60%60), (long long)(seconds%60));
        text(76, 182, 46, white, stopping ? "Stopping installation..." : "Installing Sly 3");
        text(945, 177, 27, muted, timer);
        const auto source = "Internal storage";
        fit(78, 223, 25, 1124, muted, std::string(source) + "     /     " + disc.identity.bootFile +
            "     /     " + disc.path.filename().string());
        constexpr const char* steps[] = {"Disc", "Worlds", "Unpack", "Verify", "Finish"};
        constexpr uint32_t green = 0xff99ec6b;
        for (int i = 0; i < 5; ++i) {
            const int x = 76 + i * 228;
            const auto ink = i == phase ? gold : i < phase ? green : muted;
            text(x, 281, 25, ink, std::to_string(i + 1) + "   " + steps[i]);
            box(x, 297, 216, 5, i <= phase ? ink : line);
        }
        rounded(76, 326, 1128, 226, 0xff352113);
        const std::string title = worlds ? "Reading worlds" : unpack ? "Unpacking game files" :
            listing ? "Finding extracted files" : verify ? "Verifying extracted files" :
            s.stage.empty() ? "Checking disc image" : s.stage;
        fit(108, 382, 37, 855, white, title);
        const bool measured = s.total && (unpack || verify || worlds);
        box(108, 406, 1064, 17, line);
        if (measured) {
            const auto done = std::min(s.done, s.total);
            const int tenths = int(1000ull * done / s.total);
            text(1042, 382, 35, gold, done && !tenths ? "<0.1%" :
                 std::to_string(tenths/10) + "." + std::to_string(tenths%10) + "%");
            if (done) box(108, 406, std::max(1, int(1064ull * done / s.total)), 17, gold);
            text(108, 466, 27, white, number(done) + " / " + number(s.total) +
                 (worlds ? " worlds" : unpack ? " resources" : " files"));
            if (unpack) {
                const auto output = CaneConversionOutput();
                auto stats = number(output.files) + " files written   /   " + number(output.bytes / 1000000) + " MB";
                if (phaseSeconds >= 2 && output.files >= uint64_t(phaseSeconds))
                    stats += "   /   " + number(output.files / phaseSeconds) + " files/s avg.";
                fit(535, 466, 24, 635, muted, stats);
            } else if (verify && phaseSeconds >= 2 && done >= size_t(phaseSeconds))
                fit(915, 466, 24, 259, muted, number(done / phaseSeconds) + " files/s avg.");
        } else {
            const auto tick = std::chrono::duration_cast<std::chrono::milliseconds>(now - s.phaseStart).count()/10;
            box(108 + int(900 - std::abs(int(tick % 1800) - 900)), 406, 164, 17, gold);
            text(108, 466, 26, muted, listing ? number(s.done) + " files found" :
                 saving ? number(s.done) + " files verified" : "Working...");
        }
        auto path = s.file;
        if (path.empty()) path = disc.path.filename().string();
        if (fitting(25, 1064, path) < path.size()) {
            const auto count = fitting(25, 1024, std::string(path.rbegin(), path.rend()));
            path = "..." + path.substr(path.size() - count);
        }
        text(108, 516, 25, blue, path);
        text(78, 593, 25, muted, "Leave the ISO in place until setup finishes.");
    }
    void heading(const char* section) {
        box(0, 0, width, height, ink);
        logo(ps4art::safehouse, 76, 43, 58, 60);
        text(147, 90, 43, white, "Sly 3 SafeHouse");
        text(1024, 87, 22, muted, section);
        box(76, 115, 1128, 1, line);
    }
    void drawScreen(Mode mode, bool connected, const std::vector<UsbDisc>& list,
                    size_t selected, const std::string& error, Progress& progress, const UsbScanReport& report) {
        heading("PS4    /    SETUP");
        if (mode == Mode::Install) {
            installation(list[selected], progress.snapshot(), progress.stop.load());
        } else if (mode == Mode::Scan) {
            text(76, 223, 50, white, "Looking for Sly 3...");
            text(78, 280, 28, muted, internalIsoDir);
        } else if (list.empty()) {
            const bool failed = !error.empty();
            fit(76, 202, 48, 1128, white, failed ? "ISO scan failed" : report.heading());
            rounded(76, 246, 1128, 228, 0xff352113);
            box(76, 263, 6, 194, failed ? 0xff86a4ff : gold);
            message(307, 28, white, failed ? error : report.detail());
            message(395, 26, blue, failed ? "Press Triangle to try again." : report.hint());
            if (!failed) message(536, 25, muted, report.summary());
        } else {
            text(76, 175, 43, white, "Install from internal storage");
            text(1010, 173, 25, muted, std::to_string(selected + 1) + " / " + std::to_string(list.size()));
            const size_t top = selected / rows * rows;
            for (size_t i = top; i < std::min(list.size(), top + rows); ++i) {
                const int y = 198 + 70 * int(i - top);
                const auto& disc = list[i];
                const bool on = i == selected;
                box(76, y, 1128, 64, on ? 0xff5d3921 : 0xff352113);
                if (on) box(76, y, 6, 64, gold);
                const auto& id = disc.identity;
                const auto region = id.label.substr(id.label.rfind('(') + 1);
                fit(101, y + 28, 27, 865, white, disc.path.filename().string());
                fit(101, y + 52, 20, 865, muted, disc.path.parent_path().generic_string() + "   /   " + id.bootFile);
                fit(1008, y + 41, 28, 180, on ? gold : white, region.substr(0, region.find_first_of(" )")));
            }
        }
        if (mode == Mode::Choose && !list.empty()) {
            if (error == "cancelled") text(78, 588, 25, muted, "Installation cancelled.");
            else if (error == confirmSpace) fit(78, 588, 25, 1124, gold, error);
            else if (!error.empty()) fit(78, 588, 25, 1124, 0xff86a4ff, "Installation failed - " + error);
            else text(78, 588, 25, muted, "Installs to internal storage. Your ISO stays unchanged.");
        }
        box(76, 615, 1128, 1, line);
        if (!connected) text(78, 661, 27, muted, "Waiting for a controller...");
        else if (mode == Mode::Install)
            text(78, 661, 27, gold, progress.stop ? "Please wait..." : "Circle   Cancel");
        else {
            if (mode == Mode::Choose) {
                if (!list.empty()) {
                    if (error == confirmSpace) text(78, 661, 24, gold, "Square   Confirm");
                    else text(78, 661, 27, gold, "X   Install");
                    text(311, 661, 27, white, "Up / Down   Select");
                }
                text(list.empty() ? 78 : 682, 661, 27, list.empty() ? gold : white, "Triangle   Rescan");
            }
            text(1038, 661, 27, white, "Circle   Back");
        }
    }
};

struct Home {
    static constexpr const char* tabs[] = {"Play Sly 3", "Mods", "Shaders", "Resource packs", "Settings"};
    static constexpr size_t settings = 4;
    bool installed;
    size_t tab = 0, pos = 0;
    bool inside = false;
    bool debug = debugMode(), direct = directLaunch();
    std::string notice;
    ps4options::Wheel wheel;
    std::atomic<bool> cancelCheck{false};
    std::atomic<int> checkedPercent{0};
    // Destroy the future before either atomic it captures.
    std::future<std::string> checking;

    void verify() {
        notice.clear();
        checkedPercent = 0;
        cancelCheck = false;
        try {
            checking = std::async(std::launch::async, [this, root = userDirectory() / "game"]() -> std::string {
                std::error_code ec;
                if (!fs::is_regular_file(root / "installation.json", ec))
                    return "Cannot verify files. The installation inventory is missing.";
                try {
                    verifyInstallation(root, [this](size_t done, size_t total, const std::string&) {
                        if (total) checkedPercent = int(100.0 * std::min(done, total) / total);
                    }, [this] { return cancelCheck.load(); });
                    return "All installed game files verified.";
                } catch (const std::exception& e) {
                    if (cancelCheck) return "Verification cancelled.";
                    return std::string("Check failed. ") + e.what();
                }
            });
        } catch (...) { notice = "Could not start verification."; }
    }

    bool pollCheck() {
        if (checking.wait_for(std::chrono::milliseconds(0)) != std::future_status::ready) return false;
        try { notice = checking.get(); }
        catch (...) { notice = "Could not finish verification."; }
        return true;
    }

    size_t count() const {
        if (!inside) return std::size(tabs);
        return tab == settings ? (installed ? 3 : 2) : wheel.rows().size();
    }
    void step(int delta) {
        size_t& item = inside ? pos : tab;
        const auto size = count();
        if (!inside && !installed) {
            tab = tab == settings ? 0 : settings;
        }
        else item = (item + (delta < 0 ? size - 1 : 1)) % size;
        notice.clear();
        wheel.clearNote();
    }
    bool select() {
        if (!inside) {
            if (!tab) return true;
            if (!installed && tab != settings) return false;
            if (tab != settings)
                wheel.open(tab == 1 ? ps4options::Page::Mods : tab == 2 ? ps4options::Page::Shaders :
                           ps4options::Page::Resources, false, false);
            inside = true;
            pos = 0;
        } else if (tab == settings) {
            if (pos == 2 && installed) { verify(); return false; }
            bool& value = pos == 0 ? debug : direct;
            if (pos == 0 ? saveDebugMode(!value) : setDirectLaunch(!value)) {
                value = !value;
                notice.clear();
            } else notice = "Could not save setting";
        } else if (wheel.select(pos, false)) pos = 0;
        return false;
    }
    void back() {
        notice.clear();
        if (wheel.reviewing()) { wheel.select(pos, true); pos = 0; }
        else inside = false;
    }
    void draw(Browser& v, bool connected) const {
        v.backdrop();
        constexpr const char* descriptions[][3] = {
            {"Sly 3: Honor Among Thieves", "Assemble the crew and unlock the Cooper Vault.", "Installed on this PS4"},
            {"Mods", "Review permissions before enabling a mod.", "Connect a USB drive with a Mods folder."},
            {"Shaders", "Choose a built-in shader or a compatible pack.", "Look for ShaderPacks on your USB drive."},
            {"Resource packs", "Use a pack from USB or install it on this PS4.", "Look for ResourcePacks on your USB drive."},
            {"Settings", "Enable the debug menu or skip this screen.", "Change either option again while playing."}
        };
        if (!inside) {
            v.logo(ps4art::sly3, 489, 40, 514, 307);
            v.rounded(273, 409, 174, 37, 0xff292213);
            v.rounded(288, 422, 11, 11, installed ? 0xff99ec6b : v.gold);
            v.text(310, 434, 21, installed ? 0xffb0ef9b : v.gold, installed ? "Ready to play" : "Setup required");
            std::error_code ec;
            const auto root = userDirectory() / "game";
            const char* region = fs::is_regular_file(root / "SCES_534.09", ec) ? "Europe" :
                                 fs::is_regular_file(root / "SCUS_974.64", ec) ? "USA" : "PS4";
            v.rounded(459, 409, 110, 37, 0xff2b1d12);
            v.text(480, 434, 21, v.muted, installed ? region : "PS4");
            if (!installed && !tab) {
                v.fit(273, 503, 41, 570, v.white, descriptions[0][0]);
                v.text(273, 545, 25, v.muted, "Put your Sly 3 PS2 ISO in this folder");
                v.text(273, 579, 23, v.gold, internalIsoDir);
            } else {
                v.fit(273, 503, 41, 570, v.white, descriptions[tab][0]);
                v.fit(273, 545, 25, 571, v.muted, descriptions[tab][1]);
                v.fit(273, 579, 23, 571, v.muted, descriptions[tab][2]);
            }
            for (size_t i = 0; i < std::size(tabs); ++i) {
                const int y = i ? 405 + 52 * (int(i) - 1) : 333;
                const bool on = tab == i;
                const int h = i ? 44 : 60;
                if (on) v.rounded(869, y - 3, 337, h + 6, v.blue);
                v.rounded(872, y, 331, h, !i ? 0xff47d5ff : (on ? 0xff50351b : 0xff2d1d10));
                if (!i && !installed) {
                    v.fit(894, y + 38, 25, 287, v.ink, "Install from internal storage");
                } else if (!i) {
                    for (int j = -9; j <= 9; ++j) v.box(990, y + 30 + j, 15 - std::abs(j)*3/2, 1, v.ink);
                    v.text(1017, y + 39, 29, v.ink, "Play");
                } else if (!installed && i != settings) {
                    v.text(900, y + 30, 25, 0xff887565, tabs[i]);
                } else {
                    v.text(900, y + 30, 25, v.white, tabs[i]);
                    v.text(1164, y + 30, 24, v.muted, ">");
                }
            }
        } else {
            v.text(270, 99, 32, v.white, "Sly 3");
            v.logo(ps4art::sly3, 248, 238, 168, 137);
            v.rounded(441, 160, 763, 410, 0xff302012);
            const size_t top = pos / 6 * 6;
            v.text(476, 204, 29, v.blue, wheel.reviewing() ? "Review permissions" : tabs[tab]);
            v.text(1025, 204, 24, v.muted, std::to_string(pos + 1) + " / " + std::to_string(count()));
            for (size_t i = top; i < std::min(count(), top + 6); ++i) {
                const int y = 222 + int(i - top) * 47;
                if (pos == i) v.box(466, y, 713, 44, 0xff5d3921);
                const auto label = tab != settings ? wheel.label(i) : i == 2 ? std::string("Verify files") :
                    std::string(i ? "Direct to Sly 3" : "Debug menu") + ((i ? direct : debug) ? "      On" : "      Off");
                v.fit(481, y + 32, 29, 680, pos == i ? v.gold : v.white, label);
            }
            if (checking.valid()) {
                const int pct = checkedPercent.load();
                v.text(480, 422, 26, v.white, cancelCheck ? "Stopping..." : "Checking files   " + std::to_string(pct) + "%");
                v.box(480, 451, 680, 10, v.line);
                if (pct > 0) v.box(480, 451, 680 * pct / 100, 10, v.gold);
            }
            const auto hint = tab == settings ? (pos == 2 ? "Check installed game files without changing them." :
                                  pos ? "Turn off in game via Options to show this launcher again." :
                                  "In game, hold R1 and click the touchpad.") :
                              wheel.busy() ? "Keep the USB drive connected." :
                              wheel.reviewing() ? "Only enable mods you trust." :
                              tab == 1 ? "Open a USB mod, review permissions and approve to install." :
                                         "USB plays from the drive. Install copies to this PS4.";
            v.fit(480, 546, 24, 690, v.muted, notice.empty() ? hint : notice);
        }
        v.box(0, 632, v.width, 1, v.line);
        if (!connected) v.text(78, 661, 27, v.muted, "Waiting for a controller...");
        else if (checking.valid()) v.text(78, 661, 27, v.gold, cancelCheck ? "Please wait..." : "Circle   Cancel");
        else if (wheel.busy()) v.text(78, 661, 27, v.muted, "Please wait...");
        else {
            v.text(585, 673, 25, v.muted, "Up / Down   Navigate");
            v.text(880, 673, 25, v.white, "X   Select");
            v.text(1061, 673, 25, v.white, inside ? "Circle   Back" : "Circle   Exit");
        }
    }
};

bool runBrowser(bool installed) {
    if (!installed) {
        std::error_code ec;
        if (!ensureIsoFolder(internalIsoDir, ec)) ps4_boot_trace("Internal ISO folder unavailable");
    }
    Browser view;
    if (!stbtt_InitFont(&view.font, probe_font, 0)) throw std::runtime_error("PS4 launcher font unavailable");
#define LOAD(type, name) auto name = reinterpret_cast<type>(CaneVk::ProcAddress("gl" #name)); if (!name) throw std::runtime_error("Missing gl" #name)
    LOAD(PFNGLGENTEXTURESPROC, GenTextures);
    LOAD(PFNGLBINDTEXTUREPROC, BindTexture);
    LOAD(PFNGLTEXIMAGE2DPROC, TexImage2D);
    LOAD(PFNGLTEXSUBIMAGE2DPROC, TexSubImage2D);
    LOAD(PFNGLGENFRAMEBUFFERSPROC, GenFramebuffers);
    LOAD(PFNGLBINDFRAMEBUFFERPROC, BindFramebuffer);
    LOAD(PFNGLFRAMEBUFFERTEXTURE2DPROC, FramebufferTexture2D);
    LOAD(PFNGLCHECKFRAMEBUFFERSTATUSPROC, CheckFramebufferStatus);
    LOAD(PFNGLBLITFRAMEBUFFERPROC, BlitFramebuffer);
    LOAD(PFNGLGETINTEGERVPROC, GetIntegerv);
#undef LOAD
    GLint viewport[4]{};
    GetIntegerv(GL_VIEWPORT, viewport);
    if (viewport[2] <= 1 || viewport[3] <= 1) throw std::runtime_error("PS4 launcher has no viewport");
    GLuint texture = 0, buffer = 0;
    GenTextures(1, &texture);
    BindTexture(GL_TEXTURE_2D, texture);
    TexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, view.width, view.height, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
    GenFramebuffers(1, &buffer);
    BindFramebuffer(GL_READ_FRAMEBUFFER, buffer);
    FramebufferTexture2D(GL_READ_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, texture, 0);
    if (CheckFramebufferStatus(GL_READ_FRAMEBUFFER) != GL_FRAMEBUFFER_COMPLETE)
        throw std::runtime_error("PS4 launcher framebuffer incomplete");

    bool firstFrame = true;
    Mode mode = Mode::Home;
    Home home{installed};
    bool connected = false, dirty = true;
    GLFWgamepadstate previous{};
    size_t selected = 0;
    std::string error;
    ScanResult discovery;
    const auto& list = discovery.discs;
    Progress progress;
    // These futures join before progress and the list are destroyed.
    std::future<ScanResult> scan;
    std::future<std::string> install;
    auto nextPaint = Clock::now();
    for (;;) {
        GLFWgamepadstate pad{};
        const bool ok = glfwGetGamepadState(GLFW_JOYSTICK_1, &pad) == GLFW_TRUE;
        if (connected != ok) { previous = pad; connected = ok; dirty = true; }
        const auto pressed = [&](int i) { return ok && pad.buttons[i] && !previous.buttons[i]; };
        if (mode != Mode::Home && pressed(GLFW_GAMEPAD_BUTTON_B)) {
            progress.stop = true;
            if (mode == Mode::Choose) {
                discovery = {};
                mode = Mode::Home;
            }
            dirty = true;
            previous = pad;
        }
        const auto ready = std::future_status::ready;
        const auto poll = std::chrono::milliseconds(0);
        try {
            if (mode == Mode::Home) {
                if (home.checking.valid()) {
                    if (pressed(GLFW_GAMEPAD_BUTTON_B)) { home.cancelCheck = true; dirty = true; }
                    if (home.pollCheck() || Clock::now() >= nextPaint) dirty = true;
                } else if (home.wheel.busy()) {
                    if (home.wheel.poll()) { home.pos = 0; dirty = true; }
                } else if (pressed(GLFW_GAMEPAD_BUTTON_B)) {
                    if (!home.inside) return false;
                    home.back();
                    dirty = true;
                } else if (pressed(GLFW_GAMEPAD_BUTTON_A)) {
                    if (home.select()) {
                        if (home.installed) return true;
                        progress.stop = false;
                        error.clear();
                        mode = Mode::Scan;
                    }
                    dirty = true;
                } else if (pressed(GLFW_GAMEPAD_BUTTON_DPAD_DOWN) || pressed(GLFW_GAMEPAD_BUTTON_DPAD_UP)) {
                    home.step(pressed(GLFW_GAMEPAD_BUTTON_DPAD_DOWN) ? 1 : -1);
                    dirty = true;
                }
            } else if (mode == Mode::Scan) {
                if (!scan.valid()) {
                    // A scan owns its report. Publish it together with the
                    // matching candidates only after the worker finishes.
                    scan = std::async(std::launch::async, [&progress] {
                        ps4_boot_trace("Internal scan started");
                        ScanResult next;
                        next.discs = scanDiscs(progress.stop, DiscSource::Internal, internalIsoDir, &next.report);
                        ps4_boot_trace(next.report.summary().c_str());
                        return next;
                    });
                } else if (scan.wait_for(poll) == ready) {
                    discovery = scan.get();
                    selected = 0;
                    mode = progress.stop ? Mode::Home : Mode::Choose;
                    if (mode == Mode::Home) discovery = {};
                    dirty = true;
                }
            } else if (mode == Mode::Install) {
                if (install.wait_for(poll) == ready) {
                    error = install.get();
                    home.installed = error.empty();
                    mode = home.installed ? Mode::Home : Mode::Choose;
                    if (home.installed) { home.tab = 0; discovery = {}; }
                    dirty = true;
                } else if (Clock::now() >= nextPaint) dirty = true;
            } else if (pressed(GLFW_GAMEPAD_BUTTON_Y)) {
                // Release the previous storage-service mapping before asking
                // the PS4 for a fresh list, including after device removal.
                discovery = {};
                selected = 0;
                mode = Mode::Scan;
                progress.stop = false;
                error.clear();
                dirty = true;
            } else if (!list.empty()) {
                if (pressed(GLFW_GAMEPAD_BUTTON_DPAD_DOWN) || pressed(GLFW_GAMEPAD_BUTTON_DPAD_UP)) {
                    const size_t delta = pressed(GLFW_GAMEPAD_BUTTON_DPAD_DOWN) ? 1 : list.size() - 1;
                    selected = (selected + delta) % list.size();
                    error.clear();
                    dirty = true;
                } else if (pressed(GLFW_GAMEPAD_BUTTON_A) ||
                           (error == confirmSpace && pressed(GLFW_GAMEPAD_BUTTON_X))) {
                    const bool confirmed = error == confirmSpace && pressed(GLFW_GAMEPAD_BUTTON_X);
                    error.clear();
                    progress.stop = false;
                    progress.status = {};
                    mode = Mode::Install;
                    install = std::async(std::launch::async, [&, confirmed, disc = list[selected]] {
                        auto result = extract(disc, [&](size_t done, size_t total, const char* stage, const char* file) {
                            return progress.update(done, total, stage, file);
                        }, confirmed);
                        if (result.empty()) ps4guests::seedAstra();
                        return result;
                    });
                    dirty = true;
                }
            }
        } catch (...) {
            if (mode == Mode::Home) throw;
            if (mode == Mode::Scan) {
                discovery = {};
                selected = 0;
                error = "SafeHouse could not finish reading the ISO folder.";
                mode = progress.stop ? Mode::Home : Mode::Choose;
            } else {
                error = "Check the ISO and internal storage.";
                mode = Mode::Choose;
            }
            dirty = true;
        }
        previous = pad;
        if (!dirty) {
            // VideoOut keeps the last frame on screen. Poll input without
            // constantly submitting identical flips while the user waits.
            std::this_thread::sleep_for(std::chrono::milliseconds(16));
            continue;
        }
        if (mode == Mode::Home) home.draw(view, connected);
        else view.drawScreen(mode, connected, list, selected, error, progress, discovery.report);
        BindTexture(GL_TEXTURE_2D, texture);
        TexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, view.width, view.height, GL_RGBA, GL_UNSIGNED_BYTE, view.pixels.data());
        nextPaint = Clock::now() + std::chrono::milliseconds(200);
        dirty = false;
        BindFramebuffer(GL_READ_FRAMEBUFFER, buffer);
        BlitFramebuffer(0, view.height, view.width, 0, 0, 0, viewport[2], viewport[3], GL_COLOR_BUFFER_BIT, GL_LINEAR);
        BindFramebuffer(GL_READ_FRAMEBUFFER, 0);
        CaneVk::Present();
        if (firstFrame) {
            ps4_boot_trace("Launcher first present returned");
            firstFrame = false;
        }
    }
}
} // namespace

bool chooseDisc(std::string& path, bool installed) {
    ps4_boot_trace("Starting PS4 launcher");
    if (!glfwInit()) throw std::runtime_error("PS4 input initialization failed");
    struct Session {
        ~Session() {
            ps4_boot_trace("Releasing launcher graphics");
            if (CaneVk::Initialized()) CaneVk::Shutdown();
            ps4_boot_trace("Releasing launcher controller");
            glfwTerminate();
        }
    } session;
    CaneVk::Options options;
    options.singleThread = true;
    options.onFatal = ps4_boot_trace;
    std::string error;
    if (!CaneVk::Initialize(nullptr, options, &error)) {
        throw std::runtime_error("PS4 installer display failed: " + error);
    }
    ps4_boot_trace("Launcher graphics ready");
    if (!runBrowser(installed)) return false;
    path = "/data/SafeHouse/Sly3/game";
    return true;
}
} // namespace cane::ps4
