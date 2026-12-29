// One local canvas and session. The colour slider always gets the original
// frame. Only an explicit point edit can change the project from this view.
(() => {
  'use strict';
  const {$,tr,node,tip,message} = window.studioUI;
  window.studioReplayWindow = function(activate,useColour,lights) {
    if (!window.studioReplay?.open) return null;
    const modal = node('dialog',null,{id:'buffer-replay','aria-labelledby':'replay-title'});
    const head = node('div',null,{class:'row'});
    const title = node('h2',null,{id:'replay-title'}), close = node('button','×',{id:'replay-close',class:'icon'});
    const about = node('p',null);
    const tools = node('div',null,{class:'row replay-actions'});
    const file = node('input',null,{id:'replay-file',type:'file',accept:'.sfcapture',hidden:''});
    const choose = node('button',null,{id:'replay-open',class:'tool'});
    const mode = node('select',null,{id:'replay-mode'});
    const use = node('button',null,{id:'replay-use',class:'tool primary'});
    const info = node('p',null,{id:'replay-info'}), status = node('p',null,{id:'replay-status',role:'status'});
    const area = node('div',null,{id:'replay-image'});
    const pick = node('button',null,{id:'replay-pick',class:'chip','aria-pressed':false});
    const marker = node('div',null,{id:'replay-marker','aria-hidden':true});
    const note = node('p',null,{id:'replay-marker-note',role:'status'});
    const summary = node('div',null,{class:'row replay-summary'});
    const nav = node('div',null,{id:'replay-nav'});
    const short = matchMedia('(max-height:500px) and (min-width:510px)');
    const layout = node('div',null,{id:'replay-layout'});
    const view = node('div',null,{id:'replay-view'});
    const dock = node('div',null,{id:'replay-dock',hidden:''});
    const edit = node('button',null,{id:'replay-edit',class:'tool'});
    const history = node('div',null,{class:'row replay-history'});
    const undo = node('button',null,{class:'chip',id:'replay-undo'});
    const redo = node('button',null,{class:'chip',id:'replay-redo'});
    const result = node('div',null,{id:'replay-result'});
    const count = node('strong',null,{id:'replay-count',role:'status'});
    const scope = node('p',null,{id:'replay-scope'});
    const own = value => value === 'authored' || value === 'authored-only';
    const model = () => lights?.source() ? window.studioPack.parsePipeline(lights.source()) : null;
    const compatible = () => active && !active.session.info.synthetic && active.session.info.world <= 39 &&
      !!active.session.stats && !!lights?.source() && lights.ready();
    const canEdit = () => compatible() && model().passes.includes('lights');
    let active = null, ticket = 0, pending = false, editor = null, requested = false;
    let working = null, redraw = 0, invalid = false;
    const past = [], future = [];
    head.append(title,close);
    tools.append(file,choose,mode,use);
    history.append(undo,redo);
    summary.append(info,pick,edit);
    result.append(count,history,scope);
    view.append(summary,note,status,area,result);
    layout.append(view,dock);
    nav.append(head,about,tools);
    modal.append(nav,layout);
    function placeInfo() {
      if (short.matches) nav.append(info);
      else summary.prepend(info);
    }
    short.addEventListener('change',placeInfo);
    placeInfo();
    $('#comparison').append(modal);
    function report(text,bad = false) {
      status.textContent = text;
      status.hidden = !text;
      status.classList.toggle('bad',bad);
    }
    function controls() {
      mode.disabled = !active || pending || active.lost;
      choose.disabled = pending;
      use.hidden = !active;
      use.disabled = !active || pending;
      about.hidden = !!active;
      info.hidden = !active;
      area.hidden = !active;
      summary.hidden = !active;
      pick.hidden = !active || active.session.info.synthetic || active.session.info.world > 39 ||
        !window.studioPoints || !active.session.position;
      pick.disabled = !active || pending || active.lost;
      pick.setAttribute('aria-pressed',!!active?.picking);
      area.classList.toggle('picking',!!active?.picking);
      marker.hidden = !active?.picking;
      note.hidden = !active?.picking;
      const editing = !dock.hidden;
      edit.hidden = editing || !canEdit();
      edit.disabled = !active || pending || active.lost;
      edit.textContent = own(active?.mode) ? tr('Edit lights','Lampen bewerken') :
        tr('Your lights','Eigen lampen');
      choose.disabled ||= editing;
      use.disabled ||= editing;
      result.hidden = !own(active?.mode);
      history.hidden = editing || !past.length && !future.length;
      undo.disabled = !past.length || pending || active?.lost;
      redo.disabled = !future.length || pending || active?.lost;
      for (const option of mode.options) {
        if (own(option.value)) option.disabled = !compatible();
      }
      modal.classList.toggle('editing',editing);
      modal.classList.toggle('has-frame',!!active);
      modal.classList.toggle('with-lights',!result.hidden);
    }
    function describeLights() {
      if (!own(active.mode)) return;
      const stats = active.session.stats();
      const label = tr('World ','Wereld ')+stats.world+' · '+tr('Lights here ','Lampen hier ')+stats.matching+' / '+stats.total;
      const warning = invalid ? tr('Invalid input. Showing the last valid edit.','Ongeldige invoer. Laatste geldige bewerking in beeld.') :
        !(working || model()).passes.includes('lights') ? tr('Add the Local lights pass.','Voeg de stap Lokale lichten toe.') :
        !stats.enabled ? tr('Raster has no lighting pass. Choose a technique with depth.','Raster belicht dit beeld niet. Kies een techniek met diepte.') :
        !stats.power ? tr('Pass power is zero.','De lichtsterkte van de stap is nul.') :
        !stats.total ? tr('Pick a surface, then add a light.','Kies een oppervlak en voeg een lamp toe.') :
        !stats.matching ? tr('No lights for this world.','Geen lampen voor deze wereld.') : '';
      count.textContent = [label,warning].filter(Boolean).join(' · ');
      count.classList.toggle('warn',!!warning);
    }
    function draw(value) {
      if (!active || active.lost || pending) return false;
      cancelAnimationFrame(redraw);
      try {
        if (own(value) && !compatible()) return false;
        const settings = own(value) ? working || model() : undefined;
        active.session.draw(active.canvas,value,settings);
        mode.value = active.mode = value;
        describe(active);
        describeLights();
        controls();
        report('');
        return true;
      } catch (error) {
        mode.value = active.mode;
        report(message(error),true);
        return false;
      }
    }
    function editLights() {
      if (editor || !canEdit() || pending || active.lost) return;
      if (!own(active.mode) && !draw('authored')) return;
      const previous = lights.source();
      dock.hidden = false;
      controls();
      editor = window.studioPoints.open(previous,text => {
        if (lights.source() !== previous || !lights.ready()) throw {
          en:'The project changed. Reopen the light editor.',nl:'Het project is gewijzigd. Open de lampeneditor opnieuw.'
        };
        lights.commit(text,'');
        past.push(previous);
        if (past.length > 100) past.shift();
        future.length = 0;
      },{
        host:dock,world:active.session.info.world,
        preview(next,changed) {
          invalid = !next;
          if (next) working = next;
          cancelAnimationFrame(redraw);
          redraw = requestAnimationFrame(() => {
            if (active && !dock.hidden && (changed || own(active.mode)))
              draw(own(active.mode) ? active.mode : 'authored');
          });
        },
        close() {
          editor = working = null;
          invalid = false;
          dock.hidden = true;
          cancelAnimationFrame(redraw);
          if (!active || !modal.open) return;
          draw(own(active.mode) ? active.mode : 'authored');
          controls();
          edit.focus({preventScroll:true});
          modal.scrollTop = 0;
        }
      });
    }
    edit.onclick = editLights;
    function step(forward) {
      const from = forward ? future : past, to = forward ? past : future;
      if (!from.length || editor || !active || pending || active.lost) return;
      const previous = lights.source(), origin = document.activeElement;
      lights.history(forward);
      if (lights.source() !== from.pop()) {
        past.length = future.length = 0;
      } else to.push(previous);
      draw(own(active.mode) ? active.mode : 'authored');
      if (origin === undo && undo.disabled && !redo.disabled) redo.focus();
      if (origin === redo && redo.disabled && !undo.disabled) undo.focus();
    }
    undo.onclick = () => step(false);
    redo.onclick = () => step(true);
    modal.addEventListener('keydown',event => {
      if (editor || event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (!['y','z'].includes(key) || !own(active?.mode)) return;
      event.preventDefault();
      step(key === 'y' || event.shiftKey);
    });
    // The displayed canvas may letterbox in a short landscape window. Convert
    // viewport clicks only within its actual fitted rectangle to integer pixels.
    function bounds(item) {
      const {width,height} = item.canvas;
      const box = item.canvas.getBoundingClientRect();
      const scale = Math.min(box.width/width,box.height/height);
      return {box,scale,left:(box.width-width*scale)/2,top:(box.height-height*scale)/2};
    }
    function aim(item) {
      const {left,top,scale} = bounds(item);
      marker.style.left = left+(item.x+.5)*scale+'px';
      marker.style.top = top+(item.y+.5)*scale+'px';
    }
    if ('ResizeObserver' in window) new ResizeObserver(() => {
      if (active?.picking) aim(active);
    }).observe(area);
    pick.onclick = () => {
      active.picking = !active.picking;
      active.canvas.tabIndex = active.picking ? 0 : -1;
      controls();
      if (!active.picking) return;
      note.textContent = tr('Click a surface, or move with the arrow keys and press Enter. Shift moves ten pixels.',
        'Klik op een oppervlak of verplaats met de pijltjes en druk Enter. Met Shift verplaats je tien pixels.');
      note.classList.remove('located');
      aim(active);
      active.canvas.focus();
    };
    function choosePosition(item,event) {
      if (item !== active || !item.picking || pick.disabled) return;
      const {canvas} = item;
      if (event.type === 'click') {
        const {box,left,top,scale} = bounds(item);
        const x = Math.floor((event.clientX-box.left-left)/scale);
        const y = Math.floor((event.clientY-box.top-top)/scale);
        if (!(x>=0 && y>=0 && x<canvas.width && y<canvas.height)) return;
        item.x = x;
        item.y = y;
      } else {
        const step = event.shiftKey ? 10 : 1;
        if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
          event.preventDefault();
          item.x = Math.min(canvas.width-1,Math.max(0,item.x+({ArrowLeft:-step,ArrowRight:step}[event.key] || 0)));
          item.y = Math.min(canvas.height-1,Math.max(0,item.y+({ArrowUp:-step,ArrowDown:step}[event.key] || 0)));
          aim(item);
          return;
        }
        if (event.repeat || !['Enter',' '].includes(event.key)) return;
        event.preventDefault();
      }
      aim(item);
      const point = item.session.position(item.x,item.y,event);
      window.studioPoints.remember(point);
      note.classList.toggle('located',!!point);
      note.textContent = point ? [
        tr('World ','Wereld ')+point.world,'XYZ '+[point.x,point.y,point.z].join(', ')+' cm',
        !dock.hidden ? tr('Add here, then adjust Z.','Kies Hier toevoegen en controleer Z.') :
        canEdit() ? edit.textContent+' → '+tr('Add here.','Hier toevoegen.') :
          tr('V2 → Local lights → Point lights → Add here. Adjust Z before applying.',
             'V2 → Lokale lichten → Puntlichten → Hier toevoegen. Controleer Z vóór Toepassen.')
      ].join(' · ') : tr('No usable surface here. Choose a different pixel.',
        'Hier is geen bruikbaar oppervlak. Kies een andere pixel.');
    }
    function release(item) {
      if (!item) return;
      item.canvas.removeEventListener('webglcontextlost',item.lose);
      item.canvas.removeEventListener('webglcontextrestored',item.restore);
      item.canvas.removeEventListener('slyforge-replay-error',item.fail);
      item.session.dispose();
      item.canvas.remove();
    }
    function label(data) {
      const backend = data.synthetic || data.backend === 'synthetic' ?
        tr('Synthetic test','Synthetische test') :
        tr('Captured buffers','Opgenomen buffers')+' · '+({opengl:'OpenGL',vulkan:'Vulkan'})[data.backend];
      return [backend,data.width+' × '+data.height,
        tr('World ','Wereld ')+data.world,tr('Frame ','Beeld ')+data.frame,
        tr('Submitted lights ','Aangeleverde lichten ')+data.submitted+' / '+data.capacity].join(' · ');
    }
    function describe(item) {
      item.canvas.setAttribute('aria-label',label(item.session.info)+' · '+mode.selectedOptions[0].textContent);
    }
    function create(session) {
      const canvas = node('canvas',null,{id:'replay-output',role:'img'});
      const item = {session,canvas,lost:false,mode:'colour',picking:false,
        x:Math.floor(session.info.width/2),y:Math.floor(session.info.height/2)};
      canvas.onclick = canvas.onkeydown = event => choosePosition(item,event);
      item.lose = event => {
        event.preventDefault();
        if (active !== item) return;
        item.lost = true;
        report(tr('WebGL interrupted. Waiting for recovery.','WebGL onderbroken. Wachten op herstel.'),true);
        controls();
      };
      item.restore = () => {
        if (active !== item) return;
        item.lost = false;
        report('');
        controls();
        if (own(item.mode)) requestAnimationFrame(() => {if (active === item) draw(item.mode);});
      };
      item.fail = event => {
        if (active !== item) return;
        item.lost = true;
        report(message(event.detail),true);
        controls();
      };
      canvas.addEventListener('webglcontextlost',item.lose);
      canvas.addEventListener('webglcontextrestored',item.restore);
      canvas.addEventListener('slyforge-replay-error',item.fail);
      return item;
    }
    async function load(source) {
      if (!source || !modal.open || editor) return;
      const request = ++ticket;
      let next;
      try {
        pending = true;
        controls();
        if (source.size > window.studioReplay.maxBytes) throw {
          en:'Choose a .sfcapture file up to 64 MiB.',nl:'Kies een .sfcapture-bestand tot 64 MiB.'
        };
        report(tr('Reading local capture…','Lokale opname lezen…'));
        const session = await window.studioReplay.open(source);
        if (request !== ticket || !modal.open) {session.dispose();return;}
        next = create(session);
        next.source = source;
        session.draw(next.canvas,'colour');
        release(active);
        active = next;
        next = null;
        mode.value = active.mode;
        area.replaceChildren(active.canvas,marker);
        describe(active);
        info.textContent = label(session.info);
        report('');
        if (requested) {
          pending = false;
          if (compatible()) draw('authored');
          else report(tr('Your lights need a real game capture and a v2 project. Showing original colour.',
            'Eigen lampen vereisen een echte spelopname en een v2-project. Je ziet de originele kleur.'));
        }
      } catch (error) {
        release(next);
        if (request === ticket) report(message(error) || tr('Cannot open this capture.','Deze opname kan niet worden geopend.'),true);
      } finally {
        if (request === ticket) {pending = false;controls();}
      }
    }
    mode.onchange = () => {if (!draw(mode.value) && active) mode.value = active.mode;};
    choose.onclick = () => file.click();
    use.onclick = async () => {
      if (!active || pending) return;
      const request = ++ticket;
      const current = () => modal.open && request === ticket;
      pending = true;
      controls();
      report(tr('Preparing original colour…','Originele kleur voorbereiden…'));
      try {
        await useColour(active.session,current,active.source);
        if (current()) {
          window.studioUI.mobile(false);
          modal.close();
          requestAnimationFrame(() => $('#split').focus({preventScroll:true}));
        }
      } catch (error) {
        if (current()) report(message(error),true);
      } finally {
        if (current()) {pending = false;controls();}
      }
    };
    file.onchange = () => {const source = file.files[0];file.value = '';load(source);};
    close.onclick = () => editor ? editor.dismiss() : modal.close();
    modal.oncancel = event => {
      if (editor) {event.preventDefault();editor.dismiss();}
    };
    function dispose() {
      ticket++;
      pending = false;
      cancelAnimationFrame(redraw);
      release(active);
      active = null;
      editor?.cleanup();
      past.length = future.length = 0;
      info.textContent = '';
      controls();
    }
    modal.onclose = () => {
      if (!modal.open) {dispose();activate(false);}
    };
    window.addEventListener('pagehide',event => {if (!event.persisted) dispose();});
    return (source = null,authored = false) => {
      if (modal.open) return;
      // The code tab hides the preview pane on narrow screens. A dialog
      // opened there must not inherit that pane's display:none.
      (document.fullscreenElement === $('#comparison') ? $('#comparison') : document.body).append(modal);
      requested = authored;
      title.textContent = tr('Captured buffers','Opgenomen buffers');
      tip(close,tr('Close','Sluiten'));
      about.textContent = authored ? tr(
        'Open a local .sfcapture from the game to test your point lights on that surface. This preview shows direct diffuse light. Check the full order in game with F5.',
        'Open een lokale .sfcapture uit het spel om je puntlichten op een oppervlak te testen. Je ziet alleen direct diffuus licht. Controleer de hele volgorde in het spel met F5.') :
        tr('Open a local .sfcapture up to 64 MiB. Inspect colour, depth, normals or recorded lighting. A v2 project also lets you edit your own point lights.',
          'Open een lokale .sfcapture tot 64 MiB. Bekijk kleur, diepte, normalen of opgenomen licht. Met een v2-project kun je ook je eigen puntlichten bewerken.');
      scope.textContent = tr('Direct diffuse light only · Full order in game with F5',
        'Alleen direct diffuus licht · Hele volgorde met F5');
      scope.title = tr(
        'Direct diffuse light only. Check contact shadows, gloss, fog, light limits and the full order in game with F5.',
        'Alleen direct diffuus licht. Controleer contactschaduw, glans, mist, lichtlimieten en de volledige volgorde in het spel met F5.');
      undo.textContent = tr('Undo','Ongedaan maken');
      redo.textContent = tr('Redo','Opnieuw');
      choose.textContent = tr('Open capture','Opname openen');
      pick.textContent = tr('Pick a surface','Kies een oppervlak');
      use.textContent = tr('Use as colour image','Als kleurbeeld gebruiken');
      use.title = tr('Use the original colour, regardless of the selected buffer.',
        'Gebruik de originele kleur, ongeacht de gekozen buffer.');
      mode.setAttribute('aria-label',tr('Buffer view','Bufferweergave'));
      mode.replaceChildren(...[
        ['colour','Original colour','Originele kleur'],['depth','View distance','Kijkafstand'],['normals','Normals','Normalen'],
        ['lights','Recorded lights','Opgenomen lampen'],['authored','Your lights on capture','Eigen lampen op opname'],
        ['authored-only','Your contribution only','Alleen eigen bijdrage']
      ].map(([value,en,nl]) => new Option(tr(en,nl),value)));
      controls();
      report('');
      activate(true);
      modal.showModal();
      choose.focus();
      if (source) load(source);
    };
  };
})();
