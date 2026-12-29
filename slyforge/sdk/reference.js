'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const enc = encodeURIComponent;
  const dec = text => { try { return decodeURIComponent(text); } catch { return ''; } };
  const git = 'https://github.com/Mr-Shakos/SafeHouse';
  const params = new URLSearchParams(location.search);
  let pref = '';
  try { pref = localStorage.getItem('sf-language'); } catch { /* Optional. */ }
  let lang = (params.get('lang') || pref || navigator.language || '').toLowerCase().startsWith('nl') ? 'nl' : 'en';
  const t = (en,nl) => lang === 'nl' ? nl : en;
  const l = obj => esc(obj?.[lang] || obj?.en || '');
  const desc = a => esc(t(a.description,a.descriptionNl || a.description));
  const offline = document.getElementById('embedded-sdk');
  const site = offline ? 'https://mr-shakos.github.io/SafeHouse/slyforge/' : '../';
  const home = () => site+'?lang='+lang;
  const lab = () => site+'lab/?lang='+lang;
  const offlineLink = () => offline ? '' : '<div class="actions"><a class="act" href="SlyForge-SDK-Reference-1.1.0.zip" download>'+
    t('Offline reference + all headers · ZIP','Offline naslagwerk + alle headers · ZIP')+'</a></div>';
  let catalog, byName, byFile, byGroup, allSymbols, sourceBase, guideBase, state, timer, tick;
  let clipData = [];
  const query = $('#query'), content = $('#content'), nav = $('#nav');
  let wrapLines=window.matchMedia('(max-width: 850px)').matches;
  const toHeader = h => '#h/'+h.path;
  const toApi = a => '#api/'+enc(a.name);
  const toSource = (h,line) => '#code/'+h.path+(line?'/'+line:'');
  const doc = path => guideBase+path.split('/').map(enc).join('/');
  const file = h => sourceBase+(catalog.includeRoot||catalog.root+'/samples/sdk/include')+'/'+h.path.split('/').map(enc).join('/');
  const direct = (h,n) => file(h)+(n?'#L'+n:'');
  const basename = path => path.split('/').pop();
  const external = (url,text) => '<a href="'+esc(url)+'">'+text+' ↗</a>';
  const navLink = (url,text,extra='') => '<a href="'+url+'">'+text+(extra?'<span>'+extra+'</span>':'')+'</a>';
  const btn = (addr,text,main=false) => '<a href="'+esc(addr)+'" class="act'+(main?' main':'')+'">'+text+'</a>';
  const pill = (url,label) => '<a class="pill mono" href="'+url+'">'+esc(label)+'</a>';
  const tag = text => '<span class="tag">'+esc(text)+'</span>';
  const trail = (...parts) => '<div class="crumbs"><a href="'+home()+'">Studio</a><b>/</b><a href="#home">SDK</a>'+
    parts.map(p=>'<b>/</b>'+p).join('')+'</div>';
  const token = /\/\/.*|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#\s*(?:include|define|ifndef|ifdef|else|endif|if|pragma)|<sly\/[^>]+>|\b(?:[A-Za-z_]\w*|0x[\da-fA-F]+|[0-9]+(?:\.[0-9]*)?[uUfF]?)\b/g;
  const keywords = new Set(('const constexpr static inline auto unsigned signed void int size_t float bool char double long unsigned struct namespace true false if else return fn pub let impl for while enum class noexcept extern typedef using continue break switch case default union try new static_cast reinterpret_cast const_cast nullptr sizeof template type typename virtual mut self match unsafe as from do in').split(' '));
  function color(line) {
    let result='',prev=0;
    for(const match of line.matchAll(token)) {
      const v=match[0],end=match.index+v.length;
      let kind='';
      if(v[0]==='/') kind='cm';
      else if(v[0]==='"'||v[0]==="'"||v[0]==='<') kind='str';
      else if(v[0]==='#'||keywords.has(v)) kind='kw';
      else if(/^[0-9]|^SLY_/.test(v)) kind='num';
      else if(/^\s*\(/.test(line.slice(end))) kind='fn';
      else if(/^\w*(?:_t|[A-Z]\w*)$/.test(v)||/^::/.test(line.slice(end))) kind='ty';
      result+=esc(line.slice(prev,match.index))+(kind?'<span class="'+kind+'">'+esc(v)+'</span>':esc(v));
      prev=end;
    }
    return result+esc(line.slice(prev));
  }
  function copyButton(data){
    const i=clipData.push(data)-1;
    return '<button class="copy" data-copy="'+i+'"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16H3V3h13v1"/></svg>'+t('Copy','Kopiëren')+'</button>';
  }
  function code(text,label,h,focus){
    const rows=text.replace(/\n$/,'').split('\n');
    const body=rows.map((row,i)=>{
      const n=i+1;
      if(!h) return color(row);
      return '<span class="line'+(n===focus?' focus':'')+'"><a href="'+toSource(h,n)+'" class="ln" aria-label="'+
        t('Line ','Regel ')+n+'">'+n+'</a><span>'+color(row)+'</span></span>';
    }).join(h?'':'\n');
    return '<div class="code"><div class="codebar"><span>'+label+'</span>'+
      (h?'<button class="copy wrap-btn" aria-pressed="'+wrapLines+'">'+t('Wrap lines','Regels afbreken')+'</button>':'')+
      copyButton(text)+'</div><pre tabindex="0"'+(h?' class="lines'+(wrapLines?' wrap':'')+'"':'')+
      '><code>'+body+'</code></pre></div>';
  }
  function toast(text){const box=$('#toast');box.textContent=text;box.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>box.classList.remove('show'),2100);}
  async function copy(text) {
    try {
      if(!navigator.clipboard) throw Error();
      await navigator.clipboard.writeText(text);
    } catch {
      const el=document.createElement('textarea');
      el.value=text;el.style.cssText='position:fixed;top:0;left:-5000px';document.body.appendChild(el);el.select();
      let done=false;
      try{done=document.execCommand('copy');}catch{ /* Show manual hint. */ }
      el.remove();
      if(!done){toast(t('Select the code and copy it manually.','Selecteer en kopieer de code handmatig.'));return;}
    }
    toast(t('Copied','Gekopieerd'));
  }
  function chrome(){
    document.documentElement.lang=lang;
    $('#home').href=home();$('#lab').href=lab();
    document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
    query.placeholder=t('Search the SDK','Doorzoek de SDK');
    query.setAttribute('aria-label',query.placeholder);$('#open').setAttribute('aria-label',t('Header list','Headerlijst'));
    const next=navLink('#home',t('Overview','Overzicht'))+navLink('#headers',t('All headers','Alle headers'),catalog.stats.headers)+
      navLink('#api',t('API reference','API-overzicht'),catalog.stats.api)+navLink('#symbols',t('Declarations','Declaraties'),catalog.stats.symbols);
    const groups=catalog.groups.map(g=>'<details open><summary>'+l(g.title)+'</summary>'+catalog.headers.filter(h=>h.group===g.id)
      .map(h=>navLink(toHeader(h),'<span class="fileicon">'+esc(h.path.split('.').pop())+'</span>'+esc(basename(h.path)),h.api.length||'')).join('')+'</details>');
    nav.innerHTML=next+groups.join('')+'<details open><summary>'+t('More','Meer')+'</summary>'+
      navLink(home()+'#start',t('Install Studio','Studio installeren'))+navLink(home()+'#mods',t('Sample projects','Voorbeeldprojecten'))+
      navLink(lab(),'Shader Studio ↗')+navLink(git,'GitHub ↗')+'</details>';
  }
  function mark(url) {
    for(const link of nav.querySelectorAll('a')){
      if(link.getAttribute('href')===url){
        link.setAttribute('aria-current','page');
        if(link.closest('details'))link.closest('details').open=true;
        const top=link.getBoundingClientRect().top-nav.getBoundingClientRect().top;
        if(top<0||top>nav.clientHeight-45) nav.scrollTop+=top-55;
      }else link.removeAttribute('aria-current');
    }
  }
  function draw(title,body,section,reset=true){
    document.title=title+' · SlyForge SDK';
    content.innerHTML='<article>'+body+'</article>';
    mark(section);
    if(reset)window.scrollTo(0,0);
    if(!query.matches(':focus')&&reset)content.focus({preventScroll:true});
  }
  function result(url,name,info,aside='',path=''){
    return '<a class="item" href="'+url+'"><span>'+(path?'<span class="small">'+esc(path)+'</span>':'')+
      '<strong class="mono">'+esc(name)+'</strong>'+(info?'<p>'+info+'</p>':'')+'</span>'+
      (aside?'<span class="side mono">'+esc(aside)+'</span>':'')+'</a>';
  }
  function headerResult(h){return result(toHeader(h),h.path,l(h.summary),lstr(byGroup.get(h.group).title));}
  function apiResult(a,showHeader=false){return result(toApi(a),a.name,desc(a),a.permission,showHeader?(a.header||a.type.toUpperCase()):'');}
  function symbolResult(s){
    const h=byFile.get(s.header);
    return result(toSource(h,s.line),s.qualified||s.name,l(s.note)||esc(s.signature),s.kind+' · L'+s.line,h.path);
  }
  function lstr(obj){return obj?.[lang]||obj?.en||'';}
  function headerCard(h){
    return '<a class="card" href="'+toHeader(h)+'"><div class="path mono">'+esc(h.path)+'</div><h3>'+l(h.title)+'</h3><p>'+
      l(h.summary)+'</p><div class="foot">'+h.symbols.length+' '+t('declarations','declaraties')+
      (h.api.length?'  ·  '+h.api.length+' API':'')+'</div></a>';
  }
  function group(g){
    return '<section class="group" id="group-'+g.id+'"><h2>'+l(g.title)+'</h2><p>'+l(g.summary)+'</p><div class="cards" style="margin-top:16px">'+
      catalog.headers.filter(h=>h.group===g.id).map(headerCard).join('')+'</div></section>';
  }
  function homePage(){
    const stats=catalog.stats, title=t('SDK reference','SDK-naslagwerk');
    const path=(url,name,help)=>'<a href="'+url+'"><h3>'+name+' →</h3><p>'+help+'</p></a>';
    const stat=(url,count,name)=>'<a href="'+url+'"><strong>'+count+'</strong> '+name+'</a>';
    let art='<svg class="art" viewBox="0 0 340 330" aria-hidden="true"><g transform="translate(9 5)">';
    for(let i=0;i<5;i++){
      const d='M35 '+(104+32*i)+'l138 -76 138 76-138 78Z';
      art+='<path d="'+d+'" stroke="#315269" stroke-width="1.5"/><path class="flash" d="'+d+'" stroke="'+(i===2?'#ffcd70':'#68e0db')+'" stroke-width="2.4" style="animation-delay:-'+i*1.1+'s"/>';
    }
    art+='<path d="M35 104v128m138 -204v128m138 -52v128m-138 -50v128" stroke="#396783" stroke-dasharray="3 5"/><path d="m140 90-18 12 18 12m65 -24 18 12-18 12m-24 -33-19 41" stroke="#ffcf77" stroke-width="5"/></g></svg>';
    const body='<div class="hero">'+art+'<div class="eyebrow">SlyForge Studio · C++ / WASM</div><h1>'+title+'</h1><p class="lead">'+
      t('Find the right include, see the exact signature and check what your mod needs to run.',
        'Vind de juiste header, bekijk de exacte functie en controleer wat je mod nodig heeft om te werken.')+'</p>'+
      '<div class="stats">'+stat('#headers',stats.headers,'headers')+stat('#api',stats.api,t('API entries','API-items'))+
      stat('#symbols',stats.symbols,t('declarations','declaraties'))+'</div></div>'+
      offlineLink()+'<h2>'+t('Build your first mod','Bouw je eerste mod')+'</h2><div class="steps">'+
      path(home()+'#start',t('Open a sample','Open een voorbeeld'),t('Install Studio and copy a sample project to your workspace.','Installeer Studio en kopieer een voorbeeld naar je projectmap.'))+
      path('#h/sly/sdk.h',t('Start in C++','Start in C++'),t('Check the runtime version in sly_mod_init and log a message.','Controleer de runtimeversie in sly_mod_init en schrijf een logbericht.'))+
      path(home()+'#mods',t('Play and share','Test en deel'),t('Use F5 in Studio. Review permissions before enabling a .sly3mod in SafeHouse.','Test met F5 in Studio. Controleer de rechten als je een .sly3mod in SafeHouse inschakelt.'))+
      '</div><div class="indexbar"><h2>'+t('What are you building?','Wat wil je maken?')+'</h2><a href="#headers">'+t('All headers','Alle headers')+' →</a></div>'+
      '<div class="cards" style="margin-top:16px">'+['sly/npc.h','sly/vehicle.h','sly/equipment.h','sly/ui.h','sly/animation.h','sly/lighting.h'].map(key=>headerCard(byFile.get(key))).join('')+'</div>'+
      '<h2>Shader Studio</h2><p>'+t('Edit Luna Notte in WebGL 2. Open your .slyn in Studio to test it with F5. The gallery compares recorded game frames for four built-in profiles.',
        'Bewerk Luna Notte in WebGL 2. Open je .slyn in Studio om met F5 te testen. De galerij vergelijkt spelopnamen van vier ingebouwde profielen.')+'</p>'+
      '<div class="actions">'+btn(site+'lab/?preset=luna-notte&strength=65&lang='+lang,t('Edit Luna Notte','Bewerk Luna Notte'),true)+
      btn(site+'lab/guide.html?lang='+lang,t('Setup and rollback','Installatie en herstel'))+
      btn(site+'../shader-studio/?lang='+lang,t('Capture gallery','Spelopnamen'))+'</div>'+
      '<h2>'+t('By topic','Per onderwerp')+'</h2><div class="inline">'+catalog.groups.map(g=>pill('#group/'+g.id,lstr(g.title))).join('')+'</div>'+
      '<h2>'+t('Under the hood','Technische details')+'</h2><p>'+t('In this version, ','In deze versie horen ')+stats.headerApi+
      t(' API entries refer to C++ headers. Other entries cover the development connection and command-line tools.',' API-items bij C++-headers. De overige gaan over de ontwikkelverbinding en de opdrachtregel.')+'</p>'+
      '<div class="actions">'+btn('#api','API →',true)+btn('#api/ipc','JSON-RPC')+btn('#api/cli','CLI')+btn(lab(),'GLSL ↗')+btn(doc('guide/SDK.md'),t('SDK guide ↗','SDK-gids ↗'))+'</div>'+
      '<div class="subtle">'+external(git+'/tree/'+catalog.revision+'/downloads/slyforge-sdk',t('Sources at ','Broncode op ')+catalog.revision.slice(0,7))+'</div>';
    draw(title,body,'#home');
  }
  function headersPage(groupId) {
    const groupItem=byGroup.get(groupId);
    const title=groupItem?lstr(groupItem.title):t('SDK headers','SDK-headers');
    const groups=groupItem?[groupItem]:catalog.groups;
    const body=trail(navLink('#headers','Headers'),...(groupItem?[esc(title)]:[]))+
      '<h1>'+esc(title)+'</h1><p class="lead">'+(groupItem?l(groupItem.summary):
      catalog.stats.publicHeaders+t(' public headers, two internal headers, Rust bindings and a C support file. Start with sly/sdk.h.',' publieke headers, twee interne headers, Rust-bindingen en een C-hulpbestand. Begin bij sly/sdk.h.'))+
      '</p>'+offlineLink()+'<div class="pills">'+catalog.groups.map(g=>pill('#group/'+g.id,lstr(g.title))).join('')+'</div>'+
      (groupItem?'<div class="cards" style="margin-top:24px">'+catalog.headers.filter(h=>h.group===groupId).map(headerCard).join('')+'</div>':groups.map(group).join(''));
    draw(title,body,'#headers');
  }
  function fileTrail(h){return trail(navLink('#headers','Headers'),navLink('#group/'+h.group,l(byGroup.get(h.group).title)),navLink(toHeader(h),esc(basename(h.path))));}
  function examples(h) {
    return h.examples.map(x=>{
      const origin=x.path?external(doc(x.path)+'#L'+x.line+'-L'+x.endLine,esc(x.path)+' · '+x.line+'–'+x.endLine):t('Example fragment','Voorbeeldfragment');
      return '<h3>'+l(x.title)+'</h3>'+code(x.code,origin);
    }).join('');
  }
  function declarations(h) {
    const subsets=new Map();
    h.symbols.forEach(s=>{if(!subsets.has(s.kind))subsets.set(s.kind,[]);subsets.get(s.kind).push(s);});
    const rows=[...subsets].map(([key,list])=>'<details class="declarations"'+(list.length<10?' open':'')+'><summary>'+esc(key)+' · '+list.length+'</summary><div class="members">'+
      list.map(s=>'<div class="decl"><a href="'+toSource(h,s.line)+'"><span class="mono">'+color(s.signature)+'</span><span class="side">L'+s.line+'</span></a>'+
        (s.note||s.comment?'<p>'+ (l(s.note)||esc(s.comment))+'</p>':'')+
        (s.condition||s.access!=='public'||s.api.length?'<div class="inline">'+(s.access!=='public'?tag(s.access):'')+
          (s.condition?tag(s.condition):'')+s.api.map(name=>pill(toApi(byName.get(name)),name)).join('')+'</div>':'')+'</div>').join('')+'</div></details>').join('');
    return '<div class="indexbar"><h2>'+t('Declarations','Declaraties')+' · '+h.symbols.length+'</h2>'+
      btn('#symbols/'+h.path,t('Filter by type','Filter op type'))+'</div><div class="list">'+rows+'</div>';
  }
  function headerPage(h){
    const related=h.related.map(key=>byFile.get(key)).filter(Boolean);
    const body=fileTrail(h)+'<h1 class="mono">'+esc(h.path)+'</h1><p class="lead">'+l(h.summary)+'</p>'+
      '<div class="actions">'+btn(toSource(h),t('View source','Bekijk broncode'),true)+btn(file(h),'GitHub ↗')+
      '<button class="act" data-download="'+esc(h.path)+'">'+t('Download file','Bestand downloaden')+'</button>'+
      (h.guide?btn(doc(h.guide),t('Read guide ↗','Lees de gids ↗')):'')+'</div>'+
      (h.include?code(h.include,t('Include in your mod','Voeg toe in je mod')):'')+
      '<div class="note">'+l(h.usage)+'</div>'+
      (h.limits?'<div class="note"><strong>'+t('Limits and permissions','Grenzen en rechten')+'</strong><p>'+l(h.limits)+'</p></div>':'')+
      (h.examples.length?'<h2>'+t('In practice','In de praktijk')+'</h2>'+examples(h):'')+
      (h.api.length?'<h2>API · '+h.api.length+'</h2><div class="list">'+h.api.map(n=>apiResult(byName.get(n))).join('')+'</div>':'')+
      (related.length?'<h2>'+t('Related files','Gerelateerde bestanden')+'</h2><div class="inline">'+related.map(f=>pill(toHeader(f),f.path)).join('')+'</div>':'')+
      (h.includes.length?'<p class="subtle">'+t('Includes ','Gebruikt ')+h.includes.map(f=>byFile.has(f)?navLink('#h/'+f,esc(f)):esc(f)).join(' · ')+'</p>':'')+
      declarations(h)+'<div class="actions">'+btn(toSource(h),t('Full source','Volledige broncode'))+btn('#headers',t('All headers','Alle headers'))+'</div>';
    draw(h.path,body,toHeader(h));
  }
  function sourcePage(h,line){
    if(!Number.isInteger(line)||line<1||line>h.source.split('\n').length) line=0;
    const declarations=h.symbols.filter(s=>line>=s.line&&line<=s.endLine).sort((a,b)=>(a.endLine-a.line)-(b.endLine-b.line));
    const s=declarations[0];
    const details=s?'<div class="note"><strong class="mono">'+esc(s.qualified)+'</strong> '+esc(s.kind)+(s.note||s.comment?'<p>'+(l(s.note)||esc(s.comment))+'</p>':'')+
      (s.api.length?'<div class="inline">'+s.api.map(name=>pill(toApi(byName.get(name)),name)).join('')+'</div>':'')+'</div>':'';
    draw(h.path+(line?' · L'+line:''),fileTrail(h)+'<div class="row"><h1 class="mono">'+esc(h.path)+'</h1>'+
      '<div class="inline">'+btn(toHeader(h),t('Guide','Uitleg'))+
      '<button class="act" data-download="'+esc(h.path)+'">Download</button>'+btn(direct(h,line),'GitHub ↗')+'</div></div>'+
      '<p class="subtle">'+t('Select a line number to link to it.','Kies een regelnummer voor een directe link.')+'</p>'+
      details+code(h.source,esc(h.path)+(line?' · L'+line:''),h,line),toHeader(h));
    const target=$('.line.focus'),box=$('.lines');
    if(target&&box){
      box.scrollTop=target.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.33;
      if(box.getBoundingClientRect().top>window.innerHeight*.55)box.scrollIntoView({block:'start'});
    }
  }
  const channels = {
    all:()=>t('All types','Alle typen'), helper:()=>t('C++ helpers','C++-hulpfuncties'),
    export:()=>t('Mod callbacks','Modcallbacks'), import:()=>t('Host imports','Hostfuncties'),
    ipc:()=>t('Live tools · IPC','Livetools · IPC'), cli:()=>t('Command line','Opdrachtregel')
  };
  function apiPage(a){
    const h=byFile.get(a.header);
    const tbl = (dt,dd)=>'<dt>'+dt+'</dt><dd>'+dd+'</dd>';
    const lineLinks=h?a.lines.map(n=>navLink(toSource(h,n),esc(h.path)+' · L'+n)).join(' &nbsp; '):'';
    const siblings=h?h.api.map(n=>byName.get(n)):catalog.api.filter(b=>b.type===a.type);
    let at=siblings.indexOf(a);
    const neighbor=i=>siblings[(at+i+siblings.length)%siblings.length];
    const card=trail(navLink('#api','API'),h?navLink(toHeader(h),esc(h.path)):navLink('#api/'+a.type,channels[a.type]()))+
      '<h1 class="mono">'+esc(a.name)+'</h1><p class="lead">'+desc(a)+'</p>'+
      code(a.signature,channels[a.type]())+
      '<div class="row"><div class="inline">'+(h?btn(toHeader(h),esc(h.path)):btn('#api/'+a.type,channels[a.type]()))+
      (h&&a.lines.length?btn(toSource(h,a.lines[0]),t('Go to definition','Naar definitie')):'')+'</div><button class="act" data-link>'+t('Copy link','Link kopiëren')+'</button></div>'+
      '<h2>'+t('Usage','Gebruik')+'</h2>'+code(a.example,t('Example fragment','Voorbeeldfragment'))+
      (h&&h.include?code(h.include,t('Required header','Benodigde header')):'')+
      '<dl class="meta">'+tbl(t('Permission','Machtiging'),esc(a.permission))+tbl('ABI',esc(a.abi))+
      (lineLinks?tbl(t('Declaration','Declaratie'),lineLinks):'')+
      tbl(t('Catalog test','Catalogustest'),esc(a.proof||a.status))+'</dl>'+
      '<h2>'+t('Requirements and limits','Voorwaarden en grenzen')+'</h2><p>'+esc(t(a.limit,a.limitNl||a.limit))+'</p>'+
      '<div class="subtle">'+t('The test reference is from the SDK catalog. Check your target device separately.','De testverwijzing komt uit de SDK-catalogus. Test ook op je doelapparaat.')+'</div>'+
      '<div class="actions">'+(h?.guide?btn(doc(h.guide),t('Full guide ↗','Uitgebreide gids ↗')):'')+
      btn('#api',t('All functions','Alle functies'))+'</div>'+
      (siblings.length>1?'<div class="row next">'+navLink(toApi(neighbor(-1)),'← '+esc(neighbor(-1).name))+
        (siblings.length>2?navLink(toApi(neighbor(1)),esc(neighbor(1).name)+' →'):'')+'</div>':'');
    draw(a.name,card,h?toHeader(h):'#api');
  }
  const option=(value,title,selected)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(title)+'</option>';
  const items=xs=>[...new Set(xs)].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  function listing(data,fn,at,total){
    const max=50,next=(at||0)+max;
    const chunk=data.slice(at,next);
    const panel=$('#results');
    panel.querySelector('.more')?.remove();
    const list=panel.querySelector('.list');
    list.insertAdjacentHTML('beforeend',chunk.map(x=>fn(x)).join(''));
    if(next<total){
      panel.insertAdjacentHTML('beforeend','<button class="act more">'+t('Show more','Meer tonen')+' · '+(total-next)+'</button>');
      $('.more').onclick=()=>listing(data,fn,next,total);
    }
  }
  function showResults(list,fn){
    const box=$('#results');
    if($('#count'))$('#count').textContent=list.length+' '+t('results','resultaten');
    box.innerHTML=list.length?'<div class="list"></div>':'<div class="note">'+t('No matches. Try a shorter search or clear a filter.','Niets gevonden. Probeer een korter woord of wis een filter.')+'</div>';
    if(list.length)listing(list,fn,0,list.length);
  }
  function catalogPage(filter) {
    const active=Object.hasOwn(channels,filter)?filter:'all';
    const title=t('API reference','API-overzicht');
    const permissions=items(catalog.api.map(a=>a.permission));
    draw(title,trail('API')+'<h1>'+title+'</h1><p class="lead">'+
      t('Compare game functions, mod callbacks and development tools. Filter by type or required permissions.','Vergelijk spelfuncties, callbacks en ontwikkeltools. Filter op type of benodigde machtigingen.')+'</p>'+
      '<div class="controls"><select id="type" aria-label="Type">'+Object.keys(channels).map(k=>option(k,channels[k](),k===active)).join('')+
      '</select><select id="perm" aria-label="'+t('Permission','Machtiging')+'">'+option('',t('All permissions','Alle machtigingen'))+
      permissions.map(p=>option(p,p)).join('')+'</select><span id="count" aria-live="polite"></span></div><div id="results"></div>','#api');
    function update(){
      const type=$('#type').value,perm=$('#perm').value;
      showResults(catalog.api.filter(a=>(type==='all'||a.type===type)&&(!perm||a.permission===perm)),a=>apiResult(a,true));
    }
    $('#type').onchange=$('#perm').onchange=update;
    update();
  }
  function symbolPage(filter){
    const title=t('Declarations','Declaraties');
    const types=items(allSymbols.map(s=>s.kind));
    draw(title,trail(title)+'<h1>'+title+'</h1><p class="lead">'+
      t('Jump to any type, field, macro or overload. A declaration on its own does not indicate runtime support.',
        'Open een type, veld, macro of overload in de broncode. Een declaratie op zich zegt niets over ondersteuning in de game.')+'</p>'+
      '<div class="controls"><select id="file" aria-label="Header">'+option('',t('All files','Alle bestanden'))+
      catalog.headers.map(h=>option(h.path,h.path,filter===h.path)).join('')+
      '</select><select id="symKind" aria-label="Type">'+option('',t('All types','Alle typen'))+types.map(k=>option(k,k)).join('')+
      '</select><span id="count" aria-live="polite"></span></div><div id="results"></div>','#symbols');
    const update=()=>showResults(allSymbols.filter(s=>(!$('#file').value||s.header===$('#file').value)&&
      (!$('#symKind').value||s.kind===$('#symKind').value)),symbolResult);
    $('#file').onchange=$('#symKind').onchange=update;
    update();
  }
  function find(text) {
    const words=text.toLowerCase().split(/\s+/).filter(Boolean);
    const matches=[],needle=words.join(' ');
    const consider=(kind,v,primary,second,rest)=>{
      const p=primary.toLowerCase(),s=second.toLowerCase(),all=p+' '+s+' '+rest.toLowerCase();
      if(!words.every(word=>all.includes(word)))return;
      const weight=p===needle?0:p.startsWith(needle)?1:p.includes(needle)?2:s.includes(needle)?3:4;
      matches.push({kind,v,rank:weight*4+kind});
    };
    for(const h of catalog.headers)consider(0,h,basename(h.path),h.path+' '+lstr(h.title),Object.values(h.summary).join(' ')+' '+Object.values(h.usage).join(' '));
    for(const a of catalog.api)consider(1,a,a.name,a.signature,[a.description,a.descriptionNl,a.permission,a.header,a.abi,a.type].join(' '));
    for(const s of allSymbols)consider(2,s,s.name,s.qualified,[s.signature,s.header,s.note?.en,s.note?.nl,s.comment].join(' '));
    matches.sort((a,b)=>a.rank-b.rank);
    const title=t('Search','Zoeken');
    draw(title,trail(title)+'<h1>'+title+'</h1><div class="controls"><div class="switch" id="search-type">'+
      ['All','Headers','API',t('Symbols','Symbolen')].map((label,i)=>'<button data-section="'+(i-1)+'" aria-pressed="'+(i===0)+'">'+(i===0?t('All','Alles'):label)+'</button>').join('')+
      '</div><span id="count" aria-live="polite"></span></div><div id="results"></div>','',true);
    function apply(kind) {
      document.querySelectorAll('[data-section]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.section===kind)));
      showResults(matches.filter(m=>kind<0||m.kind===kind),m=>m.kind===0?headerResult(m.v):m.kind===1?apiResult(m.v,true):symbolResult(m.v));
    }
    $('#search-type').onclick=e=>{const b=e.target.closest('button');if(b)apply(+b.dataset.section);};
    apply(-1);
  }
  function expand(show){
    $('#open').setAttribute('aria-expanded',String(show));$('#rail').classList.toggle('expanded',show);
    if(show)mark(nav.querySelector('[aria-current]')?.getAttribute('href')||'#home');
  }
  function render(){
    clearTimeout(tick);
    clipData=[];
    expand(false);
    const hash=location.hash.slice(1)||'home';
    const [page,...parts]=hash.split('/');
    const key=dec(parts.join('/'));
    const h=byFile.get(key);
    query.value=page==='search'?key:'';
    if(page==='home')homePage();
    else if(page==='headers'||(page==='group'&&byGroup.has(key)))headersPage(key);
    else if(page==='h'&&h)headerPage(h);
    else if(page==='api'&&byName.has(key))apiPage(byName.get(key));
    else if(page==='api'&&(!key||Object.hasOwn(channels,key)))catalogPage(key);
    else if(page==='symbols')symbolPage(key);
    else if(page==='search'&&key.trim())find(key);
    else if(page==='code'&&(h||byFile.has(parts.slice(0,-1).join('/')))){
      const head=h||byFile.get(parts.slice(0,-1).join('/'));
      sourcePage(head,h?0:Number(parts[parts.length-1]));
    }else{
      draw('SDK',trail('SDK')+'<h1>'+t('Page not found','Pagina niet gevonden')+'</h1><div class="actions">'+btn('#home',t('SDK overview','SDK-overzicht'),true)+'</div>','');
    }
    state=hash;
  }
  function search(){
    const term=query.value.trim();
    const hash=term?'#search/'+enc(term):'#home';
    if(!state.startsWith('search/')&&term)history.pushState(null,'',hash);
    else history.replaceState(null,'',hash);
    render();
  }
  function input(){
    clearTimeout(tick);
    const val=query.value;
    tick=setTimeout(()=>{
      const index=query.selectionStart;
      search();
      query.value=val;
      query.setSelectionRange(index,index);
    },100);
  }
  async function load(){
    if(offline)catalog=JSON.parse(offline.textContent);
    else{
      const res=await fetch('index.json?v=7efe07b',{cache:'no-cache'});
      if(!res.ok)throw Error('catalog');
      catalog=await res.json();
    }
    if(catalog.schema!==1||!/^[a-f\d]{40}$/.test(catalog.revision))throw Error('schema');
    byFile=new Map(catalog.headers.map(h=>[h.path,h]));
    byName=new Map(catalog.api.map(a=>[a.name,a]));
    byGroup=new Map(catalog.groups.map(g=>[g.id,g]));
    allSymbols=catalog.headers.flatMap(h=>h.symbols.map(s=>({...s,header:h.path})));
    sourceBase=git+'/blob/'+catalog.revision+'/';
    guideBase=sourceBase+catalog.root+'/';
    chrome();render();
    document.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>{
      lang=b.dataset.lang;
      try{localStorage.setItem('sf-language',lang);}catch{ /* Optional. */ }
      if(!offline){const url=new URL(location.href);url.searchParams.set('lang',lang);history.replaceState(null,'',url);}
      chrome();render();
    });
    query.addEventListener('focus',()=>expand(false));
    query.oninput=input;
    query.onkeydown=e=>{
      if(e.key==='Enter'||e.key==='ArrowDown'){
        if(!query.value.trim())return;
        e.preventDefault();
        if(state!=='search/'+enc(query.value.trim()))search();
        const first=$('#results a');
        if(e.key==='Enter')first?.click();else first?.focus();
      }
    };
    $('#open').onclick=()=>expand(!$('#rail').classList.contains('expanded'));
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        expand(false);
        if(document.activeElement===query){
          e.preventDefault();query.value='';query.blur();
          if(state.startsWith('search/'))search();
        }
      }
      if((e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&document.activeElement!==query)||
         ((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){
        e.preventDefault();query.focus();query.select();
      }
    });
    document.addEventListener('click',e=>{
      const btn=e.target.closest('button'),link=e.target.closest('a');
      if(!e.target.closest('aside')||link)expand(false);
      if(btn?.hasAttribute('data-copy'))copy(clipData[+btn.dataset.copy]);
      if(btn?.hasAttribute('data-link'))copy(location.href);
      if(btn?.classList.contains('wrap-btn')){
        const box=$('.lines'),target=$('.line.focus');
        wrapLines=!wrapLines;
        btn.setAttribute('aria-pressed',String(wrapLines));
        box.classList.toggle('wrap',wrapLines);
        if(target)box.scrollTop+=target.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.33;
      }
      if(btn?.hasAttribute('data-download')){
        const h=byFile.get(btn.dataset.download);
        const url=URL.createObjectURL(new Blob([h.source],{type:'text/plain;charset=utf-8'}));
        const dl=document.createElement('a');dl.href=url;dl.download=basename(h.path);dl.click();
        setTimeout(()=>URL.revokeObjectURL(url),1200);
      }
      if(link&&link.getAttribute('href')===location.hash&&link.getAttribute('href').startsWith('#'))render();
    });
    window.addEventListener('hashchange',render);
  }
  load().catch(()=>{
    content.innerHTML='<h1>'+t('SDK unavailable','SDK niet beschikbaar')+'</h1><p class="lead">'+t('The reference could not load. Retry or open the source directly.','De handleiding kon niet laden. Probeer opnieuw of bekijk de bron op GitHub.')+'</p><div class="actions">'+
      btn(git+'/tree/main/tools/SlyForgeSDK/guest/include','GitHub ↗',true)+'</div>';
    $('#query').disabled=true;
  });
})();
