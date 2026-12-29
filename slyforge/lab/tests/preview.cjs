// Run with Node, playwright-core and Chromium. Optional environment overrides
// PLAYWRIGHT_CORE, CHROMIUM, WEBGL_PROOF (existing directory for test receipts).
// The route is served in memory. No game, account, network or browser profile.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const lab=path.resolve(__dirname,'..');
const present=file=>fs.existsSync(path.join(lab,file));

(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']
  });
  try {
    const base='http://127.0.0.1/SafeHouse/slyforge/lab/';
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{
      if(message.type()==='error') errors.push(message.text());
    });
    const files=['template.js','catalog.js','package.js','shader-libraries.js','passes.js','preview.js'];
    for(const file of [...files,'quay.png']) assert(present(file),'missing integration file '+file);
    const test='<meta charset=utf-8><div><canvas></canvas></div><img hidden>'+
      files.map(f=>'<script src="'+f+'"></script>').join('');
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url===base) return route.fulfill({contentType:'text/html',body:test});
      if(url.startsWith(base) && [...files,'quay.png'].includes(url.slice(base.length)))
        return route.fulfill({path:path.join(lab,url.slice(base.length))});
      return route.abort();
    });
    await page.goto(base);
    await page.addScriptTag({path:path.join(lab,'tests/passes.js')});
    await page.addScriptTag({path:path.join(lab,'tests/project-preview.js')});
    await page.addScriptTag({path:path.join(lab,'tests/colour.js')});
    await page.addScriptTag({path:path.join(lab,'tests/libraries.js')});
    const receipt=await page.evaluate(async()=>{
      const expect=(ok,what)=>{if(!ok) throw Error(what);};
      const canvas=document.querySelector('canvas'),image=document.querySelector('img');
      const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false});
      expect(gl,'WebGL2 required for this test');
      const handles={};
      for(const type of ['Texture','Program','Shader','Framebuffer']) {
        const objects=handles[type]=new Set();
        for(const [key,dispose] of [['create'+type,false],['delete'+type,true]]) {
          const invoke=gl[key].bind(gl);
          gl[key]=(...args)=>{
            const out=invoke(...args);
            if(dispose) objects.delete(args[0]); else objects.add(out);
            return out;
          };
        }
      }
      const result={renderer:gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),
        shadingLanguage:gl.getParameter(gl.SHADING_LANGUAGE_VERSION),presets:[],policy:[]};
      const lost=[],issues=[];
      const renderer=frameRenderer(canvas,image,{
        onLost(){lost.push('lost');for(const group of Object.values(handles)) group.clear();},
        onRestore(){lost.push('restored');},
        onError(e){issues.push(e.message);}
      });
      expect(renderer,'WebGL initialization failure '+issues);
      const n=studioPack.names,common=n[1],frag=n[2],vert=n[0];
      const legacy=Object.fromEntries(n.map(key=>[key,studioExample.project['src/'+key]]));
      const preset=studioCatalog.presets.find(p=>p.id==='luna-notte');
      const expected=['bypass','original-plus','performance','balanced','cinematic','luna-notte',
        'world-real','world-real-extreme','lantern','ink','ripple'];
      expect(expected.every(id=>studioCatalog.presets.some(p=>p.id===id)),'required presets absent');
      const portable={...preset.files};
      portable[frag]=studioCatalog.set(portable[frag],'radius',4)+'\n// één bewerking\n';
      const loop='for (int i=0; i<8; ++i) { rgb += vec3(0.0); i=0; }';
      const valid={...legacy,[frag]:'vec3 sfShade(vec3 rgb, vec2 uv){\n  '+loop+'\n  return rgb;\n}'};
      const reject=(label,files,file,line,column,related)=>{
        let error;
        try {renderer.run(files);} catch(e) {error=e;}
        expect(error?.file===file && error?.line===line && (!column||error.column===column),
          label+' mapping: '+JSON.stringify(error));
        if(related) expect(error.related?.file===related && error.related.line===2, label+' missing related location');
        result.policy.push([label,error.file,error.line,error.column||null,error.related?.file||null]);
      };
      renderer.pause(true);
      renderer.time(4.5);
      renderer.run({...valid,[vert]:'vec2 sfVertex(vec2 uv) {for(int j=0;j<8;j++){uv+=vec2(0.0);}return uv;}'});
      reject('nine',{...valid,[frag]:valid[frag].replace('i<8','i<9')},frag,2,3);
      reject('shared loop',{...valid,[common]:'float helper() {\n  for(int j=0;j<3;j++) { }\n  return 0.;\n}'},frag,2,3,common);
      reject('resource',{...valid,[frag]:'/*a\nb*/\n  uniform float t;'},frag,3,3);
      reject('native only',{...valid,[frag]:'//test\n  sfDepth(uv);'},frag,2,3);
      reject('directive',{...valid,[frag]:'#version 300 es'},frag,1,1);
      reject('while',{...valid,[frag]:valid[frag].replace('for','while')},frag,2,3);
      reject('vertex syntax',{...valid,[vert]:'vec2 sfVertex(vec2 uv){\n    return nope;\n}'},vert,2,12);
      reject('common syntax',{...valid,[common]:'/*abc\n d*/\nfloat a() {\n  return nope;\n}'},common,4,10);
      reject('fragment after multiline loop',{...valid,[frag]:valid[frag].replace('i<8','\ni<8').replace('return rgb','return nope')},frag,4,10);
      const withBom='\uFEFF'+valid[frag]+'\n//';
      const bound=withBom+'é'.repeat(Math.floor((16384-studioPack.bytes(withBom).length)/2));
      const full=bound+' '.repeat(16384-studioPack.bytes(bound).length);
      renderer.run({...valid,[frag]:full});
      reject('UTF-8 overflow',{...valid,[frag]:full+'x'},frag,1,0);

      // A local, asymmetric colour image with non-opaque alpha tests row order,
      // retained alpha, pinned time, raw readback and context restoration.
      const small=document.createElement('canvas');
      small.width=97;small.height=65;
      const ctx=small.getContext('2d');
      ctx.fillStyle='#153554';ctx.fillRect(0,0,97,65);
      ctx.fillStyle='#ffae18';ctx.fillRect(8,3,28,30);
      ctx.fillStyle='#fff';ctx.fillRect(38,25,14,10);
      // A subtle asymmetric mid-tone texture exercises halo-protected sharpening.
      for(let x=55;x<90;x++) {
        const c=[102,133,144,122,107][x%5];
        ctx.fillStyle='rgb('+[c,c,c].join(',')+')';
        ctx.fillRect(x,12,1,25);
      }
      ctx.clearRect(0,64,1,1);ctx.fillStyle='rgba(180,18,241,0.5)';ctx.fillRect(0,64,1,1);
      const local=URL.createObjectURL(await new Promise(res=>small.toBlob(res)));
      image.src=local;
      await image.decode();
      URL.revokeObjectURL(local);
      renderer.load();
      renderer.run(valid);
      expect(renderer.inspect(0,0).before.join()==='21,53,84,255','row order / upload');
      const partial=renderer.inspect(0,64);
      expect(partial.before[3]>120 && partial.before[3]<132 && partial.before.join()===partial.after.join(),'alpha preserved');
      renderer.run(legacy);
      for(const entry of studioCatalog.presets) {
        renderer.run(entry.files);
        result.presets.push(entry.id);
      }
      expect(renderer.run({...legacy,[frag]:studioExample.ripple}),'ripple time');
      const pinned=renderer.inspect(8,3);
      await new Promise(resolve=>requestAnimationFrame(resolve));
      expect(renderer.time()===4.5 && JSON.stringify(pinned)===JSON.stringify(renderer.inspect(8,3)),'time pin');
      const stale=renderer.inspect(8,3).after;
      reject('stale GLSL',{...valid,[frag]:'vec3 sfShade(vec3 rgb, vec2 uv){\nreturn missing;\n}'},frag,2,8);
      renderer.strength(1);
      expect(stale.join()===renderer.inspect(8,3).after.join(),'failed edit changed previous program');
      renderer.run(portable);
      const freeze=renderer.inspect(38,26);
      const ext=gl.getExtension('WEBGL_lose_context');
      expect(ext,'context loss test unsupported');
      const wait=async n=>{
        for(let i=0;i<100 && lost.length<n;++i) await new Promise(r=>setTimeout(r,20));
        expect(lost.length===n,'context recovery '+JSON.stringify({lost,issues}));
      };
      ext.loseContext();await wait(1);
      expect(renderer.inspect(0,0)===null,'cannot inspect lost context');
      await new Promise(r=>setTimeout(r,40));
      ext.restoreContext();await wait(2);
      expect(JSON.stringify(freeze)===JSON.stringify(renderer.inspect(38,26)),'restored frame changed');
      result.recovery=lost;
      image.src='quay.png';await image.decode();renderer.load();
      const w=canvas.width,h=canvas.height;
      result.frame={fixture:'quay.png',look:preset.id,width:w,height:h,radius:4,time:renderer.time()};
      const capture=()=>{
        const bytes=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        expect(gl.getError()===gl.NO_ERROR,'WebGL error reading pixels');
        return bytes;
      };
      const sample=(value,split=0)=>{
        renderer.strength(value);renderer.split(split);
        return capture();
      };
      const original=sample(1,1),zero=sample(0),fullStrength=sample(1),mid=sample(.65),split=sample(.65,.5);
      renderer.difference(true);
      const delta=capture();
      renderer.difference(false);renderer.split(0);
      result.anchors={};
      for(const [name,x,y,expected] of [
        ['lamp',222,283,[255,255,255]],['moon',696,112,[254,250,227]],['hull',858,527,[10,18,35]]
      ]) {
        const values=renderer.inspect(x,y);
        expect(expected.every((c,i)=>c===values.before[i]),'wrong source colour or row order '+name);
        result.anchors[name]={x,y,...values};
      }
      const at=(i)=>((i/4)%w+.5)/w;
      let max=0,changed=0,affected=0,deltaMax=0;
      for(let i=0;i<mid.length;i+=4) {
        let different=false;
        for(let c=0;c<4;c++) {
          const j=i+c;
          expect(zero[j]===original[j],'zero differs from original at '+j);
          expect(split[j]===(at(i)<.5?original:mid)[j],'divider mismatch at '+j);
          const predicted=Math.round(.35*zero[j]+.65*fullStrength[j]);
          const error=Math.abs(mid[j]-predicted);
          max=Math.max(max,error);
          expect(error<=1,'blend error above 1 code value at '+j);
          const expected=c===3?255:Math.min(255,4*Math.abs(zero[j]-mid[j]));
          expect(Math.abs(delta[j]-expected)<=1,'difference mismatch at '+j);
          if(c<3 && fullStrength[j]!==zero[j]) different=true;
          deltaMax=Math.max(deltaMax,Math.abs(fullStrength[j]-zero[j]));
        }
        changed+=Number(different);
        affected+=Number(mid[i]!==zero[i]||mid[i+1]!==zero[i+1]||mid[i+2]!==zero[i+2]);
      }
      expect(changed>0 && affected>0,'effect invisible');
      expect(renderer.histogram().reduce((a,b)=>a+b,0)===w*h,'histogram total');
      const evPixel=JSON.stringify(renderer.inspect(1,1));
      renderer.exposure(1);
      expect(capture().some((x,i)=>x!==mid[i]),'EV display did not change');
      expect(JSON.stringify(renderer.inspect(1,1))===evPixel,'exposure changed inspected pixels');
      renderer.exposure(0);
      result.blend={zeroMismatches:0,changedAt65:affected,changedAt100:changed,maxDelta100:deltaMax,maxBlendError:max};
      const snapshot=()=>{
        renderer.split(.35);
        const png=canvas.toDataURL();
        renderer.split(0);
        return png;
      };
      result.images={'portable.png':snapshot(),'luna-65-full.png':canvas.toDataURL()};
      renderer.strength(1);
      result.images['luna-100-full.png']=canvas.toDataURL();
      renderer.strength(.65);
      renderer.difference(true);
      result.images['luna-65-delta4.png']=canvas.toDataURL();
      renderer.difference(false);
      result.controls={};
      const values=studioCatalog.read(portable[frag]);
      expect(studioCatalog.params.length>=8,'missing controls');
      for(const p of studioCatalog.params) {
        const changed={...portable,[frag]:studioCatalog.set(portable[frag],p.id,values[p.id]===p.max?p.min:p.max)};
        renderer.run(changed);
        const altered=sample(.65);
        let pixels=0;
        for(let i=0;i<altered.length;i+=4) if(mid[i]!==altered[i]||mid[i+1]!==altered[i+1]||mid[i+2]!==altered[i+2]) pixels++;
        expect(pixels>0,p.id+' no visible effect');
        result.controls[p.id]=pixels;
      }
      renderer.run(portable);
      const context={renderer,gl,image,canvas,result,expect,snapshot,original,mid,small,wait,portable,legacy};
      window.testProject(context);
      window.testColourFrame(context);
      await window.testPasses(context);
      await window.testProjectReference(context);
      await window.testColourGraph(context);
      window.testLibraries(context);
      renderer.dispose();
      renderer.dispose();
      result.liveResources=Object.fromEntries(Object.entries(handles).map(([k,v])=>[k,v.size]));
      expect(Object.values(result.liveResources).every(v=>v===0),'GPU resources leaked '+JSON.stringify(result.liveResources));
      expect(!issues.length,'runtime issues '+issues.join(','));
      return result;
    });
    receipt.chromium=browser.version();
    const output=process.env.WEBGL_PROOF;
    if(output) for(const [name,url] of Object.entries(receipt.images))
      fs.writeFileSync(path.join(output,name),Buffer.from(url.split(',')[1],'base64'));
    delete receipt.images;
    assert.deepEqual(errors,[]);
    const json=JSON.stringify(receipt,null,2);
    console.log(json);
    if(output) fs.writeFileSync(path.join(output,'webgl.json'),json+'\n');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
