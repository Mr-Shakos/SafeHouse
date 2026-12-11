// Static model replacement for the native Sly 3 map editor. The generated GLOBSET uses
// the same type-0 BRX layout as glob.cpp and the shader table already owned by its group.
#include "editor_impl.h"

#if SLY3_EDITOR
#include "glob.h"
#include "core/model.h"

#include <bit>
#include <limits>

namespace edimpl
{
namespace
{
namespace md = ce::model;
constexpr std::size_t kMaxTriangles = 32768;
constexpr std::size_t kBatchVertices = 255;
constexpr float kNoValue = std::numeric_limits<float>::max();

struct Writer
{
    std::vector<uint8_t> bytes;
    void Byte(uint8_t v) { bytes.push_back(v); }
    void Short(uint16_t v) { Byte(uint8_t(v)); Byte(uint8_t(v >> 8)); }
    void Word(uint32_t v) { Short(uint16_t(v)); Short(uint16_t(v >> 16)); }
    void Float(float v) { Word(std::bit_cast<uint32_t>(v)); }
    void Vector(const glm::vec3& v) { Float(v.x); Float(v.y); Float(v.z); }
};

struct Vertex
{
    glm::vec3 pos{0.0f};
    glm::vec3 normal{0.0f};
    glm::vec2 uv{0.0f};
};

glm::vec3 GameAxes(const glm::vec3& v) { return {v.x, -v.z, v.y}; }

bool CollectTriangles(const md::Scene& scene, std::vector<Vertex>& vertices, std::string& error)
{
    vertices.reserve(scene.triangles() * 3);
    for (const md::Mesh& mesh : scene.meshes)
        for (const md::Primitive& prim : mesh.prims)
            for (std::size_t i = 0; i < prim.idx.size(); i += 3)
            {
                std::array<Vertex, 3> triangle{};
                for (std::size_t k = 0; k < triangle.size(); ++k)
                {
                    const uint32_t index = prim.idx[i + k];
                    Vertex& v = triangle[k];
                    v.pos = 100.0f * GameAxes(prim.pos[index]); // glTF metres to game centimetres
                    if (!prim.nrm.empty()) v.normal = GameAxes(prim.nrm[index]);
                    if (!prim.uv.empty()) v.uv = {prim.uv[index].x, 1.0f - prim.uv[index].y};
                    if (!(std::abs(v.pos.x) <= 1e7f && std::abs(v.pos.y) <= 1e7f && std::abs(v.pos.z) <= 1e7f) ||
                        !std::isfinite(glm::dot(v.normal, v.normal)) || !std::isfinite(v.uv.x) || !std::isfinite(v.uv.y))
                    { error = "GLB has non-finite attributes or positions outside the supported range"; return false; }
                }
                const glm::vec3 face = glm::cross(triangle[1].pos - triangle[0].pos, triangle[2].pos - triangle[0].pos);
                const float length = glm::length(face);
                if (!std::isfinite(length) || length <= 0.0f)
                { error = "GLB has a degenerate triangle"; return false; }
                for (Vertex& v : triangle)
                {
                    const float normalLength = glm::length(v.normal);
                    v.normal = normalLength > 0.0f ? v.normal / normalLength : face / length;
                    vertices.push_back(v);
                }
            }
    return true;
}

std::vector<uint8_t> EncodeMesh(const std::vector<Vertex>& vertices, const GLOB& source, const SUBGLOB& material)
{
    glm::vec3 lo = vertices.front().pos, hi = lo;
    for (const Vertex& v : vertices) { lo = glm::min(lo, v.pos); hi = glm::max(hi, v.pos); }
    const glm::vec3 center = 0.5f * (lo + hi);
    float radius = 0.0f;
    for (const Vertex& v : vertices) radius = std::max(radius, glm::length(v.pos - center));

    Writer w;
    w.bytes.reserve(100 + vertices.size() * 39);
    // LoadGlobsetFromBrx: draw records, shared bounds, no animation/ID tables, one glob.
    w.Byte(0); w.Vector(center); w.Float(radius); w.Byte(0); w.Byte(0); w.Short(1);
    // Region/condition counts, type 0, no glob-local instances, inherited owner and draw phase.
    w.Byte(0); w.Byte(0); w.Byte(0); w.Short(0); w.Short(uint16_t(source.oidOwner));
    const float zOrder = (source.grfGroup & 0x400)
        ? std::copysign(std::sqrt(std::abs(source.gZOrder)), source.gZOrder) : kNoValue;
    w.Byte(uint8_t(source.rp3)); w.Float(zOrder); w.Word(uint32_t(source.n0)); w.Byte(0);
    w.Vector(center); w.Float(radius); w.Word(source.u14); w.Float(source.sMRD);
    w.Byte(0); w.Byte(0); // no bones, inline mesh data
    w.Float(source.uFog); w.Byte(uint8_t(source.rtck));
    // LoadGlobMesh0FromBrx: stock lighting/sidedness, no SAA, view-angle block or colour tables.
    w.Byte(source.grfMesh3 & 0x83); w.Byte(0xff); w.Byte(0xff); w.Byte(0);
    w.Short(uint16_t((vertices.size() + kBatchVertices - 1) / kBatchVertices));

    const bool lit = (source.grfMesh3 & 1) || material.pshd->shdk == 1 || material.pshd->shdk == 7;
    const uint32_t rgba = lit ? 0xffffffffu : 0xff808080u;
    for (std::size_t begin = 0; begin < vertices.size(); begin += kBatchVertices)
    {
        const uint32_t count = uint32_t(std::min(kBatchVertices, vertices.size() - begin));
        w.Byte(1);
        w.Word(count); w.Word(material.ishdFile); w.Word(material.grf & 7);
        w.Byte(uint8_t(count));
        for (uint32_t i = 0; i < count; ++i) w.Vector(vertices[begin + i].pos);
        for (uint32_t i = 0; i < count; ++i) { w.Float(vertices[begin + i].uv.x); w.Float(vertices[begin + i].uv.y); }
        for (uint32_t i = 0; i < count; ++i) w.Vector(vertices[begin + i].normal);
        for (uint32_t i = 0; i < count; ++i) w.Word(rgba);
        w.Byte(1); // per-vertex alpha

        // Every third strip vertex completes one independent triangle. Odd strip-end indices flip winding.
        std::array<uint8_t, 32> adc{};
        for (uint32_t i = 0; i < count; i += 3)
        {
            const uint32_t swap = i & 1;
            w.Byte(uint8_t(i + swap)); w.Byte(uint8_t(i + 1 - swap)); w.Byte(uint8_t(i + 2));
            adc[i / 8] |= uint8_t(1u << (i % 8));
            adc[(i + 1) / 8] |= uint8_t(1u << ((i + 1) % 8));
        }
        const std::size_t maskBytes = ((count + 31) / 32) * 4;
        w.bytes.insert(w.bytes.end(), adc.begin(), adc.begin() + maskBytes);
    }
    w.Short(0); // no sphere sets: this glob uses its own draw bounds
    return std::move(w.bytes);
}

std::size_t TriangleCount(const GLOBSET& model)
{
    std::size_t count = 0;
    for (const GLOB& g : model.aglob) count += g.aindex.size() / 3;
    return count;
}
} // namespace

bool CEditor::FFieldRange(LO* plo, EDITFK fk, std::string& rel, std::size_t& ib, std::size_t& cb) const
{
    const auto it = m_mpobj.find(plo);
    if (it == m_mpobj.end()) return false;
    const int field = fk == EDITFK_Globset ? it->second.iglobset : fk == EDITFK_Soes ? it->second.isoes : -1;
    if (field < 0 || std::size_t(field) >= m_rec.afield.size()) return false;
    const EDITFIELD& f = m_rec.afield[std::size_t(field)];
    if (f.ibEnd <= f.ib) return false;
    cb = f.ibEnd - f.ib;
    return FLocate(f.ib, cb, rel, ib);
}

void CEditor::PrintModelInfo(LO* plo)
{
    const auto* alo = dynamic_cast<const ALO*>(plo);
    if (!alo || !alo->pglobset) { Status("model: the selection has no loaded mesh"); return; }
    Status("model info oid=" + std::to_string(alo->oid) + " triangles=" +
        std::to_string(TriangleCount(*alo->pglobset)) + " globs=" + std::to_string(alo->pglobset->aglob.size()));
}

bool CEditor::FImportModel(const std::string& path, LO* plo, bool newObject, std::string& error)
{
    if (newObject) { error = "Sly 3 static mesh import requires an existing object"; return false; }
    const auto* alo = dynamic_cast<const ALO*>(plo);
    std::string rel;
    std::size_t ib = 0, cb = 0;
    if (!alo || !alo->pglobset || !FFieldRange(plo, EDITFK_Globset, rel, ib, cb) || !rel.ends_with("/Objects.bin"))
    { error = "select an object with a native model stored in a world group"; return false; }

    const GLOBSET& old = *alo->pglobset;
    if (old.fNoDraw || !old.apsaa.empty() || !old.aids.empty())
    { error = "the target has level geometry, shader animation or keyed mesh data"; return false; }
    const GLOB* source = nullptr;
    const SUBGLOB* material = nullptr;
    for (const GLOB& glob : old.aglob)
    {
        if (glob.cbone != 0) { error = "the target is skinned"; return false; }
        if (glob.fNoMesh) { error = "the target streams keyed mesh data"; return false; }
        // The GLB describes the entire replacement; it includes any visual copies the author wants.
        // World proxies still place this group's object. These glob-local copies are not world proxies.
        if (source || glob.fMatrix || glob.iglobTemplate >= 0 || glob.meshk != MESHK_Strips || !glob.fDraw ||
            glob.fHidden || glob.pwrbg || glob.rtck != -1 || (glob.grfMesh3 & 0x60)) continue;
        for (const SUBGLOB& sub : glob.asubglob)
            if (sub.pshd && !sub.psaa && sub.indexCount > 0)
            {
                source = &glob;
                material = &sub;
                break;
            }
    }
    if (!source) { error = "the target has no drawable static surface with an existing group shader"; return false; }

    const auto file = ce::pathOf(path);
    if (!file.is_absolute()) { error = "use an absolute path to the replacement GLB"; return false; }
    md::Scene scene;
    if (!md::loadStaticGlb(file, kMaxTriangles, scene, error)) return false;
    std::vector<Vertex> vertices;
    if (!CollectTriangles(scene, vertices, error)) return false;
    const std::size_t triangles = vertices.size() / 3;
    const uint32_t shaderIndex = material->ishdFile;
    const auto bytes = EncodeMesh(vertices, *source, *material);

    const int oid = alo->oid;
    const auto sizeFields = EnclosingSizeFields(rel, ib);
    if (sizeFields.empty()) { error = "could not locate the native model record's size fields"; return false; }
    m_proj.begin("Replace model " + std::to_string(oid), true);
    const bool edited = m_proj.spliceBytes(rel, ib, cb, bytes, sizeFields);
    m_proj.end();
    if (!edited) { error = "could not write the replacement to " + rel; return false; }
    Reload(oid);
    const auto* loaded = dynamic_cast<const ALO*>(m_plSel);
    const GLOBSET* model = loaded ? loaded->pglobset.get() : nullptr;
    const bool verified = model && model->aglob.size() == 1 && TriangleCount(*model) == triangles &&
        std::all_of(model->aglob[0].asubglob.begin(), model->aglob[0].asubglob.end(), [shaderIndex](const SUBGLOB& sub) {
            return sub.pshd && sub.ishdFile == shaderIndex;
        });
    if (!verified)
    {
        // Reload rolls back parse failures. Roll back here only when our data survived the reload.
        const auto* part = m_proj.partRef(rel);
        if (part && ib <= part->size() && bytes.size() <= part->size() - ib &&
            std::equal(bytes.begin(), bytes.end(), part->begin() + ib))
        {
            m_proj.undo();
            Reload(oid);
        }
        error = "Sly 3 could not reload the replacement mesh";
        return false;
    }
    Status("model import ok oid=" + std::to_string(oid) + " triangles=" + std::to_string(triangles));
    return true;
}
} // namespace edimpl
#endif
