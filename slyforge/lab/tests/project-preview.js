// GPU integration of edited pipelines. Test against the same source, linked
// shader and numerical reference as the independent demos.
(() => {
  'use strict';
  const pipeline=(passes,debug='final',params={},technique='raster')=>({version:2,technique,passes,params,debug});
  const equal=(a,b)=>a.length===b.length && a.every((v,i)=>b[i]===v);
  function frame({renderer,canvas,gl,expect}) {
    renderer.split(0);
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    expect(gl.getError()===gl.NO_ERROR,'authored output readback');
    return pixels;
  }
  window.testProject=context=>{
    const {renderer:r,expect,portable,legacy,mid,original,result,canvas}=context;
    const take=()=>frame(context);
    const a=result.authored={look:true,bloom:true,combined:true,debug:[],nativeHelpers:[]};
    const look=pipeline(['look']),bloom=pipeline(['bloom']),both=pipeline(['look','bloom']);
    r.run(portable,look);
    const lookOnly=take();
    let changes=0,peak=0;
    for(let i=0;i<lookOnly.length;i++) {
      if(lookOnly[i]!==mid[i]) changes++;
      peak=Math.max(peak,Math.abs(lookOnly[i]-mid[i]));
    }
    a.lookDifference={channels:changes,peak};
    expect(peak<=1,'look-only changed identity-UV v1 by '+JSON.stringify(a.lookDifference));
    r.run(portable,bloom);
    const only=take();
    expect(!equal(only,original),'bloom-only unavailable');
    const custom={...legacy,'post.frag':'vec3 sfShade(vec3 c,vec2 uv){return vec3(1.,.4,.1);}'};
    r.run(custom,bloom);
    expect(equal(take(),only),'disabled look was applied');
    r.mode('bloom');
    expect(equal(take(),only),'standalone and authored bloom differ');
    r.mode('look');
    r.run(portable,both);
    const combined=take();
    expect(!equal(combined,mid)&&!equal(combined,only),'missing composition');
    // Simulate a device that passes the filtering test but cannot allocate
    // real-size bloom surfaces. Explicit retry must restore the full graph.
    r.run(portable,look);
    const allocate=context.gl.createTexture;
    try {
      context.gl.createTexture=()=>null;
      r.run(portable,both);
      expect(r.stats().project.allocationFallback && equal(take(),lookOnly),'large-texture fallback');
    } finally {context.gl.createTexture=allocate;}
    r.run(portable,both);
    expect(equal(take(),combined)&&!r.stats().project.allocationFallback,'allocation retry');
    a.allocationRetry=true;
    result.images['look-bloom-65-full.png']=canvas.toDataURL();
    r.strength(0);
    expect(equal(take(),original),'combined zero did not bypass');
    r.strength(1);
    const full=take();
    result.images['look-bloom-100-full.png']=canvas.toDataURL();
    let maxBlend=0;
    for(let i=0;i<full.length;i++)
      maxBlend=Math.max(maxBlend,Math.abs(combined[i]-Math.round(original[i]*.35+full[i]*.65)));
    expect(maxBlend<=1,'combined strength was applied more than once');
    a.maxBlendError=maxBlend;
    for(const debug of ['scene','threshold','blur','wide']) {
      r.run(portable,{...both,debug});
      const test=take();
      expect(equal(test,original)===(debug==='scene'),'debug output '+debug);
      r.strength(0);
      expect(equal(take(),test),'debug depends on intensity '+debug);
      r.strength(1);
      a.debug.push(debug);
    }
    r.strength(.65);
    const meta=()=>r.stats().project;
    for(const id of ['depth','normals','tiles','lights','diffuse','specular']) {
      r.run(portable,{...both,debug:id});
      expect(meta().shown==='scene' && meta().nativeOnly && meta().warning.en && meta().warning.nl &&
        equal(take(),original),'unavailable debug view misrepresented '+id);
    }
    const requested=pipeline(['look','lights','bloom'],'final',{},'screen');
    for(const passes of [requested.passes,['look','bloom','lights']]) {
      r.run(portable,{...requested,passes});
      expect(equal(take(),combined)&&meta().nativeOnly&&!meta().dormant&&meta().warning.en,
        'native lighting substituted with synthetic light data');
    }
    r.run(portable,{...requested,technique:'raster'});
    expect(equal(take(),combined)&&meta().dormant&&!meta().nativeOnly,'raster lights ran');
    r.run(portable,pipeline(['lights'],'final',{},'screen'));
    expect(meta().shown==='scene' && meta().nativeOnly && equal(take(),original),'native-only fallback');
    r.run(portable,both);
    for(const symbol of ['sfLightCapacity','sfLightCount','sfIrradiance','sfLampCount']) {
      let failure;
      try {
        r.run({...portable,'post.frag':'vec3 sfShade(vec3 c,vec2 uv){\n  '+symbol+'();\n  return c;\n}'},both);
      } catch(error) {failure=error;}
      expect(failure?.file==='post.frag' && failure.line===2 && failure.column===3 &&
        failure.en.includes('F5')&&failure.nl.includes('F5'),'native helper '+symbol);
      a.nativeHelpers.push(symbol);
    }
    let failure;
    try {r.run(portable,pipeline(['bloom','look']));} catch(error) {failure=error;}
    expect(failure?.en&&failure.nl&&equal(take(),combined),'bad order replaced a valid project');
    r.run(portable,{...both,params:{threshold:.301,knee:.083,radius:5.25}});
    expect(!equal(take(),combined),'sparse non-step settings ignored');
    r.run(portable,both);
    r.experiment({mode:'lights',parameters:{capacity:64,count:9},intensity:70,buffer:'final'});
    r.mode('look');
    r.strength(.65);
    expect(equal(take(),combined),'standalone demo damaged authored state');
    r.run(portable);
    expect(meta().version===1&&equal(take(),mid),'v1 copy restoration');
  };

  window.testProjectReference=async context=>{
    const {renderer:r,gl,canvas,expect,portable,result,wait}=context;
    const take=()=>frame(context);
    const warped={...portable,'screen.vert':'vec2 sfVertex(vec2 uv) {return vec2(1.-uv.x,uv.y);}'};
    r.run(warped,pipeline(['look'],'scene'));
    const original=take();
    r.run(warped,pipeline(['look']));
    r.strength(1);
    const look=take();
    expect(!equal(look,original),'custom vertex did not affect look');
    r.strength(0);
    expect(equal(take(),original),'warped zero');
    r.strength(.65);
    const params={threshold:.301,knee:.083,radius:5.25,amount:.605};
    const both=pipeline(['look','bloom'],'final',params);
    const reference=golden(look,canvas.width,canvas.height,params,.65,original);
    const errors={};
    for(const debug of ['threshold','blur','wide','final']) {
      r.run(warped,{...both,debug});
      const expected=reference[debug],actual=take();
      let max=0;
      for(let i=0;i<expected.length;i++) max=Math.max(max,Math.abs(expected[i]-actual[i]));
      expect(max<=2,'warped combined reference '+debug+' '+max);
      errors[debug]=max;
    }
    const composed=take();
    for(let i=3;i<composed.length;i+=4) expect(composed[i]===original[i],'scene alpha changed');
    r.strength(0);
    expect(equal(take(),original),'warped combined zero');
    r.strength(.65);
    const ext=gl.getExtension('WEBGL_lose_context');
    ext.loseContext();await wait(5);
    await new Promise(resolve=>setTimeout(resolve,40));
    ext.restoreContext();await wait(6);
    expect(r.stats().project.version===2 && equal(take(),composed),'project context restore');
    result.authored.warpedReference=errors;
  };
})();
