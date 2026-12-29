// Author project passes independently from the WebGL examples in experiments.js.
(() => {
  'use strict';
  const {$,tr,local,node,tip,pressed,notice,message} = window.studioUI;
  const pack = window.studioPack, schema = window.studioCatalog?.pipeline;
  window.studioPipeline = function(changed,exampleCopy,previewLights) {
    const panel = $('#pipeline'), code = $('#show-glsl'), passes = $('#show-pipeline');
    const operations = new Map(schema?.passes.map(pass => [pass.id,pass]));
    const widgets = new Map(), expanded = new Set();
    let original = null, model = null, signature = '', generation = 0;
    // Keep the initial v2 catalog readable. Unrecognised operations require native verification.
    const colour = pass => pass.preview === 'colour' ||
      (!pass.preview && !schema.debugPasses && ['look','bloom'].includes(pass.id));
    const owner = id => schema.debugPasses?.[id] ?? (!schema.debugPasses &&
      (['threshold','blur','wide'].includes(id) ? 'bloom' :
        ['tiles','lights','diffuse','specular'].includes(id) ? 'lights' : null));
    const worldTechnique = () => ['hybrid','software'].includes(model.technique);
    const dormant = pass => (pass.id === 'world' && !worldTechnique()) || (model.technique === 'raster' &&
      pass.requires?.some(item => ['depth','lightgrid','lightgrid.v2'].includes(item)));
    const description = item => item.help ? local(item.help) : '';
    const fields = pass => schema.params.filter(p => p.group === pass.id);
    const groupTitle = portable => portable ? tr('Local colour reference','Lokale kleurreferentie') :
      tr('Game data required','Spelgegevens nodig');
    const action = (id,text,className = 'chip') => node('button',text,{type:'button',id,class:className});
    function view(open) {
      open = open && !!model;
      panel.hidden = !open;
      $('#document').hidden = $('.file-tabs').hidden = $('.statusline').hidden = open;
      pressed(code,!open);
      pressed(passes,open);
    }
    code.onclick = () => {view(false);$('#code').focus();};
    passes.onclick = () => view(true);
    function modify(edit,group = '',focus = '') {
      try {
        const next = pack.parsePipeline(original);
        edit(next);
        // Keep optional fields, unloaded pass settings, BOM and line endings.
        // Leave unedited files byte-identical.
        const text = window.studioUI.pipelineText(next,original);
        pack.parsePipeline(text);
        changed(text,group);
        if (focus) {
          const item = document.getElementById(focus);
          item?.focus({preventScroll:true});
          item?.scrollIntoView({block:'nearest'});
        }
      } catch (error) {
        signature = '';
        sync(original);
        notice(message(error),true);
      }
    }
    function add(pass) {
      if (model.passes.includes(pass.id)) return;
      expanded.clear();
      expanded.add(pass.id);
      modify(next => {
        if (pass.id === 'look') next.passes.unshift(pass.id);
        else next.passes.push(pass.id);
      },'','expand-'+pass.id);
    }
    function searchField(label,id) {
      return node('input',null,{id,type:'search','aria-label':label,placeholder:label,
        autocomplete:'off',spellcheck:'false'});
    }
    // A native dialog gives keyboard focus containment, Escape and mobile scrolling.
    const picker = node('dialog',null,{id:'pass-picker','aria-labelledby':'pass-heading'});
    document.body.append(picker);
    function openPicker(examples = false) {
      const title = node('h2',examples ? tr('Pass templates','Stappensjablonen') :
        tr('Add pass','Stap toevoegen'),{id:'pass-heading'});
      const close = action('pass-close','×','icon');
      tip(close,tr('Close','Sluiten'));
      close.onclick = () => picker.close();
      const head = node('div',null,{class:'row'});
      head.append(title,close);
      const query = searchField(tr('Search names or descriptions','Zoek op naam of uitleg'),'pass-search');
      const body = node('div',null,{class:'pass-results'});
      const empty = node('p',tr('No matches. Try a shorter search.','Geen resultaten. Zoek op een korter woord.'),
        {role:'status'});
      picker.replaceChildren(head);
      if (examples) picker.append(node('p',tr(
        'A new copy uses the selected passes and values. Your GLSL, technique and author stay the same.',
        'De nieuwe kopie gebruikt de gekozen stappen en waarden. GLSL, techniek en maker blijven behouden.')));
      picker.append(query,body,empty);
      const choices = [];
      const section = (name,list) => {
        const group = node('section',null);
        const heading = node('h3',name);
        group.append(heading);
        for (const entry of list) {
          const item = action((examples?'template-':'add-')+entry.id,null,'pass-option');
          const line = node('strong',local(entry));
          const help = examples ? entry.passes.map(id => local(operations.get(id))).join(' → ') : description(entry);
          item.append(line,node('span',help));
          if (!examples && dormant(entry)) item.append(node('small',entry.id === 'world' ?
            tr('Requires Hybrid or Software tracing','Vereist Hybride of Softwaretracering') :
            tr('Inactive in original raster','Inactief in origineel raster'),{class:'native'}));
          item.onclick = () => {picker.close();if (examples) exampleCopy(entry); else add(entry);};
          group.append(item);
        }
        choices.push(group);
        body.append(group);
      };
      if (examples) section(tr('Choose a template','Kies een sjabloon'),schema.examples);
      else {
        const available = schema.passes.filter(p => !model.passes.includes(p.id));
        for (const portable of [true,false]) section(groupTitle(portable),available.filter(p => colour(p) === portable));
      }
      query.oninput = () => {
        const needle = query.value.trim().toLowerCase();
        for (const group of choices) {
          const rows = [...group.querySelectorAll('button')];
          for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(needle);
          group.hidden = !rows.some(row => !row.hidden);
        }
        body.scrollTop = 0;
        empty.hidden = choices.some(group => !group.hidden);
      };
      query.onkeydown = event => {
        if (event.key === 'ArrowDown' || event.key === 'Enter') {
          const matches = body.querySelectorAll('button:not([hidden])');
          if (matches.length) {
            event.preventDefault();
            if (event.key === 'Enter' && matches.length === 1) matches[0].click();
            else matches[0].focus();
          }
        }
      };
      query.oninput();
      picker.showModal();
      // Avoid covering results with the on-screen keyboard on touch devices.
      (matchMedia('(pointer:coarse)').matches ? close : query).focus();
    }
    function selector(id,title,items,selected) {
      const row = node('div',null,{class:'row pipe-choice'});
      const list = node('select',null,{id:'pipe-'+id});
      const append = (name,options) => {
        if (!options.length) return;
        const group = name ? node('optgroup',null,{label:name}) : list;
        for (const item of options) group.append(new Option(local(item),item.id));
        if (name) list.append(group);
      };
      if (id === 'debug') {
        append('',items.filter(item => !owner(item.id)));
        for (const passId of model.passes)
          append(local(operations.get(passId)),items.filter(item => owner(item.id) === passId));
        // Preserve the saved choice even when its owner isn't in the active stack.
        if (owner(selected) && !model.passes.includes(owner(selected)))
          append(tr('Inactive','Inactief'),items.filter(item => item.id === selected));
      } else append('',items);
      list.value = selected;
      list.title = local(items.find(item => item.id === selected));
      list.onchange = () => modify(next => {next[id] = list.value;},'',list.id);
      row.append(node('label',title,{for:list.id}),list);
      return row;
    }
    function techniqueHint() {
      const world = operations.get('world');
      const hint = node('div',null,{class:'technique-hint',id:'pipe-hint'});
      const text = node('p',null);
      hint.append(text);
      if (model.technique === 'raster') {
        text.textContent = tr('Depth effects stay off in original raster. Their settings are preserved.',
          'Diepte-effecten staan uit in het originele raster. Hun instellingen blijven bewaard.');
      } else if (world && worldTechnique()) {
        text.textContent = tr('World tracing requires the World lighting pass and loaded geometry. Test in Studio with F5.',
          'Wereldtracering vereist de stap Wereldbelichting en geladen geometrie. Test in Studio met F5.');
        if (!model.passes.includes(world.id)) {
          const button = action('add-world-pass',tr('Add ','Toevoegen · ')+local(world),'chip');
          button.onclick = () => add(world);
          hint.append(button);
        }
      } else if (world && model.passes.includes(world.id)) {
        text.textContent = tr('World lighting is off. Choose Hybrid or Software tracing to use it.',
          'Wereldbelichting staat uit. Kies Hybride of Softwaretracering om deze stap te gebruiken.');
      } else return;
      $('#pipe-technique').setAttribute('aria-describedby',hint.id);
      panel.append(hint);
    }
    function debugHint() {
      const pass = operations.get(owner(model.debug));
      if (!pass || (model.passes.includes(pass.id) && !dormant(pass))) return;
      const row = node('div',null,{class:'debug-hint'});
      row.append(node('p',tr('This output needs an active pass. ','Dit beeld vereist een actieve stap. ')+local(pass)+'.'));
      if (!model.passes.includes(pass.id)) {
        const button = action('debug-add',tr('Add pass','Stap toevoegen'),'tool');
        button.onclick = () => add(pass);
        row.append(button);
      } else {
        const button = action('debug-technique',tr('Choose technique','Techniek kiezen'),'tool');
        button.onclick = () => $('#pipe-technique').focus();
        row.append(button);
      }
      const final = action('debug-final',local(schema.debug.find(d => d.id === 'final')),'tool');
      final.onclick = () => modify(next => {next.debug = 'final';},'','pipe-debug');
      row.append(final);
      panel.append(row);
    }
    function parameter(p,enabled) {
      const id = 'pipe-'+p.id;
      const unit = p.unit && p.unit !== 'linear' && !p.choices ? '('+p.unit+')' : '';
      const label = local(p) + (unit && !local(p).includes(unit) ? ' '+unit : '');
      const help = description(p);
      const row = node('div',null,{class:'setting'});
      const reset = $('#reset-strength').cloneNode(true);
      reset.id = 'reset-'+id;
      delete reset.dataset.tip;
      tip(reset,tr('Reset ','Herstel ')+local(p));
      row.append(node('label',label,{for:id,title:help}));
      const update = (value,group) => modify(next => {
        if (value === undefined) delete next.params[p.id];
        else next.params[p.id] = value;
      },group);
      const attrs = {id,title:help,'aria-describedby':id+'-help'};
      if (p.choices) {
        const choice = node('select',null,attrs);
        for (const option of p.choices) choice.append(new Option(local(option),option.id));
        choice.onchange = () => update(+choice.value,'');
        choice.disabled = !enabled;
        row.append(choice);
        widgets.set(p.id,{row,choice});
      } else {
        const range = node('input',null,{...attrs,type:'range',min:p.min,max:p.max,step:p.step});
        const number = node('input',null,{...attrs,id:id+'-value',type:'number',min:p.min,max:p.max,step:'any',
          'aria-label':label});
        range.oninput = () => update(+range.value,id);
        number.onchange = () => {
          if (number.value && number.validity.valid) update(+number.value,'');
          else {number.value = model.params[p.id] ?? p.default;notice(label+' · '+p.min+' – '+p.max,true);}
        };
        number.onkeydown = event => {if (event.key === 'Enter') number.blur();};
        range.disabled = number.disabled = !enabled;
        row.append(range,number);
        widgets.set(p.id,{row,range,number});
      }
      reset.onclick = () => update(undefined,'');
      reset.disabled = !enabled;
      row.append(reset,node('small',help,{id:id+'-help',class:'param-help'}));
      return row;
    }
    function orderButtons(pass,position) {
      const group = node('div',null,{class:'row order'});
      for (const [direction,delta,en,nl] of [['up',-1,'Move up','Omhoog'],['down',1,'Move down','Omlaag']]) {
        let next = position+delta;
        // Material shading runs on geometry, irrespective of its serialized position.
        while (model.passes[next] === 'material') next += delta;
        const button = action(direction+'-'+pass.id,delta === 1 ? '↓' : '↑');
        tip(button,tr(en,nl)+' · '+local(pass));
        button.disabled = next < 0 || next >= model.passes.length ||
          pass.id === 'look' || pass.id === 'material' || model.passes[next] === 'look';
        button.onclick = () => modify(data => {
          [data.passes[position],data.passes[next]] = [data.passes[next],data.passes[position]];
        },'','expand-'+pass.id);
        group.append(button);
      }
      return group;
    }
    function stage(pass,index) {
      const inactive = dormant(pass);
      const box = node('section',null,{class:'pass','data-pass':pass.id,'aria-labelledby':'expand-'+pass.id});
      const header = node('div',null,{class:'row pass-title'});
      const check = node('input',null,{id:'enable-'+pass.id,type:'checkbox'});
      check.checked = true;
      check.disabled = model.passes.length === 1;
      tip(check,check.disabled ? tr('Keep at least one pass enabled.','Laat minstens één stap actief.') :
        tr('Remove pass · ','Stap weghalen · ')+local(pass));
      check.onchange = () => modify(next => {
        next.passes.splice(index,1);
        expanded.delete(pass.id);
      },'','pipe-add');
      const toggle = action('expand-'+pass.id,null,'pass-toggle');
      const name = node('span',local(pass));
      toggle.append(name);
      if (inactive || !colour(pass)) toggle.append(node('small',
        inactive ? tr('Inactive','Inactief') : tr('Game only','Alleen spel'),{class:'native'}));
      const fixed = pass.id === 'material';
      const ordinal = model.passes.slice(0,index+1).filter(id => id !== 'material').length;
      header.append(node('span',fixed ? '3D' : String(ordinal).padStart(2,'0'),{class:'pass-index'}),check,toggle);
      if (!fixed) header.append(orderButtons(pass,index));
      const body = node('div',null,{id:'settings-'+pass.id,class:'pass-body'});
      const fold = open => {
        toggle.setAttribute('aria-expanded',open);
        body.hidden = !open;
        if (open) expanded.add(pass.id); else expanded.delete(pass.id);
      };
      toggle.setAttribute('aria-controls',body.id);
      toggle.onclick = () => fold(body.hidden);
      fold(expanded.has(pass.id));
      body.append(node('p',description(pass)));
      if (pass.id === 'grade' && pack.supportsLut && window.studioLut) {
        const tools = node('div',null,{class:'row point-tools'});
        const picker = node('input',null,{type:'file',accept:'.cube',id:'lut-file'});
        const open = action('lut-open',tr('Import .cube…','Importeer .cube…'),'tool');
        const clear = action('lut-clear',tr('Remove LUT','LUT verwijderen'),'chip');
        const status = node('p',null,{id:'lut-state',role:'status'});
        picker.hidden = true;
        tip(picker,tr('Import SDR colour table','SDR-kleurentabel importeren'));
        let chosen = 0, pending = 0;
        open.onclick = () => {
          chosen = generation;
          ++pending;
          picker.value = '';
          picker.click();
        };
        picker.onchange = async () => {
          const file = picker.files?.[0];
          if (!file) return;
          const request = ++pending, start = chosen || generation;
          const valid = () => request === pending && generation === start && open.isConnected;
          try {
            if (file.size > window.studioLut.limit) throw {
              en:'Select a .cube file up to 12 MiB.', nl:'Kies een .cube van maximaal 12 MiB.'
            };
            const input = new Uint8Array(await file.arrayBuffer());
            if (!valid()) return;
            const {lut} = window.studioLut.parse(input);
            modify(next => {next.lut = lut;},'','lut-open');
          } catch (error) {
            if (valid()) notice(message(error),true);
          } finally {
            if (request === pending) {picker.value = '';chosen = 0;}
          }
        };
        clear.onclick = () => modify(next => {delete next.lut;},'','lut-open');
        tools.append(open,clear,picker);
        body.append(tools,status);
      }
      if (pass.id === 'lights' && pack.supportsPoints && window.studioPoints) {
        const lamps = action('point-open','','tool');
        lamps.setAttribute('aria-haspopup','dialog');
        lamps.onclick = () => {
          const previous = original;
          window.studioPoints.open(previous,text => {
            if (previous !== original) throw {
              en:'Your project has changed. Reopen Point lights before applying.',
              nl:'Je project is gewijzigd. Open Puntlichten opnieuw voor je de wijzigingen toepast.'
            };
            changed(text,'');
          });
        };
        const tools = node('div',null,{class:'row point-tools'});
        tools.append(lamps);
        if (window.studioReplay && previewLights) {
          const button = action('point-preview',tr('Your lights','Eigen lampen'),'tool');
          button.setAttribute('aria-haspopup','dialog');
          tip(button,tr('Your lights · Preview on a local .sfcapture',
            'Eigen lampen · Bekijk op een lokale .sfcapture'));
          button.onclick = previewLights;
          tools.append(button);
        }
        body.append(tools);
      }
      if (pass.id === 'reflection' && worldTechnique() && model.passes.includes('world'))
        body.append(node('p',tr('World tracing takes priority with loaded geometry. These settings control SSR views and fallback.',
          'Wereldtracering krijgt voorrang bij geladen geometrie. Deze waarden gelden voor SSR-weergaven en terugval.'),{class:'native'}));
      if (inactive) body.append(node('p',pass.id === 'world' ? tr(
        'Use Hybrid or Software tracing to enable this pass.',
        'Kies Hybride of Softwaretracering om deze stap te gebruiken.') : tr(
        'Settings are kept. Choose a technique with depth to use them.',
        'De waarden blijven bewaard. Kies een techniek met diepte om ze te gebruiken.'),{class:'native'}));
      const list = fields(pass);
      if (list.length) {
        const bar = node('div',null,{class:'row pass-controls'});
        const help = action('help-'+pass.id,tr('Parameter help','Uitleg per instelling'));
        pressed(help,false);
        help.onclick = () => pressed(help,body.classList.toggle('show-help'));
        bar.append(help);
        const rows = list.map(p => parameter(p,!inactive));
        if (list.length >= 9) {
          const query = searchField(tr('Find a setting','Instelling zoeken'),'find-'+pass.id);
          const empty = node('p',tr('No matches.','Geen resultaten.'),{role:'status'});
          empty.hidden = true;
          query.oninput = () => {
            const needle = query.value.trim().toLowerCase();
            for (const row of rows) {
              const label = row.querySelector('label').textContent;
              const choices = row.querySelector('select')?.textContent || '';
              row.hidden = !(label+' '+choices).toLowerCase().includes(needle);
            }
            empty.hidden = rows.some(row => !row.hidden);
          };
          bar.prepend(query);
          bar.append(empty);
        }
        body.append(bar,...rows);
      }
      box.append(header,body);
      return box;
    }
    function build(initial) {
      if (initial) {
        expanded.clear();
        const active = model.passes.map(id => operations.get(id));
        const first = active.find(p => colour(p) && fields(p).length) || active.find(p => !dormant(p)) || active[0];
        expanded.add(first.id);
      }
      const controls = node('div',null,{class:'row pipe-actions'});
      const count = node('strong',tr('Passes','Stappen')+' · '+model.passes.length+'/'+schema.passes.length);
      const button = action('pipe-add',tr('Add pass','Stap toevoegen'),'tool');
      button.disabled = model.passes.length === schema.passes.length;
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-controls','pass-picker');
      button.onclick = () => openPicker();
      controls.append(count);
      if (schema.examples?.length && exampleCopy) {
        const templates = action('pipe-examples',tr('New variant…','Nieuwe variant…'),'chip');
        templates.setAttribute('aria-haspopup','dialog');
        templates.onclick = () => openPicker(true);
        controls.append(templates);
      }
      controls.append(button);
      panel.replaceChildren(selector('technique',tr('Technique','Techniek'),schema.techniques,model.technique));
      techniqueHint();
      panel.append(selector('debug',tr('Output','Uitvoer'),schema.debug,model.debug || 'final'));
      debugHint();
      panel.append(controls);
      widgets.clear();
      const geometry = model.passes.indexOf('material');
      if (geometry >= 0) panel.append(stage(operations.get('material'),geometry));
      model.passes.forEach((id,index) => {if (id !== 'material') panel.append(stage(operations.get(id),index));});
      const raw = node('details',null,{class:'pipe-source'});
      raw.append(node('summary','src/pipeline.json'),node('pre',original,{id:'pipe-json'}));
      const libraries = action('lib-pass-open','');
      libraries.setAttribute('aria-haspopup','dialog');
      libraries.hidden = true;
      panel.append(libraries,raw);
    }
    function sync(source,initial = false) {
      if (initial || original !== source) ++generation;
      original = source || null;
      model = original ? pack.parsePipeline(original) : null;
      $('#edition').textContent = model ? 'v2' : 'v1';
      passes.hidden = !model;
      code.disabled = !model;
      if (!model) {
        view(false);
        signature = '';
        return;
      }
      const key = [window.studioUI.language,model.technique,model.debug,...model.passes].join('|');
      if (key !== signature || initial) build(initial);
      signature = key;
      const clear = panel.querySelector('#lut-clear');
      if (clear) {
        clear.hidden = !model.lut;
        const lut = widgets.get('gradeLut');
        if (lut) lut.row.hidden = !model.lut;
        panel.querySelector('#lut-state').textContent = model.lut ?
          tr('9 × 9 × 9 SDR colour table saved in the project.','SDR-kleurentabel van 9 × 9 × 9 in het project.') :
          tr('SDR, size 2–65. The project keeps a 9 × 9 × 9 copy.',
            'SDR, grootte 2–65. Het project bewaart een kopie van 9 × 9 × 9.');
      }
      const lamps = panel.querySelector('#point-open');
      if (lamps) lamps.textContent = tr('Point lights','Puntlichten')+' · '+(model.points?.length || 0)+'…';
      for (const p of schema.params) {
        const field = widgets.get(p.id);
        if (!field) continue;
        const value = model.params[p.id] ?? p.default;
        if (field.choice) field.choice.value = value;
        else {
          field.number.value = field.range.value = value;
          field.range.setAttribute('aria-valuetext',String(value));
        }
      }
      $('#pipe-json').textContent = source;
      if (initial) view(true);
    }
    return {
      get supported() {return !!schema && typeof pack.parsePipeline === 'function';},
      get model() {return model;},
      get look() {return !model || model.passes.includes('look');},
      defaults() {return JSON.stringify(schema.defaults,null,2)+'\n';},
      sync,view
    };
  };
})();
