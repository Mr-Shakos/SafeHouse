#include "modlua.h"

#include "hud.h"
#include "screenrt.h"
#include "../platform/mod_package.h"

#include <algorithm>
#include <charconv>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <memory>
#include <optional>
#include <string_view>
#include <thread>

extern "C" {
#include <lua.h>
#include <lauxlib.h>
#include <lualib.h>
}

namespace sly3mod {
namespace {

constexpr std::size_t kMemoryLimit = 2 * 1024 * 1024;
constexpr std::size_t kMaxScripts = 64;
constexpr int kInstructionStep = 1000;
constexpr int kInstructionLimit = 100000;
constexpr std::size_t kMessageLimit = 80;
constexpr int kMaxDebugLocals = 24;
constexpr int kMaxDebugFrames = 12;
constexpr std::size_t kMaxDebugNameBytes = 64;
constexpr std::size_t kMaxDebugValueBytes = 160;
constexpr auto kDebugPauseTimeout = std::chrono::seconds(50);
constexpr auto kDebugPollInterval = std::chrono::milliseconds(25);

struct DebugSession {
    std::string id;
    std::filesystem::path directory;
    int breakLine;
    std::uint64_t sequence = 0;
    bool detached = false;
};

struct World {
    int record;
    const char* code;
    const char* region;
};

struct Script {
    explicit Script(std::string id) : id(std::move(id)) {}
    std::string id;
    std::size_t allocated = 0;
    int instructions = 0;
    int callback = LUA_NOREF;
    const std::string* loadingSource = nullptr;
    const World* world = nullptr;
    DebugSession* debugger = nullptr;
    bool breakOnNextLine = false;
    int skipBreakpointOnce = 0;
    std::unique_ptr<lua_State, decltype(&lua_close)> vm{nullptr, lua_close};
};

std::vector<std::unique_ptr<Script>> scripts;
std::vector<std::string> messages;

void* Allocate(void* context, void* pointer, std::size_t oldSize, std::size_t newSize)
{
    auto& script = *static_cast<Script*>(context);
    if (!pointer) oldSize = 0;
    const auto remaining = script.allocated - oldSize;
    if (!newSize) {
        std::free(pointer);
        script.allocated = remaining;
        return nullptr;
    }
    if (newSize > kMemoryLimit - remaining) return nullptr;
    void* resized = std::realloc(pointer, newSize);
    if (resized) script.allocated = remaining + newSize;
    return resized;
}

Script& Owner(lua_State* vm)
{
    void* context = nullptr;
    lua_getallocf(vm, &context);
    return *static_cast<Script*>(context);
}

void LimitInstructions(lua_State* vm, lua_Debug*)
{
    auto& script = Owner(vm);
    script.instructions += kInstructionStep;
    if (script.instructions >= kInstructionLimit) luaL_error(vm, "instruction budget exceeded");
}

std::optional<DebugSession> ReadDebugSession()
{
    const char* id = std::getenv("SLY3_MOD_LUA_DEBUG_ID");
    const char* line = std::getenv("SLY3_MOD_LUA_DEBUG_LINE");
    if (!id || !*id || !line || !*line) return std::nullopt;
    const std::string_view number(line);
    int breakLine = 0;
    const auto parsed = std::from_chars(number.data(), number.data() + number.size(), breakLine);
    if (parsed.ec != std::errc{} || parsed.ptr != number.data() + number.size() || breakLine < 0 ||
        number.front() == '-') return std::nullopt;
    try {
#ifdef _WIN32
        const wchar_t* folder = _wgetenv(L"SLY3_MOD_LUA_DEBUG_DIR");
#else
        const char* folder = std::getenv("SLY3_MOD_LUA_DEBUG_DIR");
#endif
        if (!folder || !*folder) return std::nullopt;
        std::filesystem::path directory(folder);
        if (!directory.is_absolute()) return std::nullopt;
#ifdef _WIN32
        // The SDK creates a private directory on a local drive.
        const auto drive = directory.root_name().native();
        if (drive.size() != 2 || drive.back() != L':') return std::nullopt;
#endif
        std::error_code error;
        if (!std::filesystem::is_directory(std::filesystem::symlink_status(directory, error))) return std::nullopt;
        return DebugSession{id, std::move(directory), breakLine};
    } catch (const std::exception&) {
        return std::nullopt;
    }
}

DebugSession* SelectDebugger(const Script& script)
{
    static auto session = ReadDebugSession();
    return session && !session->detached && session->id == script.id ? &*session : nullptr;
}

std::string DebugValue(lua_State* vm)
{
    switch (lua_type(vm, -1)) {
    case LUA_TNIL: return "nil";
    case LUA_TBOOLEAN: return lua_toboolean(vm, -1) ? "true" : "false";
    case LUA_TNUMBER: {
        if (lua_isinteger(vm, -1)) return std::to_string(lua_tointeger(vm, -1));
        char number[64]{};
        std::snprintf(number, sizeof(number), "%.17g", static_cast<double>(lua_tonumber(vm, -1)));
        return number;
    }
    case LUA_TSTRING: {
        std::size_t length = 0;
        const char* text = lua_tolstring(vm, -1, &length);
        return std::string(text, std::min(length, kMaxDebugValueBytes));
    }
    default: return lua_typename(vm, lua_type(vm, -1));
    }
}

std::string DebugName(const char* name)
{
    return std::string(std::string_view(name).substr(0, kMaxDebugNameBytes));
}

void EmitDebugPause(lua_State* vm, lua_Debug* breakpoint, const Script& script, std::uint64_t sequence)
{
    auto locals = nlohmann::json::array();
    for (int index = 1; index <= kMaxDebugLocals; ++index) {
        const char* name = lua_getlocal(vm, breakpoint, index);
        if (!name) break;
        const bool named = name[0] != '(';
        const std::string value = named ? DebugValue(vm) : "";
        lua_pop(vm, 1);
        if (named) locals.push_back({{"name", DebugName(name)}, {"value", value}});
    }

    auto stack = nlohmann::json::array();
    for (int level = 0; level < kMaxDebugFrames; ++level) {
        lua_Debug frame{};
        if (!lua_getstack(vm, level, &frame) || !lua_getinfo(vm, "nSlf", &frame)) break;
        lua_rawgeti(vm, LUA_REGISTRYINDEX, script.callback);
        const bool entry = lua_rawequal(vm, -1, -2);
        lua_pop(vm, 2);
        if (!frame.what || frame.what[0] == 'C') continue;
        const char* name = entry ? "on_world_ready" : frame.name ? frame.name : "(anonymous)";
        stack.push_back({{"name", DebugName(name)}, {"line", frame.currentline}});
    }

    const auto message = nlohmann::json{
        {"event", "paused"}, {"sequence", sequence}, {"line", breakpoint->currentline},
        {"locals", std::move(locals)}, {"stack", std::move(stack)}
    }.dump(-1, ' ', false, nlohmann::json::error_handler_t::replace);
    std::printf("mods: LuaDebug %s\n", message.c_str());
    std::fflush(stdout);
}

enum class Resume { Continue, Step, Detach };

Resume WaitForResume(const DebugSession& session, std::uint64_t sequence)
{
    const auto file = session.directory / ("resume-" + std::to_string(sequence) + ".txt");
    const auto deadline = std::chrono::steady_clock::now() + kDebugPauseTimeout;
    while (std::chrono::steady_clock::now() < deadline) {
        std::error_code error;
        if (std::filesystem::is_regular_file(std::filesystem::symlink_status(file, error))) {
            std::ifstream input(file, std::ios::binary);
            char token[16];
            if (input && !input.read(token, sizeof(token)).bad() && input.eof()) {
                std::string_view command(token, static_cast<std::size_t>(input.gcount()));
                while (!command.empty() && (command.back() == '\r' || command.back() == '\n'))
                    command.remove_suffix(1);
                if (command == "continue") return Resume::Continue;
                if (command == "step") return Resume::Step;
            }
        }
        std::this_thread::sleep_until(std::min(deadline, std::chrono::steady_clock::now() + kDebugPollInterval));
    }
    return Resume::Detach;
}

void DebugLine(lua_State* vm, lua_Debug* breakpoint, Script& script)
{
    auto* session = script.debugger;
    if (!session || session->detached || breakpoint->currentline <= 0) return;
    const int line = breakpoint->currentline;
    const int skipped = script.skipBreakpointOnce;
    script.skipBreakpointOnce = 0;
    if (!script.breakOnNextLine && (line != session->breakLine || line == skipped)) return;
    script.breakOnNextLine = false;

    const auto sequence = ++session->sequence;
    bool sent = false;
    Resume resume = Resume::Detach;
    try {
        EmitDebugPause(vm, breakpoint, script, sequence);
        sent = true;
        resume = WaitForResume(*session, sequence);
    } catch (const std::exception&) {
        // Debugger I/O failure must not change the result of the script.
    }
    if (sent) {
        std::printf("mods: LuaDebug {\"event\":\"resumed\",\"sequence\":%llu}\n",
            static_cast<unsigned long long>(sequence));
        std::fflush(stdout);
    }
    if (resume == Resume::Detach) session->detached = true;
    else if (resume == Resume::Step) script.breakOnNextLine = true;
    else script.skipBreakpointOnce = line;
}

void InstructionOrDebugHook(lua_State* vm, lua_Debug* debug)
{
    // The budget error longjmps into lua_pcall. Do not have nontrivial C++ locals in its path.
    if (debug->event == LUA_HOOKCOUNT) {
        LimitInstructions(vm, debug);
        return;
    }
    if (debug->event == LUA_HOOKLINE) DebugLine(vm, debug, Owner(vm));
}

bool ProtectedCall(Script& script, lua_CFunction action, int results)
{
    auto* vm = script.vm.get();
    script.instructions = 0;
    script.debugger = script.world ? SelectDebugger(script) : nullptr;
    script.breakOnNextLine = script.debugger && script.debugger->breakLine == 0;
    script.skipBreakpointOnce = 0;
    const int mask = script.debugger ? LUA_MASKCOUNT | LUA_MASKLINE : LUA_MASKCOUNT;
    lua_sethook(vm, InstructionOrDebugHook, mask, kInstructionStep);
    lua_pushcfunction(vm, action);
    const int status = lua_pcall(vm, 0, results, 0);
    lua_sethook(vm, nullptr, 0, 0);
    script.debugger = nullptr;
    if (status == LUA_OK) return true;
    const char* error = lua_tostring(vm, -1);
    std::fprintf(stderr, "mods: Lua %s disabled: %.240s\n", script.id.c_str(), error ? error : "script raised an error");
    lua_settop(vm, 0);
    return false;
}

int ReadModule(lua_State* vm)
{
    auto& script = Owner(vm);
    luaL_requiref(vm, LUA_GNAME, luaopen_base, 1);
    luaL_requiref(vm, LUA_TABLIBNAME, luaopen_table, 1);
    luaL_requiref(vm, LUA_STRLIBNAME, luaopen_string, 1);
    luaL_requiref(vm, LUA_MATHLIBNAME, luaopen_math, 1);
    luaL_requiref(vm, LUA_UTF8LIBNAME, luaopen_utf8, 1);
    lua_settop(vm, 0);
    // The host reads only the entry source. Error-catching and coroutine libs cannot intercept the budget hook.
    const char* removed[] = {"load", "loadfile", "dofile", "pcall", "xpcall", "collectgarbage", "print", "warn"};
    for (const char* name : removed) {
        lua_pushnil(vm);
        lua_setglobal(vm, name);
    }
    const auto& source = *script.loadingSource;
    if (luaL_loadbufferx(vm, source.data(), source.size(), "@scripts/main.lua", "t") != LUA_OK)
        return lua_error(vm);
    lua_call(vm, 0, 1);
    if (!lua_istable(vm, -1)) return luaL_error(vm, "the entry must return a table");
    lua_pushliteral(vm, "on_world_ready");
    lua_rawget(vm, -2);
    if (!lua_isfunction(vm, -1)) return luaL_error(vm, "the entry needs on_world_ready(context)");
    script.callback = luaL_ref(vm, LUA_REGISTRYINDEX);
    return 0;
}

int CallWorldReady(lua_State* vm)
{
    const auto& script = Owner(vm);
    lua_rawgeti(vm, LUA_REGISTRYINDEX, script.callback);
    lua_createtable(vm, 0, 3);
    lua_pushinteger(vm, script.world->record);
    lua_setfield(vm, -2, "record");
    lua_pushstring(vm, script.world->code);
    lua_setfield(vm, -2, "world");
    lua_pushstring(vm, script.world->region);
    lua_setfield(vm, -2, "region");
    lua_call(vm, 1, 1);
    return 1;
}

bool ReadSource(const std::string& file, std::string& source)
{
    std::ifstream input(cane::mods::pathOf(file), std::ios::binary);
    if (!input) return false;
    source.resize(cane::mods::kMaxLuaSourceBytes + 1);
    input.read(source.data(), std::streamsize(source.size()));
    source.resize(static_cast<std::size_t>(input.gcount()));
    return !input.bad() && !source.empty() && source.size() <= cane::mods::kMaxLuaSourceBytes;
}

bool IsHudText(const char* text, std::size_t bytes)
{
    return text && bytes <= kMessageLimit && std::all_of(text, text + bytes, [](unsigned char ch) {
        return ch >= ' ' && ch <= '~';
    });
}

} // namespace

void LoadScripts(const std::vector<std::pair<std::string, std::string>>& sources)
{
    scripts.clear();
    messages.clear();
    if (sources.size() > kMaxScripts)
        std::fprintf(stderr, "mods: only the first %zu Lua packages can run in this session\n", kMaxScripts);
    for (std::size_t index = 0; index < std::min(sources.size(), kMaxScripts); ++index) {
        const auto& [id, file] = sources[index];
        std::string source;
        if (!ReadSource(file, source)) {
            std::fprintf(stderr, "mods: Lua %s disabled: cannot read the entry source\n", id.c_str());
            continue;
        }
        auto script = std::make_unique<Script>(id);
        script->vm.reset(lua_newstate(Allocate, script.get()));
        if (!script->vm) {
            std::fprintf(stderr, "mods: Lua %s disabled: cannot allocate a Lua state\n", id.c_str());
            continue;
        }
        script->loadingSource = &source;
        if (!ProtectedCall(*script, ReadModule, 0)) continue;
        script->loadingSource = nullptr;
        scripts.push_back(std::move(script));
    }
}

void WorldReady(int record, const std::string& code, const char* region)
{
    messages.clear();
    if (record <= 0 || code.empty() || code == "dvd_menu" || code == "sampler_menu") return;
    const World context{record, code.c_str(), region};
    for (auto& package : scripts) {
        if (!package->vm) continue;
        auto* vm = package->vm.get();
        package->world = &context;
        const bool ran = ProtectedCall(*package, CallWorldReady, 1);
        package->world = nullptr;
        if (!ran) {
            package->vm.reset();
            continue;
        }
        if (!lua_isnil(vm, -1)) {
            std::size_t size = 0;
            const char* text = lua_type(vm, -1) == LUA_TSTRING ? lua_tolstring(vm, -1, &size) : nullptr;
            if (!IsHudText(text, size)) {
                std::fprintf(stderr, "mods: Lua %s disabled: on_world_ready must return nil or up to %zu printable characters\n",
                    package->id.c_str(), kMessageLimit);
                package->vm.reset();
                continue;
            }
            if (size) {
                messages.emplace_back(text, size);
                std::printf("mods: Lua %s world.ready %s: %s\n", package->id.c_str(), code.c_str(), messages.back().c_str());
                std::fflush(stdout);
            }
        }
        lua_pop(vm, 1);
    }
}

void DrawHudMessages()
{
    if (messages.empty()) return;
    const auto* font = PfontHud();
    if (!font) return;
    constexpr float x = 33.0f, y = 52.0f, right = 614.0f, line = 20.0f, size = 16.0f, depth = 16750000.0f;
    const auto count = std::min<std::size_t>(messages.size(), 3);
    g_hud.FillScreenRect(x - 7, y - 4, right, y + float(count) * line + 2.0f,
        glm::vec4(18, 19, 32, 180), depth / 16777216.0f);
    for (std::size_t i = 0; i < count; ++i) {
        const auto& text = messages[messages.size() - count + i];
        std::string literal;
        literal.reserve(text.size());
        float advance = 0;
        for (const unsigned char ch : text) {
            if (ch == '&') literal.push_back('&');
            literal.push_back(static_cast<char>(ch));
            advance += font->DxFromCh(ch);
        }
        const float row = y + float(i) * line;
        const float width = advance * (size / 51.2f);
        const float sx = std::min(1.0f, (right - x - 8.0f) / std::max(width, 1.0f));
        g_hud.DrawTextBox(*font, nullptr, literal, x - 320.0f, (row - 224.0f) * 1.1f, size,
            sx, 1.0f, 0.0f, 0.0f, 0, 0, glm::vec4(231, 217, 255, 0), glm::vec4(1.0f), glm::vec4(0.0f), depth + 100.0f, false);
    }
}

} // namespace sly3mod
