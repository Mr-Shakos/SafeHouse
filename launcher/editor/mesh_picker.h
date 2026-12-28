#pragma once
#include "resource_dialog.h"

#include <map>
#include <set>

namespace cane::ui {
// Model packs share the install transaction with textures, not their selection.
// The list shows installed receipts, never loose binaries or unpacked staging data.
class MeshPicker {
    std::map<std::string,packsui::Info> entries;
    std::set<std::string> backups;
    std::string selected, draft, error;
    std::future<void> worker;
    bool pending=false;

    void choice(const std::string& id,const std::string& label) {
        const float wrap=std::max(1.f,ImGui::GetContentRegionAvail().x-px(64));
        const auto font=fonts().caption;
        const auto lines=font->CalcTextSizeA(font->FontSize,FLT_MAX,wrap,label.c_str()).y;
        const auto row=rowBehavior(id.empty()?"##original":id.c_str(),std::max(px(40),lines+px(14)),false);
        if (row.visible) {
            if (row.activated && !row.disabled) draft=id;
            const bool checked=draft==id;
            rowLabel(row,label.c_str(),nullptr,checked?color::accent:color::text,row.bb.Max.x-px(32));
            if (checked) drawIcon(ImGui::GetWindowDrawList(),Icon::Check,
                                  {row.bb.Max.x-px(22),row.bb.GetCenter().y},px(18),ink(color::accent));
        }
        if (id==selected && !busy()) ImGui::SetItemDefaultFocus();
    }

public:
    bool busy() const { return worker.valid(); }
    bool available() const { return !entries.empty() || !error.empty(); }
    const packsui::Info* current() const {
        const auto it=entries.find(selected);
        return it==entries.end() ? nullptr : &it->second;
    }

    void scan(const fs::path& root) {
        entries.clear();
        backups.clear();
        selected.clear();
        error.clear();
        const auto folder=root/"ResourcePacks";
        if (!slyforge::packs::plain(folder,true)) return;
        try {
            mods::config::safePath(fs::absolute(folder));
            for (const auto& entry:fs::directory_iterator(folder)) {
                const auto& path=entry.path();
                const auto id=packsui::portable(path.filename());
                if (!packsui::validName(id) || !slyforge::packs::plain(path,true) ||
                    !slyforge::packs::plain(path/"Meshes.bin",false) || !slyforge::packs::plain(path/mods::kManifestName,false))
                    continue;
                try {
                    const auto info=packsui::installed(root,id);
                    if (!info || !info->mesh()) continue;
                    entries.emplace(id,*info);
                    const auto previous=packsui::installed(packsui::backup(root,id),id);
                    if (previous && previous->mesh()) backups.insert(id);
                } catch (const std::exception& e) {
                    if (error.empty()) error=id+" · "+resourceError(e,true);
                }
            }
            if (!entries.empty()) selected=packsui::meshChoice(root);
        } catch (const std::exception& e) { error=resourceError(e,true); }
    }
    void open(const fs::path& root) {
        scan(root);
        draft=selected;
        pending=true;
    }

    // Saving can verify a whole geometry file. Keep that work off the UI thread.
    bool draw(const fs::path& root,ResourceDialog& dialog) {
        const auto title=std::string(tr("3D models"))+"###mesh-packs";
        if (pending) { ImGui::OpenPopup(title.c_str()); pending=false; }
        if (!ImGui::IsPopupOpen(title.c_str())) return false;
        const auto* screen=ImGui::GetMainViewport();
        const auto pageHeight=ImGui::GetWindowHeight();
        ImGui::SetNextWindowPos({screen->GetWorkCenter().x,ImGui::GetWindowPos().y+pageHeight*.5f},
                                ImGuiCond_Always,{.5f,.5f});
        ImGui::SetNextWindowSize({std::min(px(570),screen->WorkSize.x-px(24)),
            std::min(px(entries.size()>1 ? 520 : 402),pageHeight-px(20))});
        ImGui::PushStyleVar(ImGuiStyleVar_WindowRounding,px(12));
        ImGui::PushStyleVar(ImGuiStyleVar_WindowBorderSize,px(1));
        const bool visible=ImGui::BeginPopupModal(title.c_str(),nullptr,ImGuiWindowFlags_NoSavedSettings|
                                                  ImGuiWindowFlags_NoResize|ImGuiWindowFlags_NoMove);
        ImGui::PopStyleVar(2);
        if (!visible) return false;
        bool saved=false, leave=false;
        if (busy() && worker.wait_for(std::chrono::seconds(0))==std::future_status::ready) {
            try { worker.get(); saved=leave=true; }
            catch (const std::exception& e) { error=resourceError(e,true); }
        }
        ImGui::PushStyleVar(ImGuiStyleVar_ItemSpacing,{px(8),px(6)});
        const float width=ImGui::GetContentRegionAvail().x;
        beginCard("##model-options",{0,-(controlHeight()+px(10))},12,true);
        padScrollHere(ImGuiFocusedFlags_RootAndChildWindows | ImGuiFocusedFlags_NoPopupHierarchy);
        if (!error.empty()) textWrapped(error.c_str(),fonts().body,color::warning);
        caption(tr("No texture pack or shader is needed. The Low preset always uses the original models."),color::text2);
        ImGui::BeginDisabled(busy() || leave);
        choice("",tr("Original models"));
        for (const auto& [id,info]:entries) {
            ImGui::PushID(id.c_str());
            ImGui::Separator();
            choice(id,info.name+"  ·  "+info.version);
            auto details=trf("Model rules: %u",info.meshes);
            if (!info.author.empty()) details+="  ·  "+info.author;
            caption(details.c_str(),color::text2);
            const auto request=[&](packsui::Action action) {
                try {
                    auto review=packsui::reviewChange(root,id,action);
                    packsui::require(review.current && review.current->identity==info.identity &&
                                     review.info.mesh(),packsui::changed);
                    dialog.open(std::move(review),root);
                    leave=true;
                } catch (const std::exception& e) { error=resourceError(e,true); }
            };
            const float available=ImGui::GetContentRegionAvail().x;
            const float remove=measure(fonts().body,tr("Remove")).x+px(52);
            if (backups.contains(id)) {
                const auto label=tr("Restore previous version");
                const float restore=measure(fonts().body,label).x+px(68);
                if (button(label,Tone::Secondary,{std::min(available,restore),px(34)},Icon::Refresh))
                    request(packsui::Action::Restore);
                if (restore+px(8)+remove<=available) ImGui::SameLine();
            }
            if (button(tr("Remove"),Tone::Quiet,{std::min(available,remove),px(34)},Icon::Trash))
                request(packsui::Action::Remove);
            ImGui::PopID();
        }
        ImGui::EndDisabled();
        caption(busy()?tr("Checking files…"):tr("Changes apply the next time you start the game."),color::text2);
        endCard();
        const float buttons=measure(fonts().body,tr("Cancel")).x+measure(fonts().tab,tr("Save")).x+px(88);
        ImGui::SetCursorPosX(ImGui::GetCursorPosX()+std::max(0.f,width-buttons));
        ImGui::BeginDisabled(busy());
        if (!busy() && (ImGui::IsKeyPressed(ImGuiKey_Escape,false) ||
                        ImGui::IsKeyPressed(ImGuiKey_GamepadFaceRight,false))) leave=true;
        if (button(tr("Cancel"),Tone::Secondary)) leave=true;
        ImGui::SameLine();
        const auto candidate=entries.find(draft);
        ImGui::BeginDisabled(leave || draft==selected || (!draft.empty() && candidate==entries.end()));
        if (button(tr("Save"),Tone::Primary)) {
            const auto identity=candidate==entries.end()?std::string{}:candidate->second.identity;
            error.clear();
            worker=std::async(std::launch::async,[root,id=draft,before=selected,identity] {
                packsui::require(packsui::meshChoice(root)==before,packsui::changed);
                if (!id.empty()) {
                    const auto info=packsui::installed(root,id);
                    packsui::require(info && info->mesh() && info->identity==identity,packsui::changed);
                }
                packsui::selectMesh(root,id);
            });
        }
        ImGui::EndDisabled();
        ImGui::EndDisabled();
        if (leave) ImGui::CloseCurrentPopup();
        ImGui::PopStyleVar();
        ImGui::EndPopup();
        return saved;
    }
};
} // namespace cane::ui
