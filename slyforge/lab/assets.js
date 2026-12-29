// Public project rasters and private preview masks use different inputs.
// Only a normalized, bounded RGB8 copy ever enters the project history.
(() => {
  'use strict';
  const {$,tr,tip,node,confirm,message} = window.studioUI;
  const pack = window.studioPack, modules = window.studioModules;
  const bad = () => ({
    en:'Choose a valid PNG or JPEG up to 32 MiB, 32 megapixels and 16,384 pixels per side.',
    nl:'Kies een geldige PNG of JPEG tot 32 MiB en 32 megapixels, met maximaal 16.384 pixels per zijde.'
  });
  const dimensions = (w,h) => {
    if (!w || !h || w>16384 || h>16384 || w*h>32000000) throw bad();
  };
  // Check dimensions before requesting a decode. Ignore extensions and MIME
  // hints. JPEG metadata can precede the frame marker, including EXIF.
  function header(bytes) {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if (bytes.length>=33 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
        view.getUint32(8)===13 && view.getUint32(12)===0x49484452) {
      dimensions(view.getUint32(16),view.getUint32(20));
      return 'image/png';
    }
    if (bytes[0]===255 && bytes[1]===216) {
      let i=2;
      while (i+4<bytes.length && bytes[i]===255) {
        while (bytes[i]===255) ++i;
        const marker = bytes[i++];
        if (!marker || marker===218 || i+2>bytes.length) break;
        const size = view.getUint16(i);
        if (size<2 || i+size>bytes.length) break;
        if ([192,193,194].includes(marker)) {
          if (size<8) break;
          dimensions(view.getUint16(i+5),view.getUint16(i+3));
          return 'image/jpeg';
        }
        i += size;
      }
    }
    throw bad();
  }
  async function decode(file,{width,height}) {
    if (!(file instanceof Blob) || file.size>32*1024*1024) throw bad();
    const type = header(new Uint8Array(await file.arrayBuffer()));
    const canvas = document.createElement('canvas');
    let bitmap;
    try {
      bitmap = await createImageBitmap(file.slice(0,file.size,type));
      dimensions(bitmap.width,bitmap.height);
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d',{alpha:false,colorSpace:'srgb'});
      ctx.fillStyle = '#000';
      ctx.fillRect(0,0,width,height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap,0,0,width,height);
      const rgba = ctx.getImageData(0,0,width,height).data, rgb = new Uint8Array(width*height*3);
      for (let i=0,j=0;i<rgba.length;i+=4) {
        rgb[j++] = rgba[i]; rgb[j++] = rgba[i+1]; rgb[j++] = rgba[i+2];
      }
      return rgb;
    } catch {throw bad();}
    finally {bitmap?.close();canvas.width = canvas.height = 0;}
  }
  function thumbnail(canvas,pixels) {
    canvas.hidden = !pixels;
    canvas.previousElementSibling.toggleAttribute('hidden',!!pixels);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if (!pixels) return;
    const image = ctx.createImageData(canvas.width,canvas.height);
    for (let i=0,j=0;i<pixels.length;i+=3) {
      image.data[j++] = pixels[i]; image.data[j++] = pixels[i+1]; image.data[j++] = pixels[i+2]; image.data[j++] = 255;
    }
    ctx.putImageData(image,0,0);
  }
  window.studioAssetUI = function({project,revision,renderer,busy,commit,edit}) {
    const desk = $('#asset-desk'), status = $('#asset-alert'), list = $('#asset-modules');
    const slots = Object.keys(pack.imageTypes);
    const edges = {sky:$('#sky-edge'),water:$('#water-edge')};
    const maskInput = $('#region-mask-file');
    let previousImages = {}, signature = '', locked, blocked;
    function alert(text='',error=false) {
      status.hidden = !text;
      status.textContent = text;
      status.classList.toggle('bad',error);
    }
    const label = id => id==='sky' ? tr('Sky','Lucht') : tr('Water','Water');
    const describe = id => ({
      sky:tr('Blend your sky image into the sky mask.','Meng je luchtbeeld binnen het luchtmasker.'),
      water:tr('Blend your water image into the water mask.','Meng je waterbeeld binnen het watermasker.'),
      waves:tr('Animate ripples in the water mask.','Laat rimpels bewegen in het watermasker.'),
      light:tr('Paint a warm pool of light at an adjustable screen position.',
        'Schilder een warme lichtvlek op een instelbare schermpositie.'),
      fog:tr('Blend a soft mist band across the image.','Meng een zachte nevelband door het beeld.'),
      tone:tr('Adjust warmth and contrast around a midpoint.','Regel warmte en contrast rond een middentoon.')
    })[id];
    const changed = () => ({en:'The project changed. Try again on the current version.',
      nl:'Het project is gewijzigd. Probeer opnieuw in de huidige versie.'});
    function model() {return pack.parsePipeline(project().pipeline);}
    const copyNote = () => model().libraries ? '' : tr(
      ' Your first module creates a new project ID on save.',
      ' Bij de eerste module krijgt je project bij het opslaan een eigen ID.');
    function moduleInfo(id,files) {
      const entry = window.studioLibraries.shadeEntry(files['post.frag']);
      return ['#include "'+modules.filename(id)+'"','sfShade → '+modules.statement(id,entry.rgb,entry.uv)];
    }
    async function add(id) {
      if (locked || blocked || !project().pipeline) return;
      alert();
      const before = revision(), {files} = project(), key = modules.filename(id);
      try {
        const next = modules.add(files,model(),[id]);
        if (!await confirm(tr('Add and edit ','Toevoegen en bewerken · ')+key,
          describe(id)+tr(' The editor links this file to post.frag. Save the project to keep your changes.',
            ' De editor koppelt dit bestand aan post.frag. Bewaar het project om je wijzigingen te behouden.')+copyNote(),
          tr('Add and edit','Toevoegen en bewerken'),moduleInfo(id,files))) return;
        if (before!==revision() || locked) throw changed();
        commit(next);
        edit(key);
      } catch (error) {alert(message(error),true);}
    }
    function moduleButtons(libraries) {
      const existing = Object.keys(libraries).sort();
      const key = [window.studioUI.language,...existing].join('|');
      if (signature!==key) {
        signature = key;
        list.replaceChildren();
        const all = new Set([...modules.ids.map(modules.filename),...existing]);
        for (const file of all) {
          const id = file.slice(4,-5), present = existing.includes(file);
          const button = node('button',null,{class:'chip',id:'module-'+id,type:'button'});
          button.dataset.linked = String(present);
          button.append(node('span',present?'✎':'+',{'aria-hidden':'true'}),node('span',file.slice(4)));
          tip(button,(present ? tr('Edit ','Bewerk ') : tr('Add ','Toevoegen · '))+file+
            (modules.ids.includes(id) ? ' · '+describe(id) : ''));
          button.onclick = () => present ? edit(file) : add(id);
          list.append(button);
        }
      }
      for (const button of list.children)
        button.disabled = locked || (button.dataset.linked==='false' && (blocked || existing.length>=8));
    }
    async function image(id,file) {
      if (!file || locked || blocked || !project().pipeline) return;
      const before = revision(), {images,files} = project();
      const type = pack.imageTypes[id];
      alert(tr('Scaling image…','Beeld schalen…'));
      busy(true);
      try {
        const pixels = await decode(file,type);
        if (revision()!==before) throw changed();
        const graph = model(), key = modules.filename(id);
        const helper = id==='sky'?'sfSkyImage':'sfWaterImage';
        const bound = Object.hasOwn(graph.libraries || {},key) ||
          [files['post.frag'],files['common.glsl'],...Object.values(graph.libraries || {})].some(text=>text.includes(helper));
        let next = {};
        if (!bound) {
          try {next = modules.add(files,graph,[id]);}
          catch (error) {
            if (!await confirm(tr('Store only the image?', 'Alleen de afbeelding bewaren?'),
              message(error)+'\n'+tr('Connect the image in your own GLSL for it to appear.',
                'Koppel het beeld zelf in GLSL om het te tonen.'),tr('Store image','Beeld bewaren'))) return;
          }
          if (next.files && !await confirm(tr('Add image and module?', 'Beeld en module toevoegen?'),
            type.path+' · '+type.width+' × '+type.height+'\n'+tr(
            'The full image is stored as RGB8 with transparency on black. Add editable GLSL to use it in the shader. Both changes undo together.',
            'Het volledige beeld wordt RGB8 met transparantie op zwart. Voeg bewerkbare GLSL toe om het in de shader te gebruiken. Eén keer ongedaan maken herstelt beide.')+copyNote(),
            tr('Add and connect','Toevoegen en koppelen'),moduleInfo(id,files))) return;
        }
        if (revision()!==before) throw changed();
        commit({...next,images:{...images,[id]:pixels}});
        alert(type.path+' · '+type.width+' × '+type.height+' · RGB8'+
          (!graph.passes.includes('look') ? tr(' · Enable the GLSL look to display it.',' · Zet de GLSL-stijl aan om het te zien.') : ''));
      } catch (error) {alert(message(error),true);}
      finally {
        if (status.textContent===tr('Scaling image…','Beeld schalen…')) alert();
        busy(false);
      }
    }
    for (const id of slots) {
      const open = $('#'+id+'-open'), input = $('#'+id+'-file'), zone = open.parentElement;
      open.onclick = () => input.click();
      input.onchange = () => {const file = input.files[0];input.value='';image(id,file);};
      zone.ondragover = event => {
        event.preventDefault();
        event.dataTransfer.dropEffect = locked || blocked ? 'none' : 'copy';
        zone.classList.toggle('dragging',!locked && !blocked);
      };
      zone.ondragleave = event => {if (!zone.contains(event.relatedTarget)) zone.classList.remove('dragging');};
      zone.ondrop = event => {
        event.preventDefault();
        zone.classList.remove('dragging');
        if (event.dataTransfer.files.length!==1) {
          alert(tr('Drop one image at a time.','Sleep één afbeelding tegelijk.'),true);return;
        }
        image(id,event.dataTransfer.files[0]);
      };
      $('#'+id+'-clear').onclick = () => {
        if (locked || blocked) return;
        const images = {...project().images};
        delete images[id];
        commit({images});
        alert(tr('Image removed. GLSL kept. Undo restores the image.',
          'Afbeelding verwijderd. GLSL blijft behouden. Ongedaan maken herstelt het beeld.'));
      };
    }
    // Screen masks and guides are preview-only. They never enter commit().
    for (const id of slots) edges[id].oninput = () => {
      try {renderer()?.regions?.({skyBottom:edges.sky.value/100,waterTop:edges.water.value/100});}
      catch (error) {alert(message(error),true);}
      regions();
    };
    async function mask(file) {
      if (locked || !renderer()?.regionMask) return;
      alert();
      busy(true);
      try {await renderer().regionMask(file);}
      catch (error) {alert(message(error),true);}
      finally {busy(false);}
    }
    $('#region-mask-open').onclick = () => maskInput.click();
    maskInput.onchange = () => {const file = maskInput.files[0];maskInput.value='';if (file) mask(file);};
    $('#region-mask-clear').onclick = () => mask(null);
    function regions() {
      const gpu = renderer(), active = gpu?.stats().regions || {};
      // The renderer owns the boundaries, including the reset to 0/100 on
      // every new photo. Never reapply a previous frame's values on refresh.
      const bounds = {sky:active.skyBottom ?? 0,water:active.waterTop ?? 1};
      const off = bounds.sky===0 && bounds.water===1 && !active.sky && !active.water;
      for (const id of slots) {
        edges[id].value = Math.round(bounds[id]*100);
        $('#'+id+'-percent').textContent = edges[id].value+'%';
        edges[id].disabled = locked || !gpu?.regions || !!active[id];
      }
      $('#region-mask-open').disabled = $('#region-mask-clear').disabled = locked || !gpu?.regionMask;
      $('#region-mask-clear').hidden = !active.mask;
      $('#region-state').textContent = active.mask || active.sky || active.water ? tr('Mask','Masker') :
        off ? tr('Off','Uit') : active.quay ? tr('Quay','Kade') : tr('Simulation','Simulatie');
      $('#region-guide').textContent = active.mask || active.sky || active.water ?
        tr('Local mask active for this frame only.','Lokaal masker actief voor dit beeld.') :
        off ? tr('Zones are off. Set a boundary to simulate sky or water, or open a mask for this image.',
          'Zones staan uit. Stel een grens in om lucht of water te simuleren of open een masker voor dit beeld.') :
        active.quay ? tr('Synthetic quay with drawn outlines. Adjust the limits from the top of the frame.',
          'Synthetische kade met getekende contouren. Stel de grenzen in vanaf de bovenkant.') :
        tr('Simulated zones on a flat image. Adjust the limits from the top of the frame.',
          'Gesimuleerde zones op een plat beeld. Stel de grenzen in vanaf de bovenkant.');
    }
    function bind(graph,busyState,desktopOnly) {
      desk.hidden = !graph;
      locked = !!busyState;
      blocked = !!desktopOnly;
      if (!graph) {
        for (const id of slots) if (previousImages[id]) thumbnail($('#'+id+'-thumb'));
        previousImages={};alert();return;
      }
      const {images} = project();
      moduleButtons(graph.libraries || {});
      $('#asset-count').textContent = Object.keys(images).length+' / 2';
      for (const id of slots) {
        const open = $('#'+id+'-open'), clear = $('#'+id+'-clear');
        if (previousImages[id]!==images[id]) thumbnail($('#'+id+'-thumb'),images[id]);
        open.disabled = clear.disabled = blocked || locked;
        clear.hidden = !images[id];
        tip(open,label(id)+' · '+(images[id] ? tr('Replace image','Beeld vervangen') : tr('Choose image','Beeld kiezen')));
      }
      previousImages = images;
      regions();
    }
    return {bind,reset(){alert();}};
  };
})();
