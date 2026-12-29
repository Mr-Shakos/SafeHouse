// Local Playwright round trips for one editable library at a time.
// Set LAGUNA_PROJECT to test an external six-module .slyn built by the same exporter.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = path.resolve(__dirname,'..'), proof=process.env.IMAGES_PROOF;
const errors = [], result = {files:[],rejected:0,layoutChecks:0};
async function download(page) {
  const wait=page.waitForEvent('download');
  await page.click('#lib-export');
  const item=await wait;
  return {name:item.suggestedFilename(),buffer:fs.readFileSync(await item.path())};
}
const file=(name,text)=>({name,mimeType:'text/plain',buffer:Buffer.from(text)});
async function drop(page,files) {
  await page.locator('#lib-code').evaluate((target,items)=>{
    const dataTransfer=new DataTransfer();
    for(const item of items) {
      const bytes=Uint8Array.from(atob(item.text),x=>x.charCodeAt(0));
      dataTransfer.items.add(new File([bytes],item.name));
    }
    for(const type of ['dragover','drop']) target.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
  },files.map(f=>({name:f.name,text:f.buffer.toString('base64')})));
}
async function pick(page,source) {
  const wait=page.waitForEvent('filechooser');
  await page.click('#lib-import');
  await (await wait).setFiles(source);
}
async function layout(page,lang) {
  for(const width of [320,375,540,541,768,1366]) {
    await page.setViewportSize({width,height:844});
    const issues=await page.locator('#lib-editor').evaluate(dialog=>{
      dialog.scrollTop=0;
      const clipped=[dialog,...dialog.querySelectorAll('button,.row,label,.lib-transfer,select,code')]
        .filter(el=>el.clientWidth && el.scrollWidth-el.clientWidth>2)
        .map(el=>el.id || el.className || el.tagName);
      for(const id of ['lib-import','lib-export']) {
        const el=document.getElementById(id);
        const box=el.getBoundingClientRect();
        if(!el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))clipped.push(id+' covered');
      }
      if(document.documentElement.scrollWidth>innerWidth)clipped.push('document');
      return clipped;
    });
    assert.deepEqual(issues,[],lang+' '+width+' '+issues.join(', '));
    if(proof&&[320,1366].includes(width))
      await page.screenshot({path:path.join(proof,'glsl-'+lang+'-'+width+'.png'),timeout:60000});
    const accessible=await page.locator('#lib-call').evaluate(call=>{
      call.scrollIntoView({block:'center',behavior:'instant'});
      const box=call.getBoundingClientRect();
      return !call.hidden && call.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    });
    assert(accessible,'Module call must be reachable at '+width);
    ++result.layoutChecks;
  }
}
async function openProject(page) {
  const fixture=process.env.LAGUNA_PROJECT;
  if(fixture) {
    result.fixture=path.basename(fixture);
    await page.setInputFiles('#project',fixture);
  } else {
    result.fixture='Studio Look v2 with all six modules';
    await page.evaluate(async()=>{
      const files=studioCatalog.presets.find(row=>row.id==='balanced').files;
      const linked=studioModules.add(files,studioCatalog.studioLook.pipeline,studioModules.ids);
      const project=studioPack.generate(linked.files,'Browser check',.95,true,null,{pipeline:JSON.stringify(linked.model)});
      const list=new DataTransfer();
      list.items.add(new File([project],'example.slyn'));
      const input=document.getElementById('project');
      input.files=list.files;
      input.dispatchEvent(new Event('change'));
    });
  }
  await page.waitForSelector('#module-sky[data-linked=true]:enabled');
  await page.waitForSelector('#mod:enabled');
  const model=JSON.parse(await page.textContent('#pipe-json'));
  assert.equal(Object.keys(model.libraries).length,6);
  return model;
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
   args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:844},acceptDownloads:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  await page.route(/^https?:/,route=>{errors.push('Unexpected request');return route.abort();});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?preset=plain&lang=nl');
  await page.waitForSelector('#mod:enabled');
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=128;canvas.height=72;
    return canvas.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#photo',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForSelector('#local-source:visible');
  const original=await openProject(page);
  const model=async()=>JSON.parse(await page.textContent('#pipe-json'));
  for(const lang of ['nl','en']) {
    await page.click('[data-language='+lang+']');
    await page.click('#module-sky');
    await page.waitForSelector('#lib-editor[open]');
    assert(await page.locator('#lib-code').evaluate(el=>el.selectionStart===el.selectionEnd));
    assert.equal(await page.textContent('#lib-import'),lang==='nl'?'.glsl openen…':'Open .glsl…');
    await layout(page,lang);
    await page.click('#lib-cancel');
  }
  await page.click('#module-sky');
  const active='lib/sky.glsl',sky=original.libraries[active];
  const own=sky+'\n// Local Δ\n';
  await page.fill('#lib-code',own);
  assert((await download(page)).buffer.equals(Buffer.from(own)));
  const fail=async(items)=>{
    await drop(page,items);
    await page.waitForSelector('#lib-file-status.bad:visible');
    assert(await page.isHidden('#replace'));
    assert.equal(await page.inputValue('#lib-code'),own);
    assert.deepEqual(await model(),original);
    ++result.rejected;
  };
  for (const [name,text] of [['sky.txt',sky],['../sky.glsl',sky],['1.glsl',sky],['X.glsl',sky],
    ['sky.glsl',Buffer.of(0xff,0xff)],['sky.glsl',sky+'\0'],['sky.glsl','x'.repeat(16385)],
    ['sky.glsl',sky+'//'.padEnd(15500,'x')],['sky.glsl','#include "../other.glsl"\n'+sky],
    ['sky.glsl','#include "lib/missing.glsl"\n'+sky],['sky.glsl','#include "lib/sky.glsl"\n'+sky],
    ['sky.glsl','#include "lib/water.glsl"\n'+sky],['sky.glsl','#version 450\n'+sky],
    ['sky.glsl',sky+'\nfloat bad() {return forgotten();}\n']])
      await fail([file(name,text)]);
  await fail([file('sky.glsl',sky),file('water.glsl',sky)]);
  await pick(page,file('external.glsl',sky));
  await page.waitForSelector('#replace[open]');
  assert.match(await page.textContent('#omit'),/external\.glsl → lib\/sky\.glsl/);
  await page.press('#agree','Escape');
  assert.equal(await page.inputValue('#lib-code'),own);
  const changed=own.replace(/\n/g,'\r\n');
  await drop(page,[file('external.glsl','\ufeff'+changed)]);
  await page.waitForSelector('#replace[open]');
  assert.match(await page.textContent('#explain'),/BOM/);
  await page.click('#agree');
  await page.waitForSelector('#lib-file-status:not(.bad):visible');
  assert.deepEqual(await model(),original);
  const exported=await download(page);
  assert.equal(exported.name,'sky.glsl');
  assert(exported.buffer.equals(Buffer.from(changed)));
  await page.click('#lib-commit');
  await page.waitForSelector('#mod:enabled');
  assert.equal((await model()).libraries[active],changed);
  await page.click('#undo');
  await page.waitForSelector('#mod:enabled');
  assert.deepEqual(await model(),original);
  for(const [key,source] of Object.entries(original.libraries)) {
    const name=key.slice(4),id=name.slice(0,-5);
    await page.click('#module-'+id);
    const out=await download(page);
    assert.equal(out.name,name);
    assert(out.buffer.equals(Buffer.from(source)));
    await page.fill('#lib-code','// Temporary edits\n');
    if(result.files.length%2)await drop(page,[out]);
    else await pick(page,{...out,mimeType:'text/plain'});
    await page.click('#agree');
    await page.waitForSelector('#lib-file-status:not(.bad):visible');
    assert.equal(await page.inputValue('#lib-list'),key);
    assert.equal(await page.inputValue('#lib-code'),source.replace(/\r\n?/g,'\n'));
    const after=await download(page);
    assert(after.buffer.equals(out.buffer));
    assert(await page.isDisabled('#lib-commit'));
    await page.click('#lib-cancel');
    result.files.push({name,bytes:after.buffer.length});
  }
  await page.click('#module-tone');
  await page.fill('#lib-name','rim');
  await page.click('#lib-add');
  const fn='vec3 rimLight(vec3 rgb) { return rgb * 0.9; }\n';
  await pick(page,file('rim.glsl',fn));
  await page.click('#agree');
  await page.waitForSelector('#lib-file-status:not(.bad):visible');
  assert.deepEqual(await model(),original);
  await page.click('#lib-insert');
  await page.click('#lib-commit');
  await page.waitForSelector('#mod:enabled');
  assert.equal((await model()).libraries['lib/rim.glsl'],fn);
  await page.click('#undo');
  await page.waitForSelector('#mod:enabled');
  assert.deepEqual(await model(),original);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({...result,errors},null,2));
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e.message.slice(0,600),e.stack.split('\n').filter(line=>line.includes(' at ')).join('\n'));process.exitCode=1;});
