(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const all = sel => [...document.querySelectorAll(sel)];
  function select(group, value) {
    for (const button of all('[data-' + group + ']')) {
      button.setAttribute('aria-pressed', String(button.dataset[group] === value));
    }
  }
  const car = $('#car'), hint = $('#hint');
  const translations = all('[data-nl]').map(node => [node,node.textContent,node.dataset.nl]);
  const layoutKeys = all('[data-binding="keys"]').map(key => [key, key.textContent]);
  let lang, ready = false, guide = 'model';
  function showGuide(value) {
    guide = value;
    const model = value === 'model', nl = lang === 'nl';
    const link = $('#editor-shot'), img = link.querySelector('img');
    select('guide', value);
    $('#guide-model').hidden = !model;
    $('#guide-edit').hidden = model;
    img.alt = model ? (nl ? 'Enamel en de UV-lijnen op de lak van de GT' : 'The Enamel material and GT paint UVs')
      : (nl ? 'De motorkap in de modelbewerker' : 'The front body panel in the model editor');
    link.href = value + '-' + lang + '.png';
    img.src = link.href;
  }
  for (const button of all('[data-guide]')) button.onclick = () => showGuide(button.dataset.guide);
  function showHint() {
    if (!ready) return;
    hint.textContent = lang === 'nl' ?
      'Sleep om te draaien of gebruik de pijltjestoetsen. Zoom met + en −.' :
      'Drag or use the arrow keys to orbit. Zoom with + and −.';
  }
  function changeLanguage(value) {
    lang = value === 'nl' ? 'nl' : 'en';
    const nl = lang === 'nl';
    document.documentElement.lang = lang;
    select('lang',lang);
    for (const [node,english,dutch] of translations) node.textContent = nl ? dutch : english;
    for (const link of all('[data-home]')) link.href = '../?lang=' + lang + '#mods';
    $('[data-docs]').href = '../sdk/?lang=' + lang + '#headers';
    $('#split').setAttribute('aria-label',nl ? 'Licht aan %' : 'Lights on %');
    $('#off').alt = nl ? 'Koplampen uit' : 'Headlights off';
    $('#on').alt = nl ? 'Koplampen aan' : 'Headlights on';
    $('.languages').setAttribute('aria-label',nl ? 'Taal' : 'Language');
    $('aside').setAttribute('aria-label',nl ? 'Bediening' : 'Controls');
    car.setAttribute('aria-label',nl ? '3D-model' : '3D model');
    all('[data-zoom]').forEach((node,i) => {
      node.title = (nl ? ['Inzoomen','Uitzoomen','Herstellen'] : ['Zoom in','Zoom out','Reset'])[i];
      node.setAttribute('aria-label',node.title);
    });
    showHint();
    showBindings();
    showGuide(guide);
  }
  let preference;
  try { preference = localStorage.getItem('sf-language'); } catch {}
  changeLanguage(new URL(location.href).searchParams.get('lang') || preference || navigator.language.slice(0,2));
  all('[data-lang]').forEach(button => button.onclick = () => {
    changeLanguage(button.dataset.lang);
    const target = new URL(location.href);
    target.searchParams.set('lang',lang);
    history.replaceState(null,'',target);
    try { localStorage.setItem('sf-language',lang); } catch {}
  });
  function showBindings() {
    const pad = $('[data-input=pad]').getAttribute('aria-pressed') === 'true';
    const azerty = $('[data-input=azerty]').getAttribute('aria-pressed') === 'true';
    $('#profile-choice').hidden = pad;
    for (const [k, english] of layoutKeys) {
      const standard = azerty && k.dataset.azerty || lang === 'nl' && k.dataset.nl || english;
      const advanced = lang === 'nl' && k.dataset.advancedNl || k.dataset.advanced;
      k.textContent = $('#actions').checked && advanced || standard;
    }
  }
  $('#actions').onchange = showBindings;
  function setInput(mode) {
    select('input',mode);
    for (const binding of all('[data-binding]')) binding.hidden = binding.dataset.binding !== (mode === 'pad' ? 'pad' : 'keys');
    showBindings();
  }
  for (const button of all('[data-input]')) button.onclick = () => {
    setInput(button.dataset.input);
    try { localStorage.setItem('sf-garage-input',button.dataset.input); } catch {}
  };
  let input;
  try { input = localStorage.getItem('sf-garage-input'); } catch {}
  if (!['keys','azerty','pad'].includes(input)) input = /^(nl-BE|fr-BE|fr-FR)$/i.test(navigator.language) ? 'azerty' : 'keys';
  setInput(input);
  $('.switch-input').hidden = false;

  const compare = $('.compare');
  $('#split').oninput = e => compare.style.setProperty('--split',e.target.value + '%');
  let seq = 0, choice = {shot:'front',api:'gl'}, shown = choice;
  async function switchPair(delta) {
    choice = {...choice,...delta};
    const request = ++seq;
    select('api',choice.api);
    select('shot',choice.shot);
    compare.classList.add('busy');
    compare.setAttribute('aria-busy','true');
    try {
      const pair = ['off','on'].map(mode => {
        const image = new Image();
        image.src = choice.api + '-' + choice.shot + '-' + mode + '.png';
        return image;
      });
      await Promise.all(pair.map(image => image.decode()));
      if (request !== seq) return;
      $('#off').src = pair[0].src;
      $('#on').src = pair[1].src;
      shown = choice;
      $('#photo-error').hidden = true;
    } catch {
      if (request !== seq) return;
      choice = shown;
      select('api',choice.api);
      select('shot',choice.shot);
      $('#photo-error').hidden = false;
    } finally {
      if (request === seq) {
        compare.classList.remove('busy');
        compare.setAttribute('aria-busy','false');
      }
    }
  }
  for (const group of ['api','shot']) {
    all('[data-' + group + ']').forEach(button => button.onclick = () => switchPair({[group]:button.dataset[group]}));
  }

  // Orbit around the centre of the model. In the cockpit the eye stays put.
  const views = {
    outside: {eye:[-4.44,2.09,5.91],aim:[0,.71,.18],fov:.46},
    front:   {eye:[-.25,1.10,5.35],aim:[0,.68,.2],fov:.43},
    rear:    {eye:[-4.35,2.28,-5.7],aim:[0,.73,-.16],fov:.46},
    seat:    {eye:[-.225,1.269,-.499],aim:[-.207,.99,.413],fov:.85}
  };
  const state = {light:1,open:0,speed:0,steering:0,brake:false,roll:0};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  let view, yaw, pitch, radius, zoom, door = 0, goal = 0, braking = 0;
  let previous, handle = 0, visible = true, draw;
  function request() {
    if (ready && visible && !document.hidden && !handle) handle = requestAnimationFrame(frame);
  }
  function frame(now) {
    handle = 0;
    if (!ready || !visible || document.hidden) { previous = undefined; return; }
    const dt = previous == null ? 0 : Math.min(.067,(now-previous)/1000);
    const pixelRatio = Math.min(2,window.devicePixelRatio || 1);
    const width = Math.max(1,Math.round(car.clientWidth * pixelRatio));
    const height = Math.max(1,Math.round(car.clientHeight * pixelRatio));
    if (car.width !== width || car.height !== height) {
      car.width = width;
      car.height = height;
    }
    const from = views[view], seat = view === 'seat';
    const x = Math.sin(yaw)*Math.cos(pitch), y = Math.sin(pitch), z = Math.cos(yaw)*Math.cos(pitch);
    const delta = [x*radius,y*radius,z*radius];
    state.eye = seat ? from.eye : from.aim.map((v,i) => v+delta[i]);
    state.aim = seat ? from.eye.map((v,i) => v-delta[i]) : from.aim;
    const field = Math.max(from.fov,2*Math.atan((seat ? .73 : .355)*height/width));
    state.fov = 2*Math.atan(Math.tan(field/2)/zoom);
    door = reduced.matches ? goal : door + clamp(goal-door,-dt/.72,dt/.72);
    state.open = door*door*(3-2*door);
    state.roll = (state.roll+dt*state.speed/3.6/.33)%(2*Math.PI);
    state.brake = now < braking;
    try { draw(state); } catch (error) { fallback(error); return; }
    if (door !== goal || state.speed || state.brake) {
      previous = now;
      request();
    } else previous = undefined;
  }
  function preset(name) {
    view = name;
    const p = views[view];
    const [x,y,z] = p.eye.map((v,i) => v-p.aim[i]);
    yaw = Math.atan2(x,z);
    radius = Math.hypot(x,y,z);
    pitch = Math.asin(y/radius);
    zoom = 1;
    select('view',view);
    request();
  }
  function orbit(dx,dy) {
    const seat = view === 'seat';
    yaw -= dx;
    pitch = clamp(pitch+dy,seat ? -.58 : .015,seat ? .94 : 1.48);
    if (!seat) select('view','');
    request();
  }
  function changeZoom(factor) {
    zoom = clamp(zoom*factor,.65,3.8);
    request();
  }
  for (const b of all('[data-view]')) b.onclick = () => preset(b.dataset.view);
  for (const b of all('[data-zoom]')) b.onclick = () => {
    const action = b.dataset.zoom;
    if (action === 'reset') preset('outside');
    else changeZoom(action === 'in' ? 1.22 : 1/1.22);
  };
  $('#doors').onclick = () => {
    goal = 1-goal;
    $('#doors').setAttribute('aria-pressed',String(!!goal));
    request();
  };
  $('#lights').onclick = () => {
    state.light = 1-state.light;
    $('#lights').setAttribute('aria-pressed',String(!!state.light));
    request();
  };
  function drive() {
    const velocity = +$('#speed').value;
    if (Math.abs(velocity) < Math.abs(state.speed)) braking = performance.now()+360;
    state.steering = +$('#steer').value;
    state.speed = velocity;
    $('#velocity').value = velocity + ' km/h';
    $('#angle').value = state.steering + '°';
    request();
  }
  $('#steer').oninput = $('#speed').oninput = drive;
  $('#stop').onclick = () => {
    $('#steer').value = $('#speed').value = 0;
    drive();
  };
  let pointer;
  car.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    car.setPointerCapture(e.pointerId);
    pointer = e;
  };
  car.onpointermove = e => {
    if (e.pointerId !== pointer?.pointerId) return;
    orbit((e.clientX-pointer.clientX)*5/car.clientWidth,(e.clientY-pointer.clientY)*2/car.clientHeight);
    pointer = e;
  };
  car.onlostpointercapture = () => { pointer = null; };
  car.onkeydown = e => {
    const actions = {
      ArrowLeft:() => orbit(-.12,0),ArrowRight:() => orbit(.12,0),
      ArrowUp:() => orbit(0,.08),ArrowDown:() => orbit(0,-.08),
      '+':() => changeZoom(1.16),'=':() => changeZoom(1.16),'-':() => changeZoom(1/1.16),
      Home:() => preset('outside')
    };
    if (Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key](); }
  };
  function fallback(error) {
    if (error) console.warn('Model preview unavailable',error);
    ready = false;
    car.hidden = hint.hidden = $('.camera').hidden = $('fieldset').hidden = true;
    $('#poster').hidden = $('#fallback').hidden = false;
    $('#badge').textContent = 'Blender';
  }
  async function setup() {
    const gl = car.getContext('webgl2',{alpha:false, antialias:true});
    if (!gl) return fallback();
    const {makeRenderer} = await import('./renderer.js');
    draw = await makeRenderer(car,gl);
    if (gl.isContextLost()) return fallback();
    ready = true;
    $('#poster').hidden = $('#fallback').hidden = true;
    car.hidden = hint.hidden = $('.camera').hidden = $('fieldset').hidden = $('fieldset').disabled = false;
    $('#badge').textContent = '3D · GLB';
    showHint();
    preset('outside');
  }
  car.addEventListener('webglcontextlost',event => {event.preventDefault(); fallback();});
  car.addEventListener('webglcontextrestored',() => setup().catch(fallback));
  document.addEventListener('visibilitychange',() => { previous = undefined; request(); });
  new ResizeObserver(request).observe($('.viewport'));
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; request(); }).observe(car);
  setup().catch(fallback);
})();
