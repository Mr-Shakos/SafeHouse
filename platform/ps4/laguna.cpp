#include "laguna.h"
#include "packs.h"
#include "ps4_laguna.h"
#include "../vulkan/gl_vulkan.h"

namespace ps4packs {
static std::string profile(const std::string& file) {
    std::ifstream in(file, std::ios::binary | std::ios::ate);
    const auto n = in.tellg();
    if (n <= 0 || n > 256 * 1024) return {};
    std::string s(size_t(n), '\0');
    in.seekg(0);
    if (!in.read(s.data(), s.size())) return {};
    std::string normalized;
    normalized.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i)
        if (!(s[i]=='\r' && i+1<s.size() && s[i+1]=='\n')) normalized += s[i];
    if (normalized == laguna::dorataSource || normalized == laguna::stormSource) return normalized;
    return {};
}
bool supportedShader(const std::string& path) { return !profile(path).empty(); }
std::string selectedShader() {
    const auto path = selectedPath(true);
    return path.empty() ? std::string{} : profile(path + "/post.frag");
}
std::string selectedResources() { return selectedPath(false); }
unsigned createShader(const std::string& source) {
    using namespace laguna;
    if (source == dorataSource)
        return CaneVk::CreatePostEffectV2(vertex, sizeof vertex, dorata, sizeof dorata);
    if (source == stormSource)
        return CaneVk::CreatePostEffectV2(vertex, sizeof vertex, storm, sizeof storm);
    return 0;
}
}
