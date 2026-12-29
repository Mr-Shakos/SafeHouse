// Stored SDR colours in WebGL 2. No depth, camera or lamp data is inferred.
(() => {
  'use strict';
  const names = window.studioPack.names;
  const banned = new Set(('layout uniform attribute varying buffer shared asm coherent volatile readonly writeonly in out inout discard main while for sfLoopLimit do struct sampler subroutine frameData caneImages caneSamplers sceneTexture depthTexture caneLampData indices colorIndex depthIndex fragOutput vertexUV texture texelFetch').split(' '));
  const gameOnly = /^(?:camera|surface|clipToWorld|sfDepth|sfWorld|sfLampCount|sfLampPos|sfLampColor|sfLightCapacity|sfLightCount|sfIrradiance|sfCanal\w*|sfPath\w*)$/;
  function fault(en,nl=en,at={}) {
    throw Object.assign(new Error(en), {en,nl,...at});
  }

  // This is the v1 source policy from platform/shader_source.h. Preserve all line
  // numbers through the host-only loop rewrite. Never accept a raw directive.
  function clean(text,file,stage,maps,v2=false) {
    if(typeof text !== 'string') fault('Missing shader file','Shaderbestand ontbreekt',{file,line:1});
    if(window.studioPack.bytes(text).length > 16384)
      fault('Limit of 16 KiB per file','Maximaal 16 KiB per bestand',{file,line:1});
    text = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const map = maps[file] = {lines:text.split('\n')};
    let line=1, start=0, braces=0, parens=0, out='', i=0, at;
    const fail=(en,nl)=>fault(en,nl,at);
    const id=word=>{
      if(v2&&file===names[0]&&regionHelper.test(word))
        fail(word+' is a fragment helper.',word+' is alleen voor de fragmentshader.');
      if(v2&&/^(?:cane|Cane|texture|texelFetch)/.test(word))
        fail('Use a public sf helper instead of '+word,'Gebruik een publieke sf-functie in plaats van '+word);
      if(banned.has(word)||/^(gl_|image|atomic|sampler|subpass)/.test(word))
        fail('Unavailable in Studio Look · '+word,'Niet beschikbaar in Studio Look · '+word);
      if(gameOnly.test(word)) fail(word+' needs the game. Save the project and use F5 in Studio.',
        word+' vereist het spel. Sla het project op en gebruik F5 in Studio.');
    };
    function advance(end) {
      for(;i<end;i++) if(text[i]==='\n') {line++;start=i+1;}
    }
    const example = 'for (int i=0; i<4; ++i) { … }';
    while(i<text.length) {
      at = {file,line,column:i-start+1};
      const c=text[i];
      if(c==='/'&&text[i+1]==='/') {
        while(i<text.length && text[i]!=='\n') i++;
        continue;
      }
      if(c==='/'&&text[i+1]==='*') {
        const end=text.indexOf('*/',i+2);
        if(end===-1) fail('Unclosed comment','Sluit de opmerking af');
        out+=text.slice(i,end+2).replace(/[^\n]/g,' ');
        advance(end+2);
        continue;
      }
      if(/[a-zA-Z0-9_]/.test(c)) {
        const first=i++;
        while(i<text.length && /[a-zA-Z0-9_]/.test(text[i])) i++;
        const token=text.slice(first,i);
        if(token!=='for') {id(token);out+=token;continue;}
        if(stage.loop) {
          const firstLoop = stage.loop.file+':'+stage.loop.line;
          const vertex = file===names[0];
          fault((vertex?'Only one vertex loop.':'common.glsl and post.frag share one loop.')+
            ' First loop at '+firstLoop+'. Use '+example,
            (vertex?'Slechts één lus in de vertexshader.':'common.glsl en post.frag delen één lus.')+
            ' Eerste lus op '+firstLoop+'. Gebruik '+example,{...at,related:stage.loop});
        }
        if(!braces||parens) fail('Put the loop inside a function','Zet de lus in een functie');
        stage.loop=at;
        const loop=/^[ \t\n]*\([ \t\n]*int[ \t\n]+([A-Za-z_]\w*)[ \t\n]*=[ \t\n]*0[ \t\n]*;[ \t\n]*\1[ \t\n]*<[ \t\n]*([1-8])[ \t\n]*;[ \t\n]*(?:\+\+[ \t\n]*\1|\1[ \t\n]*\+\+)[ \t\n]*\)[ \t\n]*\{/.exec(text.slice(i));
        if(!loop) fail('Use '+example+' · 1–8','Gebruik '+example+' · 1–8');
        id(loop[1]);
        if(++braces>16) fail('Nesting exceeds 16 blocks','Meer dan 16 geneste blokken');
        advance(i+loop[0].length);
        out+='for(int sfLoopLimit=0;sfLoopLimit<'+loop[2]+';++sfLoopLimit){int '+loop[1]+'=sfLoopLimit;'+'\n'.repeat(line-at.line);
        map.loop = {at,end:line,tail:out.length-out.lastIndexOf('\n'),column:i-start+1};
        continue;
      }
      if(!' \t\n.(){};,+-*/%?:=!&|<>'.includes(c))
        fail('Unsupported character · '+c,'Niet-ondersteund teken · '+c);
      if(c==='{') braces++;
      if(c==='}') braces--;
      if(c==='(') parens++;
      if(c===')') parens--;
      if(braces<0||braces>16||parens<0||parens>64) fail('Check braces and parentheses','Controleer de haakjes');
      out+=c;
      advance(i+1);
    }
    if(braces||parens) fail('Unclosed block','Sluit het blok af');
    return out;
  }

  // V2 preview helpers operate on top-down sRGB bytes. A capture mask is
  // authoritative. A flat reference only supports a local screen projection,
  // never the native camera's sky direction or the water's world coordinates.
  const regionHelper=/^sf(?:Sky(?:Mask|UV|Image)|Water(?:Mask|UV|Image)|HasSky|HasWater)$/;
  const regionGLSL=`
uniform highp sampler2D imageSky, imageWater, imageCoverage;
uniform vec2 imagePresent;
uniform vec4 imageRegions;
uniform vec4 imageView;
float sfHasSky(){return imagePresent.x;}
float sfHasWater(){return imagePresent.y;}
vec3 sfSkyImage(vec2 uv){return sfHasSky()==0.0?vec3(0.0):texture(imageSky,uv).rgb;}
vec3 sfWaterImage(vec2 uv){return sfHasWater()==0.0?vec3(0.0):texture(imageWater,uv).rgb;}
float imageLocal(vec2 p,float mode,float coverage,float distanceToEdge){
  if(any(lessThan(p,vec2(0.0)))||any(greaterThan(p,vec2(1.0)))) return 0.0;
  if(mode==1.0) return coverage;
  // A pair of inset, feathered bands for photos without a labelled surface.
  float zone=smoothstep(0.0,max(pixel.y*2.0,0.026),distanceToEdge);
  return zone*(mode==2.0?coverage:smoothstep(0.07,0.18,min(p.x,1.0-p.x)));
}
float sfSkyMask(vec2 p){
  vec2 q=vec2(p.x,1.0-p.y);
  return imageLocal(q,imageRegions.z,texture(imageCoverage,q).r,imageRegions.x-q.y);
}
float sfWaterMask(vec2 p){
  vec2 q=vec2(p.x,1.0-p.y);
  return imageLocal(q,imageRegions.w,texture(imageCoverage,q).g,q.y-imageRegions.y);
}
vec2 sfSkyUV(vec2 p){
  // The mask controls coverage only. Keep the lower hemisphere available
  // to shaders mirroring the sky onto a water pixel below the horizon.
  vec2 slope=(p-imageView.xy)*vec2(pixel.y/pixel.x,1.0)*imageView.z;
  vec3 ray=normalize(vec3(1.0,-slope.x,slope.y));
  float lon=atan(ray.y,ray.x);
  return vec2(fract(imageView.w+lon*0.15915494309),acos(clamp(ray.z,-1.0,1.0))*0.31830988618);
}
vec2 sfWaterUV(vec2 p){
  float height=imageRegions.w==1.0?0.5:max(pixel.y,1.0-imageRegions.y);
  float nearEdge=clamp(1.0-p.y/height,0.0,1.0);
  return vec2(0.5,0.0)+vec2(p.x-0.5,nearEdge)/(0.32+0.68*nearEdge);
}
`;
  function checkImages(images,config) {
    if(!images||typeof images!=='object'||Array.isArray(images)||
       Object.keys(images).some(key=>key!=='sky'&&key!=='water'))
      fault('Invalid sky or water image set.','Ongeldige set lucht- of waterafbeeldingen.');
    const {sky,water}=images;
    if(sky===undefined&&water===undefined) return {};
    if(config?.version!==2) fault('Images require a v2 project.','Afbeeldingen vereisen een v2-project.');
    const valid=(data,n)=>data===undefined||(data instanceof Uint8Array&&data.length===n);
    if(!valid(sky,512*256*3)||!valid(water,256*256*3))
      fault('Expected RGB8 pixels, 512 × 256 sky and 256 × 256 water.',
            'Gebruik RGB8-pixels, 512 × 256 voor lucht en 256 × 256 voor water.');
    return {sky,water};
  }

  // Optional masks belong to the reference frame, never to the mod. The
  // illustrated quay has a stable silhouette. Only rasterize it when used.
  // Screen coordinates follow tools/SlyForgeSDK/shaders/fixture/quay.py.
  // Leave the campanile, roofs, cupolas, boat, poles and oar untouched.
  function quayRegions(ctx) {
    ctx.fillStyle='#000';
    ctx.fillRect(0,0,1152,648);
    ctx.fillStyle='#f00';
    ctx.fill(new Path2D(
      'M105 0 H1118 L1030 57 V46 H1014 V68 L985 87 V51 L899 115 V103 H883 V127 L865 140 '
      +'V125 L820 162 V150 H804 V175 L761 211 V201 H744 V225 H698 L688 219 L679 225 H660 '
      +'Q656 221 645 217 V206 H640 V209 H635 V219 H628 Q616 195 592 190 V177 H588 V156 '
      +'H584 V177 H580 V190 Q554 194 543 222 L532 218 V208 H528 V195 H524 V208 H520 V218 '
      +'L513 221 L506 217 L497 225 H489 V167 H494 V160 H489 V128 H494 V115 H488 V97 '
      +'H494 V89 H491 L465 28 V15 H459 V28 L433 89 H431 V97 H436 V115 H431 V128 H436 '
      +'V160 H431 V167 H436 V225 L407 203 V178 H391 V189 H387 V194 L334 154 V130 H318 '
      +'V142 L218 66 V43 H202 V54 L185 41 V55 Z'));
    ctx.fillStyle='#0f0';
    ctx.fill(new Path2D('M557 369 H653 L1152 519 V648 H59 Z'));
    ctx.fillStyle='#000';
    ctx.fillRect(958,390,19,102);
    ctx.fillRect(1065,370,31,177);
    ctx.fill(new Path2D(
      'M662 435 L667 427 L681 425 L688 429 L684 432 L686 442 L698 463 L719 480 L760 486 '
      +'L796 488 L801 467 L840 467 L844 461 L885 460 L880 488 L904 488 L967 474 L995 458 '
      +'L1013 431 L1006 475 L986 500 L957 523 L900 538 L817 547 L770 546 L738 535 L708 511 '
      +'L699 498 L676 453 L681 452 L671 442 Z'));
    ctx.strokeStyle='#000';
    ctx.lineWidth=7;
    ctx.stroke(new Path2D('M936 458 L788 547 L749 564'));
    ctx.lineWidth=10;
    ctx.stroke(new Path2D('M789 547 L747 565'));
  }
  function rasterRegions(w,h,photo=null) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    try {
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx) fault('Cannot decode the mask here.','Kan het masker hier niet lezen.');
      if(photo) ctx.drawImage(photo,0,0);
      else quayRegions(ctx);
      const data=new Uint8Array(w*h*2);
      // Read back bounded strips. The largest supported frame has 8M pixels.
      for(let y=0;y<h;y+=128) {
        const rgba=ctx.getImageData(0,y,w,Math.min(128,h-y)).data;
        for(let i=0,j=y*w*2;i<rgba.length;i+=4) {
          if(rgba[i+3]!==255) fault('Use an opaque mask.','Kies een masker zonder transparantie.');
          data[j++]=rgba[i];data[j++]=rgba[i+1];
        }
      }
      return data;
    } finally {canvas.width=canvas.height=0;}
  }
  function frameRegions(value,w,h) {
    if(value==null) return {sky:0,water:0};
    if(value==='quay') return w===1152&&h===648?{sky:2,water:2}:{sky:0,water:0};
    const valid=plane=>plane===undefined||(plane instanceof Uint8Array&&plane.length===w*h);
    if(value.width!==w||value.height!==h||!valid(value.sky)||!valid(value.water))
      fault('Match the mask to the current frame.','Gebruik een masker met de afmetingen van de huidige opname.');
    const data=new Uint8Array(w*h*2);
    for(let i=0;i<w*h;i++) {data[i*2]=value.sky?.[i]??0;data[i*2+1]=value.water?.[i]??0;}
    return {sky:value.sky?1:0,water:value.water?1:0,data};
  }
  async function readMask(file,w,h) {
    const invalid=()=>fault('Use an opaque 8-bit RGB or RGBA mask PNG up to 32 MiB.',
                           'Kies een dekkend 8-bits RGB- of RGBA-masker in PNG van maximaal 32 MiB.');
    if(!(file instanceof Blob)||file.size<33||file.size>32*1024*1024) invalid();
    const header=new DataView(await file.slice(0,33).arrayBuffer());
    if(header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||
       header.getUint32(8)!==13||header.getUint32(12)!==0x49484452||
       header.getUint8(24)!==8||![2,6].includes(header.getUint8(25))) invalid();
    if(header.getUint32(16)!==w||header.getUint32(20)!==h)
      fault('This frame needs a '+w+' × '+h+' mask.','Dit beeld vereist een masker van '+w+' × '+h+' pixels.');
    let image;
    try {
      image=await createImageBitmap(file,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
      if(image.width!==w||image.height!==h) invalid();
      return {sky:1,water:1,data:rasterRegions(w,h,image),mask:true};
    } catch(error) {
      if(error.en) throw error;
      invalid();
    } finally {image?.close();}
  }

  const head='#version 300 es\nprecision highp float;\nprecision highp int;\n';
  const triangle='void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vertexUV=sfVertex(p);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}\n';
  const screen=head+'out vec2 vertexUV;\nvec2 sfVertex(vec2 uv){return uv;}\n'+triangle;
  const libraries=window.studioLibraries;
  const supportsLibraries=typeof libraries?.prepare==='function';
  function prepare(files,pipeline=null) {
    const maps={};
    let vs,common,post;
    if(pipeline&&Object.hasOwn(pipeline,'libraries')) {
      if(!supportsLibraries)fault('Reload the editor to check local libraries.',
                                  'Herlaad de editor om lokale bibliotheken te controleren.');
      const program=libraries.prepare(files,pipeline);
      const native=program.native;
      if(native)fault(native.text+' needs the game. Save the project and use F5 in Studio.',
                      native.text+' vereist het spel. Sla het project op en gebruik F5 in Studio.',native.at);
      // Never pass project directives to a driver. The grammar checker emits
      // complete, bounded source with its own numeric file markers.
      [,vs,common,post]=program.prepared;
      maps.ids=program.files;
      for(const [name,text] of Object.entries(program.sources))
        maps[name]={lines:text.split('\n')};
    } else {
      const stage={};
      vs=clean(files[names[0]],names[0],{},maps,!!pipeline);
      common=clean(files[names[1]],names[1],stage,maps,!!pipeline);
      post=clean(files[names[2]],names[2],stage,maps,!!pipeline);
    }
    const vertex=head+'out vec2 vertexUV;\n#line 1 1\n'+vs+'\n#line 1 0\n'+triangle;
    const fragment=head+
      'in vec2 vertexUV; out vec4 fragOutput; uniform highp sampler2D sceneTexture; uniform vec4 frameData;\n'+
      '#define pixel frameData.xy\n#define time frameData.z\n'+
      'vec3 sfSample(vec2 p){return texture(sceneTexture,clamp(p,pixel*0.5,1.0-pixel*0.5)).rgb;}\n'+
      (pipeline?regionGLSL:'')+
      '#line 1 2\n'+common+'\n#line 1 3\n'+post+
      '\n#line 1 0\nvoid main(){vec4 initial=texture(sceneTexture,vertexUV);vec3 rgb=sfShade(initial.rgb,vertexUV);'+
      'if(any(isnan(rgb))||any(isinf(rgb)))rgb=initial.rgb;'+
      // In v2 only the effect is warped. The final mix and alpha refer to the
      // unmodified output pixel, so a zero setting also bypasses sfVertex().
      (pipeline?'initial=texelFetch(sceneTexture,ivec2(gl_FragCoord.xy),0);':'')+
      'fragOutput=vec4(mix(initial.rgb,clamp(rgb,0.0,1.0),frameData.w),initial.a);}\n';
    const regions=!!pipeline&&/\bsf(?:Sky(?:Mask|UV|Image)|Water(?:Mask|UV|Image)|HasSky|HasWater)\b/.test(common+'\n'+post);
    return {vertex,fragment,regions,animate:/\btime\b/.test(common+'\n'+post),maps};
  }
  window.studioPreview=Object.freeze({prepare,supportsLibraries});

  // ANGLE generally reports file:line. Other drivers include a column, or
  // format line numbers as file(line). Only infer a column for a unique token.
  function driver(log,maps) {
    const first=(log||'').split('\n').find(x=>/error/i.test(x))||log||'GLSL error';
    const match=/(?:^|[^\d])(?:ERROR:\s*)?(\d+)(?::(\d+)(?:\((\d+)\)|:(\d+))?|\((\d+)\))\s*:\s*(.*)/.exec(first);
    const at={};
    const reason=(match?match[6]:first).trim().slice(0,240);
    const id=match&&+match[1], file=id&&(maps?.ids?maps.ids[id]:names[id-1]);
    if(file&&maps?.[file]) {
      at.file=file;
      at.line=+(match[2]||match[5]);
      const map=maps[at.file], loop=map.loop;
      const column=+(match[3]||match[4]);
      // Re-emission preserves line numbers, not token spacing. Ignore
      // generated driver columns unless the original token is unambiguous.
      if(column>0&&!maps.ids) {
        at.column=column;
        if(loop && at.line===loop.end && column>=loop.tail) at.column+=loop.column-loop.tail;
        else if(loop && at.line===loop.at.line && column>=loop.at.column) at.column=loop.at.column;
      } else {
        const token=/^'([^']+)'/.exec(reason)?.[1];
        const src=map.lines[at.line-1];
        if(token && src?.includes(token) && src.indexOf(token)===src.lastIndexOf(token))
          at.column=src.indexOf(token)+1;
      }
    } else if(maps && /\b(sfVertex|sfShade)\b/.test(reason)) {
      const isVertex=reason.includes('sfVertex');
      at.file=names[isVertex?0:2];
      at.line=Math.max(1,maps[at.file].lines.findIndex(x=>isVertex?/\bsfVertex\b/.test(x):/\bsfShade\b/.test(x))+1);
    }
    fault('GLSL ES 3.00 · '+reason,'GLSL ES 3.00 · '+reason,at);
  }
  // Owned resources have a single release path. render() always binds a disjoint
  // output, so a change of pass can never sample an attached draw target.
  function device(gl) {
    const resources=new Set();
    function release(item) {
      if(!resources.delete(item)) return;
      if(item.program) gl.deleteProgram(item.program);
      if(item.texture) gl.deleteTexture(item.texture);
      if(item.fbo) gl.deleteFramebuffer(item.fbo);
    }
    function dispose() {
      gl.useProgram(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      for(const item of resources) release(item);
    }
    function check() {
      if(gl.isContextLost()) fault('WebGL 2 context lost','WebGL 2-verbinding verbroken');
      const error=gl.getError();
      if(error!==gl.NO_ERROR)
        fault('WebGL could not render this frame. Try a smaller image.',
          'WebGL kon dit beeld niet weergeven. Kies een kleinere afbeelding.',{allocation:error===gl.OUT_OF_MEMORY});
    }
    function compile({fragment,vertex=screen,maps}) {
      const program=gl.createProgram();
      if(!program) fault('WebGL program unavailable','Geen WebGL-programma beschikbaar');
      try {
        for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
          const s=gl.createShader(type);
          if(!s) fault('WebGL shader unavailable','Geen WebGL-shader beschikbaar');
          try {
            gl.shaderSource(s,source);
            gl.compileShader(s);
            if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) driver(gl.getShaderInfoLog(s),maps);
            gl.attachShader(program,s);
          } finally {gl.deleteShader(s);}
        }
        gl.linkProgram(program);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS)) driver(gl.getProgramInfoLog(program),maps);
        const locations=new Map();
        const loc=key=>{
          if(!locations.has(key)) locations.set(key,gl.getUniformLocation(program,key));
          return locations.get(key);
        };
        const item={program,loc};
        resources.add(item);
        return item;
      } catch(error) {
        gl.deleteProgram(program);
        throw error;
      }
    }
    // Read-only inputs require no framebuffer or mip chain. Their row zero
    // is the top of the file, independent of the scene upload convention.
    function texture(width,height,data,kind) {
      const item={texture:gl.createTexture()};
      const mask=kind==='mask';
      resources.add(item);
      try {
        if(!item.texture) fault('Texture allocation failed','Onvoldoende geheugen voor textuur',{allocation:true});
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,item.texture);
        for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
          gl.texParameteri(gl.TEXTURE_2D,key,mask?gl.NEAREST:gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,mask?gl.CLAMP_TO_EDGE:gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,kind==='water'?gl.REPEAT:gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,mask?gl.RG8:gl.RGB8,width,height,0,
                      mask?gl.RG:gl.RGB,gl.UNSIGNED_BYTE,data);
        check();
        return item;
      } catch(error) {
        release(item);
        throw error;
      } finally {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      }
    }
    function target(width,height,format=gl.RGBA8,image=null) {
      const item={width,height,format,texture:gl.createTexture(),fbo:gl.createFramebuffer()};
      resources.add(item);
      try {
        if(!item.texture || !item.fbo)
          fault('WebGL allocation failed','Onvoldoende WebGL-geheugen',{allocation:true});
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,item.texture);
        for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
        for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
        if(image) gl.texImage2D(gl.TEXTURE_2D,0,format,gl.RGBA,gl.UNSIGNED_BYTE,image);
        else gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
        gl.bindFramebuffer(gl.FRAMEBUFFER,item.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,item.texture,0);
        check();
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
          fault('This framebuffer format is unavailable','Dit framebufferformaat is niet beschikbaar',{allocation:true});
        return item;
      } catch(error) {
        release(item);
        throw error;
      } finally {gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
    }
    function render(pass,output,inputs={},bind=null) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,output?.fbo||null);
      gl.viewport(0,0,output?.width||gl.drawingBufferWidth,output?.height||gl.drawingBufferHeight);
      gl.useProgram(pass.program);
      let unit=0;
      for(const [uniform,input] of Object.entries(inputs)) {
        if(!input || input===output) fault('Invalid pass input','Ongeldige invoer voor renderstap');
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D,input.texture);
        gl.uniform1i(pass.loc(uniform),unit++);
      }
      bind?.(pass.loc);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.disable(gl.DITHER);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    return {gl,head,compile,render,target,texture,release,dispose,check};
  }

  // This final viewer never changes the editable look, the stored input or the
  // pixels inspected below. Both sides use the same display-only EV adjustment.
  const viewer=head+
    'in vec2 vertexUV; out vec4 fragOutput; uniform highp sampler2D beforeImage, afterImage;\n'+
    'uniform float divider, exposure; uniform bool difference;\n'+
    'vec3 expose(vec3 c){\n'+
    '  if(exposure==0.0) return c;\n'+
    '  vec3 l=mix(pow((c+0.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(0.04045)))*exp2(exposure);\n'+
    '  return mix(1.055*pow(l,vec3(1.0/2.4))-0.055,l*12.92,lessThanEqual(l,vec3(0.0031308)));\n'+
    '}\n'+
    'void main(){\n'+
    '  ivec2 p=ivec2(gl_FragCoord.xy);\n'+
    '  vec4 a=texelFetch(beforeImage,p,0),b=texelFetch(afterImage,p,0);\n'+
    '  vec4 c=gl_FragCoord.x<divider*float(textureSize(beforeImage,0).x)?a:b;\n'+
    '  if(difference) c=vec4(abs(a.rgb-b.rgb)*4.0,1.0);\n'+
    '  fragOutput=vec4(expose(c.rgb),c.a);\n'+
    '}\n';

  window.frameRenderer=(canvas,img,events={})=>{
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false});
    if(!gl) return null;
    const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,Number.isFinite(n)?n:0));
    let gpu,view,active,source,processed,pair,passes,observer,bins;
    const stages=[];
    let project=describe(null);
    let pipeline=null,revision=0;
    let lastValid=null,animated=false,paused=false,visible=true,disposed=false,lost=false;
    let strength=1,divider=0,exposure=0,difference=false,t=0,last=0,raf=0;
    let mode='look',buffer='final';
    const preferences={};
    let baseRegions=frameRegions(null),regions=baseRegions,regionTicket=0;
    let skyBottom=0,waterTop=1,frameId=0;
    function bindRegions(labels) {
      // Never transfer a user's mask or simulated boundaries to a new photo.
      ++frameId;
      ++regionTicket;
      baseRegions=regions=labels;
      skyBottom=labels.sky===2 ? .4 : 0;
      waterTop=labels.water===2 ? .55 : 1;
    }
    let photos={},textures={},maskTexture;
    function setRegions(value) {
      if(!Number.isFinite(value?.skyBottom)||!Number.isFinite(value?.waterTop))
        fault('Choose both preview boundaries.','Kies beide voorbeeldgrenzen.');
      const top=clamp(value.skyBottom,0,.5),bottom=clamp(value.waterTop,.5,1);
      if(top===skyBottom&&bottom===waterTop) return;
      skyBottom=top;waterTop=bottom;
      if(disposed||lost||!active?.regions) return;
      trimStages();
      refresh();
    }
    function releasePhotos(items) {
      gpu.release(items.sky);
      gpu.release(items.water);
    }
    function uploadPhotos(images) {
      const items={};
      try {
        if(images.sky) items.sky=gpu.texture(512,256,images.sky,'sky');
        if(images.water) items.water=gpu.texture(256,256,images.water,'water');
        return items;
      } catch(error) {releasePhotos(items);throw error;}
    }
    function makeMask(labels) {
      if(!labels.sky&&!labels.water) return null;
      const {width:w,height:h}=source;
      const data=labels.data||rasterRegions(w,h);
      return gpu.texture(w,h,data,'mask');
    }
    async function regionMask(file) {
      if(disposed||lost||!source) fault('Choose a reference first.','Kies eerst een referentiebeeld.');
      const ticket=++regionTicket;
      const labels=file===null?baseRegions:await readMask(file,source.width,source.height);
      if(disposed||lost||ticket!==regionTicket)
        fault('The frame changed. Load its mask again.','Het beeld veranderde. Laad het bijbehorende masker opnieuw.');
      const oldTexture=maskTexture,oldRegions=regions;
      maskTexture=active?.regions?makeMask(labels):null;
      regions=labels;
      trimStages();
      try { refresh(); }
      catch(error) {
        gpu.release(maskTexture);
        maskTexture=oldTexture;
        regions=oldRegions;
        trimStages();
        refresh();
        throw error;
      }
      gpu.release(oldTexture);
    }
    function init() {
      gpu=device(gl);
      view=gpu.compile({fragment:viewer});
      passes=window.studioPasses?.(gpu,preferences);
    }
    function canvasSize(frame) {
      if(canvas.width!==frame.width) canvas.width=frame.width;
      if(canvas.height!==frame.height) canvas.height=frame.height;
      if(canvas.parentElement) canvas.parentElement.style.aspectRatio=frame.width+' / '+frame.height;
    }
    function present() {
      if(disposed||lost||!pair||gl.isContextLost()) return;
      canvasSize(pair.before);
      gpu.render(view,null,{beforeImage:pair.before,afterImage:pair.after},loc=>{
        gl.uniform1f(loc('divider'),divider);
        gl.uniform1f(loc('exposure'),exposure);
        gl.uniform1i(loc('difference'),difference);
      });
    }
    function describe(config) {
      const debug=config?.debug||'final';
      const info={version:config?.version||1,passes:config?.passes||['look'],debug,shown:debug,
        nativeOnly:false,dormant:false,warning:null,flow:['look']};
      if(!config) return info;
      const warnings=[];
      const warn=(en,nl)=>warnings.push({en,nl});
      const schema=window.studioCatalog.pipeline;
      const native=[],dormant=[],portable=[];
      const legacy=!schema.passes.some(p=>p.preview);
      for(const id of config.passes) {
        const step=schema.passes.find(p=>p.id===id);
        const colour=step?.preview==='colour'||(legacy&&['look','bloom'].includes(id));
        if(colour&&['look','bloom','grade','lens'].includes(id)) portable.push(id);
        else if((id==='world'&&!['hybrid','software'].includes(config.technique))||
          (config.technique==='raster'&&step?.requires?.some(r=>['depth','lightgrid.v2','lightgrid'].includes(r))))
          dormant.push(step);
        else native.push(step);
      }
      const names=(list,lang)=>list.map(p=>p[lang]||p.id).join(', ');
      info.dormant=dormant.length>0;
      if(info.dormant) {
        const mode=schema.techniques.find(p=>p.id===config.technique);
        warn('Inactive with '+mode.en+' · '+names(dormant,'en')+'.',
          'Niet actief bij '+mode.nl+' · '+names(dormant,'nl')+'.');
      }
      const bloomDebug=['threshold','blur','wide'].includes(debug);
      if(!bloomDebug&&!['final','scene'].includes(debug)) {
        info.nativeOnly=true;
        info.shown='scene';
        warn('This output needs game buffers. Showing the original. Use F5 in Studio.',
          'Dit beeld vereist spelbuffers. Je ziet het origineel. Gebruik F5 in Studio.');
      } else if(native.length) {
        info.nativeOnly=true;
        warn('WebGL shows colour passes only. Test in Studio with F5 · '+names(native,'en')+'.',
          'WebGL toont alleen kleurstappen. Test in Studio met F5 · '+names(native,'nl')+'.');
      }
      if(portable.includes('bloom') && info.shown!=='scene') {
        try {
          if(!passes) fault('Bloom unavailable','Gloed niet beschikbaar');
          passes.verifyBloom();
          info.bloom=Object.fromEntries(schema.params.filter(p=>p.group==='bloom')
            .map(p=>[p.id,config.params[p.id]??p.default]));
        } catch(error) {
          info.nativeOnly=true;
          warn('Bloom is unavailable here. Test with F5 in Studio.',
            'Gloed is hier niet beschikbaar. Test met F5 in Studio.');
        }
      }
      if(bloomDebug&&!info.bloom) {
        info.shown='scene';
        warn('This view needs bloom. Showing the original.',
          'Dit beeld vereist gloed. Je ziet het origineel.');
      }
      // A diagnostic ends the graph at the requested buffer. Only preceding
      // colour passes feed the selected bloom stage. Ignore project strength.
      const flow=info.shown==='scene'?[]:bloomDebug?portable.slice(0,portable.indexOf('bloom')+1):portable;
      if(flow.some(id=>id==='grade'||id==='lens')) {
        try {info.colour=passes.colourSettings(config.params,config.lut);}
        catch(error) {
          info.nativeOnly=true;
          warn('The colour or lens shader is unavailable here. Test with F5 in Studio.',
            'De kleur- of lensshader is hier niet beschikbaar. Test met F5 in Studio.');
        }
      }
      info.flow=flow.filter(id=>id==='look'||(id==='bloom'?info.bloom&&(bloomDebug||info.bloom.amount>0):info.colour));
      if(!info.flow.length) info.shown='scene';
      if(warnings.length) info.warning={
        en:warnings.map(w=>w.en).join(' '), nl:warnings.map(w=>w.nl).join(' ')
      };
      return info;
    }
    function usesTime() {
      return (project.flow.includes('look')&&active.animated)||
        (project.flow.includes('lens')&&project.colour.animated);
    }
    function trimStages(keep=0) {
      while(stages.length>keep) gpu.release(stages.pop());
    }
    function shade(output,amount) {
      const inputs={sceneTexture:source};
      if(active.regions) {
        maskTexture??=makeMask(regions);
        // Keep all samplers complete even without an imported reference.
        inputs.imageSky=textures.sky||source;
        inputs.imageWater=textures.water||source;
        inputs.imageCoverage=maskTexture||source;
      }
      gpu.render(active,output,inputs,loc=>{
        gl.uniform4f(loc('frameData'),1/source.width,1/source.height,t,amount);
        if(active.regions) {
          gl.uniform2f(loc('imagePresent'),+!!textures.sky,+!!textures.water);
          gl.uniform4f(loc('imageRegions'),skyBottom,waterTop,regions.sky,regions.water);
          // Simulated view: principal point (bottom-up), sensor height in
          // focal lengths and panorama heading. The quay converges at (590,350).
          if(baseRegions.sky===2) gl.uniform4f(loc('imageView'),590/1152,1-350/648,.5,.5+124/360);
          else gl.uniform4f(loc('imageView'),.5,.5,1,.75);
        }
      });
    }
    function authored() {
      const raw={before:source,after:source};
      if(!active||buffer==='original'||project.shown==='scene') return raw;
      if(project.version===2&&project.shown==='final'&&strength===0) return raw;
      let input=source;
      const {flow,bloom,colour}=project;
      for(let i=0;i<flow.length;i++) {
        const id=flow[i],final=i===flow.length-1;
        const output=final?processed:(stages[i%2]??=gpu.target(source.width,source.height));
        const amount=final?strength:1;
        // Hold intermediates in encoded RGBA8 at full strength. Cache only
        // scratch outputs. A standalone experiment can overwrite processed.
        const clock=id==='look'?active.animated:id==='lens'&&colour.animated;
        const key=id==='look'?active:id==='bloom'?JSON.stringify(bloom):colour[id];
        const stamp=clock?t:0;
        if(final||output.stage!==id||output.settings!==key||output.time!==stamp||
          output.inputRevision!==input.revision) {
          if(id==='look') shade(output,amount);
          else if(id==='bloom') passes.authoredBloom(project.shown,input,output,amount,source,bloom);
          else passes.authoredColour(id,colour,t,input,output,amount,source);
          output.stage=id;
          output.settings=key;
          output.time=stamp;
          output.inputRevision=input.revision;
          output.revision=++revision;
        }
        input=output;
      }
      return {before:source,after:input};
    }
    function renderProject() {
      try {return authored();}
      catch(error) {
        if(!(project.bloom||project.colour)||!error.allocation||gl.isContextLost()) throw error;
        // A 2×1 probe can pass on a device with insufficient memory for the
        // actual frame. Release transient surfaces before retrying the look.
        trimStages();
        passes.retire('look');
        const fallback=project.shown==='final'&&project.passes.includes('look')?'final':'scene';
        project={...project,bloom:null,colour:null,flow:fallback==='final'?['look']:[],
          nativeOnly:true,allocationFallback:true,shown:fallback,
          warning:{
            en:'Insufficient space for all passes. Try a smaller image or F5 in Studio.',
            nl:'Onvoldoende ruimte voor alle stappen. Probeer een kleiner beeld of F5 in Studio.'
          }};
        animated=usesTime();
        return authored();
      }
    }
    function draw(now=0) {
      if(disposed||lost||!source||gl.isContextLost()) return;
      if(now) {
        if(last&&now-last<32) {raf=requestAnimationFrame(draw);return;}
        if(last) t+=Math.min((now-last)/1000,.1);
        last=now;
      }
      bins=null;
      pair=mode==='look'?renderProject():passes.draw(mode,buffer,source,processed,strength);
      present();
      if(mode==='look'&&animated&&!paused&&visible&&!document.hidden) raf=requestAnimationFrame(draw);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf=0;
      last=0;
    }
    function refresh() {stop();draw();}
    function load(image=img,regionData=null) {
      loadFrame(image,regionData,false);
    }
    function loadFrame(image,regionData,restore) {
      if(!image?.naturalWidth||disposed) return;
      const w=image.naturalWidth,h=image.naturalHeight;
      const offline=lost||gl.isContextLost();
      const max=offline?4096:Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      if(w>max||h>max||w*h>8388608)
        fault('Use at most '+max+' px per side and 8,388,608 pixels.',
          'Gebruik maximaal '+max+' px per zijde en 8.388.608 pixels.');
      const labels=restore?regions:frameRegions(regionData,w,h);
      if(offline) {
        img=image;
        if(!restore) bindRegions(labels);
        return;
      }
      if(mode==='look') {
        trimStages();
        passes?.retire('look');
      }
      const next=gpu.target(w,h,gl.RGBA8,image);
      let result;
      try {result=gpu.target(w,h);}
      catch(error) {gpu.release(next);throw error;}
      img=image;
      if(!restore) bindRegions(labels);
      gpu.release(maskTexture);
      maskTexture=null;
      gpu.release(source);
      gpu.release(processed);
      trimStages();
      source=next;
      processed=result;
      pair=null;
      passes?.reset();
      if(project.allocationFallback&&pipeline) {
        project=describe(pipeline);
        animated=usesTime();
      }
      try {refresh();}
      catch(error) {
        mode='look';buffer='final';refresh();
        events.onError?.(error);
      }
    }
    function run(files,parsedPipeline=null,images={}) {
      if(disposed||lost||gl.isContextLost()) fault('WebGL 2 unavailable','WebGL 2 niet beschikbaar');
      const config=parsedPipeline===null?null:window.studioPack.reparsePipeline(parsedPipeline);
      const nextPhotos=checkImages(images,config);
      const replace=nextPhotos.sky!==photos.sky||nextPhotos.water!==photos.water||!textures;
      // Library sources and the pass/technique work reservation form part
      // of the validation key. A cached shader cannot bypass a changed limit.
      const optIn=p=>p?.libraries&&JSON.stringify([p.libraries,p.technique,p.passes]);
      const reuse=active && !!pipeline===!!config && optIn(pipeline)===optIn(config) &&
        names.every(name=>lastValid[name]===files[name]);
      const program=reuse?null:prepare(files,config);
      const info=describe(config);
      const next=reuse?active:gpu.compile(program);
      if(!reuse) {next.animated=program.animate;next.regions=program.regions;}
      const previous={active,animated,project,textures};
      try {
        if(replace) {
          textures=uploadPhotos(nextPhotos);
          // The program may still be cached before a later bloom or lens pass.
          trimStages();
        }
        active=next;
        project=info;
        animated=usesTime();
        refresh();
      } catch(error) {
        if(!reuse) gpu.release(next);
        if(textures!==previous.textures) {releasePhotos(textures);trimStages();}
        ({active,animated,project,textures}=previous);
        refresh();
        throw error;
      }
      if(!reuse) gpu.release(previous.active);
      if(replace&&previous.textures) releasePhotos(previous.textures);
      photos=nextPhotos;
      lastValid={...files};
      pipeline=config;
      trimStages(Math.max(0,project.flow.length-1));
      if(mode==='look'&&!project.bloom) passes?.retire(mode);
      return animated;
    }

    function read(frame,x,y,w,h) {
      const pixels=new Uint8Array(4*w*h);
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame.fbo);
      gl.readPixels(x,frame.height-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      return pixels;
    }
    function inspect(x,y) {
      if(!pair||lost||disposed||gl.isContextLost()) return null;
      const frame=pair.before;
      x=Math.floor(clamp(x,0,frame.width-1));
      y=Math.floor(clamp(y,0,frame.height-1));
      return {before:Array.from(read(frame,x,y,1,1)),after:Array.from(read(pair.after,x,y,1,1))};
    }
    function histogram() {
      if(!pair||lost||disposed||gl.isContextLost()) return null;
      if(!bins) {
        const frame=pair.after;
        const data=read(frame,0,0,frame.width,frame.height);
        bins=new Uint32Array(256);
        for(let i=0;i<data.length;i+=4) bins[Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])]++;
      }
      return bins.slice();
    }
    function select(nextMode,nextBuffer,settings=null) {
      if(!['look','bloom','lights'].includes(nextMode)||(!passes&&nextMode!=='look'))
        fault('This preview is unavailable','Dit voorbeeld is niet beschikbaar');
      if(nextMode==='look' && !['original','final'].includes(nextBuffer))
        fault('Unknown colour output','Onbekende kleuruitvoer');
      const oldMode=mode,oldBuffer=buffer,oldStrength=strength,previous={...preferences};
      if(settings) {
        const {intensity,parameters}=settings;
        if(!source || nextMode==='look' || !parameters || !Number.isInteger(intensity) ||
          intensity<0 || intensity>100 || intensity%5!==0)
          fault('Invalid preview settings','Ongeldige voorbeeldinstellingen');
        if(nextMode==='lights') passes.lights(parameters.capacity,parameters);
        else passes.bloom(parameters);
        strength=intensity/100;
      }
      mode=nextMode;buffer=nextBuffer;
      try {refresh();}
      catch(error) {
        mode=oldMode;buffer=oldBuffer;strength=oldStrength;
        if(settings) {
          Object.assign(preferences,previous);
          passes.reset();
        } else passes?.retire(mode);
        refresh();
        throw error;
      }
      if(mode!==oldMode) {
        passes?.retire(mode==='look'&&project.bloom?'bloom':mode);
        if(mode!=='look') trimStages();
      }
    }
    function stats() {
      const {colour,flow,...meta}=project;
      return {mode,buffer,width:pair?.before.width||0,height:pair?.before.height||0,format:'RGBA8',
        regions:{sky:regions.sky===1,water:regions.water===1,quay:baseRegions.sky===2,mask:!!regions.mask,frame:frameId,
                 skyBottom,waterTop},
        project:{...meta,passes:project.passes.slice(),flow:flow.slice()},
        requested:0,submitted:0,culled:0,shaded:0,overflow:0,shadowed:0,...passes?.stats(mode)};
    }

    function onLost(event) {
      event.preventDefault();
      stop();
      lost=true;
      stages.length=0;
      ++regionTicket;
      gpu=view=active=source=processed=pair=passes=bins=textures=maskTexture=null;
      events.onLost?.();
    }
    function onRestore() {
      if(disposed) return;
      try {
        lost=false;
        init();
        if(lastValid) run(lastValid,pipeline,photos);
        loadFrame(img,null,true);
        events.onRestore?.();
      } catch(error) {events.onError?.(error);}
    }
    function dispose() {
      if(disposed) return;
      disposed=true;
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange',refresh);
      canvas.removeEventListener('webglcontextlost',onLost);
      canvas.removeEventListener('webglcontextrestored',onRestore);
      passes?.dispose();
      gpu?.dispose();
      stages.length=0;
      ++regionTicket;
      gpu=view=active=source=processed=pair=passes=lastValid=bins=pipeline=photos=textures=maskTexture=null;
      baseRegions=regions=frameRegions(null);
    }
    try {init();}
    catch(error) {dispose();events.onError?.(error);return null;}
    canvas.addEventListener('webglcontextlost',onLost);
    canvas.addEventListener('webglcontextrestored',onRestore);
    document.addEventListener('visibilitychange',refresh);
    if('IntersectionObserver' in window) {
      observer=new IntersectionObserver(items=>{
        visible=items[0].isIntersecting;
        refresh();
      });
      observer.observe(canvas);
    }
    return {
      run,load,dispose,inspect,histogram,stats,regions:setRegions,regionMask,
      strength(value) {strength=clamp(value,0,1);refresh();},
      pause(value) {paused=!!value;refresh();},
      time(value) {if(value!==undefined) {t=clamp(value,0,86400);refresh();}return t;},
      exposure(value) {exposure=clamp(value,-3,3);present();},
      split(value) {divider=clamp(value,0,1);present();},
      difference(value) {difference=!!value;present();},
      mode(value) {select(value,'final');},
      experiment(config) {select(config.mode,config.buffer,config);},
      buffer(value) {select(mode,value);},
      lights(capacity,options) {passes?.lights(capacity,options);if(mode==='lights') refresh();},
      bloom(values) {passes?.bloom(values);if(mode==='bloom') refresh();},
      readIrradiance() {return mode==='lights'&&passes?passes.readLinear():null;}
    };
  };
})();
