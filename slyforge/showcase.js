'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const t = (en,nl) => document.documentElement.lang === 'nl' ? nl : en;
  const stage = $('.material-stage'), holder = stage.parentElement, anchor = stage.nextElementSibling;
  const frame=$('#mat-preview'), knob=$('#mat-preview input'), stock=$('#original-tile');
  const dialog=$('#mat-dialog'), sweep=$('#sweep');
  const tabs=Array.from(document.querySelectorAll('[data-material]'));
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let mode='both', base='flat', version=0, step=0;
  let interacted=false;
  const names={pom:'POM',pbr:'PBR',both:'POM + PBR'};
  const path=key=>'media/quay-'+key+'.png';
  function drag(){
    const x=Number(knob.value);
    frame.style.setProperty('--pos',x+'%');
    const before=$('#before'),after=$('#after');
    before.hidden=frame.clientWidth*x/100< (frame.clientWidth<580?106:158);
    after.hidden=frame.clientWidth*(100-x)/100< (frame.clientWidth<580?95:145);
    knob.setAttribute('aria-valuetext',x+'% '+before.textContent+', '+(100-x)+'% '+names[mode]);
  }
  function labels(){
    const descriptions={
      pom:t('POM shifts texture coordinates along the viewing direction. Look at the gaps around the nearest stones.',
        'POM verschuift de textuur volgens je kijkhoek. Kijk naar de voegen rond de dichtstbijzijnde stenen.'),
      pbr:t('PBR uses the normal and roughness maps to change how light hits each stone. Watch the warm reflections along the rims.',
        'PBR gebruikt de normaalkaart en ruwheid om per steen het licht te berekenen. Let op de warme reflecties langs de randen.'),
      both:t('Depth from POM, light from PBR. With both at 100%, the edges catch light while the joints appear recessed.',
        'POM geeft diepte, PBR berekent het licht. Met beide op 100% vangen de randen licht en lijken de voegen dieper te liggen.')
    };
    $('#before').textContent=base==='stock'?t('Original game','Origineel spel'):t('Flat material','Vlak materiaal');
    $('#after').textContent=names[mode];
    $('#over').alt='Venice · '+names[mode];
    $('#under').alt='Venice · '+$('#before').textContent;
    $('#mat-caption').textContent=descriptions[mode];
    $('#raw-tile').href=path(mode);
    dialog.setAttribute('aria-label',t('Material comparison','Materiaalvergelijking'));
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.material===mode)));
    drag();
  }
  function stop(){
    cancelAnimationFrame(step);
    step=0;sweep.setAttribute('aria-pressed','false');
    $('button#sweep span').textContent=t('Compare','Vergelijken');
  }
  function pan(auto){
    if(step){stop();return;}
    if(motion.matches){
      if(!auto){knob.value=Number(knob.value)>50?'15':'85';drag();}
      return;
    }
    const start=performance.now(), from=Number(knob.value);
    const points=auto?[from,74,24,from]:[from,98,2,from];
    const duration=auto?3500:5400;
    const animate=now=>{
      const pos=Math.max(0,Math.min(3,(now-start)/duration*3)),i=Math.min(2,Math.floor(pos));
      const f=(1-Math.cos((pos-i)*Math.PI))/2;
      knob.value=String(points[i]+(points[i+1]-points[i])*f);drag();
      if(pos>=3)stop();else step=requestAnimationFrame(animate);
    };
    sweep.setAttribute('aria-pressed','true');
    $('#sweep span').textContent=t('Pause','Pauze');
    step=requestAnimationFrame(animate);
  }
  async function change(next){
    const serial=++version;
    const left=stock.checked?'stock':'flat';
    interacted=true;stop();$('#mat-warn').hidden=true;
    frame.setAttribute('aria-busy','true');
    try{
      const photos=await Promise.all([left,next].map(async id=>{
        const src=new Image();src.src=path(id);await src.decode();
        if(src.naturalWidth!==1920||src.naturalHeight!==1080)throw Error('capture');
        return src;
      }));
      if(serial!==version)return;
      $('#under').src=photos[0].src;$('#over').src=photos[1].src;
      frame.classList.remove('pending');
      mode=next;base=left;labels();
    }catch{
      if(serial!==version)return;
      stock.checked=base==='stock';
      $('#mat-warn').hidden=false;
      $('#mat-warn').textContent=t('This capture could not load. Select the effect to try again.','Het beeld kon niet laden. Kies het effect om opnieuw te proberen.');
    }finally{
      if(serial===version){
        frame.classList.remove('pending');
        frame.removeAttribute('aria-busy');
      }
    }
  }
  for(const tab of tabs)tab.onclick=()=>change(tab.dataset.material);
  stock.onchange=()=>change(mode);
  for(const e of ['input','pointerdown','keydown'])knob.addEventListener(e,()=>{interacted=true;stop();drag();});
  sweep.onclick=()=>{interacted=true;pan(false);};
  $('#grow').onclick=()=>{
    stop();interacted=true;
    dialog.append(stage);dialog.showModal();drag();
    knob.focus({preventScroll:true});
  };
  $('#close-mat').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    stop();holder.insertBefore(stage,anchor);drag();$('#grow').focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  new MutationObserver(()=>{stop();labels();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if('ResizeObserver' in window)new ResizeObserver(drag).observe(frame);
  labels();
  function initialPhotos(){
    if(version)return;
    frame.setAttribute('aria-busy','true');
    frame.classList.add('pending');
    frame.dataset.loading=t('Loading Venice…','Venetië laden…');
    const captures=[$('#under'),$('#over')];
    captures.forEach(img=>img.loading='eager');
    Promise.all(captures.map(img=>img.decode())).catch(()=>{
      if(version)return;
      $('#mat-warn').hidden=false;
      $('#mat-warn').textContent=t('Select an effect to reload the comparison.','Kies een effect om de vergelijking opnieuw te laden.');
    }).finally(()=>{
      if(version)return;
      frame.classList.remove('pending');
      frame.removeAttribute('aria-busy');
    });
  }
  if('IntersectionObserver' in window){
    const preload=new IntersectionObserver(rows=>{
      if(!rows[0].isIntersecting)return;
      preload.disconnect();initialPhotos();
    },{rootMargin:'800px 0px'});
    preload.observe(frame);
    const reveal=new IntersectionObserver(items=>{
      for(const row of items)if(row.isIntersecting){
        row.target.classList.add('visible');reveal.unobserve(row.target);
      }
    },{threshold:.12});
    document.querySelectorAll('.gallery,.material-title,.sdk-ribbon').forEach(el=>reveal.observe(el));
    const enter=new IntersectionObserver(items=>{
      if(!items[0].isIntersecting){stop();return;}
      Promise.all([$('#under').decode(),$('#over').decode()]).then(()=>{
        const rect=frame.getBoundingClientRect();
        if(!interacted&&rect.bottom>0&&rect.top<innerHeight){pan(true);interacted=true;}
      }).catch(()=>{});
    },{threshold:.25});
    enter.observe(frame);
  }else initialPhotos();
})();
