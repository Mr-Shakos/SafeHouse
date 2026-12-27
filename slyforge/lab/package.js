// Static exports using the SlyForge Workbench shader project and its compiled guest.
// The browser can replace shader source and display metadata. It never evaluates
// the guest module or accepts an executable or a list of archive paths as input.
(() => {
  'use strict';
  const base = window.studioExample;
  const encoder = new TextEncoder();
  const bytes = text => encoder.encode(text);
  const compiled = Uint8Array.from(atob(base.module), c=>c.charCodeAt(0));
  const names = ['screen.vert','common.glsl','post.frag'];
  const slots = ['mod.json','manifest.json','src/main.cpp',...names.map(n=>'src/'+n)];
  const le16 = x => Uint8Array.of(x,x>>>8);
  const le32 = x => Uint8Array.of(x,x>>>8,x>>>16,x>>>24);
  function join(...pieces) {
    const out = new Uint8Array(pieces.reduce((n,x)=>n+x.length,0));
    let pos = 0;
    for(const piece of pieces){out.set(piece,pos);pos+=piece.length;}
    return out;
  }
  function uleb(n) {
    const result=[];
    do {const low=n&127;n>>>=7;result.push(low|(n?128:0));} while(n);
    return Uint8Array.from(result);
  }
  function crc(data) {
    let v=0xffffffff;
    for(const c of data) {
      v^=c;
      for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);
    }
    return ~v;
  }
  // The runtime reads ordinary stored ZIP entries, with UTF-8 filenames,
  // known lengths in both headers and no data descriptors.
  function archive(entries) {
    const files=[],index=[];
    let offset=0;
    for(const [name,content] of entries) {
      const path=bytes(name);
      const data=typeof content==='string'?bytes(content):content;
      const fields=join(le16(20),le16(2048),le16(0),le16(0),le16(33),
        le32(crc(data)),le32(data.length),le32(data.length),le16(path.length),le16(0));
      const local=join(le32(0x04034b50),fields,path,data);
      files.push(local);
      index.push(join(le32(0x02014b50),le16(20),fields,le16(0),le16(0),
        le16(0),le32(0),le32(offset),path));
      offset+=local.length;
    }
    const central=join(...index);
    const end=join(le32(0x06054b50),le16(0),le16(0),le16(files.length),
      le16(files.length),le32(central.length),le32(offset),le16(0));
    return new Blob([...files,central,end],{type:'application/octet-stream'});
  }
  function generate(files,author,intensity,projectOnly) {
    const stages={};
    for(const file of names) {
      const text=files[file];
      if(typeof text!=='string'||bytes(text).length>16384||text.includes('\0'))
        throw Error(file+' · 16 KiB');
      stages[file]=text;
    }
    if(!Number.isFinite(intensity)||intensity<0||intensity>1)throw Error('0–100%');
    const strip=author.trim().replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').trim();
    author=strip||'SlyForge user';
    if(bytes(author).length>64)throw Error('Author · 64 B');
    const manifest=JSON.parse(base.manifest);
    manifest.author=author;
    manifest.settings.sf_shader_strength.default=intensity;
    if(projectOnly) {
      const raw={...base.project};
      const meta=JSON.parse(raw['mod.json']),build=JSON.parse(raw['manifest.json']);
      meta.author=author;
      meta.projectGuid=crypto.randomUUID();
      build.settings.sf_shader_strength.default=intensity;
      raw['mod.json']=JSON.stringify(meta,null,2)+'\n';
      raw['manifest.json']=JSON.stringify(build,null,2)+'\n';
      for(const file of names)raw['src/'+file]=stages[file];
      return archive(slots.map(path=>[path,raw[path]]));
    }
    const body=bytes(JSON.stringify({'studio-look':stages}));
    const tag=bytes('slyforge.shaders.1');
    const custom=join(uleb(tag.length),tag,body);
    if(custom.length>65536)throw Error('GLSL · 64 KiB');
    const guest=join(compiled,Uint8Array.of(0),uleb(custom.length),custom);
    return archive([['mod.json',JSON.stringify(manifest)],['binaries/main.wasm',guest]]);
  }
  window.studioPack={generate,bytes,names};
})();
