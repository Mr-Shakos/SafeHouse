// The renderer owns GPU state and the package reader owns the opaque import context.
// The editor tracks source, optional v2 pipeline and project metadata as one history.
(() => {
  'use strict';
  const ui = window.studioUI;
  const {$,$$,query,tr,local,node,message,tip,expand,languageUI,notice,confirm,mobile} = ui;
  const pack = window.studioPack, catalog = window.studioCatalog;
  if (!catalog || !pack) {
    notice('Missing editor files. Reload the complete kit. · Editorbestanden ontbreken. Herlaad de volledige kit.',true);
    return;
  }
  const looks = new Map(catalog.presets.map(preset => [preset.id,preset]));
  // The link names a fixed local example. Never read arbitrary pipeline JSON
  // or an external file path from a URL.
  const quayExample = ui.pipelineText({version:2,technique:'raster',passes:['look','bloom'],
    params:{radius:4,amount:.4,power:.65,specular:.15},debug:'final'});
  const filmExample = ui.pipelineText(catalog.cinematic.pipeline);
  const studioExample = ui.pipelineText(catalog.studioLook.pipeline);
  // Match StudioProfileFields in Windows Studio. The starter owns the balanced
  // values. Profiles touch only these effect settings and two optional passes.
  const profilePasses = ['look','material','lights','water','atmosphere','resolve'];
  const fast = {contact:0,materialShadow:0,airLamp:0,airShafts:.25,waterCaustics:0,
    aaMode:1,aaJitter:0,aaWeight:.65,aaDenoise:0};
  const balanced = Object.fromEntries([...Object.keys(fast),'aoStrength','ssrStrength','ssrReach','ssrIndirect']
    .map(key => [key,catalog.studioLook.pipeline.params[key]]));
  const quality = {...balanced,contact:.84,materialShadow:.72,waterCaustics:.38,aaMode:3,
    aaJitter:1,aaWeight:.75,aaDenoise:.75,aoStrength:.60,ssrStrength:.34,ssrReach:1800,ssrIndirect:.10};
  const profiles = new Map(Object.entries({fast,balanced,quality}));
  const defaults = new Map(catalog.pipeline.params.map(p => [p.id,p.default]));
  const supportsProfiles = model => model?.technique === 'screen' && profilePasses.every(id => model.passes.includes(id));
  const fastBlocked = model => ['occlusion','reflection'].includes(catalog.pipeline.debugPasses[model.debug]);
  function profileId(model) {
    if (!supportsProfiles(model)) return '';
    for (const [id,values] of profiles) {
      if (['occlusion','reflection'].every(pass => model.passes.includes(pass) === (id !== 'fast')) &&
          Object.entries(values).every(([key,v]) => Math.abs((model.params[key] ?? defaults.get(key))-v) < 1e-8))
        return id;
    }
    return 'custom';
  }
  function withProfile(text,id) {
    const model = pack.parsePipeline(text);
    if (!profiles.has(id) || !supportsProfiles(model) || (id === 'fast' && fastBlocked(model)) ||
        id === profileId(model)) return text;
    const order = model.passes;
    if (id === 'fast') model.passes = order.filter(pass => !['occlusion','reflection'].includes(pass));
    else {
      const reflection = order.indexOf('reflection');
      if (!order.includes('occlusion')) order.splice(reflection < 0 ? order.indexOf('lights')+1 : reflection,0,'occlusion');
      if (reflection < 0) order.splice(order.indexOf('occlusion')+1,0,'reflection');
    }
    Object.assign(model.params,profiles.get(id));
    const result = ui.pipelineText(model,text);
    pack.parsePipeline(result);
    return result;
  }
  const preset = $('#preset'), author = $('#author'), strength = $('#strength');
  const drafts = ui.drafts(), undo = [], redo = [], fields = new Map();
  let current, baseline, opened, original, loaded, lastGood, lastLook, lastPipeline, lastImages, failure;
  let revision = 0, request = 0, lastEvent, timer, copying = false, demo = null;
  let uploadPending = false;
  let deferredApply = false;
  function updatePipeline(text,group) {
    record({...current,pipeline:text},group);
    controls();
    schedule(true);
  }
  const preview = window.studioComparison({
    state:()=>{if (current) status();},
    restored:()=>{if (deferredApply) apply();},
    lights:{
      source:()=>current?.pipeline,
      ready:()=>!uploadPending && !copying && !demo?.active,
      commit:updatePipeline,
      history:forward=>forward ? historyStep(redo,undo) : historyStep(undo,redo)
    }
  });
  const editor = ui.sourceEditor(() => current.files, sourceChanged, fileBytes);
  const pipeline = window.studioPipeline(updatePipeline,copyProject,()=>preview.openLights());
  // A view change only changes visibility. Never compile, reread source or
  // push an undo entry here. V1 uses the same inspector in both layouts.
  function renderView(coding) {
    const visualLook = !coding && !pipeline.model;
    const holder = visualLook ? $('#visual-look') : $('#viewer');
    const inspector = $('#inspector');
    if (inspector.parentElement !== holder) holder.append(inspector);
    $('#visual-look').hidden = !visualLook;
    $('#toggle').hidden = visualLook;
    if (visualLook) expand($('#toggle'),true);
    pipeline.view(!coding);
    if (visualLook) $('#document').hidden = $('.file-tabs').hidden = $('.statusline').hidden = true;
    $('#show-pipeline').hidden = $('#show-glsl').disabled = false;
    ui.pressed($('#show-pipeline'),!coding);
    ui.pressed($('#show-glsl'),coding);
    $('#source').setAttribute('aria-labelledby',coding ? 'show-glsl' : 'show-pipeline');
  }
  ui.views(renderView);
  const libraries = window.studioLibraryUI({
    download,
    project:() => current,
    convert:enable => copyProject(null,enable),
    commit:(files,text) => {
      record({...current,files,id:identify(files),pipeline:text});
      sync();
    }
  });
  const assets = window.studioAssetUI({
    project:()=>current, revision:()=>revision, renderer:()=>preview.renderer,
    busy:value=>{uploadPending=value;status();},
    edit:file=>libraries.open({file}),
    commit:({files = current.files,model,images = current.images})=>{
      const text = model ? ui.pipelineText(model,current.pipeline) : current.pipeline;
      pack.parsePipeline(text);
      pack.validateImages(images,true);
      record({...current,files,images,pipeline:text,id:identify(files)});
      sync();
    }
  });
  function librariesBlocked() {
    return !!pipeline.model?.libraries && !(pack.libraryExports && window.studioPreview?.supportsLibraries);
  }
  function same(a,b) {return !!a && !!b && pack.names.every(key => a[key] === b[key]);}
  // Raster arrays are immutable snapshots. Edits replace only the changed slot.
  const sameImages = (a,b) => a?.sky===b?.sky && a?.water===b?.water;
  function dirty() {return !baseline || current.author !== baseline.author || current.intensity !== baseline.intensity ||
    current.pipeline !== baseline.pipeline || !same(current.files,baseline.files) || !sameImages(current.images,baseline.images);}
  function stale() {return !!failure || current.pipeline !== lastPipeline || !same(current.files,lastGood) ||
    !sameImages(current.images,lastImages);}
  function fileBytes(file) {
    const text = current.files[file];
    return pack.bytes(text).length + (opened?.bom?.includes(file) && !text.startsWith('\ufeff') ? 3 : 0);
  }
  // Count the exact exported bytes once per source revision. Avoid serialising
  // oversized pasted text into a second, escaped copy.
  let measuredFiles, measuredPipeline, oversized, sectionBytes;
  function measureSection() {
    if (current.files === measuredFiles && current.pipeline === measuredPipeline) return;
    measuredFiles = current.files;
    measuredPipeline = current.pipeline;
    oversized = pack.names.find(name => fileBytes(name) > 16384);
    sectionBytes = oversized ? null : pack.sectionBytes(current.files,current.pipeline);
  }
  function playable() {
    measureSection();
    return !oversized && !librariesBlocked() && sectionBytes <= 65536 && !stale() && preview.ready && !preview.pending && !preview.error && !uploadPending &&
      (opened?.playable ?? true) && pack.bytes(current.author).length <= 64 && !demo?.active;
  }
  function identify(files) {
    const id = catalog.identify(files['post.frag']);
    return looks.has(id) ? id : catalog.presets.find(look => same(look.files,files))?.id || '';
  }
  function draft() {return {...current,original:original || null};}
  function track(immediate = false) {
    if (dirty()) drafts.save(draft(),immediate);
    else drafts.reset();
  }
  function showProfiles() {
    const model = pipeline.model, id = profileId(model);
    $('#studio-profiles').hidden = !id;
    if (!id) return;
    const blocked = fastBlocked(model), busy = copying || uploadPending || opened?.playable === false || !!demo?.active;
    const help = {
      fast:tr('Simpler lighting and edges, without ambient occlusion or screen reflections.',
        'Eenvoudiger licht en randen, zonder omgevingsschaduw of schermreflecties.'),
      balanced:tr('Studio Look defaults for shadows, reflections, water, light shafts and edges.',
        'Standaardwaarden voor schaduw, reflecties, water, lichtbundels en randen.'),
      quality:tr('Longer reflections and finer shadows. For TAA, turn off MSAA and FSR in SafeHouse.',
        'Langere reflecties en fijnere schaduwen. Zet MSAA en FSR uit in SafeHouse voor TAA.'),
      custom:tr('Your own settings. Changing profile keeps your colours and GLSL. Undo with Ctrl / ⌘ + Z.',
        'Eigen instellingen. Wisselen behoudt je kleuren en GLSL. Ctrl / ⌘ + Z herstelt je waarden.')
    };
    const warning = tr('Choose Final image under Output before using Fast.',
      'Kies eerst Eindbeeld bij Uitvoer om Snel te gebruiken.');
    $('#profile-custom').hidden = id !== 'custom';
    const detail = blocked ? warning : help[id];
    if ($('#profile-help').textContent !== detail) $('#profile-help').textContent = detail;
    $('#profile-copy').disabled = busy;
    for (const name of profiles.keys()) {
      const button = $('#profile-'+name), unavailable = name === 'fast' && blocked;
      ui.pressed(button,id === name);
      button.disabled = busy || unavailable;
      button.title = unavailable ? warning : help[name];
    }
  }
  for (const id of profiles.keys()) $('#profile-'+id).onclick = () => {
    if (copying || uploadPending || opened?.playable === false || demo?.active || !current.pipeline) return;
    try {
      const next = withProfile(current.pipeline,id);
      if (next !== current.pipeline) updatePipeline(next,'');
    } catch (error) {notice(message(error),true);}
  };
  function status() {
    const changed = dirty(), notApplied = stale(), error = preview.lost ? preview.error : failure || preview.error;
    const valid = !notApplied && !error && !preview.pending;
    $('#slyn').disabled = uploadPending || copying || !!demo?.active;
    $('#mod').disabled = !playable();
    $('#open').disabled = uploadPending || !!demo?.active;
    $('#undo').disabled = !undo.length;
    $('#redo').disabled = !redo.length;
    $('#share').disabled = !looks.has(current.id) || !pipeline.look;
    $('#reset').disabled = !pipeline.look || (!current.id && !loaded);
    $('#revert').disabled = !notApplied || !lastGood || !!lastPipeline !== !!current.pipeline;
    $('#upgrade').hidden = !pipeline.supported;
    $('#upgrade').disabled = copying || uploadPending || opened?.playable === false;
    showProfiles();
    if ($('#pipe-examples')) $('#pipe-examples').disabled = $('#upgrade').disabled;
    libraries.bind(pipeline.model,copying || uploadPending,opened?.playable === false);
    assets.bind(pipeline.model,copying || uploadPending || !!demo?.active,opened?.playable === false);
    $('#upgrade').textContent = current.pipeline ? tr('Make v1 copy','V1-kopie maken') : tr('Make v2 copy','V2-kopie maken');
    $('#upgrade').title = opened?.playable === false ?
      tr('This project needs desktop Studio.','Dit project vereist de desktopversie van Studio.') :
      tr('Create a separate project without replacing this file.','Maak een apart project zonder dit bestand te vervangen.');
    $('#revert').title = tr('Restore shader files and passes from the last successful WebGL compile',
      'Herstel de shaderbestanden en stappen van de laatste geslaagde WebGL-compilatie');
    $('#indicator').classList.toggle('ok',valid);
    $('#dirty').textContent = changed ? tr('● Unsaved','● Niet opgeslagen') : '';
    $('#dirty').classList.toggle('changed',changed);
    $('#problems').hidden = !error;
    if (demo?.active) {
      // Keep Back to look available, but remove counters from the lost device.
      $('#experiments .demo-body').hidden = preview.lost;
      $('#format').hidden = preview.lost;
    }
    $('#stale').hidden = !preview.lost && (valid || !!demo?.active);
    $('#stale').textContent = preview.lost && demo?.active ?
      tr('WebGL interrupted · Return to project','WebGL onderbroken · Terug naar project') :
      preview.pending ? tr('Loading frame…','Beeld laden…') :
      preview.error || !lastGood ? tr('Preview unavailable · Details','Voorbeeld niet beschikbaar · Details') :
      tr('Last valid frame · View edits','Laatste geldige beeld · Bekijk code');
    const info = $('#messages');
    $('.diagnostic').classList.toggle('bad',!!error);
    const link = (button, at, label = '') => {
      button.hidden = !at?.file;
      if (button.hidden) return;
      button.textContent = label + [at.file,at.line,at.column].filter(Boolean).join(':');
      button.onclick = () => {
        if (at.file.startsWith('lib/') && pipeline.model?.libraries) libraries.open(at);
        else if (['pipeline.json','src/pipeline.json'].includes(at.file) && pipeline.model) {
          mobile(false);
          $('.pipe-source').open = true;
          $('#pipe-json').scrollIntoView({block:'nearest'});
        } else editor.jump(at);
      };
    };
    link($('#goto'),error);
    link($('#related'),error?.related,tr('First loop · ','Eerste lus · '));
    $('#loop').hidden = !!pipeline.model?.libraries || !!error?.related || !error || !/\b(loop|for)\b/i.test(error.en || error.message);
    const text = error ? message(error) :
      preview.pending ? tr('Loading frame…','Beeld laden…') :
      notApplied ? tr('Apply to refresh the preview. The previous shader is still visible.',
        'Kies Toepassen om het beeld te verversen. De vorige shader blijft zichtbaar.') :
        tr('Compiled in WebGL 2. Check OpenGL and Vulkan in Studio.',
           'Gecompileerd in WebGL 2. Controleer OpenGL en Vulkan in Studio.');
    $('#log').textContent = text;
    if (error && info.hidden) expand($('#diagnostics'),true);
    const reasons = [...(tr(opened?.reasons,opened?.reasonsNl) || [])];
    if (librariesBlocked()) reasons.push(tr(
      'Library mod export is unavailable. Save the .slyn and check the sources in a compatible Studio.',
      'Modexport met bibliotheken is hier niet beschikbaar. Bewaar de .slyn en controleer de broncode in een geschikte Studio-versie.'));
    const detail = tr('Mod section','Modsectie')+' · '+(sectionBytes?.toLocaleString(ui.language) || '–')+' B / 64 KiB';
    $('#size').title = detail;
    $('#usage').textContent = detail;
    $('#usage').hidden = sectionBytes === null || sectionBytes < 57344;
    if (sectionBytes > 65536) reasons.push(tr(
      'The encoded shader section exceeds 64 KiB. Shorten comments or escaped text. You can still save the project.',
      'De gecodeerde shadersectie is groter dan 64 KiB. Verkort opmerkingen of tekst met escapetekens. Je kunt het project nog bewaren.'));
    if (pack.bytes(current.author).length > 64) reasons.push(tr('Use up to 64 UTF-8 bytes for the mod author.',
      'Gebruik maximaal 64 UTF-8-bytes voor de maker van de mod.'));
    if (demo?.active) reasons.push(tr('WebGL experiment. Return to look to edit or export your project.',
      'WebGL-proef. Ga terug naar Stijl om je project te bewerken of te exporteren.'));
    $('#policy').textContent = reasons.join(' ');
    $('#policy').hidden = !reasons.length;
    $('#mod').title = playable() ? downloadName(false) : reasons[0] || text;
    $('#slyn').title = opened?.omissions.length ? tr('Save a new shader-only copy','Nieuwe kopie met alleen shaders opslaan') : downloadName(true);
    const project = preview.renderer?.stats().project;
    const warning = project?.warning ? message(project.warning) : '';
    $('#partial').hidden = !current.pipeline || !!demo?.active || !warning;
    $('#partial').textContent = warning;
    const debug = catalog.pipeline?.debug.find(item => item.id === project?.shown);
    const previewLabel = debug && debug.id !== 'final' ? local(debug) :
      lastPipeline ? tr('V2 · Colour','V2 · Kleur') :
        local(looks.get(lastLook) || {en:'Custom shader',nl:'Eigen shader'});
    preview.setTitle(demo?.title || previewLabel);
  }
  function apply() {
    clearTimeout(timer);
    // A lost context cannot compile. Retry only an actual apply request,
    // never a later manual edit or a previously rejected shader.
    deferredApply = preview.lost;
    if (deferredApply) {status();return;}
    try {
      measureSection();
      if (oversized) throw {
        en:'Limit of 16 KiB per UTF-8 file including the optional BOM',
        nl:'Maximaal 16 KiB per UTF-8-bestand inclusief de eventuele BOM',
        file:oversized,line:1
      };
      if (pipeline.model?.libraries && !window.studioPreview?.supportsLibraries) {
        window.studioLibraries?.prepare(current.files,pipeline.model);
        throw {
          en:'Previewing libraries requires an updated compiler. You can still edit and save this project.',
          nl:'Het voorbeeld met bibliotheken vereist een bijgewerkte compiler. Je kunt dit project wel bewerken en opslaan.'
        };
      }
      preview.run(current.files,pipeline.model,current.images);
      lastGood = current.files;
      lastImages = current.images;
      lastLook = current.id;
      lastPipeline = current.pipeline;
      failure = null;
    } catch (error) {failure = error;}
    status();
  }
  function schedule(automatic) {
    clearTimeout(timer);
    deferredApply = false;
    failure = null;
    status();
    if (automatic || $('#live').checked) timer = setTimeout(apply,automatic ? 75 : 380);
  }
  function record(next, group = '') {
    const now = performance.now();
    if (!group || !lastEvent || lastEvent.name !== group || now-lastEvent.at > 600) {
      undo.push(current);
      if (undo.length > 100) undo.shift();
      if (!sameImages(current.images,next.images)) {
        const seen = new Set();
        let bytes = 0;
        for (let n=undo.length-1;n>=0;n--) {
          for (const data of Object.values(undo[n].images)) if (!seen.has(data)) {
            seen.add(data);
            bytes += data.length;
          }
          if (bytes>8*1024*1024) {undo.splice(0,n+1);break;}
        }
      }
    }
    lastEvent = group ? {name:group,at:now} : null;
    redo.length = 0;
    current = next;
    revision++;
    track();
  }
  function sourceChanged(name, value) {
    if (current.files[name].includes('\r\n') && !/(^|[^\r])\n/.test(current.files[name])) value = value.replace(/\n/g,'\r\n');
    const files = {...current.files,[name]:value};
    record({...current,files,id:identify(files)},'code-'+name);
    controls();
    schedule(false);
  }
  function setIntensity(value, group = 'strength') {
    if (current.intensity === value) return;
    record({...current,intensity:value},group);
    strength.value = Math.round(value*100);
    $('#amount').textContent = strength.value+'%';
    preview.strength(value);
    status();
  }
  function setParameter(id, value, group = id) {
    try {
      const fragment = current.files['post.frag'];
      if (catalog.read(fragment)[id] === value) return;
      const files = {...current.files,'post.frag':catalog.set(fragment,id,value)};
      record({...current,files},group);
      if (editor.active === 'post.frag') editor.select();
      controls();
      schedule(true);
    } catch (error) {controls();notice(message(error),true);}
  }
  function buildInspector() {
    const root = $('#parameters');
    root.replaceChildren();
    fields.clear();
    for (const p of catalog.params) {
      const {id,min,max,step} = p;
      const help = local(p.help);
      const label = local(p) + (p.unit ? ' ('+p.unit+')' : '');
      const title = node('label',label,{for:id,title:help});
      const slider = node('input',null,{id,type:'range',min,max,step,title:help});
      const number = node('input',null,{id:id+'-value',type:'number',min,max,step,'aria-label':label,title:help});
      const reset = $('#reset-strength').cloneNode(true);
      reset.id = 'reset-'+id;
      delete reset.dataset.tip;
      tip(reset,tr('Reset ','Herstel ')+local(p));
      const row = node('div',null,{class:'setting','data-parameter':id});
      row.append(title,slider,number,reset);
      root.append(row);
      fields.set(id,{slider,number,reset,row});
      slider.oninput = () => setParameter(id,+slider.value);
      number.onchange = () => {
        if (number.value && number.validity.valid) setParameter(id,+number.value,'');
        else {
          notice(label+' · '+min+' – '+max+tr(' in steps of ',' met stappen van ')+step,true);
          controls();
        }
      };
      number.onkeydown = e => {if (e.key === 'Enter') number.blur();};
      reset.onclick = () => setParameter(id,looks.get(current.id).defaults[id],'');
    }
  }
  function controls(reset = false) {
    pipeline.sync(current.pipeline,reset);
    renderView($('#workspace').classList.contains('coding'));
    $('#open-film').hidden = current.id !== 'cinematic' || current.pipeline === filmExample;
    const look = looks.get(current.id), read = catalog.read(current.files['post.frag']);
    preset.value = current.id || 'edit';
    preset.disabled = !pipeline.look;
    $('#parameters').hidden = !pipeline.look;
    $('#description').textContent = look ? local(look.description) :
      tr('Custom GLSL. Typed controls require valid @sf bindings in post.frag.',
        'Eigen GLSL. De regelaars vereisen geldige @sf-koppelingen in post.frag.');
    if (!pipeline.look) $('#description').textContent = tr(
      'The GLSL look is off. Enable it under Passes to use these controls.',
      'De GLSL-stijl staat uit. Zet die aan bij Stappen om de regelaars te gebruiken.');
    let missing = false;
    for (const [id,{row,slider,number,reset}] of fields) {
      const enabled = Object.hasOwn(read,id);
      const known = Object.hasOwn(look?.defaults || {},id);
      row.hidden = !enabled && !known;
      missing ||= known && !enabled;
      row.classList.toggle('unbound',!enabled);
      slider.disabled = number.disabled = !enabled;
      reset.disabled = !enabled || !known;
      if (enabled) slider.value = read[id];
      number.value = enabled ? read[id] : '';
      slider.setAttribute('aria-valuetext',enabled ? String(read[id]) : tr('Disconnected','Losgekoppeld'));
    }
    $('#unbound').hidden = !missing || !pipeline.look;
    $('#unbound').textContent = tr('A highlighted control is disconnected. Restore its @sf line in post.frag or undo the edit. Your source is preserved.',
      'Een gemarkeerde regelaar is losgekoppeld. Herstel de @sf-regel in post.frag of maak de wijziging ongedaan. Je broncode blijft behouden.');
    strength.value = Math.round(current.intensity*100);
    $('#amount').textContent = strength.value+'%';
  }
  function sync(reset = false) {
    author.value = current.author;
    controls(reset);
    editor.select(reset ? 'post.frag' : editor.active,reset);
    preview.strength(current.intensity);
    apply();
  }
  function historyStep(from,to) {
    if (!from.length) return;
    assets.reset();
    lastEvent = null;
    to.push(current);
    current = from.pop();
    revision++;
    track();
    sync();
  }
  $('#undo').onclick = () => historyStep(undo,redo);
  $('#redo').onclick = () => historyStep(redo,undo);
  author.oninput = () => {
    record({...current,author:author.value},'author');
    status();
  };
  strength.oninput = () => setIntensity(+strength.value/100);
  $('#reset-strength').onclick = () => setIntensity(looks.get(current.id)?.intensity ?? loaded?.intensity ?? 1,'');
  $('#toggle').onclick = () => expand($('#toggle'),$('#inspector').hidden);
  $('#diagnostics').onclick = () => expand($('#diagnostics'),$('#messages').hidden);
  $('#stale').onclick = () => {
    if (demo?.active) demo.exit();
    mobile(true);
    expand($('#diagnostics'),true);
    $('#diagnostics').focus();
    $('#messages').scrollIntoView({block:'nearest'});
  };
  $('#apply').onclick = apply;
  $('#live').onchange = () => {
    if ($('#live').checked && stale()) apply();
    else clearTimeout(timer);
  };
  $('#revert').onclick = () => {
    if (!lastGood) return;
    record({...current,id:lastLook,files:lastGood,pipeline:lastPipeline,images:lastImages});
    sync();
  };
  function fromLook(look, link = false) {
    const files = {...look.files};
    let intensity = look.intensity;
    if (link) {
      const amount = query.get('strength');
      if (/^(?:100|[1-9]?[05])$/.test(amount)) intensity = Number(amount)/100;
      for (const p of catalog.params) {
        const input = query.get(p.id);
        // A hand-edited @sf literal can be more precise than a slider step.
        if (!Object.hasOwn(look.defaults,p.id) || !/^-?\d{1,4}(?:\.\d{1,8})?$/.test(input)) continue;
        const value = Number(input);
        if (value < p.min || value > p.max) continue;
        files['post.frag'] = catalog.set(files['post.frag'],p.id,value);
      }
    }
    return {files,id:look.id,intensity,author:current?.author || 'SlyForge user',pipeline:current?.pipeline ?? null,
      images:current?.images || {}};
  }
  function askReplace() {
    return !dirty() || confirm(tr('Replace this work?', 'Dit werk vervangen?'),
      tr('This changes all three shader files. Save your .slyn first to keep the current version.',
         'Dit wijzigt de drie shaderbestanden. Bewaar eerst je .slyn om deze versie te behouden.'),
      tr('Replace','Vervangen'));
  }
  async function choose(id) {
    preset.value = current.id || 'edit';
    const look = looks.get(id);
    if ((!look && !loaded) || !(await askReplace())) return;
    const next = look ? fromLook(look) : {...loaded,author:current.author,pipeline:current.pipeline,images:current.images};
    try {next.files = window.studioModules.restyle(current.files,pipeline.model,next.files);}
    catch (error) {notice(message(error),true);return;}
    if (same(current.files,next.files) && current.intensity === next.intensity) {apply();return;}
    record(next);
    sync(true);
  }
  preset.onchange = () => choose(preset.value);
  // Match desktop reset. Replacing a preset is a separate, explicit action.
  $('#reset').onclick = () => {
    const look = looks.get(current.id);
    const intensity = look?.intensity ?? loaded?.intensity;
    if (intensity == null || !pipeline.look) return;
    let fragment = current.files['post.frag'];
    if (look) {
      const bound = catalog.read(fragment);
      for (const [id,value] of Object.entries(look.defaults)) {
        if (Object.hasOwn(bound,id) && bound[id] !== value)
          fragment = catalog.set(fragment,id,value);
      }
    }
    if (fragment === current.files['post.frag'] && intensity === current.intensity) return;
    record({...current,intensity,files:{...current.files,'post.frag':fragment}});
    sync();
  };
  $('#share').onclick = async () => {
    if (!looks.has(current.id)) return;
    const url = new URL(location.href);
    url.search = url.hash = '';
    url.searchParams.set('preset',current.id);
    url.searchParams.set('strength',Math.round(current.intensity*100));
    const example = current.id === 'luna-notte' && current.pipeline === quayExample &&
      same(current.files,looks.get('luna-notte').files);
    const cinematic = current.id === 'cinematic' && current.pipeline === filmExample &&
      same(current.files,looks.get('cinematic').files);
    const profile = profileId(pipeline.model);
    const studio = current.id === 'balanced' && profiles.has(profile) &&
      current.pipeline === withProfile(studioExample,profile) && same(current.files,looks.get('balanced').files);
    if (studio || example || cinematic) url.searchParams.set('sample',studio ? 'studio-v2' : cinematic ? 'film-v2' : 'quay-v2');
    if (studio && profile !== 'balanced') url.searchParams.set('profile',profile);
    url.searchParams.set('lang',ui.language);
    const values = catalog.read(current.files['post.frag']);
    const defaults = looks.get(current.id).defaults;
    for (const {id} of catalog.params) {
      if (Object.hasOwn(defaults,id) && Number.isFinite(values[id]) && values[id] !== defaults[id])
        url.searchParams.set(id,values[id].toFixed(8).replace(/0+$/, '').replace(/\.$/, ''));
    }
    if (location.protocol === 'file:') {
      notice(tr('Share a .slyn from the offline kit. Link sharing needs the hosted editor.',
        'Deel een .slyn vanuit de offline kit. Een koppeling delen kan in de online editor.'));
      return;
    }
    if (!await confirm(tr('Share look settings','Stijlinstellingen delen'),
      studio ? tr('Share Studio Look v2 with the current profile and intensity. Your local image and author stay private.',
        'Deel Studio Look v2 met je huidige profiel en sterkte. Je lokale beeld en naam blijven privé.') :
      cinematic ? tr('Share the Cinematic v2 example and intensity. Your local image, mesh setup and author stay private.',
        'Deel het Filmisch v2-voorbeeld met je sterkte. Je lokale beeld, meshinrichting en naam blijven privé.') :
      example ? tr('This link opens the Luna Notte v2 quay example and your intensity. Your local image and author stay private.',
        'Deze link opent het v2-kadevoorbeeld van Luna Notte met je sterkte. Je lokale beeld en naam blijven privé.') :
      tr('The link carries only v1 look settings. Save a .slyn to share your code and v2 passes. Your image and author stay private.',
        'De koppeling bevat enkel de v1-stijl. Deel een .slyn voor je code en v2-stappen. Je beeld en naam blijven privé.'),
      tr('Copy link','Kopieer koppeling'),[],url.href)) return;
    try {
      await navigator.clipboard.writeText(url.href);
      notice(tr('Link copied.','Koppeling gekopieerd.'));
    } catch {
      await confirm(tr('Copy manually','Handmatig kopiëren'),
        tr('Select the link and press Ctrl / ⌘ + C.', 'Selecteer de koppeling en druk op Ctrl / ⌘ + C.'),
        tr('Done','Klaar'),[],url.href);
    }
  };
  function validDraft(entry) {
    return entry && typeof entry.author === 'string' && !/[\n\r]/.test(entry.author) &&
      Number.isFinite(entry.intensity) && entry.intensity >= 0 && entry.intensity <= 1 &&
      Number.isInteger(entry.intensity*1000) && Math.round(entry.intensity*1000)%50 === 0 &&
      (entry.pipeline == null || typeof entry.pipeline === 'string') &&
      pack.names.every(key => typeof entry.files?.[key] === 'string') &&
      (entry.original === null || entry.original instanceof Blob);
  }
  function loadProject(parsed,source,entry = null,key = '') {
    const next = entry || parsed;
    if (entry && (!!entry.pipeline !== !!parsed?.pipeline)) throw {
      en:'The draft and the original have different versions. Open the saved file.',
      nl:'Het concept en het origineel hebben verschillende versies. Open het opgeslagen bestand.'
    };
    if (next.pipeline) pack.parsePipeline(next.pipeline);
    const images = next.images ?? parsed?.images ?? {};
    pack.validateImages(images,!!next.pipeline);
    const files = Object.fromEntries(pack.names.map(file => [file,next.files[file]]));
    loaded = parsed ? {files:parsed.files,id:identify(parsed.files),author:parsed.author,
      intensity:parsed.intensity,pipeline:parsed.pipeline} : null;
    current = {files,images,id:identify(files),author:next.author,intensity:next.intensity,pipeline:next.pipeline ?? null};
    baseline = entry ? null : current;
    opened = parsed;
    original = source;
    assets.reset();
    lastEvent = lastGood = lastPipeline = lastImages = null;
    preview.clear();
    undo.length = redo.length = 0;
    revision++;
    if (entry) drafts.resume(key); else drafts.reset();
    sync(true);
    mobile(!current.pipeline && !matchMedia('(max-width:860px)').matches);
  }
  async function importProject(blob, key, example = false) {
    const n = ++request;
    const before = revision;
    uploadPending = true;
    status();
    try {
      const entry = key ? await drafts.read(key) : null;
      if (key && !validDraft(entry)) throw {
        en:'This local draft cannot be read. Open a saved .slyn instead.',
        nl:'Dit lokale concept is onleesbaar. Open een bewaarde .slyn.'
      };
      let source = key ? entry.original : blob;
      if (example === 'laguna') {
        // A fixed bundled example follows the same archive checks and
        // in-flight edit guard as a file chosen from the local disk.
        const unavailable = {
          en:'Download Laguna.slyn from the guide and choose Open project.',
          nl:'Download Laguna.slyn in de handleiding en kies Project openen.'
        };
        if (!/^https?:$/.test(location.protocol)) throw unavailable;
        try {
          const reply = await fetch('./Laguna.slyn',{mode:'same-origin',credentials:'omit',redirect:'error'});
          if (!reply.ok || Number(reply.headers.get('content-length')) > 1048576) throw unavailable;
          source = await reply.blob();
          if (!source.size || source.size > 1048576) throw unavailable;
        } catch {throw unavailable;}
      }
      const parsed = source ? await pack.open(source) : null;
      if (n !== request) return;
      if (before !== revision) {
        notice(tr('Your work changed while opening. Try again after saving.', 'Je werk is intussen gewijzigd. Bewaar het en open opnieuw.'),true);
        return;
      }
      if (!(await askReplace())) return;
      if (n !== request || before !== revision) return;
      loadProject(parsed,source,entry,key);
      if (example) return;
      notice(entry ? tr('Local draft recovered.','Lokaal concept hersteld.') :
        tr('Project opened locally. Only shaders and their settings are previewed.',
          'Project lokaal geopend. Het voorbeeld gebruikt alleen shaders en hun instellingen.'));
    } catch (error) {
      if (n === request) notice(message(error) || tr('Cannot open this project.','Project kan niet worden geopend.'),true);
    } finally {
      if (n === request) {uploadPending = false;status();}
    }
  }
  $('#restore').onclick = () => importProject(null,$('#drafts').value);
  $('#open').onclick = () => $('#project').click();
  $('#project').onchange = e => {
    const blob = e.target.files[0];
    e.target.value = '';
    if (blob) importProject(blob);
  };
  function downloadName(projectOnly,shaderOnly = false) {
    if (opened?.projectName === 'Laguna' && !shaderOnly)
      return projectOnly ? 'Laguna.slyn' : 'Laguna.sly3mod';
    if (!projectOnly) return 'shader-engine.sly3mod';
    if (shaderOnly) return 'Studio Look - GLSL.slyn';
    return current.pipeline ? 'Studio Look - v2.slyn' : 'Studio Look.slyn';
  }
  function download(file,name) {
    const a = node('a',null,{download:name,href:URL.createObjectURL(file)});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href),60000);
  }
  $('#upgrade').onclick = () => copyProject();
  $('#profile-copy').onclick = () => {
    const id = profileId(pipeline.model);
    if (id) copyProject(null,null,id);
  };
  async function copyProject(example = null,libraryMode = null,profile = '') {
    if (copying || uploadPending || opened?.playable === false || !pipeline.supported || demo?.active) return;
    const previous = revision, downgrade = libraryMode === null && !example && !profile && !!current.pipeline;
    if (downgrade && Object.keys(current.images).length) {
      notice(tr('Keep this v2 project or remove sky and water images before making a v1 copy.',
        'Bewaar dit v2-project of verwijder eerst de afbeeldingen voor lucht en water voor je een v1-kopie maakt.'),true);
      return;
    }
    if (downgrade && pipeline.model.lut) {
      notice(tr('A v1 copy would lose the 3D LUT. Remove it in the grade pass first.',
        'Een v1-kopie zou de 3D-LUT verliezen. Verwijder die eerst bij kleurcorrectie.'),true);
      return;
    }
    if (downgrade && Object.hasOwn(pipeline.model,'points')) {
      notice(tr('A v1 copy would lose the point lights. In Local lights, open Point lights and explicitly remove the list first.',
        'Een v1-kopie zou je puntlichten verliezen. Ga naar Lokale lichten en verwijder de lijst eerst zelf via Puntlichten.'),true);
      return;
    }
    const approved = profile ? await confirm(
      tr('Copy this v2 project?', 'Dit v2-project kopiëren?'),
      tr('Download and open a separate project with your current code and effect settings. The original file stays intact. Nothing is installed.',
        'Download en open een apart project met je huidige code en effecten. Het originele bestand blijft intact. Er wordt niets geïnstalleerd.'),
      tr('Download and open copy','Kopie downloaden en openen')) : libraryMode !== null ? await confirm(
      libraryMode ? tr('Enable project libraries?', 'Projectbibliotheken aanzetten?') :
        tr('Copy without libraries?', 'Kopie zonder bibliotheken?'),
      libraryMode ? tr(
        'Use local GLSL helpers, fixed arrays and bounded loops in a new v2 copy. Older v2 editors and game versions cannot read this project.',
        'Gebruik lokale GLSL-code, vaste tabellen en begrensde lussen in een nieuwe v2-kopie. Eerdere v2-editors en spelversies kunnen dit project niet lezen.') :
        tr('All library files will be removed in the copy. First remove #include lines and make sure the three GLSL files work independently.',
          'De kopie laat alle bibliotheken weg. Verwijder eerst de #include-regels en zorg dat de drie GLSL-bestanden zelfstandig werken.'),
      tr('Download and open copy','Kopie downloaden en openen'),libraryMode ? [] : Object.keys(pipeline.model.libraries)) :
      await confirm(
      example ? local(example) : downgrade ? tr('Make a v1 copy?', 'Een v1-kopie maken?') : tr('Make a v2 copy?', 'Een v2-kopie maken?'),
      example ? tr(
        'Use the template in a separate v2 project? Only the pass list and the listed values change. Your technique, GLSL and other settings stay the same.',
        'Dit sjabloon in een apart v2-project gebruiken? Alleen de stappen en vermelde waarden veranderen. Je techniek, GLSL en andere instellingen blijven behouden.') :
        downgrade ? tr(
        'The new project keeps the three portable GLSL sources, author and intensity. It drops src/pipeline.json, the pass order, lighting and debug choices. Keep your v2 project for those settings.',
        'Het nieuwe project bewaart de drie draagbare GLSL-bronnen, maker en sterkte. Het laat src/pipeline.json, de volgorde, belichting en diagnosekeuzes weg. Bewaar daarvoor je v2-project.') :
        tr('This adds src/pipeline.json to a new project for passes, local lights and multiscale glow. It requires a v2 host. Your original stays intact.',
          'Dit voegt src/pipeline.json toe aan een nieuw project met stappen, lokale lichten en meerlagige gloed. V2 vereist een geschikte spelversie. Je origineel blijft intact.'),
      tr('Download and open copy','Kopie downloaden en openen'),example ? Object.entries(example.params).map(([id,value]) => {
        const param = catalog.pipeline.params.find(p => p.id === id);
        const choice = param.choices?.find(o => o.id === value);
        return local(param)+' · '+(choice ? local(choice) : String(value));
      }) : Object.keys(pipeline.model?.libraries || {}));
    if (!approved || previous !== revision) return;
    uploadPending = true;
    status();
    try {
      if (downgrade || libraryMode === false) window.studioPreview.prepare(current.files);
      const options = {pipeline:downgrade ? null : pipeline.defaults(),currentPipeline:current.pipeline,images:current.images};
      if (profile) {
        options.pipeline = current.pipeline;
        options.newProject = true;
      } else if (libraryMode !== null) {
        const next = pack.parsePipeline(current.pipeline);
        if (libraryMode) next.libraries = {};
        else delete next.libraries;
        options.pipeline = ui.pipelineText(next,current.pipeline);
        options.newProject = true;
      } else if (example) {
        const next = pack.parsePipeline(current.pipeline);
        next.passes = [...example.passes];
        Object.assign(next.params,example.params);
        options.pipeline = ui.pipelineText(next,current.pipeline);
        options.newProject = true;
      }
      const file = pack.generate(current.files,current.author,current.intensity,true,opened?.context,options);
      const copy = await pack.open(file);
      if (revision !== previous) return;
      if (dirty() && !await drafts.detach(draft())) {
        notice(tr('Save your current .slyn first. Local draft storage is unavailable.',
          'Bewaar eerst de huidige .slyn. Een lokaal concept opslaan lukt niet.'),true);
        return;
      }
      if (revision !== previous) return;
      const name = profile ? 'Studio Look - v2 '+profile+'.slyn' :
        libraryMode ? 'Studio Look - v2 GLSL.slyn' : example ? 'Studio Look - '+example.id+'.slyn' :
        downgrade ? 'Studio Look - v1.slyn' : 'Studio Look - v2.slyn';
      download(file,name);
      loadProject(copy,file);
      notice(tr('New copy opened · ','Nieuwe kopie geopend · ')+name);
      if (libraryMode) libraries.open();
    } catch (error) {notice(message(error),true);}
    finally {uploadPending = false;status();}
  }
  async function save(projectOnly) {
    if (demo?.active || uploadPending || copying || (!projectOnly && !playable())) return;
    const shaderOnly = !!opened?.omissions.length;
    try {
      copying = true;
      status();
      if (shaderOnly) {
        const kept = current.pipeline ?
          tr('The new project keeps your shaders, src/pipeline.json, sky and water images, author and intensity.',
            'Het nieuwe project bewaart je shaders, src/pipeline.json, lucht- en waterafbeeldingen, maker en sterkte.') :
          tr('The new project keeps the three shaders, author and intensity.',
            'Het nieuwe project bewaart de drie shaders, maker en sterkte.');
        if (!await confirm(tr('Save a new shader-only copy?', 'Nieuwe kopie met alleen shaders bewaren?'),
          kept + tr(' The following entries are replaced or omitted. Keep your original.',
            ' De volgende bestanden worden vervangen of weggelaten. Bewaar je origineel.'),
          tr('Save new copy','Nieuwe kopie bewaren'),opened.omissions)) return;
      }
      if (current.pipeline && !projectOnly) {
        const note = pipeline.model.libraries ?
          tr('This slyforge.shaders.2 package needs project library support. Earlier v2 readers cannot load it.',
            'Dit slyforge.shaders.2-pakket vereist ondersteuning voor projectbibliotheken. Eerdere v2-versies kunnen het niet laden.') :
          tr('This package contains only slyforge.shaders.2. Older versions cannot load it.',
            'Dit pakket bevat alleen slyforge.shaders.2. Oudere versies kunnen het niet laden.');
        if (!await confirm(tr('V2 host required','V2-spelversie vereist'),
          note+(Object.keys(current.images).length ? tr(
            ' This mod includes your project images and requires slyforge.images.1 support.',
            ' Je projectafbeeldingen gaan mee in deze mod. Het spel moet slyforge.images.1 ondersteunen.') : '')+
          (pipeline.model.lut ? tr(' Your game needs a v2 host with 3D LUT support.',
            ' Je spel heeft een v2-host met ondersteuning voor 3D-LUT’s nodig.') : '')+(pipeline.model.points ? tr(' Point lights require a host with point light support.',
            ' Puntlichten vereisen een spelversie die dit ondersteunt.') : '')+tr(' Test in Studio with F5 to check native passes and back up your installed shader-engine before importing.',
            ' Test de spelstappen met F5 in Studio en bewaar je huidige shader-engine vóór de import.'),
          tr('Get v2 mod','V2-mod downloaden'))) return;
      }
      if (!projectOnly && !playable()) return;
      const file = pack.generate(current.files,current.author,current.intensity,projectOnly,opened?.context,
        {shaderOnly,pipeline:current.pipeline,images:current.images});
      // Adding the first module enables libraries and forks the opened project.
      // Keep that new GUID for later saves without resetting the undo history.
      if (projectOnly && !shaderOnly && current.pipeline && opened?.pipeline &&
          !!pipeline.model.libraries !== !!pack.parsePipeline(opened.pipeline).libraries) {
        const before = revision;
        const fork = await pack.open(file);
        if (before !== revision) return;
        opened = fork;
        original = file;
      }
      const name = downloadName(projectOnly,shaderOnly);
      download(file,name);
      let backup = '';
      if (projectOnly && !shaderOnly && dirty()) {
        // A browser download can still be cancelled. Keep a recoverable
        // checkpoint and never clear a newer edit while IndexedDB is busy.
        const before = revision;
        const kept = await drafts.detach(draft());
        if (before !== revision) return;
        if (kept) {
          baseline = current;
          backup = tr(' · Local draft retained.', ' · Lokaal concept bewaard.');
        } else {
          backup = tr(' · Check the file before leaving. Local drafts unavailable.',
            ' · Controleer je bestand voor je sluit. Lokale opslag lukt niet.');
        }
      }
      notice(tr('Download requested · ','Download aangevraagd · ')+name + backup + (!projectOnly ?
        tr(' · Back up the current shader-engine before importing.',' · Bewaar de huidige shader-engine vóór de import.') : ''));
    } catch (error) {notice(message(error),true);}
    finally {copying = false;status();}
  }
  $('#slyn').onclick = () => save(true);
  $('#mod').onclick = () => save(false);
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || !(e.ctrlKey || e.metaKey) || $('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (demo?.active) {
      if (key === 's') {e.preventDefault();demo.save();}
      if (key === 'z' || key === 'y') {e.preventDefault();if (!preview.lost) demo.step(key === 'z' && !e.shiftKey);}
      return;
    }
    if (key === 'enter') {e.preventDefault();apply();}
    if (key === 's') {e.preventDefault();save(true);}
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      $(key === 'y' || e.shiftKey ? '#redo' : '#undo').click();
    }
  });
  window.addEventListener('beforeunload',event => {
    if (dirty()) track(true);
    if (dirty() || libraries.dirty || window.studioPoints?.dirty) {event.preventDefault();event.returnValue = '';}
  });
  document.addEventListener('visibilitychange',() => {
    if (document.hidden && dirty()) track(true);
  });
  function translate(lang) {
    languageUI(lang);
    for (const id of ['film-example','studio-example','open-film','open-studio']) {
      const anchor = document.getElementById(id);
      const url = new URL(anchor.href);
      url.searchParams.set('lang',lang);
      anchor.href = url.href;
    }
    const custom = new Option(tr('Custom shader','Eigen shader'),'edit');
    custom.hidden = true;
    preset.replaceChildren(...catalog.presets.map(preset => new Option(local(preset),preset.id)),custom);
    buildInspector();
    controls();
    editor.paint();
    preview.show();
    demo?.translate();
    status();
    drafts.list();
  }
  for (const button of $$('[data-language]')) button.onclick = () => translate(button.dataset.language);
  const initial = query.get('preset');
  const first = looks.get(initial === 'plain' ? 'bypass' : initial) || looks.get('luna-notte');
  current = baseline = fromLook(first,true);
  const filmLink = initial === 'cinematic' && query.get('sample') === 'film-v2';
  const studioLink = initial === 'balanced' && query.get('sample') === 'studio-v2';
  if ((filmLink || studioLink) && !/^(?:100|[1-9]?[05])$/.test(query.get('strength')))
    current.intensity = (studioLink ? catalog.studioLook : catalog.cinematic).intensity;
  translate(ui.language);
  sync(true);
  if (window.studioExperiments) demo = window.studioExperiments(preview,status);
  if (query.get('sample') === 'laguna') {
    importProject(null,undefined,'laguna');
  } else if (studioLink || filmLink || (initial === 'luna-notte' && query.get('sample') === 'quay-v2')) {
    try {
      const text = studioLink ? withProfile(studioExample,query.get('profile')) : filmLink ? filmExample : quayExample;
      const sample = pack.generate(current.files,current.author,current.intensity,true,undefined,{pipeline:text});
      importProject(sample,undefined,true);
    } catch (error) {notice(message(error),true);}
  }
})();
