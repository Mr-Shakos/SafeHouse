// A small viewer for Astra's own single-buffer GLB and its authored Boost clip.
// The poster stays visible if the browser has no WebGL 2 or the file is unavailable.
'use strict';
(async () => {
  const box=document.querySelector('#viewer');
  const canvas=document.querySelector('#model');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!gl) return;
  const response=await fetch('media/astra.glb');
  if(!response.ok) return;
  const raw=await response.arrayBuffer();
  const header=new DataView(raw), jsonLength=header.getUint32(12,true);
  if(header.getUint32(0,true)!==0x46546c67 || header.getUint32(8,true)!==raw.byteLength)return;
  const model=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,jsonLength)));
  const base=28+jsonLength;
  const attribute=index=>{
    const a=model.accessors[index],v=model.bufferViews[a.bufferView];
    const type=a.componentType===5126?Float32Array:a.componentType===5125?Uint32Array:Uint16Array;
    const elements={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    return new type(raw,base+(v.byteOffset||0)+(a.byteOffset||0),elements*a.count);
  };
  const make=(stage,source)=>{
    const part=gl.createShader(stage);
    gl.shaderSource(part,source);gl.compileShader(part);
    if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part));
    return part;
  };
  const program=gl.createProgram();
  gl.attachShader(program,make(gl.VERTEX_SHADER,'#version 300 es\n'+[
    'layout(location=0) in vec3 point;',
    'layout(location=1) in vec3 normal;',
    'layout(location=2) in vec2 st;',
    'uniform vec2 angles, aspect;',
    'uniform vec3 move, stretch;',
    'uniform vec4 turn;',
    'out vec2 uv; out vec3 N, P;',
    'vec3 spin(vec3 p) { return p + 2.0 * cross(turn.xyz,cross(turn.xyz,p)+turn.w*p); }',
    'vec3 view(vec3 p) {',
    '  vec2 c=cos(angles), s=sin(angles);',
    '  p.xz=mat2(c.x,-s.x,s.x,c.x)*p.xz;',
    '  p.yz=mat2(c.y,s.y,-s.y,c.y)*p.yz;',
    '  return p;',
    '}',
    'void main(){',
    '  P=view(spin(stretch*point)+move-vec3(0.,0.54,0.));',
    '  N=view(spin(normal/stretch)); uv=st;',
    '  float w=1.0-P.z*0.26;',
    '  gl_Position=vec4(P.xy*aspect,-P.z,w);',
    '}'
  ].join('\n')));
  gl.attachShader(program,make(gl.FRAGMENT_SHADER,'#version 300 es\n'+[
    'precision highp float;',
    'uniform sampler2D enamel;',
    'uniform vec3 finish, emission;',
    'in vec2 uv; in vec3 N, P; out vec4 color;',
    'float glint(vec3 n,vec3 v,vec3 l,float power){return pow(max(dot(n,normalize(l+v)),0.),power);}',
    'void main(){',
    ' vec3 n=normalize(N), eye=normalize(vec3(0.,0.,3.85)-P);',
    ' vec3 light=normalize(vec3(-.75,.9,.95)), rim=normalize(vec3(.8,.35,-.3));',
    ' vec3 paint=pow(texture(enamel,uv).rgb,vec3(2.2));',
    ' vec3 result=paint*(vec3(.39,.46,.56)+max(dot(n,light),0.)*vec3(1.02,1.0,.95)+max(dot(n,rim),0.)*vec3(.53,.73,.92));',
    ' float edge=pow(1.-clamp(dot(n,eye),0.,1.),4.);',
    ' vec3 gloss=mix(vec3(1.),paint,finish.x*.72);',
    ' float p=24.+105.*(1.-finish.y);',
    ' result+=gloss*(.65*glint(n,eye,light,p)+.78*glint(n,eye,rim,p*.55));',
    ' result+=vec3(.28,.65,.85)*edge*(.24+.4*max(n.y,0.))+emission*.56;',
    ' if(finish.z>.5)result=vec3(.23,.89,.97)*(.54+.46*max(n.z,0.));',
    ' color=vec4(pow(clamp(result,0.,1.),vec3(1./2.2)),1.);',
    '}'
  ].join('\n')));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u=Object.fromEntries(['angles','aspect','move','stretch','turn','finish','emission'].map(n=>[n,gl.getUniformLocation(program,n)]));
  const image=model.bufferViews[model.images[0].bufferView];
  const atlas=await createImageBitmap(new Blob([new Uint8Array(raw,base+image.byteOffset,image.byteLength)],{type:'image/png'}),{colorSpaceConversion:'none'});
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  atlas.close();
  function buffer(data,target){
    const handle=gl.createBuffer();gl.bindBuffer(target,handle);gl.bufferData(target,data,gl.STATIC_DRAW);return handle;
  }
  const parts=model.nodes.map(node=>{
    const mesh=model.meshes[node.mesh].primitives[0];
    const {pbrMetallicRoughness:m,emissiveFactor:e}=model.materials[mesh.material];
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    for(const [name,slot,width] of [['POSITION',0,3],['NORMAL',1,3],['TEXCOORD_0',2,2]]){
      buffer(attribute(mesh.attributes[name]),gl.ARRAY_BUFFER);gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot,width,gl.FLOAT,false,0,0);
    }
    const idx=attribute(mesh.indices), edges=new Uint16Array(idx.length*2);
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];edges.set([a,b,b,c,c,a],i*2);
    }
    const faces=buffer(idx,gl.ELEMENT_ARRAY_BUFFER),lines=buffer(edges,gl.ELEMENT_ARRAY_BUFFER);
    return {vao,faces,lines,count:idx.length,metal:m.metallicFactor,rough:m.roughnessFactor,emission:e||[0,0,0],
      translation:node.translation.slice(),rotation:[0,0,0,1],scale:[1,1,1]};
  });
  const clip=model.animations[0];
  const tracks=clip.channels.map(c=>{
    const s=clip.samplers[c.sampler];
    return {node:parts[c.target.node],path:c.target.path,times:attribute(s.input),values:attribute(s.output)};
  });
  const duration=Math.max(...tracks.map(s=>s.times.at(-1)));
  function pose(seconds) {
    for(const {node,path,times,values} of tracks){
      const rot=path==='rotation',n=rot?4:3,dst=node[path];
      let f=0;while(f+2<times.length&&times[f+1]<seconds)f++;
      const amount=Math.max(0,Math.min(1,(seconds-times[f])/(times[f+1]-times[f])));
      let sign=1;
      if(rot){
        let dp=0;for(let i=0;i<4;i++)dp+=values[f*n+i]*values[(f+1)*n+i];
        if(dp<0) sign=-1;
      }
      for(let i=0;i<n;i++)dst[i]=(1-amount)*values[f*n+i]+amount*sign*values[(f+1)*n+i];
      if(rot){const length=Math.hypot(...dst)||1;for(let i=0;i<4;i++)dst[i]/=length;}
    }
  }
  let yaw=.29,pitch=.08,wire=false,playing=false,started=0,frame=0;
  const play=box.querySelector('#animate'),mesh=box.querySelector('#wire');
  gl.enable(gl.DEPTH_TEST);
  function paint(now){
    frame=0;
    const w=canvas.width,h=canvas.height;
    if(w<2||h<2||gl.isContextLost())return;
    if(playing){
      const elapsed=(now-started)/1000;
      if(elapsed>duration){playing=false;play.setAttribute('aria-pressed','false');pose(0);}
      else{pose(elapsed);redraw();}
    }
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.angles,yaw,pitch);
    const scale=Math.min(1.46,1.52*w/h);
    gl.uniform2f(u.aspect,scale*h/w,scale);
    for(const part of parts){
      gl.bindVertexArray(part.vao);
      gl.uniform3fv(u.move,part.translation);gl.uniform3fv(u.stretch,part.scale);gl.uniform4fv(u.turn,part.rotation);
      gl.uniform3f(u.finish,part.metal,part.rough,wire?1:0);gl.uniform3fv(u.emission,part.emission);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire?part.lines:part.faces);
      gl.drawElements(wire?gl.LINES:gl.TRIANGLES,part.count*(wire?2:1),gl.UNSIGNED_SHORT,0);
    }
    box.classList.add('ready');
  }
  function redraw(){if(!frame)frame=requestAnimationFrame(paint);}
  const resize=()=>{
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(canvas.clientWidth*dpr);canvas.height=Math.round(canvas.clientHeight*dpr);redraw();
  };
  new ResizeObserver(resize).observe(box);
  canvas.onwebglcontextlost=()=>{box.classList.remove('ready');box.querySelector('.model-buttons').hidden=true;};
  let drag=null;
  function rotate(x,y){yaw+=x;pitch=Math.max(-1.3,Math.min(1.3,pitch+y));redraw();}
  canvas.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!drag||!e.isPrimary)return;rotate((e.clientX-drag[0])*.012,(e.clientY-drag[1])*.009);drag=[e.clientX,e.clientY];};
  canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;};
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];
    if(delta){e.preventDefault();rotate(...delta);}
    if(e.key==='Home'){e.preventDefault();box.querySelector('#reset-view').click();}
  };
  mesh.onclick=()=>{wire=!wire;mesh.setAttribute('aria-pressed',String(wire));redraw();};
  play.onclick=()=>{playing=!playing;play.setAttribute('aria-pressed',String(playing));started=performance.now();if(!playing)pose(0);redraw();};
  box.querySelector('#reset-view').onclick=()=>{
    yaw=.29;pitch=.08;playing=wire=false;pose(0);play.setAttribute('aria-pressed','false');mesh.setAttribute('aria-pressed','false');redraw();
  };
  pose(0);resize();box.querySelector('.model-buttons').hidden=false;box.querySelector('.drag-note').hidden=false;
})().catch(err=>console.warn('3D preview unavailable',err.message));
