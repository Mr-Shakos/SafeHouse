// Node 22. Run from any folder with node --test path/to/package.test.mjs.
// Optional SLYFORGE_TEST_DIR writes the interoperability fixtures to a local
// directory outside Pages. Optional SLYFORGE_DESKTOP_PROJECT checks a real save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

globalThis.window=globalThis;
await import('../template.js');
await import('../catalog.js');
await import('../package.js');
await import('../shader-libraries.js');
await import('../modules.js');
await import('../preview.js');

const pack=window.studioPack,example=window.studioExample;
const files=Object.fromEntries(pack.names.map(name=>[name,example.project['src/'+name]]));
const author='Noët 🌙 – 流れ',target=process.env.SLYFORGE_TEST_DIR;
const byteLength=Buffer.byteLength;
const asBlob=bytes=>new Blob([bytes]);
const data=async blob=>Buffer.from(await blob.arrayBuffer());
async function save(name,blob) {
  if(target) {
    mkdirSync(target,{recursive:true});
    writeFileSync(join(target,name),await data(blob));
  }
}
function project(overrides={}) {
  const values={...example.project,...overrides};
  return Object.entries(values).filter(([,v])=>v!==undefined);
}

// Independent ZIP writer for stored, deflated, streamed and deliberately bad
// input. It never uses the production exporter to create a malformed fixture.
function zip(members=project(),options={}) {
  const bodies=[],headers=[];
  let offset=0;
  for(const [path,value] of members) {
    const name=Buffer.from(path),raw=Buffer.from(value);
    const method=options.store?0:8,flags=2048|(options.descriptor?8:0);
    const packed=method?deflateRawSync(raw,{level:1}):raw;
    const size=options.declared?.[path]??raw.length;
    const base=Buffer.alloc(26);
    base.writeUInt16LE(20);base.writeUInt16LE(flags,2);
    base.writeUInt16LE(method,4);base.writeUInt16LE(33,8);
    base.writeUInt32LE(crc32(raw),10);base.writeUInt32LE(packed.length,14);
    base.writeUInt32LE(size,18);base.writeUInt16LE(name.length,22);
    const head=Buffer.alloc(46),body=Buffer.alloc(30);
    head.writeUInt32LE(0x02014b50);head.writeUInt16LE(20,4);
    base.copy(head,6);head.writeUInt32LE(offset,42);
    body.writeUInt32LE(0x04034b50);base.copy(body,4);
    const descriptor=options.descriptor?Buffer.alloc(16):Buffer.alloc(0);
    if(options.descriptor) {
      body.fill(0,14,26);
      descriptor.writeUInt32LE(0x08074b50);
      base.copy(descriptor,4,10,22);
    }
    bodies.push(body,name,packed,descriptor);
    headers.push(head,name);
    offset+=body.length+name.length+packed.length+descriptor.length;
  }
  const table=Buffer.concat(headers),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(members.length,8);end.writeUInt16LE(members.length,10);
  end.writeUInt32LE(table.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...bodies,table,end]);
}

// Read only stored export entries. Check the trusted starter and section bytes
// independently of the importer, without ever instantiating the guest.
async function unpack(blob,flags=2048) {
  const input=await data(blob),out=new Map();
  let at=0;
  while(input.readUInt32LE(at)===0x04034b50) {
    assert.equal(input.readUInt16LE(at+6),flags);
    assert.equal(input.readUInt16LE(at+8),0);
    const endName=at+30+input.readUInt16LE(at+26);
    const path=input.toString('utf8',at+30,endName);
    const content=input.subarray(endName,endName+input.readUInt32LE(at+18));
    assert.equal(input.readUInt32LE(at+14),crc32(content));
    assert.equal(input.readUInt32LE(at+22),content.length);
    assert(!out.has(path));
    out.set(path,content);
    at=endName+content.length;
  }
  assert.equal(input.readUInt32LE(at),0x02014b50);
  return out;
}
async function inspectMod(blob,version=1) {
  const out=await unpack(blob);
  assert.deepEqual([...out.keys()],['mod.json','binaries/main.wasm']);
  const meta=JSON.parse(out.get('mod.json'));
  assert.deepEqual(meta.permissions,['runtime.basic','hud.write','world.read']);
  assert.deepEqual(meta.runtime,{abi:'0.1',entrypoint:'binaries/main.wasm'});
  assert.equal(meta.id,'shader-engine');
  assert.equal(meta.format_version,3);
  const compiled=Buffer.from(example.module,'base64'),wasm=out.get('binaries/main.wasm');
  assert.deepEqual(wasm.subarray(0,compiled.length),compiled);
  assert(WebAssembly.validate(wasm));
  let at=compiled.length;
  function uleb() {
    let n=0,value;
    for(let i=0;i<5;i++) {
      value=wasm[at++];n|=(value&127)<<(7*i);
      if(!(value&128))return n;
    }
    assert.fail('Overlong ULEB128');
  }
  assert.equal(wasm[at++],0);
  const payload=uleb();
  assert.equal(payload,wasm.length-at);
  assert.equal(uleb(),18);
  assert.equal(wasm.toString('utf8',at,at+18),'slyforge.shaders.'+version);
  const body=JSON.parse(wasm.toString('utf8',at+18));
  assert.deepEqual(Object.keys(body),['studio-look']);
  const keys=version===2?[...pack.names,'pipeline.json']:pack.names.slice();
  assert.deepEqual(Object.keys(body['studio-look']),keys.sort());
  return {meta,stages:body['studio-look'],payload};
}
test('V2 RGB8 entries, nested ZIP, exact separate image payload and preserved project context',async()=>{
  const graph=studioCatalog.studioLook.pipeline;
  const base=studioCatalog.presets.find(p=>p.id==='balanced');
  const sky=new Uint8Array(512*256*3),water=new Uint8Array(256*256*3);
  sky.fill(42);water.fill(243);sky[0]=77;sky[1]=90;
  for(const flags of [1,2,3]) {
    const images={},ids=[];
    if(flags&1){images.sky=sky;ids.push('sky');}
    if(flags&2){images.water=water;ids.push('water');}
    const {files,model}=studioModules.add(base.files,graph,ids);
    const pipeline=JSON.stringify(model);
    const result=pack.generate(files,author,.95,true,null,{pipeline,images});
    const saved=await unpack(result),root=[...saved].map(([p,b])=>['Project/'+p,b]);
    const view=await opened(root,{descriptor:true});
    assert.equal(view.playable,true);
    assert.deepEqual(view.images,images);
    assert.deepEqual((await pack.open(exportProject(view))).images,images);
    for (const id of ids) assert.deepEqual(saved.get('src/images/'+id+'.rgb'),Buffer.from(images[id]));
    assert.throws(()=>exportProject(view,{pipeline:null}),bilingual);
    const mod=await unpack(exportMod(view)),wasm=mod.get('binaries/main.wasm');
    assert(WebAssembly.validate(wasm));
    let at=Buffer.from(example.module,'base64').length;
    const number=()=>{
      let n=0,value;
      for(let i=0;i<5;i++){
        value=wasm[at++];n|=(value&127)<<(7*i);
        if(!(value&128))return n;
      }
      assert.fail('Overlong ULEB128');
    };
    const section=name=>{
      assert.equal(wasm[at++],0);
      const length=number(),end=at+length;
      assert.equal(number(),name.length);
      assert.equal(wasm.toString('utf8',at,at+name.length),name);
      const payload=wasm.subarray(at+name.length,end);
      at=end;
      return payload;
    };
    const stages=JSON.parse(section('slyforge.shaders.2'))['studio-look'];
    assert.equal(stages['pipeline.json'],pipeline);
    assert.equal(stages['post.frag'],files['post.frag']);
    assert.deepEqual(section('slyforge.images.1'),Buffer.concat([Buffer.of(flags),...ids.map(id=>images[id])]));
    assert.equal(at,wasm.length);
    const removed=await pack.open(exportProject(view,{images:{}}));
    assert.deepEqual(removed.images,{});
    await inspectMod(exportMod(removed),2);
    assert.deepEqual((await pack.open(exportProject(view))).images,images);
  }
});
test('Reject v1 images, malformed raster lengths, aliases and unrecognized image slots',async()=>{
  const pipeline=JSON.stringify(studioCatalog.studioLook.pipeline);
  const sky=new Uint8Array(512*256*3);
  for(const images of [{sky:sky.slice(1)},{water:sky},{sky:new Float32Array(sky.length)},null,{other:sky}])
    assert.throws(()=>pack.generate(files,author,.95,true,null,{pipeline,images}),bilingual);
  assert.throws(()=>pack.generate(files,author,.95,false,null,{images:{sky}}),bilingual);
  await assert.rejects(opened(project({'src/images/sky.rgb':sky})),bilingual);
  for(const [path,raster] of [['src/images/sky.rgb',sky.slice(1)],['src/Images/sky.rgb',sky],
      ['src/images/water.rgb',sky],['src/images/sky.rgb/x',sky],['src/images/mask.png',sky]])
    await assert.rejects(opened(project({'src/pipeline.json':pipeline,[path]:raster})),bilingual);
});
test('Six editable modules, fragment-only image helper costs, signature safety and reversible calls',()=>{
  const source=studioCatalog.presets.find(p=>p.id==='balanced').files;
  const post=source['post.frag'].replace(/\brgb\b/g,'inputColour').replace(/\buv\b/g,'coord')
    .replace(/\n/g,'\r\n');
  const base={...source,'post.frag':'// sfShade before declaration\r\n'+post};
  const graph=studioCatalog.studioLook.pipeline;
  let state=studioModules.add(base,graph,studioModules.ids);
  assert.equal(Object.keys(state.model.libraries).length,6);
  assert(!Object.hasOwn(graph,'libraries'));
  assert.match(state.files['post.frag'],/inputColour = studioSky\(inputColour, coord\);/);
  assert.equal(studioLibraries.prepare(state.files,state.model).guest.reads,24);
  assert.doesNotThrow(()=>studioPreview.prepare(state.files,state.model));
  const ink=studioCatalog.presets.find(p=>p.id==='ink').files;
  const custom=state.model.libraries['lib/water.glsl'].replace('0.72','0.59');
  state.model.libraries['lib/water.glsl']=custom;
  const styled=studioModules.restyle(state.files,state.model,ink);
  assert.equal(state.model.libraries['lib/water.glsl'],custom);
  assert.match(styled['post.frag'],/studioSky\([^)]+\);[\s\S]+studioWater\(/);
  assert.doesNotThrow(()=>studioPreview.prepare(styled,state.model));
  const manual={...state.files,'post.frag':state.files['post.frag'].replace('= studioSky','=  studioSky')};
  assert.throws(()=>studioModules.restyle(manual,state.model,ink));
  assert.throws(()=>studioModules.add(state.files,state.model,['sky']));
  assert.throws(()=>studioModules.add({...base,'post.frag':'// vec3 sfShade(vec3 rgb,vec2 uv) {'},graph,['sky']));
  assert.throws(()=>studioModules.add({...base,'post.frag':'vec3 studioSky(vec3 c,vec2 p){return c;}\n'+post},graph,['sky']));
  assert.throws(()=>studioLibraries.prepare({...state.files,'screen.vert':
    'vec2 sfVertex(vec2 uv){return sfSkyUV(uv);}'},state.model),bilingual);
  assert.throws(()=>studioLibraries.prepare({...state.files,'screen.vert':
    'vec2 sfVertex(vec2 uv){float sfHasSky=0.0;return uv;}'},state.model),bilingual);
  for(const id of studioModules.ids)state=studioModules.remove(state.files,state.model,id);
  assert.deepEqual(state.files,base);
  assert.deepEqual(state.model.libraries,{});
});
test('A standalone library can be checked before being linked, without mutating the project',()=>{
  const files=studioCatalog.presets.find(p=>p.id==='balanced').files;
  const key='lib/rim.glsl', target='common.glsl';
  const source='vec3 rimLight(vec3 rgb) { return rgb * 0.9; }\r\n';
  const graph={...studioCatalog.studioLook.pipeline,libraries:{[key]:source}};
  const original=JSON.stringify([files,graph]);
  assert(studioLibraries.isName(key));
  assert(!studioLibraries.isName('lib/../rim.glsl'));
  studioLibraries.checkLibrary(files,graph,key,target);
  assert.equal(JSON.stringify([files,graph]),original);
  assert.throws(()=>studioLibraries.prepare(files,graph),bilingual);
  for (const directive of ['#include "lib/missing.glsl"','#include "lib/rim.glsl"',
    '#include "../rim.glsl"','#version 450','uniform float outside;']) {
    const invalid={...graph,libraries:{[key]:directive+'\n'+source}};
    assert.throws(()=>studioLibraries.checkLibrary(files,invalid,key,target),bilingual);
  }
});
const opened=(entries,options)=>pack.open(asBlob(zip(entries,options)));
const exportProject=(p,options)=>pack.generate(p.files,p.author,p.intensity,true,p.context,options);
const exportMod=p=>pack.generate(p.files,p.author,p.intensity,false,p.context);
const bilingual=e=>e instanceof Error&&!!e.en&&!!e.nl;

test('Shipped Studio Look opens and retains its exact playable starter',async()=>{
  const contract=window.studioCatalog;
  assert.equal(contract.version,1);assert.equal(contract.section,'slyforge.shaders.1');
  assert.equal(contract.fileBytes,16384);assert.equal(contract.sectionBytes,65536);
  assert.deepEqual(contract.paths,pack.names.map(file=>'src/'+file));
  const digest=data=>createHash('sha256').update(data).digest('hex');
  assert.equal(digest(Buffer.from(example.module,'base64')),'3800baa860c24c9c20ed29db78a3e5d7c32f5aa631401c95d66277a49fef8dd5');
  assert.equal(digest(example.project['src/main.cpp']),'5c4f2017313aa9a1f8f1a6afde1064774b3ea0393913fbc45d16b5bb7ed247d7');
  const old=await pack.open(asBlob(readFileSync(new URL('../Studio Look.slyn',import.meta.url))));
  assert(old.playable);assert.deepEqual(old.omissions,[]);
  assert.deepEqual(old.files,files);
  const built=exportMod(old);
  const oldMod=await inspectMod(built);
  const saved=asBlob(readFileSync(new URL('../shader-engine.sly3mod',import.meta.url)));
  assert.deepEqual((await unpack(built)).get('binaries/main.wasm'),(await unpack(saved,0)).get('binaries/main.wasm'));
  assert.deepEqual(oldMod.stages,files);
  assert.deepEqual(oldMod.meta.regions,['Europe','USA']);
  const rebuilt=await pack.open(exportProject(old));
  assert.deepEqual(rebuilt.files,files);
  assert.deepEqual(rebuilt.reasons,[]);
});

test('Deflate, Unicode, JSON escapes and CRLF from a desktop-style snapshot',async()=>{
  const edited={...files,'post.frag':files['post.frag'].replace(/\n/g,'\r\n')+'// 𐐷 🌙 “licht” \\ " <&> \t\r\n'};
  const slyn=pack.generate(edited,author,.65,true);
  await save('unicode.slyn',slyn);
  const known=await unpack(slyn);
  known.set('editor/session.json',Buffer.from('{"version":1,"workspace":"scripts"}'));
  known.set('notes/één.txt',Buffer.from('Een extra bestand.'));
  known.set('src/main.cpp',Buffer.from('\ufeff'+example.project['src/main.cpp'].replace(/\n/g,'\r\n')));
  const deflated=asBlob(zip([...known]));
  await save('deflated.slyn',deflated);
  for(const input of [deflated,asBlob(zip([...known],{descriptor:true})),asBlob(zip([...known],{store:true}))]) {
    const p=await pack.open(input);
    assert(p.playable);
    assert.deepEqual(p.files,edited);
    assert.equal(p.author,author);assert.equal(p.intensity,.65);
    const mod=exportMod(p);
    const {meta,stages}=await inspectMod(mod);
    assert.deepEqual(stages,edited);
    assert.equal(meta.author,author);
    assert.equal(meta.settings.sf_shader_strength.default,.65);
    const snapshot=await unpack(exportProject(p));
    assert.deepEqual(snapshot,known);
    await save('unicode.sly3mod',mod);
  }
  const wrapped=await opened([['Look/',''],...project().map(([path,data])=>['Look/'+path,data])]);
  assert(wrapped.playable);
});

function fullStage(text,size=16384) {
  const prefix=text+'\n// ';
  return prefix+'x'.repeat(size-byteLength(prefix));
}
function sectionFixture(size,pipeline) {
  const stages=Object.fromEntries(pack.names.map(name=>[name,fullStage(files[name])]));
  const input=pipeline===undefined?stages:{...stages,'pipeline.json':pipeline};
  let add=size-19-byteLength(JSON.stringify({'studio-look':input}));
  for(const name of pack.names) {
    const count=Math.min(add,stages[name].match(/x+$/)[0].length);
    if(count)stages[name]=stages[name].slice(0,-count)+'"'.repeat(count);
    add-=count;
  }
  assert.equal(add,0);
  return stages;
}
test('16 KiB raw UTF-8 includes one optional BOM, excluded from packaged GLSL',async()=>{
  const text=fullStage('\ufeff// 🌙\n'+files['post.frag']);
  assert.equal(byteLength(text),16384);
  const stages={...files,'post.frag':text};
  const snapshot=pack.generate(stages,author,.65,true);
  await save('bytes-16384-bom.slyn',snapshot);
  const p=await pack.open(snapshot);
  assert.equal(p.files['post.frag'],text.slice(1));
  assert.deepEqual(p.bom,['post.frag']);
  assert.equal(pack.sectionBytes(stages),pack.sectionBytes(p.files));
  assert.equal((await unpack(exportProject(p))).get('src/post.frag').toString(),text);
  const mod=exportMod(p);
  assert.deepEqual((await inspectMod(mod)).stages,p.files);
  await save('bytes-16384-bom.sly3mod',mod);
  const excess=asBlob(zip(project({'src/post.frag':text+'x'})));
  await save('bytes-16385-bom.slyn',excess);
  await assert.rejects(pack.open(excess),/16 KiB/);
  assert.throws(()=>pack.generate({...stages,'post.frag':text+'x'},author,1,false),/16 KiB/);
  assert.throws(()=>pack.generate({...files,'common.glsl':'\ufeff\ufeff'},author,1,true),/BOM/);
  assert.throws(()=>pack.generate({...files,'common.glsl':'\ud800'},author,1,true),/UTF-8/);
});

test('WASM section payload counts encoded JSON and all 19 bytes of name overhead',async()=>{
  for(const size of [65535,65536,65537]) {
    const stages=sectionFixture(size);
    assert.equal(pack.sectionBytes(stages),size);
    const snapshot=pack.generate(stages,author,.65,true);
    await save('section-'+size+'.slyn',snapshot);
    const p=await pack.open(snapshot);
    if(size>65536)assert.throws(()=>exportMod(p),/64 KiB/);
    else {
      const mod=exportMod(p);
      const proof=await inspectMod(mod);
      assert.equal(proof.payload,size);
      assert.deepEqual(proof.stages,stages);
      await save('section-'+size+'.sly3mod',mod);
    }
  }
});

test('Desktop metadata and isolated regions survive. Extras are opaque, including large integer tokens',async()=>{
  const meta=JSON.parse(example.project['mod.json']);
  meta.regions=['USA'];meta.name='Éclairage';meta.description='Warm ☼';meta.version='1.2.3';
  const base=JSON.stringify(meta);
  const manifest=example.project['manifest.json'].replace('1.0.0','1.2.3');
  const p=await opened(project({'mod.json':'\ufeff'+base,'manifest.json':manifest}));
  const {meta:built}=await inspectMod(exportMod(p));
  assert.deepEqual(built.regions,['USA']);
  for(const key of ['name','version','description'])assert.equal(built[key],meta[key]);

  const unknown='{"rev":1234567890123456789012345,"author":"do not replace","f":[null,{},[],true,false,{"author":1}]}';
  const extra='\ufeff'+base.replace('{"format"','{"future":'+unknown+',"format"');
  const build=manifest.replace('{\n','{\n"future":'+unknown+',\n');
  const raw=Buffer.from([255,0,197,8]);
  const q=await opened(project({'mod.json':extra,'manifest.json':build,'notes/field.bin':raw}));
  assert.equal(q.playable,false);assert.deepEqual(q.omissions,[]);
  q.author=author;q.intensity=.35;q.files['post.frag']+='// aangepast\n';
  const out=await unpack(exportProject(q));
  assert.equal(out.get('mod.json').toString(),extra.replace('"Mr-Shakos"',JSON.stringify(author)));
  assert.equal(out.get('manifest.json').toString(),build.replace('"default": 1','"default": 0.35'));
  assert.deepEqual(out.get('notes/field.bin'),raw);
  const again=await pack.open(exportProject(q));
  assert.deepEqual(again.files,q.files);
  assert.equal(again.author,author);assert.equal(again.intensity,.35);
  assert.throws(()=>exportMod(q),bilingual);
});

test('Custom guest, ABI, permissions, versions and settings cannot be promoted to a browser mod',async()=>{
  const meta=JSON.parse(example.project['mod.json']),build=JSON.parse(example.project['manifest.json']);
  const modified=[
    {'src/main.cpp':example.project['src/main.cpp']+'// custom\n'},
    {'src/another.cpp':'int foo() {return 1;}'},
    {'include/sdk.h':'// custom header'},
    {'manifest.json':JSON.stringify({...build,permissions:[...build.permissions,'player.read']})},
    {'manifest.json':JSON.stringify({...build,permissions:build.permissions.slice(0,2)})},
    {'manifest.json':JSON.stringify({...build,runtime:{...build.runtime,abi:'0.2'}})},
    {'manifest.json':JSON.stringify({...build,settings:{...build.settings,owner:{type:'string'}}})},
    {'mod.json':JSON.stringify({...meta,apiVersion:2})},
    {'mod.json':JSON.stringify({...meta,formatVersion:2})},
    {'mod.json':JSON.stringify({...meta,id:'other-mod'})},
    {'mod.json':JSON.stringify({...meta,regions:['USA','USA']})},
    {'mod.json':JSON.stringify({...meta,changes:[{asset:'asset'}]})}
  ];
  for(const changes of modified) {
    const p=await opened(project(changes));
    assert(!p.playable);assert(p.reasons[0]);assert(p.reasonsNl[0]);assert(!p.omissions.length);
    p.playable=true;p.reasons.length=0;
    assert.throws(()=>exportMod(p),bilingual);
    const out=await unpack(exportProject(p));
    for(const [name,text] of Object.entries(changes))assert.deepEqual(out.get(name),Buffer.from(text));
    assert.throws(()=>pack.generate(p.files,p.author,p.intensity,false,{}),bilingual);
  }
});

test('Executable entries require explicit shader-only save. New snapshot is independent of the old one',async()=>{
  const addon={'binaries/main.wasm':Buffer.from(example.module,'base64'),'docs/x.txt':'keep the original',
               'extras/script.js':'throw new Error("must never run")'};
  const source=asBlob(zip(project(addon)));
  await save('requires-copy.slyn',source);
  const p=await pack.open(source);
  assert(!p.playable);
  assert.deepEqual(p.omissions.sort(),[...Object.keys(addon),'mod.json','manifest.json','src/main.cpp'].sort());
  assert.throws(()=>exportMod(p),bilingual);
  p.omissions.length=0;
  assert.throws(()=>exportProject(p),bilingual);
  const out=exportProject(p,{shaderOnly:true});
  const entries=await unpack(out);
  assert.notEqual(JSON.parse(entries.get('mod.json')).projectGuid,JSON.parse(example.project['mod.json']).projectGuid);
  assert.deepEqual([...entries.keys()].sort(),Object.keys(example.project).sort());
  assert.equal(entries.get('src/main.cpp').toString(),example.project['src/main.cpp']);
  assert.deepEqual((await pack.open(out)).files,p.files);
  assert((await pack.open(out)).playable);
  assert.equal((await pack.open(source)).playable,false);
});

test('Invalid edits, native-only helpers and policy failures remain recoverable in .slyn',async()=>{
  for(const bad of ['', 'vec3 sfShade( {', 'uniform float x;', 'void main(){}',
                    'vec3 sfShade(vec3 c,vec2 uv) {return c * sfDepth(uv);}',
                    'void x(){for(int i=0;i<9;++i){}}']) {
    const f={...files,'post.frag':bad};
    const p=await pack.open(pack.generate(f,author,.65,true));
    assert.deepEqual(p.files,f);
    assert.throws(()=>exportMod(p),bilingual);
  }
  const two={...files,'common.glsl':'void f(){for(int i=0;i<8;++i){}}\n'+files['common.glsl']};
  const p=await pack.open(pack.generate(two,author,.65,true));
  assert.throws(()=>exportMod(p),bilingual);
  const max={...files,'post.frag':files['post.frag'].replace('i < 6','i < 8')};
  assert.deepEqual((await inspectMod(pack.generate(max,author,1,false))).stages,max);
  assert.throws(()=>pack.generate(files,author,.62,true),bilingual);
  assert.throws(()=>pack.generate(files,'𐐷'.repeat(17),.65,false),bilingual);
  assert.equal((await pack.open(pack.generate(files,'𐐷'.repeat(17),.65,true))).author,'𐐷'.repeat(17));
});

test('Older browsers can edit stored snapshots and receive a bilingual deflate warning',async()=>{
  const saved=globalThis.DecompressionStream;
  try {
    globalThis.DecompressionStream=undefined;
    assert((await opened(project(),{store:true})).playable);
    await assert.rejects(opened(project()),e=>bilingual(e)&&/browser/.test(e.en)&&/browser/.test(e.nl));
  } finally {globalThis.DecompressionStream=saved;}
});

test('Malformed and conflicting ZIP paths, ambiguous JSON and broken UTF-8 fail closed',async()=>{
  for(const bad of ['../main.cpp','/absolute','src\\post.frag','D:/evil','bad:stream','a//b','a/./b',
                     'con.bat','com¹.txt','prn .ini','x.','folder /x','a\0b','evil\u202e.txt',
                     'SRC/new.h','src/post.frag','src/POST.FRAG','src','src/main.cpp/lower.txt','mod.json/']) {
    await assert.rejects(opened([...project(),[bad,'']]),bilingual);
  }
  await assert.rejects(opened([...project(),['é.txt','a'],['e\u0301.txt','b']]),bilingual);
  const b=example.project['manifest.json'];
  for(const changed of [
    {'manifest.json':b.replace('"id"', '"\\u0069d":"a","id"')},
    {'manifest.json':b.replace('"default"', '"default":0.65,"default"')},
    {'manifest.json':b.replace('{\n','{\n"tooDeep":'+'['.repeat(80)+']'.repeat(80)+',')},
    {'manifest.json':'[{}]'}, {'manifest.json':'{bad}'},
    {'mod.json':undefined}, {'src/screen.vert':undefined}, {'src/post.frag':Buffer.from([255,0])},
    {'src/post.frag':'a\0b'}, {'mod.json':example.manifest}
  ])await assert.rejects(opened(project(changed)),bilingual);
});

test('Reject damaged local headers, forged CRC, symlinks, encryption, descriptor mismatch and ZIP64',async()=>{
  const input=zip(project(),{store:true}),cd=input.readUInt32LE(input.length-6);
  for(const change of [
    b=>b[0]^=1,b=>b[30]^=1,b=>b[14]^=1,b=>b[38]^=1,b=>b[cd]^=1,
    b=>b.writeUInt16LE(0x801,cd+8),b=>b.writeUInt16LE(99,cd+10),
    b=>b.writeUInt32LE(0xa0000000,cd+38),b=>b.writeUInt32LE(0x400,cd+38),
    b=>b.writeUInt32LE(0xffffffff,cd+42),b=>b.writeUInt16LE(0xffff,input.length-12),
    b=>b.writeUInt32LE(0xffffffff,input.length-6),b=>b.writeUInt16LE(1,input.length-18)
  ]) {
    const b=Buffer.from(input);change(b);
    await assert.rejects(pack.open(asBlob(b)),bilingual);
  }
  const descriptor=zip(project(),{descriptor:true});
  descriptor[descriptor.indexOf(Buffer.from([0x50,0x4b,7,8]))+4]^=1;
  await assert.rejects(pack.open(asBlob(descriptor)),bilingual);
  for(const truncated of [Buffer.alloc(0),input.subarray(0,21),input.subarray(0,-1),Buffer.concat([input,Buffer.of(1)])])
    await assert.rejects(pack.open(asBlob(truncated)),bilingual);
});

test('Bound archive bytes, directory count, cumulative decoded data and forged inflate length',async()=>{
  await assert.rejects(pack.open(asBlob(Buffer.alloc(10*1024*1024+1))),/10 MiB/);
  const many=Array.from({length:123},(_,i)=>['file'+i+'.txt','']);
  await assert.rejects(opened([...project(),...many]),/128/);
  const full=Buffer.alloc(1024*1024);
  await assert.rejects(opened([...project(),...many.slice(0,8).map(([name])=>[name,full])]),/8 MiB/);
  await assert.rejects(opened(project({'extra.bin':Buffer.alloc(1024*1024+1)})),/1 MiB/);
  await assert.rejects(opened(project({'extra.bin':full}),{declared:{'extra.bin':1}}),bilingual);
});


test('Every generated look survives editable and playable export',async()=>{
  for(const look of window.studioCatalog.presets) {
    const p=await pack.open(pack.generate(look.files,author,look.intensity,true));
    assert.deepEqual(p.files,look.files,look.id);
    assert.equal(p.intensity,look.intensity);
    assert.equal(window.studioCatalog.identify(p.files['post.frag']),look.id);
    const {meta,stages}=await inspectMod(exportMod(p));
    assert.deepEqual(stages,look.files,look.id);
    assert.equal(meta.settings.sf_shader_strength.default,look.intensity);
  }
});

test('Luna Notte at 65%, radius 4, non-default shadow tint, manual comment and every typed binding',async()=>{
  const catalog=window.studioCatalog,look=catalog.presets.find(p=>p.id==='luna-notte');
  const manual='// Licht 🌙 aan de kade · "65%" \\ α\n';
  const fragment=look.files['post.frag']+manual;
  for(const param of catalog.params) {
    const v=look.defaults[param.id]===param.max?param.min:param.max;
    const updated=catalog.set(fragment,param.id,v);
    const f={...look.files,'post.frag':updated};
    const p=await pack.open(pack.generate(f,author,.65,true));
    const {stages}=await inspectMod(exportMod(p));
    assert.equal(stages['post.frag'],updated);
    assert(updated.endsWith(manual));
    assert.deepEqual(catalog.read(updated),{...look.defaults,[param.id]:v});
  }
  const edited=catalog.set(catalog.set(fragment,'radius',4),'shadowTint',.7);
  const f={...look.files,'post.frag':edited};
  const snapshot=pack.generate(f,author,.65,true);
  const p=await pack.open(snapshot),mod=exportMod(p);
  assert.deepEqual(catalog.read(p.files['post.frag']),{...look.defaults,radius:4,shadowTint:.7});
  assert.equal((await inspectMod(mod)).stages['post.frag'],edited);
  await save('luna-edited.slyn',snapshot);
  await save('luna-edited.sly3mod',mod);
});

if(process.env.SLYFORGE_DESKTOP_PROJECT) {
  test('Actual desktop .slyn ➝ browser ➝ .slyn and .sly3mod',async()=>{
    const p=await pack.open(asBlob(readFileSync(process.env.SLYFORGE_DESKTOP_PROJECT)));
    assert(p.playable,p.reasons.join(' '));
    const q=await pack.open(exportProject(p));
    assert.deepEqual(q.files,p.files);
    assert.equal(q.author,p.author);assert.equal(q.intensity,p.intensity);
    const {meta,stages}=await inspectMod(exportMod(q),q.pipeline===null?1:2);
    assert.deepEqual(stages,p.pipeline===null?p.files:{...p.files,'pipeline.json':p.pipeline.replace(/^\ufeff/,'')});
    assert.equal(meta.author,p.author);
    assert.equal(meta.settings.sf_shader_strength.default,p.intensity);
    await save('desktop-return.slyn',exportProject(p));
    await save('desktop-return.sly3mod',exportMod(p));
  });
}

const pipelineSpec=window.studioCatalog.pipeline;
const defaultGraph=JSON.stringify(pipelineSpec.defaults,null,2).replace(/\n/g,'\r\n')+'\r\n';
const bloomGraph='{"params":{},"passes":["bloom"],"technique":"raster","version":2}\n';

test('v2 only writes one ordinal, bounded section, retaining original pipeline text and BOM in .slyn',async()=>{
  const edited=window.studioCatalog.presets.find(p=>p.id==='luna-notte').files;
  const full='\ufeff'+defaultGraph+' '.repeat(16384-3-byteLength(defaultGraph));
  for(const [name,pipeline] of [['luna-v2',defaultGraph],['bloom-v2',bloomGraph],['bom-v2-16384',full]]) {
    const snapshot=pack.generate(edited,author,.65,true,null,{pipeline});
    const p=await pack.open(snapshot);
    assert(p.playable,p.reasons.join(' '));
    assert.deepEqual(p.omissions,[]);
    assert.equal(p.pipeline,pipeline);
    const reexport=exportProject(p);
    assert.deepEqual(await data(reexport),await data(snapshot));
    const graph=pack.parsePipeline(p.pipeline);
    assert.deepEqual(graph,JSON.parse(pipeline.replace(/^\ufeff/,'')));
    const mod=exportMod(p);
    const {stages,meta,payload}=await inspectMod(mod,2);
    assert.equal(pack.sectionBytes(p.files,p.pipeline),payload);
    assert.deepEqual(p.bom,[]);
    assert.deepEqual(stages,{...edited,'pipeline.json':pipeline.replace(/^\ufeff/,'')});
    assert.equal(meta.author,author);assert.equal(meta.settings.sf_shader_strength.default,.65);
    await save(name+'.slyn',snapshot);
    await save(name+'.sly3mod',mod);
  }
  const excess=asBlob(zip(project({'src/pipeline.json':full+' '})));
  await save('bom-v2-16385.slyn',excess);
  await assert.rejects(pack.open(excess),/16 KiB/);
  assert.throws(()=>pack.parsePipeline('\ufeff'+full.slice(0,-3)),/BOM/);
});

test('v2 boundaries use actual escaped pipeline string bytes at 65535, 65536 and 65537',async()=>{
  for(const size of [65535,65536,65537]) {
    const stages=sectionFixture(size,defaultGraph);
    assert.equal(pack.sectionBytes(stages,defaultGraph),size);
    const snapshot=pack.generate(stages,author,.65,true,null,{pipeline:defaultGraph});
    const p=await pack.open(snapshot);
    await save('section-v2-'+size+'.slyn',snapshot);
    if(size===65537)assert.throws(()=>exportMod(p),/64 KiB/);
    else {
      const mod=exportMod(p);
      const built=await inspectMod(mod,2);
      assert.equal(built.payload,size);
      assert.equal(built.stages['pipeline.json'],defaultGraph);
      await save('section-v2-'+size+'.sly3mod',mod);
    }
  }
});

test('v2 schema accepts every declared value and sparse parameters without snapping or normalizing them',()=>{
  const base={version:2,technique:'raster',passes:['look'],params:{}};
  const validate=p=>assert.deepEqual(pack.parsePipeline(JSON.stringify(p)),p);
  const all=pipelineSpec.passes.map(p=>p.id);
  for(const {id:technique} of pipelineSpec.techniques) {
    for(const id of all)validate({...base,technique,passes:[id]});
    for(const passes of [['lights','bloom'],['bloom','lights'],['look','lights'],['look','bloom'],
                         ['look','bloom','lights'],['look','lights','bloom'],['look',...all.filter(id=>id!=='look')]])
      validate({...base,technique,passes});
  }
  for(const {id:debug} of pipelineSpec.debug)validate({...base,debug});
  for(const {id,min,max,step,choices} of pipelineSpec.params) {
    const values=choices?choices.map(c=>c.id):[min,min+step/3,max];
    for(const value of values)validate({...base,params:{[id]:value}});
    if(choices) {
      for(const value of [min+.25,min+.5,max-.25])
        assert.throws(()=>pack.parsePipeline(JSON.stringify({...base,params:{[id]:value}})),bilingual);
      const integral='{"version":2,"technique":"raster","passes":["look"],"params":{"'+id+'":'+max+'.0}}';
      assert.equal(pack.parsePipeline(integral).params[id],max);
    }
  }
});

test('v2 malformed graphs, unknown capabilities, duplicated fields and nonintegral version spellings fail closed',async()=>{
  const good=pipelineSpec.defaults,encode=JSON.stringify;
  const bad=[
    '',null,undefined,2,{},'null','[]','{}','{not json}',encode({...good,version:1}),
    encode({...good,version:3}),encode({...good,version:'2'}),encode({...good,version:null}),
    defaultGraph.replace('"version": 2','"version": 2.0'),
    defaultGraph.replace('"version": 2','"version": 2e0'),
    defaultGraph.replace('"version": 2','"version": 2,"ver\\u0073ion": 2'),
    defaultGraph.replace('"amount": 0.4','"amount": 1,"am\\u006funt": 0.4'),
    defaultGraph.replace('"amount": 0.4','"amount": 1e500'),
    defaultGraph.replace('"amount": 0.4','"__proto__": 0.4'),
    encode({...good,technique:'synthetic'}),encode({...good,debug:'private'}),encode({...good,debug:null}),
    encode({...good,params:[]}),encode({...good,params:null}),encode({...good,raw:'image'}),encode({...good,params:{raw:1}}),
    ...[[],['look','look'],['bloom','look'],['lights','look'],['lights','lights'],['bloom','unknown'],
      ['scene.sdr'],['lights',null],['look',1],null,{},'look'].map(passes=>encode({...good,passes})),
    ...['technique','params','passes','version'].map(key=>encode({...good,[key]:undefined})),
    ...pipelineSpec.params.flatMap(({id,min,max})=>[min-0.01,max+0.01,null,'1',true,[],{}].map(v=>encode({...good,params:{[id]:v}})))
  ];
  for(const input of bad) {
    assert.throws(()=>pack.parsePipeline(input),bilingual);
    if(input!==null)assert.throws(()=>pack.generate(files,author,.65,true,null,{pipeline:input}),bilingual);
    // Exercise every field without repeatedly deflating identical sources.
    // Deflate, descriptors and hostile ZIP structures have dedicated fixtures.
    if(typeof input==='string')
      await assert.rejects(opened(project({'src/pipeline.json':input}),{store:true}),bilingual);
  }
  await assert.rejects(opened(project({'src/PIPELINE.JSON':defaultGraph})),bilingual);
  await assert.rejects(opened(project({'src/pipeline.json/hidden':'x'})),bilingual);
  await assert.rejects(opened(project({'src/pipeline.json':Buffer.from([255])})),bilingual);
});

test('v2 upgrades and v1 copies are explicit, independent and leave compatible unknown data in place',async()=>{
  const original=JSON.parse(example.project['mod.json']).projectGuid;
  const session=JSON.stringify({version:2,projectId:original,revision:1234});
  const p=await opened(project({'editor/session.json':session,'docs/author.txt':'Private comments.'}));
  assert.equal(p.pipeline,null);assert(p.playable);
  const old=exportProject(p);
  assert(!(await unpack(old)).has('src/pipeline.json'));
  await inspectMod(exportMod(p));
  const copy=exportProject(p,{pipeline:defaultGraph});
  const up=await unpack(copy),q=await pack.open(copy);
  const guid=JSON.parse(up.get('mod.json')).projectGuid;
  assert.notEqual(guid,original);
  assert.deepEqual(JSON.parse(up.get('editor/session.json')),{version:2,projectId:guid,revision:1234});
  assert.equal(q.pipeline,defaultGraph);assert.equal(q.playable,true);
  assert.deepEqual(await data(exportProject(q)),await data(copy));
  assert.deepEqual(await data(exportProject(p)),await data(old));
  const edited=await pack.open(exportProject(q,{pipeline:bloomGraph}));
  assert.equal(edited.pipeline,bloomGraph);
  assert.equal((await inspectMod(exportMod(edited),2)).stages['pipeline.json'],bloomGraph);
  const back=exportProject(q,{pipeline:null}),restored=await pack.open(back);
  assert.equal(restored.pipeline,null);assert.deepEqual(restored.files,p.files);
  const down=await unpack(back),fresh=JSON.parse(down.get('mod.json')).projectGuid;
  assert.notEqual(fresh,original);assert.notEqual(fresh,guid);
  assert.equal(JSON.parse(down.get('editor/session.json')).projectId,fresh);
  assert.equal(down.get('docs/author.txt').toString(),'Private comments.');
  await inspectMod(exportMod(restored));
  await inspectMod(exportMod(q),2);
  assert.equal((await pack.open(copy)).pipeline,defaultGraph);
  q.files['post.frag']='vec3 sfShade(vec3 c,vec2 uv) {return c * sfDepth(uv);}';
  assert.throws(()=>exportProject(q,{pipeline:null}),bilingual);
  assert.equal((await pack.open(exportProject(q))).pipeline,defaultGraph);
  assert.throws(()=>exportMod(q),bilingual);
});

test('v2 does not exempt permissions, custom C++, risky contents or failed validation',async()=>{
  const f={'src/pipeline.json':bloomGraph};
  const custom=await opened(project({...f,'src/main.cpp':'// Custom entry point'}));
  assert(!custom.playable);
  assert.throws(()=>exportMod(custom),bilingual);
  assert.throws(()=>exportProject(custom,{pipeline:null}),bilingual);
  assert.equal((await pack.open(exportProject(custom))).pipeline,bloomGraph);
  const raw={...f,'binaries/main.wasm':Buffer.from(example.module,'base64')};
  const extra=await opened(project(raw));
  assert(!extra.playable);
  assert(extra.omissions.includes('binaries/main.wasm'));
  assert(!extra.omissions.includes('src/pipeline.json'));
  assert.throws(()=>exportProject(extra),bilingual);
  const copy=await pack.open(exportProject(extra,{shaderOnly:true}));
  assert(copy.playable);assert.equal(copy.pipeline,bloomGraph);
  const b=JSON.parse(example.project['manifest.json']);b.permissions.push('player.read');
  const more=await opened(project({...f,'manifest.json':JSON.stringify(b)}));
  assert(!more.playable);assert.throws(()=>exportMod(more),bilingual);
  assert.throws(()=>exportProject(more,{pipeline:null}),bilingual);
  const tooMany=await opened([...project(),...Array.from({length:122},(_,i)=>['extra'+i+'.txt',''])]);
  assert.throws(()=>exportProject(tooMany,{pipeline:bloomGraph}),bilingual);
});

test('Desktop empty scene and texture placeholders stay editable. Nonempty data requires desktop review',async()=>{
  const empty={'data/NativeScene.json':'[]','data/NativeTexturePack.json':'{}'};
  const p=await opened(project(empty));
  assert(p.playable);
  const out=await unpack(exportProject(p));
  for(const [name,value] of Object.entries(empty))assert.equal(out.get(name).toString(),value);
  for(const [name,value] of [['data/NativeScene.json','[1]'],['data/NativeTexturePack.json','{"x":1}'],
                            ['data/NativeScene.json','{}'],['data/NativeTexturePack.json','[]']]) {
    const changed=await opened(project({...empty,[name]:value}));
    assert(!changed.playable);
    assert.throws(()=>exportMod(changed),bilingual);
    assert.equal((await unpack(exportProject(changed))).get(name).toString(),value);
  }
});

const boundedGraph={
  version:2,technique:'screen',passes:['look','lights','bloom'],params:{},
  libraries:{'lib/glow.glsl':'// Licht 🌙 in Venetië\r\nvec3 glow(vec3 c){return c*0.9;}\r\n'}
};
const boundedSources={
  'screen.vert':'vec2 sfVertex(vec2 uv){return uv;}\n','common.glsl':'',
  'post.frag':'#include "lib/glow.glsl"\r\nvec3 sfShade(vec3 c,vec2 uv) {\r\n    vec3 taps[4];\r\n'+
              '    for(int i=0;i<4;++i){taps[i]=glow(sfSample(uv));}\r\n    return mix(c,taps[0],0.5);\r\n}\r\n'
};
const localPipeline='\ufeff'+JSON.stringify(boundedGraph,null,2).replaceAll('\n','\r\n')+'\r\n';

test('Local library strings remain virtual and byte-exact in .slyn and in the original .2 custom section',async()=>{
  assert.equal(pack.libraryExports,true);
  const extended=localPipeline+' '.repeat(16384-byteLength(localPipeline));
  const sources={...boundedSources,'screen.vert':'\ufeff'+boundedSources['screen.vert']};
  const snapshot=pack.generate(sources,author,.65,true,null,{pipeline:extended});
  const p=await pack.open(snapshot);
  const entries=await unpack(snapshot);
  assert.deepEqual([...entries.keys()].sort(),[...Object.keys(example.project),'src/pipeline.json'].sort());
  assert.equal(entries.get('src/pipeline.json').toString(),extended);
  assert.equal(p.pipeline,extended);
  assert.deepEqual(p.bom,['screen.vert']);
  assert.deepEqual(await data(snapshot),await data(exportProject(p)));
  const deflated=await opened([...entries],{descriptor:true});
  assert.deepEqual(deflated.files,boundedSources);
  assert.equal(deflated.pipeline,extended);
  const result=await inspectMod(exportMod(deflated),2);
  assert.deepEqual(result.stages,{...boundedSources,'pipeline.json':extended.slice(1)});
  assert.equal(result.payload,pack.sectionBytes(sources,extended));
  assert.throws(()=>pack.parsePipeline(extended+' '),/16 KiB/);
  const program=studioLibraries.prepare(p.files,extended);
  assert.equal(program.files[4],'lib/glow.glsl');
  assert.deepEqual(program.guest,{work:190,reads:4,loops:4,calls:9});
  assert.deepEqual(program.total,{work:8382,reads:437,loops:4,calls:9});
  assert.match(program.prepared[3],/#line 1 4\n/);
  assert.match(program.prepared[3],/taps \[ sfBound0\]/);
  assert.doesNotMatch(program.prepared[3],/#include/);
  const preview=studioPreview.prepare(boundedSources,boundedGraph);
  assert(preview.fragment.includes(program.prepared[3]));
  assert.doesNotMatch(preview.fragment,/#include/);
});

test('Adding or removing the opt-in marker and explicitly copying v2 renew both project and session IDs',async()=>{
  const original=JSON.parse(example.project['mod.json']).projectGuid;
  const session=JSON.stringify({version:2,projectId:original,revision:1234});
  const named=await opened(project({'src/pipeline.json':defaultGraph,'editor/session.json':session}));
  const guid=async blob=>{
    const out=await unpack(blob);
    const id=JSON.parse(out.get('mod.json')).projectGuid;
    assert.deepEqual(JSON.parse(out.get('editor/session.json')),{version:2,projectId:id,revision:1234});
    return id;
  };
  assert.equal(await guid(exportProject(named)),original);
  const clone=exportProject(named,{pipeline:bloomGraph,newProject:true});
  const next=await guid(clone);
  assert.notEqual(next,original);
  const inside=exportProject(named,{pipeline:localPipeline});
  const optIn=await guid(inside);
  assert.notEqual(optIn,original);
  const linked=await pack.open(inside);
  linked.files={...boundedSources};
  assert.equal(await guid(exportProject(linked)),optIn);
  for(const pipeline of [defaultGraph,null])
    assert.throws(()=>exportProject(linked,{pipeline}),bilingual);
  linked.files={...files};
  const portable=exportProject(linked,{pipeline:defaultGraph});
  const legacy=exportProject(linked,{pipeline:null});
  const ids=[original,next,optIn,await guid(portable),await guid(legacy)];
  assert.equal(new Set(ids).size,ids.length);
  assert.equal((await pack.open(legacy)).pipeline,null);
  assert.equal((await pack.open(portable)).pipeline,defaultGraph);
  assert.equal(await guid(exportProject(named)),original);
  for(const item of pipelineSpec.examples??[]) {
    const pipeline=JSON.stringify({...pipelineSpec.defaults,passes:item.passes,params:item.params});
    const copy=exportProject(named,{pipeline,newProject:true});
    assert.notEqual(await guid(copy),original);
    assert.deepEqual((await pack.open(copy)).files,named.files);
    assert.deepEqual(pack.parsePipeline((await pack.open(copy)).pipeline).passes,item.passes);
  }
});

test('Virtual library keys and values reject unsafe paths, duplicates and invalid Unicode at project import',async()=>{
  const raw=JSON.stringify(boundedGraph);
  const bad=[
    raw.replace('"libraries":','"librar\\u0069es":{},"libraries":'),
    raw.replace('{"lib/glow.glsl":','{"lib/\\u0067low.glsl":"","lib/glow.glsl":'),
    ...[null,[],true,9,'',Object.fromEntries(Array.from({length:9},(_,i)=>['lib/a'+i+'.glsl',''])),
        ...['lib/a.glsl\n','lib/1.glsl','lib/aa/../x.glsl','lib/é.glsl','lib/'+ 'a'.repeat(33)+'.glsl',
            'lib//test.glsl','Lib/name.glsl','lib/Test.glsl','lib\\name.glsl','lib/__proto__.glsl',
            '../escape','file:///c:/library.glsl','https://invalid/name.glsl'].map(name=>({[name]:''})),
        ...[false,1,{},null,[],[''], '\ud800','//\0','// \ufeff','\ufeffcomment'].map(value=>({'lib/a.glsl':value}))]
        .map(libraries=>JSON.stringify({...boundedGraph,libraries}))
  ];
  for(const pipeline of bad) {
    assert.throws(()=>pack.parsePipeline(pipeline),bilingual);
    await assert.rejects(opened(project({'src/pipeline.json':pipeline})),bilingual);
  }
});

test('Malformed shader code is recoverable as a draft. No unsupported directive, include or host access is exported',async()=>{
  for(const [text,pattern] of [
    ['#include "lib/missing.glsl"',/Unknown project library/],
    ['#include "lib/glow.glsl"',/cycle/],
    ['#include "../private.glsl"',/lib\/name/],
    ['#line 12 3',/directive/],
    ['layout(binding=1) uniform sampler2D x;',/declaration/],
    ['vec3 glow(vec3 c){return sfDepth(c.xy)*c;}',/needs the game/],
    ['vec3 glow(vec3 c){return glow(c);}',/Recursive/],
    ['// first\r\n/*🌙*/ float bad(){return camera;}',/reserved/],
    ['vec3 glow(vec3 c){vec3 a[1];return a[1];}',/out of range/],
    ['vec3 glow(vec3 c){for(int i=0;i<8;i++){i+=1;}return c;}',/read-only/],
    ['vec3 glow(vec3 c){for(int i=0;i<8;i++){for(int j=0;j<8;j++){c+=sfSample(c.xy);}}return c;}',/budget/]
  ]) {
    const pipeline=JSON.stringify({...boundedGraph,libraries:{'lib/glow.glsl':text}});
    const p=await pack.open(pack.generate(boundedSources,author,.65,true,null,{pipeline}));
    assert.equal((await pack.open(exportProject(p))).pipeline,pipeline);
    assert.throws(()=>exportMod(p),e=>{
      assert(bilingual(e));
      assert.match(e.en,pattern);
      if(text.startsWith('// first')) {
        assert.equal(e.file,'lib/glow.glsl');assert.equal(e.line,2);assert.equal(e.column,27);
      }
      return true;
    });
  }
  const cap=window.studioLibraries;
  try {
    window.studioLibraries=undefined;
    assert.equal(pack.libraryExports,false);
    const p=await pack.open(pack.generate(boundedSources,author,.65,true,null,{pipeline:localPipeline}));
    assert.equal((await pack.open(exportProject(p))).pipeline,localPipeline);
    assert.throws(()=>exportMod(p),bilingual);
    await inspectMod(pack.generate(files,author,.65,false));
  } finally {window.studioLibraries=cap;}
});

test('Budget charges nested calls, separate passes and stage sharing. IDs 10 and 11 stay distinct',async()=>{
  const libs={};
  let post='';
  for(let i=7;i>=0;--i) {
    const key='lib/g'+i+'.glsl';
    libs[key]='float tap'+i+'(float a){return a;}\n';
    post+='#include "'+key+'"\n';
  }
  const graph={...boundedGraph,libraries:libs};
  const source={...boundedSources,'post.frag':post+'vec3 sfShade(vec3 c,vec2 uv){return c*tap7(1.0);}\n'};
  const result=studioLibraries.prepare(source,graph);
  assert.equal(result.files[10],'lib/g6.glsl');assert.equal(result.files[11],'lib/g7.glsl');
  assert.match(result.prepared[3],/#line 1 11\n/);assert.match(result.prepared[3],/#line 1 10\n/);
  const duplicate={...source,'common.glsl':'#include "lib/g0.glsl"\n'};
  assert.throws(()=>studioLibraries.prepare(duplicate,graph),/included twice/);
  const six='vec3 tap(vec3 c,vec2 uv){for(int j=0;j<6;++j){c+=sfSample(uv);}return c;}';
  const loop='vec3 sfShade(vec3 c,vec2 uv){for(int i=0;i<8;++i){c=tap(c,uv);}return c;}';
  const code={...source,'common.glsl':six,'post.frag':loop};
  const full={...boundedGraph,libraries:{}};
  assert.throws(()=>studioLibraries.prepare(code,full),/Combined graph texture budget/);
  const lighter=studioLibraries.prepare(code,{...full,passes:['look','bloom']});
  assert.equal(lighter.guest.reads,48);
  assert.equal(lighter.total.reads,425);
  assert.equal(lighter.guest.loops,56);
  assert.equal(lighter.guest.calls,56);
  for(const op of pipelineSpec.passes) {
    const config={...full,passes:[op.id]};
    const program=studioLibraries.prepare(code,config);
    assert.equal(program.total.reads,48+64+({look:271,lights:56,bloom:42}[op.id]??0));
  }
});

test('Raw opt-in metadata counts in the 64 KiB section and never grants new permissions',async()=>{
  const pipeline=JSON.stringify({...boundedGraph,libraries:{}});
  for(const length of [65535,65536,65537]) {
    const stages=sectionFixture(length,pipeline);
    const p=await pack.open(pack.generate(stages,author,.65,true,null,{pipeline}));
    assert.equal(pack.sectionBytes(p.files,p.pipeline),length);
    if(length===65537)assert.throws(()=>exportMod(p),/64 KiB/);
    else assert.equal((await inspectMod(exportMod(p),2)).payload,length);
  }
  const b=JSON.parse(example.project['manifest.json']);
  b.permissions.push('player.read');
  const unsafe=await opened(project({'src/pipeline.json':pipeline,'manifest.json':JSON.stringify(b)}));
  assert.equal(unsafe.playable,false);
  assert.throws(()=>exportMod(unsafe),bilingual);
  assert.throws(()=>exportProject(unsafe,{pipeline:bloomGraph,newProject:true}),bilingual);
});


test('Compact numeric tokens at 16 KiB survive preview and export, without trusting a changed model',async()=>{
  const graph=structuredClone(boundedGraph);
  graph.params.amount=0.000001;
  graph.libraries['lib/glow.glsl']+='//';
  const compact=()=>JSON.stringify(graph).replace('0.000001','1e-6');
  graph.libraries['lib/glow.glsl']+='x'.repeat(16384-byteLength(compact()));
  const pipeline=compact(), model=pack.parsePipeline(pipeline);
  assert.equal(byteLength(pipeline),16384);
  assert.equal(byteLength(JSON.stringify(model)),16388);
  assert.deepEqual(pack.reparsePipeline(model),model);
  assert(studioPreview.prepare(boundedSources,model).fragment.includes('sfBound0'));
  const mod=pack.generate(boundedSources,author,.65,false,null,{pipeline});
  assert.equal((await inspectMod(mod,2)).stages['pipeline.json'],pipeline);
  model.libraries['lib/glow.glsl']+='x';
  assert.throws(()=>pack.reparsePipeline(model),/16 KiB/);
  model.libraries={};
  model.params.amount=999;
  assert.throws(()=>studioPreview.prepare(boundedSources,model),bilingual);
});

test('Every host pass and active or inactive parameter survives editable and packed .2 export',async()=>{
  const all=['look',...pipelineSpec.passes.map(p=>p.id).filter(id=>id!=='look')];
  const params=Object.fromEntries(pipelineSpec.params.map((p,i)=>[p.id,i%2?p.min:p.max]));
  for(const passes of [all,['bloom']]) {
    const graph={...boundedGraph,params,passes,debug:'final'};
    const pipeline=JSON.stringify(graph,null,2)+'\n';
    const project=pack.generate(boundedSources,author,.65,true,null,{pipeline});
    const p=await pack.open(project);
    assert.deepEqual(pack.parsePipeline(p.pipeline),graph);
    assert.deepEqual(await data(exportProject(p)),await data(project));
    const {stages,payload}=await inspectMod(exportMod(p),2);
    assert.deepEqual(stages,{...boundedSources,'pipeline.json':pipeline});
    assert.equal(payload,pack.sectionBytes(boundedSources,pipeline));
  }
});

// Synthetic boundary values only. Project lights are author data and never
// resolve a path, acquire permissions or enter the archive as extra files.
const lightRows=[[1,0,-1000000,0,1000000,10,1,0,0,1],[65535,39,12,-2,34,1200,0,255,255,200]];
const lightGraph={version:2,technique:'screen',passes:['lights'],params:{power:1},points:lightRows};
const lightJson=JSON.stringify(lightGraph);
test('Local light rows keep their exact bytes through edits, inactive passes, libraries and independent copies',async()=>{
  assert.equal(pack.supportsPoints,true);
  const pretty='\ufeff'+JSON.stringify(lightGraph,null,2).replace(/\n/g,'\r\n')+'\r\n';
  const p=await opened(project({'src/pipeline.json':pretty}),{descriptor:true});
  assert.equal(p.pipeline,pretty);
  assert.deepEqual(pack.parsePipeline(pretty).points,lightRows);
  const exact=await unpack(exportProject(p));
  assert.equal(exact.get('src/pipeline.json').toString(),pretty);
  assert.deepEqual([...exact.keys()].sort(),[...Object.keys(example.project),'src/pipeline.json'].sort());
  assert.equal((await inspectMod(exportMod(p),2)).stages['pipeline.json'],pretty.slice(1));
  p.files['post.frag']+='// Unrelated edit 🌙\n';
  p.author=author;
  p.intensity=.45;
  for(const [technique,passes] of [['raster',['lights']],['screen',['bloom']],['screen',['look','lights']]]) {
    const pipeline=JSON.stringify({...lightGraph,technique,passes});
    const snapshot=exportProject(p,{pipeline,newProject:true,currentPipeline:p.pipeline});
    const q=await pack.open(snapshot);
    assert.deepEqual(q.files,p.files);
    assert.equal(q.pipeline,pipeline);
    assert.equal(q.intensity,.45);
    assert.deepEqual(pack.parsePipeline(q.pipeline).points,lightRows);
    assert.deepEqual(await data(exportProject(q)),await data(snapshot));
    const {stages,meta}=await inspectMod(exportMod(q),2);
    assert.equal(stages['pipeline.json'],pipeline);
    assert.equal(meta.author,author);
  }
  const combined=JSON.stringify({...boundedGraph,points:lightRows});
  const embedded=await pack.open(pack.generate(boundedSources,author,.65,true,null,{pipeline:combined}));
  assert.deepEqual(studioLibraries.prepare(embedded.files,combined).guest,{work:190,reads:4,loops:4,calls:9});
  assert.deepEqual((await inspectMod(exportMod(embedded),2)).stages,{...boundedSources,'pipeline.json':combined});
  assert.equal((await pack.open(exportProject(p))).pipeline,pretty);
});

test('Local lights require canonical integer tokens, unique IDs, ten values and all field limits',async()=>{
  const replace=(column,value)=>lightRows[0].map((n,i)=>i===column?value:n);
  const malformed=[null,{},'[]',42,[[...lightRows[0],0]],[lightRows[0].slice(0,9)],
                   [null],['row'],[{}],[...lightRows,lightRows[0]],
                   [replace(6,0)],Array.from({length:129},(_,i)=>replace(0,i+1))];
  for(const [i,[low,high]] of [[0,65536],[-1,40],[-1000001,1000001],[-1000001,1000001],
      [-1000001,1000001],[9,1201],[-1,256],[-1,256],[-1,256],[0,201]].entries()) {
    for(const value of [low,high,null,true,{},[],0.5,'1'])malformed.push([replace(i,value)]);
  }
  const bad=malformed.map(points=>JSON.stringify({...lightGraph,points}));
  for(const token of ['-0','0.0','0E+4','1e-500','-1.0','1.00','1e0','1.0000000000000000001','01','+0','０'])
    bad.push(lightJson.replace('-1000000,0,1000000','-1000000,'+token+',1000000'));
  bad.push(lightJson.replace('"points":','"points":[],"po\\u0069nts":'),
           lightJson.replace('"points":','"Points":'));
  for(const pipeline of bad) {
    assert.throws(()=>pack.parsePipeline(pipeline),bilingual);
    assert.throws(()=>pack.generate(files,author,.65,true,null,{pipeline}),bilingual);
    await assert.rejects(opened(project({'src/pipeline.json':pipeline}),{store:true}),bilingual);
  }
  const escaped=lightJson.replace('"points":','"po\\u0069nts":').replace('"power":1','"power":1.0');
  assert.deepEqual(pack.parsePipeline(escaped),lightGraph);
  assert.deepEqual(pack.parsePipeline(JSON.stringify({...lightGraph,points:[]})).points,[]);
  const edited=pack.parsePipeline(lightJson);
  edited.points[0][1]=40;
  assert.throws(()=>pack.reparsePipeline(edited),bilingual);
});

test('Removing or changing lights on a copy is blocked until the author edits the current project',async()=>{
  for(const pipeline of [lightJson,JSON.stringify({...lightGraph,points:[]})]) {
    const p=await opened(project({'src/pipeline.json':pipeline}));
    assert.throws(()=>exportProject(p,{pipeline:null}),bilingual);
    assert.throws(()=>exportProject(p,{pipeline:bloomGraph,newProject:true}),bilingual);
    const changed=JSON.stringify({...lightGraph,points:[lightRows[1]]});
    assert.throws(()=>exportProject(p,{pipeline:changed,newProject:true}),bilingual);
    const edited=await pack.open(exportProject(p,{pipeline:changed}));
    assert.equal(edited.pipeline,changed);
    const copy=await pack.open(exportProject(p,{pipeline:changed,newProject:true,currentPipeline:changed}));
    assert.equal(copy.pipeline,changed);
    const removed=await pack.open(exportProject(p,{pipeline:null,currentPipeline:bloomGraph}));
    assert.equal(removed.pipeline,null);
    assert.equal((await pack.open(exportProject(p))).pipeline,pipeline);
  }
  const ordinary=await opened(project({'src/pipeline.json':bloomGraph}));
  assert.throws(()=>exportProject(ordinary,{pipeline:null,currentPipeline:lightJson}),bilingual);
  assert.throws(()=>pack.generate(files,author,.65,true,null,{pipeline:null,currentPipeline:lightJson}),bilingual);
  assert.deepEqual(pack.parsePipeline((await pack.open(exportProject(ordinary))).pipeline),JSON.parse(bloomGraph));
});

test('All 128 lamps fit the existing v2 transport with unchanged file and section ceilings',async()=>{
  const points=Array.from({length:128},(_,i)=>[i+1,i%40,1000000,-1000000,i,1200,255,255,255,200]);
  const pipeline=JSON.stringify({...lightGraph,points});
  const full='\ufeff'+pipeline+' '.repeat(16384-3-byteLength(pipeline));
  assert.deepEqual(pack.parsePipeline(full).points,points);
  assert.throws(()=>pack.parsePipeline(full+' '),/16 KiB/);
  const editable=await pack.open(pack.generate(files,author,.65,true,null,{pipeline:full}));
  assert.equal(editable.pipeline,full);
  assert.equal((await inspectMod(exportMod(editable),2)).stages['pipeline.json'],full.slice(1));
  for(const size of [65536,65537]) {
    const f=sectionFixture(size,pipeline);
    const p=await pack.open(pack.generate(f,author,.65,true,null,{pipeline}));
    assert.equal(pack.sectionBytes(f,pipeline),size);
    if(size>65536)assert.throws(()=>exportMod(p),/64 KiB/);
    else assert.equal((await inspectMod(exportMod(p),2)).payload,size);
  }
});
