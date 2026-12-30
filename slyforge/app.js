'use strict';
(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const repo = 'https://github.com/Mr-Shakos/SafeHouse';
  const docs = repo + '/blob/main/downloads/slyforge-sdk/';
  const raw = 'https://raw.githubusercontent.com/Mr-Shakos/SafeHouse/main/downloads/slyforge-sdk/';
  const play = repo + '/releases/latest';
  const offline = location.protocol === 'file:';
  const indexFile = offline ? 'index.html' : '';
  const lab = 'lab/'+indexFile;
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
    studio:lab,samples:repo+'/tree/main/downloads/slyforge-sdk/universal',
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
      t('The Venice Canal ZIP includes Blue Hour and Afterglow. Import one .sly3mod in SafeHouse or edit its .slyn in Studio. Enable just one atmosphere for level 04 · v_canal.',
        'De Venice Canal-ZIP bevat Blue Hour en Afterglow. Importeer één .sly3mod in SafeHouse of bewerk het .slyn-project in Studio. Activeer één sfeer tegelijk voor level 04 · v_canal.'),
      [t('Water','Water'),t('Sky','Lucht'),t('Fog','Mist'),'F5'],urls.venice,t('Download Venice Canal (ZIP)','Download Venice Canal (ZIP)')],
    ['GLSL',t('Write the final pass','Schrijf je eigen schermfilter'),'glsl-'+language+'.png',
      t('Choose New project → Advanced → Code and HUD → Shader Studio · GLSL. Start in post.frag, share helper functions in common.glsl and adjust UVs in screen.vert.',
        'Kies Nieuw project → Geavanceerd → Code en HUD → Shader Studio · GLSL. Begin in post.frag, deel hulpfuncties via common.glsl en pas UV’s aan in screen.vert.'),
      t('Check GLSL uses the bundled Vulkan compiler. Select a diagnostic to review its source. Use F5 to see the effect before the game HUD.',
        'GLSL controleren gebruikt de ingebouwde Vulkan-compiler. Bij een fout opent Studio de betrokken regel. F5 toont het effect vóór de spelinterface.'),
      ['sfShade','sfSample','sfDepth','sfWorld'],lab+'?lang='+language,t('Try in the browser','Probeer in de browser')]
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
  let devAt = 0;
  function renderDevTour() {
    const views = $$('#dev-panel [data-dev-view]');
    const descriptions = {
      logic:t('Logic Studio connects Enter area, Show message and Rotate for a beacon.',
        'Logic Studio verbindt Gebied betreden, Bericht tonen en Draaien voor een baken.'),
      test:t('Shader Studio is ready to start the Streets of Venice level with the Bridge and moon camera.',
        'Shader Studio staat klaar om Straten van Venetië te starten met de camera Brug en maan.'),
      assistant:t('Local demo of the AI assistant with a wooden crate with 88 editable parts in the preview and the options Discard and Apply changes.',
        'Lokale demo van de AI-assistent met een houten kist met 88 bewerkbare delen en de keuzes Verwerpen en Alles toepassen.')
    };
    tabs('#dev-tabs',['Logic Studio',t('Live test','Speltest'),t('AI assistant','AI-assistent')],devAt,'#dev-panel',i=>{
      devAt = i;
      views.forEach((view,index)=>view.hidden = index!==i);
      const name = views[i].dataset.devView;
      const path = 'media/studio-120/'+name+'-'+language+'.png';
      const image = $('#dev-image');
      image.alt = descriptions[name];
      image.src = $('#dev-full').href = path;
      $('#dev-index').textContent = String(i+1).padStart(2,'0')+' / '+String(views.length).padStart(2,'0');
    });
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
      [t('Previous release','Vorige versie')+' · '+version+' · Windows x64',t('Stable release with compiler, Blender 4.5 and test runtime','Stabiele versie met compiler, Blender 4.5 en testruntime'),urls.studio],
      ['SafeHouse · Sly 3',t('Game launcher and disc extraction','Spel starten en speldata uitpakken'),play],
      ['Portable CLI · Windows x64',t('Build and inspect packages in a terminal','Pakketten bouwen en controleren in de terminal'),urls.windows],
      ['Portable CLI · Linux x64',t('Command line tools for Ubuntu and Steam Deck','Opdrachtregel voor Ubuntu en Steam Deck'),urls.linux]
    ];
    $('#editions').innerHTML = cards(tag?data:[
      [t('Try the GLSL editor','Probeer de GLSL-editor'),t('Edit and export a shader in your browser','Bewerk en exporteer een shader in de browser'),lab+'?lang='+language],
      data[1],
      ['Studio 1.1.0',t('Follow the Windows build on GitHub','Volg de Windows-build op GitHub'),urls.release],
      ['Studio 1.0.0 R2',t('Previous desktop release, without the new editors','Vorige desktopversie zonder de nieuwe editors'),repo+'/releases/tag/sly3-slyforge-v1.0.0-windows-r2']
    ]);
    $('#guides').innerHTML=cards([
      [t('Studio manual','Studio-handleiding'),t('Setup, projects, tests and troubleshooting','Installatie, projecten, testen en probleemoplossing'),docs+'Studio.md'],
      [t('First C++ mod','Eerste C++-mod'),t('Build Harbor Light, step by step','Bouw Harbor Light stap voor stap'),docs+'guide/Harbor-Light.md'],
      [t('API reference','API-overzicht'),t('Look up a function or its header','Zoek een functie of de juiste header'),'sdk/'+indexFile+'?lang='+language+'#api'],
      [t('SDK headers','SDK-headers'),t('C++ declarations and usage','C++-declaraties en gebruik'),'sdk/'+indexFile+'?lang='+language+'#headers'],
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
      ['npc-arena','NPC Arena','npc-arena.png',t('Pip fights Cinder automatically in Test World. Press L1 to call Pip back. To control Pip, choose Pip vs Cinder.','Pip vecht vanzelf tegen Cinder in de Testwereld. Met L1 roep je Pip terug. Wil je Pip besturen? Kies Pip vs Cinder.'),sample+'npc-arena/NPC%20Arena.slyn']
    ];
    const cards=entries.map(([id,name,img,blurb,source,pack],i)=>
      '<article class="mod '+(i?'':'feature')+'" id="'+(i?id:'astra-details')+'">'+(i?'<img loading="lazy" src="media/'+img+'" alt="">':
        '<button class="flight-photo" data-zoom="jet-flight" aria-label="'+buttonTitle()+'"><img id="jet-flight" loading="lazy" src="media/'+img+'" alt="Astra Jetpack Pro · '+t('Venice','Venetië')+'">'+icon('expand')+'</button>')+'<div><div>'+
      (i?'':'<span class="mod-kicker">'+t('New SafeHouse installs · starts disabled','Nieuwe SafeHouse-installaties · standaard uit')+'</span>')+
      '<h3>'+name+'</h3><p>'+blurb+'</p><div class="links">'+
      (id==='npc-arena'?'<a href="arena/'+indexFile+'?lang='+language+'">'+t('Controls &amp; duel','Bediening en duel')+icon('arrow')+'</a>':'')+
      '<a href="'+(pack||raw+'universal/Packages/'+id+'.sly3mod')+'">'+icon('dl')+' .sly3mod</a><a href="'+raw+source+'">'+icon('dl')+' .slyn</a>'+
      (i?'':'<a href="media/astra.glb" download="Astra Jetpack Pro.glb">'+icon('dl')+' .glb</a>')+
      '<a href="'+docs+(i?'universal/README.md':'samples/astra-jetpack-pro/README.md')+'">'+t('Guide','Gids')+icon('ext')+'</a></div></div></div></article>'
    );
    $('#astra-info').innerHTML=cards.shift();
    $('#mod-list').innerHTML=cards.join('');
  }
  function render() {
    document.documentElement.lang = language;
    document.title='SlyForge Studio 1.2.0 · Logic Studio & Shader Studio';
    $$('[data-language]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.language===language)));
    $$('[data-nl]').forEach(el=>{el.dataset.en??=el.textContent;el.textContent=t(el.dataset.en,el.dataset.nl);});
    $$('[data-aria-nl]').forEach(el=>{el.dataset.ariaEn??=el.getAttribute('aria-label');el.setAttribute('aria-label',t(el.dataset.ariaEn,el.dataset.ariaNl));});
    $$('[data-asset]').forEach(el=>el.href=urls[el.dataset.asset]);
    $$('[data-reference]').forEach(el=>el.href='sdk/?lang='+language+el.dataset.reference);
    $$('[data-site-link]').forEach(el=>{
      const url=new URL(el.href);
      if (offline && url.pathname.endsWith('/')) url.pathname+=indexFile;
      url.searchParams.set('lang',language);
      el.href=url;
    });
    // The standalone gallery has the four recorded profiles only.
    if(offline) {
      $('#own-pair').hidden=$('#native-gallery').hidden=true;
      $('#native-gallery').previousElementSibling.textContent=t('Edit the quay in Shader Studio or download a project.',
        'Bewerk de kade in Shader Studio of download een project.');
    }
    $('#garage-link').href='garage/'+indexFile+'?lang='+language;
    if(tag)$('[data-asset="studio"] span').textContent=t('Previous release · ','Vorige versie · ')+version;
    $('[data-size]').textContent=tag?'ZIP '+Math.ceil(bytes/1000000)+' MB':t('Installer in testing','Installer in test');
    if(!tag){
      const link=$('[data-asset="studio"]');
      link.href=lab+'?lang='+language;
      link.querySelector('span').textContent=t('Try Shader Studio','Probeer Shader Studio');
      link.querySelector('use').setAttribute('href','#arrow');
      $('[data-asset="samples"] span').textContent=t('Project files','Projectbestanden');
      $('[data-asset="samples"] use').setAttribute('href','#ext');
      $('[data-asset="release"]').textContent=t('Build status','Buildstatus');
    }
    lookLabels();
    $$('.model-buttons button').forEach(b=>b.title=b.getAttribute('aria-label'));
    renderDevTour();renderGuides();renderMods();
    if(offline){
      // The live SDK fetches a JSON index. A self-contained edition ships in the ZIP.
      $$('#nav [data-reference],#guides a[href^="sdk/"]').forEach(el=>el.href='#sdk');
      $('#sdk .header-preview').hidden=true;
      const link=$('#sdk .primary');
      link.href='sdk/SlyForge-SDK-Reference-1.1.0.zip';
      link.download='';
      link.querySelector('span').textContent=t('Offline SDK reference (ZIP)','Offline SDK-naslagwerk (ZIP)');
      link.querySelector('use').setAttribute('href','#dl');
    }
  }
  $$('[data-language]').forEach(el=>el.onclick=()=>{
    language=el.dataset.language;local.set(language);
    const url=new URL(location.href);url.searchParams.set('lang',language);
    if(location.protocol!=='file:')history.replaceState(null,'',url);
    render();
  });
  const menu=$('#nav'),menuButton=$('#menu-toggle');
  const toggle = open => {menu.classList.toggle('open',open);menuButton.setAttribute('aria-expanded',String(open));};
  menuButton.onclick=e=>{
    toggle(!menu.classList.contains('open'));
    if(!e.detail&&menu.classList.contains('open'))menu.querySelector('a').focus();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&menu.classList.contains('open')){toggle(false);menuButton.focus();}
  });
  document.addEventListener('focusin',e=>{
    if(e.target!==menuButton&&!menu.contains(e.target))toggle(false);
  });
  document.addEventListener('click',e=>{
    if (!e.target.closest('#menu-toggle')) toggle(false);
    const anchor=e.target.closest('a[href^="#"]');
    if(anchor) openSection(anchor.hash);
    const link=e.target.closest('[data-zoom]');
    if(link){const src=document.getElementById(link.dataset.zoom);$('#zoom-img').src=src.src;$('#zoom-img').alt=src.alt;$('#lightbox').showModal();}
  });
  $('#close-zoom').onclick=()=>$('#lightbox').close();
  $('#lightbox').onclick=e=>{if(e.target===$('#lightbox'))$('#lightbox').close();};
  // Two real captures of the same view. Keep the current frame on a failed load.
  const scene=$('.scene-controls'), blue=$('#twilight');
  let sceneRequest=0;
  scene.hidden=false;
  scene.addEventListener('click',async e=>{
    const button=e.target.closest('[data-scene]');
    if(!button)return;
    const request=++sceneRequest, night=button.dataset.scene==='blue';
    $('#scene-error').hidden=true;
    scene.removeAttribute('aria-busy');
    if(night) {
      scene.setAttribute('aria-busy','true');
      try {
        blue.src=blue.dataset.src;
        await blue.decode();
      } catch {
        if(request===sceneRequest)$('#scene-error').hidden=false;
        return;
      } finally {
        if(request===sceneRequest)scene.removeAttribute('aria-busy');
      }
    }
    if(request!==sceneRequest)return;
    blue.classList.toggle('on',night);
    $$('[data-scene]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
  });

  // Search plain link labels in either language, including task-specific terms.
  const finder=$('#finder'), input=$('#find-input'), results=$('#results');
  function tasks(){
    const guide='./guide/'+indexFile+'?lang='+language;
    return [
      ['Studio 1.2.0 · What’s new','Studio 1.2.0 · Wat is nieuw?','#studio-120','development preview ontwikkelversie inhoud'],
      ['Online shader editor','Online shadereditor',lab+'?lang='+language+'&preset=balanced&sample=studio-v2','studio 1.2.0 look v2 online editor browser'],
      ['Edit Laguna','Laguna bewerken',lab+'?lang='+language+'&sample=laguna','shader sky water lucht glsl'],
      ['Shader setup by version','Shader installeren per versie',guide+'#shaders','studio 1.1.0 1.2.0 shaders automatic automatisch importeren quick start snelstart'],
      ['Install stable Studio '+version,'Stabiele Studio '+version+' installeren','#start','windows setup download'],
      ['Downloads and checksums','Downloads en controlesommen','#downloads','sha-256 zip cli linux'],
      ['Start your first project','Start je eerste project',guide+'#start','beginner .slyn'],
      ['Edit and save a .slyn','Een .slyn bewerken en opslaan',guide+'#save','project'],
      ['Test in Sly 3 with F5','Test met F5 in Sly 3',guide+'#play','playtest speltest'],
      ['Export a .sly3mod','Een .sly3mod exporteren',guide+'#export','package pakket'],
      ['Import and enable a mod','Een mod importeren en activeren',guide+'#install','safehouse .sly3mod rights rechten permissions'],
      ['Try playable mods','Probeer speelbare mods','#mods','samples voorbeelden'],
      ['NPC Arena · Recall Pip','NPC Arena · Roep Pip terug','arena/'+indexFile+'?lang='+language+'#demo','cinder ai demo l1 robot testwereld .slyn'],
      ['Pip vs Cinder · Control Pip','Pip vs Cinder · Bestuur Pip','arena/'+indexFile+'?lang='+language+'#duel','npc arena duel fight start l3 l1 r1 dodge ontwijk bediening controls speelbaar .sly3mod zip'],
      ['Rotate Astra in 3D','Draai Astra in 3D','#astra','jetpack glb'],
      ['Edit a model','Een model bewerken',guide+'#model','blender glb'],
      ['Build or edit a level','Een level bouwen of bewerken',guide+'#levels','venice venetië world map'],
      ['Place a guard on patrol','Een bewaker laten patrouilleren','#tool-tabs-2','npc patrol ai'],
      ['Animate a model','Een model animeren',guide+'#animation','rig animation'],
      ['Write code with the SDK','Programmeren met de SDK',guide+'#advanced','c++ lua wasm'],
      ['Look up an SDK function','Een SDK-functie opzoeken',offline?'#sdk':'sdk/?lang='+language+'#api','header c++ api'],
      ['Compare Studio Look','Studio Look vergelijken','#shaders','shader studio glsl luna notte'],
      ['Install textures and set up POM + PBR','Texturen installeren en POM + PBR instellen','#texture-packs','hd parallax'],
      ['Venice Canal · Blue Hour and Afterglow','Venice Canal · Blue Hour en Afterglow',guide+'#canal','blue harbor harbour 04 v_canal venetië atmosphere sfeer omgevingsmods'],
      ['Tune water and lighting','Water en licht instellen','#tool-tabs-3','fog mist blue hour afterglow'],
      ['Fix a shader or restore a backup','Een shader herstellen of een back-up terugzetten','lab/guide.html?lang='+language+'#rollback','rollback'],
      ['Troubleshoot Studio','Problemen met Studio oplossen',guide+'#fixes','help hulp'],
      ['Easy mode · 1.2.0','Easy-modus · 1.2.0',guide+'#easy','beginner'],
      ['Node editor · 1.2.0','Node-editor · 1.2.0',guide+'#logic','logic logica']
    ];
  }
  function filterTasks(){
    const words=input.value.trim().toLowerCase().split(/\s+/);
    const matches=tasks().filter(([en,nl,,keys])=>{
      const terms=(en+' '+nl+' '+keys).toLowerCase();
      return words.every(w=>terms.includes(w));
    });
    results.innerHTML=matches.map(([en,nl,url])=>'<li>'+links(t(en,nl),url,'arrow')+'</li>').join('');
    results.scrollTop=0;
    const n=matches.length;
    $('#find-count').textContent=n ? t(n+(n===1?' result':' results'),n+(n===1?' resultaat':' resultaten'))
      : t('No results. Try a shorter search.','Geen resultaten. Probeer een kortere zoekterm.');
  }
  function openFinder(){
    toggle(false);
    input.value='';
    filterTasks();
    finder.showModal();
    input.focus();
  }
  $('#find').hidden=false;
  $('#find').onclick=openFinder;
  $('#close-find').onclick=()=>finder.close();
  input.oninput=filterTasks;
  finder.addEventListener('click',e=>{if(e.target.closest('a'))finder.close();});
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('dialog[open]')&&!e.target.matches('input,textarea,select,[contenteditable]')){
      e.preventDefault();openFinder();
    }
  });
  finder.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing){
      e.preventDefault();finder.close();return;
    }
    if(e.target===input&&e.key==='Enter'&&!e.isComposing){
      e.preventDefault();results.querySelector('a')?.click();return;
    }
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    const choices=[input,...results.querySelectorAll('a')], i=choices.indexOf(e.target);
    if(i<0)return;
    e.preventDefault();
    choices[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus();
  });

  const preview=$('.look-preview'), stage=$('#look-stage'), compare=$('.compare');
  const slider=$('.compare input'), dialog=$('#look-dialog'), choices=$$('[data-look]');
  const extra=$('[data-look="world-real"]');
  const captures={
    'world-real':['media/world-real-original.png','media/world-real-studio-v2.png'],
    studio:['media/compare-original.png','media/compare-studio.png'],
    ink:['media/compare-original.png','media/compare-ink.png'],
    skies:['../shader-studio/Shots/opengl-Standard-122.png','../shader-studio/Shots/opengl-LanternSkies-122.png']
  };
  function lookLabels(){
    const active=$('.looks [aria-pressed=true]');
    const native=active===extra, ink=active.dataset.look==='ink', skies=active.dataset.look==='skies';
    const title=active.textContent;
    $('#look-origin').textContent=t('Game captures · SafeHouse','Spelopnamen · SafeHouse')+(native?' · PAL':'')+' · OpenGL';
    $('#native-tools').hidden=$('#native-info').hidden=!native;
    stage.classList.toggle('native',native);
    $('.before-name').textContent=native?t('No shader','Zonder shader'):t('Original','Origineel');
    $('.after-name').textContent=title;
    $('.compare img').alt='SafeHouse · '+$('.before-name').textContent;
    $('.compare .after').alt='SafeHouse · '+title;
    // The WebGL editor offers editable GLSL only. Lantern Skies is built in.
    $('#lab-link').hidden=skies;
    const preset=native?'&preset=balanced&sample=studio-v2':ink?'&preset=ink&strength=85':'&preset=lantern&strength=100';
    $('#lab-link').href=lab+'?lang='+language+preset;
    $('#lab-link span').textContent=t('Edit ','Bewerk ')+title;
    $('#gallery-link').href='../shader-studio/'+indexFile+'?lang='+language+(skies?'&profile=LanternSkies&angle=122':'');
    $('#gallery-link span').textContent=skies?t('Compare Lantern Skies in the gallery','Vergelijk Lantern Skies in de galerij'):t('Four-profile gallery','Galerij met vier profielen');
    updateSplit();
  }
  function updateSplit(){
    const before=$('.before-name'),after=$('.after-name'),x=Number(slider.value);
    const native=stage.classList.contains('native');
    slider.setAttribute('aria-valuetext',x+'% '+before.textContent+', '+(100-x)+'% '+after.textContent);
    compare.style.setProperty('--pos',x+'%');
    // Keep every game pixel clear when displaying either side in full.
    compare.querySelector('.divider').hidden=native&&(x===0||x===100);
    before.hidden=after.hidden=native;
    if(!native){
      before.hidden=slider.clientWidth*x/100 < before.offsetWidth+20;
      after.hidden=slider.clientWidth*(100-x)/100 < after.offsetWidth+20;
    }
    for(const button of $$('[data-split]'))button.setAttribute('aria-pressed',String(button.dataset.split===slider.value));
  }
  slider.oninput=updateSplit;
  new ResizeObserver(updateSplit).observe(slider);
  for(const button of $$('[data-split]'))button.onclick=()=>{slider.value=button.dataset.split;updateSplit();};
  $('#enlarge-look').onclick=()=>{
    dialog.append(stage);
    dialog.showModal();
    slider.focus({preventScroll:true});
  };
  $('#close-look').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    preview.insertBefore(stage,dialog);
    $('#enlarge-look').focus({preventScroll:true});
  });
  let latest=0;
  async function selectLook(button,initial=false){
    const request=initial?0:++latest;
    if(request===latest){
      $('#look-error').hidden=true;
      preview.setAttribute('aria-busy','true');
    }
    try {
      const pair=await Promise.all(captures[button.dataset.look].map(async src=>{
        const img=new Image();
        img.src=src;
        await img.decode();
        return img;
      }));
      const [left,right]=pair;
      if(!left.naturalWidth||!left.naturalHeight||left.naturalWidth!==right.naturalWidth||
         left.naturalHeight!==right.naturalHeight)throw Error('Mismatched captures');
      if(button===extra){
        extra.hidden=false;
        $('.looks').classList.add('four');
        $('[data-look=studio]').textContent='Studio Look v1';
      }
      // A late download must never replace a choice already made by the visitor.
      if(request!==latest){
        if(initial)lookLabels();
        return;
      }
      const ratio=left.naturalWidth/left.naturalHeight;
      compare.style.aspectRatio=String(ratio);
      dialog.style.setProperty('--photo-ratio',ratio);
      right.className='after';
      const previous=compare.querySelectorAll('img');
      previous[0].replaceWith(left);
      previous[1].replaceWith(right);
      choices.forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
      if(initial)slider.value='50';
      lookLabels();
    } catch {
      if(request===latest&&!initial)$('#look-error').hidden=false;
    } finally {
      if(request===latest)preview.removeAttribute('aria-busy');
    }
  }
  choices.forEach(button=>button.onclick=()=>selectLook(button));
  render();
  // Only a bundle containing the approved pair opts in. A local preview may request
  // the same two fixed filenames. No URL or image content comes from the query.
  if(preview.dataset.nativePair==='world-real'||new URLSearchParams(location.search).get('capture')==='world-real'){
    if('IntersectionObserver' in window){
      const lazy=new IntersectionObserver(rows=>{
        if(!rows.some(row=>row.isIntersecting))return;
        lazy.disconnect();
        selectLook(extra,true);
      },{rootMargin:'500px 0px'});
      lazy.observe(preview);
    }else selectLook(extra,true);
  }

  function openSection(hash) {
    const section=document.getElementById(hash.slice(1));
    if(section?.matches('details'))section.open=true;
    if(section?.matches('[role=tab]')&&section.getAttribute('aria-selected')!=='true')section.click();
    return section;
  }
  window.addEventListener('hashchange',()=>openSection(location.hash));
  const initial=openSection(location.hash);
  if(initial)requestAnimationFrame(()=>initial.scrollIntoView({behavior:'instant'}));
  const sections=$$('nav a[href^="#"]').map(a=>[a,document.querySelector(a.hash)]);
  let scheduled=false;
  function markSection(){
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{
      scheduled=false;
      const current=sections.filter(([,el])=>el.getBoundingClientRect().top<=155).at(-1)?.[0];
      sections.forEach(([a])=>{
        a.classList.toggle('active',a===current);
        if(a===current)a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      });
    });
  }
  window.addEventListener('scroll',markSection,{passive:true});
  markSection();
})();
