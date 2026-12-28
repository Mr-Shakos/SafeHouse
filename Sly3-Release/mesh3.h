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
// Zero means that the active backend has no vertex texel ceiling.
size_t VertexLimit();
uint32_t Lookup(const uint8_t* source,size_t size);
void Place(std::shared_ptr<GLOBSET>& placement,int world,int object,size_t& sceneBytes);
struct Range { uint32_t first, count; };
// Optional silhouette data appended after a cel's native edges. As with
// surface triangles, each detail level uses one contiguous draw range.
struct Border {
    struct Point {
        glm::vec3 position{};
        uint8_t joints[4]{}, weights[4]{};
    };
    Range stock{}, hd{}, close{};
    std::vector<Point> points;
};
Range BorderRange(const GLOB&,const glm::mat4&,const glm::vec3&,
                  const std::vector<glm::mat4>* bones);
const Range* Ranges(const GLOB&,const glm::mat4&,const glm::vec3&,
                    const std::vector<glm::mat4>* bones);
}
