// Compare without modifying the project. Display EV, source image and inspection stay local.
(() => {
  'use strict';
  const {$,tr,tip,pressed,expand,message,notice,confirm} = window.studioUI;
  window.studioComparison = function(events) {
    const scene = $('#scene'), img = $('#reference'), canvas = $('#output'), frame = $('#frame');
    const viewport = $('#viewport'), pan = $('#pan'), split = $('#split'), comparison = $('#comparison');
    const pause = $('#pause'), pin = $('#pin'), time = $('#seconds'), exposure = $('#exposure');
    const zoom = $('#zoom'), difference = $('#difference'), meter = $('#meter'), inspect = $('#inspect');
    const px = $('#px'), py = $('#py');
    let ready = false, lost = false, pending = true, failure = null, frameRequest = 0;
    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pinned = false, originalPause = false, actual = false, diff = false;
    let selected = 'quay', localURL = '', name = '', running = false, rendered = false;
    let provenance = null, captureFile = null;
    const localOption = frame.querySelector('[value=local]');
    const help = $('#capture-help'), localSource = $('#local-source');
    const pixels = 8388608;
    let width = 0, height = 0, tick = 0;
    let renderer = null;
    const offline = location.protocol === 'file:';
    const quay = () => offline ? window.studioOfflineQuay : 'quay.png';
    const fallback = () => ({
      en:'WebGL 2 unavailable. Save the project and run Check GLSL in desktop Studio.',
      nl:'WebGL 2 is niet beschikbaar. Bewaar het project en kies GLSL controleren in Studio.'
    });
    try {
      renderer = window.frameRenderer(canvas, img, {
        onLost() {
          lost = true;
          failure = {en:'WebGL context lost. Save the project while the preview recovers.',
                     nl:'WebGL is onderbroken. Bewaar het project terwijl het voorbeeld herstelt.'};
          show();
          events.state();
        },
        onRestore() {
          lost = false;
          failure = null;
          ready = !!img.naturalWidth;
          events.restored?.();
          changed();
          events.state();
        },
        onError(error) {
          failure = error;
          queueMicrotask(() => {show();events.state();});
        }
      });
    } catch { failure = fallback(); }
    if (!renderer) failure ||= fallback();

    function fit() {
      if (!width || !height || !pan.clientWidth) return;
      const scale = actual ? 1/(devicePixelRatio || 1) : Math.min(pan.clientWidth/width,pan.clientHeight/height);
      scene.style.width = width*scale+'px';
      scene.style.height = height*scale+'px';
    }
    function dimensions() {
      const stats = renderer?.stats();
      width = stats?.width || img.naturalWidth;
      height = stats?.height || img.naturalHeight;
      if (!width || !height) return;
      viewport.style.setProperty('--aspect', width+' / '+height);
      $('#dimensions').textContent = width+' × '+height;
      px.max = width-1;
      py.max = height-1;
      fit();
    }
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(pan);
    window.addEventListener('resize', fit);

    function show() {
      const live = !!renderer && !lost && ready && rendered;
      const synthetic = renderer?.stats().mode === 'lights';
      const demo = renderer?.stats().mode !== 'look';
      const fixed = pinned || synthetic;
      const full = document.fullscreenElement === comparison || comparison.classList.contains('expanded');
      frame.disabled = $('#local').disabled = $('#local-close').disabled = fixed || pending;
      const local = selected === 'local' && !synthetic;
      localSource.hidden = !local;
      $('#local-lights').hidden = !local || !captureFile || !events.lights?.source();
      const blocked = fixed || pending || !events.lights?.ready();
      $('#local-lights').disabled = blocked;
      if ($('#point-preview')) $('#point-preview').disabled = blocked;
      const label = provenance?.synthetic ? tr('Synthetic test','Synthetische test') :
        provenance ? tr('Local game capture','Lokale spelopname') : tr('Local photo','Lokale foto');
      localOption.textContent = label;
      const origin = provenance && !provenance.synthetic ?
        [tr('world ','wereld ')+provenance.world, tr('frame ','beeld ')+provenance.frame,
         provenance.backend === 'opengl' ? 'OpenGL' : 'Vulkan'] : [];
      const identity = local ? [label,...origin,tr('Only in this tab','Alleen in dit tabblad')].join(' · ') : '';
      if ($('#local-label').textContent !== identity) $('#local-label').textContent = identity;
      pause.disabled = time.disabled = pinned || !live || !running || demo;
      exposure.disabled = pinned || !live;
      pin.disabled = pending || (!live && !pinned);
      difference.disabled = inspect.disabled = !live;
      // Preserve inspection mode while its measurement is unavailable.
      meter.style.display = live ? '' : 'none';
      // A synthetic light fixture must never fall back to a local photograph.
      img.hidden = synthetic && !live;
      zoom.disabled = !width;
      pressed(pin,pinned);
      pressed(pause,paused);
      pressed(zoom,actual);
      pressed(difference,diff);
      $('#before').textContent = synthetic ? tr('Unlit','Onbelicht') : tr('Original','Origineel');
      $('#split').setAttribute('aria-valuetext',split.value+'% '+$('#before').textContent.toLowerCase());
      pressed($('#fullscreen'),full);
      tip(pause, paused ? tr('Play','Afspelen') : tr('Pause','Pauzeren'));
      tip(pin, pinned ? tr('Unpin','Losmaken') : tr(pin.dataset.tip,pin.dataset.tipNl));
      tip($('#fullscreen'), full ? tr('Exit full screen','Volledig scherm verlaten') : tr('Full screen','Volledig scherm'));
      pause.querySelector('use').setAttribute('href',paused ? '#i-play' : '#i-pause');
      $('#fullscreen use').setAttribute('href',full ? '#i-collapse' : '#i-expand');
      scene.classList.toggle('ready',live);
      scene.classList.toggle('flat',diff || !meter.hidden);
      scene.classList.toggle('picking',!meter.hidden);
      $('#before').style.visibility = diff || !meter.hidden || +split.value === 0 ? 'hidden' : 'visible';
      $('#after').textContent = diff ? tr('Difference ×4','Verschil ×4') : name;
      $('#after').hidden = !live || (!diff && meter.hidden && +split.value === 100);
      split.disabled = !live || diff || !meter.hidden;
      if (!live || !running || paused || pinned || demo) clearInterval(tick);
      else {
        clearInterval(tick);
        tick = setInterval(() => {
          if (document.activeElement !== time) time.value = renderer.time().toFixed(1);
        }, 250);
      }
    }
    function setPaused(value) {
      paused = value;
      renderer?.pause(value);
      if (value && renderer) time.value = renderer.time().toFixed(1);
      show();
    }
    pause.onclick = () => setPaused(!paused);
    pin.onclick = () => {
      pinned = !pinned;
      if (pinned) originalPause = paused;
      setPaused(pinned || originalPause);
    };
    function numeric(input, set, fallback) {
      input.onchange = () => {
        if (input.validity.valid && input.value !== '') set(+input.value);
        else input.value = fallback();
      };
    }
    let ev = 0;
    numeric(time, t => {renderer.time(t);setPaused(true);measure();}, () => renderer.time().toFixed(1));
    numeric(exposure, value => {ev = value; renderer.exposure(value);}, () => ev);
    split.oninput = () => {
      scene.style.setProperty('--split', split.value+'%');
      renderer?.split(meter.hidden ? +split.value/100 : 0);
      split.setAttribute('aria-valuetext', split.value+'% '+tr('original','origineel'));
      show();
    };
    difference.onclick = () => {diff = !diff;renderer.difference(diff);show();};
    zoom.onclick = () => {
      actual = !actual;
      pan.classList.toggle('zoomed',actual);
      fit();
      pan.scrollTop = (pan.scrollHeight-pan.clientHeight)/2;
      pan.scrollLeft = (pan.scrollWidth-pan.clientWidth)/2;
      show();
    };
    $('#fullscreen').onclick = async () => {
      if (document.fullscreenElement === comparison) {await document.exitFullscreen();return;}
      if (!comparison.classList.contains('expanded') && comparison.requestFullscreen) {
        try {await comparison.requestFullscreen();return;} catch {}
      }
      comparison.classList.toggle('expanded');
      show();
      fit();
    };
    document.addEventListener('fullscreenchange', () => {show();fit();});
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('dialog[open]') && comparison.classList.contains('expanded')) $('#fullscreen').click();
    });
    function measure() {
      if (meter.hidden || !renderer || !ready || lost || !rendered) return;
      const x = Math.min(width-1,Math.max(0,Math.floor(+px.value)));
      const y = Math.min(height-1,Math.max(0,Math.floor(+py.value)));
      px.value = x;
      py.value = y;
      try {
        const sample = renderer.inspect(x,y), bins = renderer.histogram();
        if (!sample || !bins) return;
        const rgb = values => values.slice(0,3).join(' · ');
        $('#pixel').textContent = $('#before').textContent+'  '+rgb(sample.before)+'   →   '+rgb(sample.after);
        const graph = $('#histogram'), ctx = graph.getContext('2d');
        ctx.clearRect(0,0,graph.width,graph.height);
        ctx.fillStyle = '#68e0db';
        const peak = Math.log1p(Math.max(1,...bins));
        bins.forEach((value,i) => {
          const bar = graph.height*Math.log1p(value)/peak;
          ctx.fillRect(i*2,graph.height-bar,2,bar);
        });
      } catch (error) {notice(message(error),true);}
    }
    $('#measure').onclick = measure;
    inspect.onclick = () => {
      expand(inspect,meter.hidden);
      split.oninput();
      if (!meter.hidden) measure();
    };
    scene.addEventListener('click', event => {
      if (meter.hidden) return;
      const box = scene.getBoundingClientRect();
      px.value = Math.floor((event.clientX - box.left)*width/box.width);
      py.value = Math.floor((event.clientY - box.top)*height/box.height);
      setPaused(true);
      measure();
    });
    function changed() {
      dimensions();
      show();
      measure();
    }
    function loaded() {
      pending = false;
      try {
        renderer?.load(img,selected === 'quay' ? 'quay' : null);
        ready = true;
        if (renderer && !lost) failure = null;
        px.value = Math.floor(img.naturalWidth/2);
        py.value = Math.floor(img.naturalHeight/2);
      } catch (error) {failure = error;ready = false;}
      changed();
      events.state();
      if (selected === 'local' && !document.fullscreenElement && !comparison.classList.contains('expanded')) {
        requestAnimationFrame(() => {
          if (viewport.getBoundingClientRect().bottom > innerHeight)
            viewport.scrollIntoView({block:'center',behavior:'instant'});
        });
      }
    }
    const errorFrame = {
      en:'Choose a PNG, JPEG or WebP up to 32 MiB, 4096 pixels per side and 8,388,608 pixels in total, or a valid .sfcapture.',
      nl:'Kies een PNG, JPEG of WebP tot 32 MiB, 4096 pixels per zijde en 8.388.608 pixels in totaal, of een geldige .sfcapture.'
    };
    function rejected(error = errorFrame) {
      if (!error.en || !error.nl) error = errorFrame;
      pending = false;
      frame.value = selected;
      if (!ready) failure = error;
      else if (document.fullscreenElement === comparison || comparison.classList.contains('expanded')) {
        $('#capture-error').textContent = message(error);
        $('#capture-error').hidden = false;
      } else notice(message(error),true);
      show();
      events.state();
    }
    // Keep only the original colour. The replay's selected debug view, depth,
    // camera and light buffers never enter the colour editor or its project.
    async function colourFrame(session) {
      const {width,height,synthetic,world,frame,backend} = session.info;
      if (width*height > pixels) throw {
        en:'Colour comparison is limited to 8,388,608 pixels. Open Captured buffers to inspect the full capture.',
        nl:'De kleurvergelijking ondersteunt maximaal 8.388.608 pixels. Kies Opgenomen buffers voor de volledige opname.'
      };
      const data = session.colour();
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      try {
        const rgba = new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength);
        surface.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
        const blob = await new Promise(done => surface.toBlob(done,'image/png'));
        if (!blob) throw errorFrame;
        return {blob,source:{synthetic,world,frame,backend}};
      } finally {surface.width = surface.height = 0;}
    }
    async function localFrame(file) {
      if (typeof file.colour === 'function') return colourFrame(file);
      if (/\.sfcapture$/i.test(file.name)) {
        const session = await window.studioReplay.open(file);
        try {return await colourFrame(session);}
        finally {session.dispose();}
      }
      if (file.size > 32*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type))
        throw errorFrame;
      // Check the actual self-contained raster format before creating a URL.
      const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer());
      const magic = String.fromCharCode(...bytes);
      if (!/^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|RIFF....WEBP)/s.test(magic)) throw errorFrame;
      return {blob:file,source:null};
    }
    // Validate the next image before replacing the reference or releasing the previous local URL.
    async function open(next, input = null, current = null, originalFile = null) {
      if (pending || pinned || renderer?.stats().mode === 'lights') return;
      const n = ++frameRequest;
      let candidate = '';
      pending = true;
      $('#capture-error').hidden = true;
      show();
      events.state();
      try {
        const {blob,source} = input ? await localFrame(input) : {blob:null,source:null};
        const test = new Image();
        if (blob) candidate = URL.createObjectURL(blob);
        const url = candidate || (next === 'quay' ? quay() :
          '../../shader-studio/Shots/opengl-Standard-'+next+'.png');
        test.src = url;
        await test.decode();
        if (test.naturalWidth > 4096 || test.naturalHeight > 4096 ||
            test.naturalWidth*test.naturalHeight > pixels) throw errorFrame;
        if (n !== frameRequest || pinned || (current && !current())) {
          if (n === frameRequest) {pending = false;show();events.state();}
          return;
        }
        const old = localURL;
        localURL = candidate;
        candidate = '';
        localOption.hidden = !blob;
        provenance = source;
        captureFile = source && !source.synthetic && source.world <= 39 ? originalFile || input : null;
        frame.value = selected = next;
        if (blob) {
          expand(help,false);
          // Return to the wipe even after inspecting a pixel or a difference view.
          if (!meter.hidden) expand(inspect,false);
          if (diff) {diff = false;renderer?.difference(false);}
          if (split.value === '0' || split.value === '100') split.value = '42';
          split.oninput();
        }
        img.onload = () => {img.onload = null;loaded();if (old) URL.revokeObjectURL(old);};
        img.src = url;
        if (img.complete && img.naturalWidth) img.onload();
      } catch (error) {
        if (n !== frameRequest) return;
        if (!current) rejected(error);
        else {
          pending = false;show();events.state();
          throw error?.en && error.nl ? error : errorFrame;
        }
      } finally {if (candidate) URL.revokeObjectURL(candidate);}
    }
    const replay = window.studioReplayWindow?.(active => renderer?.pause(active || paused),
      (session,current,file) => open('local',session,current,file),events.lights);
    const openLights = () => replay?.(captureFile,true);
    $('#local-lights').onclick = openLights;
    frame.querySelector('[value=replay]').hidden = !replay;
    frame.onchange = async () => {
      const value = frame.value;
      if (value === 'replay') {frame.value = selected;replay?.(captureFile);return;}
      if (!['quay','122','192'].includes(value)) return;
      if (offline && value !== 'quay') {
        frame.value = selected;
        const path = 'shader-studio/Shots/opengl-Standard-'+value+'.png';
        if (await confirm(tr('Choose a local capture','Kies een lokale opname'),
          tr('For WebGL, the offline browser needs you to choose this PNG from the kit.',
             'Voor WebGL moet je in de offline browser zelf deze PNG uit de kit kiezen.')+'\n'+path,
          tr('Choose image','Afbeelding kiezen'))) $('#photo').click();
        return;
      }
      open(value);
    };
    help.onclick = () => expand(help,$('#capture-guide').hidden);
    $('#local-close').onclick = () => open('quay');
    $('#local').onclick = () => $('#photo').click();
    $('#photo').onchange = e => {
      const blob = e.target.files[0];
      e.target.value = '';
      if (blob) open('local',blob);
    };
    img.onerror = rejected;
    img.onload = loaded;
    renderer?.pause(paused);
    split.oninput();
    if (offline) {
      // file:// images have opaque origins. Load the exact synthetic fixture as a
      // data URL so WebGL can sample it without requiring a local HTTP server.
      const helper = document.createElement('script');
      helper.src = 'offline-quay.js?v=studio-2';
      helper.onload = () => {if (quay()) img.src = quay();else rejected();};
      helper.onerror = rejected;
      document.head.append(helper);
    } else img.src = quay();
    window.addEventListener('pagehide', e => {
      if (!e.persisted) {frameRequest++;captureFile = null;renderer?.dispose();if (localURL) URL.revokeObjectURL(localURL);}
    });
    return {
      get renderer() {return renderer;},
      get error() {return failure;},
      get lost() {return lost;},
      get pending() {return pending;},
      get ready() {return ready && !lost && !!renderer;},
      get pinned() {return pinned;},
      setTitle(value) {name = value;show();},
      clear() {
        rendered = false;
        if (!meter.hidden) {expand(inspect,false);split.oninput();}
        show();
      },
      run(files, pipeline = null,images = {}) {
        if (!renderer || lost) throw failure || fallback();
        running = renderer.run(files,pipeline,images);
        rendered = true;
        changed();
      },
      strength(value) {renderer?.strength(value);measure();},
      changed,show,openLights
    };
  };
})();
