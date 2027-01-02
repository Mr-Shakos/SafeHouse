#include "usb_service.h"

#include <orbis/Sysmodule.h>
#include <orbis/libkernel.h>
#include <algorithm>
#include <array>
#include <cerrno>
#include <cstring>
#include <fcntl.h>
#include <sys/stat.h>
#include <type_traits>
#include <unistd.h>

namespace cane::ps4 {
namespace {
struct Directory {
    int fd;
    explicit Directory(const std::filesystem::path& path, std::error_code& ec)
        : fd(open(path.c_str(), O_RDONLY | O_DIRECTORY | O_NOFOLLOW)) {
        if (fd < 0) ec = std::error_code(errno, std::generic_category());
        else ec.clear();
    }
    ~Directory() { if (fd >= 0) close(fd); }
};

// This library is optional. Do not make the launch of an installed game
// depend on USB support. Only use the PS4 application's USB storage service.
// OpenOrbis 0.5.4's UsbStorage.h has placeholder parameter lists. The public
// ps4_stub_lib_maker_v2/include/usb_storage.h declarations include the
// reserved pointer and length on the map and unmap requests.
struct Service {
    int (*init)(void*) = nullptr;
    int (*term)() = nullptr;
    int (*list)(uint32_t*, int32_t*) = nullptr;
    int (*map)(uint32_t, const char*, int32_t, uint64_t, char*, uint64_t*, const void*, size_t) = nullptr;
    int (*unmap)(uint32_t, const char*, const void*, size_t) = nullptr;
    bool loaded = false, started = false;

    ~Service() {
        if (started) term();
        if (loaded) sceSysmoduleUnloadModule(ORBIS_SYSMODULE_USB_STORAGE);
    }

    bool start(UsbServiceStatus& state) {
        state.step = "Module";
        if (sceSysmoduleIsLoaded(ORBIS_SYSMODULE_USB_STORAGE) != 0) {
            state.code = sceSysmoduleLoadModule(ORBIS_SYSMODULE_USB_STORAGE);
            if (state.code != 0) return false;
            loaded = true;
        }
        // Resolve just the five optional exports of this application's
        // loaded libSceUsbStorage. Older systems can lack the module.
        std::array<OrbisKernelModule, 512> modules{};
        size_t count = 0;
        state.step = "Service";
        state.code = sceKernelGetModuleList(modules.data(), modules.size(), &count);
        if (state.code != 0) return false;
        for (size_t i = 0; i < std::min(count, modules.size()); ++i) {
            OrbisKernelModuleInfo info{};
            info.size = sizeof(info);
            if (sceKernelGetModuleInfo(modules[i], &info) != 0) continue;
            info.name[sizeof(info.name) - 1] = 0;
            if (std::strcmp(info.name, "libSceUsbStorage.sprx") && std::strcmp(info.name, "libSceUsbStorage")) continue;
            auto load = [&](const char* name, auto& function) {
                void* symbol = nullptr;
                state.code = sceKernelDlsym(modules[i], name, &symbol);
                if (state.code != 0 || !symbol) return false;
                function = reinterpret_cast<std::remove_reference_t<decltype(function)>>(symbol);
                return true;
            };
            if (!load("sceUsbStorageInit", init) || !load("sceUsbStorageTerm", term) ||
                !load("sceUsbStorageGetDeviceList", list) || !load("sceUsbStorageRequestMap", map) ||
                !load("sceUsbStorageRequestUnmap", unmap)) return false;
            state.step = "Init";
            state.code = init(nullptr);
            started = state.code == 0;
            return started;
        }
        return false;
    }
};

struct Mapping {
    std::shared_ptr<Service> owner;
    uint32_t id = 0;
    const char* directory = nullptr;
    std::filesystem::path root;
    ~Mapping() {
        if (directory) owner->unmap(id, directory, nullptr, 0);
    }
};
} // namespace

bool usbDirectory(const std::filesystem::path& dir, std::error_code& ec) {
    Directory handle(dir, ec);
    if (handle.fd < 0) return false;
    struct stat status{};
    if (fstat(handle.fd, &status) == 0) return S_ISDIR(status.st_mode);
    ec = std::error_code(errno, std::generic_category());
    return false;
}

void visitUsbDirectory(const std::filesystem::path& dir, std::error_code& ec, const UsbFileVisitor& visit) {
    Directory handle(dir, ec);
    if (handle.fd < 0) return;
    alignas(8) char data[8192];
    for (;;) {
        const int n = sceKernelGetdents(handle.fd, data, sizeof(data));
        if (n == 0) return;
        if (n < 0 || size_t(n) > sizeof(data)) {
            ec = std::error_code(n < 0 ? n : EIO, std::generic_category());
            return;
        }
        if (!usbRecords(data, size_t(n), dir, ec, visit)) return;
    }
}

void visitUsbStorage(const std::atomic<bool>& stop, UsbServiceStatus& state, const UsbVisitor& visit) {
    auto service = std::make_shared<Service>();
    if (stop || !service->start(state)) return;
    std::array<uint32_t, 32> devices{};
    int32_t count = 8;
    state.step = "List";
    state.code = service->list(devices.data(), &count);
    if (state.code != 0 || count < 0 || count > 8) return;
    state.devices = count;
    state.step.clear();
    for (int32_t i = 0; i < count && !stop; ++i) {
        for (size_t j = 0; j < std::size(usbFolders); ++j) {
            const char* folder = usbFolders[j];
            if (stop) return;
            auto m = std::make_shared<Mapping>();
            m->owner = service;
            m->id = devices[i];
            std::array<char, 1024> output{};
            uint64_t features = 0;
            const int rc = service->map(m->id, folder, 0, 0, output.data(), &features, nullptr, 0);
            if (rc != 0) {
                state.record(i, j, rc);
                continue;
            }
            m->directory = folder;
            const auto length = strnlen(output.data(), output.size());
            std::string path(output.data(), length);
            if (!path.empty() && path.back() == '/') path.pop_back();
            if (!usbMountName(path)) {
                state.results[i][j] = "Path";
                continue;
            }
            m->root = path;
            const auto outcome = visit(UsbMount(m, &m->root));
            if (outcome == UsbVisit::Found) {
                state.results[i][j] = "Read";
                break;
            }
            state.results[i][j] = outcome == UsbVisit::Empty ? "No match" : "Open failed";
        }
    }
}
} // namespace cane::ps4
