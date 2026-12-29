// Standalone, reversible WebGL experiments. The portable shader buffers and permissions
// are untouched. No synthetic lamp data is attached to a photograph or a mod.
(() => {
  'use strict';
  const {$,tr,node,tip,message,notice,expand,mobile} = window.studioUI;
  const graph = window.studioCatalog?.graph;
  const lightDefaults = {capacity:64,count:64,ninth:true,last:true,overlap:false};
  const bloomDefaults = Object.fromEntries(Object.entries(graph?.parameters || {}).map(([name,p]) => [name,p.default]));
  const captions = {
    original:['Source','Bronbeeld'],threshold:['Highlights','Lichtpunten'],
    downsample:['Half size','Halve grootte'],quarter:['Quarter size','Kwartgrootte'],
    x2:['Horizontal · ½','Horizontaal · ½'],blur:['Vertical · ½','Verticaal · ½'],
    x4:['Horizontal · ¼','Horizontaal · ¼'],wide:['Vertical · ¼','Verticaal · ¼'],
    upsample:['Combined glow','Samengevoegde gloed'],final:['Composite','Eindbeeld'],
    occupancy:['Tile occupancy','Bezetting per tegel']
  };
  const names = {
    threshold:['Threshold','Drempel'],knee:['Soft knee','Overgang'],
    radius:['Radius (px)','Straal (px)'],amount:['Bloom','Gloed'],
    intensity:['Intensity (%)','Sterkte (%)'],count:['Sources','Bronnen']
  };
  const statsLabels = {
    requested:['Capacity','Capaciteit'],eligible:['Eligible','Geschikt'],submitted:['Submitted','Doorgestuurd'],
    culled:['Culled','Buiten beeld'],shaded:['Shaded','Belicht'],overflow:['Over budget','Boven limiet'],
    shadowed:['Shadowed','Met schaduw'],radius:['Radius (cm)','Straal (cm)'],
    maxOccupancy:['Peak per tile','Piek per tegel'],occupiedTiles:['Active tiles','Actieve tegels']
  };
  const buffers = mode => mode === 'lights' ? ['original','final','occupancy'] :
    ['original',...(graph?.passes || []).map(p => p.id)];
  const validate = config => {
    const exact = (obj,keys) => obj && !Array.isArray(obj) && typeof obj === 'object' &&
      Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k));
    const valid = (value,bounds) => Number.isFinite(value) && value >= bounds.min && value <= bounds.max &&
      Math.abs((value-bounds.min)/bounds.step - Math.round((value-bounds.min)/bounds.step)) < 1e-6;
    if (!exact(config,['profile','version','mode','parameters','intensity','buffer']) ||
        config.profile !== 'slyforge.lab.preview' || config.version !== 1 ||
        !['bloom','lights'].includes(config.mode) || !buffers(config.mode).includes(config.buffer) ||
        !valid(config.intensity,{min:0,max:100,step:5})) return false;
    const values = config.parameters;
    if (config.mode === 'lights') return exact(values,Object.keys(lightDefaults)) &&
      [8,16,32,64].includes(values.capacity) && valid(values.count,{min:0,max:65,step:1}) &&
      ['ninth','last','overlap'].every(key => typeof values[key] === 'boolean');
    return !!graph && exact(values,Object.keys(bloomDefaults)) &&
      Object.entries(graph.parameters).every(([key,p]) => valid(values[key],p));
  };

  window.studioExperiments = function(preview,state) {
    const renderer = preview.renderer;
    const area = $('#workspace'), pane = $('#experiments');
    if (!renderer || !window.studioPasses) return null;
    const mode = node('select',null,{id:'mode'});
    $('#preview-title').replaceWith(mode);
    area.append(pane);
    pane.className = 'pane experiment';
    pane.hidden = true;
    const models = {};
    for (const id of ['bloom','lights']) models[id] = {
      profile:'slyforge.lab.preview',version:1,mode:id,
      parameters:{...(id === 'bloom' ? bloomDefaults : lightDefaults)},intensity:100,buffer:'final'
    };
    let active = 'look', undo = [], redo = [], lastEdit, version = 0;
    let splitBeforeLights = '42', frameBeforeLights = 'quay';
    const split = $('#split'), frame = $('#frame');
    const plane = new Option('','test-plane');
    plane.hidden = true;
    frame.append(plane);
    const fields = new Map(), current = () => models[active];
    function label() {
      if (active === 'look') return '';
      return active === 'lights' && current().buffer === 'final' ? tr('Synthetic lights','Synthetische lampen') :
        tr(...captions[current().buffer]);
    }
    function available() {
      const stats = renderer.stats();
      return !!graph && !!stats.bloomAvailable;
    }
    function selectOptions() {
      const choices = [
        new Option(tr('WebGL 2 · Colour','WebGL 2 · Kleur'),'look'),
        new Option(tr('WebGL 2 · Bloom','WebGL 2 · Gloed'),'bloom'),
        new Option(tr('WebGL 2 · Light test','WebGL 2 · Lichtproef'),'lights')
      ];
      choices[1].disabled = !available();
      mode.replaceChildren(...choices);
      mode.value = active;
      plane.textContent = tr('Plane · 16 × 9 m','Vlak · 16 × 9 m');
      tip(mode,tr('Preview source and experiments','Voorbeeld en proeven'));
      if (!available()) mode.title += tr(' · Bloom needs filtered RGBA16F targets.', ' · Gloed vereist gefilterde RGBA16F-doelen.');
    }
    function statsView() {
      const stats = renderer.stats();
      if (active === 'look' || !$('#diagnosis')) return;
      $('#format').textContent = stats.format;
      if (active === 'bloom') {
        const pass = graph.passes.find(p => p.id === current().buffer);
        const description = pass ? pass.inputs.map(id => id === graph.source ? tr('Source','Bronbeeld') :
          tr(...captions[id])).join(' + ')+' → '+tr(...captions[pass.id]) :
          tr('Original SDR colour','Origineel SDR-kleurbeeld');
        const size = pass ? Math.ceil(stats.width*pass.scale)+' × '+Math.ceil(stats.height*pass.scale) :
          stats.width+' × '+stats.height;
        $('#diagnosis').textContent = description+' · '+size;
        return;
      }
      const result = node('dl',null,{class:'light-grid'});
      for (const [key,text] of Object.entries(statsLabels)) {
        const item = node('div',null);
        item.append(node('dt',tr(...text)),node('dd',stats[key] ?? '–',{'data-stat':key}));
        if (key === 'overflow' && stats[key]) item.className = 'over';
        result.append(item);
      }
      $('#diagnosis').replaceChildren(result);
      const activeIds = stats.selectedIds || [];
      $('#light-ids').textContent = activeIds.join(', ') || '–';
      for (const [id,n] of [['ninth',9],['last',64]]) {
        const enabled = current().parameters.count >= n;
        $('#test-'+id).disabled = !enabled;
        $('#lamp-'+id).textContent = activeIds.includes(n) ? tr('active','actief') :
          !current().parameters[id] ? tr('off','uit') : !enabled ? tr('absent','afwezig') : tr('over budget','boven limiet');
      }
    }
    function refresh() {
      const config = current();
      for (const [key,field] of fields) {
        const value = key === 'intensity' ? config.intensity : config.parameters[key];
        if (field.type === 'checkbox') field.checked = value;
        else {
          field.value = value;
          const number = $('#test-'+key+'-value');
          if (number) number.value = value;
        }
      }
      $('#buffer').value = config.buffer;
      $('#demo-undo').disabled = !undo.length;
      $('#demo-redo').disabled = !redo.length;
      statsView();
      preview.changed();
      state();
    }
    function draw(config) {renderer.experiment(config);}
    function patch(next, key = '') {
      const old = current(), now = performance.now();
      if (!validate(next)) {refresh();return;}
      try {draw(next);}
      catch (error) {refresh();notice(message(error),true);return;}
      if (!key || !lastEdit || lastEdit.key !== key || now-lastEdit.time > 600) {
        undo.push(old);
        if (undo.length > 60) undo.shift();
      }
      lastEdit = {key,time:now};
      redo = [];
      models[active] = next;
      refresh();
    }
    function update(key,value) {
      const previous = current();
      if (key === 'intensity' || key === 'buffer') patch({...previous,[key]:value},key);
      else patch({...previous,parameters:{...previous.parameters,[key]:value}},key);
    }
    function step(from,to) {
      if (!from.length) return;
      const config = from[from.length-1];
      try {draw(config);}
      catch (error) {notice(message(error),true);return;}
      to.push(current());
      models[active] = from.pop();
      lastEdit = null;
      refresh();
    }
    function button(parent,id,label,act,kind = 'tool') {
      const control = node('button',label,{id,class:kind});
      control.onclick = act;
      parent.append(control);
      return control;
    }
    function control(parent,key,p) {
      const {min,max,step} = p;
      const title = tr(...names[key]), id = 'test-'+key;
      const line = node('div',null,{class:'setting'});
      const range = node('input',null,{type:'range',min,max,step,id});
      const numeric = node('input',null,{type:'number',min,max,step,id:id+'-value','aria-label':title});
      const reset = $('#reset-strength').cloneNode(true);
      reset.id = 'reset-test-'+key;
      delete reset.dataset.tip;
      tip(reset,tr('Reset ','Herstel ')+title);
      line.append(node('label',title,{for:id}),range,numeric,reset);
      range.oninput = () => update(key,+range.value);
      numeric.onchange = () => {
        if (numeric.value && numeric.validity.valid) update(key,+numeric.value);
        else refresh();
      };
      reset.onclick = () => update(key,p.default);
      fields.set(key,range);
      parent.append(line);
    }
    function lights(panel) {
      const cap = node('div',null,{class:'row demo-row'});
      const capacity = node('select',null,{id:'test-capacity'});
      for (const [n,en,nl] of [[8,'Low','Laag'],[16,'Medium','Gemiddeld'],[32,'High','Hoog'],[64,'Ultra','Ultra'],[128,'Cinematic','Filmisch']]) {
        const option = new Option(tr(en,nl)+' · '+n+(n > 64 ? tr(' (unavailable)',' (niet beschikbaar)') : ''),n);
        option.disabled = n > 64;
        capacity.append(option);
      }
      fields.set('capacity',capacity);
      capacity.onchange = () => update('capacity',+capacity.value);
      cap.append(node('label',tr('Test tier','Proefniveau'),{for:'test-capacity'}),capacity);
      panel.append(cap);
      control(panel,'count',{min:0,max:65,step:1,default:64});
      const toggles = node('div',null,{class:'row switches'});
      for (const [key,label] of [['ninth','#9'],['last','#64'],['overlap',tr('Overlap','Overlapping')]]) {
        const check = node('input',null,{id:'test-'+key,type:'checkbox'});
        const text = node('label',null,{class:'row'});
        text.append(check,label);
        if (key !== 'overlap') text.append(node('small','',{id:'lamp-'+key}));
        check.onchange = () => update(key,check.checked);
        fields.set(key,check);
        toggles.append(text);
      }
      panel.append(toggles);
    }
    function build() {
      if (active === 'look') return;
      const lightsTest = active === 'lights';
      fields.clear();
      pane.replaceChildren();
      const head = node('div',null,{class:'row pane-bar'});
      head.append(node('strong',lightsTest ? tr('Synthetic lights','Synthetische lampen') :
        tr('Multipass bloom','Gloed in meerdere stappen')),node('span','',{id:'format'}));
      button(head,'leave',tr('Back to look','Terug naar stijl'),() => switchMode('look'),'tool run');
      const panel = node('div',null,{class:'demo-body'});
      const description = lightsTest ?
        tr('A separate 16 × 9 m test plane. Compare light 9 or 64 with Ultra and 64 sources. The scene uses no image or game lights.',
           'Een apart proefvlak van 16 × 9 m. Vergelijk lamp 9 of 64 met Ultra en 64 bronnen. Deze proef gebruikt geen foto of spellampen.') :
        tr('This WebGL experiment replaces the look in the preview. It mixes two blur scales in linear colour, then blends in SDR.',
           'Deze WebGL-proef vervangt de stijl in het voorbeeld. Twee vervagingsschalen worden in lineaire kleur gecombineerd en daarna in SDR gemengd.');
      panel.append(node('p',description));
      const tools = node('div',null,{class:'row demo-actions'});
      button(tools,'demo-undo',tr('Undo','Ongedaan'),() => step(undo,redo),'chip');
      button(tools,'demo-redo',tr('Redo','Opnieuw'),() => step(redo,undo),'chip');
      button(tools,'demo-reset',tr('Reset','Herstel'),() => patch({...current(),
        parameters:{...(lightsTest ? lightDefaults : bloomDefaults)},intensity:100,buffer:'final'}),'chip');
      panel.append(tools);
      if (lightsTest) lights(panel);
      else for (const [key,p] of Object.entries(graph.parameters)) control(panel,key,p);
      control(panel,'intensity',{min:0,max:100,step:5,default:100});
      const output = node('div',null,{class:'row demo-row'});
      const buffer = node('select',null,{id:'buffer'});
      for (const id of buffers(active)) buffer.append(new Option(tr(...captions[id]),id));
      buffer.onchange = () => update('buffer',buffer.value);
      output.append(node('label',tr('Output','Uitvoer'),{for:'buffer'}),buffer);
      panel.append(output,node('div',null,{id:'diagnosis','aria-live':'polite'}));
      if (lightsTest) {
        const list = node('div',null,{id:'light-ids',hidden:''});
        const toggle = button(panel,'ids',tr('Submitted light IDs','Doorgestuurde lampnummers'),() => expand(toggle,list.hidden),'chip');
        toggle.setAttribute('aria-controls',list.id);
        toggle.setAttribute('aria-expanded','false');
        panel.append(list,node('p',tr(
          'Over budget counts sources omitted by the selected limit. The heatmap shows candidates per tile. The guest loop and eight v1 lamps stay unchanged.',
          'Boven limiet telt bronnen die niet binnen het gekozen aantal passen. De kleurenkaart toont kandidaten per tegel. De lus en acht v1-lampen blijven ongewijzigd.')));
      } else {
        const passList = node('ol',null,{id:'pass-list',hidden:''});
        const toggle = button(panel,'passes',tr('Inspect passes','Stappen bekijken'),() => expand(toggle,passList.hidden),'chip');
        toggle.setAttribute('aria-controls',passList.id);
        toggle.setAttribute('aria-expanded','false');
        for (const pass of graph.passes) {
          const line = node('li',null);
          button(line,'view-'+pass.id,tr(...captions[pass.id])+' · '+Math.round(pass.scale*100)+'%',
            () => update('buffer',pass.id),'chip');
          passList.append(line);
        }
        panel.append(passList,node('p',tr(
          'A fixed graph protects input dependencies. Colour frames have no depth, motion, materials or normals. Use F5 in Studio for the game.',
          'De vaste volgorde beschermt de invoer per stap. Kleurbeelden missen diepte, beweging, materialen en normalen. Test het spel met F5 in Studio.')));
      }
      const io = node('div',null,{class:'row demo-actions'});
      const input = node('input',null,{type:'file',accept:'.json',hidden:'',id:'test-file'});
      button(io,'test-open',tr('Open settings','Instellingen openen'),() => input.click());
      button(io,'test-save',tr('Save settings','Instellingen bewaren'),exportTest);
      input.onchange = () => {if (input.files[0]) importTest(input.files[0]);input.value = '';};
      io.append(input);
      panel.append(io,node('p',tr('Local JSON settings only. Your editable project stays separate.',
        'Alleen lokale JSON-instellingen. Je bewerkbare project blijft apart.')));
      pane.append(head,panel);
      refresh();
    }
    function exportTest() {
      const file = new Blob([JSON.stringify(current(),null,2)],{type:'application/json'});
      const link = node('a',null,{download:'slyforge-'+active+'-preview.json',href:URL.createObjectURL(file)});
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    }
    async function importTest(file) {
      const n = version;
      try {
        if (file.size > 4096) throw Error();
        const config = JSON.parse(await file.text());
        if (!validate(config) || config.mode !== active) throw Error();
        if (n === version) patch(config);
      } catch {
        notice(tr('Choose valid settings for this experiment (JSON, up to 4 KiB).',
          'Kies geldige instellingen voor deze proef (JSON, maximaal 4 KiB).'),true);
      }
    }
    function switchMode(next) {
      mode.value = active;
      if (next === active) return;
      if (next !== 'look' && (preview.pending || !preview.ready || preview.pinned || $('#open').disabled && active === 'look')) {
        notice(tr('Wait for a live frame and unpin the comparison first.',
          'Wacht op een werkend beeld en maak de vergelijking eerst los.'),true);
        return;
      }
      try {
        if (next === 'look') {
          renderer.mode('look');
          renderer.strength(+$('#strength').value/100);
        } else draw(models[next]);
      } catch (error) {
        notice(message(error),true);
        return;
      }
      if (active === 'lights' || next === 'lights') {
        if (next === 'lights') {
          splitBeforeLights = split.value;
          frameBeforeLights = frame.value;
          frame.value = plane.value;
          split.value = '0';
        } else {
          frame.value = frameBeforeLights;
          split.value = splitBeforeLights;
        }
        split.oninput();
      }
      active = mode.value = next;
      version++;
      undo = [];
      redo = [];
      lastEdit = null;
      mobile(false);
      area.classList.toggle('testing',active !== 'look');
      $('#policy').classList.toggle('experiment-note',active !== 'look');
      $('#mobile').hidden = active !== 'look';
      pane.hidden = active === 'look';
      $('.toolbar').hidden = active !== 'look';
      $('#recovery').inert = active !== 'look';
      $('#source').hidden = active !== 'look';
      if (active !== 'look') build();
      preview.changed();
      state();
    }
    mode.onchange = () => switchMode(mode.value);
    selectOptions();
    return {
      get active() {return active !== 'look';},
      get title() {return label();},
      translate() {selectOptions();build();},
      step(backward) {$('#demo-'+(backward?'undo':'redo')).click();},
      save:exportTest,
      exit() {switchMode('look');}
    };
  };
})();
