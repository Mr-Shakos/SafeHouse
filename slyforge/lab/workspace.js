// UI shared by the code editor, comparison and project controls. All text is inert.
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const query = new URLSearchParams(location.search);
  let language = query.get('lang');
  try { language ||= localStorage.getItem('sf-language'); } catch {}
  language = language === 'nl' ? 'nl' : 'en';
  const tr = (en, nl) => language === 'nl' ? nl : en;
  const local = record => record[language];
  const message = error => tr(error.en || error.message, error.nl || error.message);
  // Use readable JSON when it fits. A compact, valid 16 KiB pipeline should
  // remain editable without spending its remaining budget on indentation.
  function pipelineText(model, source = '') {
    const bom = source.startsWith('\ufeff') ? '\ufeff' : '';
    if (Object.hasOwn(model,'points') || Object.hasOwn(model,'lut')) return bom + JSON.stringify(model);
    const nl = source.includes('\r\n') ? '\r\n' : '\n';
    const pretty = bom + JSON.stringify(model,null,2).replace(/\n/g,nl) + nl;
    return window.studioPack.bytes(pretty).length <= 16384 ? pretty : bom + JSON.stringify(model);
  }
  function node(tag, text, attributes = {}) {
    const item = document.createElement(tag);
    if (text !== null) item.textContent = text;
    for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
    return item;
  }
  function tip(item, label) {item.title = label; item.setAttribute('aria-label', label);}
  function pressed(item, value) {item.setAttribute('aria-pressed', value);}
  function expand(item, visible) {
    item.setAttribute('aria-expanded', visible);
    document.getElementById(item.getAttribute('aria-controls')).hidden = !visible;
  }
  function languageUI(next) {
    if (next !== language) notice('');
    language = next;
    document.documentElement.lang = language;
    for (const item of $$('[data-nl]')) {
      item.dataset.en ??= item.textContent;
      item.textContent = tr(item.dataset.en, item.dataset.nl);
    }
    for (const item of $$('[data-aria-nl]')) {
      item.dataset.ariaEn ??= item.getAttribute('aria-label');
      item.setAttribute('aria-label', tr(item.dataset.ariaEn, item.dataset.ariaNl));
    }
    for (const item of $$('[data-tip]')) tip(item, tr(item.dataset.tip, item.dataset.tipNl));
    for (const item of $$('[data-language]')) pressed(item, item.dataset.language === language);
    const index = location.protocol === 'file:' ? 'index.html' : '';
    $('#home').href = $('#back').href = '../' + index + '?lang=' + language + '#shaders';
    $('#gallery').href = '../../shader-studio/' + index + '?lang=' + language;
    $('#guide').href = 'guide.html?lang=' + language;
    $('#effect-reference').href = 'reference/index.html?lang=' + language;
    $('#open-film').href = $('#film-example').href = 'index.html?preset=cinematic&sample=film-v2&lang=' + language;
    try { localStorage.setItem('sf-language', language); } catch {}
    try {
      const current = new URL(location.href);
      current.searchParams.set('lang', language);
      history.replaceState(null, '', current);
    } catch {}
  }
  function notice(text, bad = false) {
    const bar = $('#notice');
    bar.querySelector('span').textContent = text;
    bar.hidden = !text;
    bar.classList.toggle('bad', bad);
    if (text && bar.getBoundingClientRect().bottom < 0) bar.scrollIntoView({block:'nearest'});
  }
  $('#notice button').onclick = () => notice('');
  function confirm(title, detail, action, list = [], url = '') {
    const dialog = $('#replace');
    if (dialog.open) return Promise.resolve(false);
    $('#question').textContent = title;
    $('#explain').textContent = detail;
    $('#agree').textContent = action;
    $('#omit').replaceChildren(...list.map(value => node('li', value)));
    $('#share-url').hidden = !url;
    $('#share-url').value = url;
    dialog.returnValue = '';
    dialog.showModal();
    if (url) $('#share-url').select();
    return new Promise(resolve => {
      dialog.onclose = () => resolve(dialog.returnValue === 'replace');
    });
  }
  function tabs(selector, activate) {
    const items = $$(selector);
    for (const tab of items) {
      tab.onclick = () => activate(tab);
      tab.onkeydown = event => {
        const n = items.length, i = items.indexOf(tab);
        const j = {Home:0, End:n-1, ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n}[event.key];
        if (!Number.isInteger(j)) return;
        event.preventDefault();
        items[j].focus();
        items[j].click();
      };
    }
  }
  function tabState(selector, active) {
    for (const tab of $$(selector)) {
      tab.setAttribute('aria-selected', tab === active);
      tab.tabIndex = tab === active ? 0 : -1;
    }
  }
  const mobileQuery = matchMedia('(max-width:860px)');
  // The same switch also handles narrow screens, diagnostic jumps and replay.
  let showView;
  function mobile(coding) {
    $('#workspace').classList.toggle('coding',coding);
    showView?.(coding);
  }
  function views(render) {
    showView = render;
    tabs('.mode-options button',button => mobile(button.id === 'show-glsl'));
    mobile(!mobileQuery.matches);
  }
  const divider = $('#divider'), area = $('#workspace');
  let ratio = 57;
  function size(next = ratio) {
    const width = area.clientWidth;
    if (mobileQuery.matches || !width) return;
    const min = Math.max(35, Math.ceil(38000 / width));
    const max = Math.min(70, 100 - Math.ceil(38500 / width));
    ratio = Math.min(max, Math.max(min, Math.round(next)));
    area.style.setProperty('--preview', ratio + '%');
    divider.setAttribute('aria-valuemin', min);
    divider.setAttribute('aria-valuemax', max);
    divider.setAttribute('aria-valuenow', ratio);
  }
  divider.onpointerdown = e => {divider.setPointerCapture(e.pointerId);e.preventDefault();};
  divider.onpointermove = e => {
    if (divider.hasPointerCapture(e.pointerId)) size(100 * (e.clientX - area.getBoundingClientRect().left) / area.clientWidth);
  };
  divider.ondblclick = () => size(57);
  divider.onkeydown = e => {
    const value = {ArrowLeft:ratio-2, ArrowRight:ratio+2, Home:0, End:100, Enter:57}[e.key];
    if (Number.isFinite(value)) {e.preventDefault(); size(value);}
  };
  window.addEventListener('resize', () => size());
  size();

  // Every new editing session gets a separate key. Unopened drafts are never overwritten.
  // Only projects are persisted. Imported files are parsed again when the user resumes.
  function drafts() {
    let key = '', timer, revision = 0, database, failure = false;
    const status = $('#draft-status');
    function report() {
      status.textContent = failure ?
        tr('Local drafts unavailable. Save a .slyn before leaving.', 'Lokale opslag lukt niet. Sla eerst een .slyn op.') :
        key ? tr('Draft saved on this device', 'Concept bewaard op dit toestel') :
          tr('Local editing · No uploads', 'Lokaal bewerken · Geen uploads');
    }
    async function connect() {
      if (database) return database;
      database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('slyforge-lab-v1', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('drafts', {keyPath:'id'});
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(Error('blocked'));
      });
      return database;
    }
    async function access(mode, callback) {
      const db = await connect();
      return new Promise((resolve,reject) => {
        const transaction = db.transaction('drafts', mode);
        const result = callback(transaction.objectStore('drafts'));
        transaction.oncomplete = () => resolve(result.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    }
    function failed() {failure = true; report();}
    async function list() {
      report();
      try {
        const keys = await access('readonly', store => store.getAllKeys());
        const options = keys.filter(id => id !== key && typeof id === 'string').sort().reverse().map(id => {
          const time = new Date(Number(id.split('-')[0]));
          return new Option(time.toLocaleString(language === 'nl' ? 'nl-BE' : 'en-GB'), id);
        });
        $('#recovery-label').textContent = tr('Local draft', 'Lokaal concept');
        $('#drafts').replaceChildren(...options);
        $('#recovery').hidden = !options.length;
      } catch {failed();}
    }
    async function remove(id) {
      try {await access('readwrite', store => store.delete(id));} catch {failed();}
    }
    function reset() {
      clearTimeout(timer);
      revision++;
      if (key) remove(key);
      key = '';
      report();
    }
    function save(record, immediate = false) {
      clearTimeout(timer);
      const n = ++revision;
      async function write() {
        key ||= Date.now() + '-' + Math.random().toString(36).slice(2);
        try {
          const entry = {...record,id:key};
          await access('readwrite', store => store.put(entry));
          if (n === revision) {failure = false; report();}
        } catch {failed();}
      }
      if (immediate) return write();
      timer = setTimeout(write, 320);
    }
    $('#discard').onclick = async () => {
      const id = $('#drafts').value;
      if (await confirm(tr('Delete this draft?', 'Dit concept verwijderen?'),
        tr('This removes the saved local draft from this device.', 'Dit verwijdert het opgeslagen concept van dit toestel.'),
        tr('Delete draft', 'Concept verwijderen'))) {await remove(id); list();}
    };
    return {
      save,reset,list,
      async detach(record) {
        const pending = save(record,true), saved = revision;
        await pending;
        if (failure || revision !== saved) return false;
        key = '';
        list();
        return true;
      },
      read:id => access('readonly', store => store.get(id)),
      resume(id) {reset(); key = id; list();}
    };
  }

  // Keep the text area native. Highlighting mirrors its text and scroll without parsing HTML.
  function sourceArea(area,wrapper,locationLabel,size,lengthBytes) {
    const code = area.querySelector('textarea'), colors = area.querySelector('pre'), numbers = area.querySelector('.numbers');
    let wrap = true;
    const tokens = /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|\b[a-zA-Z_]\w*\b|(?:\b\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/g;
    function scroll() {
      colors.scrollTop = numbers.scrollTop = code.scrollTop;
      colors.scrollLeft = code.scrollLeft;
    }
    function resize() {
      const style = getComputedStyle(code);
      colors.style.paddingRight = (parseFloat(style.paddingRight)+code.offsetWidth-code.clientWidth)+'px';
      colors.style.paddingBottom = (parseFloat(style.paddingBottom)+code.offsetHeight-code.clientHeight)+'px';
      if (code.wrap === 'soft') {
        const heights = Array.from(colors.children,line => line.offsetHeight);
        Array.from(numbers.children).forEach((line,i) => {line.style.height = heights[i]+'px';});
      }
      scroll();
    }
    function position() {
      const lead = code.value.substring(0,code.selectionStart);
      locationLabel.textContent = tr('Ln ', 'R ') + lead.split('\n').length +
        tr(' · Col ', ' · K ') + (lead.length - lead.lastIndexOf('\n'));
    }
    function paint() {
      const text = code.value, length = lengthBytes();
      const count = text.split('\n').length;
      size.textContent = length.toLocaleString(language)+' B / 16 KiB';
      size.classList.toggle('bad', length > 16384);
      // Use one mirrored block per source line so long lines wrap without renumbering.
      // Very large, invalid pastes remain editable without creating unbounded DOM nodes.
      const soft = wrap && length <= 16384 && count < 1500;
      code.wrap = soft ? 'soft' : 'off';
      area.classList.toggle('soft',soft);
      pressed(wrapper,soft);
      wrapper.disabled = length > 16384 || count >= 1500;
      if (length > 16384) colors.textContent = text+'\n';
      else {
        const buf = document.createDocumentFragment();
        let line = soft ? node('span',null,{class:'line'}) : buf;
        if (soft) buf.append(line);
        const put = (value,type) => {
          const parts = soft ? value.split('\n') : [value];
          for (let i=0; i<parts.length; i++) {
            if (i) {
              line = node('span',null,{class:'line'});
              buf.append(line);
            }
            if (parts[i]) line.append(type ? node('span',parts[i],{class:type}) : parts[i]);
          }
        };
        let from = 0;
        for (const token of text.matchAll(tokens)) {
          const part = token[0], start = token.index, end = start+part.length;
          const type = part[0] === '/' ? 'comment' : /^[\d.]/.test(part) ? 'val' :
            /^(float|[biu]?vec[234]|mat[234]|bool|int|void|uint)$/.test(part) ? 'type' :
            /^(if|else|return|for|const|true|false|break|continue)$/.test(part) ? 'word' :
            /^(time|pixel|uv|rgb)$/.test(part) ? 'api' :
            /^\s*\(/.test(text.slice(end,end+15)) ? 'func' : '';
          if (!type) continue;
          if (start > from) put(text.slice(from,start));
          put(part,type);
          from = end;
        }
        put(text.slice(from)+(soft ? '' : '\n'));
        colors.replaceChildren(buf);
      }
      if (soft) numbers.replaceChildren(...Array.from({length:count},(_,i) => node('span',i+1)));
      else numbers.textContent = count <= 16385 ? Array.from({length:count}, (_,i) => i+1).join('\n')+'\n' : '';
      numbers.parentElement.style.setProperty('--gutter', 'calc(' + Math.max(2, String(count).length) + 'ch + 1.65rem)');
      resize();
      position();
    }
    function locate({line,column}) {
      const lines = code.value.split('\n');
      const index = Math.max(0, Math.min(lines.length-1, (line||1)-1));
      const start = lines.slice(0,index).reduce((a,b) => a+b.length+1, 0);
      const offset = Math.min(lines[index].length, Math.max(0,(column||1)-1));
      code.focus();
      code.setSelectionRange(start+offset, start+(column ? Math.min(offset+1,lines[index].length) : lines[index].length));
      const rowHeight = parseFloat(getComputedStyle(code).lineHeight);
      code.scrollTop = Math.max(0,(colors.children[index]?.offsetTop && code.wrap === 'soft' ?
        colors.children[index].offsetTop : index*rowHeight)-3*rowHeight);
      code.scrollLeft = Math.max(0,offset-6)*parseFloat(getComputedStyle(code).fontSize)*.56;
      position();
      scroll();
    }
    wrapper.onclick = () => {wrap = !wrap;paint();};
    code.addEventListener('scroll',scroll);
    for (const event of ['keyup','click','select','selectionchange']) code.addEventListener(event,position);
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(code);
    return {paint,locate};
  }

  function sourceEditor(read, change, fileBytes) {
    const code = $('#code');
    let active = 'post.frag', places = {};
    const {paint,locate} = sourceArea($('#document'),$('#wrap'),$('#position'),$('#size'),() => fileBytes(active));
    function location() {return [code.selectionStart,code.selectionEnd,code.scrollTop,code.scrollLeft];}
    function select(file = active, reset = false) {
      hideCompletions();
      if (reset) places = {};
      else places[active] = location();
      active = file;
      const tab = $$('[data-file]').find(button => button.dataset.file === active);
      tabState('[data-file]',tab);
      $('#document').setAttribute('aria-labelledby',tab.id);
      if (code.value !== read()[active].replace(/\r\n?/g,'\n')) code.value = read()[active];
      code.setAttribute('aria-label',active);
      const [a,b,t,l] = places[active] || [0,0,0,0];
      code.setSelectionRange(a,b);
      code.scrollTop = t;
      code.scrollLeft = l;
      paint();
    }
    function jump({file,line,column}) {
      if (!window.studioPack.names.includes(file)) return;
      mobile(true);
      select(file);
      locate({line,column});
    }
    function input() {
      hideCompletions();
      change(active,code.value);
      paint();
    }
    tabs('[data-file]', tab => select(tab.dataset.file));
    code.addEventListener('input',input);
    const entries = [
      ['sfShade(rgb, uv)','Return the processed RGB colour.','Geef de verwerkte RGB-kleur terug.'],
      ['sfVertex(uv)','Return texture coordinates. Keep uv unchanged for an identity transform.','Geef de textuurcoördinaten terug. Laat uv ongewijzigd voor de originele vorm.'],
      ['sfSample(uv)','Read colour from the input frame.','Lees de kleur van het invoerbeeld.'],
      ['luminance(rgb)','Luma helper in common.glsl.','Helderheidsfunctie in common.glsl.'],
      ['pixel','Width and height of a texel in UV space.','Breedte en hoogte van een texel in uv-coördinaten.'],
      ['time','Animation time in seconds.','Animatietijd in seconden.'],
      ['mix(a, b, t)','Blend two values.','Meng twee waarden.'],
      ['smoothstep(a, b, x)','Interpolate smoothly from zero to one.','Ga vloeiend van nul naar één.'],
      ['clamp(x, lo, hi)','Keep a value inside bounds.','Beperk een waarde tot het opgegeven bereik.']
    ];
    const imageEntries = [
      ['sfSkyMask(uv)','Sky coverage, from 0 to 1.','Luchtdekking, van 0 tot 1.'],
      ['sfWaterMask(uv)','Water coverage, from 0 to 1.','Waterdekking, van 0 tot 1.'],
      ['sfSkyUV(uv)','Map the screen to the sky image.','Projecteer het scherm op het luchtbeeld.'],
      ['sfWaterUV(uv)','Map the screen to the water image.','Projecteer het scherm op het waterbeeld.'],
      ['sfSkyImage(uv)','Sample the project sky image, black if absent.','Lees het luchtbeeld, zwart als het ontbreekt.'],
      ['sfWaterImage(uv)','Sample the project water image, black if absent.','Lees het waterbeeld, zwart als het ontbreekt.'],
      ['sfHasSky()','1 with a sky image, 0 otherwise.','1 met een luchtbeeld, anders 0.'],
      ['sfHasWater()','1 with a water image, 0 otherwise.','1 met een waterbeeld, anders 0.']
    ];
    const functions = () => $('#edition').textContent==='v2' && active!=='screen.vert' ? [...entries,...imageEntries] : entries;
    const popup = $('#completions');
    let highlighted = 0;
    function hideCompletions() {popup.hidden = true;}
    function complete() {
      const word = /[a-zA-Z_]\w*$/.exec(code.value.slice(0,code.selectionStart))?.[0] || '';
      const options = functions().filter(([name]) => name.toLowerCase().startsWith(word.toLowerCase()));
      if (!options.length) {notice(tr('No matching function. See Functions.', 'Geen suggesties. Bekijk Functies.')); return;}
      const start = code.selectionStart-word.length, end = code.selectionEnd;
      popup.replaceChildren(...options.map(([name,en,nl],i) => {
        const button = node('button',name);
        button.append(node('small',tr(en,nl)));
        button.classList.toggle('active',i===0);
        button.onclick = () => {
          code.setRangeText(name,start,end,'end');
          code.focus();
          input();
        };
        return button;
      }));
      highlighted = 0;
      popup.hidden = false;
      popup.scrollTop = 0;
      code.focus();
    }
    $('#complete').onclick = complete;
    code.onkeydown = e => {
      if (e.ctrlKey && e.code === 'Space') {e.preventDefault(); complete(); return;}
      if (popup.hidden) return;
      if (e.key === 'Enter') {e.preventDefault(); popup.children[highlighted].click();}
      else if (['ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const n = popup.children.length;
        popup.children[highlighted].classList.remove('active');
        highlighted = (highlighted + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
        popup.children[highlighted].classList.add('active');
        popup.children[highlighted].scrollIntoView({block:'nearest'});
      } else hideCompletions();
    };
    document.addEventListener('pointerdown', e => {if (!popup.contains(e.target)) hideCompletions();});
    function manual(reference) {
      const dialog = $('#manual');
      $('#api').replaceChildren(...functions().flatMap(([name,en,nl]) => [node('dt',name),node('dd',tr(en,nl))]));
      dialog.showModal();
      dialog.scrollTop = 0;
      if (reference) {$('#functions').focus();$('#functions').scrollIntoView({block:'start'});}
    }
    $('#help').onclick = () => manual(false);
    $('#reference-button').onclick = () => manual(true);
    return {select,jump,paint,get active(){return active;}};
  }
  window.studioUI = {$,$$,tr,local,message,node,tip,pressed,expand,languageUI,notice,confirm,mobile,views,drafts,sourceArea,sourceEditor,pipelineText,query,get language(){return language;}};
})();
