// Static checker for the opt-in .2 subset. Mirror platform/shader_libraries.h.
// No path lookup. Only compiler-owned text may become a directive or loop.
// Type compatibility remains the GLSL compiler's responsibility.
(() => {
  'use strict';
  const pack=window.studioPack;
  const root={file:'pipeline.json',line:1,column:1};
  const namePattern=/^lib\/[a-z][a-z0-9_]{0,31}\.glsl$/;
  const types=new Set(['int','float','vec2','vec3','vec4','bool']);
  const builtins=new Set([...types,...(
    'min max mix step smoothstep clamp abs sign sin cos tan asin acos atan sqrt inversesqrt exp exp2 log log2 pow '+
    'round floor ceil fract mod normalize length distance dot reflect refract cross radians degrees').split(' ')]);
  const reserved=new Set((
    'main pixel time surface camera clipToWorld vertexUV frameData fragOutput sceneTexture depthTexture colorIndex '+
    'depthIndex indices sfLoopLimit true false if else switch case discard for while do return break continue struct '+
    'in out inout uniform layout buffer shared asm const attribute varying').split(' '));
  const pairs=new Set(['++','--','+=','-=','*=','/=','==','!=','&&','||','<=','>=']);
  const binary=new Set(['+','-','*','/','%','==','!=','&&','||','<','<=','>','>=']);
  const assignments=new Set(['=','+=','-=','*=','/=']);
  const imageHelpers=new Map([
    ['sfSkyMask',cost(16,1)],['sfWaterMask',cost(16,1)],['sfSkyUV',cost(16,1)],['sfWaterUV',cost(16,1)],
    ['sfSkyImage',cost(2,1)],['sfWaterImage',cost(2,1)],['sfHasSky',cost(1)],['sfHasWater',cost(1)]
  ]);
  const helpers=new Map([
    ...imageHelpers,
    ['sfSample',cost(1,1)],['sfDepth',cost(1,1)],['sfWorld',cost(8,1)],['sfNormalAt',cost(32,4)],
    ['sfLightCount',cost(1)],['sfLightCapacity',cost(1)],['sfLampCount',cost(1)],
    ['sfLampPos',cost(2)],['sfLampColor',cost(2)],['sfIrradiance',cost(1024,54)]
  ]);
  const reservations=new Map([['look',cost(4096,271)],['lights',cost(2048,56)],['bloom',cost(1024,42)]]);
  const guestCap=cost(8192,64,128,256), totalCap=cost(16384,480,128,256);
  const alpha=c=>!!c&&/[a-zA-Z_]/.test(c), digit=c=>!!c&&/[0-9]/.test(c), blank=c=>c===' '||c==='\t';
  const number=text=>digit(text[0])||text[0]==='.'&&text.length>1;
  function safe(name) {
    return alpha(name[0])&&!name.includes('__')&&!builtins.has(name)&&!helpers.has(name)&&!reserved.has(name)&&
      !/^(?:gl_|cane|Cane|sfBound|SF_|texture|texelFetch|image|sampler|atomic|subpass)/.test(name);
  }
  function check(ok,at,en,nl) {
    if(!ok)throw Object.assign(new Error(en),{en,nl,...at});
  }
  function cost(work=0,reads=0,loops=0,calls=0) { return {work,reads,loops,calls}; }
  function charge(sum,unit,count,at,host=false) {
    const cap=host?totalCap:guestCap;
    function add(key,en,nl) {
      check(!unit[key]||count<=(cap[key]-sum[key])/unit[key],at,en,nl);
      sum[key]+=unit[key]*count;
    }
    add('reads',host?'Combined graph texture budget exceeded':'Guest texture budget exceeded',
        host?'Meer dan 480 textuurlezingen voor de hele grafiek':'Meer dan 64 textuurlezingen in de eigen shader');
    add('loops','Loop iteration budget exceeded','Meer dan 128 iteraties in alle lussen samen');
    add('calls','Function call budget exceeded','Meer dan 256 functieaanroepen');
    add('work',host?'Combined graph work budget exceeded':'Guest work budget exceeded',
        host?'Te veel werk voor de hele grafiek':'Te veel werk in de eigen shader');
  }

  function normalize(file,text) {
    const first={file,line:1,column:1};
    check(typeof text==='string'&&pack.bytes(text).length<=16384,first,
          'Provide a shader of at most 16 KiB including BOM','Gebruik een shader van maximaal 16 KiB inclusief BOM');
    check(!text.startsWith('\ufeff\ufeff'),first,'Repeated UTF-8 BOM','Herhaalde UTF-8-BOM');
    text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
    const bad=text.search(/[\0\ud800-\udfff]/u);
    if(bad!==-1) {
      const prefix=text.slice(0,bad).split('\n');
      check(false,{file,line:prefix.length,column:prefix.at(-1).length+1},
            'Use UTF-8 without NUL','Gebruik UTF-8 zonder NUL');
    }
    return text;
  }

  // Scan one complete file at a time. Include syntax is recognized only before
  // tokens and never inside comments. JavaScript offsets already count UTF-16.
  function scan(file,s) {
    let i=0,line=1,start=0;
    const tokens=[],includes=[];
    const site=()=>({file,line,column:i-start+1});
    const need=(ok,en,nl)=>{if(!ok)check(false,site(),en,nl);};
    function advance() { if(s[i++]==='\n') { start=i; ++line; } }
    while(i<s.length) {
      if(blank(s[i])||s[i]==='\n') { advance(); continue; }
      if(s.startsWith('//',i)) {
        while(i<s.length&&s[i]!=='\n') ++i;
        continue;
      }
      if(s.startsWith('/*',i)) {
        const end=s.indexOf('*/',i+2);
        need(end>=0,'Unclosed comment','Sluit de opmerking af');
        while(i<end+2)advance();
        continue;
      }
      const at=site();
      if(s[i]==='#') {
        need(!tokens.length&&!/[^ \t]/.test(s.slice(start,i)),
             'Put each include on its own line before code','Zet elke include op een eigen regel vóór de code');
        need(s.startsWith('#include',i),'#include is the only directive','Alleen #include is toegestaan');
        i+=8;
        need(blank(s[i]),'Expected a space after #include','Plaats een spatie na #include');
        while(blank(s[i]))++i;
        need(s[i]==='"','Use a double-quoted library name','Zet dubbele aanhalingstekens rond de bibliotheeknaam');
        const begin=++i;
        while(i<s.length&&s[i]!=='"'&&s[i]!=='\n')++i;
        const text=s.slice(begin,i);
        need(s[i]==='"'&&namePattern.test(text),'Expected lib/name.glsl','Gebruik lib/naam.glsl');
        ++i;
        while(blank(s[i]))++i;
        need(i===s.length||s[i]==='\n','Nothing may follow an include','Zet niets achter een include');
        includes.push({text,at});
        continue;
      }
      const begin=i;
      if(alpha(s[i])) {
        while(alpha(s[i])||digit(s[i]))++i;
        need(i-begin<=64,'Identifier exceeds 64 characters','Naam langer dan 64 tekens');
      } else if(digit(s[i])||s[i]==='.'&&digit(s[i+1])) {
        while(digit(s[i]))++i;
        if(s[i]==='.') { ++i; while(digit(s[i]))++i; }
        if(s[i]==='e'||s[i]==='E') {
          ++i;
          if(s[i]==='-'||s[i]==='+')++i;
          need(digit(s[i]),'Malformed exponent','Ongeldige exponent');
          while(digit(s[i]))++i;
        }
        need(!alpha(s[i])&&s[i]!=='.'&&i-begin<=32,'Malformed decimal literal','Ongeldig decimaal getal');
      } else {
        need('.()[]{};,+-*/%?:=!&|<>'.includes(s[i]),'Unsupported character','Niet-ondersteund teken');
        i+=pairs.has(s.slice(i,i+2))?2:1;
      }
      tokens.push({text:s.slice(begin,i),at});
    }
    tokens.push({text:'',at:site()});
    return {tokens,includes};
  }

  // Common and post share a declaration scope and a single inclusion set.
  // Reserve the entire loop cost before multiplying any descendant charges.
  function build(project,vertex) {
    const active=new Set(), included=new Set(), functions=new Map(), scopes=[new Map()];
    let fn=null,weight=1,serial=0,depth=0,line=1,tokens=[],cursor=0,output=0;
    const here=()=>tokens[cursor].at, next=()=>tokens[cursor].text;
    const need=(ok,en,nl)=>{if(!ok)check(false,here(),en,nl);};
    const spend=extra=>charge(fn?fn.direct:project.guest,extra,weight,here());
    function write(text) {
      need(project.prepared[output].length+text.length<=131072,
           'Generated shader exceeds 128 KiB','Gegenereerde shader groter dan 128 KiB');
      project.prepared[output]+=text;
    }
    function advanceTo(target) {
      if(target>line) { write('\n'.repeat(target-line)); line=target; }
    }
    function take(emit=true) {
      const t=tokens[cursor];
      need(t.text,'Unexpected end of shader','Onverwacht einde van de shader');
      spend(cost(1));
      if(emit) { advanceTo(t.at.line); write(t.text); write(' '); }
      ++cursor;
      return t;
    }
    function expect(part,emit=true) {
      need(next()===part,"Expected '"+part+"'","Verwacht '"+part+"'");
      return take(emit);
    }
    function accept(part) {
      if(next()!==part)return false;
      take();
      return true;
    }
    function variable(name) {
      for(let i=scopes.length-1;i>=0;--i)if(scopes[i].has(name))return scopes[i].get(name);
    }
    function declare(info={},emit=true) {
      need(safe(next())&&!variable(next())&&!functions.has(next()),
           'Use a fresh non-reserved variable name','Kies een vrije, niet-gereserveerde naam');
      const token=take(emit);
      scopes.at(-1).set(token.text,info);
      return token;
    }
    function natural(max,zero,emit=true) {
      need(/^(?:0|[1-9][0-9]?)$/.test(next()),'Use a decimal integer literal','Gebruik een geheel decimaal getal');
      const n=Number(next());
      need(n<=max&&(n||zero),'Array index or literal bound out of range','Array-index of grenswaarde buiten bereik');
      take(emit);
      return n;
    }
    function swizzle() {
      if(!accept('.'))return;
      need(/^(?:[xyzw]{1,4}|[rgba]{1,4}|[stpq]{1,4})$/.test(next()),
           'Invalid vector component','Ongeldige vectorcomponent');
      take();
    }
    function access(writing) {
      const info=variable(next());
      need(info,'Unknown variable or reserved host resource','Onbekende variabele of gereserveerde spelbron');
      need(!writing||info.writable,'Loop indices and constants are read-only','Lusindices en constanten zijn alleen-lezen');
      take();
      if(info.size) {
        expect('[');
        const index=variable(next());
        if(index) {
          need(index.bound&&index.bound<=info.size,'Use a loop index bounded by the array length',
               'Gebruik een lusindex binnen de arraylengte');
          take(false);
          write(index.counter);
        } else natural(info.size-1,true);
        expect(']');
      }
      need(next()!=='[','Only one-dimensional fixed arrays may be indexed',
           'Gebruik een index alleen bij een eendimensionale array van vaste lengte');
      swizzle();
    }
    function call() {
      const key=take();
      spend(cost(0,0,0,1));
      if(helpers.has(key.text)) {
        check(!vertex,key.at,'Sampling and lighting helpers require the fragment stage',
              'Gebruik kleur- en belichtingsfuncties alleen in de fragmentshader');
        spend(helpers.get(key.text));
        if(key.text!=='sfSample'&&!imageHelpers.has(key.text)&&!project.native)project.native=key;
      } else if(!builtins.has(key.text)) {
        check(safe(key.text)&&!variable(key.text),key.at,'Unsupported function or host binding',
              'Niet-ondersteunde functie of gereserveerde spelbron');
        fn.calls.push({key,weight});
      }
      expect('(');
      if(!accept(')')) {
        do { expression(); } while(accept(','));
        expect(')');
      }
      swizzle();
    }
    function atom() {
      if(['!','-','+'].includes(next()))take();
      need(next(),'Missing expression','Ontbrekende uitdrukking');
      if(accept('(')) { expression(); expect(')'); swizzle(); }
      else if(number(next())||next()==='true'||next()==='false')take();
      else if(alpha(next()[0])&&tokens[cursor+1].text==='(')call();
      else if(!vertex&&(next()==='pixel'||next()==='time')) { take(); swizzle(); }
      else access(false);
    }
    function expression() {
      need(++depth<=32,'Expression nesting exceeds 32','Meer dan 32 geneste uitdrukkingen');
      atom();
      while(binary.has(next())) { take(); atom(); }
      if(accept('?')) { expression(); expect(':'); expression(); }
      --depth;
    }
    function local() {
      const kind=take().text, info={writable:true};
      declare(info);
      if(accept('[')) {
        need(kind!=='bool','Unsupported array element type','Niet-ondersteund arraytype');
        const size=natural(16,false), lanes=kind.startsWith('vec')?Number(kind.at(-1)):1;
        project.scalars+=lanes*size;
        need(project.scalars<=256,'At most 256 array scalars per shader program',
             'Maximaal 256 arraycomponenten per shaderprogramma');
        info.size=size;
        spend(cost(lanes*size));
        expect(']');
        need(next()===';','Use one array declaration per statement without an initializer',
             'Declareer elke array apart zonder beginwaarde');
        write('='+kind+'['+size+']('+Array(size).fill(kind+'(0)').join(',')+')');
      } else { expect('='); expression(); }
      expect(';');
    }
    function block() {
      need(scopes.length<=16,'Block nesting exceeds 16','Meer dan 16 geneste blokken');
      expect('{');
      scopes.push(new Map());
      while(!accept('}'))statement();
      scopes.pop();
    }
    function loop() {
      const at=take(false).at;
      expect('(',false); expect('int',false);
      scopes.push(new Map());
      const info={}, name=declare(info,false).text;
      expect('=',false); expect('0',false); expect(';',false);
      expect(name,false); expect('<',false);
      const count=natural(8,false,false);
      expect(';',false);
      if(next()==='++') { take(false); expect(name,false); }
      else { expect(name,false); expect('++',false); }
      expect(')',false); expect('{',false);
      need(scopes.length<=16,'Block nesting exceeds 16','Meer dan 16 geneste blokken');
      spend(cost(4*count,0,count));
      const counter='sfBound'+serial++;
      info.bound=count;
      info.counter=counter;
      advanceTo(at.line);
      write('for(int '+counter+'=0;'+counter+'<'+count+';++'+counter+'){int '+name+'='+counter+'; ');
      weight*=count;
      while(!accept('}'))statement();
      weight/=count;
      scopes.pop();
    }
    function statement() {
      need(next(),'Unclosed function or block','Sluit de functie of het blok af');
      if(next()==='for')loop();
      else if(accept('if')) {
        expect('('); expression(); expect(')'); block();
        if(accept('else'))block();
      } else if(accept('return')) { expression(); expect(';'); }
      else if(types.has(next()))local();
      else {
        access(true);
        need(assignments.has(next()),'Expected an assignment','Geef de variabele een waarde');
        take(); expression(); expect(';');
      }
    }

    function declaration() {
      if(accept('const')) {
        need(next()==='int'||next()==='float','Only global scalar constants are allowed',
             'Globale constanten moeten int of float zijn');
        take(); declare(); expect('='); accept('-');
        need(number(next()),'Use a numeric literal for global constants','Gebruik een getal voor globale constanten');
        take(); expect(';');
        return;
      }
      need(types.has(next()),'Expected a function or constant declaration','Declareer een functie of constante');
      const result=take().text;
      need(safe(next())&&!functions.has(next())&&!variable(next()),
           'Reserved name, duplicate function or overload','Gereserveerde naam, dubbele functie of overload');
      need(functions.size<64,'At most 64 functions per stage','Maximaal 64 functies per shaderfase');
      const name=take();
      fn={at:name.at,direct:cost(),calls:[],mark:0,depth:0};
      functions.set(name.text,fn);
      expect('(');
      scopes.push(new Map());
      const args=[];
      if(!accept(')')) {
        do {
          need(types.has(next())&&args.length<8,
               'Expected up to eight scalar or vector parameters','Gebruik maximaal acht scalaire of vectorparameters');
          args.push(take().text);
          declare({writable:true});
        } while(accept(','));
        expect(')');
      }
      if(name.text==='sfVertex')
        need(vertex&&name.at.file==='screen.vert'&&result==='vec2'&&args.join(',')==='vec2',
             'Expected vec2 sfVertex(vec2 uv) in screen.vert','Gebruik vec2 sfVertex(vec2 uv) in screen.vert');
      if(name.text==='sfShade')
        need(!vertex&&name.at.file==='post.frag'&&result==='vec3'&&args.join(',')==='vec3,vec2',
             'Expected vec3 sfShade(vec3 rgb, vec2 uv) in post.frag','Gebruik vec3 sfShade(vec3 rgb, vec2 uv) in post.frag');
      block();
      scopes.pop();
      fn=null;
    }
    function parse(id,from) {
      check(!active.has(id),from,'Library include cycle','Cirkelverwijzing tussen bibliotheken');
      check(!included.has(id),from,'Library included twice in the same stage',
            'Dezelfde bibliotheek is tweemaal in één shaderfase opgenomen');
      included.add(id);
      check(active.size<=4,from,'Use at most four nested library levels',
            'Gebruik maximaal vier niveaus van geneste bibliotheken');
      if(id>=4)project.used.add(id);
      active.add(id);
      const file=project.files[id];
      const parsed=scan(file,project.sources[file]);
      for(const inc of parsed.includes) {
        const child=project.ids.get(inc.text);
        check(child,inc.at,'Unknown project library '+inc.text,'Onbekende projectbibliotheek '+inc.text);
        parse(child,inc.at);
      }
      active.delete(id);
      tokens=parsed.tokens;
      cursor=0;
      line=1;
      write('\n#line 1 '+id+'\n');
      while(next())declaration();
      write('\n');
    }

    // Visit every function, including unused helpers. Each edge charges the
    // complete cached child cost multiplied by its enclosing loop bounds.
    function evaluate(name,at,down=1) {
      const current=functions.get(name);
      check(current,at,'Unknown or missing function '+name,'Onbekende of ontbrekende functie '+name);
      check(current.mark!==1,at,'Recursive function '+name,'Recursieve functie '+name);
      check(down+(current.mark===2?current.depth-1:0)<=16,at,
            'Function call chain exceeds 16','Meer dan 16 geneste functieaanroepen');
      if(current.mark===2)return current.total;
      current.mark=1;
      current.depth=1;
      current.total={...current.direct};
      for(const edge of current.calls) {
        const child=evaluate(edge.key.text,edge.key.at,down+1);
        charge(current.total,child,edge.weight,edge.key.at);
        current.depth=Math.max(current.depth,1+functions.get(edge.key.text).depth);
      }
      current.mark=2;
      return current.total;
    }
    for(const id of vertex?[1]:[2,3]) {
      output=id;
      parse(id,{file:project.files[id],line:1,column:1});
    }
    const entry=vertex?'sfVertex':'sfShade';
    const value=evaluate(entry,{file:project.files[output],line:1,column:1});
    charge(project.guest,value,1,functions.get(entry).at);
    for(const key of [...functions.keys()].sort()) {
      const current=functions.get(key);
      if(!current.mark)charge(project.guest,evaluate(key,current.at),1,current.at);
    }
  }

  function prepare(files,pipeline) {
    // At archive boundaries callers supply the original string. This is also
    // used for the in-memory editor, where the graph can already be parsed.
    let graph;
    try {
      graph=typeof pipeline==='string'?pack.parsePipeline(pipeline):pack.reparsePipeline(pipeline);
    } catch(error) {
      if(!error.file)Object.assign(error,root);
      throw error;
    }
    check(Object.hasOwn(graph,'libraries'),root,'Enable local libraries on a copy first',
          'Schakel lokale bibliotheken eerst in op een kopie');
    const project={
      files:Array(12).fill(''),prepared:Array(4).fill(''),guest:cost(),scalars:0,native:null,
      used:new Set(),ids:new Map(),sources:Object.create(null)
    };
    project.files[0]=root.file;
    for(const [index,name] of pack.names.entries()) {
      project.files[index+1]=name;
      project.sources[name]=normalize(name,files[name]);
    }
    for(const [index,name] of Object.keys(graph.libraries).sort().entries()) {
      project.files[index+4]=name;
      project.ids.set(name,index+4);
      project.sources[name]=normalize(name,graph.libraries[name]);
    }
    build(project,true);
    build(project,false);
    for(const [file,id] of project.ids)
      check(project.used.has(id),{file,line:1,column:1},'Remove or include unused library '+file,
            'Verwijder deze ongebruikte bibliotheek of neem ze op via #include · '+file);
    const total={...project.guest};
    charge(total,cost(1024,64),1,root,true);
    for(const pass of graph.passes) {
      // Only the three explicitly budgeted host operations share guest limits.
      // Other known host operations have independent, fixed resource bounds.
      const fixed=reservations.get(pass);
      if(fixed)charge(total,fixed,1,root,true);
    }
    return {prepared:project.prepared,files:project.files,guest:project.guest,total,
            sources:project.sources,native:project.native};
  }
  // Locate the actual body using the same comment-aware tokenizer as prepare.
  // Keep the user's argument names, line endings and all bytes outside the edit.
  function shadeEntry(source) {
    const file='post.frag', tokens=scan(file,normalize(file,source)).tokens;
    const index=tokens.findIndex(t=>t.text==='sfShade');
    const entry=tokens.slice(index-1,index+9);
    check(index>0&&entry.length===10&&entry.map(t=>t.text).join(' ')
      .match(/^vec3 sfShade \( vec3 [a-zA-Z_]\w* , vec2 [a-zA-Z_]\w* \) \{$/),
      tokens[index]?.at||{file,line:1,column:1},
      'Use vec3 sfShade(vec3 rgb, vec2 uv) with a function body.',
      'Gebruik vec3 sfShade(vec3 rgb, vec2 uv) met een functieblok.');
    const {line,column}=entry[9].at;
    const endings=/\r\n|\r|\n/g;
    let offset=0;
    for(let i=1;i<line;++i){endings.exec(source);offset=endings.lastIndex;}
    offset+=column+(line===1&&source.startsWith('\ufeff')?1:0);
    return {offset,rgb:entry[4].text,uv:entry[7].text};
  }
  // Validate a prospective import with the same parser and limits as a build.
  // A new library can still be waiting for its first include. Check that case
  // on a temporary stage, without linking it into the user's sources.
  function checkLibrary(files,model,key,target) {
    check(namePattern.test(key)&&Object.hasOwn(model.libraries,key)&&pack.names.includes(target),root,
      'Choose a local project library.','Kies een lokale projectbibliotheek.');
    const linked=[...Object.entries(files),...Object.entries(model.libraries)].some(([file,text])=>
      scan(file,normalize(file,text)).includes.some(entry=>entry.text===key));
    if(!linked) {
      const source=files[target].replace(/^\ufeff/,'');
      files={...files,[target]:'#include "'+key+'"\n'+source};
    }
    prepare(files,model);
  }
  window.studioLibraries=Object.freeze({prepare,shadeEntry,checkLibrary,isName:key=>namePattern.test(key)});
})();
