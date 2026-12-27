import * as shader from './surface.js';

const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=v=>{const d=Math.hypot(...v)||1;return v.map(k=>k/d)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,b)=>{
  const c=Array(16);
  for(let i=0;i<16;i+=4)for(let k=0;k<4;k++)
    c[i+k]=a[k]*b[i]+a[k+4]*b[i+1]+a[k+8]*b[i+2]+a[k+12]*b[i+3];
  return c;
};
const rotation=([x,y,z,w])=>[
  1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,
  2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
  2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,
  0,0,0,1];
function axis(v,rad) {
  const s=Math.sin(rad*.5);
  return rotation([...v.map(k=>k*s),Math.cos(rad*.5)]);
}
function interpolate(a,b,t){
  const cos=a.reduce((s,x,i)=>s+x*b[i],0),sign=cos<0?-1:1;
  const angle=Math.acos(Math.min(1,Math.abs(cos)));
  if(angle<.00001)return a;
  const s=Math.sin(angle),x=Math.sin((1-t)*angle)/s,y=sign*Math.sin(t*angle)/s;
  return a.map((v,i)=>x*v+y*b[i]);
}
function camera(eye,target,aspect,fov) {
  const forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
  const view=[right[0],up[0],-forward[0],0,right[1],up[1],-forward[1],0,right[2],up[2],-forward[2],0,
    -dot(right,eye),-dot(up,eye),dot(forward,eye),1];
  const y=Math.tan(fov*.5),x=y*aspect,n=.025,f=50;
  const proj=[1/x,0,0,0, 0,1/y,0,0, 0,0,-(f+n)/(f-n),-1, 0,0,-2*f*n/(f-n),0];
  return {vp:mul(proj,view),dir:[...right,...up,...forward],field:[x,y]};
}

export async function makeRenderer(canvas,gl){
  const combine=(vs,fs)=>{
    const pg=gl.createProgram();
    for(const [kind,text] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const s=gl.createShader(kind);
      gl.shaderSource(s,text);
      gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(pg,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(pg);
    if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pg));
    const u={};
    for(let i=0;i<gl.getProgramParameter(pg,gl.ACTIVE_UNIFORMS);i++){
      const n=gl.getActiveUniform(pg,i).name;
      u[n]=gl.getUniformLocation(pg,n);
    }
    return {use:()=>gl.useProgram(pg),...u};
  };
  const paint=combine(shader.vertex,shader.paint);
  const stage=combine(shader.screen,shader.floor);
  const flare=combine(shader.flareVS,shader.flareFS);
  const response=await fetch('body.glb');
  if(!response.ok)throw new Error('Model unavailable');
  const raw=await response.arrayBuffer();
  const header=new DataView(raw),count=header.getUint32(12,true),start=count+28;
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(8,true)!==raw.byteLength)throw new Error('Invalid GLB');
  const model=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,count)));
  const chunk=i=>{
    const v=model.bufferViews[i];
    return new Uint8Array(raw,start+(v.byteOffset||0),v.byteLength);
  };
  const bmp=model.images[0];
  const image=await createImageBitmap(new Blob([chunk(bmp.bufferView)],{type:bmp.mimeType}));
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  image.close();
  const buffers=new Map();
  function bind(index,target){
    if(!buffers.has(index)){
      const buffer=gl.createBuffer();
      gl.bindBuffer(target,buffer);
      gl.bufferData(target,chunk(index),gl.STATIC_DRAW);
      buffers.set(index,buffer);
    }else gl.bindBuffer(target,buffers.get(index));
  }
  const meshes=model.meshes.map(m=>m.primitives.map(p=>{
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    for(const [i,name] of ['POSITION','NORMAL','TEXCOORD_0'].entries()){
      const a=model.accessors[p.attributes[name]];
      const v=model.bufferViews[a.bufferView];
      bind(a.bufferView,gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===2?2:3,a.componentType,!!a.normalized,v.byteStride||0,a.byteOffset||0);
    }
    const a=model.accessors[p.indices];
    bind(a.bufferView,gl.ELEMENT_ARRAY_BUFFER);
    const mat=model.materials[p.material],pbr=mat.pbrMetallicRoughness;
    gl.bindVertexArray(null);
    return {vao,count:a.count,type:a.componentType,offset:a.byteOffset||0,metal:pbr.metallicFactor,
      rough:pbr.roughnessFactor,optics:mat.name==='Optics'};
  }));
  const doors=new Map();
  for(const a of model.animations.filter(a=>a.name.endsWith('_open'))){
    const channel=a.channels[0],accessor=model.accessors[a.samplers[channel.sampler].output];
    const packed=chunk(accessor.bufferView);
    const k=Array.from(new Float32Array(raw,packed.byteOffset+(accessor.byteOffset||0),4*accessor.count));
    doors.set(channel.target.node,[k.slice(0,4),k.slice(-4)]);
  }
  const lights=model.nodes.filter(n=>n.name.startsWith('headlight_'));
  const roots=model.scenes[model.scene||0].nodes;
  const spindle=norm([0,-.28,.96]),degs=Math.PI/180;
  const X=[1,0,0],Y=[0,1,0];
  function drawNode(index,parent,state){
    const node=model.nodes[index];
    const hinge=doors.get(index);
    let matrix=hinge?rotation(interpolate(...hinge,state.open)):node.rotation?rotation(node.rotation):I.slice();
    const name=node.name;
    if(/^(wheel|hub|brakes)_/.test(name)){
      if(!name.startsWith('brakes_'))matrix=mul(axis(X,state.roll),matrix);
      if(name.includes('_front_'))matrix=mul(axis(Y,-state.steering*degs),matrix);
    }else if(name==='gt_steering')matrix=axis(spindle,state.steering*1.7*degs);
    else if(name==='gt_speed_needle')matrix=axis(spindle,Math.abs(state.speed)*6*degs);
    else if(name==='gt_rpm_needle')matrix=axis(spindle,(.115+.66*Math.abs(state.speed)/40+(state.speed?.19:0))*240*degs);
    else if(name==='gt_accelerator')matrix=axis(X,state.speed?-12*degs:0);
    else if(name==='gt_brake')matrix=axis(X,state.brake?-8*degs:0);
    else if(name==='gt_selector')matrix=axis(X,(state.speed<0?8:state.speed>0?-10:0)*degs);
    if(node.translation)matrix.splice(12,3,...node.translation);
    const placement=mul(parent,matrix);
    if(node.mesh!==undefined){
      gl.uniformMatrix4fv(paint.model,false,placement);
      for(const prim of meshes[node.mesh]){
        gl.uniform2f(paint.finish,prim.metal,prim.rough);
        gl.uniform1i(paint.optics,prim.optics);
        gl.bindVertexArray(prim.vao);
        gl.drawElements(gl.TRIANGLES,prim.count,prim.type,prim.offset);
      }
    }
    for(const i of node.children||[])drawNode(i,placement,state);
  }
  return state=>{
    const aspect=canvas.width/canvas.height;
    const c=camera(state.eye,state.aim,aspect,state.fov);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    stage.use();
    gl.uniformMatrix3fv(stage.direction,false,c.dir);
    gl.uniform3fv(stage.eye,state.eye);
    gl.uniform2fv(stage.field,c.field);
    gl.uniform1f(stage.lamps,state.light);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);
    paint.use();
    gl.uniform3fv(paint.eye,state.eye);
    gl.uniformMatrix4fv(paint.camera,false,c.vp);
    gl.uniform1f(paint.lamps,state.light);
    for(const root of roots)drawNode(root,I,state);
    gl.bindVertexArray(null);
    if(state.light>0){
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.depthMask(false);
      flare.use();
      gl.uniformMatrix4fv(flare.camera,false,c.vp);
      gl.uniformMatrix3fv(flare.direction,false,c.dir);
      gl.uniform3fv(flare.eye,state.eye);
      for(const n of lights){
        gl.uniform3fv(flare.lamp,n.translation);
        gl.uniform1f(flare.gain,(n.name.endsWith('_aux')?.74:1)*state.light);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  };
}
