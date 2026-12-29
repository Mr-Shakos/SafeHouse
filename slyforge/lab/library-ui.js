// Library names are in-memory JSON keys only. Never resolve a name as a URL or path.
(() => {
  'use strict';
  const {$,tr,confirm,sourceArea,message} = window.studioUI;
  const pack = window.studioPack;
  window.studioLibraryUI = function({project,convert,commit,download}) {
    const modal = $('#lib-editor'), code = $('#lib-code'), input = $('#lib-name'), list = $('#lib-list');
    const status = $('#lib-alert'), area = $('#lib-document');
    const picker = $('#lib-file'), transfer = $('#lib-file-status'), checker = window.studioLibraries;
    const keys = () => Object.keys(buffer.libraries).sort();
    const length = text => pack.bytes(text).length;
    const include = key => '#include "'+key+'"';
    let original, buffer, active, keyOrder, anchors, staged, encoded;
    let conversionBlocked = false, importPending = false;
    const editor = sourceArea(area,$('#lib-wrap'),$('#lib-position'),$('#lib-size'),() => length(encoded));
    const marker = () => !!buffer?.libraries;
    function alert(text,bad = false) {
      status.textContent = text;
      status.classList.toggle('bad',bad);
    }
    function transferStatus(text='',bad=false) {
      transfer.textContent = text;
      transfer.hidden = !text;
      transfer.classList.toggle('bad',bad);
      if (bad) transfer.scrollIntoView({block:'nearest'});
    }
    function changed() {
      if (!modal.open) return false;
      const names = Object.keys(buffer.libraries);
      return staged.size || names.length !== keyOrder.length ||
        names.some((key,i) => keyOrder[i] !== key || original.libraries[key] !== buffer.libraries[key]);
    }
    function refresh() {
      const current = project().pipeline;
      const same = JSON.stringify(buffer) === JSON.stringify(original);
      encoded = same ? current : window.studioUI.pipelineText(buffer,current);
      const bytes = length(encoded);
      editor.paint();
      $('#lib-off').disabled = conversionBlocked || !!changed();
      $('#lib-commit').disabled = !changed() || bytes > 16384;
      $('#lib-count').textContent = keys().length+' / 8';
      const full = keys().length >= 8;
      input.disabled = $('#lib-add').disabled = full;
      $('#lib-insert').textContent = staged.get(active) === $('#lib-target').value ?
        tr('Undo insert','Invoegen ongedaan maken') : tr('Insert include','Include toevoegen');
      if (bytes > 16384) alert(tr('The whole pipeline must fit 16 KiB, including JSON escaping.',
        'De hele pipeline moet binnen 16 KiB passen, inclusief JSON-escapetekens.'),true);
      else if (staged.size) alert(tr('Includes to insert on Apply','Toevoegen bij Toepassen')+' · '+
        [...staged].map(([key,target]) => key+' → '+target).join(', '));
      else alert('');
    }
    function select(key,position) {
      transferStatus();
      if (active) anchors.set(active,[code.selectionStart,code.selectionEnd,code.scrollTop,code.scrollLeft]);
      active = key;
      list.replaceChildren(...keys().map(name => new Option(name,name)));
      $('#lib-body').hidden = !active;
      if (key) {
        list.value = key;
        $('#lib-include').textContent = include(key);
        const call = $('#lib-call'), modules = window.studioModules;
        const id = modules.ids.find(id=>modules.filename(id)===key);
        call.hidden = true;
        if (id) {
          try {
            const post = project().files['post.frag'];
            const {rgb,uv} = window.studioLibraries.shadeEntry(post);
            const text = modules.statement(id,rgb,uv);
            call.textContent = 'post.frag · sfShade → '+text;
            call.hidden = !post.includes(text);
          } catch { /* An incomplete source must still be editable. */ }
        }
        // The starter has already inserted its include. Offering a second
        // insertion in common.glsl here would invalidate the fragment stage.
        $('#lib-routing').hidden = !call.hidden && project().files['post.frag']
          .split(/\r\n|\n|\r/).some(line=>line.trim()===include(key));
        code.value = buffer.libraries[key];
        code.setAttribute('aria-label',key);
        const [start,end,top,left] = anchors.get(key) || [0,0,0,0];
        code.setSelectionRange(start,end);
        code.scrollTop = top;
        code.scrollLeft = left;
      } else code.value = '';
      refresh();
      if (position) editor.locate(position);
    }
    function open(at) {
      const current = project();
      if (!current.pipeline || modal.open) return;
      original = pack.parsePipeline(current.pipeline);
      if (!Object.hasOwn(original,'libraries')) {convert(true);return;}
      buffer = pack.parsePipeline(current.pipeline);
      keyOrder = Object.keys(original.libraries);
      anchors = new Map();
      staged = new Map();
      input.value = '';
      active = '';
      const match = at?.file && Object.hasOwn(buffer.libraries,at.file);
      const location = match && Number.isInteger(at.line) ? at : null;
      modal.showModal();
      select(match ? at.file : keys()[0],location);
      if (!location) (active ? code : input).focus();
      modal.scrollTop = 0;
      if (match) code.scrollIntoView({block:'nearest'});
    }
    function bind(model,busy,blocked) {
      conversionBlocked = !!blocked;
      const names = Object.keys(model?.libraries || {});
      for (const id of ['#lib-open','#lib-pass-open']) {
        const button = $(id);
        if (!button) continue;
        button.hidden = !model || typeof pack.libraryExports !== 'boolean';
        button.disabled = !!busy || (!model?.libraries && blocked);
        button.textContent = model?.libraries ? tr('Libraries','Bibliotheken')+' · '+names.length :
          tr('Enable libraries…','Bibliotheken aanzetten…');
        button.onclick = () => open();
      }
    }
    $('#lib-add').onclick = () => {
      const key = 'lib/'+input.value+'.glsl';
      if (!checker.isName(key)) {
        alert(tr('Use 1–32 lowercase letters, digits or underscores. Start with a letter.',
          'Kies 1–32 kleine letters, cijfers of liggende streepjes. Begin met een letter.'),true);
        input.focus();
        return;
      }
      if (Object.hasOwn(buffer.libraries,key)) {
        alert(tr('This library already exists.','Deze bibliotheek bestaat al.'),true);
        input.focus();
        return;
      }
      if (keys().length >= 8) return;
      buffer.libraries[key] = '';
      input.value = '';
      select(key);
      code.focus();
    };
    input.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) {event.preventDefault();$('#lib-add').click();}
    };
    list.onchange = () => select(list.value);
    $('#lib-remove').onclick = async () => {
      if (active && !changed()) {
        const modules = window.studioModules;
        const id = modules.ids.find(id=>modules.filename(id)===active);
        let next;
        try {next = modules.remove(project().files,buffer,id);}
        catch { /* Keep hand-edited call sites on the manual removal path. */ }
        if (next) {
          if (await confirm(tr('Remove linked module?', 'Gekoppelde module verwijderen?'),
            tr('Remove this file, its include and its call in sfShade. Images stay in the project.',
               'Verwijder dit bestand, de include en de aanroep in sfShade. De afbeeldingen blijven in je project.'),
            tr('Remove module','Module verwijderen'),[active])) {
            try {
              const text = window.studioUI.pipelineText(next.model,project().pipeline);
              pack.parsePipeline(text);
              commit(next.files,text);
              modal.close();
            } catch (error) {alert(message(error),true);}
          }
          return;
        }
      }
      if (!active || !(await confirm(tr('Remove library?','Bibliotheek verwijderen?'),
        active+'\n'+tr('Review any existing #include lines in your code. They stay untouched.',
          'Controleer de bestaande #include-regels in je code. Die blijven staan.'),
        tr('Remove','Verwijderen')))) return;
      delete buffer.libraries[active];
      staged.delete(active);
      anchors.delete(active);
      active = '';
      select(keys()[0]);
      (active ? code : input).focus();
    };
    code.oninput = () => {
      transferStatus();
      const before = buffer.libraries[active];
      const crlf = before.includes('\r\n') && !/(^|[^\r])\n/.test(before);
      buffer.libraries[active] = crlf ? code.value.replace(/\n/g,'\r\n') : code.value;
      refresh();
    };
    function validateFile(key,source) {
      const next = {...buffer,libraries:{...buffer.libraries,[key]:source}};
      const text = window.studioUI.pipelineText(next,project().pipeline);
      const checked = pack.parsePipeline(text);
      checker.checkLibrary(insert(project().files),checked,key,$('#lib-target').value);
    }
    function invalidFile(error) {
      const at = error?.file ? error.file+(error.line?' · '+error.line:'')+' · ' : '';
      transferStatus(at+(error?.en && error.nl ? message(error) :
        tr('Cannot read this file. Choose UTF-8 GLSL text.','Kan het bestand niet lezen. Kies GLSL-tekst in UTF-8.')),true);
    }
    async function importFile(file) {
      if (!active || !file || !modal.open || importPending) return;
      const key = active, initial = buffer, text = encoded, links = JSON.stringify([...staged]);
      const same = () => modal.open && buffer===initial && active===key && encoded===text &&
        JSON.stringify([...staged])===links;
      transferStatus();
      if (!checker.isName('lib/'+file.name)) {
        transferStatus(tr('Use name.glsl with 1–32 lowercase letters, digits or underscores. Start with a letter.',
          'Gebruik naam.glsl met 1–32 kleine letters, cijfers of liggende streepjes. Begin met een letter.'),true);
        return;
      }
      if (file.size>16384) {
        transferStatus(tr('A .glsl file can contain at most 16 KiB.','Een .glsl-bestand mag maximaal 16 KiB bevatten.'),true);
        return;
      }
      importPending = true;
      try {
        const bytes = await file.arrayBuffer();
        const source = new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        if (!same()) return;
        validateFile(key,source);
        const bom = length(source)!==file.size;
        if (!await confirm(tr('Replace this library’s text?', 'Tekst van deze bibliotheek vervangen?'),
          tr('Only the editor buffer changes. Apply to update the project. The project keeps its library name.',
            'Alleen de tekst in de editor verandert. Kies Toepassen om het project bij te werken. De bibliotheek houdt haar naam.')+
          (bom ? tr(' The UTF-8 BOM will be removed.',' De UTF-8-BOM wordt verwijderd.') : ''),
          tr('Replace text','Tekst vervangen'),[file.name+' → '+key])) return;
        if (!same()) return;
        buffer.libraries[key] = source;
        code.value = source;
        code.setSelectionRange(0,0);
        code.scrollTop = code.scrollLeft = 0;
        refresh();
        transferStatus(tr('Opened in the editor · ','Geopend in de editor · ')+file.name);
        code.focus({preventScroll:true});
      } catch (error) {if (same()) invalidFile(error);}
      finally {importPending = false;}
    }
    $('#lib-import').onclick = () => picker.click();
    picker.onchange = () => {const file = picker.files[0];picker.value='';importFile(file);};
    $('#lib-export').onclick = () => {
      if (!active || !modal.open) return;
      try {
        const source = buffer.libraries[active], name = active.slice(4);
        validateFile(active,source);
        download(new Blob([source],{type:'text/plain;charset=utf-8'}),name);
        transferStatus(tr('Download requested · ','Download aangevraagd · ')+name);
      } catch (error) {invalidFile(error);}
    };
    area.ondragover = event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      area.classList.add('dragging');
    };
    area.ondragleave = event => {if (!area.contains(event.relatedTarget)) area.classList.remove('dragging');};
    area.ondrop = event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      area.classList.remove('dragging');
      const files = event.dataTransfer.files;
      if (files.length!==1) transferStatus(tr('Drop one .glsl at a time.','Sleep één .glsl tegelijk.'),true);
      else importFile(files[0]);
    };
    $('#lib-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(include(active));
        alert(tr('Directive copied.','Include-regel gekopieerd.'));
      } catch {
        const range = document.createRange();
        range.selectNodeContents($('#lib-include'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        alert(tr('Use Copy on the selected directive.','Kopieer de geselecteerde include-regel.'));
      }
    };
    $('#lib-insert').onclick = () => {
      const target = $('#lib-target').value;
      if (staged.get(active) === target) staged.delete(active);
      else staged.set(active,target);
      refresh();
    };
    $('#lib-target').onchange = refresh;
    function insert(files) {
      const next = {...files};
      for (const [key,target] of staged) {
        const original = next[target];
        if (original.split(/\r?\n/).some(line => line.trim() === include(key))) continue;
        const nl = original.includes('\r\n') ? '\r\n' : '\n';
        const start = original.match(/^\uFEFF?(?:\/\/ SlyForge Look:[^\r\n]*\r?\n)?/)[0];
        next[target] = start + include(key) + nl + original.slice(start.length);
        if (length(next[target]) > 16384) throw {
          en:target+' exceeds 16 KiB with this include.',nl:target+' is met deze include groter dan 16 KiB.'
        };
      }
      return next;
    }
    $('#lib-commit').onclick = () => {
      try {
        pack.parsePipeline(encoded);
        const files = insert(project().files);
        commit(files,encoded);
        modal.close();
      } catch (error) {alert(message(error),true);}
    };
    $('#lib-off').onclick = () => {
      if (conversionBlocked || changed()) return;
      modal.close();
      convert(false);
    };
    async function cancel() {
      if (!changed() || await confirm(tr('Discard library edits?','Bibliotheekwijzigingen weggooien?'),
        tr('Your project still has the earlier version.','Je project bevat nog de eerdere versie.'),
        tr('Discard','Weggooien'))) modal.close();
    }
    $('#lib-close').onclick = $('#lib-cancel').onclick = cancel;
    modal.oncancel = event => {event.preventDefault();cancel();};
    modal.onkeydown = event => {
      if ((event.ctrlKey || event.metaKey) && (event.key === 'Enter' || event.key.toLowerCase() === 's')) {
        event.preventDefault();
        $('#lib-commit').click();
      }
    };
    modal.onclose = () => {if (!modal.open) {original = buffer = active = null;code.value = '';encoded = '';}};
    return {bind,open,get dirty(){return marker() && !!changed();}};
  };
})();
