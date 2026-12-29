// Host-only grade/lens integration with authored Studio v2 projects.
(() => {
  'use strict';
  function pipeline(passes,params={},debug='final',technique='raster') {
    return {version:2,passes,params,debug,technique};
  }
  function frame({renderer,gl,canvas,expect}) {
    renderer.split(0);
    const out=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,out);
    expect(gl.getError()===gl.NO_ERROR,'colour output readback');
    return out;
  }
  function delta(a,b) {
    let peak=0,pixels=0,alpha=0;
    for(let i=0;i<a.length;i+=4) {
      const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
      if(d!==0) pixels++;
      if(a[i+3]!==b[i+3]) alpha++;
      peak=Math.max(peak,d);
    }
    return {peak,pixels,alpha};
  }
  const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const stages=['look','grade','bloom','lens'];
  const settings={gradeExposure:.7,gradeTemperature:.21,gradeTint:-.05,gradeVibrance:.38,
    gradeCurve:2,gradeRecover:.22,gradeSharpen:.25,gradeShadows:-.65,gradeHighlights:.25,
    lensVignette:.25,lensStreak:.25,lensHalation:.25,lensGrain:.15,lensDistortion:.04,
    lensDispersion:.7,lensThreshold:.45,lensDiffusion:.16,threshold:.42,radius:5,knee:.1,amount:.58};
  window.testColourFrame=context=>{
    const {renderer:r,canvas,portable,expect,original,result}=context;
    const take=()=>frame(context);
    const proof=result.colour={};
    // Keep the side-by-side comparison spatially aligned. Radial shifts
    // are tested separately below with an explicitly warped vertex shader.
    const soft={...settings,gradeExposure:.08,gradeCurve:0,gradeVibrance:.16,gradeTemperature:.05,
      gradeShadows:-.17,gradeHighlights:.09,gradeRecover:.07,gradeShoulder:.62,
      lensVignette:.15,lensDistortion:0,lensDispersion:0,lensGrain:0,amount:.24,lensHalation:.14};
    const config=pipeline(stages,soft);
    proof.frame=config;
    r.run(portable,config);
    const info=r.stats().project;
    expect(!info.warning&&eq(info.flow,stages),'colour graph unavailable '+JSON.stringify(info));
    const partial=take();
    result.images['look-grade-bloom-lens-65.png']=canvas.toDataURL();
    r.strength(1);
    const full=take();
    result.images['look-grade-bloom-lens-100.png']=canvas.toDataURL();
    r.strength(0);
    expect(eq(take(),original),'colour mix zero');
    const predicted=full.map((v,i)=>Math.round(v*.65+original[i]*.35));
    proof.blend=delta(partial,predicted);
    expect(proof.blend.peak<=1&&!proof.blend.alpha,'colour intensity applied more than once');
    proof.changed=delta(full,original);
    expect(proof.changed.pixels>0&&!proof.changed.alpha,'invisible combined colour');
    r.strength(.65);
    r.run(portable);
  };
  // Compare every legal order with independent one-step renders. Re-upload
  // the previous output as opaque RGB8 to avoid PNG alpha rounding. Check the
  // original alpha of the combined render independently, at every pixel.
  async function checkOrders(context,files,original) {
    const {renderer:r,canvas,expect}=context;
    const w=canvas.width,h=canvas.height;
    const image=new Image(),target=document.createElement('canvas'),source=document.createElement('canvas');
    const gl=target.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false});
    const single=frameRenderer(target,image);
    single.pause(true);
    single.time(r.time());
    source.width=w;source.height=h;
    const ctx=source.getContext('2d'),plane=ctx.createImageData(w,h);
    const orders={};
    const upload=async bytes=>{
      for(let y=0;y<h;y++) {
        const pos=(h-y-1)*w*4;
        plane.data.set(bytes.subarray(pos,pos+w*4),y*w*4);
      }
      for(let i=3;i<plane.data.length;i+=4) plane.data[i]=255;
      ctx.putImageData(plane,0,0);
      image.src=source.toDataURL();await image.decode();
      single.load();
    };
    async function walk(prefix,input) {
      await upload(input);
      const descendants=[];
      for(const id of stages) {
        if(prefix.includes(id)||(id==='look'&&prefix.length)) continue;
        const path=[...prefix,id],name=path.join('-');
        single.run(files,pipeline([id],settings));
        const reference=frame({renderer:single,gl,canvas:target,expect});
        r.run(files,pipeline(path,settings));
        const actual=frame(context),error=delta(reference,actual);
        const alpha=delta(original,actual).alpha;
        expect(error.peak<=1&&!alpha,'pass output mismatch '+name+' '+JSON.stringify(error));
        orders[name]=error.peak;
        descendants.push([path,reference]);
      }
      for(const [path,pixels] of descendants) if(path.filter(p=>p!=='look').length<3) await walk(path,pixels);
    }
    try {await walk([],original);}
    finally {single.dispose();}
    expect(Object.keys(orders).length===31,'incomplete colour permutation check');
    return orders;
  }
  window.testColourGraph=async context=>{
    const {renderer:r,canvas,gl,portable,expect,result,wait}=context;
    const proof=result.colour,take=()=>frame(context);
    const warped={...portable,'screen.vert':'vec2 sfVertex(vec2 uv){return vec2(1.-uv.x,uv.y);}'};
    const render=(steps,params=settings,debug='final',technique='raster')=>{
      r.run(warped,pipeline(steps,params,debug,technique));
      return take();
    };
    const meta=()=>r.stats().project;
    r.strength(1);
    const original=render(stages,settings,'scene');
    const a=render(['grade','lens'],{});
    const b=render(['lens','grade'],{});
    expect(eq(original,a)&&eq(original,b),'grade/lens defaults altered source');
    const simple=render(['look','bloom']);
    expect(eq(simple,render(stages,{threshold:settings.threshold,knee:settings.knee,
      radius:settings.radius,amount:settings.amount})),'neutral passes changed look/bloom');
    proof.identity=true;
    const ev=render(['grade'],{gradeExposure:1});
    const predicted=original.map((v,i)=>{
      if((i&3)===3) return v;
      const s=v/255;
      const l=(s<=.04045?s/12.92:Math.pow((s+.055)/1.055,2.4))*2;
      return Math.min(255,Math.round(255*(l<=.0031308?12.92*l:1.055*Math.pow(l,1/2.4)-.055)));
    });
    proof.exposure=delta(ev,predicted);
    expect(proof.exposure.peak<=1&&!proof.exposure.alpha,'+1 EV incorrect in full host');
    proof.order=delta(render(['grade','lens']),render(['lens','grade']));
    expect(proof.order.pixels>0&&!proof.order.alpha,'pass order ignored');
    const full=render(stages);
    const switched=render(['look','bloom','grade','lens']);
    proof.bloomOrder=delta(full,switched);
    expect(proof.bloomOrder.pixels>0&&!proof.bloomOrder.alpha,'bloom order ignored');
    r.strength(0);
    expect(eq(render(stages),original),'warped zero');
    const debug=render(stages,settings,'threshold');
    r.strength(1);
    expect(eq(debug,render(stages,{...settings,lensDistortion:-.2},'threshold'))&&
      eq(debug,render(stages.slice(0,3),settings,'threshold')),'debug depends on downstream lens');
    expect(!eq(debug,render(stages,{...settings,gradeExposure:-2},'threshold')),'changed grade did not affect upstream threshold');
    expect(eq(render(stages),full),'stale scratch cache after reorder');
    proof.debug=true;
    expect(eq(render(['grade','lens'],settings,'threshold'),original)&&meta().warning?.nl,
      'unsupported debug silently selected another effect');
    const customNative=studioCatalog.pipeline.passes.find(p=>p.id==='occlusion');
    if(customNative) {
      const mixed=['look','grade','occlusion','bloom','lens'];
      expect(eq(full,render(mixed,settings,'final','screen'))&&meta().nativeOnly&&meta().warning?.en,
        'native pass misrepresented');
      expect(eq(full,render(mixed))&&meta().dormant&&!meta().nativeOnly,'dormant pass misrepresented');
      proof.native='occlusion';
    }
    for(const technique of ['raster','screen','hybrid','software']) {
      const expected=technique==='hybrid'||technique==='software';
      expect(eq(render(['world'],{},'final',technique),original)&&meta().dormant!==expected&&
        meta().nativeOnly===expected&&meta().warning?.nl,'world mode '+technique);
    }
    proof.worldModes=true;
    const grain=pipeline(['lens'],{lensGrain:.9,lensGrainRate:24});
    expect(r.run(warped,grain),'animated grain did not start');
    r.time(2);
    const frozen=take();
    r.time(2.001);
    expect(eq(frozen,take()),'grain changed inside a single phase');
    r.time(3);
    expect(!eq(frozen,take()),'grain did not animate');
    r.time(2);
    expect(eq(frozen,take()),'pinned grain failed to repeat');
    expect(!r.run(warped,pipeline(['lens'],{lensGrain:.5})),'stationary grain spends time');
    proof.grain=true;
    const single=render(['look']);
    const allocate=gl.createTexture;
    try {
      gl.createTexture=()=>null;
      expect(eq(render(stages),single)&&meta().allocationFallback,'scratch allocation failure');
    } finally {gl.createTexture=allocate;}
    expect(eq(render(stages),full)&&!meta().allocationFallback,'scratch allocation retry');
    proof.allocationRetry=true;
    const ext=gl.getExtension('WEBGL_lose_context');
    ext.loseContext();await wait(7);
    await new Promise(resolve=>setTimeout(resolve,40));
    ext.restoreContext();await wait(8);
    expect(eq(take(),full)&&eq(meta().flow,stages),'colour context restore');
    proof.restore=true;
    proof.permutations=await checkOrders(context,warped,original);

    const target=document.createElement('canvas'),noFloat=target.getContext('webgl2');
    const get=noFloat.getExtension.bind(noFloat);
    noFloat.getExtension=name=>/color_buffer/.test(name)?null:get(name);
    const alt=frameRenderer(target,context.image);
    try {
      alt.pause(true);alt.time(r.time());alt.load();
      alt.run(warped,pipeline(stages,settings));
      const info=alt.stats().project;
      expect(info.nativeOnly&&info.warning.en&&eq(info.flow,['look','grade','lens']),
        'unavailable bloom disabled other colour operations');
      const reference=render(['look','grade','lens']);
      const actual=frame({renderer:alt,gl:noFloat,canvas:target,expect});
      const diff=delta(reference,actual);
      // The unpremultiplied channel at one translucent pixel is verified
      // separately by the regular renderer.
      expect(diff.pixels<=1,'SDR fallback changed opaque pixels');
      proof.noFloat=info.flow;
    } finally {alt.dispose();}
  };
})();
