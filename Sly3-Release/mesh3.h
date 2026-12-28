#pragma once
#include <glm/glm.hpp>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <memory>
#include <string_view>
#include <vector>

struct GLOB;
struct GLOBSET;
namespace sly3::mesh {

// Only RunGame opens a session. The editor, isolated Test World and command
// tools keep their original objects, even inside a long-lived launcher host.
class Session {
public:
    Session(const std::filesystem::path& mods,std::string_view region);
    void start();
    ~Session();
    Session(const Session&)=delete;
    Session& operator=(const Session&)=delete;
};

bool Active();
uint32_t Lookup(const uint8_t* source,size_t size);
void Place(std::shared_ptr<GLOBSET>& placement,int world,int object,size_t& sceneBytes);
struct Range { uint32_t first, count; };
const Range* Ranges(const GLOB&,const glm::mat4&,const glm::vec3&,
                    const std::vector<glm::mat4>* bones);
}
