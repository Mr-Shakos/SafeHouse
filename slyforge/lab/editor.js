(() => {
  'use strict';
  const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
  const example=window.studioExample,pack=window.studioPack;
  const code=$('#code'),colors=$('#colors'),numbers=$('.numbers');
  const files={},places={};
  let active='post.frag',dirty=false,valid=false,changed=false,rendered=false,pending=false;
  let language=new URL(location.href).searchParams.get('lang');
  try {language=language||localStorage.getItem('sf-language');} catch{}
  language=language==='nl'?'nl':'en';
  const tr=(en,nl)=>language==='nl'?nl:en;
  let diagnostic=['',''],failure;
  const image=$('#reference'),canvas=$('#output'),split=$('#split'),strength=$('#strength');
  const renderer=window.frameRenderer(canvas,image);
  const pause=$('#pause');
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show() {
    $('#log').textContent=tr(...diagnostic);
    $('#goto').hidden=!failure?.file;
    $('#goto').textContent=failure?.file?failure.file+':'+failure.line:'';
    $('.diagnostic').classList.toggle('bad',!!failure);
    $('#indicator').classList.toggle('ok',valid);
    $('#slyn').disabled=!rendered&&!changed;
    $('#mod').disabled=!valid||pending;
    pause.textContent=paused?tr('Play','Afspelen'):tr('Pause','Pauze');
    pause.setAttribute('aria-pressed',String(paused));
  }
  function status(en,nl,error=null) {
    diagnostic=[en,nl];failure=error;show();
  }
  function lang(value) {
    language=value;
    document.documentElement.lang=value;
    $$('[data-nl]').forEach(node=>{
      node.dataset.en??=node.textContent;
      node.textContent=tr(node.dataset.en,node.dataset.nl);
    });
    $$('[data-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.language===value)));
    $('#home').href=$('#back').href='../?lang='+value+'#shaders';
    $('#frame').setAttribute('aria-label',tr('Frame','Beeld'));
    try {localStorage.setItem('sf-language',value);} catch{}
    const url=new URL(location.href);url.searchParams.set('lang',value);history.replaceState(null,'',url);
    show();
  }
  for(const button of $$('[data-language]'))button.onclick=()=>lang(button.dataset.language);
  const highlights=/(?:\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$))|\b(?:[a-zA-Z_]\w*)\b|(?:\b\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/g;
  function paint() {
    const text=code.value;
    const size=pack.bytes(text).length;
    const count=text.split('\n').length;
    $('#size').textContent=size.toLocaleString(language)+' B / 16 KiB';
    if(size>16384) {
      colors.textContent=text;
    } else {
      const buf=document.createDocumentFragment();
      let from=0;
      for(const token of text.matchAll(highlights)){
        const part=token[0],start=token.index,end=start+part.length;
        const type=part[0]==='/'?'comment':/^[\d.]/.test(part)?'val':
          /^(float|[biu]?vec[234]|mat[234]|bool|int|void|uint)$/.test(part)?'type':
          /^(if|else|return|for|const|true|false|break|continue)$/.test(part)?'word':
          /^(time|pixel|uv|rgb)$/.test(part)?'api':
          /^\s*\(/.test(text.slice(end,end+15))?'func':'';
        if(!type)continue;
        if(start>from)buf.append(text.slice(from,start));
        const el=document.createElement('span');el.className=type;el.textContent=part;buf.append(el);from=end;
      }
      buf.append(text.slice(from)+'\n');colors.replaceChildren(buf);
    }
    numbers.textContent=Array.from({length:count},(_,i)=>i+1).join('\n')+'\n';
    const wrap=$('#document').clientWidth<588;
    $('#document').classList.toggle('wrap',wrap);
    if(code.wrap!==(wrap?'soft':'off'))code.wrap=wrap?'soft':'off';
    const style=getComputedStyle(code);
    colors.style.paddingRight=(parseFloat(style.paddingRight)+code.offsetWidth-code.clientWidth)+'px';
    colors.style.paddingBottom=(parseFloat(style.paddingBottom)+code.offsetHeight-code.clientHeight)+'px';
    scroll();position();
  }
  function position(){
    const lead=code.value.substring(0,code.selectionStart);
    $('#position').textContent='Ln '+lead.split('\n').length+' · Col '+(lead.length-lead.lastIndexOf('\n'));
  }
  function scroll() {
    colors.scrollTop=code.scrollTop;colors.scrollLeft=code.scrollLeft;numbers.scrollTop=code.scrollTop;
  }
  function select(name,restore=true) {
    if(restore)places[active]=[code.selectionStart,code.selectionEnd,code.scrollTop,code.scrollLeft];
    active=name;code.value=files[name];code.setAttribute('aria-label',name);
    for(const tab of $$('[data-file]')){
      const on=tab.dataset.file===name;
      tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;
      if(on)$('#document').setAttribute('aria-labelledby',tab.id);
    }
    const [a,b,t,l]=places[name]||[0,0,0,0];
    code.setSelectionRange(a,b);code.scrollTop=t;code.scrollLeft=l;
    paint();
  }
  for(const tab of $$('[data-file]')) {
    tab.onclick=()=>select(tab.dataset.file);
    tab.onkeydown=e=>{
      const list=$$('[data-file]');
      const step={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(!step)return;
      e.preventDefault();
      const next=list[(list.indexOf(tab)+step+list.length)%list.length];
      next.click();next.focus();
    };
  }
  $('#goto').onclick=()=>{
    if(!failure?.file)return;
    const {file,line}=failure;
    select(file);
    const lines=code.value.split('\n');
    const before=lines.slice(0,line-1);
    const index=before.length?before.join('\n').length+1:0;
    code.focus();
    code.setSelectionRange(index,index+(lines[line-1]||'').length);
    if(code.wrap==='off')code.scrollTop=Math.max(0,(line-4)*parseFloat(getComputedStyle(code).lineHeight));
    else {
      const meter=document.createElement('span');
      meter.textContent=before.join('\n')+'\n';
      colors.prepend(meter);
      const range=document.createRange();range.selectNodeContents(meter);
      code.scrollTop=Math.max(0,range.getBoundingClientRect().height-55);
      meter.remove();
    }
    scroll();position();
  };
  function apply(){
    valid=false;rendered=true;
    if(!renderer||rendererLost) {
      status('WebGL 2 unavailable. Save your project to test it in Studio.',
             'WebGL 2 is niet beschikbaar. Bewaar je project om het in Studio te testen.',{});
      return;
    }
    try {
      const animated=renderer.run(files);
      pause.disabled=!animated;valid=true;
      $('#scene').classList.add('ready');
      status('WebGL 2 · Applied. Test in Studio before sharing.',
             'WebGL 2 · Toegepast. Test in Studio vóór je deelt.');
    } catch(e) {
      status(e.en||e.message,e.nl||e.message,e);
    }
  }
  let rendererLost=false;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();rendererLost=true;valid=false;
    status('Graphics context lost. Save the project, then reload.',
           'Grafische verbinding verbroken. Bewaar je project en herlaad de pagina.',{});
  });
  const preset=$('#preset');
  function load(name) {
    if(name==='edit')return;
    for(const key of pack.names){files[key]=example.project['src/'+key];delete places[key];}
    if(name==='ink'||name==='ripple')files['post.frag']=example[name];
    if(name==='plain')files['post.frag']='vec3 sfShade(vec3 rgb, vec2 uv) {\n    return rgb;\n}\n';
    preset.value=name;dirty=false;changed=false;select('post.frag',false);apply();
  }
  const confirm=$('#replace');
  function tryReplace(next) {
    if(!dirty){load(next);return;}
    preset.value='edit';
    confirm.returnValue='';
    confirm.onclose=()=>{if(confirm.returnValue==='replace')load(next);};
    confirm.showModal();
  }
  $('#reset').onclick=()=>tryReplace('lantern');
  preset.onchange=()=>tryReplace(preset.value);
  $('#apply').onclick=apply;
  function edited() {
    files[active]=code.value;paint();valid=false;dirty=true;changed=true;preset.value='edit';
    status('Apply to refresh the preview. The last valid frame stays visible.',
           'Klik op Toepassen voor een nieuw beeld. De vorige versie blijft zichtbaar.');
  }
  code.addEventListener('input',edited);
  code.addEventListener('scroll',scroll);
  for(const event of ['keyup','click','select','selectionchange'])code.addEventListener(event,position);
  code.onkeydown=e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();apply();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('#slyn').click();}
  };
  if('ResizeObserver' in window)new ResizeObserver(paint).observe(code);
  window.addEventListener('resize',paint);
  function frame() {
    renderer?.load();
    pending=false;show();
  }
  $('#frame').onchange=e=>{
    pending=true;valid=false;
    status('Loading frame…','Spelbeeld laden…');
    image.src='../../shader-studio/Shots/opengl-Standard-'+e.target.value+'.png';
  };
  image.onload=()=>{frame();apply();};
  image.onerror=()=>{
    pending=false;valid=false;
    status('Frame unavailable. Check your connection.','Beeld niet beschikbaar. Controleer je verbinding.',{});
  };
  pause.onclick=()=>{paused=!paused;renderer?.pause(paused);show();};
  split.oninput=()=>$('#scene').style.setProperty('--split',split.value+'%');
  strength.oninput=()=>{
    $('#amount').textContent=strength.value+'%';renderer?.strength(+strength.value/100);
  };
  function save(projectOnly) {
    if(!projectOnly&&!valid)return;
    try {
      const file=pack.generate(files,$('#author').value,+strength.value/100,projectOnly);
      const a=document.createElement('a');
      a.download=projectOnly?'Studio Look.slyn':'shader-engine.sly3mod';
      a.href=URL.createObjectURL(file);document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      if(projectOnly)dirty=false;
      if(!failure)status('Download started · '+a.download,'Download gestart · '+a.download);
    } catch(e) {
      status('Check size · '+e.message,'Controleer de grootte · '+e.message,e);
    }
  }
  $('#slyn').onclick=()=>save(true);$('#mod').onclick=()=>save(false);
  lang(language);renderer?.pause(paused);
  if(image.complete&&image.naturalWidth)frame();
  const start=new URL(location.href).searchParams;
  const initial=start.get('preset');
  if(start.has('strength') && /^(?:100|[1-9]?[05])$/.test(start.get('strength'))){
    strength.value=start.get('strength');strength.oninput();
  }
  load(['ink','ripple','plain'].includes(initial)?initial:'lantern');
})();
