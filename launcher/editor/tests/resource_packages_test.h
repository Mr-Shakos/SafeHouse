// Included beside the shared synthetic ZIP test helpers. No disc data.
namespace res = cane::mods::resource;

// Model Python's offset-only ZIP64 entry without checking a multi-GB
// fixture into Git. All compressed and expanded sizes still fit in 32 bits.
std::string withZip64Offset(std::string zip,uint64_t offset) {
    const auto at=zip.find("PK\1\2");
    const auto end=zip.rfind("PK\5\6");
    if (at==zip.npos || end==zip.npos || at+46>end) throw std::runtime_error("ZIP64 test fixture");
    auto byte=[&](size_t i){return (unsigned char)zip.at(i);};
    const auto extra=at+46+byte(at+28)+256*byte(at+29);
    if (byte(at+30) || byte(at+31)) throw std::runtime_error("unexpected extra fields");
    const uint32_t size=uint32_t(end-at)+12;
    for (unsigned i=0;i<4;++i) {
        zip.at(end+12+i)=char(size>>(i*8));
        zip.at(at+42+i)=char(255);
    }
    zip.at(at+30)=12;
    std::string info("\1\0\10\0",4);
    for (unsigned i=0;i<8;++i) info.push_back(char(offset>>(i*8)));
    zip.insert(extra,info);
    return zip;
}

std::vector<Entry> makeResources(const std::string& version, bool effects=true) {
    unsigned char pixels[4*4*4]{};
    pixels[0]=static_cast<unsigned char>(version.at(0));
    size_t len=0;
    auto* data=tdefl_write_image_to_png_file_in_memory(pixels,4,4,4,&len);
    if (!data) throw std::runtime_error("PNG fixture");
    const std::string png(static_cast<char*>(data), len);
    mz_free(data);
    const auto f="ResourcePacks/brick/Textures/1x1_1234567890abcdef.png";
    std::vector<Entry> files{{f,png}};
    if (effects) {
        files.push_back({"ResourcePacks/brick/Materials/rough.png",png});
        files.push_back({"ResourcePacks/brick/Materials.json",
            R"({"format":1,"materials":{"1x1_1234567890abcdef.png":{"atlas":"rough"}}})"});
        files.push_back({"ShaderPacks/evening/post.frag","vec3 sfShade(vec3 rgb, vec2 uv){return rgb;}"});
    }
    std::string sums;
    for (const auto& file:files) sums+=res::digest(file.data)+"  "+file.name+"\n";
    nlohmann::json doc={{"format","safehouse-mod"},{"format_version",1},{"id","brick"},{"game","sly3"},
                        {"regions",{"Europe","USA"}},{"version",version},{"author","Artist"},
                        {"resource_pack",{{"format",1},{"textures",1},{"materials",int(effects)},
                         {"preset",effects?"evening":""},{"index_sha256",res::digest(sums)}}}};
    files.push_back({"SHA256SUMS",sums});
    files.push_back({"mod.json",doc.dump()});
    return files;
}

std::string validMeshBytes() {
    std::string bytes(96,'\0');
    bytes.replace(0,6,"SHMESH");
    bytes[6]=1; bytes[8]=1; bytes[32]=1; bytes[64]=16;
    bytes[80]=3; bytes[81]=1; bytes[82]=1; bytes[83]=3; bytes[84]=60;
    return bytes;
}

std::vector<Entry> makeMeshes(const std::string& id,const std::string& version,
                              const std::string& bytes=validMeshBytes(),unsigned count=1) {
    const auto path="ResourcePacks/"+id+"/Meshes.bin";
    const auto sums=res::digest(bytes)+"  "+path+"\n";
    res::Json doc={{"format","safehouse-mod"},{"format_version",1},{"id",id},{"game","sly3"},
                   {"regions",{"Europe","USA"}},{"version",version},
                   {"resource_pack",{{"format",2},{"meshes",count},{"index_sha256",res::digest(sums)}}}};
    return {{path,bytes},{"SHA256SUMS",sums},{"mod.json",doc.dump()}};
}

// Two regional source records share one indexed, independently verified model.
std::string testQuad() {
    // One four-corner section and two triangles. Each corner keeps a distinct
    // barycentric reference and the same unit normal.
    std::string bytes(16+4*28+6*2,'\0');
    bytes[2]=4; bytes[3]=4; bytes[4]=3; bytes[8]=2; bytes[12]=4;
    for (unsigned i=0;i<4;i++) {
        const auto start=16+28*i;
        bytes[start]=char(i);
        if (i%2) { bytes[start+10]=char(128);bytes[start+11]=63; }
        if (i>=2) { bytes[start+14]=char(128);bytes[start+15]=63; }
        bytes[start+24]=char(255); bytes[start+25]=127;
    }
    const unsigned refs[]={0,1,2,2,1,3};
    for (unsigned i=0;i<6;i++) bytes[128+2*i]=char(refs[i]);
    return bytes;
}

std::vector<Entry> makePagedMeshes(const std::string& page=testQuad()) {
    std::string bytes(160,'\0');
    bytes.replace(0,6,"SHMESH");
    bytes[6]=2; bytes[8]=2; bytes[16]=1;
    for (unsigned i=0;i<2;++i) {
        const unsigned off=32+64*i;
        bytes[off]=char(i+1); bytes[off+32]=16;
        bytes[off+40]=1; bytes[off+44]=char(page.size());
        bytes[off+48]=char(i+1); bytes[off+49]=3; bytes[off+50]=2; bytes[off+51]=4;
    }
    const std::string name="ResourcePacks/roof/Meshes.bin",part="ResourcePacks/roof/Meshes/1.bin";
    const auto index=res::digest(bytes)+"  "+name+"\n"+res::digest(page)+"  "+part+"\n";
    res::Json doc={{"format","safehouse-mod"},{"format_version",1},{"id","roof"},{"game","sly3"},
                   {"regions",{"Europe","USA"}},{"version","3.0.0"},
                   {"resource_pack",{{"format",3},{"meshes",2},{"pages",1},{"index_sha256",res::digest(index)}}}};
    // The Studio streaming writer produces the individual pages first.
    return {{part,page},{name,bytes},{"mod.json",doc.dump()},{"SHA256SUMS",index}};
}

void meshPackages(const World& world) {
    const auto dir=world.root/"mesh-tests";
    fs::create_directory(dir);
    World w{dir,dir/"Mods",dir/"mesh.sly3mod"};
    const auto& root=w.mods;
    const auto prefs=root/".slyforge/mesh-pack.json";
    const auto live=root/"ResourcePacks/roof";
    const auto previous=res::backup(root,"roof")/"ResourcePacks/roof";
    auto review=[&](const std::string& region="USA") {
        res::zip::Contents c;
        res::zip::open(c,w.archive);
        return res::reviewInstall(c,w.archive,root,region);
    };
    auto apply=[&](const res::Review& r,bool enable=true) {
        res::Progress p;
        res::apply(root,r,p,enable,true);
        check(p.committed,"mesh transaction committed");
    };
    auto reject=[](auto operation,const char* why) {
        try { operation(); check(false,why); } catch (const std::exception&) {}
    };
    const auto files=makeMeshes("roof","1.0.0");
    const auto first=zipOf(files);
    w.refused("mesh cannot become overlay",first);
    w.refused("mesh exceeds 48 MiB",withSize(first,files.front().name,48u*1024*1024+1),[&]{review();});
    for (unsigned n : {0u,2u,524289u})
        w.refused("mesh record count",zipOf(makeMeshes("roof","1.0.0",validMeshBytes(),n)),[&]{review();});
    // A compact arch is a reference to one original edge and a signed
    // displacement. Unlike a full surface it cannot advertise a film LOD.
    auto arch=validMeshBytes();
    arch[81]=4; arch[72]=96; arch[76]=16; arch[84]=0;
    arch.resize(112,0);
    arch[103]=0x3e; // offset.x = 0.125 (IEEE-754 little endian)
    write(w.archive,zipOf(makeMeshes("roof","1.0.0",arch)));
    check(review().info.meshes==1,"could not review arch controls");
    for (const auto& field:std::vector<std::pair<size_t,int>>{{103,0},{76,15},{83,4},{85,1}}) {
        auto changed=arch;
        changed[field.first]=char(field.second);
        w.refused("invalid arch",zipOf(makeMeshes("roof","1.0.0",changed)),[&]{review();});
    }
    auto rolled=validMeshBytes();
    rolled[81]=5; rolled[84]=0; rolled[85]=100;
    write(w.archive,zipOf(makeMeshes("roof","1.0.0",rolled)));
    check(review().info.meshes==1,"could not review a rounded open prop");
    rolled[85]=0;
    w.refused("missing bevel",zipOf(makeMeshes("roof","1.0.0",rolled)),[&]{review();});
    auto invalid=validMeshBytes();
    invalid[0]='?';
    const auto malformed=makeMeshes("roof","1.0.0",invalid);
    w.refused("mesh invalid, hashes valid",zipOf(malformed),[&]{review();});
    auto wrong=files;
    wrong.front().data=invalid;
    w.refused("mesh checksum",zipOf(wrong),[&]{review();});
    wrong=files;
    wrong[1].data[0]^=1;
    w.refused("mesh index checksum",zipOf(wrong),[&]{review();});
    for (auto field:{"textures","materials","preset","behavior"}) {
        auto doc=res::Json::parse(files.back().data);
        doc["resource_pack"][field]=0;
        reject([&]{res::describe(doc.dump());},"mesh manifest accepted an extra field");
    }
    auto duplicate=files.back().data;
    duplicate.insert(duplicate.find("\"meshes\""),"\"meshes\":2,");
    reject([&]{res::describe(duplicate);},"mesh manifest accepted duplicate counts");
    reject([&]{res::readMeshSelection(R"({"selected":"roof","selected":"","identity":""})");},
           "duplicate mesh selection");
    for (const char* extra:{"ResourcePacks/roof/Materials.json","files/x","binaries/main.wasm","ShaderPacks/evening/post.frag"}) {
        wrong=files;
        wrong.push_back({extra,"no"});
        w.refused("mesh extra file",zipOf(wrong),[&]{review();});
    }
    write(w.archive,first);
    const auto one=review("Europe v1.00");
    check(one.info.mesh() && one.info.meshes==1 && !one.info.textures && one.info.preset.empty() &&
          review().info.identity==one.info.identity && !fs::exists(root),"one mesh review for PAL and USA");
    reject([&]{review("Japan");},"mesh unsupported region");
    write(w.archive,zipOf(makeResources("1.0.0")));
    apply(review());
    const auto textures=read(root/".slyforge/resource-pack.json");
    const auto shader=read(root/".slyforge/shader-engine.json");
    write(w.archive,zipOf(makeMeshes("brick","2.0.0")));
    reject([&]{review();},"mesh cannot replace texture pack");
    write(w.archive,first);
    apply(one,false);
    check(res::meshChoice(root).empty() && !fs::exists(live/"Textures") &&
          read(live/"Meshes.bin")==validMeshBytes() && !fs::exists(root/"Packages/roof"),"standalone mesh installation");
    reject([&]{res::selectMesh(root,"brick");},"texture pack selected as mesh");
    write(prefs,"{}");
    reject([&]{res::selectMesh(root,"roof");},"unknown mesh settings overwritten");
    check(read(prefs)=="{}","unknown mesh settings preserved");
    fs::remove(prefs);
    for (const auto& entry:malformed) write(root/entry.name,entry.data);
    reject([&]{res::selectMesh(root,"roof");},"invalid geometry activated with matching hashes");
    check(!fs::exists(prefs),"failed mesh selection wrote a preference");
    for (const auto& entry:files) write(root/entry.name,entry.data);
    res::selectMesh(root,"roof");
    const auto saved=read(prefs);
    check(res::meshChoice(root)=="roof" && res::readMeshSelection(saved).identity==one.info.identity &&
          review().same,"mesh choice bound to installed manifest");
    const auto next=makeMeshes("roof","2.0.0");
    write(w.archive,zipOf(next));
    const auto two=review();
    write(live/"personal.txt","private");
    reject([&]{apply(two);},"foreign mesh file lost on update");
    check(read(live/"personal.txt")=="private" && read(prefs)==saved,"failed mesh update preserved live files");
    fs::remove(live/"personal.txt");
    apply(two);
    check(res::readMeshSelection(read(prefs)).identity==two.info.identity && read(previous/"mod.json")==files.back().data,
          "mesh update refreshed identity and kept a backup");
    write(prefs,saved);
    check(res::meshChoice(root).empty(),"a stale choice must not activate a different mesh version");
    res::selectMesh(root,"roof");
    for (const auto& entry:malformed) write(res::backup(root,"roof")/entry.name,entry.data);
    reject([&]{apply(res::reviewChange(root,"roof",res::Action::Restore));},"invalid mesh geometry restored");
    for (const auto& entry:files) write(res::backup(root,"roof")/entry.name,entry.data);
    apply(res::reviewChange(root,"roof",res::Action::Restore));
    check(read(prefs)==saved && read(live/"mod.json")==files.back().data,"rollback restored mesh identity");
    res::selectMesh(root,"");
    apply(res::reviewChange(root,"roof",res::Action::Restore),false);
    check(res::readMeshSelection(read(prefs)).id.empty() && res::meshChoice(root).empty(),"rollback enabled a disabled mesh");
    res::selectMesh(root,"roof");
    write(w.archive,zipOf(makeMeshes("arch","1.0.0")));
    apply(review(),false);
    apply(res::reviewChange(root,"arch",res::Action::Remove));
    check(res::meshChoice(root)=="roof","removing another mesh cleared the active choice");

    // Interrupt removal after publishing the empty choice, before commit.
    const auto stage=res::zip::stagingDirectory(res::store(root));
    for (auto key:{"old","discard"}) fs::create_directories(stage/key/"ResourcePacks");
    res::Json plan={{"id","roof"},{"preset",""},{"stage",stage.filename().string()},
                    {"action",int(res::Action::Remove)},{"current",two.info.identity},
                    {"new",two.info.identity},{"previous",one.info.identity}};
    res::stageMeshChoice(plan,root,stage,two.info,false);
    res::Transaction interrupted(root,plan);
    for (size_t i=0;i<interrupted.moves.size();++i) {
        interrupted.record(i+1);
        res::Transaction::move(interrupted.moves[i],false);
    }
    res::recover(root);
    check(res::meshChoice(root)=="roof" && read(previous/"mod.json")==files.back().data,
          "mesh recovery did not restore the active choice and backup");
    const auto remove=res::reviewChange(root,"roof",res::Action::Remove);
    write(live/"Meshes.bin",invalid);
    reject([&]{apply(remove);},"edited mesh removed");
    check(read(live/"Meshes.bin")==invalid && res::meshChoice(root)=="roof","edited mesh lost during removal");
    write(live/"Meshes.bin",validMeshBytes());
    apply(remove);
    check(!fs::exists(live) && !fs::exists(previous) && res::readMeshSelection(read(prefs)).id.empty() &&
          read(root/".slyforge/resource-pack.json")==textures && read(root/".slyforge/shader-engine.json")==shader &&
          slyforge::packs::selectedResources(root)==root/"ResourcePacks/brick","mesh removal affected another selection");

    const auto shared=makePagedMeshes();
    const auto page=live/"Meshes/1.bin";
    const auto quad=testQuad();
    // A valid close-up coat and malformed copies with matching receipts.
    std::string comb=quad;
    comb[4]=7;
    comb.resize(188,'\0');
    comb[140]=1;                      // one guide follows the triangle table
    comb[168]=char(255);comb[169]=127;// surface normal, +Z
    comb[170]=1;                      // zone
    comb[172]=char(255);comb[173]=127;// tangent, +X
    comb[179]=10;                     // width
    comb[182]=char(128);comb[183]=63; // length
    check(sly3::mesh::wire::patches(comb,2,4,true) &&
          !sly3::mesh::wire::patches(comb,2,4,false),"coat revision mismatch");
    for (auto i:{140,168,170,172,179,182,184}) {
        auto wrong=comb;
        if (i==184) wrong[i]=2;
        else { wrong[i]=0; if (i==168 || i==172 || i==182) wrong[i+1]=0; }
        write(w.archive,zipOf(makePagedMeshes(wrong)));
        reject([&]{ apply(review()); },"invalid hair attachment admitted");
        check(!fs::exists(live) && res::meshChoice(root).empty(),"failed coat became active");
    }
    for (unsigned i:{12u,128u,130u,138u}) {
        auto wrongPage=quad;
        // A missing corner, an unexpected first reference, a collapsed
        // triangle or a reference to a non-existent corner.
        wrongPage[i]=i==130?0:char(5);
        write(w.archive,zipOf(makePagedMeshes(wrongPage)));
        reject([&]{ apply(review()); },"broken geometry passed through matching checksums");
        check(!fs::exists(live) && res::meshChoice(root).empty(),"failed import became active");
    }
    auto broken=shared;
    broken.front().data[16]^=1;
    write(w.archive,zipOf(broken));
    reject([&]{apply(review());},"model page digest unchecked");
    for (const char* alias:{"01.bin","1.BIN","../1.bin","2.bin"}) {
        broken=shared;
        broken.front().name="ResourcePacks/roof/Meshes/"+std::string(alias);
        write(w.archive,zipOf(broken));
        reject([&]{apply(review());},"unlisted model page accepted");
    }
    write(w.archive,first);
    apply(review());
    write(w.archive,zipOf(shared));
    apply(review("Europe"));
    check(review().same && read(page)==quad && read(previous/"Meshes.bin")==validMeshBytes(),
          "a paged upgrade dropped its original copy");
    for (const char* region:{"pal","usa"}) {
        const auto active=::sly3::mesh::Load(root,region);
        check(active.capabilities.maxQuality==4 && active.pages.size()==1 &&
              ::sly3::mesh::ReadPage(active,1)==quad,"shared regional page unavailable");
        auto edited=quad;
        edited[16]^=1;
        write(page,edited);
        reject([&]{(void)::sly3::mesh::ReadPage(active,1);},"modified model page rendered");
        reject([&]{apply(res::reviewChange(root,"roof",res::Action::Remove));},"modified model page lost");
        check(read(page)==edited && res::meshChoice(root)=="roof","edited pack was not preserved");
        write(page,quad);
    }
    apply(res::reviewChange(root,"roof",res::Action::Restore));
    check(!fs::exists(page) && read(previous/"Meshes/1.bin")==quad,"model data lost on rollback");
    apply(res::reviewChange(root,"roof",res::Action::Restore));
    check(read(page)==quad && res::meshChoice(root)=="roof","model pages not restored");
    apply(res::reviewChange(root,"roof",res::Action::Remove));
    check(!fs::exists(live) && !fs::exists(previous) && res::meshChoice(root).empty() &&
          read(root/".slyforge/resource-pack.json")==textures && read(root/".slyforge/shader-engine.json")==shader,
          "paged removal affected another selection");
}

void resourcePackages(const World& world) {
    meshPackages(world);
    const auto folder=world.root/"resource-tests";
    fs::create_directory(folder);
    World w{folder,folder/"Mods",folder/"resources.sly3mod"};
    const auto root=w.mods;
    const auto live=root/"ResourcePacks/brick";
    const auto shader=root/"ShaderPacks/evening";
    const auto script=shader/"post.frag";
    const auto texture=live/"Textures/1x1_1234567890abcdef.png";
    const auto other=root/"Packages/my-mod/mod.json";
    const auto project=folder/"Editor/my-project/project.json";
    write(other,"other-mod");
    write(project,"private");
    write(folder/"save.dat","untouched");

    auto inspect=[&](const std::string& region="Europe") {
        res::zip::Contents c;
        res::zip::open(c,w.archive);
        return res::reviewInstall(c,w.archive,root,region);
    };
    auto rejected=[&](auto&& operation,const char* why) {
        try { operation(); check(false,why); }
        catch (const std::exception&) {}
    };
    auto run=[&](const res::Review& r) {
        res::Progress progress;
        check(progress.canCancel(),"a fresh package check should be cancellable");
        res::apply(root,r,progress);
        check(progress.committed && !progress.canCancel(),"cleanup cannot cancel a committed version");
    };
    auto make=[&](const std::string& version,bool preset=true) {
        write(w.archive,zipOf(makeResources(version,preset)));
        return inspect();
    };
    const auto v1=make("1.0.0");
    const auto archive=zipOf(makeResources("1.0.0"));
    write(w.archive,withZip64Offset(archive,0));
    check(inspect().info.identity==v1.info.identity,"offset-only ZIP64 resource archive");
    w.refused("offset outside archive",withZip64Offset(archive,archive.size()+100),[&]{inspect();});
    w.refused("overflowing ZIP64 offset",withZip64Offset(archive,~uint64_t(0)-2),[&]{inspect();});
    write(w.archive,archive);
    check(v1.info.author=="Artist","pack review retains the creator");
    auto invalidAuthor=nlohmann::json::parse(makeResources("1.0.0").back().data);
    invalidAuthor["author"]="Artist\nExtra line";
    rejected([&]{res::describe(invalidAuthor.dump());},"multi-line author");
    check(v1.info.identity==inspect("USA").info.identity && !fs::exists(live),"regional review has no install side effects");
    rejected([&]{inspect("Japan");},"resource region");
    check(!res::enoughSpace(4096,4097) && !res::enoughSpace(4096,4096) && res::enoughSpace(1ull<<32,3ull<<30),
          "resource free space uses 64-bit arithmetic");
    w.refused("no legacy resource import",zipOf(makeResources("1.0.0")));
    for (const auto& path:{"files/overlay.txt","binaries/main.wasm","ShaderPacks/evening/common.glsl",
                          "ResourcePacks/brick/Textures/../save.dat","resourcepacks/brick/materials.json"}) {
        auto invalid=makeResources("1.0.0");
        invalid.push_back({path,"no"});
        w.refused("resource allowlist",zipOf(invalid),[&]{inspect();});
    }
    auto broken=makeResources("1.0.0");
    const auto& pngBytes=broken.front().data;
    res::PngStream split;
    bool valid=true;
    for (unsigned char c:pngBytes) valid=valid && split.feed(&c,1);
    check(valid && split.complete() && split.width==4 && split.height==4,"bytewise PNG validation");
    res::PngStream bad;
    auto corrupt=pngBytes;
    corrupt.back()^=1;
    check(!bad.feed(reinterpret_cast<const unsigned char*>(corrupt.data()),corrupt.size()),"corrupt PNG trailer");
    res::PngStream shortFile;
    check(shortFile.feed(reinterpret_cast<const unsigned char*>(pngBytes.data()),pngBytes.size()-1) &&
          !shortFile.complete(),"truncated PNG");
    // IDAT reads can stop mid-match while the PNG decoder is flushing its
    // dictionary. Vary callback boundaries independently of the chunk layout.
    std::vector<unsigned char> rows(512*512*3);
    for (size_t i=0;i<rows.size();++i) rows[i]=static_cast<unsigned char>((i/93) ^ (i/2049));
    size_t len=0;
    auto* rgb=static_cast<unsigned char*>(tdefl_write_image_to_png_file_in_memory(rows.data(),512,512,3,&len));
    if (!rgb) throw std::runtime_error("PNG row fixture");
    for (size_t step: {1u,37u,509u,4093u,16383u,32768u}) {
        res::PngStream stream;
        bool ok=true;
        for (size_t i=0;i<len && ok;i+=step) ok=stream.feed(rgb+i,std::min(step,len-i));
        check(ok && stream.complete() && stream.width==512 && !stream.alpha,"PNG decoder split inside deflate run");
    }
    mz_free(rgb);
    broken[1].data[0]^=1;
    write(w.archive,zipOf(broken));
    rejected([&]{run(v1);},"resource file hash failed");
    check(!fs::exists(live) && !fs::exists(shader),"failed install left files visible");
    make("1.0.1");
    rejected([&]{run(v1);},"archive replaced after review");
    make("1.0.0");
    res::Progress cancel;
    cancel.cancel=true;
    rejected([&]{res::apply(root,v1,cancel);},"resource cancelled");
    check(!fs::exists(live) && !fs::exists(shader),"cancelled install left files visible");

    const auto lost=res::zip::stagingDirectory(res::store(root));
    const auto partial=lost/"new";
    write(partial/texture.lexically_relative(root),pngBytes);
    write(partial/script.lexically_relative(root),"private change");
    write(partial/"personal.slyn","my project");
    check(!res::retryPossible(root,v1.info),"unmarked incoming files do not qualify for retry");
    write(lost/".receiving",std::string(64,'x'));
    check(!res::retryPossible(root,v1.info),"a different package cannot qualify for retry");
    write(lost/".receiving",v1.info.identity);
    check(res::retryPossible(root,v1.info) && fs::exists(partial/texture.lexically_relative(root)),
          "review with a matching interruption defers the space check without touching incoming files");
    run(v1);
    check(!res::retryPossible(root,v1.info),"retry no longer defers space check after cleanup");
    check(!fs::exists(partial/texture.lexically_relative(root)) &&
          read(partial/script.lexically_relative(root))=="private change" &&
          read(partial/"personal.slyn")=="my project","retry cleans only matching, interrupted file content");
    check(fs::exists(texture) && fs::exists(script) && !fs::exists(root/"Packages/brick"),"pack destinations");
    check(inspect().same && inspect("USA").same,"same version detected");
    slyforge::packs::Library effects;
    effects.root=root;
    check(slyforge::packs::selectedResources(root)==live && effects.selection().id.empty(),"standalone texture choice");
    effects.save({"evening",false,1,136,42});
    check(effects.selection().id=="evening","shader choice");
    const auto original=read(texture);
    const auto update=make("1.1.0");
    check(update.samePreset,"identical preset may retain an active choice during review");
    const auto previousCode=read(script);
    write(script,previousCode+"\n");
    check(!inspect().samePreset,"a preset identifier alone does not imply an unchanged shader");
    write(script,previousCode);
    write(live/"extra.txt","user");
    rejected([&]{run(update);},"edited folder must survive update");
    check(read(live/"extra.txt")=="user" && read(texture)==original,"unmanaged files preserved");
    fs::remove(live/"extra.txt");
    const auto saved=read(effects.preferences());
    write(effects.preferences(),"{");
    rejected([&]{run(update);},"invalid shader preference must not publish the new shader");
    check(res::installed(root,"brick")->version=="1.0.0" && read(effects.preferences())=="{","failed update changed data");
    write(effects.preferences(),saved);
    run(update);
    const auto withoutShader=effects.selection();
    check(withoutShader.id.empty() && withoutShader.parallax==136 && withoutShader.pbr==42 && withoutShader.paths==1,
          "unapproved updated shader inactive, other settings retained");
    const auto prev=res::backup(root,"brick");
    check(res::installed(root,"brick")->version=="1.1.0" && res::installed(prev,"brick")->version=="1.0.0",
          "updated with rollback copy");
    res::Progress restoreProgress;
    const auto restore=res::reviewChange(root,"brick",res::Action::Restore);
    check(restore.samePreset,"unchanged shader during restore");
    res::apply(root,restore,restoreProgress,true,true);
    check(effects.selection().id=="evening","restored preset explicitly selected");
    check(res::installed(root,"brick")->version=="1.0.0" && res::installed(prev,"brick")->version=="1.1.0",
          "rollback restored pack and shader");

    // Simulate process loss between the two directory renames. The second
    // step has been journaled but not completed. Recovery must be idempotent.
    const auto stage=res::zip::stagingDirectory(res::store(root));
    fs::create_directories(stage/"old/ResourcePacks");
    fs::create_directories(stage/"old/ShaderPacks");
    const auto id=v1.info.identity;
    res::Transaction interrupted(root,{{"id","brick"},{"preset","evening"},{"stage",stage.filename().string()},
                       {"action",int(res::Action::Remove)},{"current",id},{"new",id},{"previous",""}});
    const auto leftover=res::store(root)/"pending.json.new";
    write(leftover,"partial");
    interrupted.record(1);
    res::Transaction::move(interrupted.moves[0],false);
    interrupted.record(2);
    const auto second=res::store(root)/"pending.json.new.1";
    write(second,"uncommitted");
    res::recover(root);
    res::recover(root);
    check(read(texture)==original && fs::exists(script),"recovered a partial swap");
    check(read(leftover)=="partial" && read(second)=="uncommitted",
          "recovery must preserve unknown files and tolerate interrupted journal writes");

    auto remove=res::reviewChange(root,"brick",res::Action::Remove);
    auto edited=read(script);
    write(script,edited+"//edited");
    res::Progress again;
    rejected([&]{res::verifyCurrent(root,v1.info,again);},"same version must not mask a changed preset");
    rejected([&]{run(remove);},"user shader change must survive removal");
    check(read(script)==edited+"//edited" && read(texture)==original && effects.selection().id=="evening" &&
          slyforge::packs::selectedResources(root)==live,"failed removal changed files or selections");
    write(script,edited);
    run(remove);
    check(!fs::exists(live) && !fs::exists(shader) && !res::installed(prev,"brick") &&
          slyforge::packs::selectedResources(root).empty() && effects.selection().id.empty(),"managed removal and deselection");

    // Stop at the real commit boundary, before the worker gets to cleanup.
    // The launcher must not undo the committed move or scan retired files.
    auto stopAfterCommit=[&](const res::Review& r) {
        const auto scratch=res::zip::stagingDirectory(res::store(root));
        for (auto key:{"old","discard"}) {
            fs::create_directories(scratch/key/"ResourcePacks");
            fs::create_directories(scratch/key/"ShaderPacks");
        }
        res::Progress progress;
        const bool updating=r.action==res::Action::Install;
        if (updating) {
            res::zip::Contents c;
            res::zip::open(c,r.source);
            write(scratch/".receiving",r.info.identity);
            res::extract(c,res::inspect(c),scratch/"new",progress);
        }
        res::Json plan={{"id",r.info.id},{"preset",r.info.preset},{"stage",scratch.filename().string()},
                        {"action",int(r.action)},{"current",r.current->identity},{"new",r.info.identity},
                        {"previous",r.previous->identity}};
        res::stageChoice(plan,root,scratch,true,r.info.id,updating);
        res::Transaction tx(root,plan);
        tx.commit([&]{
            res::verifyInstalled(scratch/"discard",*r.previous,progress);
            if (!updating) res::verifyInstalled(scratch/"old",*r.current,progress);
        });
        progress.phase=res::Progress::Phase::Installing;
        progress.cancel=true;
        rejected([&]{res::cleanCommitted(tx,progress);},"interrupted cleanup");
        check(progress.phase==res::Progress::Phase::Checking && progress.fileCount>0,
              "cleanup must expose progress after commit");
        res::recover(root);
        check(fs::exists(scratch/".committed") && !fs::exists(tx.journal) &&
              fs::exists(scratch/"discard"/texture.lexically_relative(root)),"committed cleanup was not deferred");
        return scratch;
    };
    run(make("2.0.0"));
    run(make("2.1.0"));
    const auto latest=make("2.2.0");
    const auto upgrade=stopAfterCommit(latest);
    const auto retired=upgrade/"discard"/texture.lexically_relative(root);
    const auto sums=upgrade/"discard"/"ResourcePacks/brick/SHA256SUMS";
    const auto correct=read(sums);
    const auto marker=upgrade/".committed";
    const auto committed=read(marker);
    auto wrong=res::Json::parse(committed);
    wrong["stage"]=stage.filename().string();
    write(marker,wrong.dump());
    res::verifyCurrent(root,latest.info,again);
    check(fs::exists(retired),"cleanup trusted a different stage");
    write(marker,committed);
    write(sums,correct+"changed");
    res::verifyCurrent(root,latest.info,again);
    check(fs::exists(retired) && read(sums)==correct+"changed","cleanup trusted a changed index");
    write(sums,correct);
    fs::remove(retired); // an earlier cleanup already removed one file
#ifdef _WIN32
    // Keep the last indexed file readable, but deny delete sharing. Retrying
    // must tolerate all preceding entries having already been reclaimed.
    const auto lockedPath=upgrade/"discard"/script.lexically_relative(root);
    const auto held=CreateFileW(lockedPath.c_str(),GENERIC_READ,FILE_SHARE_READ | FILE_SHARE_WRITE,
                                nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
    if (held==INVALID_HANDLE_VALUE) throw std::runtime_error("Cannot hold the retired shader.");
    res::verifyCurrent(root,latest.info,again);
    CloseHandle(held);
    check(read(marker)==committed && read(sums)==correct && fs::exists(lockedPath) &&
          !fs::exists(upgrade/"discard/ResourcePacks/brick/Materials/rough.png"),
          "a locked retired file lost its cleanup receipt");
#endif
    res::verifyCurrent(root,latest.info,again);
    check(!fs::exists(upgrade) && res::installed(root,"brick")->version=="2.2.0" &&
          res::installed(prev,"brick")->version=="2.1.0","cleanup of retired backup affected a kept version");

    const auto removed=stopAfterCommit(res::reviewChange(root,"brick",res::Action::Remove));
    const auto old=removed/"old";
    const auto editedScript=old/script.lexically_relative(root);
    const auto foreign=old/"ResourcePacks/brick/personal.slyn";
    const auto linked=removed/"discard"/texture.lexically_relative(root);
    const auto symbolic=old/"ResourcePacks/brick/Materials/rough.png";
    const auto external=folder/"external.png";
    write(editedScript,"player edit");
    write(foreign,"private");
    std::error_code linkError,symlinkError;
    fs::create_hard_link(linked,folder/"linked.png",linkError);
    fs::rename(symbolic,external);
    fs::create_symlink(external,symbolic,symlinkError);
    const auto restart=make("3.0.0");
    check(res::retryPossible(root,restart.info) && !fs::exists(live),"committed removal space not reclaimable");
    run(restart);
    check(read(editedScript)=="player edit" && read(foreign)=="private" &&
          fs::exists(external) && (symlinkError || fs::is_symlink(symbolic)) &&
          (linkError || fs::exists(linked)) && !fs::exists(old/texture.lexically_relative(root)) &&
          !fs::exists(removed/"discard"/script.lexically_relative(root)) &&
          !fs::exists(removed/".committed") && res::installed(root,"brick")->version=="3.0.0",
          "cleanup must remove only matching files from both retired versions");
    run(res::reviewChange(root,"brick",res::Action::Remove));
    write(script,"local shader");
    rejected([&]{make("1.0.0");},"conflicting shader");
    run(make("1.0.0",false));
    run(res::reviewChange(root,"brick",res::Action::Remove));
    check(read(script)=="local shader" && read(project)=="private" && read(other)=="other-mod" &&
          read(folder/"save.dat")=="untouched","standalone texture pack changed other files");
    std::puts("Resource packages: separate HD, shader, PAL/USA, integrity, cancel, update, recovery, removal");
}
