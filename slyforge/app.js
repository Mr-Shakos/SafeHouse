'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const repo = 'https://github.com/Mr-Shakos/SafeHouse';
  const docs = repo + '/blob/main/downloads/slyforge-sdk/';
  const raw = 'https://raw.githubusercontent.com/Mr-Shakos/SafeHouse/main/downloads/slyforge-sdk/';
  const play = repo + '/releases/latest';
  const { tag, bytes, version } = window.studioRelease;
  const asset = name => repo + '/releases/download/' + tag + '/' + name;
  const urls = {
    studio: asset('SlyForge-Studio-' + version + '-Windows-x64.zip'),
    samples: asset('SlyForge-Samples-' + version + '.zip'), release: repo + '/releases/tag/' + tag,
    checksums: asset('SHA256SUMS.txt'), windows: asset('SlyForge-Portable-win-x64.zip'),
    linux: asset('SlyForge-Portable-linux-x64.zip'), venice: asset('Venice-Canal-1.0.0.zip'),
    glslMod: asset('shader-engine.sly3mod'), glslSource: asset('Studio-Look.slyn')
  };
  const icon = id => '<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  if(!tag)Object.assign(urls,{
    studio:'lab/',samples:repo+'/tree/main/downloads/slyforge-sdk/universal',
    release:repo+'/actions/workflows/slyforge-host.yml',checksums:docs+'Windows-signatures.md',
    venice:'Venice-Canal-1.0.0.zip',glslMod:'lab/shader-engine.sly3mod',glslSource:'lab/Studio%20Look.slyn'
  });
  const links = (text,url,ic='ext') => '<a class="textlink" href="'+url+'">'+text+icon(ic)+'</a>';
  const local = {
    get() { try { return localStorage.getItem('sf-language'); } catch { return ''; } },
    set(value) { try { localStorage.setItem('sf-language',value); } catch { /* optional */ } }
  };
  let language = (new URLSearchParams(location.search).get('lang') || local.get() || navigator.language || '').toLowerCase().startsWith('nl') ? 'nl' : 'en';
  const t = (en,nl) => language === 'nl' ? nl : en;
  let guideAt=0, toolAt=0;
  const guideData = () => [
    { title:t('Install Studio','Installeren'), img:'setup-'+language+'.png', alt:'SlyForge Studio Setup',
      href:docs+'Studio.md', label:t('Installation guide','Installatiegids'), steps:[
        [t('Extract the whole ZIP','Pak de volledige ZIP uit'),
          t('Keep <code>Setup.exe</code>, <code>Payload</code> and <code>Source</code> together. <a href="#downloads">Check the signature</a> before you run Setup.',
            'Laat <code>Setup.exe</code>, <code>Payload</code> en <code>Source</code> bij elkaar. <a href="#downloads">Controleer de handtekening</a> voordat je Setup start.')],
        [t('Run Setup.exe','Start Setup.exe'),
          t('Choose Install or Update. Setup offers .NET 9 Desktop x64 if needed. Blender and the C++ tools are included.',
            'Kies Installeren of Bijwerken. Setup biedt zo nodig .NET 9 Desktop x64 aan. Blender en de C++-tools zijn inbegrepen.')],
        [t('Link your game data','Koppel je speldata'),
          t('Install Sly 3 in <a href="'+play+'">SafeHouse</a> from your disc image. In Studio, point Game data to the folder containing <code>extraction_manifest.json</code>.',
            'Installeer Sly 3 in <a href="'+play+'">SafeHouse</a> met je eigen schijfkopie. Kies in Studio bij Speldata de map met <code>extraction_manifest.json</code>.')]
      ]},
    { title:t('First project','Eerste project'), img:'model-'+language+'.png', alt:'Astra Jetpack Pro · Model Studio',href:docs+'samples/astra-jetpack-pro/README.md',label:t('Astra controls and source','Astra-bediening en broncode'),steps:[
        [t('Open an editable copy','Open een eigen kopie'),
          t('Copy <code>Samples/astra-jetpack-pro</code> to a projects folder. Open <code>Astra Jetpack Pro.slyn</code> from that copy.',
            'Kopieer <code>Samples/astra-jetpack-pro</code> naar je projectenmap. Open in die kopie <code>Astra Jetpack Pro.slyn</code>.')],
        [t('Make one change','Pas één ding aan'),
          t('Open Model Studio. Pick a part, adjust the exhaust under Effects and preview Boost on the timeline. Save with <kbd>Ctrl</kbd> + <kbd>S</kbd>.',
            'Open Model Studio. Kies een onderdeel, pas de uitlaat aan onder Effecten en bekijk Boost op de tijdlijn. Bewaar met <kbd>Ctrl</kbd> + <kbd>S</kbd>.')],
        [t('Test, then export','Testen en exporteren'),
          t('Press <kbd>F5</kbd> for a separate playtest and <kbd>Shift</kbd> + <kbd>F5</kbd> to stop. Use the Package menu to save the playable <code>.sly3mod</code>.',
            'Druk op <kbd>F5</kbd> voor een aparte speltest. Stop met <kbd>Shift</kbd> + <kbd>F5</kbd>. Bewaar het speelbare <code>.sly3mod</code>-bestand via Pakket.')]
      ]},
    {title:t('Play a mod','Mod spelen'),img:'astra-card.png',alt:'Astra Jetpack Pro',href:repo+'/blob/main/docs/SLY3-MODS.md',label:t('SafeHouse mod guide','Modgids voor SafeHouse'),steps:[
        [t('Open SafeHouse → Sly 3 → Mods','Open SafeHouse → Sly 3 → Mods'),
          t('Look for Astra Jetpack Pro. It starts disabled. For other mods, choose Import mod and select a <code>.sly3mod</code> file.',
            'Zoek Astra Jetpack Pro. Deze staat eerst uit. Kies voor een andere mod Importeer mod en selecteer het <code>.sly3mod</code>-bestand.')],
        [t('Review and enable','Controleer en activeer'),
          t('Check the author and requested permissions. Enable the mod in the same profile that you use to launch Sly 3. Installed and portable copies keep separate profiles.',
            'Controleer de maker en de gevraagde rechten. Schakel de mod in bij hetzelfde profiel waarmee je speelt. De geïnstalleerde en draagbare versie gebruiken aparte profielen.')],
        [t('Try the jetpack','Probeer het jetpack'),
          t('Equip Astra in the gadget menu and hold its assigned button. In Test World the defaults are <kbd>F</kbd> or <kbd>L1</kbd>. Release to cool down and land to refill.',
            'Rust Astra uit in het gadgetmenu en houd de toegewezen knop ingedrukt. In de testwereld is dat standaard <kbd>F</kbd> of <kbd>L1</kbd>. Laat los om af te koelen en land om bij te vullen.')]
      ]}
  ];
  const toolData = () => [
    [t('Models','Modellen'),t('From GLB to gadget','Van GLB naar gadget'),'model-'+language+'.png',
      t('Open your model in Model Studio. Edit its parts and UVs, then check the attachment on a rig. Play the animation and tune the exhaust on the same timeline.',
        'Open je model in Model Studio. Bewerk onderdelen en UV’s en controleer de bevestiging op het skelet. Speel de animatie af en stel de uitlaat af.'),
      t('Save GLB carries the mesh, materials and animation. Save .blend opens the same work in Blender. Save jetpack keeps the flight settings too.',
        'GLB opslaan bewaart het model, de materialen en de animatie. Met .blend opslaan kun je verder in Blender. Jetpack opslaan bewaart ook de vlieginstellingen.'),
      ['GLB','UV','Blender 4.5','Boost'],docs+'guide/Models.md'],
    [t('Levels','Levels'),t('Edit an original level','Bewerk een bestaand level'),'venice-'+language+'.png',
      t('Open Levels, find v_ext and choose Open top view. This is Venice from your copy of Sly 3. Use Alt + wheel to change layers and Home to fit the map.',
        'Open Levels, zoek v_ext en kies Van boven openen. Je ziet Venetië uit jouw kopie van Sly 3. Wissel van laag met Alt + muiswiel. Home toont de hele kaart.'),
      t('Press Num 7 to return to 3D without losing your selection. To draw your own terrain instead, choose Project → Generate world.',
        'Druk op Num 7 om met dezelfde selectie naar 3D terug te keren. Zelf terrein tekenen kan via Project → Wereld genereren.'),
      ['Ctrl + 3','Home','Num 7'],docs+'guide/Levels.md'],
    [t('Patrols','Patrouilles'),t('Place a guard in Venice','Plaats een bewaker in Venetië'),'guard-top-'+language+'.png',
      t('Open the original level from above. Press N, drag a guard onto the street and select its marker. Right-click to test near the guard or open the code for this placement.',
        'Open het originele level van bovenaf. Druk op N, sleep een bewaker op straat en kies zijn markering. Via rechtsklik test je bij die bewaker of open je de code van die plaatsing.'),
      t('In the Inspector, choose Game AI + C++ for custom behavior. For a generated world, open NPCs and routes, select a dot and place patrol points.',
        'Kies Spel-AI + C++ in de Inspector voor eigen gedrag. In een zelf gegenereerde wereld open je NPC’s en routes. Kies een stip en plaats de patrouillepunten.'),
      [t('Top view','Bovenaanzicht'),'AI','C++'],docs+'guide/NPCs.md'],
    [t('Lighting','Belichting'),t('Change the atmosphere','Pas de sfeer aan'),'canal.png',
      t('Open Water and lighting for the current level. Existing water preserves different basin heights. A new plane has its own position. Save and choose Apply and play.',
        'Open Water en licht voor het actieve level. Bestaand water behoudt de verschillende waterpeilen. Een nieuw vlak krijgt een eigen positie. Kies Toepassen en spelen.'),
      t('Try Blue Hour or Afterglow on 04 · v_canal, separately. Both projects target the canal area, outside the main Venice hub.',
        'Probeer Blue Hour en Afterglow afzonderlijk in 04 · v_canal. Dit is het kanaalgebied, een apart level naast de hoofdkaart van Venetië.'),
      [t('Water','Water'),t('Sky','Lucht'),t('Fog','Mist'),'F5'],urls.venice,t('Get both Venice projects','Beide projecten downloaden')],
    ['GLSL',t('Write the final pass','Schrijf je eigen schermfilter'),'glsl-'+language+'.png',
      t('Choose New project → Advanced → Code and HUD → Shader Studio · GLSL. Start in post.frag, share helper functions in common.glsl and adjust UVs in screen.vert.',
        'Kies Nieuw project → Geavanceerd → Code en HUD → Shader Studio · GLSL. Begin in post.frag, deel hulpfuncties via common.glsl en pas UV’s aan in screen.vert.'),
      t('Check GLSL uses the bundled Vulkan compiler. Select a diagnostic to review its source. Use F5 to see the effect before the game HUD.',
        'GLSL controleren gebruikt de ingebouwde Vulkan-compiler. Bij een fout opent Studio de betrokken regel. F5 toont het effect vóór de spelinterface.'),
      ['sfShade','sfSample','sfDepth','sfWorld'],'lab/?lang='+language,t('Try in the browser','Probeer in de browser')]
  ];
  const buttonTitle = () => t('View full screenshot','Volledige afbeelding tonen');
  const galleries=()=>({
    guide:[
      [[t('Setup','Installatie'),'setup-'+language],[t('New project','Nieuw project'),'new-'+language]],
      [['Model','model-'+language],[t('On character','Op figuur'),'mount-'+language],[t('Test World','Testwereld'),'flight-'+language],[t('In Venice','In Venetië'),'astra-venice']],
      [[t('Mod list','Modlijst'),'disabled'],[t('Permissions','Rechten'),'permissions'],[t('Enabled','Ingeschakeld'),'launcher']]
    ],
    tool:[
      [['Model','model-'+language],[t('Mount','Bevestiging'),'mount-'+language],[t('Animation','Animatie'),'timeline-'+language]],
      [[t('Original level','Origineel level'),'venice-'+language],[t('Generate','Genereren'),'picker-'+language],[t('Playtest','Speltest'),'islands']],
      [[t('Top view','Bovenaanzicht'),'guard-top-'+language],[t('3D view','3D-weergave'),language==='nl'?'placed':'guard']],
      [[t('Lighting','Belichting'),'lighting-'+language],['Water','water-'+language],[t('Sky','Lucht'),'sky-'+language],[t('Fog','Mist'),'fog-'+language],['Blue Hour','blue-hour'],['Afterglow','canal']],
      [['Studio','glsl-'+language],['Studio Look','compare-studio'],[t('Ink outlines','Inktlijnen'),'compare-ink']]
    ]
  });
  function showGallery(section,index,alt){
    const img=$('#'+section+'-img'),bar=$('#'+section+'-frames');
    const slides=galleries()[section][index];
    bar.replaceChildren();
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label',alt);
    function choose(i){
      const [caption,path]=slides[i];
      const label=alt+' · '+caption;
      img.src='media/'+path+'.png?v=7efe07b-1';
      img.alt=label;
      img.parentElement.setAttribute('aria-label',buttonTitle()+' · '+label);
      [...bar.children].forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)));
    }
    slides.forEach(([caption],i)=>{
      const b=document.createElement('button');
      b.textContent=caption;
      b.onclick=()=>choose(i);
      b.onkeydown=e=>{
        if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
        e.preventDefault();
        const n=(i+(e.key==='ArrowRight'?1:-1)+slides.length)%slides.length;
        choose(n);bar.children[n].focus();
      };
      bar.append(b);
    });
    choose(0);
  }
  function tabs(container, labels, selected, target, onChange) {
    const bar = $(container);
    bar.replaceChildren();
    function pick(i,focus) {
      [...bar.children].forEach((b,j) => {b.setAttribute('aria-selected',String(j===i));b.tabIndex=j===i?0:-1;});
      $(target).setAttribute('aria-labelledby',bar.children[i].id);
      if(focus)bar.children[i].focus({preventScroll:true});
      onChange(i);
    }
    labels.forEach((name,index) => {
      const b = document.createElement('button');
      b.id = bar.id+'-'+index;
      b.setAttribute('role','tab');
      b.setAttribute('aria-controls',target.slice(1));
      b.textContent = name;
      b.onclick = () => pick(index,true);
      b.onkeydown = e => {
        const to = {ArrowRight:(index+1)%labels.length,ArrowLeft:(index+labels.length-1)%labels.length,Home:0,End:labels.length-1}[e.key];
        if(to!==undefined){e.preventDefault();pick(to,true);}
      };
      bar.append(b);
    });
    pick(selected,false);
  }
  function renderGuides() {
    const quick = guideData(), tour = toolData();
    tabs('#start-tabs',quick.map(item=>item.title),guideAt,'#steps',i=>{
      const g = quick[guideAt=i];
      $('#steps').innerHTML = '<ol>'+g.steps.map(([title,text])=>'<li><div><strong>'+title+'</strong>'+text+'</div></li>').join('')+'</ol>'+links(g.label,g.href);
      showGallery('guide',i,g.title);
    });
    tabs('#tool-tabs',tour.map(item=>item[0]),toolAt,'#tool-panel',i=>{
      toolAt=i;
      const [name,title,img,a,b,tags,url,label] = tour[i];
      showGallery('tool',i,name);
      $('#tool-guide').innerHTML='<span class="number">0'+(i+1)+' / 05</span><h3>'+title+'</h3><p>'+a+'</p><p>'+b+'</p><div class="tags">'+tags.map(x=>'<span>'+x+'</span>').join('')+'</div>'+links(label||t(name+' guide','Handleiding · '+name),url,url===urls.venice?'dl':'ext');
    });
    const data = [
      ['Studio · Windows x64',t('Desktop editor, compiler, Blender and test runtime','Visuele editor, compiler, Blender en testruntime'),urls.studio],
      ['SafeHouse · Sly 3',t('Game launcher and disc extraction','Spel starten en speldata uitpakken'),play],
      ['Portable CLI · Windows x64',t('Build and inspect packages in a terminal','Pakketten bouwen en controleren in de terminal'),urls.windows],
      ['Portable CLI · Linux x64',t('Command line tools for Ubuntu and Steam Deck','Opdrachtregel voor Ubuntu en Steam Deck'),urls.linux]
    ];
    $('#editions').innerHTML = cards(tag?data:[
      [t('Try the GLSL editor','Probeer de GLSL-editor'),t('Edit and export a shader in your browser','Bewerk en exporteer een shader in de browser'),'lab/?lang='+language],
      data[1],
      ['Studio 1.1.0',t('Follow the Windows build on GitHub','Volg de Windows-build op GitHub'),urls.release],
      ['Studio 1.0.0 R2',t('Previous desktop release, without the new editors','Vorige desktopversie zonder de nieuwe editors'),repo+'/releases/tag/sly3-slyforge-v1.0.0-windows-r2']
    ]);
    $('#guides').innerHTML=cards([
      [t('Studio manual','Studio-handleiding'),t('Setup, projects, tests and troubleshooting','Installatie, projecten, testen en probleemoplossing'),docs+'Studio.md'],
      [t('First C++ mod','Eerste C++-mod'),t('Build Harbor Light, step by step','Bouw Harbor Light stap voor stap'),docs+'guide/Harbor-Light.md'],
      [t('API reference','API-overzicht'),t('Look up a function or its header','Zoek een functie of de juiste header'),'sdk/?lang='+language+'#api'],
      [t('SDK headers','SDK-headers'),t('C++ declarations and usage','C++-declaraties en gebruik'),'sdk/?lang='+language+'#headers'],
      [t('Runtime and permissions','Runtime en rechten'),t('What a package can request','Welke rechten een pakket kan vragen'),docs+'guide/Runtime-API.md'],
      [t('Command line','Opdrachtregel'),t('Requirements and examples for Portable','Vereisten en voorbeelden voor Portable'),repo+'/blob/main/tools/SlyForgeSDK/portable/README.md']
    ]);
  }
  function cards(list) {
    return list.map(([title,desc,url])=>'<a href="'+url+'"><span><strong>'+title+'</strong><small>'+desc+'</small></span>'+icon(url.endsWith('.zip')?'dl':'ext')+'</a>').join('');
  }
  function renderMods(){
    const sample = 'universal/Samples/';
    const entries = [
      ['astra','Astra Jetpack Pro','astra-venice.png',t('In SafeHouse, review its permissions and enable it under Sly 3 → Mods. If you removed it or already had Survey Jetpack, use Restore Jetpack or import Astra manually.',
        'Controleer de rechten in SafeHouse en schakel Astra in via Sly 3 → Mods. Had je de Survey Jetpack al of heb je Astra verwijderd? Kies Jetpack herstellen of importeer Astra zelf.'),
        'samples/astra-jetpack-pro/Astra%20Jetpack%20Pro.slyn',tag?asset('astra-jetpack-pro.sly3mod'):raw+'samples/astra-jetpack-pro/dist/astra-jetpack-pro.sly3mod'],
      ['canal-coupe','Canal Coupe','canal-coupe.png',t('Open the garage with L3 + R3 and place the car with Cross.','Open de garage met L3 + R3 en plaats de auto met Kruisje.'),sample+'canal-coupe/Canal%20Coupe.slyn'],
      ['canal-taxi','Canal Taxi','canal-taxi.png',t('Choose the taxi in the garage for tighter turns.','Kies de taxi in de garage voor kortere bochten.'),sample+'canal-taxi/Canal%20Taxi.slyn'],
      ['outback-survey-jetpack','Survey Jetpack','outback-survey-jetpack.png',t('Try the original fuel and heat controls. Use one jetpack at a time.','Probeer de originele brandstof- en warmte-instellingen. Gebruik één jetpack tegelijk.'),sample+'jetpack/Survey%20Jetpack.slyn'],
      ['npc-arena','NPC Arena','npc-arena.png',t('Recall Pip with L1 in Test World and try the boss phases.','Roep Pip met L1 terug in de testwereld en test de baasfasen.'),sample+'npc-arena/NPC%20Arena.slyn']
    ];
    $('#mod-list').innerHTML=entries.map(([id,name,img,blurb,source,pack],i)=>
      '<article class="mod '+(i?'':'feature')+'" id="'+id+'">'+(i?'<img loading="lazy" src="media/'+img+'" alt="">':
        '<button class="flight-photo" data-zoom="jet-flight" aria-label="'+buttonTitle()+'"><img id="jet-flight" loading="lazy" src="media/'+img+'" alt="Astra Jetpack Pro · '+t('Venice','Venetië')+'">'+icon('expand')+'</button>')+'<div><div>'+
      (i?'':'<span class="mod-kicker">'+t('Included with SafeHouse','Meegeleverd met SafeHouse')+'</span>')+
      '<h3>'+name+'</h3><p>'+blurb+'</p><div class="links"><a href="'+(pack||raw+'universal/Packages/'+id+'.sly3mod')+'">'+icon('dl')+' .sly3mod</a><a href="'+raw+source+'">'+icon('dl')+' .slyn</a>'+
      (i?'':'<a href="media/astra.glb" download="Astra Jetpack Pro.glb">'+icon('dl')+' .glb</a>')+
      '<a href="'+docs+(i?'universal/README.md':'samples/astra-jetpack-pro/README.md')+'">'+t('Guide','Gids')+icon('ext')+'</a></div></div></div></article>'
    ).join('');
  }
  function render() {
    document.documentElement.lang = language;
    $$('[data-language]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.language===language)));
    $$('[data-nl]').forEach(el=>{el.dataset.en??=el.textContent;el.textContent=t(el.dataset.en,el.dataset.nl);});
    $$('[data-aria-nl]').forEach(el=>{el.dataset.ariaEn??=el.getAttribute('aria-label');el.setAttribute('aria-label',t(el.dataset.ariaEn,el.dataset.ariaNl));});
    $$('[data-asset]').forEach(el=>el.href=urls[el.dataset.asset]);
    $$('[data-reference]').forEach(el=>el.href='sdk/?lang='+language+el.dataset.reference);
    $('#garage-link').href='garage/?lang='+language;
    $('[data-size]').textContent=tag?'ZIP '+Math.ceil(bytes/1000000)+' MB':t('Installer in testing','Installer in test');
    if(!tag){
      const link=$('[data-asset="studio"]');
      link.href='lab/?lang='+language;
      link.querySelector('span').textContent=t('Try Shader Studio','Probeer Shader Studio');
      link.querySelector('use').setAttribute('href','#arrow');
      $('[data-asset="samples"] span').textContent=t('Project files','Projectbestanden');
      $('[data-asset="samples"] use').setAttribute('href','#ext');
      $('[data-asset="release"]').textContent=t('Build status','Buildstatus');
    }
    lookLabels();
    $('#model').setAttribute('aria-describedby','viewer');
    renderGuides();renderMods();
  }
  $$('[data-language]').forEach(el=>el.onclick=()=>{
    language=el.dataset.language;local.set(language);
    const url=new URL(location.href);url.searchParams.set('lang',language);
    history.replaceState(null,'',url);render();
  });
  const toggle = open => {$('#nav').classList.toggle('open',open);$('#menu-toggle').setAttribute('aria-expanded',String(open));};
  $('#menu-toggle').onclick=()=>toggle(!$('#nav').classList.contains('open'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
  document.addEventListener('click',e=>{
    if (!e.target.closest('#menu-toggle')) toggle(false);
    const anchor=e.target.closest('a[href^="#"]');
    if(anchor) openSection(anchor.hash);
    const link=e.target.closest('[data-zoom]');
    if(link){const src=document.getElementById(link.dataset.zoom);$('#zoom-img').src=src.src;$('#zoom-img').alt=src.alt;$('#lightbox').showModal();}
  });
  $('#close-zoom').onclick=()=>$('#lightbox').close();
  $('#lightbox').onclick=e=>{if(e.target===$('#lightbox'))$('#lightbox').close();};
  const slider=$('.compare input');
  function lookLabels(){
    const active=$('.looks [aria-pressed=true]');
    const ink=active.dataset.look==='ink';
    const title=active.textContent;
    $('.after-name').textContent=title;
    $('.compare .after').alt=title;
    $('#lab-link').href='lab/?lang='+language+(ink?'&preset=ink&strength=85':'');
    slider.setAttribute('aria-valuetext',slider.value+'% '+t('original','origineel')+', '+(100-slider.value)+'% '+title);
    $('.compare').style.setProperty('--pos',slider.value+'%');
  }
  slider.oninput=lookLabels;
  const looks=$$('[data-look]');
  let latest=0;
  looks.forEach(button=>button.onclick=async()=>{
    const request=++latest,key=button.dataset.look;
    const urls=key==='skies'?['../shader-studio/Shots/opengl-Standard-122.png','../shader-studio/Shots/opengl-LanternSkies-122.png']:
      ['media/compare-original.png','media/compare-'+key+'.png'];
    const loaded=urls.map(src=>{const img=new Image();img.src=src;return img;});
    $('#look-error').hidden=true;
    $('.look-preview').setAttribute('aria-busy','true');
    try {
      await Promise.all(loaded.map(img=>img.decode()));
      if(request!==latest)return;
      $$('.compare img').forEach((el,i)=>el.src=urls[i]);
      looks.forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
      lookLabels();
    } catch {
      if(request===latest)$('#look-error').hidden=false;
    } finally {
      if(request===latest)$('.look-preview').removeAttribute('aria-busy');
    }
  });
  render();
  function openSection(hash) {
    const section=document.getElementById(hash.slice(1));
    if(section?.matches('details'))section.open=true;
    return section;
  }
  window.addEventListener('hashchange',()=>openSection(location.hash));
  const initial=openSection(location.hash);
  if(initial)requestAnimationFrame(()=>initial.scrollIntoView({behavior:'instant'}));
  const sections=$$('nav a[href^="#"]').map(a=>[a,document.querySelector(a.hash)]);
  let scheduled=false;
  window.addEventListener('scroll',()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{
      scheduled=false;
      const current=sections.filter(([,el])=>el.getBoundingClientRect().top<=155).at(-1)?.[0];
      sections.forEach(([a])=>a.classList.toggle('active',a===current));
    });
  },{passive:true});
})();
