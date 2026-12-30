// From the Pages checkout: node slyforge/tests/routes.cjs
// Requires Chromium and playwright-core. Optional PLAYWRIGHT_CORE, CHROMIUM,
// SITE_PROOF (existing screenshot folder). All requests stay in the fixture.
'use strict';
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
let base, gallery, home, lab;
const errors = [];
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const profiles = ['LanternSkies', 'AmberHour', 'BlueHour', 'SilverPrint'];
const log = {captures:0, downloads:[], views:[]};

function local(url) {
  assert.ok(url.startsWith(base), 'Unexpected URL '+url);
  const parts = decodeURIComponent(new URL(url).pathname.slice('/SafeHouse/'.length)).split('/');
  if (!parts.at(-1)) parts[parts.length-1]='index.html';
  let file=root;
  for (const part of parts) {
    assert.ok(part && !part.startsWith('.') && !/[\\:]/.test(part));
    assert.ok(fs.readdirSync(file).includes(part), 'Missing exact case '+url);
    file=path.join(file, part);
    assert.ok(!fs.lstatSync(file).isSymbolicLink());
  }
  assert.ok(fs.statSync(file).isFile());
  return file;
}
// Browser-managed downloads also need an HTTP response outside the page route.
const mime = {'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json',
  '.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ico':'image/x-icon'};
const fixture=http.createServer((request,response)=>{
  try {
    const file=local(new URL(request.url,base).href);
    response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
    fs.createReadStream(file).on('error',()=>response.destroy()).pipe(response);
  } catch(e) {
    errors.push(e.message);
    response.writeHead(404);response.end('Missing');
  }
});
async function create(browser, width, height, lang, touch, deny) {
  const page=await browser.newPage({viewport:{width,height},locale:lang,hasTouch:touch,isMobile:touch,reducedMotion:'reduce',acceptDownloads:true});
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(String(e.stack)));
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  if (deny) await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError')}}));
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(base)) return route.continue();
    errors.push('Unexpected request '+url);
    await route.abort();
  });
  return page;
}
async function layout(page, name) {
  const state=await page.evaluate(()=>{
    const clipped=[...document.querySelectorAll('button,a,th,td,summary,select,p,h1,h2,.bar-actions,.segment')].filter(el=>{
      if(el.matches('.skip,.sr'))return false;
      const rect=el.getBoundingClientRect();
      return rect.width && rect.height && (rect.left< -1 || rect.right > innerWidth+1 ||
        (el.clientWidth > 0 && el.scrollWidth-el.clientWidth > 2));
    }).map(el=>el.id||el.textContent.trim().slice(0,35));
    return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,clipped};
  });
  assert.ok(state.overflow<=1,name+' horizontal overflow '+state.overflow);
  assert.deepEqual(state.clipped,[],name+' clipped');
  log.views.push(name);
  if(process.env.SITE_PROOF) await page.screenshot({path:path.join(process.env.SITE_PROOF,name+'.png')});
}
async function download(page, selector) {
  const link=page.locator(selector);
  const ref=await link.evaluate(el=>el.href);
  const file=local(ref);
  const [result]=await Promise.all([page.waitForEvent('download'),link.click()]);
  assert.equal(result.suggestedFilename(),path.basename(file));
  const hash=digest(await result.path());
  assert.equal(hash,digest(file));
  log.downloads.push({name:result.suggestedFilename(),sha256:hash});
  await result.delete();
}
async function lunaFiles(page) {
  await download(page,'a[download][href$="Notte.slyn"]');
  await download(page,'a[download][href$="Notte.sly3mod"]');
}
async function ready(page) {
  await page.waitForSelector('#stage.ready[aria-busy=false]');
}
async function galleryChecks(page) {
  await page.goto(gallery+'?lang=en');
  await ready(page);
  assert.equal(await page.locator('#profiles button').count(),4);
  assert.equal(await page.locator('#profiles a').count(),0);
  for(const api of ['opengl','vulkan']) {
    await page.click('[data-value="'+api+'"]');
    for (const angle of ['122','192']) {
      await page.click('[data-value="'+angle+'"]');
      for (const [i,profile] of profiles.entries()) {
        await page.locator('#profiles button').nth(i).click();
        await ready(page);
        for(const [side,id] of [['left','Standard'],['right',profile]]) {
          const img=await page.locator('#'+side+'-image').evaluate(el=>({src:el.src,w:el.naturalWidth,h:el.naturalHeight}));
          assert.equal(img.src,gallery+'Shots/'+api+'-'+id+'-'+angle+'.png');
          assert.deepEqual([img.w,img.h],[1280,720]);
        }
        ++log.captures;
        if(api==='opengl'&&angle==='122') {
          assert.equal(await page.getAttribute('#package','href'),profile+'/dist/'+profile.toLowerCase()+'.sly3mod');
          assert.equal(await page.getAttribute('#project','href'),profile+'/'+profile+'.slyn');
          await download(page,'#package');await download(page,'#project');
        }
      }
    }
  }
  await page.selectOption('#baseline','BlueHour');
  await page.locator('#profiles button').nth(2).click();
  await ready(page);
  assert.equal(await page.inputValue('#baseline'),'SilverPrint');
  await page.focus('#divider');
  for (const [key,value] of [['Home','0'],['ArrowRight','1'],['End','100'],['ArrowLeft','99']]) {
    await page.keyboard.press(key);
    assert.equal(await page.inputValue('#divider'),value);
  }
  await page.click('#middle');
  assert.equal(await page.inputValue('#divider'),'50');
  await page.focus('#expand');await page.keyboard.press('Enter');
  await page.waitForSelector('#zoom[open] #divider:focus');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#dock #expand:focus');
  await page.click('[data-language="nl"]');await ready(page);
  assert.match(await page.getAttribute('#divider','aria-valuetext'),/links.*rechts/);
  assert.match(await page.getAttribute('#right-image','src'),/vulkan-BlueHour-192/);
  await page.click('#instructions');
  await page.waitForSelector('#guide[open] [lang=nl]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#instructions:focus');
  await page.reload();await ready(page);
  assert.equal(await page.locator('html').getAttribute('lang'),'nl');
  await page.goto(gallery+'?lang=en&engine=other&angle=2&profile=unexpected');
  await ready(page);
  assert.match(await page.getAttribute('#right-image','src'),/opengl-LanternSkies-192/);
  await lunaFiles(page);
}
async function chooseFile(page, selector, file) {
  const [dialog]=await Promise.all([page.waitForEvent('filechooser'),page.click(selector)]);
  await dialog.setFiles(file);
}
async function quayChecks(page) {
  const quay = gallery+'Quay/';
  const hashes = {
    original:'61edf1357584caa50571671625a48c556c3daad180b4b3bba5a3b62a26388465',
    'v1-65':'bd571085665e921d823257f7b66e4cc3414fb3e5a48a92f3ae9f45a57ecaa5ec',
    'v1-100':'7d9b20152ab4d7043e3cff9a036e98c2eba26b869ac134f4387923cf4cbcde8d',
    'v2-65':'783f49257960ee3e24b003e5d7cd18796d8b62f5a4d62d4caaf61709dd3409c8',
    'v2-100':'83f3f33e8128a6f44d81ad414c7a18ab4a2eab38c391c90be5bf82017f6ce77f'
  };
  await page.goto(home+'?lang=nl#shaders');
  await download(page,'.luna-editions a[href$="v2.slyn"]');
  await download(page,'.luna-editions a[href$="v2.sly3mod"]');
  const sampleLink=await page.locator('#open-sample').evaluate(el=>el.href);
  const localLink=await page.locator('#use-frame').evaluate(el=>el.href);
  await page.click('#native-gallery');
  await page.waitForSelector('#quay.ready');
  assert.equal(new URL(page.url()).hash,'#luna');
  assert.equal(await page.inputValue('#q-left'),'original');
  assert.equal(await page.inputValue('#q-right'),'v2-65');
  assert.match(await page.innerText('#quay-info'),/Synthetische illustratie/);
  assert.equal(await page.locator('#open-sample').evaluate(el=>el.href),sampleLink);
  assert.equal(await page.locator('#use-frame').evaluate(el=>el.href),localLink);
  for (const [name,sha] of Object.entries(hashes)) {
    await page.selectOption('#q-right',name);
    await page.waitForSelector('#quay.ready');
    const src = await page.locator('#quay-right').evaluate(el=>[el.src,el.naturalWidth,el.naturalHeight]);
    assert.deepEqual(src,[quay+name+'.png',1152,648]);
    assert.equal(digest(local(src[0])),sha);
  }
  await page.click('#quay-swap');
  await page.waitForSelector('#quay.ready');
  assert.equal(await page.inputValue('#q-left'),'v2-100');
  assert.equal(await page.inputValue('#q-right'),'original');
  await page.focus('#quay-divider');
  await page.keyboard.press('End');
  assert.ok(await page.locator('#quay-after').isHidden());
  await page.keyboard.press('Home');
  assert.ok(await page.locator('#quay-before').isHidden());
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.inputValue('#quay-divider'),'1');
  await page.click('#quay-info summary');
  assert.match(await page.innerText('#quay-info'),/3 px.*4 px.*0,4/);
  await page.click('[data-language=en]');
  await page.waitForSelector('#quay.ready');
  assert.match(await page.innerText('#quay-info'),/3 px.*4 px.*0.4/);
  await download(page,'#luna a[href$="v2.slyn"]');
  await download(page,'#luna a[href$="v2.sly3mod"]');
  await page.click('#open-sample');
  await page.waitForFunction(()=>document.querySelector('#edition')?.textContent==='v2');
  assert.equal(new URL(page.url()).searchParams.get('sample'),'quay-v2');
  assert.equal(await page.inputValue('#strength'),'65');
  assert.equal(await page.inputValue('#frame'),'quay');
  assert.equal(await page.evaluate(()=>window.studioCatalog.read(document.querySelector('#code').value).radius),3);
  const [saved]=await Promise.all([page.waitForEvent('download'),page.click('#slyn')]);
  const exported=await page.evaluate(async data=>{
    const project=await window.studioPack.open(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]));
    const source=window.studioCatalog.presets.find(p=>p.id==='luna-notte').files;
    return {match:Object.keys(source).every(name=>project.files[name]===source[name]),
      intensity:project.intensity,recipe:JSON.parse(project.pipeline)};
  },fs.readFileSync(await saved.path()).toString('base64'));
  await saved.delete();
  assert.deepEqual(exported,{match:true,intensity:0.65,recipe:{
    version:2,technique:'raster',passes:['look','bloom'],params:{radius:4,amount:0.4,power:0.65,specular:0.15},debug:'final'
  }});
  await page.goto(home+'?lang=nl#shaders');
  await page.click('#use-frame');
  await page.waitForSelector('#local');
  assert.equal(new URL(page.url()).hash,'#local');
  assert.match(await page.getAttribute('#photo','accept'),/image\/png.*\.sfcapture/);
  await chooseFile(page,'#local',local(quay+'original.png'));
  await page.waitForFunction(()=>document.querySelector('#frame')?.value==='local');
  await page.click('#local-close');
  await page.goto(home+'?lang=en#shaders');
  await page.click('#own-pair');
  await page.waitForSelector('#own[aria-pressed=true]');
  await ready(page);
  assert.equal(new URL(page.url()).hash,'#own');
  const requests=[];
  const onRequest=req=>{if(/^https?:/.test(req.url())) requests.push(req.url());};
  page.on('request',onRequest);
  const previous=await page.evaluate(()=>JSON.stringify(localStorage));
  await chooseFile(page,'#pick-before',local(quay+'original.png'));
  await page.waitForSelector('#size-before:text("1152")');
  await chooseFile(page,'#pick-after',{name:'bad.png',mimeType:'image/png',buffer:Buffer.from('bad')});
  await page.waitForSelector('#quay-error:text("valid PNG")');
  const onePixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  await chooseFile(page,'#pick-after',{name:'small.png',mimeType:'image/png',buffer:onePixel});
  await page.waitForSelector('#quay-error:text("same resolution")');
  await chooseFile(page,'#pick-after',local(quay+'v2-100.png'));
  await page.waitForSelector('#quay.ready');
  assert.ok(await page.locator('#quay-error').isHidden());
  for (const side of ['left','right']) assert.match(await page.getAttribute('#quay-'+side,'src'),/^blob:/);
  await page.click('#quay-clear');
  assert.equal(await page.getAttribute('#quay-right','src'),null);
  assert.ok(await page.locator('#quay-divider').isHidden());
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),previous);
  page.off('request',onRequest);
  assert.deepEqual(requests,[]);
  log.quay={hashes,exported,localRequests:requests.length};
}
async function hubChecks(page) {
  await page.goto(home+'?lang=nl#shaders');
  await page.waitForSelector('#luna-link');
  assert.match(await page.locator('.edition-label').innerText(),/1\.2\.0\s*Broncode op GitHub/i);
  const editor = new URL(await page.getAttribute('#open-current','href'),page.url());
  assert.equal(editor.pathname,new URL(lab).pathname);
  assert.equal(editor.searchParams.get('lang'),'nl');
  assert.equal(editor.searchParams.get('sample'),'studio-v2');
  assert.equal(await page.locator('#studio-120 a[href*="sample=laguna"]').count(),1);
  assert.equal(await page.locator('#studio-120 a[href$="#shaders"]').count(),1);
  assert.match(await page.locator('#studio-120 .shader-start').innerText(),/automatisch/);
  assert.equal(await page.getAttribute('#lab-link','href'),'lab/?lang=nl&preset=lantern&strength=100');
  await page.click('[data-look=ink]');
  await page.waitForSelector('[data-look=ink][aria-pressed=true]');
  assert.equal(await page.getAttribute('#lab-link','href'),'lab/?lang=nl&preset=ink&strength=85');
  await page.locator('.compare input').press('Home');
  assert.ok(await page.locator('.before-name').isHidden());
  await page.locator('.compare input').press('End');
  assert.ok(await page.locator('.after-name').isHidden());
  await page.click('[data-look=skies]');
  await page.waitForSelector('[data-look=skies][aria-pressed=true]');
  assert.ok(await page.locator('#lab-link').isHidden());
  await page.click('#gallery-link');
  await ready(page);
  assert.match(await page.getAttribute('#right-image','src'),/opengl-LanternSkies-122/);
  assert.equal(await page.getAttribute('html','lang'),'nl');
  await page.click('#hub');await page.waitForSelector('#luna-link');
  assert.equal(new URL(page.url()).hash,'#shaders');
  await lunaFiles(page);
  const releases=await page.locator('[data-asset]').evaluateAll(els=>Object.fromEntries(els.map(el=>[el.dataset.asset,el.href])));
  assert.match(releases.studio,/\/releases\/download\/[^/]+\/SlyForge-Studio-.*-Windows-x64\.zip$/);
  assert.match(releases.glslMod,/\/shader-engine\.sly3mod$/);
  assert.match(releases.glslSource,/\/Studio-Look\.slyn$/);
  assert.match(await page.locator('#editions').evaluate(el=>[...el.querySelectorAll('a')].find(a=>a.href.endsWith('/latest'))?.href),/Mr-Shakos\/SafeHouse\/releases\/latest$/);
  for(const id of ['download','studio-120','start','downloads','tools','mods','shaders','laguna','materials','texture-packs','sdk','astra','canal-coupe','canal-taxi']) {
    assert.equal(await page.locator('#'+id).count(),1,'Missing anchor #'+id);
  }
  await page.locator('#tool-tabs button').first().press('End');
  await page.waitForSelector('#tool-tabs [role=tab][aria-selected=true]:text("GLSL")');
  await page.click('#guide-zoom');await page.waitForSelector('#lightbox[open]');
  await page.keyboard.press('Escape');
  await page.click('[data-material=pom]');
  await page.waitForSelector('[data-material=pom][aria-pressed=true]');
  await page.click('#grow');await page.waitForSelector('#mat-dialog[open]');
  await page.keyboard.press('Escape');
  await page.click('#luna-link');
  await page.waitForFunction(()=>document.querySelector('#preset')?.value==='luna-notte');
  assert.equal(await page.inputValue('#strength'),'65');
  assert.equal(await page.evaluate(()=>window.studioCatalog.read(document.querySelector('#code').value).radius),3);
  assert.equal(await page.getAttribute('html','lang'),'nl');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#preset')?.value==='luna-notte');
  assert.equal(await page.inputValue('#strength'),'65');
  assert.equal(await page.locator('#gallery').evaluate(el=>el.href),gallery+'?lang=nl');
  await page.click('#guide');await page.waitForSelector('#values tr');
  assert.equal(await page.getAttribute('html','lang'),'nl');
  assert.equal(await page.locator('#values tr').count(),9);
  assert.equal(await page.locator('#examples a').count(),await page.evaluate(()=>window.studioCatalog.presets.length));
  await lunaFiles(page);
  await page.click('#browser a.doc-link');
  await page.waitForFunction(()=>document.querySelector('#preset')?.value==='luna-notte');
  assert.equal(await page.inputValue('#strength'),'65');
  assert.equal(await page.evaluate(()=>window.studioCatalog.read(document.querySelector('#code').value).radius),4);
  await page.click('#home');await page.waitForSelector('#luna-link');
  await page.click('#sdk .primary');await page.waitForSelector('a[href*="preset=luna-notte"]');
  assert.equal(await page.getAttribute('html','lang'),'nl');
  await page.click('a[href*="guide.html"]');await page.waitForSelector('#values tr');
  await page.click('[data-language="en"]');
  await page.click('.guide-nav a[href*="shader-studio"]');await ready(page);
  assert.equal(await page.getAttribute('html','lang'),'en');
}
async function touchChecks(page) {
  await page.goto(home+'?lang=en#shaders');
  await page.focus('#menu-toggle');await page.keyboard.press('Enter');
  await page.waitForSelector('#nav a:focus');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#menu-toggle:focus');
  await page.tap('#menu-toggle');await page.tap('#nav [href="#shaders"]');
  assert.equal(await page.getAttribute('#menu-toggle','aria-expanded'),'false');
  await page.tap('[data-language=nl]');
  await page.tap('#gallery-link');
  await ready(page);
  assert.equal(await page.getAttribute('html','lang'),'nl');
  await page.tap('[data-value=vulkan]');await page.tap('[data-value="122"]');
  await page.locator('#profiles button').nth(1).tap();await ready(page);
  assert.match(await page.getAttribute('#right-image','src'),/vulkan-AmberHour-122/);
  const slider=page.locator('#divider');
  await slider.scrollIntoViewIfNeeded();
  const box=await slider.boundingBox();
  await slider.tap({position:{x:box.width*0.75,y:box.height/2}});
  assert.ok(Math.abs(Number(await slider.inputValue())-75)<=2,'Touch divider');
  await page.tap('#expand');await page.waitForSelector('#zoom[open] #divider');
  await page.tap('#expand');await page.waitForSelector('#dock #divider');
  await page.tap('#instructions');await page.tap('#close');
  await page.tap('[data-language=en]');await ready(page);
  await page.tap('.to-luna');
  await page.waitForSelector('#quay.ready');
  const quay=page.locator('#quay-divider');
  const rect=await quay.boundingBox();
  await quay.tap({position:{x:rect.width*0.25,y:rect.height/2}});
  assert.ok(Math.abs(Number(await quay.inputValue())-25)<=2,'Touch quay divider');
  await page.tap('#own');
  await page.waitForSelector('#local-sources');
  await page.tap('#sample');
  await page.waitForSelector('#quay.ready');
  await page.tap('#luna a[href*="guide.html"]');
  await page.waitForSelector('#values tr');
  await page.tap('.guide-nav [href="#rollback"]');
  await page.tap('[data-language=nl]');
  await page.reload();
  assert.equal(await page.getAttribute('html','lang'),'nl');
  assert.equal(new URL(page.url()).hash,'#rollback');
}
async function viewports(page) {
  for(const [w,h,l] of [[320,720,'nl'],[390,844,'en'],[768,930,'nl'],[1024,768,'en'],[1440,900,'nl']]) {
    await page.setViewportSize({width:w,height:h});
    const id='-'+w+'-'+l;
    await page.goto(gallery+'?lang='+l);await ready(page);
    await layout(page,'gallery'+id);
    await page.locator('#luna').evaluate(el=>el.scrollIntoView());
    await page.waitForSelector('#quay.ready');
    await layout(page,'quay'+id);
    await page.click('#own');
    await layout(page,'own'+id);
    await page.goto(home+'?lang='+l+'#shaders');
    await page.locator('#shaders').evaluate(el=>el.scrollIntoView());
    await layout(page,'hub'+id);
    await page.locator('#laguna').evaluate(el=>el.scrollIntoView());
    await layout(page,'laguna'+id);
    await page.locator('.luna-editions[aria-labelledby="luna-name"]').evaluate(el=>el.scrollIntoView());
    await layout(page,'editions'+id);
    await page.goto(home+'sdk/?lang='+l);
    await page.waitForSelector('a[href*="preset=luna-notte"]');
    await layout(page,'sdk'+id);
    await page.goto(lab+'guide.html?lang='+l);
    await page.waitForSelector('#values tr');
    await layout(page,'guide'+id);
    await page.locator('details').evaluateAll(nodes=>nodes.forEach(el=>el.open=true));
    await page.locator('#controls').evaluate(el=>el.scrollIntoView());
    await layout(page,'controls'+id);
  }
}
async function offline(browser) {
  const page=await browser.newPage();
  try {
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',req=>{if(!req.url().startsWith('file:')) errors.push(req.url());});
    await page.goto(pathToFileURL(local(gallery)).href);
    await ready(page);
    assert.equal(await page.locator('[href*="slyforge/"]').count(),0);
    await page.click('[data-language=nl]');await page.click('[data-value=vulkan]');await ready(page);
    assert.match(await page.getAttribute('#right-image','src'),/vulkan-LanternSkies-192/);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']});
  try {
    await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
    base='http://127.0.0.1:'+fixture.address().port+'/SafeHouse/';
    gallery=base+'shader-studio/';home=base+'slyforge/';lab=home+'lab/';
    const desktop=await create(browser,1366,800,'en',false,false);
    await galleryChecks(desktop);
    await quayChecks(desktop);
    await hubChecks(desktop);
    await desktop.close();
    const mobile=await create(browser,390,844,'nl',true,true);
    await touchChecks(mobile);
    await mobile.close();
    const review=await create(browser,1024,768,'en',false,true);
    await viewports(review);
    await review.close();
    await offline(browser);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({chromium:browser.version(),...log,errors},null,2));
  } finally {
    if(errors.length)console.error(errors);
    fixture.close();
    await browser.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
