// Check the browser route from opt-in sources to actual WebGL driver messages.
(() => {
  'use strict';
  window.testLibraries=({renderer:r,canvas,gl,expect,result})=>{
    const checked=result.libraries={};
    const output=()=>{
      r.split(0);
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      expect(gl.getError()===gl.NO_ERROR,'library frame readback');
      return data;
    };
    const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>b[i]===v);
    const files={
      'screen.vert':'vec2 sfVertex(vec2 uv){return uv;}',
      'common.glsl':'',
      'post.frag':'vec3 sfShade(vec3 c,vec2 uv){return c;}'
    };
    const full={version:2,passes:['look'],technique:'raster',params:{},libraries:{}};
    const names=Array.from('abcdefgh',c=>'lib/'+c+'.glsl');
    for(let i=7;i>=0;i--) {
      full.libraries[names[i]]='// ordinary function\nvec3 helper'+i+'(vec3 c){\n  return c;\n}';
      files['common.glsl']+='#include "'+names[i]+'"\n';
    }
    files['post.frag']='vec3 sfShade(vec3 c,vec2 uv){\n  vec3 taps[2];\n'+
      '  for(int i=0;i<2;++i){ taps[i]=helper7(c); }\n  return taps[1];\n}';
    const pos=(e)=>({file:e?.file,line:e?.line,column:e?.column,reason:e?.en});
    const rejected=(source,graph)=>{
      let error;
      try {r.run(source,graph);} catch(e) {error=e;}
      expect(error?.en&&error?.nl,'invalid library source accepted or untranslated '+JSON.stringify(error));
      return pos(error);
    };
    const changed=(index,body)=>({...full,libraries:{...full.libraries,
      [names[index]]:full.libraries[names[index]].replace('  return c;',body)}});
    const uploaded=[],upload=gl.shaderSource;
    gl.shaderSource=(shader,code)=>{uploaded.push(code);return upload.call(gl,shader,code);};
    try {
      expect(studioPreview.supportsLibraries===true,'library validator unavailable');
      r.strength(1);
      r.run(files,full);
      const first=output();
      const generated=uploaded.join('\n');
      expect(!generated.includes('#include')&&generated.includes('#line 1 11')&&
        generated.includes('sfBound'),'raw or unbounded source reached driver');
      r.run(files,changed(7,'  return c*.45;'));
      const dim=output();
      expect(!equal(first,dim),'edited library shader was reused');
      checked.libraryChange=true;
      for(const index of [6,7]) {
        const bad=changed(index,'  return 1.;');
        const error=rejected(files,bad);
        expect(error.file===names[index]&&error.line===3&&error.reason.includes('GLSL ES 3.00 ·'),
          'wrong location for library '+(4+index)+' '+JSON.stringify(error));
        expect(equal(dim,output()),'compiler failure overwrote last good output');
        checked[index+4]=error;
      }
      const before=uploaded.length;
      const native=rejected(files,changed(6,'  return c*float(sfLightCount());'));
      expect(native.file===names[6]&&native.line===3&&native.column===18&&native.reason.includes('F5'),
        'native helper location '+JSON.stringify(native));
      checked.native=native;
      const directive=rejected(files,changed(7,'  #version 300 es'));
      expect(directive.file===names[7]&&directive.line===3,'invalid directive '+JSON.stringify(directive));
      checked.directive=directive;
      const disabled=rejected(files,{version:2,technique:'raster',passes:['look'],params:{}});
      expect(disabled.file==='common.glsl'&&disabled.line===1,'library flag not in cache key');
      expect(before===uploaded.length&&equal(dim,output()),'invalid library source reached compiler');
      checked.marker=true;
      const expensive={...files,'common.glsl':'','post.frag':
        'vec3 sfShade(vec3 c,vec2 uv){\n  for(int i=0;i<8;i++){\n'+
        '    c+=sfSample(uv)*.001;\n'.repeat(6)+'  }\n  return c;\n}'};
      const minimal={...full,libraries:{}};
      r.run(expensive,minimal);
      const ready=output(),count=uploaded.length;
      const invalid=rejected(expensive,{...minimal,passes:['look','lights','bloom']});
      expect(uploaded.length===count&&invalid.reason.includes('budget')&&equal(ready,output()),
        'graph work limit not refreshed '+JSON.stringify(invalid));
      checked.budget=invalid;
      const fractional=rejected(files,{...full,passes:['look','grade'],params:{gradeCurve:1.5}});
      expect(uploaded.length===count&&equal(ready,output()),'invalid choice passed');
      checked.choice=fractional.reason;
      r.run(files,{...full,passes:['look','grade','lens'],params:{gradeExposure:.25,lensVignette:.1}});
      expect(!r.stats().project.warning&&!equal(first,output()),'portable and library combination failed');
      checked.combined=true;
      // A valid 16 KiB project may grow if the caller expands a compact
      // number before validating the source. Retain the original byte count.
      const raw=JSON.stringify({...full,params:{amount:1e-6}}).replace('0.000001','1e-6');
      const exact=raw.replace('ordinary function','ordinary function'+'x'.repeat(16384-studioPack.bytes(raw).length));
      const parsed=studioPack.parsePipeline(exact);
      expect(studioPack.bytes(JSON.stringify(parsed)).length===16388,'unexpected boundary input');
      r.run(files,parsed);
      expect(equal(output(),first),'valid 16 KiB source did not render');
      parsed.libraries[names[0]]+='x';
      const tooLong=rejected(files,parsed);
      expect(tooLong.reason.includes('16 KiB')&&equal(output(),first),'oversized edit accepted');
      checked.boundary=true;
    } finally {gl.shaderSource=upload;}
  };
})();
