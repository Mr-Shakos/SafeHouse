// Read local .slyn snapshots as data. Playable exports always use the bundled starter.
(() => {
  'use strict';
  const base = { ...window.studioExample, project:{ ...window.studioExample.project } };
  const encoder = new TextEncoder();
  const bytes = text => encoder.encode(text);
  const compiled = Uint8Array.from(atob(base.module), c=>c.charCodeAt(0));
  const names = ['screen.vert','common.glsl','post.frag'];
  const pipelineFile='src/pipeline.json';
  const imageTypes = Object.freeze({
    sky:Object.freeze({path:'src/images/sky.rgb',flag:1,width:512,height:256}),
    water:Object.freeze({path:'src/images/water.rgb',flag:2,width:256,height:256})
  });
  const imagePaths = Object.values(imageTypes).map(t=>t.path);
  const slots = ['mod.json','manifest.json','src/main.cpp',pipelineFile,...imagePaths,...names.map(n=>'src/'+n)];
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
    return (~v)>>>0;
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

  const MiB=1024*1024;
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  function fail(en,nl) {
    throw Object.assign(new Error(en),{en,nl});
  }
  // Only these two flat RGB8 rasters are game assets. A local comparison photo
  // is never read from the preview or included in either archive.
  function validateImages(images,v2) {
    if(!images||typeof images!=='object'||Array.isArray(images)||ArrayBuffer.isView(images)||
       Object.keys(images).some(id=>!Object.hasOwn(imageTypes,id)))
      fail('Use sky or water image slots.','Gebruik de beeldvakken voor lucht of water.');
    let flags=0;
    for(const [id,type] of Object.entries(imageTypes)) {
      if(!Object.hasOwn(images,id))continue;
      const pixels=images[id];
      if(!(pixels instanceof Uint8Array)||pixels.length!==type.width*type.height*3)
        fail(type.path+' · Expected '+type.width+' × '+type.height+' RGB8 pixels.',
             type.path+' · Gebruik '+type.width+' × '+type.height+' RGB8-pixels.');
      flags|=type.flag;
    }
    if(flags&&!v2)
      fail('Sky and water images require v2. Remove them first to create a v1 copy.',
           'Afbeeldingen voor lucht en water vereisen v2. Verwijder ze eerst voor een v1-kopie.');
    return flags;
  }
  function imageSection(images,flags) {
    if(!flags)return new Uint8Array();
    const tag=bytes('slyforge.images.1');
    const rasters=Object.keys(imageTypes).filter(id=>flags&imageTypes[id].flag).map(id=>images[id]);
    const length=uleb(tag.length);
    const size=length.length+tag.length+1+rasters.reduce((n,raster)=>n+raster.length,0);
    return join(Uint8Array.of(0),uleb(size),length,tag,Uint8Array.of(flags),...rasters);
  }
  function decode(data,label) {
    try {return decoder.decode(data);}
    catch {fail(label+' · Save as UTF-8.',label+' · Sla op als UTF-8.');}
  }
  function check(condition) {
    if(!condition)fail('Damaged or ambiguous ZIP. Reopen the original .slyn in Studio.',
                       'Beschadigde of dubbelzinnige ZIP. Open de originele .slyn opnieuw in Studio.');
  }
  function pathCheck(paths,path,dir) {
    // Match ProjectArchive: Windows devices, traversal and file/directory
    // collisions, including implicit folders and case or Unicode aliases.
    const name=dir?path.slice(0,-1):path;
    const parts=name.split('/');
    const device=/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])$/i;
    if(name.length>512||/[\x00-\x1f\x7f-\x9f\\<>:"|?*\u202a-\u202e\u2066-\u2069\ufeff]/.test(name)||
       parts.some(s=>!s||s.length>255||/[. ]$/.test(s)||device.test(s.split('.')[0].trimEnd())))
      fail('Unsafe archive path. Export a clean project from Studio.',
           'Onveilig archiefpad. Exporteer een schoon project uit Studio.');
    let prefix='';
    for(const part of parts) {
      prefix=prefix?prefix+'/'+part:part;
      const key=prefix.normalize('NFC').toUpperCase(),prior=paths.get(key);
      const explicit=prefix===name,folder=!explicit||dir;
      if(prior&&(prior.prefix!==prefix||folder!==prior.folder||(explicit&&prior.explicit)))
        fail('Duplicate or conflicting archive paths. Rename them in Studio.',
             'Dubbele of tegenstrijdige archiefpaden. Hernoem ze in Studio.');
      if(!prior||explicit)paths.set(key,{prefix,folder,explicit});
    }
  }

  async function inflate(data,size) {
    let stream;
    try {stream=new DecompressionStream('deflate-raw');}
    catch {
      fail('This browser cannot read compressed .slyn files. Use a newer browser or Studio.',
           'Deze browser kan gecomprimeerde .slyn-bestanden niet lezen. Gebruik een nieuwere browser of Studio.');
    }
    // Never call arrayBuffer on decompressed input. A falsified ZIP size
    // must not allow the stream to allocate an unbounded output buffer.
    let pos=0;
    const input=new ReadableStream({
      pull(controller) {
        if(pos===data.length)return controller.close();
        // A decoder may queue all the output from one input chunk. Limit
        // that burst even if a hostile stream compresses extremely well.
        const end=Math.min(pos+1024,data.length);
        controller.enqueue(data.subarray(pos,end));
        pos=end;
      }
    });
    const reader=input.pipeThrough(stream).getReader();
    const out=new Uint8Array(size);
    let at=0;
    try {
      while(true) {
        const {done,value}=await reader.read();
        if(done)break;
        check(at+value.length<=size);
        out.set(value,at);
        at+=value.length;
      }
    } catch {
      await reader.cancel().catch(()=>{});
      fail('Invalid compressed entry. Open a complete copy of the project.',
           'Ongeldige gecomprimeerde inhoud. Open een volledige kopie van het project.');
    } finally {reader.releaseLock();}
    check(at===size);
    return out;
  }

  async function readArchive(blob) {
    if(!(blob instanceof Blob)||blob.size>10*MiB)
      fail('Choose a local .slyn file up to 10 MiB. Open larger projects in Studio.',
           'Kies een lokaal .slyn-bestand tot 10 MiB. Open grotere projecten in Studio.');
    const data=new Uint8Array(await blob.arrayBuffer());
    const view=new DataView(data.buffer);
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
    // Single-disk ZIP32. Check the directory, local headers and a contiguous
    // layout before spending any time on decompression.
    let end=data.length-22;
    const min=Math.max(0,end-65535);
    while(end>=min&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==data.length))--end;
    check(end>=min&&u32(end+4)===0&&u16(end+8)===u16(end+10));
    const count=u16(end+10),directory=u32(end+16);
    if(count>128)fail('More than 128 ZIP entries. Open in Studio.',
                      'Meer dan 128 ZIP-items. Open het project in Studio.');
    check(count>0&&directory+u32(end+12)===end);
    const entries=[],paths=new Map();
    let at=directory,expanded=0;
    for(let i=0;i<count;++i) {
      check(at+46<=end&&u32(at)===0x02014b50&&u16(at+34)===0);
      const flags=u16(at+8),method=u16(at+10),checksum=u32(at+16);
      const packed=u32(at+20),size=u32(at+24),length=u16(at+28);
      const attrs=u32(at+38),unix=attrs>>>28,start=u32(at+42);
      const next=at+46+length+u16(at+30)+u16(at+32);
      check(length>0&&length<=2048&&next<=end);
      const raw=data.subarray(at+46,at+46+length),path=decode(raw,'ZIP');
      const dir=path.endsWith('/');
      pathCheck(paths,path,dir);
      if((method!==0&&method!==8)||(flags&~(method===8?0x80e:0x808))!==0||
         (attrs&0x400)||(!dir&&(attrs&0x10))||(unix&&unix!==(dir?4:8)))
        fail('Only regular, unencrypted ZIP entries (stored or deflated) are supported.',
             'Alleen gewone, onversleutelde ZIP-items (opgeslagen of deflate) worden ondersteund.');
      // Reject ZIP64 and alternate Unicode-path extra fields. They can give
      // other readers a different length or name for the same entry.
      function extras(pos,stop) {
        while(pos<stop) {
          check(pos+4<=stop&&u16(pos)!==1&&u16(pos)!==0x7075);
          pos+=4+u16(pos+2);
        }
        check(pos===stop);
      }
      extras(at+46+length,at+46+length+u16(at+30));
      expanded+=size;
      if(size>MiB||expanded>8*MiB)
        fail('The browser supports 1 MiB per entry and 8 MiB unpacked. Open in Studio.',
             'De browser ondersteunt 1 MiB per item en 8 MiB uitgepakt. Open het project in Studio.');
      check((!dir||!size)&&(method!==0||packed===size));
      check(start+30<=directory&&u32(start)===0x04034b50&&u16(start+6)===flags&&
            u16(start+8)===method&&u16(start+26)===length);
      const body=start+30+length+u16(start+28);
      check(body+packed<=directory&&raw.every((x,j)=>x===data[start+30+j]));
      extras(start+30+length,body);
      const descriptor=!!(flags&8);
      const matches=(pos,value)=>u32(pos)===value||(descriptor&&u32(pos)===0);
      check(matches(start+14,checksum)&&matches(start+18,packed)&&matches(start+22,size));
      let stop=body+packed;
      if(descriptor) {
        check(stop+12<=directory);
        if(u32(stop)===0x08074b50&&u32(stop+4)===checksum)stop+=4;
        check(stop+12<=directory&&u32(stop)===checksum&&u32(stop+4)===packed&&u32(stop+8)===size);
        stop+=12;
      }
      entries.push({path,dir,start,stop,body,packed,size,method,checksum});
      at=next;
    }
    check(at===end);
    at=0;
    for(const entry of entries.sort((a,b)=>a.start-b.start)) {
      check(entry.start===at);
      at=entry.stop;
    }
    check(at===directory);
    const files=new Map();
    for(const {path,dir,body,packed,size,method,checksum} of entries) {
      const raw=data.subarray(body,body+packed);
      const content=method===8?await inflate(raw,size):raw;
      check(crc(content)===checksum);
      if(!dir)files.set(path,content);
    }
    if(!files.has('mod.json')) {
      // Desktop also accepts a project wrapped in one top-level folder.
      const first=files.keys().next().value||'';
      const root=first.slice(0,first.indexOf('/')+1);
      if(!root||!files.has(root+'mod.json')||![...files.keys()].every(p=>p.startsWith(root)))
        fail('Missing mod.json. Choose the editable .slyn project.',
             'mod.json ontbreekt. Kies het bewerkbare .slyn-project.');
      return new Map([...files].map(([key,data])=>[key.slice(root.length),data]));
    }
    return files;
  }

  // JSON.parse validates syntax but accepts duplicate keys and rounds large
  // numbers. Index just the editable token in each manifest so that changing
  // it preserves all unknown fields, formatting, escapes and exact numbers.
  function metadata(entries,name,field) {
    if(!entries.has(name))fail('Missing '+name+'. Open the original in Studio.',
                               name+' ontbreekt. Open het origineel in Studio.');
    const raw=entries.get(name);
    if(name==='mod.json'&&raw.length>512*1024)
      fail('mod.json exceeds 512 KiB.','mod.json is groter dan 512 KiB.');
    return jsonField(decode(raw,name),name,field);
  }
  function jsonField(text,name,field,extraField) {
    const invalid=()=>fail(name+' · Expected unambiguous JSON with unique keys.',
                           name+' · Gebruik eenduidige JSON zonder dubbele sleutels.');
    let value;
    try {value=JSON.parse(text.replace(/^\ufeff/,''));} catch {invalid();}
    if(!value||typeof value!=='object'||Array.isArray(value))invalid();
    const tokens=/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;
    const next=()=>tokens.exec(text)?.[0];
    let span,extraToken;
    function scan(token,depth,match) {
      if(depth>64)invalid();
      const start=tokens.lastIndex-token.length;
      if(token==='{') {
        const keys=new Set();
        for(let key=next();key!=='}';key=next()) {
          if(key===',')key=next();
          const name=JSON.parse(key);
          if(keys.has(name))invalid();
          keys.add(name);
          next(); // colon
          const item=next(),begin=tokens.lastIndex-item.length;
          scan(item,depth+1,match&&field[depth]===name);
          if(depth===0&&name===extraField)extraToken=text.slice(begin,tokens.lastIndex);
        }
      } else if(token==='[') {
        for(let item=next();item!==']';item=next())
          if(item!==',')scan(item,depth+1,false);
      }
      if(match&&depth===field.length)span=[start,tokens.lastIndex];
    }
    scan(next(),0,true);
    const original=field.reduce((obj,key)=>obj?.[key],value);
    function write(replacement) {
      if(original===replacement)return bytes(text);
      if(!span)invalid();
      return bytes(text.slice(0,span[0])+JSON.stringify(replacement)+text.slice(span[1]));
    }
    return {value,write,token:span&&text.slice(...span),extraToken};
  }
  const starterMeta=JSON.parse(base.project['mod.json']);
  const starterBuild=JSON.parse(base.project['manifest.json']);
  const contexts=new WeakMap();
  const validIntensity=v=>Number.isFinite(v)&&v>=0&&v<=1&&Math.abs(v*20-Math.round(v*20))<=1e-8;
  const badControls=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/;
  const brokenUnicode=/[\ud800-\udfff]/u;
  function same(a,b) {
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    return Object.keys(a).length===Object.keys(b).length&&
      Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  function stage(text,file) {
    if(typeof text!=='string')fail('Missing source · '+file,'Ontbrekende broncode · '+file);
    if(text.includes('\0')||brokenUnicode.test(text)||text.startsWith('\ufeff\ufeff'))
      fail(file+' · Use UTF-8 without NUL and at most one BOM.',
           file+' · Gebruik UTF-8 zonder NUL en met hoogstens één BOM.');
    if(bytes(text).length>16384)
      fail(file+' · Limit of 16 KiB including the UTF-8 BOM.',
           file+' · Maximaal 16 KiB inclusief de UTF-8-BOM.');
    return text.replace(/^\ufeff/,'');
  }

  // A stale or incomplete editor may still save a local draft. Only the
  // integrated checker can approve shader code with virtual includes.
  const canExportLibraries=()=>typeof window.studioLibraries?.prepare==='function'&&
                               window.studioPreview?.supportsLibraries===true;
  const hasLibraries=p=>!!p&&Object.hasOwn(p,'libraries');
  const graphSources=new WeakMap();

  // The JSON reader maps -0, decimals and exponents to ordinary numbers.
  // Compare the spelling of this one numeric array with canonical integer
  // tokens as well. Spaces and newlines in an existing project are harmless.
  function validatePoints(points,raw,invalid) {
    if(!Array.isArray(points)||points.length>128)
      invalid('Use a points array with at most 128 local lights.',
              'Gebruik een points-lijst met maximaal 128 lokale lampen.');
    const ids=new Set();
    for(const [index,row] of points.entries()) {
      const bad=(en,nl)=>invalid('Light '+(index+1)+' · '+en,'Lamp '+(index+1)+' · '+nl);
      if(!Array.isArray(row)||row.length!==10||row.some(v=>!Number.isInteger(v)))
        bad('Each row needs exactly ten integers.','Elke rij vereist precies tien gehele getallen.');
      const [id,world,x,y,z,radius,red,green,blue,power]=row;
      if(id<1||id>65535||ids.has(id))
        bad('Use a unique ID from 1 to 65535.','Gebruik een unieke ID van 1 tot 65535.');
      ids.add(id);
      if(world<0||world>39)
        bad('Select world 0–39.','Kies een wereld van 0 tot 39.');
      if([x,y,z].some(v=>Math.abs(v)>1000000))
        bad('Keep X, Y and Z within ±1000000 cm.','Houd X, Y en Z binnen ±1000000 cm.');
      if(radius<10||radius>1200)
        bad('Use a radius of 10–1200 cm.','Kies een straal van 10–1200 cm.');
      if([red,green,blue].some(v=>v<0||v>255)||red+green+blue===0)
        bad('Use RGB channels from 0 to 255 and a colour other than black.',
            'Kies RGB-waarden van 0 tot 255 en een andere kleur dan zwart.');
      if(power<1||power>200)
        bad('Choose 1–200% power.','Kies een sterkte van 1–200%.');
    }
    if(raw.replace(/[ \t\r\n]/g,'')!==JSON.stringify(points))
      invalid('Write light values as integers without decimals, exponents or -0.',
              'Schrijf lampwaarden als gehele getallen zonder decimalen, exponenten of -0.');
  }

  // The host owns operations and bindings. Library keys address only text
  // stored inside this JSON document and never resolve to external paths.
  function parsePipeline(text) {
    const schema=window.studioCatalog?.pipeline;
    const invalid=(en,nl)=>fail(pipelineFile+' · '+en,pipelineFile+' · '+nl);
    if(schema?.version!==2||schema.file!==pipelineFile||schema.section!=='slyforge.shaders.2')
      invalid('Reload the v2 catalog or open in a compatible Studio.',
              'Herlaad de v2-catalogus of open het project in een geschikte Studio-versie.');
    const {value:p,token,extraToken}=jsonField(stage(text,pipelineFile),pipelineFile,['version'],'points');
    if(token!=='2')invalid('Use integer version 2.','Gebruik het gehele versienummer 2.');
    const keys=['version','technique','passes','params'];
    const optional=['debug','libraries','points','lut'];
    if(keys.some(k=>!Object.hasOwn(p,k))||Object.keys(p).some(k=>!keys.includes(k)&&!optional.includes(k)))
      invalid('Use version, technique, passes, params and optional debug, libraries, points or lut.',
              'Gebruik version, technique, passes, params en eventueel debug, libraries, points of lut.');
    if(Object.hasOwn(p,'lut') && (typeof p.lut!=='string'||p.lut.length!==4374||/[^0-9a-f]/.test(p.lut)))
      invalid('Use 4374 lowercase hexadecimal characters for the 9 × 9 × 9 LUT.',
              'Gebruik voor de LUT van 9 × 9 × 9 precies 4374 hexadecimale tekens in kleine letters.');
    if(Object.hasOwn(p,'points'))validatePoints(p.points,extraToken,invalid);
    if(hasLibraries(p)) {
      const libs=p.libraries;
      if(!libs||typeof libs!=='object'||Array.isArray(libs)||Object.keys(libs).length>8)
        invalid('Use a libraries object with up to 8 entries.',
                'Gebruik een libraries-object met maximaal 8 bestanden.');
      for(const [name,source] of Object.entries(libs)) {
        if(!/^lib\/[a-z][a-z0-9_]{0,31}\.glsl$/.test(name))
          invalid('Use lib/name.glsl with a lowercase ASCII name of 1–32 characters.',
                  'Gebruik lib/naam.glsl met een naam van 1–32 kleine ASCII-tekens.');
        if(typeof source!=='string'||/[\0\ufeff]/.test(source)||brokenUnicode.test(source))
          invalid(name+' · Use UTF-8 shader text without a BOM or NUL.',
                  name+' · Gebruik UTF-8-shadertekst zonder BOM of NUL.');
      }
    }
    const has=(list,id)=>list.some(item=>item.id===id);
    if(!has(schema.techniques,p.technique))
      invalid('Select a supported technique.','Kies een ondersteunde techniek.');
    if(Object.hasOwn(p,'debug')&&!has(schema.debug,p.debug))
      invalid('Select a supported debug view.','Kies een ondersteunde debugweergave.');
    if(!Array.isArray(p.passes)||!p.passes.length||p.passes.length>schema.passes.length||
       new Set(p.passes).size!==p.passes.length||p.passes.some(id=>!has(schema.passes,id)))
      invalid('Select at least one known pass, each only once.',
              'Kies minstens één ondersteunde stap en gebruik iedere stap hoogstens één keer.');
    if(p.passes.indexOf('look')>0)
      invalid('Place look first or remove it.','Plaats look als eerste of verwijder die stap.');
    if(!p.params||typeof p.params!=='object'||Array.isArray(p.params))
      invalid('params must be a JSON object.','params moet een JSON-object zijn.');
    for(const [key,value] of Object.entries(p.params)) {
      const field=schema.params.find(item=>item.id===key);
      if(!field)invalid('Unknown parameter. Use only v2 parameters.',
                        'Onbekende instelling. Gebruik alleen v2-instellingen.');
      if(field.choices&&(!Number.isInteger(value)||!has(field.choices,value)))
        invalid(field.en+' · Select a listed choice.',
                field.nl+' · Kies een van de beschikbare opties.');
      if(!Number.isFinite(value)||value<field.min||value>field.max)
        invalid(field.en+' · Enter a number from '+field.min+' to '+field.max+'.',
                field.nl+' · Vul een getal in van '+field.min+' tot '+field.max+'.');
    }
    graphSources.set(p,text);
    return p;
  }
  // An unchanged graph at the file limit can grow when a compact number like
  // 1e-6 becomes 0.000001. Check the original bytes until the model is edited.
  function reparsePipeline(graph) {
    const source=graphSources.get(graph);
    if(source!==undefined&&same(graph,JSON.parse(source.replace(/^\ufeff/,''))))
      return parsePipeline(source);
    return parsePipeline(JSON.stringify(graph));
  }

  // Version changes produce independent snapshots. Keep the desktop's
  // revision history, but bind it to the new project's identity.
  function copyIdentity(out) {
    const guid=crypto.randomUUID();
    const meta=metadata(out,'mod.json',['projectGuid']);
    if(meta.token)out.set('mod.json',meta.write(guid));
    else {
      const text=decode(out.get('mod.json'),'mod.json');
      out.set('mod.json',bytes(text.replace('{','{"projectGuid":"'+guid+'",')));
    }
    const session='editor/session.json';
    if(!out.has(session))return;
    const info=metadata(out,session,['projectId']);
    if(info.value.version===1)return;
    if(info.value.version!==2||!info.token)
      fail('Use desktop Studio to migrate this project session.',
           'Zet deze projectsessie over in de desktopversie van Studio.');
    out.set(session,info.write(guid));
  }

  // Preserve ordinary authoring data as opaque bytes. Imported C/C++ stays
  // editable in .slyn but is never evaluated or included in a browser mod.
  function keepEntry(path,data) {
    if(/^(?:binaries|bin|\.git|\.github|\.vscode|node_modules)\//i.test(path))return false;
    if(/^#!|^MZ|^\0asm|^\x7fELF/.test(String.fromCharCode(...data.subarray(0,4))))return false;
    return /\.(?:txt|md|json|csv|xml|ya?ml|toml|ini|png|jpe?g|webp|wav|glb|bin|dat|glsl|vert|frag|h|hpp|c|cpp)$/i.test(path);
  }

  function editorOnly(path,data) {
    if(path==='editor/session.json'||/\.(?:txt|md)$/i.test(path))return true;
    // The WPF project writer emits these two empty JSON placeholders even
    // when the author never opened a scene or assigned texture replacements.
    const empty=path==='data/NativeScene.json'?'[]':path==='data/NativeTexturePack.json'?'{}':null;
    return !!empty&&data.length===2&&data[0]===empty.charCodeAt(0)&&data[1]===empty.charCodeAt(1);
  }

  async function open(blob) {
    let entries;
    try {entries=await readArchive(blob);}
    catch(error) {
      if(error.en)throw error;
      fail('Cannot read this file. Select a complete local .slyn snapshot.',
           'Dit bestand is onleesbaar. Kies een volledig lokaal .slyn-project.');
    }
    const meta=metadata(entries,'mod.json',['author']),m=meta.value;
    if(m.format!=='slymod'||m.game!=='sly3')
      fail('Choose an editable Sly 3 shader project (.slyn), not a built mod.',
           'Kies een bewerkbaar Sly 3-shaderproject (.slyn). Een gebouwde mod is niet bewerkbaar.');
    const build=metadata(entries,'manifest.json',['settings','sf_shader_strength','default']);
    const b=build.value;
    const files={},bom=new Set();
    for(const file of names) {
      const path='src/'+file;
      if(!entries.has(path))fail('Missing '+path+'. Open a full shader project.',
                                 path+' ontbreekt. Open een volledig shaderproject.');
      const text=decode(entries.get(path),path);
      if(text.startsWith('\ufeff'))bom.add(file);
      files[file]=stage(text,file);
    }
    if([...entries.keys()].some(path=>path!==pipelineFile&&/^src\/pipeline\.json(?:\/|$)/i.test(path)))
      fail('Use the exact file path src/pipeline.json in Studio.',
           'Gebruik in Studio het exacte bestandspad src/pipeline.json.');
    const pipeline=entries.has(pipelineFile)?decode(entries.get(pipelineFile),pipelineFile):null;
    const libraries=pipeline!==null&&hasLibraries(parsePipeline(pipeline));
    const images={};
    for(const path of entries.keys())
      if(/^src\/images(?:\/|$)/i.test(path)&&!imagePaths.includes(path))
        fail('Use only src/images/sky.rgb and src/images/water.rgb for project images.',
             'Gebruik alleen src/images/sky.rgb en src/images/water.rgb voor projectafbeeldingen.');
    for(const [id,type] of Object.entries(imageTypes))
      if(entries.has(type.path))images[id]=entries.get(type.path);
    validateImages(images,pipeline!==null);
    const author=m.author;
    if(typeof author!=='string'||!author.trim()||author.length>120||badControls.test(author)||brokenUnicode.test(author))
      fail('Correct the author in mod.json in Studio (1–120 characters).',
           'Corrigeer de maker in mod.json in Studio (1–120 tekens).');
    const reasons=[],reasonsNl=[];
    function desktop(en,nl) {
      reasons.push(en+' Build in desktop Studio.');
      reasonsNl.push(nl+' Bouw de mod in de desktopversie van Studio.');
    }
    const setting=b.settings?.sf_shader_strength;
    const intensity=setting?.default;
    const extras=[...entries.keys()].filter(p=>!slots.includes(p));
    const cpp=entries.get('src/main.cpp');
    const normalized=s=>s.replace(/^\ufeff/,'').replace(/\r\n/g,'\n');
    if(!cpp||normalized(decode(cpp,'src/main.cpp'))!==normalized(base.project['src/main.cpp'])||
       extras.some(p=>/^(?:src|include)\//i.test(p)||/\.(?:c|cpp|h|hpp)$/i.test(p)))
      desktop('The C/C++ starter differs.','De C/C++-basis wijkt af.');
    if(!same(b.permissions,starterBuild.permissions))
      desktop('The permissions differ from the starter.','De rechten wijken af van de basisversie.');
    if(m.workspace!==starterMeta.workspace||m.formatVersion!==1||m.apiVersion!==1||
       b.id!==starterBuild.id||m.id!==starterMeta.id||!same(b.runtime,starterBuild.runtime))
      desktop('Different package version, ID or runtime.','Andere pakketversie, ID of runtime.');
    const regions=m.regions;
    if(!Array.isArray(regions)||!regions.length||new Set(regions).size!==regions.length||
       regions.some(r=>!starterMeta.regions.includes(r))||!same(m.changes,[])||
       typeof m.name!=='string'||!m.name.trim()||m.name.length>120||badControls.test(m.name)||brokenUnicode.test(m.name)||
       typeof m.description!=='string'||m.description.length>16000||m.description.includes('\0')||brokenUnicode.test(m.description)||
       typeof m.version!=='string'||m.version.length>64||!/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/.test(m.version)||
       b.version!==m.version||Object.keys(m).some(k=>!Object.hasOwn(starterMeta,k)&&k!=='category'))
      desktop('Project metadata needs review.','Controleer de projectgegevens.');
    const expectedSettings={sf_shader_strength:{...starterBuild.settings.sf_shader_strength,default:intensity}};
    if(!validIntensity(intensity)||!same(b.settings,expectedSettings)||
       Object.keys(b).some(k=>!Object.hasOwn(starterBuild,k))||entries.get('manifest.json').length>16384)
      desktop('The build settings differ from the starter.','De bouwinstellingen wijken af van de basisversie.');
    if(extras.some(p=>!editorOnly(p,entries.get(p))))
      desktop('Additional project files require validation.','Extra projectbestanden vereisen controle.');

    // A copy must never suggest that it kept the old C++ program, project
    // identity, permissions, unknown settings or assets. List all replacements.
    const copyOnly=!validIntensity(intensity)||(!cpp&&!entries.has('src/main.c'))||
      extras.some(p=>!keepEntry(p,entries.get(p)));
    const omissions=copyOnly?[...entries.keys()].filter(p=>p!==pipelineFile&&!imagePaths.includes(p)&&!names.some(n=>p==='src/'+n)):[];
    if(copyOnly)desktop('Only a new shader-only copy can be saved here.',
                        'Hier kun je alleen een nieuwe kopie met de shaders bewaren.');
    const context=Object.freeze({});
    contexts.set(context,{entries,meta,build,bom,pipeline,images,libraries,copyOnly,blocked:reasons.length>0});
    const editable=Object.fromEntries(Object.entries(images).map(([id,raster])=>[id,raster.slice()]));
    return {files,pipeline,images:editable,bom:[...bom],author,projectName:m.name,intensity:validIntensity(intensity)?intensity:1,context,omissions,
            reasons,reasonsNl,playable:reasons.length===0};
  }

  // The byte counter and writer use the very same encoded payload. Count
  // name length, name and escaped JSON, excluding the WASM section envelope.
  function shaderSection(files,pipeline) {
    const stages={};
    for(const name of names)stages[name]=files[name].replace(/^\ufeff/,'');
    if(pipeline!==null)stages['pipeline.json']=pipeline.replace(/^\ufeff/,'');
    // Match GuestShaders' ordinal stage order, independent of editor tab order.
    const ordered=Object.fromEntries(Object.keys(stages).sort().map(key=>[key,stages[key]]));
    const body=bytes(JSON.stringify({'studio-look':ordered}));
    const tag=bytes(pipeline===null?'slyforge.shaders.1':window.studioCatalog.pipeline.section);
    return join(uleb(tag.length),tag,body);
  }
  function sectionBytes(files,pipeline=null) {
    return shaderSection(files,pipeline).length;
  }

  function generate(files,author,intensity,projectOnly,context,options) {
    const source=contexts.get(context);
    if(context!=null&&!source)
      fail('Reopen the original .slyn to retain its contents.',
           'Open de originele .slyn opnieuw om de inhoud te behouden.');
    if(source?.blocked&&!projectOnly)
      fail('This project needs a desktop build. Save the project and check it in Studio.',
           'Dit project vereist een desktopbuild. Bewaar het en controleer het in Studio.');
    if(source?.copyOnly&&options?.shaderOnly!==true)
      fail('Review the omitted files and confirm saving a new shader-only copy.',
           'Controleer de weggelaten bestanden en bevestig een nieuwe kopie met alleen shaders.');
    if(!validIntensity(intensity))
      fail('Choose 0–100% in steps of 5%.','Kies 0–100% in stappen van 5%.');
    if(typeof author!=='string'||badControls.test(author)||brokenUnicode.test(author)||author.length>120)
      fail('Use up to 120 characters without control codes for the author.',
           'Gebruik maximaal 120 tekens zonder stuurtekens voor de maker.');
    if(!author.trim())author='SlyForge user';

    // Omitting the option preserves even the original whitespace and BOM.
    // Only an explicit null requests a copy without the v2 operations.
    const original=source?.pipeline??null;
    const pipeline=options&&Object.hasOwn(options,'pipeline')?options.pipeline:original;
    const v2=pipeline!==null;
    const graph=v2?parsePipeline(pipeline):null;
    const images=options&&Object.hasOwn(options,'images')?options.images:source?.images??{};
    const imageFlags=validateImages(images,v2);
    const libraries=hasLibraries(graph);
    const switching=!!source&&((original!==null)!==v2||source.libraries!==libraries);
    const newProject=switching||options?.newProject===true;
    // An edited project may have gained or removed lights since it opened.
    // Copies must use the current revision, including inactive lights.
    const current=options?.currentPipeline??original;
    if((newProject||!v2)&&current!==null&&current!==pipeline) {
      const before=parsePipeline(current);
      if(Object.hasOwn(before,'lut')&&before.lut!==graph?.lut)
        fail('Keep the 3D LUT in the copy or remove it from the grade pass first.',
             'Bewaar de 3D-LUT in de kopie of verwijder die eerst bij kleurcorrectie.');
      if(Object.hasOwn(before,'points')&&!same(before.points,graph?.points))
        fail('Keep local lights in the copy or remove them first in the light editor.',
             'Behoud lokale lampen in de kopie of verwijder ze eerst in de lampeneditor.');
    }
    if(newProject&&source?.blocked)
      fail('Review custom files and build settings in Studio before switching versions.',
           'Controleer eigen bestanden en bouwinstellingen in Studio vóór de versiewissel.');

    const stages={},raw=new Map();
    for(const file of names) {
      let text=files[file];
      if(source?.bom.has(file)&&typeof text==='string'&&!text.startsWith('\ufeff'))text='\ufeff'+text;
      stages[file]=stage(text,file);
      raw.set('src/'+file,bytes(text));
    }
    if(!projectOnly&&libraries&&!canExportLibraries())
      fail('Save the project. This editor cannot yet build mods with local libraries.',
           'Bewaar het project. Deze editor kan nog geen mods met lokale bibliotheken bouwen.');
    const downgrade=switching&&(!v2||source.libraries&&!libraries);
    if(!projectOnly||downgrade) {
      if(!stages['screen.vert'].trim()||!stages['post.frag'].trim())
        fail('Provide a vertex and fragment shader.','Vul de vertex- en fragmentshader in.');
      if(!window.studioPreview?.prepare)
        fail('Reload the editor to restore shader checks or save the project.',
             'Herlaad de editor om de shadercontrole te herstellen of bewaar het project.');
      window.studioPreview.prepare(stages,graph);
    }
    // Keep an invalid edit recoverable. Source policy and packaged section
    // limits belong to Get mod, not the editable project.
    if(projectOnly) {
      let out;
      if(source&&!source.copyOnly) {
        out=new Map(source.entries);
        out.set('mod.json',source.meta.write(author));
        out.set('manifest.json',source.build.write(intensity));
      } else {
        const meta={...starterMeta,author,projectGuid:crypto.randomUUID()};
        const build=JSON.parse(base.project['manifest.json']);
        build.settings.sf_shader_strength.default=intensity;
        out=new Map([['mod.json',bytes(JSON.stringify(meta,null,2)+'\n')],
                     ['manifest.json',bytes(JSON.stringify(build,null,2)+'\n')],
                     ['src/main.cpp',bytes(base.project['src/main.cpp'])]]);
      }
      for(const [name,data] of raw)out.set(name,data);
      for(const [id,type] of Object.entries(imageTypes)) {
        if(imageFlags&type.flag)out.set(type.path,images[id]);
        else out.delete(type.path);
      }
      if(v2)out.set(pipelineFile,bytes(pipeline));
      else out.delete(pipelineFile);
      if(newProject&&source&&!source.copyOnly)copyIdentity(out);
      let total=0;
      for(const data of out.values())total+=data.length;
      if(out.size>128||total>8*MiB||out.get('mod.json').length>512*1024||out.get('manifest.json').length>MiB)
        fail('The edited project exceeds the browser limit. Finish the edit in Studio.',
             'Het bewerkte project overschrijdt de browserlimiet. Rond de bewerking af in Studio.');
      return archive(out);
    }

    if(bytes(author).length>64)fail('Shorten the mod author to 64 UTF-8 bytes.',
                                    'Verkort de naam van de maker tot 64 UTF-8-bytes.');
    const manifest=JSON.parse(base.manifest);
    if(source) {
      const m=source.meta.value;
      for(const key of ['name','version','description','regions'])manifest[key]=m[key];
    }
    manifest.author=author;
    manifest.settings.sf_shader_strength.default=intensity;
    const metadata=bytes(JSON.stringify(manifest));
    if(metadata.length>65536)fail('Shorten the mod description in Studio.',
                                  'Verkort de modbeschrijving in Studio.');
    const custom=shaderSection(stages,pipeline);
    if(custom.length>65536)
      fail('Encoded shader section exceeds 64 KiB. Shorten comments or escaped text.',
           'De gecodeerde shadersectie is groter dan 64 KiB. Verkort opmerkingen of tekst met escapetekens.');
    const guest=join(compiled,Uint8Array.of(0),uleb(custom.length),custom,imageSection(images,imageFlags));
    return archive([['mod.json',metadata],['binaries/main.wasm',guest]]);
  }
  window.studioPack=Object.freeze({
    generate,open,parsePipeline,reparsePipeline,sectionBytes,bytes,imageTypes,validateImages,
    names:Object.freeze(names),supportsPoints:true,supportsLut:true,
    get libraryExports() {return canExportLibraries();}
  });
})();
