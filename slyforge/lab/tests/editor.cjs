// Run with Node, playwright-core and Chromium. Optional PLAYWRIGHT_CORE and
// CHROMIUM overrides match preview.cjs. All requests use an in-memory Pages route.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = path.resolve(__dirname,'../../..');
const base = 'https://localhost/SafeHouse/';
const lab = base+'slyforge/lab/';
const tested = [];
const errors = [];

async function pageFor(browser, options = {}) {
  const page = await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true,...options});
  page.setDefaultTimeout(15000);
  page.on('pageerror',error => errors.push(error.message));
  page.on('console',message => {if (message.type() === 'error') errors.push(message.text());});
  await page.context().route('**/*',route => {
    const url = new URL(route.request().url());
    const location = decodeURIComponent(url.pathname.slice('/SafeHouse/'.length));
    const file = path.resolve(root,location+(location.endsWith('/') ? 'index.html' : ''));
    if (url.href.startsWith(base) && file.startsWith(root+path.sep) && fs.existsSync(file) &&
        route.request().method() === 'GET') return route.fulfill({path:file});
    errors.push('Unexpected request outside the static Pages fixture');
    return route.abort();
  });
  return page;
}
const ready = page => page.waitForSelector('#mod:enabled');
async function setValue(page,selector,value) {
  await page.locator(selector).evaluate((el,val) => {
    el.value = val;
    el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
}
async function download(page,selector) {
  const waiting = page.waitForEvent('download');
  await page.click(selector);
  return fs.readFileSync(await (await waiting).path());
}
async function open(page,buffer) {
  const chooser = page.waitForEvent('filechooser');
  await page.click('#open');
  await (await chooser).setFiles({name:'project.slyn',mimeType:'application/octet-stream',buffer});
  await page.waitForFunction(() => document.querySelector('#replace').open || !document.querySelector('#open').disabled);
  if (await page.isVisible('#replace')) await page.click('#agree');
  await page.waitForFunction(() => !document.querySelector('#open').disabled);
}
async function layout(page) {
  const measure = await page.evaluate(() => {
    const $ = q => document.querySelector(q);
    const clipped = [...document.querySelectorAll('button,.row,.pane,.setting,.outer,.workspace,select,summary,#mobile,.profile-options,#studio-profiles')]
      .filter(el => el.clientWidth && el.scrollWidth-el.clientWidth > 2)
      .map(el => el.id || el.className || el.tagName);
    return {clipped,width:document.documentElement.scrollWidth-window.innerWidth,
      lines:$('#code').scrollHeight-$('#colors').scrollHeight};
  });
  assert.deepEqual(measure.clipped,[]);
  assert.equal(measure.width,0);
  assert(Math.abs(measure.lines) <= 1);
  assert(await page.locator('#preset').evaluate(el=>!el.clientWidth || el.clientWidth>=112));
}
const graphOf = async page => JSON.parse(await page.textContent('#pipe-json'));
const activeProfile = page => page.locator('.profile-options [aria-pressed=true]').evaluateAll(nodes=>nodes.map(el=>el.id));
async function proof(page,name) {
  if (process.env.PROFILES_PROOF)
    await page.screenshot({path:path.join(process.env.PROFILES_PROOF,name+'.png'),timeout:60000});
}
function matchWindows(samples) {
  if (!process.env.STUDIO_PROFILE_SOURCE) return;
  const source = fs.readFileSync(process.env.STUDIO_PROFILE_SOURCE,'utf8');
  const table = source.match(/StudioProfileFields\s*=\s*\[([\s\S]+?)\];/)[1];
  const rows = [...table.matchAll(/\("([A-Za-z]+)",\s*([\d.]+|null),\s*([\d.]+),\s*([\d.]+)\)/g)];
  assert.equal(rows.length,13);
  const original = samples.balanced;
  for (const [i,id] of ['fast','balanced','quality'].entries()) {
    const params = {...original.params};
    for (const row of rows) if (row[2+i] !== 'null') params[row[1]] = Number(row[2+i]);
    const passes = original.passes.filter(p => id !== 'fast' || !['occlusion','reflection'].includes(p));
    assert.deepEqual(samples[id],{...original,params,passes},'Windows profile '+id);
  }
  tested.push('three browser projects match all 13 Windows StudioProfileFields and active passes');
}
async function editViews(page) {
  // Capture an unobscured patch in the processed half of the same static frame.
  const patch = async () => {
    // Both samples must be taken in the same layout. The sticky preview can
    // move during a mode switch when the inspector is taller than the code.
    // Measure and crop in document coordinates. A late keyboard-focus scroll
    // changes the viewport offset even once the document layout is stable.
    const box = await page.locator('.image.ready').evaluate(async image => {
      window.scrollTo({top:0,behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const {x,y,width,height} = image.getBoundingClientRect();
      return {x:x+window.scrollX,y:y+window.scrollY,width,height};
    });
    const clip = {x:Math.floor(box.x+.62*box.width),y:Math.floor(box.y+.36*box.height),width:74,height:42};
    return {box,bitmap:await page.screenshot({clip,fullPage:true,timeout:60000})};
  };
  await page.click('#show-pipeline');
  await setValue(page,'#shadowTint',.57);
  await ready(page);
  await page.press('#show-pipeline','ArrowRight');
  assert.equal(await page.getAttribute('#show-glsl','aria-pressed'),'true');
  const code = (await page.inputValue('#code'))+'\n// Unapplied · Δ\n';
  await page.fill('#code',code);
  await page.press('#show-glsl','ArrowLeft');
  assert(await page.isVisible('#stale'));
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  assert(await page.isDisabled('#mod'));
  await page.click('#show-glsl');
  assert.equal(await page.inputValue('#code'),code);
  await page.click('#apply');
  await ready(page);
  await page.click('#show-pipeline');
  const frame = await patch();
  await page.click('#show-glsl');
  const bad = code+'\nfloat broken() { return invalidName( ; }\n';
  await page.fill('#code',bad);
  await page.press('#code','Control+Enter');
  await page.waitForSelector('#problems:visible');
  const error = await page.textContent('#log');
  await page.click('#show-pipeline');
  assert.equal(await page.textContent('#log'),error);
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  assert.match(await page.textContent('#stale'),/Last valid|Laatste geldige/);
  const failed = await patch();
  assert.deepEqual(failed.box,frame.box);
  assert(failed.bitmap.equals(frame.bitmap),'The last good preview pixels must stay byte-identical.');
  assert(await page.isDisabled('#mod'));
  assert(await page.isEnabled('#slyn'));
  await proof(page,'last-valid-frame');
  await page.click('#show-glsl');
  assert.equal(await page.inputValue('#code'),bad);
  assert.equal(await page.textContent('#log'),error);
  assert.equal(await page.getAttribute('#show-glsl','aria-pressed'),'true');
  await page.check('#live');
  await page.fill('#code',code);
  await ready(page);
  await page.click('#show-pipeline');
  assert(await page.isHidden('#stale'));
  assert.equal(await page.inputValue('#code'),code);
  assert(await page.isChecked('#live'));
  tested.push('Visual ↔ GLSL keyboard and pointer, unapplied edits, WebGL error, last good pixels, Apply and Live recovery');
}
async function profileProjects(page) {
  await page.goto(lab+'?lang=nl');
  await ready(page);
  assert.equal(await page.textContent('#edition'),'v1');
  assert(await page.isHidden('#studio-profiles'));
  await page.fill('#author','Keep my project');
  const next = page.context().waitForEvent('page');
  await page.click('#open-studio');
  const copy = await next;
  copy.on('pageerror',error => errors.push(error.message));
  await ready(copy);
  assert.equal(await page.inputValue('#author'),'Keep my project');
  assert.equal(await page.textContent('#edition'),'v1');
  assert.equal(await copy.textContent('#edition'),'v2');
  const balanced = await graphOf(copy);
  assert.deepEqual(balanced,await copy.evaluate(()=>studioCatalog.studioLook.pipeline));
  assert.deepEqual(await activeProfile(copy),['profile-balanced']);
  await layout(copy);
  await proof(copy,'desktop-balanced-nl');
  await copy.click('#profile-balanced');
  assert(await copy.isDisabled('#undo'));
  await copy.click('#profile-fast');
  await ready(copy);
  const fast = await graphOf(copy);
  assert(!fast.passes.includes('reflection') && !fast.passes.includes('occlusion'));
  assert.equal(fast.params.aaMode,1);
  await copy.click('#share');
  const shared = new URL(await copy.inputValue('#share-url'));
  assert.equal(shared.searchParams.get('profile'),'fast');
  assert.equal(shared.searchParams.get('sample'),'studio-v2');
  await copy.press('#share-url','Escape');
  await copy.click('#undo');
  assert.deepEqual(await graphOf(copy),balanced);
  await copy.click('#redo');
  assert.deepEqual(await graphOf(copy),fast);
  await copy.click('#profile-quality');
  await ready(copy);
  const quality = await graphOf(copy);
  assert.equal(quality.params.aaMode,3);
  assert.equal(quality.params.ssrReach,1800);
  assert.deepEqual(quality.passes,balanced.passes);
  matchWindows({fast,balanced,quality});
  await copy.click('[data-language=en]');
  assert.match(await copy.textContent('#profile-help'),/MSAA and FSR/);
  assert.deepEqual(await activeProfile(copy),['profile-quality']);
  await proof(copy,'desktop-quality-en');
  for (const debug of ['aoRaw','ssrDiffuse']) {
    await copy.selectOption('#pipe-debug',debug);
    assert(await copy.isDisabled('#profile-fast'));
    assert.match(await copy.textContent('#profile-help'),/Final image/);
    assert.equal((await graphOf(copy)).debug,debug);
  }
  await copy.selectOption('#pipe-debug','final');
  await copy.selectOption('#pipe-technique','raster');
  assert(await copy.isHidden('#studio-profiles'));
  await copy.click('#undo');
  await copy.click('#enable-water');
  assert(await copy.isHidden('#studio-profiles'));
  await copy.click('#undo');
  await ready(copy);
  assert.deepEqual(await graphOf(copy),quality);
  for (const pass of ['reflection','occlusion']) {
    await copy.click('#enable-'+pass);
    assert(await copy.isVisible('#profile-custom'));
    await copy.click('#profile-quality');
    assert.deepEqual(await graphOf(copy),quality);
  }
  await copy.click('#up-reflection');
  const order = (await graphOf(copy)).passes;
  await copy.click('#profile-balanced');
  assert.deepEqual((await graphOf(copy)).passes,order);
  await copy.click('#down-reflection');
  await copy.click('#expand-reflection');
  await setValue(copy,'#pipe-ssrReach',1425);
  assert(await copy.isVisible('#profile-custom'));
  await setValue(copy,'#pipe-airFog',.14);
  await setValue(copy,'#pipe-gradeSaturation',.94);
  await copy.fill('#author','Private · Δ');
  await setValue(copy,'#strength',65);
  await ready(copy);
  await editViews(copy);
  const ownCode = await copy.inputValue('#code');
  const own = await graphOf(copy);
  await copy.click('#profile-fast');
  await ready(copy);
  const variant = await graphOf(copy);
  assert.equal(variant.params.ssrReach,1425);
  assert.equal(variant.params.airFog,.14);
  assert.equal(variant.params.gradeSaturation,.94);
  assert.deepEqual(await activeProfile(copy),['profile-fast']);
  await copy.click('#undo');
  assert.deepEqual(await graphOf(copy),own);
  await copy.click('#redo');
  await ready(copy);
  const guid = data => data.toString('utf8').match(/"projectGuid"\s*:\s*"([a-f0-9-]+)"/i)[1];
  const first = await download(copy,'#slyn');
  await copy.waitForSelector('#profile-copy:enabled');
  await copy.click('#profile-copy');
  await copy.press('#agree','Escape');
  assert.deepEqual(await graphOf(copy),variant);
  await copy.click('#profile-copy');
  const duplicate = await download(copy,'#agree');
  assert.notEqual(guid(first),guid(duplicate));
  await ready(copy);
  await copy.click('#profile-quality');
  await ready(copy);
  await open(copy,duplicate);
  await ready(copy);
  assert.equal(await copy.inputValue('#code'),ownCode);
  assert.equal(await copy.inputValue('#author'),'Private · Δ');
  assert.equal(await copy.inputValue('#strength'),'65');
  assert.deepEqual(await graphOf(copy),variant);
  assert.deepEqual(await activeProfile(copy),['profile-fast']);
  assert.equal(guid(await download(copy,'#slyn')),guid(duplicate));
  await copy.click('#mod');
  const mod = await download(copy,'#agree');
  assert(mod.includes('slyforge.shaders.2') && !mod.includes('slyforge.shaders.1'));
  assert(mod.includes('Unapplied · Δ'));
  await copy.goto(shared.href);
  await ready(copy);
  assert.deepEqual(await graphOf(copy),fast);
  assert.notEqual(await copy.inputValue('#author'),'Private · Δ');
  await copy.close();
  tested.push('separate v2 tab, debug protection, pass order and scope, custom settings, undo, new project identity, mod, reopen and private sharing');
}
async function profilePhone(page) {
  await page.goto(lab+'?lang=nl&preset=balanced&sample=studio-v2&profile=constructor');
  await ready(page);
  assert.deepEqual(await activeProfile(page),['profile-balanced']);
  await page.tap('#profile-quality');
  await ready(page);
  for (const lang of ['nl','en']) {
    await page.tap('[data-language='+lang+']');
    for (const width of [320,390,568,768,861,1061]) {
      await page.setViewportSize({width,height:844});
      await page.tap('#view-tab');
      await layout(page);
      if (width === 320 || width === 768) await proof(page,'touch-'+width+'-'+lang);
      await page.tap('#code-tab');
      assert(await page.isVisible('#code'));
      await layout(page);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.tap('#view-tab');
  const saved = await download(page,'#slyn');
  await page.tap('#profile-fast');
  await ready(page);
  await open(page,saved);
  await ready(page);
  assert.deepEqual(await activeProfile(page),['profile-quality']);
  tested.push('touch profiles and views EN/NL at 320–1061 px, rejected profile key and mobile project reopen');
}
async function extendedProject(page) {
  const graph = async () => JSON.parse(await page.textContent('#pipe-json'));
  await page.goto(lab+'?lang=nl&preset=luna-notte&strength=65&radius=4');
  await ready(page);
  const schema = await page.evaluate(() => studioCatalog.pipeline);
  await page.click('#upgrade');
  await download(page,'#agree');
  await ready(page);
  const initial = await graph();
  assert.equal(await page.locator('.pass').count(),initial.passes.length);
  await page.click('#expand-lights');
  await page.click('#point-preview');
  assert(await page.isVisible('#buffer-replay[open]'));
  assert.equal(await page.locator('#replay-mode option[value^="authored"]').count(),2);
  assert(await page.isDisabled('#replay-mode'));
  await page.click('#replay-close');
  await page.click('#point-open');
  await page.click('#point-new');
  for (const [field,value] of [['id',12],['world',4],['x',661],['y',-2400],['z',185]]) {
    await page.fill('#point-'+field,String(value));
  }
  await page.click('#point-apply');
  await ready(page);
  const lights = await graph();
  assert.deepEqual(lights.points,[[12,4,661,-2400,185,225,255,140,75,60]]);
  await page.click('#point-open');
  await page.fill('#point-world','40');
  assert(await page.isDisabled('#point-apply'));
  await page.click('#point-cancel');
  await page.click('#agree');
  assert.deepEqual(await graph(),lights);
  await page.click('#undo');
  await ready(page);
  assert.deepEqual(await graph(),initial);
  tested.push('authored v2 point, range validation, discard and one-step undo');
  await page.selectOption('#pipe-technique','software');
  assert(await page.isVisible('#add-world-pass'));
  await page.click('#add-world-pass');
  assert((await graph()).passes.includes('world'));
  await page.click('#pipe-add');
  await page.click('#add-reflection');
  assert.match(await page.textContent('#settings-reflection'),/SSR/);
  await page.click('#enable-reflection');
  await page.click('#pipe-add');
  await page.click('#add-material');
  const stored = await graph();
  assert.equal(stored.passes.at(-1),'material');
  assert.equal(await page.locator('.pass').first().getAttribute('data-pass'),'material');
  assert.equal(await page.locator('#down-material,#up-material').count(),0);
  assert(await page.isDisabled('#down-world'));
  await page.click('#up-world');
  assert.equal((await graph()).passes.at(-1),'material');
  await page.click('#down-world');
  assert.deepEqual(await graph(),stored);
  await page.click('#enable-material');
  tested.push('geometry ordering, world reflection fallback and serialized pass identity');
  await page.selectOption('#pipe-technique','screen');
  assert(await page.isDisabled('#pipe-worldDiffuse'));
  await page.click('#enable-world');
  await page.click('#pipe-add');
  assert.equal(await page.locator('.pass-option').count(),schema.passes.length-initial.passes.length);
  await page.fill('#pass-search','Kleurcorrectie');
  await page.press('#pass-search','Enter');
  await page.selectOption('#pipe-gradeCurve','3');
  assert.equal((await graph()).params.gradeCurve,3);
  await page.click('#enable-grade');
  await page.click('#pipe-add');
  await page.click('#add-grade');
  assert.equal(await page.inputValue('#pipe-gradeCurve'),'3');
  await page.selectOption('#pipe-debug','blur');
  await page.click('#enable-bloom');
  assert.equal((await graph()).debug,'blur');
  await page.click('#debug-add');
  assert.equal((await graph()).debug,'blur');
  await page.selectOption('#pipe-debug','final');
  await ready(page);
  const before = await graph();
  await page.click('#pipe-examples');
  const example = schema.examples[0];
  await page.click('#template-'+example.id);
  await download(page,'#agree');
  await ready(page);
  assert.deepEqual(await graph(),{...before,passes:example.passes,params:{...before.params,...example.params}});
  tested.push('metadata-driven passes, technique hints, scoped outputs, retained choices and separate template copy');

  await page.click('#lib-pass-open');
  await download(page,'#agree');
  await page.waitForSelector('#lib-editor[open]');
  await page.fill('#lib-name','../invalid');
  await page.click('#lib-add');
  assert(await page.isVisible('#lib-alert.bad'));
  await page.fill('#lib-name','glow');
  await page.click('#lib-add');
  const helper = '// Δ · 夜\nvec3 helperGlow(vec3 c) {\n    return c * 0.9;\n}\n';
  const overhead = Buffer.byteLength(JSON.stringify({...await graph(),libraries:{'lib/glow.glsl':''}}));
  const maximum = '//'.padEnd(16384-overhead,'x');
  await page.fill('#lib-code',maximum);
  assert(await page.isEnabled('#lib-commit'));
  await page.fill('#lib-code',maximum+'x');
  assert(await page.isDisabled('#lib-commit'));
  await page.fill('#lib-code',helper+'λ'.repeat(8500));
  assert(await page.isDisabled('#lib-commit'));
  await page.fill('#lib-code',helper);
  await page.click('#lib-commit');
  assert(await page.isDisabled('#mod'));
  assert(await page.isEnabled('#slyn'));
  await page.click('#goto');
  assert.equal(await page.inputValue('#lib-list'),'lib/glow.glsl');
  await page.click('#lib-insert');
  await page.click('#lib-commit');
  await ready(page);
  const copy = await download(page,'#slyn');
  await page.click('#mod');
  assert((await page.textContent('#explain')).includes('projectbibliotheken'));
  const mod = await download(page,'#agree');
  assert(mod.includes('slyforge.shaders.2') && mod.includes('helperGlow'));
  await page.click('#lib-pass-open');
  await page.fill('#lib-code',helper.replace('c * 0.9','unknownCall(c)'));
  await page.click('#lib-commit');
  assert(await page.isDisabled('#mod'));
  assert((await page.textContent('#goto')).includes('lib/glow.glsl:3'));
  await page.click('#goto');
  assert.equal(await page.locator('#lib-code').evaluate(el =>
    el.value.slice(0,el.selectionStart).split('\n').length),3);
  await page.click('#lib-close');
  await page.click('#undo');
  await ready(page);
  await open(page,copy);
  await ready(page);
  assert.equal((await graph()).libraries['lib/glow.glsl'],helper);
  await page.click('#upgrade');
  await page.click('#agree');
  await page.waitForSelector('#notice.bad');
  assert.equal(await page.textContent('#edition'),'v2');
  tested.push('local library opt-in, bounds, stale diagnostics, include, library-only edit, export and downgrade guard');
}
async function project(page) {
  await page.goto(lab+'?lang=en&preset=luna-notte&strength=65&radius=4');
  await ready(page);
  await layout(page);
  const frame = await page.inputValue('#frame');
  const code = await page.inputValue('#code');
  await page.selectOption('#frame','replay');
  await page.setInputFiles('#replay-file',{name:'short.sfcapture',mimeType:'application/octet-stream',
    buffer:Buffer.from('bad')});
  await page.waitForSelector('#replay-status.bad');
  assert(await page.isDisabled('#replay-mode'));
  await page.click('#replay-close');
  await ready(page);
  assert.equal(await page.inputValue('#frame'),frame);
  assert.equal(await page.inputValue('#code'),code);
  tested.push('reject invalid capture and return to the same project and frame');
  const requests = [];
  const recordRequest = req => {if (/^https?:/.test(req.url())) requests.push(req.url());};
  page.on('request',recordRequest);
  const link = page.url();
  await page.click('#capture-help');
  assert((await page.textContent('#capture-guide')).includes('Save game frame'));
  const pick = page.waitForEvent('filechooser');
  await page.click('#local');
  await (await pick).setFiles(path.resolve(__dirname,'../quay.png'));
  await page.waitForSelector('#local-source:visible');
  await ready(page);
  assert.equal(await page.inputValue('#frame'),'local');
  assert.equal(await page.textContent('#local-label'),'Local photo · Only in this tab');
  assert(await page.isHidden('#capture-guide'));
  await page.setInputFiles('#photo',{name:'short.sfcapture',mimeType:'application/octet-stream',
    buffer:Buffer.from('bad')});
  await page.waitForSelector('#notice.bad');
  assert.equal(await page.inputValue('#frame'),'local');
  assert.equal(await page.inputValue('#code'),code);
  assert.equal(page.url(),link);
  page.off('request',recordRequest);
  assert.deepEqual(requests,[]);
  await page.click('#notice button');
  await page.click('#local-close');
  await ready(page);
  assert.equal(await page.inputValue('#frame'),frame);
  tested.push('use a private photo, no uploads, reject a broken local capture and remove the image');
  assert.equal(await page.inputValue('#radius'),'4');
  assert.equal(await page.inputValue('#strength'),'65');
  await page.press('#split','ArrowRight');
  assert.equal(await page.inputValue('#split'),'43');
  await page.press('#divider','ArrowLeft');
  assert.equal(await page.getAttribute('#divider','aria-valuenow'),'55');
  await page.fill('#author','Creator · Δ');
  await page.click('#show-pipeline');
  assert(await page.isVisible('#visual-look #shadowTint'));
  assert(await page.isHidden('#document'));
  await setValue(page,'#shadowTint',.57);
  await page.press('#show-pipeline','End');
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  assert(await page.isVisible('#code'));
  const handEdit = (await page.inputValue('#code'))+'\n// naïef · 夜\n';
  await page.fill('#code',handEdit);
  assert(await page.isDisabled('#mod'));
  await page.press('#code','Control+Enter');
  await ready(page);
  await page.click('#share');
  const parameters = new URL(await page.inputValue('#share-url')).searchParams;
  assert.deepEqual(Object.fromEntries(parameters),{preset:'luna-notte',strength:'65',lang:'en',radius:'4',shadowTint:'0.57'});
  await page.press('#share-url','Escape');
  const editable = await download(page,'#slyn');
  const playable = await download(page,'#mod');
  assert(playable.includes('slyforge.shaders.1'));
  assert(playable.includes('naïef · 夜'));
  assert(!playable.includes('slyforge.shaders.2'));
  await page.selectOption('#preset','ink');
  await ready(page);
  await open(page,editable);
  await ready(page);
  assert.equal(await page.inputValue('#code'),handEdit);
  assert.equal(await page.inputValue('#author'),'Creator · Δ');
  assert.equal(await page.inputValue('#strength'),'65');
  assert.equal(await page.inputValue('#radius'),'4');
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  tested.push('link, split, keyboard, Unicode v1 archive and changed mod');

  await page.fill('#code',handEdit.replace('@sf radius','manual radius'));
  assert(await page.isDisabled('#radius'));
  assert(await page.isEnabled('#shadowTint'));
  await page.click('#undo');
  assert.equal(await page.inputValue('#code'),handEdit);
  await page.click('#common');
  const common = await page.inputValue('#code');
  await page.fill('#code',common+'\nvoid earlier(){ for(int n=0; n<1; ++n) {} }\n');
  await page.click('#apply');
  assert(await page.isVisible('#stale'));
  assert(await page.isDisabled('#mod'));
  assert((await page.textContent('#goto')).includes('post.frag:'));
  assert((await page.textContent('#related')).includes('common.glsl:'));
  await page.click('#goto');
  assert.equal(await page.getAttribute('#code','aria-label'),'post.frag');
  await page.click('#related');
  assert.equal(await page.getAttribute('#code','aria-label'),'common.glsl');
  await page.click('[data-language=nl]');
  assert((await page.textContent('#log')).includes('lus'));
  await page.click('#revert');
  await ready(page);
  assert.equal(await page.inputValue('#code'),common);
  tested.push('lost binding, shared loop locations, stale export gate and revert');

  await page.click('#upgrade');
  await page.press('#agree','Escape');
  assert.equal(await page.textContent('#edition'),'v1');
  await page.click('#upgrade');
  const copy = await download(page,'#agree');
  await ready(page);
  assert(copy.includes('src/pipeline.json'));
  assert.equal(await page.textContent('#edition'),'v2');
  await setValue(page,'#pipe-amount',.55);
  await ready(page);
  await page.click('#down-lights');
  await ready(page);
  assert(await page.isDisabled('#down-look'));
  const config = JSON.parse(await page.textContent('#pipe-json'));
  assert.equal(config.params.amount,.55);
  assert(config.passes.indexOf('lights') > config.passes.indexOf('bloom'));
  const archive = await download(page,'#slyn');
  await page.click('#mod');
  assert((await page.textContent('#explain')).includes('slyforge.shaders.2'));
  const mod = await download(page,'#agree');
  assert(mod.includes('slyforge.shaders.2'));
  assert(!mod.includes('slyforge.shaders.1'));
  assert(mod.includes('pipeline.json'));
  await open(page,archive);
  await ready(page);
  assert.deepEqual(JSON.parse(await page.textContent('#pipe-json')),config);
  assert.equal(await page.inputValue('#code'),handEdit);
  assert(await page.isVisible('#partial'));
  await page.selectOption('#pipe-technique','raster');
  assert(await page.isDisabled('#pipe-power'));
  await page.click('#undo');
  await ready(page);
  tested.push('v2 copy, pass order, raster fallback, exclusive v2 mod and editable reopen');

  await page.selectOption('#mode','lights');
  await page.waitForSelector('#test-capacity');
  assert(await page.isDisabled('#mod'));
  assert.equal(await page.textContent('[data-stat=submitted]'),'64');
  await page.uncheck('#test-ninth');
  assert.equal(await page.textContent('[data-stat=submitted]'),'63');
  await page.uncheck('#test-last');
  assert.equal(await page.textContent('[data-stat=submitted]'),'62');
  await page.click('#demo-reset');
  await page.check('#test-overlap');
  await page.selectOption('#buffer','occupancy');
  assert.equal(await page.textContent('[data-stat=maxOccupancy]'),'64');
  await page.click('#leave');
  await ready(page);
  assert.equal(await page.inputValue('#split'),'43');
  assert.deepEqual(JSON.parse(await page.textContent('#pipe-json')),config);
  await page.click('#upgrade');
  assert((await page.textContent('#explain')).includes('src/pipeline.json'));
  const downgraded = await download(page,'#agree');
  await ready(page);
  assert(!downgraded.includes('src/pipeline.json'));
  assert.equal(await page.inputValue('#code'),handEdit);
  tested.push('synthetic toggles and occupancy, restore v2 and explicit v1 copy');

  await page.fill('#author','Recovered');
  await page.waitForFunction(() => document.querySelector('#draft-status').textContent.includes('Concept'));
  const modal = page.waitForEvent('dialog');
  const refresh = page.reload();
  const dialog = await modal;
  assert.equal(dialog.type(),'beforeunload');
  await dialog.accept();
  await refresh;
  await page.click('#restore');
  await page.waitForFunction(() => document.querySelector('#author').value === 'Recovered');
  assert.equal(await page.inputValue('#code'),handEdit);
  tested.push('navigation guard and draft with original project');
}

async function recovery(page) {
  await page.goto(lab+'?lang=nl&preset=luna-notte&strength=65&sample=quay-v2');
  await ready(page);
  await page.waitForSelector('#pipe-json',{state:'attached'});
  const graph = await page.textContent('#pipe-json');
  await page.click('#show-glsl');
  const files = {};
  for (const id of ['common','vert','frag']) {
    await page.click('#'+id);
    const original = await page.inputValue('#code');
    files[id] = original.replace('@sf radius','manual radius')+'\n// custom '+id+' · ö\n';
    await page.fill('#code',files[id]);
  }
  await setValue(page,'#shadowTint','0.57');
  files.frag = await page.inputValue('#code');
  await page.fill('#author','Cancelled · Δ');
  await page.click('#apply');
  await ready(page);
  // A browser may cancel a download after returning from click().
  await page.evaluate(() => {
    HTMLAnchorElement.prototype.click = function() {window.lastRequested = this.download;};
  });
  await page.click('#slyn');
  await page.waitForSelector('#recovery:not([hidden])');
  assert.match(await page.evaluate(()=>window.lastRequested),/\.slyn$/);
  await page.reload();
  await page.waitForSelector('#recovery:not([hidden])');
  await page.click('#restore');
  await page.waitForFunction(()=>document.querySelector('#author').value==='Cancelled · Δ');
  await ready(page);
  assert.equal(await page.textContent('#pipe-json'),graph);
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  assert(await page.isDisabled('#radius'));
  await page.click('#show-glsl');
  for (const id of ['vert','common','frag']) {
    await page.click('#'+id);
    assert.equal(await page.inputValue('#code'),files[id]);
  }
  await page.click('#reset');
  assert.notEqual(await page.inputValue('#shadowTint'),'0.57');
  assert(await page.isDisabled('#radius'));
  assert((await page.inputValue('#code')).includes('manual radius'));
  assert((await page.inputValue('#code')).includes('custom frag'));
  assert.equal(await page.textContent('#pipe-json'),graph);
  for (const id of ['vert','common']) {
    await page.click('#'+id);
    assert.equal(await page.inputValue('#code'),files[id]);
  }
  await page.click('#undo');
  await page.click('#frag');
  assert.equal(await page.inputValue('#code'),files.frag);
  assert.equal(await page.inputValue('#shadowTint'),'0.57');
  tested.push('cancelled v2 download, local recovery, non-destructive look reset and undo');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const profiles = await pageFor(browser);
    await profileProjects(profiles);
    await profiles.close();
    const narrow = await pageFor(browser,{hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    await profilePhone(narrow);
    await narrow.close();
    const cancelled = await pageFor(browser);
    await recovery(cancelled);
    await cancelled.close();
    const desktop = await pageFor(browser);
    await project(desktop);
    await desktop.close();
    const extended = await pageFor(browser);
    await extendedProject(extended);
    await extended.close();
    const precision = await pageFor(browser);
    await precision.goto(lab+'?lang=en&preset=luna-notte&radius=4.12345678&shadowTint=0.00000001&bloom=99');
    await ready(precision);
    await precision.click('#share');
    const link = new URL(await precision.inputValue('#share-url'));
    assert.equal(link.searchParams.get('radius'),'4.12345678');
    assert.equal(link.searchParams.get('shadowTint'),'0.00000001');
    assert(!link.searchParams.has('bloom'));
    await precision.goto(link.href);
    await ready(precision);
    assert((await precision.inputValue('#code')).includes('sfRadius = 4.12345678;'));
    assert((await precision.inputValue('#code')).includes('sfShadowTint = 0.00000001;'));
    tested.push('share precise manual literals and ignore out-of-range controls');
    const example = lab+'?preset=luna-notte&strength=65&sample=quay-v2&lang=en';
    await precision.goto(example);
    await ready(precision);
    assert.equal(await precision.inputValue('#radius'),'3');
    const pipeline = JSON.parse(await precision.textContent('#pipe-json'));
    assert.deepEqual(pipeline,{version:2,technique:'raster',passes:['look','bloom'],
      params:{radius:4,amount:.4,power:.65,specular:.15},debug:'final'});
    await precision.click('#share');
    assert.equal(await precision.inputValue('#share-url'),example);
    await precision.press('#share-url','Escape');
    for (const [preset,sample,key,selector] of [
      ['balanced','studio-v2','studioLook','#studio-example'],['cinematic','film-v2','cinematic','#film-example']
    ]) {
      for (const language of ['en','nl']) {
        await precision.goto(lab+'?preset='+preset+'&sample='+sample+'&lang='+language);
        await ready(precision);
        const recipe = await precision.evaluate(k=>window.studioCatalog[k],key);
        assert.deepEqual(JSON.parse(await precision.textContent('#pipe-json')),recipe.pipeline);
        const linked = new URL(await precision.getAttribute(selector,'href'));
        assert.equal(linked.searchParams.get('lang'),language);
        assert.equal(linked.searchParams.get('sample'),sample);
        await precision.click('#share');
        const shared = new URL(await precision.inputValue('#share-url'));
        assert.equal(shared.searchParams.get('strength'),String(Math.round(recipe.intensity*100)));
        assert.equal(shared.searchParams.get('sample'),sample);
        assert.equal(shared.searchParams.get('lang'),language);
        await precision.press('#share-url','Escape');
        await layout(precision);
      }
    }
    tested.push('Studio Look and Cinematic v2 recipes and share links EN/NL');
    await precision.close();
    tested.push('fixed quay example with separate GLSL and bloom radii and share link');
    const phone = await pageFor(browser,{hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    await phone.addInitScript(() => {
      for (const key of ['localStorage','indexedDB'])
        Object.defineProperty(window,key,{get(){throw new DOMException('Denied','SecurityError');}});
    });
    await phone.goto(lab+'?lang=en&preset=plain&strength=85');
    await ready(phone);
    assert.equal(await phone.inputValue('#preset'),'bypass');
    assert.equal(await phone.inputValue('#strength'),'85');
    await phone.selectOption('#preset','ripple');
    await ready(phone);
    assert.equal(await phone.getAttribute('#pause','aria-pressed'),'true');
    assert((await phone.textContent('#draft-status')).includes('unavailable'));
    for (const language of ['en','nl']) {
      await phone.tap('[data-language='+language+']');
      for (const [width,height] of [[320,568],[390,844],[568,320],[768,1024]]) {
        await phone.setViewportSize({width,height});
        for (const tab of ['#view-tab','#code-tab']) {
          await phone.tap(tab);
          await phone.waitForTimeout(70);
          await layout(phone);
        }
      }
    }
    await phone.close();
    tested.push('touch tabs, narrow layouts EN/NL, reduced motion, legacy links and denied storage');
    const reference = await pageFor(browser);
    for (const language of ['en','nl']) {
      await reference.goto(lab+'reference/?lang='+language);
      for (const [term,owner] of [['world.bvh','world'],['gradeCurve','grade'],['rgba16f.render','bloom'],['waterReflection','water']]) {
        await reference.fill('#query',term);
        assert.equal(await reference.getAttribute('.item[aria-current]','href'),'#pass-'+owner);
      }
      await reference.fill('#query','cinematic');
      assert.equal(await reference.getAttribute('.item[aria-current]','href'),'#look-cinematic');
      const [full,colour] = await reference.locator('#description .link').evaluateAll(nodes=>nodes.map(node=>node.href));
      assert.equal(new URL(full).searchParams.get('sample'),'film-v2');
      assert.equal(new URL(full).searchParams.get('lang'),language);
      assert.equal(new URL(colour).searchParams.get('preset'),'cinematic');
      assert.equal(new URL(colour).searchParams.has('sample'),false);
      assert.ok(new URL(colour).searchParams.has('strength'));
    }
    await reference.close();
    tested.push('reference search, separate Cinematic v2 and colour-only examples in both languages');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({passed:tested},null,2));
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode = 1;});
