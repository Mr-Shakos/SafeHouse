// Minimal GLFW ABI shim for the OpenOrbis game target.
//
// Sly 2/3 use GLFW as a small platform ABI rather than as a renderer. On PS4
// the Vulkan/VideoOut backend owns presentation, so this file supplies the
// window, clock and controller calls that the shared game code expects. It is
// intentionally independent of desktop GLFW and never opens a desktop window.

#include <GLFW/glfw3.h>
#include <orbis/Pad.h>
#include <orbis/UserService.h>
#include "../vulkan/gl_vulkan.h"

#include <algorithm>
#include <chrono>
#include <cstring>
#include <utility>

// OpenOrbis' GLFW-compatible header omits the optional platform-query
// constants that desktop GLFW exposes.  Keep the canonical GLFW values local
// to this ABI shim so shared platform code can still query the null backend.
#ifndef GLFW_PLATFORM_NULL
#define GLFW_PLATFORM_NULL 0x00060005
#endif

struct GLFWmonitor
{
    GLFWvidmode mode{1920, 1080, 8, 8, 8, 60};
};

struct GLFWcursor {};

struct GLFWwindow
{
    int width = 1920;
    int height = 1080;
    bool close = false;
    bool focused = true;
    bool visible = true;
    int cursorMode = GLFW_CURSOR_NORMAL;
    double cursorX = 0;
    double cursorY = 0;
    void* user = nullptr;
    GLFWframebuffersizefun framebuffer = nullptr;
    GLFWwindowsizefun size = nullptr;
    GLFWwindowfocusfun focus = nullptr;
    GLFWcursorposfun cursor = nullptr;
    GLFWkeyfun key = nullptr;
    GLFWmousebuttonfun mouse = nullptr;
    GLFWscrollfun scroll = nullptr;
};

namespace
{
GLFWmonitor g_monitor;
GLFWmonitor* g_monitors[] = {&g_monitor};
GLFWwindow* g_window = nullptr;
GLFWerrorfun g_error = nullptr;
GLFWjoystickfun g_joystick = nullptr;
OrbisPadData g_lastPad{};
int g_errorCode = GLFW_NO_ERROR;
const char* g_errorDescription = nullptr;
bool g_initialized = false;
bool g_ownsUserService = false;
int g_user = -1;
int g_pad = -1;
auto g_epoch = std::chrono::steady_clock::now();

void setError(int code, const char* text)
{
    g_errorCode = code;
    g_errorDescription = text;
    if (g_error) g_error(code, text);
}

bool readPad(OrbisPadData& state)
{
    if (g_pad < 0)
    {
        if (g_user < 0 && sceUserServiceGetInitialUser(&g_user) != 0) return false;
        if (g_pad < 0) g_pad = scePadOpen(g_user, ORBIS_PAD_PORT_TYPE_STANDARD, 0, nullptr);
    }
    return g_pad >= 0 && scePadReadState(g_pad, &state) == 0 && state.connected;
}

bool button(uint32_t mask)
{
    OrbisPadData state{};
    return readPad(state) && (state.buttons & mask) != 0;
}
}

extern "C" {

GLFWAPI int glfwInit(void)
{
    if (g_initialized) return GLFW_TRUE;
    g_initialized = true;
    g_ownsUserService = sceUserServiceInitialize(nullptr) == 0;
    scePadInit();
    return GLFW_TRUE;
}

GLFWAPI void glfwTerminate(void)
{
    if (g_pad >= 0) { scePadClose(g_pad); g_pad = -1; }
    if (g_ownsUserService) { sceUserServiceTerminate(); g_ownsUserService = false; }
    g_user = -1;
    g_window = nullptr;
    g_initialized = false;
}

GLFWAPI void glfwInitHint(int, int) {}
GLFWAPI void glfwDefaultWindowHints(void) {}
GLFWAPI void glfwWindowHint(int, int) {}
GLFWAPI void glfwWindowHintString(int, const char*) {}
GLFWAPI void glfwMakeContextCurrent(GLFWwindow* window) { g_window = window; }
GLFWAPI GLFWwindow* glfwGetCurrentContext(void) { return g_window; }

GLFWAPI GLFWwindow* glfwCreateWindow(int width, int height, const char*, GLFWmonitor*, GLFWwindow*)
{
    if (!g_initialized) { setError(GLFW_NOT_INITIALIZED, "glfwInit was not called"); return nullptr; }
    auto* window = new GLFWwindow;
    window->width = width > 0 ? width : g_monitor.mode.width;
    window->height = height > 0 ? height : g_monitor.mode.height;
    g_window = window;
    return window;
}

GLFWAPI void glfwDestroyWindow(GLFWwindow* window)
{
    if (g_window == window) g_window = nullptr;
    delete window;
}

GLFWAPI void glfwShowWindow(GLFWwindow* window) { if (window) window->visible = true; }
GLFWAPI void glfwHideWindow(GLFWwindow* window) { if (window) window->visible = false; }
GLFWAPI void glfwFocusWindow(GLFWwindow* window) { if (window) window->focused = true; }
GLFWAPI void glfwIconifyWindow(GLFWwindow*) {}
GLFWAPI void glfwRestoreWindow(GLFWwindow*) {}
GLFWAPI void glfwMaximizeWindow(GLFWwindow*) {}
GLFWAPI int glfwWindowShouldClose(GLFWwindow* window) { return !window || window->close ? GLFW_TRUE : GLFW_FALSE; }
GLFWAPI void glfwSetWindowShouldClose(GLFWwindow* window, int value) { if (window) window->close = value != 0; }
GLFWAPI void glfwSetWindowTitle(GLFWwindow*, const char*) {}
GLFWAPI void glfwSetWindowSize(GLFWwindow* window, int width, int height)
{
    if (!window) return;
    window->width = width; window->height = height;
    if (window->size) window->size(window, width, height);
    if (window->framebuffer) window->framebuffer(window, width, height);
}
GLFWAPI void glfwGetWindowSize(GLFWwindow* window, int* width, int* height)
{ if (width) *width = window ? window->width : 0; if (height) *height = window ? window->height : 0; }
GLFWAPI void glfwGetFramebufferSize(GLFWwindow* window, int* width, int* height)
{ glfwGetWindowSize(window, width, height); }
GLFWAPI void glfwSetWindowSizeLimits(GLFWwindow*, int, int, int, int) {}
GLFWAPI void glfwSetWindowAspectRatio(GLFWwindow*, int, int) {}
GLFWAPI void glfwGetWindowPos(GLFWwindow*, int* x, int* y) { if (x) *x = 0; if (y) *y = 0; }
GLFWAPI void glfwSetWindowPos(GLFWwindow*, int, int) {}
GLFWAPI void glfwGetWindowFrameSize(GLFWwindow*, int* l, int* t, int* r, int* b)
{ if (l) *l = 0; if (t) *t = 0; if (r) *r = 0; if (b) *b = 0; }
GLFWAPI void glfwGetWindowContentScale(GLFWwindow*, float* x, float* y) { if (x) *x = 1; if (y) *y = 1; }
GLFWAPI int glfwGetWindowAttrib(GLFWwindow* window, int attrib)
{
    if (!window) return 0;
    if (attrib == GLFW_FOCUSED) return window->focused;
    if (attrib == GLFW_VISIBLE) return window->visible;
    if (attrib == GLFW_ICONIFIED) return GLFW_FALSE;
    return 0;
}
GLFWAPI void glfwSetWindowAttrib(GLFWwindow*, int, int) {}
GLFWAPI void* glfwGetWindowUserPointer(GLFWwindow* window) { return window ? window->user : nullptr; }
GLFWAPI void glfwSetWindowUserPointer(GLFWwindow* window, void* value) { if (window) window->user = value; }

GLFWAPI GLFWmonitor* glfwGetPrimaryMonitor(void) { return &g_monitor; }
GLFWAPI GLFWmonitor** glfwGetMonitors(int* count) { if (count) *count = 1; return g_monitors; }
GLFWAPI GLFWmonitor* glfwGetWindowMonitor(GLFWwindow*) { return &g_monitor; }
GLFWAPI void glfwSetWindowMonitor(GLFWwindow* window, GLFWmonitor*, int, int, int width, int height, int)
{ glfwSetWindowSize(window, width, height); }
GLFWAPI const char* glfwGetMonitorName(GLFWmonitor*) { return "PlayStation 4"; }
GLFWAPI void glfwGetMonitorPos(GLFWmonitor*, int* x, int* y) { if (x) *x = 0; if (y) *y = 0; }
GLFWAPI void glfwGetMonitorWorkarea(GLFWmonitor*, int* x, int* y, int* width, int* height)
{ glfwGetMonitorPos(nullptr, x, y); if (width) *width = g_monitor.mode.width; if (height) *height = g_monitor.mode.height; }
GLFWAPI const GLFWvidmode* glfwGetVideoMode(GLFWmonitor*) { return &g_monitor.mode; }
GLFWAPI const GLFWvidmode* glfwGetVideoModes(GLFWmonitor*, int* count) { if (count) *count = 1; return &g_monitor.mode; }
GLFWAPI void glfwGetMonitorPhysicalSize(GLFWmonitor*, int* width, int* height) { if (width) *width = 600; if (height) *height = 340; }
GLFWAPI void glfwGetMonitorContentScale(GLFWmonitor*, float* x, float* y) { if (x) *x = 1; if (y) *y = 1; }

GLFWAPI void glfwPollEvents(void) {}
GLFWAPI void glfwWaitEvents(void) { glfwPollEvents(); }
GLFWAPI void glfwWaitEventsTimeout(double) { glfwPollEvents(); }
GLFWAPI void glfwPostEmptyEvent(void) {}
// Some shared UI/GL code still asks GLFW for an entry point even though the
// PS4 renderer records the calls through the Vulkan/VideoOut backend.  Keep
// this symbol in the shim so the OpenOrbis target does not accidentally fall
// back to a desktop GLFW import.  Returning nullptr for an unknown symbol is
// the same contract as GLFW on the other platforms.
GLFWAPI GLFWglproc glfwGetProcAddress(const char* name)
{
    return name ? reinterpret_cast<GLFWglproc>(CaneVk::ProcAddress(name)) : nullptr;
}
GLFWAPI void glfwSwapBuffers(GLFWwindow*) { CaneVk::Present(); }
GLFWAPI void glfwSwapInterval(int) {}

GLFWAPI int glfwJoystickPresent(int jid) { return jid == GLFW_JOYSTICK_1 && readPad(g_lastPad) ? GLFW_TRUE : GLFW_FALSE; }
GLFWAPI int glfwJoystickIsGamepad(int jid) { return glfwJoystickPresent(jid); }
GLFWAPI const char* glfwGetJoystickName(int jid) { return glfwJoystickPresent(jid) ? "DualShock 4" : nullptr; }
GLFWAPI const char* glfwGetGamepadName(int jid) { return glfwGetJoystickName(jid); }
GLFWAPI const char* glfwGetJoystickGUID(int jid) { return glfwJoystickPresent(jid) ? "054C-05C4-PS4" : nullptr; }
GLFWAPI int glfwGetGamepadState(int jid, GLFWgamepadstate* state)
{
    if (!state || jid != GLFW_JOYSTICK_1) return GLFW_FALSE;
    std::memset(state, 0, sizeof(*state));
    OrbisPadData data{};
    if (!readPad(data)) return GLFW_FALSE;
    // Buttons and analog values are mapped directly from the OpenOrbis DS4 ABI.
    state->buttons[GLFW_GAMEPAD_BUTTON_A] = (data.buttons & ORBIS_PAD_BUTTON_CROSS) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_B] = (data.buttons & ORBIS_PAD_BUTTON_CIRCLE) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_X] = (data.buttons & ORBIS_PAD_BUTTON_SQUARE) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_Y] = (data.buttons & ORBIS_PAD_BUTTON_TRIANGLE) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_LEFT_BUMPER] = (data.buttons & ORBIS_PAD_BUTTON_L1) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_RIGHT_BUMPER] = (data.buttons & ORBIS_PAD_BUTTON_R1) != 0;
    // Click the pad to send Select, including R1 + Select for the debug menu.
    state->buttons[GLFW_GAMEPAD_BUTTON_BACK] = (data.buttons & ORBIS_PAD_BUTTON_TOUCH_PAD) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_LEFT_THUMB] = (data.buttons & ORBIS_PAD_BUTTON_L3) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_RIGHT_THUMB] = (data.buttons & ORBIS_PAD_BUTTON_R3) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_START] = (data.buttons & ORBIS_PAD_BUTTON_OPTIONS) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_DPAD_UP] = (data.buttons & ORBIS_PAD_BUTTON_UP) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_DPAD_RIGHT] = (data.buttons & ORBIS_PAD_BUTTON_RIGHT) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_DPAD_DOWN] = (data.buttons & ORBIS_PAD_BUTTON_DOWN) != 0;
    state->buttons[GLFW_GAMEPAD_BUTTON_DPAD_LEFT] = (data.buttons & ORBIS_PAD_BUTTON_LEFT) != 0;
    state->axes[GLFW_GAMEPAD_AXIS_LEFT_X] = (float(data.leftStick.x) - 128.0f) / 127.0f;
    state->axes[GLFW_GAMEPAD_AXIS_LEFT_Y] = (float(data.leftStick.y) - 128.0f) / 127.0f;
    state->axes[GLFW_GAMEPAD_AXIS_RIGHT_X] = (float(data.rightStick.x) - 128.0f) / 127.0f;
    state->axes[GLFW_GAMEPAD_AXIS_RIGHT_Y] = (float(data.rightStick.y) - 128.0f) / 127.0f;
    state->axes[GLFW_GAMEPAD_AXIS_LEFT_TRIGGER] = float(data.analogButtons.l2) / 255.0f;
    state->axes[GLFW_GAMEPAD_AXIS_RIGHT_TRIGGER] = float(data.analogButtons.r2) / 255.0f;
    return GLFW_TRUE;
}
GLFWAPI int glfwUpdateGamepadMappings(const char*) { return GLFW_TRUE; }
GLFWAPI const float* glfwGetJoystickAxes(int, int* count) { if (count) *count = 0; return nullptr; }
GLFWAPI const unsigned char* glfwGetJoystickButtons(int, int* count) { if (count) *count = 0; return nullptr; }
GLFWAPI const unsigned char* glfwGetJoystickHats(int, int* count) { if (count) *count = 0; return nullptr; }

GLFWAPI int glfwGetKey(GLFWwindow*, int) { return GLFW_RELEASE; }
GLFWAPI const char* glfwGetKeyName(int key, int) { static char text[2]{}; if (key >= 32 && key < 127) { text[0] = char(key); return text; } return nullptr; }
GLFWAPI int glfwGetKeyScancode(int key) { return key; }
GLFWAPI int glfwGetMouseButton(GLFWwindow*, int) { return GLFW_RELEASE; }
GLFWAPI void glfwGetCursorPos(GLFWwindow* window, double* x, double* y)
{ if (x) *x = window ? window->cursorX : 0; if (y) *y = window ? window->cursorY : 0; }
GLFWAPI void glfwSetCursorPos(GLFWwindow* window, double x, double y) { if (window) { window->cursorX = x; window->cursorY = y; } }
GLFWAPI int glfwGetInputMode(GLFWwindow* window, int mode) { return window && mode == GLFW_CURSOR ? window->cursorMode : 0; }
GLFWAPI void glfwSetInputMode(GLFWwindow* window, int mode, int value) { if (window && mode == GLFW_CURSOR) window->cursorMode = value; }
GLFWAPI int glfwRawMouseMotionSupported(void) { return GLFW_FALSE; }

GLFWAPI GLFWcursor* glfwCreateStandardCursor(int) { return new GLFWcursor; }
GLFWAPI void glfwDestroyCursor(GLFWcursor* cursor) { delete cursor; }
GLFWAPI void glfwSetCursor(GLFWwindow*, GLFWcursor*) {}
GLFWAPI void glfwSetClipboardString(GLFWwindow*, const char*) {}
GLFWAPI const char* glfwGetClipboardString(GLFWwindow*) { return ""; }

GLFWAPI GLFWerrorfun glfwSetErrorCallback(GLFWerrorfun callback) { return std::exchange(g_error, callback); }
GLFWAPI int glfwGetError(const char** description)
{ if (description) *description = g_errorDescription; const int result = g_errorCode; g_errorCode = GLFW_NO_ERROR; return result; }
GLFWAPI double glfwGetTime(void) { return std::chrono::duration<double>(std::chrono::steady_clock::now() - g_epoch).count(); }
GLFWAPI void glfwSetTime(double value) { g_epoch = std::chrono::steady_clock::now() - std::chrono::duration_cast<std::chrono::steady_clock::duration>(std::chrono::duration<double>(value)); }
GLFWAPI uint64_t glfwGetTimerValue(void) { return uint64_t(glfwGetTime() * 1000000.0); }
GLFWAPI uint64_t glfwGetTimerFrequency(void) { return 1000000; }
GLFWAPI void glfwGetVersion(int* major, int* minor, int* revision) { if (major) *major = 3; if (minor) *minor = 4; if (revision) *revision = 0; }
GLFWAPI const char* glfwGetVersionString(void) { return "SafeHouse OpenOrbis GLFW shim"; }
GLFWAPI int glfwGetPlatform(void) { return GLFW_PLATFORM_NULL; }
GLFWAPI int glfwPlatformSupported(int platform) { return platform == GLFW_PLATFORM_NULL; }
// The PS4 backend exposes Vulkan/VideoOut rather than desktop GL extensions.
// Returning false keeps the shared renderer on its portable code paths instead
// of advertising a desktop-only extension that cannot be provided by Orbis.
GLFWAPI int glfwExtensionSupported(const char*) { return GLFW_FALSE; }

GLFWAPI GLFWframebuffersizefun glfwSetFramebufferSizeCallback(GLFWwindow* w, GLFWframebuffersizefun cb) { return w ? std::exchange(w->framebuffer, cb) : nullptr; }
GLFWAPI GLFWwindowsizefun glfwSetWindowSizeCallback(GLFWwindow* w, GLFWwindowsizefun cb) { return w ? std::exchange(w->size, cb) : nullptr; }
GLFWAPI GLFWwindowfocusfun glfwSetWindowFocusCallback(GLFWwindow* w, GLFWwindowfocusfun cb) { return w ? std::exchange(w->focus, cb) : nullptr; }
GLFWAPI GLFWcursorposfun glfwSetCursorPosCallback(GLFWwindow* w, GLFWcursorposfun cb) { return w ? std::exchange(w->cursor, cb) : nullptr; }
GLFWAPI GLFWkeyfun glfwSetKeyCallback(GLFWwindow* w, GLFWkeyfun cb) { return w ? std::exchange(w->key, cb) : nullptr; }
GLFWAPI GLFWmousebuttonfun glfwSetMouseButtonCallback(GLFWwindow* w, GLFWmousebuttonfun cb) { return w ? std::exchange(w->mouse, cb) : nullptr; }
GLFWAPI GLFWscrollfun glfwSetScrollCallback(GLFWwindow* w, GLFWscrollfun cb) { return w ? std::exchange(w->scroll, cb) : nullptr; }
GLFWAPI GLFWjoystickfun glfwSetJoystickCallback(GLFWjoystickfun cb) { return std::exchange(g_joystick, cb); }
GLFWAPI void glfwSetWindowIcon(GLFWwindow*, int, const GLFWimage*) {}
GLFWAPI void glfwRequestWindowAttention(GLFWwindow*) {}
GLFWAPI GLFWmonitorfun glfwSetMonitorCallback(GLFWmonitorfun cb) { return cb; }

} // extern "C"
