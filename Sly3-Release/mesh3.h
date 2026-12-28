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
struct SCENE;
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
struct Placement {
    std::shared_ptr<GLOBSET> geometry;
    size_t index;
    int object;
    bool share, copyLit;
};
// Reserve the close-up geometry first, independently of class load order.
enum class Pass { All, Environment, Player, Companion };
void Place(std::vector<Placement>& batch,int world,size_t& sceneBytes,Pass pass=Pass::All);
bool DeferActor(const GLOBSET& source,int object,int world);
bool FocusActors(SCENE& scene,int world,size_t player);
void AnimateCoats(SCENE& scene,const glm::vec3& cam,float dt,int frame);
struct Range { uint32_t first, count; };
// Optional silhouette data appended after a cel's native edges. As with
// surface triangles, each detail level uses one contiguous draw range.
struct Border {
    struct Point {
        glm::vec3 position{};
        uint8_t joints[4]{}, weights[4]{};
    };
    Range stock{}, hd{}, close{};
    bool skinned=true;
    std::vector<Point> points;
};
Range BorderRange(const GLOB&,const glm::mat4&,const glm::vec3&,
                  const std::vector<glm::mat4>* bones);
const Range* Ranges(const GLOB&,const glm::mat4&,const glm::vec3&,
                    const std::vector<glm::mat4>* bones);
}
