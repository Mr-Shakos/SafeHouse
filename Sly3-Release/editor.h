#pragma once
// The map editor's options and entry (shared with Sly 2: editor/game/editor.h).
#if defined(CANE_PS4) || defined(__ORBIS__)
// OpenOrbis ships the game runtime only; the desktop editor sources are not
// part of the sparse PS4 checkout.  Keep the command-line ABI available to
// main.cpp while making an editor invocation a harmless runtime-only stub.
#include <cstdint>
#include <string>
struct EDITOROPTS
{
    int record = -1;
    std::string world;
    std::string project;
    std::string script;
    bool fHidden = false;
    int width = 1600, height = 900;
    std::string language;
    std::uintptr_t sdkParentWindow = 0;
    std::string sdkDirectory;
};
inline int EditorMain(const EDITOROPTS&) { return 2; }
#else
#include "../editor/game/editor.h"
#endif
