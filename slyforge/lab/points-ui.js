// Author world-specific lights as one undoable pipeline edit. The temporary
// surface marker is not a project field until a user adds and applies a lamp.
(() => {
  'use strict';
  const {$,tr,node,tip,confirm,message,pipelineText} = window.studioUI;
  const pack = window.studioPack;
  let marker = null;
  let dialog = null, edited = false;
  let markerChanged;
  const isOpen = () => dialog && (dialog.localName === 'dialog' ? dialog.open : dialog.isConnected);
  const make = (name,title,style = 'tool') => node('button',title,{type:'button',id:'point-'+name,class:style});
  const fields = [
    ['id','ID','ID',1,65535],
    ['world','World','Wereld',0,39],
    ['x','X (cm)','X (cm)',-1000000,1000000],
    ['y','Y (cm)','Y (cm)',-1000000,1000000],
    ['z','Z ↑ (cm)','Z ↑ (cm)',-1000000,1000000],
    ['radius','Radius (cm)','Straal (cm)',10,1200],
    ['red','Red','Rood',0,255],
    ['green','Green','Groen',0,255],
    ['blue','Blue','Blauw',0,255],
    ['power','Power (%)','Vermogen (%)',1,200]
  ];
  const world = () => tr('World ','Wereld ');
  const colour = row => '#'+row.slice(6,9).map(v => v.toString(16).padStart(2,'0')).join('');
  function remember(point) {
    if (!point) {marker = null;markerChanged?.();return;}
    const where = [point.world,point.x,point.y,point.z];
    if (where.every((v,i) => Number.isInteger(v) && v >= fields[i+1][3] && v <= fields[i+1][4]))
      marker = where;
    markerChanged?.();
  }
  function open(source,apply,dock = null) {
    if (isOpen() || !source) return;
    const model = pack.parsePipeline(source);
    if (!model.passes.includes('lights')) return;
    const active = model.technique !== 'raster';
    const rows = model.points || [];
    const initial = JSON.stringify(model.points);
    const localIndex = dock ? rows.findIndex(row => row[1] === dock.world) : -1;
    let at = localIndex >= 0 ? localIndex : rows.length ? 0 : -1;
    const modal = node(dock ? 'section' : 'dialog',null,{id:'point-editor','aria-labelledby':'point-heading'});
    dialog = modal;
    (dock?.host || document.body).append(modal);
    const head = node('div',null,{class:'row'});
    const title = node('h2',tr('Point lights','Puntlichten'),{id:'point-heading'});
    const count = node('span',null,{id:'point-count'});
    const close = make('close','×','icon');
    tip(close,tr('Close','Sluiten'));
    head.append(title,count,close);
    const scroll = node('div',null,{id:'point-scroll'});
    const help = node('details',null);
    help.append(node('summary',tr('F5 in game · Position and budget','F5 in het spel · Positie en limiet')),
      node('p',tr(
        'Use the game world index (0–39). Positions and radius are in centimetres. Pick a surface in Captured buffers. Z is the absolute height. To lift a light 50 cm above a floor, add 50 to its Z value. Colour preview has no scene geometry.',
        'Gebruik de spelwereldindex (0–39). Positie en straal zijn in centimeters. Kies een oppervlak via Opgenomen buffers. Z is de absolute hoogte. Tel 50 bij Z op om een lamp 50 cm boven de vloer te plaatsen. De kleurweergave bevat geen scènegeometrie.')),
      node('p',tr(
        'The host adds this light after the regular lighting pass. Ultra targets 64 lights. Visibility and budget determine which lights contribute. The project can hold up to 128 across all worlds. Earlier v2 readers may not support point lights.',
        'Het spel voegt dit licht toe na de gewone belichting. Ultra streeft naar 64 lampen. Zichtbaarheid en beschikbare capaciteit bepalen welke meetellen. Er passen maximaal 128 lampen in het hele project. Eerdere v2-versies kunnen deze lichtinstellingen mogelijk niet lezen.')));
    modal.append(head,scroll);
    scroll.append(help);
    if (!active) scroll.append(node('p',tr(
      'Raster keeps your lamps inactive. Choose a technique with depth to see them in game.',
      'Raster bewaart je lampen inactief. Kies een techniek met diepte om ze in het spel te zien.'),{class:'native'}));
    const controls = node('div',null,{class:'row point-bar'});
    const select = node('select',null,{id:'point-list','aria-label':tr('Selected light','Gekozen lamp')});
    const add = make('new',tr('New light','Nieuwe lamp'));
    const remove = make('remove',null,'chip');
    controls.append(select,add,remove);
    const selection = node('div',null,{id:'point-position',class:'row'});
    const picked = make('picked',tr('Add here','Hier toevoegen'));
    const clear = make('clear',tr('Forget','Vergeten'),'chip');
    function refreshMarker() {
      selection.hidden = !marker || !!dock && marker[0] !== dock.world;
      if (selection.hidden) return;
      selection.replaceChildren(node('span',world()+marker[0]+' · XYZ '+marker.slice(1).join(', ')+' cm'),picked,clear);
      if (dock) scroll.scrollTop = 0;
    }
    markerChanged = refreshMarker;
    refreshMarker();
    clear.onclick = () => {remember(null);selection.hidden = true;add.focus();};
    const body = node('div',null,{id:'point-fields'});
    const inputs = fields.map(([id,en,nl,low,high]) => {
      const field = node('label',null,{class:'point-field'});
      const input = node('input',null,{type:'text',id:'point-'+id,autocomplete:'off',spellcheck:'false',
        inputmode:low < 0 ? 'text' : 'numeric','aria-describedby':'point-alert',title:low+' … '+high});
      field.append(node('span',tr(en,nl)),input);
      input.oninput = () => refresh(true);
      body.append(field);
      return input;
    });
    const picker = node('input',null,{type:'color',id:'point-colour'});
    const swatch = node('label',null,{class:'point-field'});
    swatch.append(node('span',tr('Colour','Kleur')),picker);
    picker.oninput = () => {
      for (let i=0;i<3;i++) inputs[i+6].value = parseInt(picker.value.slice(i*2+1,i*2+3),16);
      refresh(true);
    };
    body.append(swatch);
    body.insertBefore(inputs[9].parentElement,inputs[6].parentElement);
    const alert = node('p',null,{id:'point-alert',role:'status'});
    const footer = node('div',null,{class:'row dialog-actions'});
    const cancel = make('cancel',tr('Cancel','Annuleren'));
    const save = make('apply',tr('Apply','Toepassen'),'tool primary');
    footer.append(cancel,save);
    scroll.append(controls,selection,body);
    modal.append(alert,footer);
    function summary(row) {
      return '#'+row[0]+' · '+world()+row[1];
    }
    function selectRow(index) {
      at = index;
      body.hidden = select.hidden = at === -1;
      select.replaceChildren(...rows.map((row,i) => new Option(summary(row),i)));
      if (at >= 0) {
        select.value = String(at);
        inputs.forEach((field,i) => {field.value = rows[at][i];});
      }
      refresh(false);
    }
    function refresh(edit) {
      let invalid = '';
      if (at >= 0) {
        const next = inputs.map(el => Number(el.value));
        inputs.forEach((input,i) => {
          const [,en,nl,min,max] = fields[i];
          const num = next[i];
          let reason = '';
          if (!/^(?:0|-?[1-9][0-9]*)$/.test(input.value) || num < min || num > max)
            reason = tr(en+' needs a whole number from ',nl+' vereist een geheel getal van ')+min+tr(' to ',' tot ')+max+'.';
          else if (i === 0 && rows.some((row,j) => j !== at && row[0] === num))
            reason = tr('This project already uses that ID.','Dit project gebruikt dit ID al.');
          else if (i >= 6 && i <= 8 && !next[6] && !next[7] && !next[8])
            reason = tr('At least one colour channel must be above zero.','Minstens één kleurkanaal moet hoger dan nul zijn.');
          input.setAttribute('aria-invalid',!!reason);
          invalid ||= reason;
        });
        if (!invalid) {
          if (edit) rows[at] = next;
          picker.value = colour(next);
          select.options[at].textContent = summary(next);
        }
      }
      const text = pipelineText(model,source);
      const bytes = pack.bytes(text).length;
      edited = !!invalid || initial !== JSON.stringify(model.points);
      count.textContent = rows.length+' / 128';
      remove.hidden = !Object.hasOwn(model,'points');
      remove.textContent = rows.length ? tr('Remove','Verwijderen') : tr('Remove empty list','Lege lijst weghalen');
      add.disabled = picked.disabled = !!invalid || rows.length >= 128;
      select.disabled = !!invalid;
      if (bytes > 16384) invalid ||= tr('The pipeline exceeds 16 KiB. Remove a lamp or shorten library code.',
        'De pipeline is groter dan 16 KiB. Verwijder een lamp of kort bibliotheekcode in.');
      save.disabled = !edited || !!invalid;
      if (dock) dock.preview(invalid ? null : JSON.parse(JSON.stringify(model)),edited);
      alert.classList.toggle('bad',!!invalid);
      alert.textContent = invalid || (rows.length ? 'src/pipeline.json · '+bytes+' B / 16 KiB' : tr(
        'Add a light to enter a world and coordinates.','Voeg een lamp toe om de wereld en de positie in te vullen.'));
    }
    function create(position) {
      if (rows.length >= 128) return;
      let id = 1;
      while (rows.some(row => row[0] === id)) id++;
      const place = position || [dock?.world ?? (at < 0 ? 0 : rows[at][1]),0,0,0];
      rows.push([id,...place,225,255,140,75,60]);
      model.points = rows;
      selectRow(rows.length-1);
      const first = inputs[position ? 4 : 1];
      first.focus();first.select();
    }
    add.onclick = () => create();
    picked.onclick = () => {if (marker) create(marker);};
    select.onchange = () => selectRow(+select.value);
    remove.onclick = async () => {
      const last = rows.length <= 1;
      if (!await confirm(rows.length ? tr('Remove light?','Lamp verwijderen?') :
        tr('Remove empty list?','Lege lijst weghalen?'),
        (rows.length ? summary(rows[at])+'\n' : '')+(last ? tr(
          'Applying also removes the points field. You can then make a v1 copy if the other sources allow it.',
          'Toepassen verwijdert ook het veld points. Een v1-kopie is dan mogelijk als de overige bronnen dat toelaten.') :
          tr('Other lights will be kept.','De andere lampen blijven behouden.')),
        tr('Remove','Verwijderen'))) return;
      if (at >= 0) rows.splice(at,1);
      if (last) delete model.points;
      selectRow(Math.min(at,rows.length-1));
      (at < 0 ? add : select).focus();
    };
    save.onclick = () => {
      if (save.disabled) return;
      try {
        const text = pipelineText(model,source);
        pack.parsePipeline(text);
        apply(text);
        finish();
      } catch (error) {
        alert.classList.add('bad');
        alert.textContent = message(error);
      }
    };
    async function dismiss() {
      if (!edited || await confirm(tr('Discard light edits?','Lampwijzigingen weggooien?'),
        tr('Keep the earlier lights in the project.','De eerdere lampen blijven in het project staan.'),
        tr('Discard','Weggooien'))) finish();
    }
    cancel.onclick = close.onclick = dismiss;
    modal.oncancel = event => {event.preventDefault();dismiss();};
    modal.onkeydown = event => {
      if ((event.ctrlKey || event.metaKey) && (event.key === 'Enter' || event.key.toLowerCase() === 's')) {
        event.preventDefault();save.click();
      }
    };
    function cleanup() {
      if (dialog === modal) {dialog = null;edited = false;markerChanged = null;}
      modal.remove();
      dock?.close();
    }
    function finish() {if (dock) cleanup();else modal.close();}
    modal.onclose = cleanup;
    selectRow(at);
    if (!dock) modal.showModal();
    (rows.length ? select : add).focus();
    return {dismiss,cleanup};
  }
  window.studioPoints = {open,remember,get dirty() {return !!isOpen() && edited;}};
})();
