'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const read = key => { try { return localStorage.getItem(key); } catch { return ''; } };
  const write = (key, value) => { try { localStorage.setItem(key,value); } catch { /* Optional preference */ } };
  const src = new URL(location.href);
  let lang = (src.searchParams.get('lang') || read('sf-language') || navigator.language || '').toLowerCase().startsWith('nl') ? 'nl' : 'en';
  const t = (en,nl) => lang === 'nl' ? nl : en;
  const number = n => String(n+1).padStart(2,'0');
  const normal = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const query = $('#query'), list = $('#topics'), main = $('#chapter'), toggle = $('#toggle');
  const mobile = window.matchMedia('(max-width: 860px)');
  let chapters, index = 0, selected = '', toast, progress = new Set((read('sf-guide-review-v1') || '').split(',').filter(Boolean));
  const groups = [
    ['start','Start','Start'], ['easy','Logic Studio','Logic Studio'], ['advanced','Code and worlds','Code en werelden'],
    ['play','Test and share','Testen en delen'], ['graphics','Rendering and help','Beeld en hulp']
  ];

  const subtopics = new Map([
    ['canal','levels'], ['triggers','nodes'], ['shader-live','shaders'], ['shader-import','shaders']
  ]);
  const indexFile = location.protocol === 'file:' ? 'index.html' : '';
  const routeTo = (folder, suffix = '') => '../' + folder + indexFile + '?lang=' + lang + suffix;
  function keepTopic(url) {
    const fragment = url.hash.slice(1);
    if (subtopics.get(fragment) !== selected && !(selected === 'nodes' && fragment.startsWith('nodes/')))
      url.hash = selected;
  }

  function setup() {
    document.documentElement.lang = lang;
    $('.handbook').textContent = t('Handbook','Handleiding');
    $('#skip').textContent = t('Skip to chapter','Naar hoofdstuk');
    $('#home').href = routeTo('', '#studio-120');
    $('#sdk').href = routeTo('sdk/');
    $('#lab').href = routeTo('lab/', '&preset=balanced&sample=studio-v2');
    document.querySelectorAll('[data-lang]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.lang === lang)));
    query.placeholder = t('Search the handbook','Zoek in de gids');
    query.setAttribute('aria-label',query.placeholder);
    list.setAttribute('aria-label',t('Chapters','Hoofdstukken'));
    toggle.setAttribute('aria-label',list.getAttribute('aria-label'));
    const other = handbook(lang === 'nl' ? 'en' : 'nl');
    chapters = handbook(lang).map((c,i) => {
      const temp = document.createElement('template');
      temp.innerHTML = c.html + other[i].html;
      c.heading = normal([c.id, c.title, other[i].title].join(' '));
      c.search = normal([c.title, c.label, c.lead, c.tags, other[i].title, other[i].lead, temp.content.textContent, c.id==='nodes'?nodeCatalog.flat().join(' '):''].join(' '));
      return c;
    });
  }

  function expand(on) {
    list.classList.toggle('open',on);
    toggle.setAttribute('aria-expanded',String(on));
  }

  function navigation() {
    const words = normal(query.value).trim().split(/\s+/).filter(Boolean);
    let links = '', count = 0;
    // Keep chapter numbers stable while putting title matches before cross-links.
    const order = chapters.map((chapter,i) => i);
    if (words.length) {
      const rank = i => words.every(word => chapters[i].heading.includes(word)) ? 0 : 1;
      order.sort((a,b) => rank(a) - rank(b));
    }
    for (const i of order) {
      const chapter = chapters[i];
      if (!words.every(word => chapter.search.includes(word))) continue;
      const group = groups.find(g=>g[0]===chapter.id);
      if (!words.length && group) links += '<h2>' + t(group[1],group[2]) + '</h2>';
      const canal = chapter.id==='levels' && /blue[ -]?(hour|harbou?r)|afterglow|venice canal|venice-blue-hour/i.test(query.value);
      const triggers = chapter.id==='nodes' && /alarm|intellisense|ctrl\+spa|f7|eigen trigger|custom trigger|send trigger|trigger versturen/i.test(query.value);
      const install = chapter.id==='shaders' && /import|shader-engine|shader.*(install|activer)/i.test(query.value);
      const live = chapter.id==='shaders' && /live|auto apply|automatisch toepassen|start game|spel starten|fixed camera|vaste camera/i.test(query.value);
      const route = canal ? 'canal' : triggers ? 'triggers' : install ? 'shader-import' : live ? 'shader-live' : chapter.id;
      const title = canal ? 'Venice Canal' : triggers ? t('Alarm and IntelliSense','Alarm en IntelliSense') :
        install ? t('Install a shader','Een shader installeren') : live ? t('Live shader test','Shaders live testen') : chapter.title;
      links += '<a href="#'+route+'"'+(chapter.id===selected?' aria-current="page"':'')+'><span>'+number(i)+'</span>'+title+'</a>';
      count++;
    }
    const label = count ? count + ' ' + (count===1 ? t('chapter','hoofdstuk') : t('chapters','hoofdstukken')) : t('No results','Niets gevonden');
    list.innerHTML = (words.length ? '<h2 role="status">'+label+'</h2>' : '') + links +
      (!count ? '<p>'+ t('Try “F5”, “GLB” or “PAL”.','Probeer “F5”, “GLB” of “PAL”.')+'</p>' : '') +
      '<div class="more"><a href="'+routeTo('sdk/', '#api')+'">SDK · API ↗</a><a href="'+$('#lab').href+'">Shader Studio ↗</a>' +
      '<a href="../#download">'+t('Studio 1.2.0 · Downloads','Studio 1.2.0 · Downloads')+' ↗</a></div>';
    const current = list.querySelector('[aria-current]');
    if (words.length) list.scrollTop = 0;
    else if (!mobile.matches && current) {
      const b = current.getBoundingClientRect(), l = list.getBoundingClientRect();
      if (b.top < l.top || b.bottom > l.bottom) list.scrollTop += b.top - l.top - l.height/2;
    }
  }

  function page(focus = true) {
    const [id,kind] = location.hash.slice(1).split('/');
    const section = subtopics.get(id);
    index = Math.max(0,chapters.findIndex(c => c.id===(section||id)));
    const chapter = chapters[index];
    selected = chapter.id;
    query.value = '';
    expand(false);
    navigation();
    document.title = chapter.title + ' · SlyForge Studio 1.2.0';
    const sibling = (i, label) => '<a href="#'+chapters[i].id+'"><small>'+label+'</small>'+chapters[i].title+'</a>';
    main.innerHTML =
      '<div class="meta"><span>'+number(index)+' / '+chapters.length+'</span><span class="tag '+chapter.version+'">'+chapter.label+'</span>'+
      '<button class="copy" id="copy"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 15l6-6m-2-3 2-2a4.25 4.25 0 0 1 6 6l-4 4a4.25 4.25 0 0 1-6 0m0 4-2 2a4.25 4.25 0 0 1-6-6l4-4a4.25 4.25 0 0 1 6 0"/></svg>'+t('Copy link','Kopieer link')+'</button></div>'+
      '<h1>'+chapter.title+'</h1><p class="lead">'+chapter.lead+'</p>' + chapter.html +
      '<div class="bottom">'+(index ? sibling(index-1,t('← Previous','← Vorige')) : '') +
      (index+1 < chapters.length ? sibling(index+1,t('Next →','Volgende →')) : sibling(0,t('Start again ↑','Terug naar start ↑'))) + '</div>';
    $('#copy').onclick = copyLink;
    if ($('[data-practice]')) practice();
    if ($('[data-review]')) checklist();
    if ($('[data-catalog]')) catalog(kind);
    if ($('[data-counter]')) counter();
    if (focus) main.focus({preventScroll:true});
    if (section) document.getElementById(id).scrollIntoView();
    else window.scrollTo(0,0);
  }

  async function copyLink() {
    const url = new URL(location.href);
    url.searchParams.set('lang',lang);
    keepTopic(url);
    try {
      await navigator.clipboard.writeText(url.href);
      $('#feedback').textContent = t('Chapter link copied','Hoofdstuklink gekopieerd');
      clearTimeout(toast);
      toast = setTimeout(()=> { $('#feedback').textContent = ''; },2000);
    } catch { window.prompt(t('Copy this link','Kopieer deze link'),url.href); }
  }

  function catalog(kind) {
    const root = $('[data-catalog]');
    root.className='practice catalog';
    let current = nodeCatalog.find(c=>c[0]===kind);
    const name = row => t(row[3],row[2]);
    root.innerHTML = '<div class="filter"><input type="search" autocomplete="off" spellcheck="false"><select></select></div>'+
      '<div class="readout"><small role="status"></small><button id="all"></button></div><div class="found"></div><button id="more-nodes"></button>';
    const input = root.querySelector('input'), menu = root.querySelector('select');
    input.placeholder = t('Find a node, e.g. timer','Zoek een knoop, bv. timer');
    input.setAttribute('aria-label',input.placeholder);
    menu.setAttribute('aria-label',t('Node group','Groep knopen'));
    menu.add(new Option(t('All groups','Alle groepen'),''));
    for (const [id,g] of Object.entries(nodeGroups)) menu.add(new Option(g[lang],id));
    $('#all').textContent = t('Clear filters','Wis filters');
    const more = $('#more-nodes');
    let limit = 3;
    const show = () => {
      const results = [...root.querySelectorAll('.found a')];
      results.forEach((a,i)=>a.hidden=i>=limit);
      more.hidden=limit>=results.length;
      more.textContent=t('Show more nodes','Toon meer knopen')+' ('+Math.min(limit,results.length)+' / '+results.length+')';
    };
    more.onclick = () => {
      const first = root.querySelector('.found a[hidden]');
      limit+=6;
      show();
      first?.focus({preventScroll:true});
    };
    const update = () => {
      const words = normal(input.value).trim().split(/\s+/);
      const nodes = current ? [current] : nodeCatalog.filter(row => (!menu.value || row[1]===menu.value) &&
        words.every(word => normal(row.join(' ')).includes(word)));
      root.querySelector('small').textContent = nodes.length + t(' matches',' gevonden');
      const found = root.querySelector('.found');
      found.replaceChildren();
      if (!nodes.length) found.textContent=t('Try a different group or name.','Probeer een andere groep of naam.');
      for (const row of nodes) {
        const a = document.createElement('a');
        a.href = '#nodes/'+row[0];
        a.dataset.group = row[1];
        if (row===current) a.setAttribute('aria-current','location');
        const title=document.createElement('strong'), descr=document.createElement('span'), group=document.createElement('span');
        title.textContent=name(row)+' →'; descr.textContent=t(row[5],row[4]);
        group.textContent=nodeGroups[row[1]][lang]+' · '+row[0];
        a.append(group,title,descr); found.append(a);
      }
      show();
    };
    const resetUrl=()=>{ current=null;limit=3;if (location.hash!=='#nodes') history.replaceState(null,'','#nodes'); };
    input.oninput=menu.onchange=()=>{ resetUrl();update(); };
    $('#all').onclick=()=>{input.value=menu.value='';resetUrl();update();input.focus();};
    if (current) {input.value=current[0];menu.value=current[1];}
    update();
  }

  function counter() {
    const root = $('[data-counter]');
    root.className='practice';
    root.innerHTML='<small>'+t('Browser exercise · score','Browseroefening · score')+'</small>'+
      '<h2>'+t('Test the condition','Test de voorwaarde')+'</h2>'+
      '<p>'+t('Add one visit. When does the Equal node return True?','Voeg een bezoek toe. Wanneer geeft Gelijk aan de waarde Ja?')+'</p>'+
      '<div class="readout"><strong id="points"></strong><span id="condition"></span></div>'+
      '<progress max="100" value="0" aria-label="Score"></progress>'+
      '<div class="readout"><button id="point">'+t('Visit +25','Bezoek +25')+'</button><button id="zero">'+t('New world','Nieuwe wereld')+'</button></div>';
    let score=0;
    const update=()=>{
      $('#points').textContent='Score '+score;
      $('#condition').textContent=t('Equal to 100? ','Gelijk aan 100? ')+(score===100?t('True','Ja'):t('False','Nee'));
      root.querySelector('progress').value=Math.min(score,100);
    };
    $('#point').onclick=()=>{score+=25;update();};
    $('#zero').onclick=()=>{score=0;update();};
    $('#points').parentElement.setAttribute('role','status');
    update();
  }

  // A slice through the spherical trigger with X=Z=0 and the beacon at Y=500.
  // This is a browser exercise. It never writes to a project or a game profile.
  function practice() {
    const root = $('[data-practice]');
    root.className = 'practice';
    root.innerHTML = '<small>'+t('Browser exercise · top view','Browseroefening · bovenaanzicht')+'</small>'+
      '<h2>'+t('Cross the boundary','Steek de grens over')+'</h2>'+
      '<p>'+t('Move the player along Y. The beacon sits at 500 cm. Keep X and Z at zero. Change the radius to see where a visit begins.',
        'Schuif de speler langs Y. Het baken staat op 500 cm. X en Z blijven nul. Verander de straal om te zien waar een bezoek begint.')+'</p>'+
      '<svg viewBox="0 0 550 240" class="map" aria-hidden="true">'+
      '<defs><pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse" x="25" y="20"><path d="M0 25V0H25" fill="none" stroke="#30455b"/></pattern></defs>'+
      '<rect width="550" height="240" fill="url(#grid)"/>'+
      '<path stroke="#8195b4" stroke-dasharray="4 5" d="M25 120H525"/>'+
      '<circle id="zone" fill="#ffca6614" stroke="#ffca66" stroke-dasharray="5 4" stroke-width="2" cx="275" cy="120" r="75"/>'+
      '<path d="M275 105l14 24-14-5-14 5Z" fill="#ffca66"/>'+
      '<circle id="player" cx="25" cy="120" r="9" stroke="#081220" stroke-width="3" fill="#68e0db"/>'+
      '<g fill="#bed0df" font-size="17"><text x="17" y="218">0</text><text x="532" y="218" text-anchor="end">1000 cm</text></g></svg>'+
      '<label class="bar"><span>'+t('Player','Speler')+' · Y</span><output id="yValue" for="y"></output><input type="range" id="y" min="0" max="1000" step="25" value="0"></label>'+
      '<label class="bar"><span>'+t('Radius','Straal')+'</span><output id="radiusValue" for="radius"></output><input type="range" id="radius" min="25" max="225" step="25" value="150"></label>'+
      '<div class="readout"><p role="status" id="visit"></p><button id="restart">'+t('Reset','Opnieuw')+'</button></div>';
    let inside = false, visits = 0;
    const update = () => {
      const y = Number($('#y').value), radius = Number($('#radius').value);
      const near = Math.abs(y-500) <= radius;
      if (near && !inside) visits++;
      inside = near;
      $('#zone').setAttribute('r',radius/2);
      $('#player').setAttribute('cx',25+y/2);
      $('#yValue').textContent = y+' cm';
      $('#radiusValue').textContent = radius+' cm';
      $('#visit').textContent = (near?t('Beacon found!', 'Baken gevonden!'):t('Outside','Buiten bereik')) + ' · '+visits+' '+(visits===1?t('visit','bezoek'):t('visits','bezoeken'));
    };
    root.oninput = update;
    $('#restart').onclick = () => {
      $('#y').value='0';
      $('#radius').value='150';
      visits=0;
      update();
    };
    update();
  }

  function checklist() {
    const root=$('[data-review]');
    const labels = [
      t('Edition and version match','Regio en versie kloppen'),
      t('Permissions reviewed','Rechten gecontroleerd'),
      t('Effect visible in game','Effect zichtbaar in het spel'),
      t('Original behaviour restored','Origineel gedrag hersteld')
    ];
    root.className='practice';
    root.innerHTML='<small>'+t('Personal checklist','Persoonlijke controlelijst')+'</small>'+
      '<h2>'+t('Test each supported edition','Test elke ondersteunde regio')+'</h2>'+
      '<p>'+t('Tick only what you have tested. This list stays in this browser when local storage is available. It cannot see your game.',
        'Vink alleen aan wat je hebt getest. De lijst blijft in deze browser als lokale opslag beschikbaar is. De lijst leest je spel niet uit.')+'</p>'+
      '<div class="editions">'+['PAL','USA'].map(region=>'<fieldset><legend>'+region+'</legend>'+
        labels.map((label,i)=>'<label><input type="checkbox" value="'+region+i+'" '+ (progress.has(region+i)?'checked':'')+'>'+label+'</label>').join('')+'</fieldset>').join('')+'</div>'+
      '<div class="readout"><p id="count" role="status"></p><button id="clear">'+t('Clear list','Wis lijst')+'</button></div>';
    const sync=()=>{
      progress = new Set([...root.querySelectorAll('input:checked')].map(box=>box.value));
      $('#count').textContent = progress.size+' / 8 '+t('checked','aangevinkt');
    };
    const persist=()=>{ sync(); write('sf-guide-review-v1',[...progress].join(',')); };
    root.onchange = persist;
    $('#clear').onclick=()=>{root.querySelectorAll('input').forEach(box=>box.checked=false);persist();};
    sync();
  }

  query.oninput = () => { expand(true); navigation(); };
  query.onfocus = () => expand(true);
  query.onkeydown = event => {
    if (event.key === 'Enter') list.querySelector('a[href^="#"]')?.click();
    if (event.key === 'ArrowDown') { event.preventDefault(); list.querySelector('a')?.focus(); }
  };
  toggle.onclick = () => expand(!list.classList.contains('open'));
  document.addEventListener('keydown',event => {
    if (event.key==='/' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.target.matches('input,select')) {
      event.preventDefault(); query.focus(); query.select();
    }
    if (event.key==='Escape') {
      query.value=''; expand(false); navigation();
      if (mobile.matches) toggle.focus(); else query.blur();
    }
  });
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a');
    if (!event.target.closest('aside')) expand(false);
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (anchor.id==='skip') { event.preventDefault(); main.focus(); window.scrollTo(0,0); return; }
    if (anchor.getAttribute('href') === location.hash) { event.preventDefault(); page(); }
  });
  document.querySelectorAll('[data-lang]').forEach(button => button.onclick = () => {
    lang = button.dataset.lang;
    write('sf-language',lang);
    const url=new URL(location.href);
    url.searchParams.set('lang',lang);
    keepTopic(url);
    history.replaceState(null,'',url);
    setup(); page();
  });
  window.addEventListener('hashchange',()=>page());
  setup(); page(false);
})();
