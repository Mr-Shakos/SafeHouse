// Labels, ranges, choices and dependencies come from the same catalogue as Studio.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const all = selector => document.querySelectorAll(selector);
  const catalog = window.studioCatalog, pipeline = catalog?.pipeline;
  const offline = location.protocol === 'file:';
  const search = byId('query'), list = byId('list'), compact = byId('compact');
  const description = byId('description'), parameters = byId('parameters'), extras = byId('extras');
  const records = new Map();
  let active, filter = 'all', comparing = '';
  let language = new URLSearchParams(location.search).get('lang');
  try { language ||= localStorage.getItem('sf-language'); } catch { /* Optional. */ }
  language = language === 'nl' ? 'nl' : 'en';
  const t = (en,nl) => language === 'nl' ? nl : en;
  const local = record => record?.[language] || record?.en || record?.id || '';
  const number = value => new Intl.NumberFormat(language,{maximumFractionDigits:8}).format(value);
  function node(tag,text,className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
    svg.setAttribute('aria-hidden','true');
    use.setAttribute('href','#'+name);
    svg.append(use);
    return svg;
  }
  const route = path => {
    const url = new URL(path,location.href);
    url.searchParams.set('lang',language);
    return url.href;
  };
  function link(label,href) {
    const el = node('a',label,'link');
    el.href = href;
    el.append(icon('arrow'));
    return el;
  }
  function labels() {
    document.documentElement.lang = language;
    document.title = t('Shader reference','Shadernaslagwerk')+' · SlyForge';
    for (const el of all('[data-language]')) el.setAttribute('aria-pressed',el.dataset.language === language);
    for (const el of all('[data-nl]')) {
      el.dataset.en ??= el.textContent;
      el.textContent = local(el.dataset);
    }
    for (const el of all('[data-aria-nl]')) {
      el.dataset.ariaEn ??= el.getAttribute('aria-label');
      el.setAttribute('aria-label',t(el.dataset.ariaEn,el.dataset.ariaNl));
    }
    for (const el of all('[data-route]')) el.href = route(el.href);
    byId('home').href = route(offline ? '../index.html' : '../../#shaders');
    search.placeholder = t('Search name, ID, input…','Zoek op naam, ID, invoer…');
  }
  labels();
  if (!pipeline?.passes || !pipeline.params || !catalog.presets) {
    byId('failed').hidden = false;
    return;
  }

  const clean = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const indexed = value => value == null ? '' : typeof value === 'object'
    ? Object.values(value).map(indexed).join(' ') : clean(value);
  function add(record) {
    const {id,en,nl,requires,io,help,description} = record.data;
    const prefix = record.type === 'looks' ? 'look-' : 'pass-';
    record.key = prefix+id;
    record.titleIndex = indexed([id,en,nl]);
    record.index = indexed([id,en,nl,requires,io,help,description,record.debug]);
    record.fields = record.fields.map(field => ({...field,index:indexed([field.id,field.en,field.nl,field.help,field.choices,field.unit])}));
    record.item = node('a',undefined,'item '+record.type);
    record.item.href = '#'+record.key;
    record.item.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(record);
    };
    records.set(record.key,record);
  }
  for (const data of pipeline.passes) {
    add({data,type:data.preview === 'colour' ? 'colour' : 'native',
      fields:pipeline.params.filter(p=>p.group === data.id),
      debug:(pipeline.debug || []).filter(d=>pipeline.debugPasses?.[d.id] === data.id)});
  }
  for (const data of catalog.presets) {
    const values = catalog.read(data.files['post.frag']);
    add({data,type:'looks',values,fields:catalog.params.filter(p=>Object.hasOwn(values,p.id))
      .map(p=>({...p,default:values[p.id]}))});
  }
  function makeList() {
    byId('totals').textContent = pipeline.passes.length+t(' passes',' stappen')+' · '+
      pipeline.params.length+' '+t('v2 parameters','v2-parameters')+' · '+
      catalog.presets.length+t(' looks',' stijlen');
    for (const record of records.values()) {
      const item = record.item;
      item.replaceChildren(icon(record.type),node('span',local(record.data)));
      if (record.fields.length) item.append(node('small',record.fields.length));
      item.setAttribute('aria-label',local(record.data)+' · '+kind(record));
      list.append(item);
    }
  }
  function kind(record) {
    if (record.type === 'looks') return t('Look preset','Kleurstijl');
    if (record.type === 'colour') return t('Colour preview','Kleurvoorbeeld');
    return t('Game data required','Spelgegevens nodig');
  }
  function pair(parent,label,value) {
    const row = node('div'), entry = node('dd');
    if (Array.isArray(value)) {
      if (!value.length) entry.textContent = t('None','Geen');
      for (const item of value) entry.append(node('code',item));
    } else entry.textContent = value;
    row.append(node('dt',label),entry);
    parent.append(row);
  }
  function renderMetadata(record) {
    const {io,requires} = record.data;
    const data = node('dl',undefined,'data');
    if (requires?.length) pair(data,t('Requires','Vereist'),requires);
    if (record.debug.length) pair(data,t('Debug views','Diagnose'),record.debug.map(local).join(' · '));
    if (data.childNodes.length) description.append(data);
    if (!io) return;
    const details = node('details',undefined,'metadata');
    const summary = node('summary',t('Inputs, outputs and fallback','Invoer, uitvoer en terugval'));
    summary.append(icon('chevron'));
    const spec = node('dl',undefined,'data');
    if (io.inputs) pair(spec,t('Inputs','Invoer'),io.inputs);
    if (io.outputs) pair(spec,t('Outputs','Uitvoer'),io.outputs);
    if (io.format) pair(spec,t('Format','Formaat'),io.format);
    if (io.scale) pair(spec,t('Scale','Schaal'),io.scale);
    if (io.history) pair(spec,t('History','Historie'),io.history);
    if (io.after?.length) pair(spec,t('Runs after','Na de stappen'),io.after);
    if (io.fallback) pair(spec,t('Fallback','Terugval'),local(io.fallback));
    details.append(summary,spec);
    if (spec.childNodes.length) description.append(details);
  }
  function renderDescription(record) {
    const {type,data} = record;
    description.className = type;
    const meta = node('div',undefined,'meta'), heading = node('div',undefined,'heading');
    meta.append(icon(type),(type === 'looks' ? 'GLSL' : 'v'+pipeline.version)+' · '+kind(record));
    const name = node('h2',local(data));
    name.id = 'name';
    name.tabIndex = -1;
    heading.append(name,node('code',data.id));
    description.replaceChildren(meta,heading);
    const explanation = local(data.description || data.help);
    if (explanation) description.append(node('p',explanation));
    if (type === 'looks') {
      const strength = Math.round(data.intensity*100);
      const url = '../index.html?preset='+encodeURIComponent(data.id)+'&strength='+strength;
      if (data.id === 'cinematic' && catalog.cinematic?.pipeline?.lut) {
        const demo = link(t('Open Cinematic v2 in a new tab','Open Filmisch v2 in een nieuw tabblad'),
          route('../index.html?preset=cinematic&sample=film-v2'));
        demo.target = '_blank';
        demo.rel = 'noopener';
        const plain = link(t('Colour look only','Alleen de kleurstijl')+' · '+strength+'%',route(url));
        description.append(demo,node('p',t('The quay previews the 3D LUT. Check water, rain and lighting in the game with F5.',
          'De kade toont het effect van de 3D-LUT. Controleer water, regen en belichting in het spel met F5.')),plain);
        return;
      }
      description.append(link(t('Open in editor at ','Open in editor op ')+strength+'%',route(url)));
      return;
    }
    renderMetadata(record);
    if (data.id === 'bloom') {
      description.append(link(t('Try the v2 quay example','Probeer het v2-kadevoorbeeld'),
        route('../index.html?preset=luna-notte&strength=65&sample=quay-v2')));
    } else if (data.id === 'look') {
      description.append(link(t('See Luna Notte controls','Bekijk de regelaars van Luna Notte'),'#look-luna-notte'));
    } else if (type === 'native') {
      description.append(link(t('Inspect a game capture','Bekijk een spelopname'),'#capture'));
    }
  }
  function renderField(field,other) {
    const section = node('section',undefined,'field');
    section.dataset.id = field.id;
    const lines = node('div'), title = node('div',undefined,'row-title');
    title.append(node('strong',local(field)),node('code',field.id));
    lines.append(title);
    if (field.help) lines.append(node('p',local(field.help)));
    const specs = node('dl',undefined,'numbers');
    const unit = field.unit ? ' '+(field.unit === 'linear' ? t('linear','lineair') : field.unit) : '';
    const display = value => number(value)+unit;
    pair(specs,t('Default','Standaard'),display(field.default));
    if (other) pair(specs,local(other.data),display(other.values[field.id]));
    if (field.choices?.length) {
      const choices = node('ul',undefined,'choices');
      for (const opt of field.choices) {
        const li = node('li');
        li.append(node('code',opt.id),' '+local(opt));
        choices.append(li);
      }
      lines.append(choices);
    } else {
      pair(specs,t('Range','Bereik'),number(field.min)+' – '+display(field.max));
      pair(specs,t('Step','Stap'),display(field.step));
    }
    section.append(lines,specs);
    return section;
  }
  function renderFields(record) {
    const fields = record.visibleFields;
    parameters.replaceChildren();
    if (!fields.length) return;
    const head = node('div',undefined,'parameters-head');
    const count = fields.length === record.fields.length ? fields.length : fields.length+' / '+record.fields.length;
    head.append(node('h3','Parameters · '+count));
    if (record.type === 'looks') {
      const picker = node('select');
      picker.id = 'compare';
      picker.add(new Option(t('Choose a look','Kies een stijl'),''));
      for (const other of records.values()) {
        if (other !== record && other.values && fields.every(f=>Object.hasOwn(other.values,f.id))) {
          picker.add(new Option(local(other.data),other.key));
        }
      }
      picker.value = comparing;
      if (picker.selectedIndex < 0) { picker.value = ''; comparing = ''; }
      picker.onchange = () => {
        comparing = picker.value;
        renderFields(record);
        byId('compare').focus({preventScroll:true});
      };
      const label = node('label',t('Compare with','Vergelijk met'));
      label.append(picker);
      if (picker.options.length > 1) head.append(label);
    }
    parameters.append(head);
    const other = record.type === 'looks' ? records.get(comparing) : null;
    for (const field of fields) parameters.append(renderField(field,other));
  }
  function renderExtras(record) {
    extras.replaceChildren();
    if (record.type === 'looks') {
      if (!record.fields.length) extras.append(node('p',t('Edit post.frag directly for this look. It has no tagged controls.',
        'Bewerk post.frag rechtstreeks voor deze stijl. Deze stijl heeft geen gekoppelde regelaars.')));
      extras.append(link(t('About the GLSL look pass','Over de stap GLSL-stijl'),'#pass-look'));
      return;
    }
    const examples = pipeline.examples?.filter(x=>x.passes.includes(record.data.id)) || [];
    if (!examples.length) return;
    extras.append(node('h3',t('Pass order in examples','Volgorde in voorbeelden')));
    for (const example of examples) {
      const line = node('p',undefined,'related');
      line.append(node('b',local(example)),' · ');
      for (const [i,id] of example.passes.entries()) {
        if (i) line.append(' → ');
        const other = records.get('pass-'+id);
        if (!other || other === record) {line.append(other ? local(other.data) : id);continue;}
        const anchor = node('a',local(other.data));
        anchor.href = '#'+other.key;
        line.append(anchor);
      }
      extras.append(line);
    }
  }

  function show(record) {
    active = record;
    byId('content').hidden = !active;
    byId('empty').hidden = !!active;
    compact.hidden = !active;
    for (const item of list.children) item.removeAttribute('aria-current');
    if (!active) return;
    compact.value = active.key;
    active.item.setAttribute('aria-current','page');
    const rect = active.item.getBoundingClientRect(), zone = list.getBoundingClientRect();
    if (rect.top < zone.top) list.scrollTop += rect.top - zone.top;
    else if (rect.bottom > Math.min(zone.bottom,innerHeight)) {
      list.scrollTop += rect.bottom - Math.min(zone.bottom,innerHeight);
    }
    renderDescription(active);
    renderFields(active);
    renderExtras(active);
  }
  function applyFilters(preferred,updateUrl = false) {
    const words = clean(search.value).split(/\s+/).filter(Boolean);
    const results = [];
    compact.replaceChildren();
    for (const record of records.values()) {
      const terms = words.filter(word=>!record.index.includes(word));
      record.visibleFields = record.fields.filter(field=>terms.every(word=>field.index.includes(word)));
      record.item.hidden = (filter !== 'all' && record.type !== filter) ||
        (terms.length > 0 && !record.visibleFields.length);
      if (record.item.hidden) continue;
      compact.add(new Option(local(record.data),record.key));
      results.push(record);
    }
    byId('clear').hidden = !search.value;
    document.querySelector('.search kbd').hidden = !!search.value;
    byId('count').textContent = results.length+(results.length === 1 ? t(' result',' resultaat') : t(' results',' resultaten'));
    for (const button of all('[data-filter]')) button.setAttribute('aria-pressed',button.dataset.filter === filter);
    // A precise query should open the owner, even if an earlier pass also
    // mentions the capability in its optional inputs or fallback text.
    const term = words.join(' ');
    const exact = term && results.find(r=>clean(r.data.id) === term ||
      r.fields.some(field=>clean(field.id) === term));
    const named = term && results.find(r=>words.every(word=>r.titleIndex.includes(word)));
    const required = term && results.find(r=>r.data.requires?.some(id=>clean(id) === term));
    show((results.includes(preferred) && preferred) || exact || named || required || results[0]);
    if (updateUrl) reflect();
  }
  function reflect() {
    // Keep searches transient. The link always identifies the selected record.
    const url = new URL(location.href);
    url.hash = active ? active.key : '';
    try { history.replaceState(null,'',url); } catch { /* Optional on file systems. */ }
  }
  function reveal() {
    const top = byId('content').getBoundingClientRect().top;
    if (top < 76 || top > innerHeight-180) byId('content').scrollIntoView({block:'start'});
  }
  function select(record) {
    show(record);
    reflect();
    reveal();
  }
  function followHash() {
    const key = location.hash.slice(1);
    const tip = ['capture','technique'].includes(key) && byId(key);
    if (tip) {
      tip.open = true;
      tip.scrollIntoView({block:'start'});
      tip.querySelector('summary').focus({preventScroll:true});
      return;
    }
    const record = records.get(key);
    if (!record) return;
    filter = 'all';
    search.value = '';
    applyFilters(record);
    reveal();
  }
  byId('browser').hidden = false;
  makeList();
  applyFilters(records.get('pass-bloom'));
  followHash();
  window.addEventListener('hashchange',followHash);
  document.addEventListener('click',event => {
    const same = event.target.closest('a[href^="#"]');
    if (same && same.hash === location.hash && ['#capture','#technique'].includes(same.hash)) followHash();
  });
  compact.onchange = () => select(records.get(compact.value));
  for (const button of all('[data-filter]')) button.onclick = () => {
    filter = button.dataset.filter;
    applyFilters(active,true);
  };
  search.oninput = () => applyFilters(null,true);
  function clearSearch() {
    search.value = '';
    applyFilters(active,true);
    search.focus();
  }
  byId('clear').onclick = clearSearch;
  byId('reset').onclick = () => { filter = 'all'; clearSearch(); };
  window.addEventListener('keydown',event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === '/' && event.target !== search && event.target.tagName !== 'SELECT') {
      event.preventDefault();
      search.focus();
      search.select();
    } else if (event.target === search && event.key === 'Escape') {
      event.preventDefault();
      clearSearch();
    } else if (event.target === search && event.key === 'Enter' && active) {
      byId('name').focus();
    }
  });
  for (const button of all('[data-language]')) button.onclick = () => {
    language = button.dataset.language;
    try { localStorage.setItem('sf-language',language); } catch { /* Optional. */ }
    if (!offline) history.replaceState(null,'',route(location.href));
    const details = document.querySelector('.metadata')?.open;
    labels();
    makeList();
    applyFilters(active);
    if (details && document.querySelector('.metadata')) document.querySelector('.metadata').open = true;
  };
})();
