#pragma once

// PS4 Options uses the game's menu wheel. The worker exclusively owns the
// scanned catalogues, while the wheel draws an immutable snapshot of labels.
#include "../platform/ps4/packs.h"
#include "../platform/ps4/guests.h"
#include <chrono>
#include <cstring>
#include <future>

namespace ps4options {
enum class Page { Shaders, Resources, Mods };
enum class Action { Refresh, Off, Use, Install, Review, Enable, Disable, Cancel, Info };

struct Row {
    std::string label;
    Action action = Action::Info;
    size_t index = 0;
    std::vector<std::string> details;
};
using Rows = std::vector<Row>;

inline std::string compact(std::string text, size_t limit = 30) {
    // Names come from removable media. The game font interprets formatting
    // markers, so display only plain filename characters in the wheel.
    for (char& c : text)
        if (!(c >= 'a' && c <= 'z') && !(c >= 'A' && c <= 'Z') &&
            !(c >= '0' && c <= '9') && (!c || !std::strchr(" ._()-+", c))) c = '?';
    if (text.size() > limit) text = text.substr(0, limit - 8) + "..." + text.substr(text.size() - 5);
    return text;
}

struct Snapshot {
    Rows rows;
    std::string note;
    bool reviewPending = false;
};

inline Snapshot perform(Page page, bool nl, bool inGame, const Row& request) {
    const auto index = request.index;
    const auto action = request.action;
    const bool shader = page == Page::Shaders;
    Snapshot result;
    auto& rows = result.rows;
    auto& note = result.note;
    rows.push_back({nl ? "USB opnieuw zoeken" : "Rescan USB", Action::Refresh});
    if (page == Page::Mods) {
        if (action == Action::Install) note = ps4guests::install(index);
        if (action == Action::Enable || action == Action::Disable)
            note = ps4guests::setEnabled(index, action == Action::Enable);
        ps4guests::refresh();
        size_t i = 0;
        for (const auto& guest : ps4guests::entries()) {
            const auto name = compact(guest.name, 18);
            if (guest.active)
                rows.push_back({(nl ? "Zet uit - " : "Disable - ") + name, Action::Disable, i});
            else if (!guest.supported)
                rows.push_back({(nl ? "Ongeldig - " : "Unsupported - ") + name});
            else if (guest.usb)
                rows.push_back({"USB - " + name, Action::Install, i});
            else {
                Row review{(nl ? "Bekijk " : "Review ") + name, Action::Review, i};
                review.details.push_back(compact(guest.name));
                for (const auto& permission : guest.permissions)
                    review.details.push_back(compact(permission));
                rows.push_back(std::move(review));
            }
            ++i;
        }
        // A successful USB import stages the requested guest as the first
        // entry, with no grants. Show permissions before committing to disk.
        if (action == Action::Install && note.empty()) {
            result.reviewPending = rows.size() > 1 && rows[1].action == Action::Review;
            if (!result.reviewPending) note = nl ? "Controle mislukt" : "Review unavailable";
        }
    } else {
        if (action == Action::Off) note = ps4packs::disable(shader);
        if (action == Action::Use || action == Action::Install)
            note = ps4packs::select(index, action == Action::Install);
        ps4packs::refresh();
        bool active = false;
        size_t i = 0;
        for (const auto& pack : ps4packs::entries()) {
            const size_t k = i++;
            if (pack.shader != shader) continue;
            active |= pack.active;
            const auto name = compact(pack.name, 18);
            if (!pack.supported) {
                rows.push_back({(nl ? "Ongeldig - " : "Unsupported - ") + name});
                continue;
            }
            if (!pack.archive) {
                std::string prefix = pack.active ? (nl ? "Aan " : "On ") : "";
                prefix += pack.usb ? "USB - " : pack.builtin ? "Game - " : "PS4 - ";
                rows.push_back({prefix + name, Action::Use, k});
            }
            if (pack.usb)
                rows.push_back({(nl ? "Installeer " : "Install ") + name, Action::Install, k});
        }
        rows.push_back({active ? (nl ? "Uitschakelen" : "Turn off") : (nl ? "Uit" : "Off"), Action::Off});
    }
    if (!note.empty()) note = compact(note, 35);
    if (note.empty() && !result.reviewPending && action != Action::Refresh)
        note = inGame ? (nl ? "Opgeslagen. Herstart spel" : "Saved. Restart game to apply") : "Saved. Ready to play";
    if (rows.size() == (page == Page::Mods ? 1u : 2u))
        rows.push_back({nl ? "Niets gevonden" : "Nothing found"});
    return result;
}

class Wheel {
    Page page = Page::Shaders;
    bool nl = false;
    bool inGame = true;
    Snapshot catalogue;
    Rows review;
    std::future<Snapshot> worker;
    size_t target = 0;
    std::string progress;

    void start(size_t pos, Row request) {
        target = pos;
        progress = request.action == Action::Install && page != Page::Mods ? (nl ? "Installeren..." : "Installing...") :
                                                    (nl ? "Even geduld..." : "Please wait...");
        try {
            worker = std::async(std::launch::async, perform, page, nl, inGame, std::move(request));
        } catch (...) {
            catalogue.note = nl ? "Start mislukt" : "Could not start task";
            target = 0;
        }
    }
public:
    bool busy() const { return worker.valid(); }
    bool reviewing() const { return !review.empty(); }
    const Rows& rows() const { return reviewing() ? review : catalogue.rows; }
    void clearNote() { catalogue.note.clear(); }
    std::string label(size_t pos) const {
        if (busy() && pos == target) return progress;
        if (!reviewing() && pos == 0 && !catalogue.note.empty()) return catalogue.note;
        return pos < rows().size() ? rows()[pos].label : "";
    }
    void open(Page next, bool dutch, bool playing = true) {
        if (busy()) return;
        nl = dutch;
        inGame = playing;
        page = next;
        review.clear();
        catalogue = {{{nl ? "USB opnieuw zoeken" : "Rescan USB", Action::Refresh}}, {}};
        start(0, catalogue.rows.front());
    }
    // Called outside the native SelectEntry callback, after its MENUENT
    // reference is released. Only then is it safe to replace the wheel rows.
    bool poll() {
        if (!busy() || worker.wait_for(std::chrono::milliseconds(0)) != std::future_status::ready) return false;
        review.clear();
        try {
            catalogue = worker.get();
            if (catalogue.reviewPending) select(1, false);
        }
        catch (...) {
            review.clear();
            catalogue.rows.resize(1);
            catalogue.note = nl ? "Leesfout. Probeer opnieuw" : "Read failed. Try again";
        }
        return true;
    }
    // True requests a local page change without starting a worker.
    bool select(size_t pos, bool back) {
        if (busy() || pos >= rows().size()) return false;
        const Row item = rows()[pos];
        if (back || item.action == Action::Cancel) {
            review.clear();
            return true;
        }
        clearNote();
        if (item.action == Action::Review) {
            review.push_back({nl ? "Annuleren" : "Cancel", Action::Cancel});
            for (const auto& line : item.details) review.push_back({line});
            review.push_back({nl ? "Vertrouwen en aanzetten" : "Trust and enable", Action::Enable, item.index});
            return true;
        }
        if (item.action != Action::Info) start(pos, item);
        return false;
    }
};
} // namespace ps4options
