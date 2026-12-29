// Compare the three archived quay fixtures from run_shader_studio.py.
// node tests/compare-native.cjs <native output> <new directory> <gl|vulkan|d3d11|swiftshader> [case ...]
// No game launch, generated presets, user profiles or network requests.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');

const [archive,output,adapter,...selection]=process.argv.slice(2);
assert(archive&&output&&['gl','vulkan','d3d11','swiftshader'].includes(adapter),
  'Expected the native output folder, a new output folder and an ANGLE backend.');
const cases=['luna','look-bloom','bloom'];
const names=selection.length?selection:cases;
assert(names.every(name=>cases.includes(name))&&new Set(names).size===names.length,
  'Select luna, look-bloom and/or bloom, each at most once.');
assert(!fs.existsSync(output),'The output directory must be new.');
const lab=path.resolve(__dirname,'..');
const scripts=['template.js','catalog.js','package.js','shader-libraries.js','passes.js','preview.js'];
const assets=new Map([...scripts,'quay.png'].map(file=>[file,{path:path.join(lab,file)}]));
const sha=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const pngHeader=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
function validatePng(data) {
  assert(data.length>=33&&data.length<=8*1024*1024&&data.subarray(0,16).equals(pngHeader)&&
    data.readUInt32BE(16)===1152&&data.readUInt32BE(20)===648,'Expected a 1152 × 648 quay PNG.');
}
const source=fs.realpathSync(archive);
function input(api,name,file,limit) {
  // All names are local constants. Never interpret paths stored in a project.
  const pathName=path.join(source,'sessions',api,name,file);
  const local=path.relative(source,fs.realpathSync(pathName));
  const info=fs.lstatSync(pathName);
  assert(!path.isAbsolute(local)&&!local.startsWith('..'+path.sep)&&info.isFile()&&info.size<=limit,
    'Invalid session input · '+file);
  return fs.readFileSync(pathName);
}
const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const jobs=[];
for(const name of names) {
  const files={},hashes={},frames=[];
  let pipeline=null;
  for(const key of ['screen.vert','common.glsl','post.frag','pipeline.json','studio.rgba','studio-fixture.json']) {
    if(name==='luna'&&key==='pipeline.json') continue;
    const limit=key==='studio.rgba'?1152*648*4:16384;
    const bytes=input('gl',name,key,limit);
    hashes[key]=sha(bytes);
    assert.equal(hashes[key],sha(input('vk',name,key,limit)),name+' inputs disagree · '+key);
    if(key==='studio.rgba') assert.equal(bytes.length,limit);
    else if(key==='studio-fixture.json') {
      const fixture=JSON.parse(text.decode(bytes));
      assert.equal(fixture.mode,'quay');
      assert.deepEqual(fixture.cases.map(c=>c.strength),[0,.65,1]);
    } else if(key==='pipeline.json') pipeline=text.decode(bytes);
    else files[key]=text.decode(bytes);
  }
  for(const [index,strength] of [0,.65,1].entries()) {
    const frame={strength};
    for(const api of ['gl','vk']) {
      const key=frame[api]=api+'-'+name+'-'+index+'.png';
      const body=input(api,name,index?'rgb-'+index+'.png':'rgb.png',8*1024*1024);
      validatePng(body);
      assets.set(key,{contentType:'image/png',body});
    }
    frames.push(frame);
  }
  jobs.push({name,files,text:pipeline,hashes,frames});
}
(async()=>{
  const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
  const flags=adapter==='swiftshader'?['--enable-unsafe-swiftshader']:['--enable-gpu','--disable-software-rasterizer'];
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:[...flags,'--use-angle='+adapter,'--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:1160,height:660}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const base='http://127.0.0.1/slyforge/lab/';
    await page.route('**/*',route=>{
      const url=route.request().url(),file=url.slice(base.length);
      if(url===base) return route.fulfill({contentType:'text/html;charset=utf-8',body:
        '<!doctype html><meta charset="utf-8"><canvas></canvas><img hidden src="quay.png">'+
        scripts.map(f=>'<script src="'+f+'"></script>').join('')});
      if(url.startsWith(base)&&assets.has(file)) return route.fulfill(assets.get(file));
      return route.abort();
    });
    await page.goto(base);
    assert.deepEqual(errors,[]);
    const proof=await page.evaluate(async jobs=>{
      const img=document.querySelector('img'),canvas=document.querySelector('canvas');
      const w=img.naturalWidth,h=img.naturalHeight;
      if(w!==1152||h!==648) throw Error('Unexpected reference frame');
      const scratch=document.createElement('canvas');
      scratch.width=w;scratch.height=h;
      const ctx=scratch.getContext('2d',{willReadFrequently:true});
      const decode=async url=>{
        const src=new Image();src.src=url;await src.decode();
        if(src.naturalWidth!==w||src.naturalHeight!==h) throw Error('Wrong dimensions · '+url);
        ctx.clearRect(0,0,w,h);ctx.drawImage(src,0,0);
        const top=ctx.getImageData(0,0,w,h).data,bottom=new Uint8Array(top.length);
        for(let y=0;y<h;y++) bottom.set(top.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
        return bottom;
      };
      function compare(actual,reference) {
        let peak=0,changed=0,overOne=0,alpha=0;
        for(let i=0;i<actual.length;i+=4) {
          const d=Math.max(Math.abs(actual[i]-reference[i]),Math.abs(actual[i+1]-reference[i+1]),
            Math.abs(actual[i+2]-reference[i+2]));
          if(d>0) changed++;
          if(d>1) overOne++;
          peak=Math.max(peak,d);
          if(actual[i+3]!==reference[i+3]) alpha++;
        }
        return {peak,changed,overOne,alpha};
      }
      const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,depth:false,stencil:false});
      if(!gl) throw Error('WebGL 2 unavailable for the selected backend');
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
      const r=frameRenderer(canvas,img);
      r.load();r.pause(true);r.time(4.5);r.exposure(0);r.split(0);
      const original=await decode('quay.png');
      const digest=await crypto.subtle.digest('SHA-256',original);
      const sourceSHA=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
      const report={renderer,width:w,height:h,sourceSHA,cases:{},images:{},ok:true};
      for(const {name,files,text,hashes,frames} of jobs) {
        if(sourceSHA!==hashes['studio.rgba']) throw Error('Native source differs · '+name);
        const config=text===null?null:studioPack.parsePipeline(text);
        if(config&&config.passes.join('-')!==name) throw Error('Unexpected pass list · '+name);
        const entry=report.cases[name]={hashes,config,look:studioCatalog.read(files['post.frag']),strengths:{}};
        r.run(files,config);
        if(r.stats().project.warning) throw Error(r.stats().project.warning.en);
        for(const {strength,gl:glURL,vk:vkURL} of frames) {
          const ogl=await decode(glURL),vk=await decode(vkURL);
          // Read immediately after draw, before the default framebuffer expires.
          r.strength(strength);
          const pixels=new Uint8Array(original.length);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          if(gl.getError()!==gl.NO_ERROR) throw Error('Invalid WebGL render');
          const pct=Math.round(strength*100);
          report.images[name+'-'+pct+'-full.png']=canvas.toDataURL();
          const tests={gl:compare(ogl,pixels),vk:compare(vk,pixels),nativePair:compare(ogl,vk)};
          if(!strength) tests.original=compare(original,pixels);
          for(const result of Object.values(tests)) if(result.peak>(strength?1:0)||result.alpha) report.ok=false;
          entry.strengths[pct]=tests;
        }
      }
      r.dispose();
      return report;
    },jobs);
    assert.deepEqual(errors,[]);
    // Write only known, freshly rendered frames. Fail on any existing file.
    // Keep mismatch evidence as well, so a failed tolerance test is reproducible.
    fs.mkdirSync(output);
    for(const name of names) for(const pct of [0,65,100]) {
      const file=name+'-'+pct+'-full.png',url=proof.images[file];
      assert(url.startsWith('data:image/png;base64,'));
      const png=Buffer.from(url.split(',')[1],'base64');
      validatePng(png);
      fs.writeFileSync(path.join(output,file),png,{flag:'wx'});
    }
    delete proof.images;
    Object.assign(proof,{adapter,chromium:browser.version(),
      scripts:Object.fromEntries(scripts.map(f=>[f,sha(fs.readFileSync(path.join(lab,f)))]))});
    fs.writeFileSync(path.join(output,'proof.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
    console.log(proof.renderer);
    for(const [name,entry] of Object.entries(proof.cases))
      console.log(name,'look radius',entry.look.radius,'GL,VK peaks at 0,65,100%',
        Object.values(entry.strengths).map(p=>[p.gl.peak,p.vk.peak]));
    assert(proof.ok,'The original must be exact and each effect must be within one RGB code. See proof.json.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
