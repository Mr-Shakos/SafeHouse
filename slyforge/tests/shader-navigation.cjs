// Run from the Pages checkout with Node, playwright-core and Chromium.
// Both the file fixture and the intercepted localhost fixture stay local.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = path.resolve(__dirname,'../..');
const base = 'https://localhost/SafeHouse/';
const errors = [];

async function check(browser,offline,lang,width) {
  const page = await browser.newPage({viewport:{width,height:840},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',error => errors.push(error.message));
  page.on('console',message => {if (message.type()==='error') errors.push(message.text());});
  await page.addInitScript(() => Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError');}}));
  await page.route('**/*',route => {
    const url = route.request().url();
    if (offline && url.startsWith(pathToFileURL(root+path.sep).href)) return route.continue();
    if (!offline && url.startsWith(base)) {
      const item = decodeURIComponent(new URL(url).pathname.slice('/SafeHouse/'.length));
      const file = path.resolve(root,item,item.endsWith('/')?'index.html':'');
      if (file.startsWith(root+path.sep) && fs.existsSync(file) && fs.statSync(file).isFile())
        return route.fulfill({path:file});
    }
    errors.push('Unexpected request '+url);
    return route.abort();
  });
  const dir = offline ? pathToFileURL(root+path.sep).href : base;
  const index = offline ? 'index.html' : '';
  const hub = dir+'slyforge/', lab = hub+'lab/', gallery = dir+'shader-studio/';
  const href = selector => page.locator(selector).evaluate(el=>el.href);
  async function visit(selector,ready) {
    await Promise.all([page.waitForURL(await href(selector)),page.click(selector)]);
    await page.waitForSelector(ready);
    assert.equal(await page.getAttribute('html','lang'),lang);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'clipping at '+page.url());
  }
  try {
    await page.goto(lab+index+'?lang='+lang);
    await page.waitForFunction(()=>document.querySelector('#preset')?.value==='luna-notte');
    assert.equal(await href('#home'),hub+index+'?lang='+lang+'#shaders');
    assert.equal(await href('#gallery'),gallery+index+'?lang='+lang);
    await visit('#guide','#values tr');
    const alternate = lang==='nl'?'en':'nl';
    await page.click('[data-language='+alternate+']');
    assert.equal(new URL(await href('#browser .doc-link')).searchParams.get('lang'),alternate);
    await page.click('[data-language='+lang+']');
    const sdk = new URL(await href('#sdk-link'));
    if (offline) {
      assert.equal(sdk.href,hub+'sdk/SlyForge-SDK-Reference-1.1.0.zip');
      assert.ok(fs.statSync(sdk).isFile());
      assert.ok(await page.locator('#sdk-link').evaluate(a=>a.hasAttribute('download')));
    } else assert.equal(sdk.href,hub+'sdk/?lang='+lang);
    const links = await page.locator('#examples a').evaluateAll(nodes=>nodes.map(a=>a.href));
    const presets = await page.evaluate(()=>studioCatalog.presets.map(p=>[p.id,Math.round(p.intensity*100)]));
    assert.deepEqual(links,presets.map(([id,n])=>lab+index+'?preset='+id+'&strength='+n+'&lang='+lang));
    assert.equal(await href('#desktop .doc-link'),hub+index+'?lang='+lang+'#start');
    assert.equal(await href('#install .doc-link'),hub+index+'?lang='+lang+'#downloads');
    await visit('#browser .doc-link','#preset');
    assert.equal(await page.inputValue('#strength'),'65');
    assert.equal(await page.evaluate(()=>studioCatalog.read(document.querySelector('#code').value).radius),4);
    await visit('#effect-reference','#name');
    for (const w of [650,651,width]) {
      await page.setViewportSize({width:w,height:840});
      const visible = await page.locator('a[href*="guide.html"]:visible').all();
      assert.equal(visible.length,1);
      const box = await visible[0].boundingBox();
      assert(box.x>=0 && box.x+box.width<=w+1 && box.height>=16);
    }
    const guide = width<=650 ? '#compact-guide' : '#guide';
    await visit(guide,'#values tr');
    await visit('header .brand','#luna-link');
    assert.equal(await href('#use-frame'),lab+index+'?preset=luna-notte&strength=65&lang='+lang+'#local');
    assert.equal(await href('#open-sample'),lab+index+'?preset=luna-notte&strength=65&sample=quay-v2&lang='+lang);
    assert.equal(await page.isVisible('#own-pair'),!offline);
    assert.equal(await page.isVisible('#native-gallery'),!offline);
    if (!offline) {
      assert.equal(await href('#native-gallery'),gallery+'?lang='+lang+'#luna');
      assert.equal(await href('#own-pair'),gallery+'?lang='+lang+'#own');
    }
    assert.match(await href('[data-asset=studio]'),/\/releases\/download\/.+\.zip$/);
    await page.click('[data-look=ink]');
    await page.waitForSelector('[data-look=ink][aria-pressed=true]');
    assert.equal(await href('#lab-link'),lab+index+'?lang='+lang+'&preset=ink&strength=85');
    await page.click('[data-look=skies]');
    await page.waitForSelector('[data-look=skies][aria-pressed=true]');
    await visit('#gallery-link','#right-image');
    assert.match(await page.getAttribute('#right-image','src'),/opengl-LanternSkies-122/);
    assert.equal(await page.locator('#profiles button').count(),4);
    if (offline) assert.equal(await page.locator('[href*="slyforge/"]').count(),0);
    console.log(offline?'file':'localhost',lang,width,links.length+' presets');
  } finally {await page.context().close();}
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--disable-gpu','--disable-webgl','--disable-background-networking']});
  try {
    for (const offline of [true,false]) for (const lang of ['en','nl'])
      for (const width of [1366,320]) await check(browser,offline,lang,width);
    assert.deepEqual(errors,[]);
  } finally {
    if (errors.length) console.error(errors);
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
