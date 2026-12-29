// Playwright opens the local editor. All test images are synthetic and kept in memory.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = path.resolve(__dirname,'..'), proof = process.env.IMAGES_PROOF;
const errors = [], result = {};
async function picture(page,kind) {
  const mimeType = kind==='water'?'image/jpeg':'image/png';
  const base64 = await page.evaluate(({kind,mimeType})=>{
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    canvas.width = kind==='mask'?1152:64;
    canvas.height = kind==='mask'?648:32;
    if (kind==='mask') {
      ctx.fillStyle = '#000'; ctx.fillRect(0,0,1152,648);
      ctx.fillStyle = '#f00'; ctx.fillRect(0,0,1152,22);
      ctx.fillStyle = '#0f0'; ctx.fillRect(0,632,1152,16);
    } else {
      const shade = ctx.createLinearGradient(0,0,0,32);
      shade.addColorStop(0,kind==='sky'?'#251748':'#133651');
      shade.addColorStop(.7,kind==='sky'?'#f19286':'#3fdaa4');
      shade.addColorStop(1,kind==='sky'?'#ffcd92':'#046467');
      ctx.fillStyle = shade;ctx.fillRect(0,0,64,32);
      if(kind==='sky')ctx.clearRect(0,0,1,1);
    }
    return canvas.toDataURL(mimeType,.97).split(',')[1];
  },{kind,mimeType});
  return {name:'local-private-'+kind+(kind==='water'?'.jpg':'.png'),mimeType,buffer:Buffer.from(base64,'base64')};
}
async function drag(page,id,file) {
  await page.locator('#'+id+'-open').evaluate((target,raw)=>{
    const dataTransfer = new DataTransfer();
    const bytes = Uint8Array.from(atob(raw.base64),c=>c.charCodeAt(0));
    dataTransfer.items.add(new File([bytes],raw.name,{type:raw.mimeType}));
    for (const type of ['dragover','drop']) target.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
  },{base64:file.buffer.toString('base64'),name:file.name,mimeType:file.mimeType});
}
async function download(page,id) {
  const event = page.waitForEvent('download');
  await page.click(id);
  const item = await event;
  return fs.readFileSync(await item.path());
}
function stored(bytes) {
  const map = new Map();
  for(let i=0;bytes.readUInt32LE(i)===0x04034b50;) {
    const start = i+30, fileEnd = start+bytes.readUInt16LE(i+26);
    const at = fileEnd+bytes.readUInt16LE(i+28), stop=at+bytes.readUInt32LE(i+18);
    map.set(bytes.toString('utf8',start,fileEnd),bytes.subarray(at,stop));
    i=stop;
  }
  return map;
}
async function inspect(page) {
  await page.click('#inspect');
  const pixels = await page.evaluate(()=>{
    const points=[];
    for(const [x,y] of [[584,68],[634,564],[185,300]]) {
      document.querySelector('#px').value=x;
      document.querySelector('#py').value=y;
      document.querySelector('#measure').click();
      points.push(document.querySelector('#pixel').textContent.split('→')[1].trim());
    }
    return points;
  });
  await page.click('#inspect');
  return pixels;
}
async function screenshot(page,name) {
  if (proof) await page.screenshot({path:path.join(proof,name+'.png'),timeout:60000});
}
async function layout(page) {
  const clipped = await page.evaluate(()=>{
    const list = [...document.querySelectorAll('button,.row,.pane,details,summary,.asset-body,.asset-drop,.asset-slots,.asset-slot,#asset-modules,.region-line,dialog[open]')]
      .filter(el=>el.clientWidth && el.scrollWidth-el.clientWidth>2)
      .map(el=>el.id || el.className || el.tagName);
    if(document.documentElement.scrollWidth>innerWidth)list.push('document');
    return list;
  });
  assert.deepEqual(clipped,[]);
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
   args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  const page = await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(22000);
  await page.route(/^https?:/,route=>{errors.push('Unexpected request');return route.abort();});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const ready = async()=>{
    await page.waitForFunction(()=>!document.querySelector('#open').disabled);
    if (await page.isVisible('#asset-alert.bad')) throw Error(await page.textContent('#asset-alert'));
    if (await page.isVisible('#problems')) throw Error(await page.textContent('#log'));
    await page.waitForSelector('#mod:enabled');
  };
  const graph = async()=>JSON.parse(await page.textContent('#pipe-json'));
  const load = async file=>{
    await page.setInputFiles('#project',file);
    await page.waitForFunction(()=>document.querySelector('#replace').open||!document.querySelector('#open').disabled);
    if(await page.isVisible('#replace'))await page.click('#agree');
    await ready();
  };
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?preset=balanced&sample=studio-v2&lang=nl');
  await ready();
  result.before=await inspect(page);
  await page.click('#region-preview summary');
  assert.equal(await page.inputValue('#sky-edge'),'40');
  assert.equal(await page.inputValue('#water-edge'),'55');
  await page.click('#region-preview summary');
  const sky=await picture(page,'sky'), water=await picture(page,'water'),mask=await picture(page,'mask');
  await drag(page,'sky',sky);
  await page.waitForSelector('#replace[open]');
  assert.match(await page.textContent('#omit'),/studioSky/);
  await page.press('#agree','Escape');
  await ready();
  assert.equal(await page.textContent('#asset-count'),'0 / 2');
  await drag(page,'sky',sky);
  await page.click('#agree');
  await ready();
  assert(await page.isVisible('#sky-thumb'));
  assert(await page.isHidden('#sky-open svg'));
  assert.equal(await page.textContent('#asset-count'),'1 / 2');
  assert.match(await page.inputValue('#code'),/#include "lib\/sky.glsl"/);
  result.sky=await inspect(page);
  assert.notEqual(result.before[0],result.sky[0]);
  assert.equal(result.before[2],result.sky[2]);
  await page.click('#undo');
  await ready();
  assert.deepEqual(await inspect(page),result.before);
  assert(await page.isHidden('#sky-thumb'));
  assert(!Object.hasOwn(await graph(),'libraries'));
  await page.click('#redo');
  await ready();
  const chooser=page.waitForEvent('filechooser');
  await page.click('#water-open');
  await (await chooser).setFiles(water);
  await page.click('#agree');
  await ready();
  assert.equal(await page.textContent('#asset-count'),'2 / 2');
  result.both=await inspect(page);
  assert.notEqual(result.both[1],result.sky[1]);
  assert.equal(result.both[2],result.sky[2]);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await screenshot(page,'desktop-images');
  await page.click('#water-clear');
  await ready();
  assert.deepEqual(await inspect(page),result.sky);
  assert((await graph()).libraries['lib/water.glsl']);
  await page.click('#undo');
  await ready();
  assert.deepEqual(await inspect(page),result.both);
  await page.click('#upgrade');
  await page.waitForSelector('#notice.bad');
  assert.equal(await page.textContent('#edition'),'v2');
  await page.click('#notice button');
  const corrupt={...sky,buffer:Buffer.from(sky.buffer)};
  corrupt.buffer.writeUInt32BE(20000,16);
  await drag(page,'sky',corrupt);
  await page.waitForSelector('#asset-alert.bad');
  assert.equal(await page.textContent('#asset-count'),'2 / 2');
  assert.deepEqual(await inspect(page),result.both);
  await page.click('#region-preview summary');
  await page.setInputFiles('#region-mask-file',mask);
  await page.waitForSelector('#region-mask-clear:visible');
  assert(await page.isDisabled('#sky-edge')&&await page.isDisabled('#water-edge'));
  result.mask=await inspect(page);
  assert.deepEqual(result.mask,result.before);
  const withMask=await download(page,'#slyn');
  await page.waitForSelector('#region-mask-clear:enabled');
  await page.click('#region-mask-clear');
  await ready();
  assert.deepEqual(await inspect(page),result.both);
  const noMask=await download(page,'#slyn');
  const archive=stored(withMask);
  assert.deepEqual([...archive.keys()].sort(),[...stored(noMask).keys()].sort());
  for(const [key,value] of archive) assert(value.equals(stored(noMask).get(key)),key);
  assert.equal(archive.get('src/images/sky.rgb').length,393216);
  assert.equal(archive.get('src/images/water.rgb').length,196608);
  assert.deepEqual([...archive.get('src/images/sky.rgb').subarray(0,3)],[0,0,0]);
  assert(!withMask.includes('local-private-'));
  // The exact same image loaded as a local photograph has no drawn zones.
  // It receives no automatic coverage, including after a prior mask or edit.
  const localPhoto=path.join(root,'quay.png');
  const zones=async(sky,water,state)=>{
    await page.waitForFunction(([s,w,label])=>document.querySelector('#sky-edge').value===s &&
      document.querySelector('#water-edge').value===w && document.querySelector('#region-state').textContent===label,
      [String(sky),String(water),state]);
    await ready();
  };
  await page.setInputFiles('#photo',localPhoto);
  await page.waitForSelector('#local-source:visible');
  await zones(0,100,'Uit');
  result.photo=await inspect(page);
  assert.deepEqual(result.photo,result.before);
  await page.press('#sky-edge','End');
  await page.press('#water-edge','Home');
  await zones(50,50,'Simulatie');
  result.simulation=await inspect(page);
  assert.notEqual(result.simulation[0],result.photo[0]);
  assert.notEqual(result.simulation[1],result.photo[1]);
  await page.setInputFiles('#photo',localPhoto);
  await zones(0,100,'Uit');
  result.secondPhoto=await inspect(page);
  assert.deepEqual(result.secondPhoto,result.before);
  await page.setInputFiles('#region-mask-file',mask);
  await page.waitForSelector('#region-mask-clear:visible');
  await page.setInputFiles('#photo',localPhoto);
  await zones(0,100,'Uit');
  assert(await page.isHidden('#region-mask-clear'));
  await page.click('#local-close');
  await zones(40,55,'Kade');
  assert.deepEqual(await inspect(page),result.both);
  await page.click('#region-preview summary');
  await page.click('#show-glsl');
  await page.click('#module-water');
  assert.equal(await page.inputValue('#lib-list'),'lib/water.glsl');
  assert.match(await page.textContent('#lib-call'),/studioWater/);
  assert(await page.isHidden('#lib-insert'));
  const code=(await page.inputValue('#lib-code')).replace('0.72','0.59');
  await page.fill('#lib-code',code);
  await screenshot(page,'module-water');
  await page.click('#lib-commit');
  await ready();
  assert.equal((await graph()).libraries['lib/water.glsl'],code);
  // Use a smaller in-memory reference for the repeated editor actions and
  // responsive layout sweeps after testing real pixels at full resolution.
  const small=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=384;canvas.height=216;
    canvas.getContext('2d').drawImage(document.querySelector('#reference'),0,0,384,216);
    return canvas.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#photo',{name:'quay-test.png',mimeType:'image/png',buffer:Buffer.from(small,'base64')});
  await zones(0,100,'Uit');
  await page.click('#show-pipeline');
  for(const id of ['light','fog','tone','waves']) {
    await page.click('#module-'+id);
    await page.click('#agree');
    await page.waitForSelector('#lib-editor[open]');
    assert.equal(await page.inputValue('#lib-list'),'lib/'+id+'.glsl');
    await page.click('#lib-cancel');
    await ready();
  }
  const modules=await graph();
  assert.equal(Object.keys(modules.libraries).length,6);
  await page.click('#module-tone');
  await page.click('#lib-remove');
  await page.click('#agree');
  await ready();
  assert(!Object.hasOwn((await graph()).libraries,'lib/tone.glsl'));
  assert(!(await page.inputValue('#code')).includes('studioTone'));
  await page.click('#undo');
  await ready();
  assert.deepEqual(await graph(),modules);
  await page.click('#mod');
  assert.match(await page.textContent('#explain'),/slyforge.images.1/);
  const mod=await download(page,'#agree'), wasm=stored(mod).get('binaries/main.wasm');
  assert(WebAssembly.validate(wasm));
  const tag='slyforge.images.1',i=wasm.indexOf(tag);
  assert(i>wasm.indexOf('slyforge.shaders.2'));
  assert(wasm.subarray(i+tag.length).equals(Buffer.concat([Buffer.of(3),archive.get('src/images/sky.rgb'),archive.get('src/images/water.rgb')])));
  assert(!mod.includes('local-private-'));
  const all=await download(page,'#slyn');
  await page.waitForSelector('#profile-copy:enabled');
  await page.click('#profile-copy');
  const duplicate=await download(page,'#agree');
  await ready();
  assert(!stored(duplicate).get('mod.json').equals(stored(all).get('mod.json')));
  await load(path.join(root,'Studio Look.slyn'));
  assert(await page.isHidden('#asset-desk'));
  await load(path.join(root,'Studio Look v2.slyn'));
  assert(await page.isHidden('#sky-thumb'));
  assert(await page.isHidden('#water-thumb'));
  await load({name:'reopen.slyn',buffer:all,mimeType:'application/octet-stream'});
  assert.deepEqual(await graph(),modules);
  assert.equal(await page.textContent('#asset-count'),'2 / 2');
  const beforeStyle=await page.inputValue('#code');
  await page.selectOption('#preset','ink');
  await ready();
  assert.notEqual(await page.inputValue('#code'),beforeStyle);
  assert.match(await page.inputValue('#code'),/studioWater\(/);
  assert.deepEqual(await graph(),modules);
  await page.click('#undo');
  await ready();
  assert.equal(await page.inputValue('#code'),beforeStyle);
  await page.click('#region-preview summary');
  for(const language of ['en','nl']){
    await page.click('[data-language='+language+']');
    for(const width of [320,390,568,768,861,1061,1366]) {
      await page.setViewportSize({width,height:844});
      await page.click('#show-pipeline');
      await layout(page);
      await page.click('#show-glsl');
      await layout(page);
      if(width===320 || width===1366) {
        await page.locator('#asset-desk').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
        await screenshot(page,'modules-'+language+'-'+width);
        await page.click('#module-sky');
        await layout(page);
        await page.click('#lib-cancel');
      }
    }
  }
  await page.setViewportSize({width:320,height:844});
  await page.click('#show-pipeline');
  await page.click('#sky-clear');
  await ready();
  await page.click('#undo');
  await ready();
  assert.equal(await page.textContent('#asset-count'),'2 / 2');
  assert.deepEqual(errors,[]);
  Object.assign(result,{errors,moduleNames:Object.keys(modules.libraries),layoutChecks:28,
    skyBytes:393216,waterBytes:196608,modBytes:mod.length,projectBytes:all.length});
  console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
