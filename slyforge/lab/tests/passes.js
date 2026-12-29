// GPU-only tests loaded by preview.cjs, never by the editor.
window.testPasses=async({renderer:r,gl,image,canvas,result,expect,snapshot,original,mid,small,wait})=>{
  const capture=()=>{
    r.split(0);
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    expect(gl.getError()===gl.NO_ERROR,'frame read failed');
    return pixels;
  };
  const identical=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  function reject(fn) {
    try {fn();} catch(e) {expect(e.en && e.nl,'missing bilingual error');return;}
    throw Error('Expected rejection');
  }
  expect(r.stats().bloomAvailable,'graph unavailable '+r.stats().bloomError);
  r.experiment({mode:'bloom',parameters:r.stats().parameters,intensity:65,buffer:'final'});
  const bloom=result.bloom={format:r.stats().format,parameters:r.stats().parameters,passes:{}};
  r.strength(0);
  expect(identical(capture(),original),'graph zero strength');
  r.strength(1);
  const full=capture();
  expect(!identical(full,original),'glow absent');
  r.strength(.65);
  const half=capture();
  result.images['bloom.png']=snapshot();
  result.images['bloom-65-full.png']=canvas.toDataURL();
  r.strength(1);
  result.images['bloom-100-full.png']=canvas.toDataURL();
  r.strength(.65);
  let max=0,changed=0;
  for(let i=0;i<half.length;++i) {
    max=Math.max(max,Math.abs(half[i]-Math.round(.65*full[i]+.35*original[i])));
    if(i%4===0&&(half[i]!==original[i]||half[i+1]!==original[i+1]||half[i+2]!==original[i+2])) changed++;
    if(i%4===3) expect(half[i]===original[i],'bloom alpha changed');
  }
  expect(max<=1,'bloom intensity');
  Object.assign(bloom,{zeroMismatches:0,maxBlendError:max,changedAt65:changed});
  for(const node of studioCatalog.graph.passes) {
    r.buffer(node.id);
    const pixels=capture();
    let lit=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]||pixels[i+1]||pixels[i+2]) lit++;
    expect(lit>0,node.id+' output empty');
    bloom.passes[node.id]=lit;
  }
  r.buffer('final');
  expect(identical(capture(),half),'inspection changed result');
  for(const [name,value] of Object.entries({threshold:.18,knee:.25,radius:8,amount:1.55})) {
    r.bloom({[name]:value});
    expect(!identical(capture(),half),'graph parameter had no effect '+name);
    r.bloom(bloom.parameters);
    expect(identical(capture(),half),'stale pass '+name);
  }
  r.bloom({amount:0});
  expect(identical(capture(),original),'bloom amount bypass');
  r.bloom(bloom.parameters);
  reject(()=>r.bloom({radius:512}));
  reject(()=>r.bloom({threshold:.3333}));
  reject(()=>r.buffer('worldPosition'));
  reject(()=>r.experiment({mode:'bloom',parameters:{radius:7},intensity:25,buffer:'not-a-pass'}));
  expect(identical(capture(),half),'rejected edit mutated graph');
  r.mode('look');
  expect(identical(capture(),mid),'v1 not restored');

  const lights=result.lights={counts:[],isolated:{},reference:{}};
  r.experiment({mode:'lights',parameters:{capacity:64,count:64,ninth:true,last:true,overlap:false},intensity:100,buffer:'final'});
  expect(canvas.width===1024&&canvas.height===576,'fixture dimensions');
  function select(capacity,count,overlap=false,ninth=true,last=true) {
    r.lights(capacity,{count,overlap,ninth,last});
    const s=r.stats();
    const eligible=count-Number(!ninth&&count>=9)-Number(!last&&count>=64);
    expect(s.eligible===eligible && s.requested===capacity && s.submitted===Math.min(capacity,eligible) &&
      s.shaded===s.submitted && s.shadowed===0 && s.culled===0 && s.overflow===Math.max(0,eligible-capacity),
      'fixture selection '+JSON.stringify(s));
    if(overlap) expect(s.maxOccupancy===s.submitted,'dense tile truncated');
    expect(gl.getError()===gl.NO_ERROR,'fixture GL state');
    return s;
  }
  for(const count of [0,1,8,9,16,32,63,64,65]) {
    const s=select(64,count);
    lights.counts.push({count,submitted:s.submitted,overflow:s.overflow});
  }
  const record=filename=>{
    r.split(0);
    result.images[filename]=canvas.toDataURL();
  };
  for(const cap of [8,16,32,64]) {
    select(cap,64);
    record('lights-'+cap+'.png');
    select(cap,64,true);
    record('lights-overlap-'+cap+'.png');
  }
  const linear=()=>{
    const pixels=r.readIrradiance();
    expect(pixels instanceof Float32Array,'floating-point irradiance unavailable');
    return pixels;
  };
  // Independently evaluate every pixel before display transfer. No tile masks,
  // culling, GPU data arrays or implementation source used as a reference.
  function compare(overlap) {
    const s=select(64,64,overlap);
    expect(s.selectedIds.every((id,i)=>id===i+1),'lost a light ID');
    const actual=linear();
    const targets=[[1,.42,.18],[.24,.64,1],[.28,1,.46],[.89,.32,1]];
    const W=canvas.width,H=canvas.height,z=overlap?50:20,rad=overlap?240:42;
    const power=overlap ? .0075 : .65;
    let maxError=0,lit=0;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
      const px=((x+.5)/W-.5)*1600,py=((y+.5)/H-.5)*900;
      const i=(y*W+x)*4;
      let red=0,green=0,blue=0;
      for(let j=0;j<64;j++) {
        const lx=(j%16-7.5)*(overlap?2:100),ly=(Math.floor(j/16)-3.5)*(overlap?2:100);
        const d2=(px-lx)**2+(py-ly)**2+z*z;
        if(d2>=rad*rad) continue;
        const f=power*(z/Math.sqrt(d2))*(1-d2/(rad*rad))**2;
        red+=f*targets[j%4][0];
        green+=f*targets[j%4][1];
        blue+=f*targets[j%4][2];
      }
      if(red>0) lit++;
      maxError=Math.max(maxError,Math.abs(red-actual[i]),Math.abs(green-actual[i+1]),Math.abs(blue-actual[i+2]));
    }
    const label=overlap?'overlap':'separated';
    expect(maxError<.0005,'pre-transfer error '+label+' '+maxError);
    lights.reference[label]={maxError,lit,maxOccupancy:s.maxOccupancy,occupiedTiles:s.occupiedTiles,references:s.references};
    return actual;
  }
  const all=compare(false);
  for(const id of [9,64]) {
    const s=select(64,64,false,id!==9,id!==64);
    expect(!s.selectedIds.includes(id)&&s.selectedIds.slice(0,8).every((n,i)=>n===i+1),'first eight changed');
    const omitted=linear();
    record('lights-64-omit'+id+'.png');
    const cx=((id-1)%16-7.5)*100,cy=(Math.floor((id-1)/16)-3.5)*100;
    let inside=0,outside=0,peak=0;
    for(let i=0;i<all.length;i+=4) {
      const dx=((i/4%1024+.5)/1024-.5)*1600-cx,dy=((Math.floor(i/4096)+.5)/576-.5)*900-cy;
      const change=Math.max(...[0,1,2].map(c=>Math.abs(all[i+c]-omitted[i+c])));
      peak=Math.max(peak,change);
      if(change>0) {
        if(dx*dx+dy*dy+400<42*42) inside++;
        else outside++;
      }
    }
    expect(inside>0 && outside===0 && peak>.2,'isolated light '+id+' footprint '+inside+' / '+outside);
    lights.isolated[id]={inside,outside,peak};
  }
  compare(true);
  record('lights-overlap.png');
  r.buffer('occupancy');
  record('lights-occupancy.png');
  r.buffer('final');
  const dense=capture();
  reject(()=>r.lights(96));
  reject(()=>r.lights(64,{count:128}));
  expect(identical(capture(),dense),'invalid light request mutated output');
  const ext=gl.getExtension('WEBGL_lose_context');
  ext.loseContext();await wait(3);
  await new Promise(resolve=>setTimeout(resolve,40));
  ext.restoreContext();await wait(4);
  expect(identical(capture(),dense),'context recovery changed lighting');
  r.mode('look');r.strength(.65);
  expect(identical(capture(),mid),'v1 not restored after lighting');
  r.mode('bloom');
  expect(identical(capture(),half),'graph not restored after lighting');

  // Resize while the graph is active, then inspect an odd-sized, local image.
  image.src=small.toDataURL();
  await image.decode();r.load();r.buffer('quarter');
  expect(canvas.width===97 && canvas.height===65,'resize');
  expect(capture().some((x,i)=>i%4!==3 && x>0),'resize left stale graph');
  // Independently validate all nine stages on the asymmetric odd-sized image
  // with a fractional radius to exercise edge clamping and subpixel filtering.
  r.buffer('original');
  const input=capture();
  r.bloom({radius:5.5,knee:.17,threshold:.35});
  const reference=golden(input,97,65,r.stats().parameters,.65);
  bloom.maxCodeError={};
  for(const [name,bytes] of Object.entries(reference)) {
    r.buffer(name);
    const gpu=capture();
    let maxError=0;
    for(let i=0;i<bytes.length;i++) maxError=Math.max(maxError,Math.abs(gpu[i]-bytes[i]));
    bloom.maxCodeError[name]=maxError;
    expect(maxError<=2,'independent bloom reference '+name+' error '+maxError);
  }
  r.mode('look');
  const fallback=document.createElement('canvas'),noFloat=fallback.getContext('webgl2');
  const get=noFloat.getExtension.bind(noFloat);
  noFloat.getExtension=name=>/color_buffer/.test(name)?null:get(name);
  const v1=frameRenderer(fallback,image);
  v1.run(studioCatalog.presets.find(p=>p.id==='luna-notte').files);
  v1.load();
  const prior=v1.inspect(12,5);
  expect(!v1.stats().bloomAvailable,'missing float extension fallback');
  reject(()=>v1.mode('bloom'));
  expect(v1.stats().mode==='look' && JSON.stringify(v1.inspect(12,5))===JSON.stringify(prior),'lost last valid selection');
  v1.run(studioCatalog.presets.find(p=>p.id==='luna-notte').files,
    {version:2,technique:'raster',passes:['look','bloom'],params:{}});
  const project=v1.stats().project;
  expect(project.nativeOnly&&project.warning.nl&&project.warning.en,'unsupported graph missing fallback');
  expect(JSON.stringify(v1.inspect(12,5))===JSON.stringify(prior),'unsupported graph did not preserve colour look');
  v1.mode('lights');
  expect(v1.stats().format==='RGBA8' && !v1.readIrradiance(),'unorm lighting fallback mislabeled');
  v1.mode('look');
  v1.dispose();
  const catalog=window.studioCatalog;
  try {
    for(const invalid of [
      graph=>graph.version++,
      graph=>graph.passes[1].inputs=['final'],
      graph=>graph.passes[3].scale=.1,
      graph=>graph.passes[5].format='rgba8',
      graph=>graph.passes[4].op='glsl',
      graph=>graph.passes.push(graph.passes[0]),
      graph=>graph.histories.push('fabricated-motion')
    ]) {
      const graph=structuredClone(catalog.graph);
      invalid(graph);
      window.studioCatalog={...catalog,graph};
      const check=frameRenderer(fallback,image);
      check.load();
      reject(()=>check.mode('bloom'));
      expect(check.stats().mode==='look','invalid graph fallback');
      check.dispose();
    }
  } finally {window.studioCatalog=catalog;}
  const absent=document.createElement('canvas');
  absent.getContext=()=>null;
  expect(frameRenderer(absent,image)===null,'unavailable context');
  result.fallback='Without RGBA16F the v1 look was preserved and the light demo used RGBA8';
};

// Independent double-precision CPU reference. Inputs and outputs are laid out
// in GL readback order. Using absolute pixel coordinates avoids sharing the GPU
// implementation's UV arithmetic. The inspected intermediates are sRGB-encoded.
function golden(input,W,H,{threshold,knee,radius,amount},strength,original=input) {
  function surface(w,h,fn) {
    const data=new Float64Array(w*h*3);
    for(let row=0;row<h;row++) for(let col=0;col<w;col++)
      for(let c=0;c<3;c++) data[(row*w+col)*3+c]=fn(col,row,c);
    function get(x,y,c) {
      const i=Math.max(0,Math.min(w-1,x)),j=Math.max(0,Math.min(h-1,y));
      return data[(j*w+i)*3+c];
    }
    function sample(x,y,c) {
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
      return (get(i,j,c)*(1-u)+get(i+1,j,c)*u)*(1-v)+(get(i,j+1,c)*(1-u)+get(i+1,j+1,c)*u)*v;
    }
    return {get,sample,w,h};
  }
  function box(src,factor) {
    const w=Math.ceil(W/factor),h=Math.ceil(H/factor);
    return surface(w,h,(x,y,c)=>{
      const u=(x+.5)*src.w/w,v=(y+.5)*src.h/h;
      return (src.sample(u-1,v-1,c)+src.sample(u,v-1,c)+src.sample(u-1,v,c)+src.sample(u,v,c))*.25;
    });
  }
  function blur(src,stepX,stepY) {
    return surface(src.w,src.h,(x,y,c)=>{
      let sum=0;
      for(let k=-2;k<=2;k++)
        sum+=src.sample(x+stepX*k*radius/4,y+stepY*k*radius/4,c)*[1,4,6,4,1][k+2];
      return sum/16;
    });
  }
  const normalized=(v)=>Math.max(0,Math.min(v,1));
  const encode=v=>v<.0031308?v*12.92:1.055*v**(1/2.4)-.055;
  const base=surface(W,H,(x,y,c)=>{
    const value=input[(y*W+x)*4+c]/255;
    return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;
  });
  const a=surface(W,H,(x,y,c)=>{
    const y0=.2126*base.get(x,y,0)+.7152*base.get(x,y,1)+.0722*base.get(x,y,2);
    const t=Math.max(0,Math.min(2*knee,y0-threshold+knee));
    return base.get(x,y,c)*Math.max(y0-threshold,t*t/(4*knee))/Math.max(.0001,y0);
  });
  const downsample=box(a,2),quarter=box(downsample,4);
  const x2=blur(downsample,1,0),x4=blur(quarter,1,0);
  const normal=blur(x2,0,1),wide=blur(x4,0,1);
  function magnify(src,x,y,c) {return src.sample((x+.5)*src.w/W-.5,(y+.5)*src.h/H-.5,c);}
  const upsample=surface(W,H,(x,y,c)=>.75*magnify(normal,x,y,c)+.25*magnify(wide,x,y,c));
  const final=surface(W,H,(x,y,c)=>{
    const src=base.get(x,y,c);
    return normalized(src+(1-src)*amount*upsample.get(x,y,c));
  });
  const outputs={};
  for(const [name,src] of Object.entries({threshold:a,downsample,quarter,x2,blur:normal,x4,wide,upsample,final})) {
    const dest=outputs[name]=new Uint8Array(W*H*4);
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
      const i=(y*W+x)*4;
      for(let c=0;c<3;c++) {
        const color=encode(magnify(src,x,y,c))*255;
        dest[i+c]=Math.round(src===final?(color*strength+original[i+c]*(1-strength)):color);
      }
      dest[i+3]=src===final?original[i+3]:255;
    }
  }
  return outputs;
}
