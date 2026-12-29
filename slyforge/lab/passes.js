// Optional, host-owned WebGL 2 passes. Never inject project text, filenames or
// decoded project data in these shader strings. The ordinary v1 path is separate.
(() => {
  'use strict';
  function require(ok,en,nl,pass) {
    if(!ok) throw Object.assign(new Error(en),{en,nl,pass});
  }
  const transfer=`
    vec3 decode(vec3 c) {
      return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
    }
    vec3 encode(vec3 c) {
      c=clamp(c,0.,1.);
      return mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,lessThanEqual(c,vec3(.0031308)));
    }
  `;
  const ops={
    'soft-knee':`
      vec3 c=decode(texture(a,vertexUV).rgb);
      float y=dot(c,vec3(.2126,.7152,.0722));
      float k=max(knee,.0001), q=clamp((y-threshold+k)/(2.*k),0.,1.);
      result=vec4(c*(max(y-threshold,k*q*q)/max(y,.0001)),1.);`,
    'box':`
      vec2 d=.5/vec2(textureSize(a,0));
      vec3 c=texture(a,vertexUV+d).rgb+texture(a,vertexUV-d).rgb;
      d.x=-d.x;
      c+=texture(a,vertexUV+d).rgb+texture(a,vertexUV-d).rgb;
      result=vec4(c*.25,1.);`,
    'blur':`
      vec2 d=axis*(radius*.25)/vec2(textureSize(a,0));
      vec3 c=texture(a,vertexUV).rgb*6.;
      c+=4.*(texture(a,vertexUV-d).rgb+texture(a,vertexUV+d).rgb);
      c+=texture(a,vertexUV-2.*d).rgb+texture(a,vertexUV+2.*d).rgb;
      result=vec4(c/16.,1.);`,
    'combine':`
      result=vec4(mix(texture(a,vertexUV).rgb,texture(b,vertexUV).rgb,.25),1.);`,
    'composite':`
      ivec2 pixel=ivec2(gl_FragCoord.xy);
      vec4 original=texelFetch(scene,pixel,0);
      vec3 base=decode(texelFetch(a,pixel,0).rgb);
      vec3 corrected=base+amount*texture(b,vertexUV).rgb*(1.-base);
      result=vec4(mix(original.rgb,encode(corrected),strength),original.a);`,
    'inspect':`
      result=vec4(encode(texture(a,vertexUV).rgb),1.);`,
    'probe':`
      result=vec4(texture(a,vec2(.5)).rgb,1.);`
  };

  // Only known recipes can run. This table is a capability and dependency
  // allowlist. Parameter metadata comes from the shared, generated catalog.
  const allowed={
    threshold:['soft-knee',1,'scene.sdr'],
    downsample:['box',.5,'threshold'],
    quarter:['box',.25,'downsample'],
    x2:['blur-x',.5,'downsample'],
    blur:['blur-y',.5,'x2'],
    x4:['blur-x',.25,'quarter'],
    wide:['blur-y',.25,'x4'],
    upsample:['combine',1,'blur','wide'],
    final:['composite',1,'scene.sdr','upsample']
  };
  function plan(graph) {
    const validate=(ok,pass='portable-bloom')=>require(ok,
      'Unsupported bloom graph · '+pass+'. Choose a single-pass look.',
      'Niet-ondersteund gloeischema · '+pass+'. Kies een look met één stap.',pass);
    validate(graph?.version===2 && graph.id==='portable-bloom' && graph.source==='scene.sdr' &&
      graph.targets?.includes('webgl2') && graph.format==='rgba16f' &&
      graph.requires?.length===2 && graph.requires.includes('rgba16f.render') &&
      graph.requires.includes('rgba16f.linear') && graph.histories?.length===0 &&
      Array.isArray(graph.passes) && graph.passes.length===Object.keys(allowed).length);
    const seen=new Set([graph.source]);
    const nodes=new Map();
    for(const node of graph.passes) {
      const expected=node&&Object.hasOwn(allowed,node.id)?allowed[node.id]:null;
      validate(expected && !seen.has(node.id) && expected[0]===node.op && expected[1]===node.scale &&
        Array.isArray(node.inputs) && node.inputs.length===expected.length-2 &&
        node.inputs.every((key,i)=>seen.has(key) && expected[i+2]===key) &&
        (node.format||graph.format)===(node.id==='final'?'rgba8':'rgba16f'),node?.id);
      seen.add(node.id);
      nodes.set(node.id,node);
    }
    const settings=graph.parameters;
    validate(settings && Object.keys(settings).length===4);
    for(const name of ['threshold','knee','radius','amount']) {
      const p=settings[name];
      validate(p && [p.default,p.min,p.max,p.step].every(Number.isFinite) &&
        p.step>0 && p.default>=p.min && p.default<=p.max,name);
    }
    return nodes;
  }

  function bloomPasses(gpu,prefs) {
    const {gl,head,compile,render,target,release,check}=gpu;
    const graph=window.studioCatalog?.graph;
    const programs=new Map(),outputs=new Map();
    let nodes,problem,verified=false;
    try {
      nodes=plan(graph);
      require(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'),
        'RGBA16F rendering is unavailable. Use the single-pass Luna Notte look.',
        'RGBA16F is niet beschikbaar. Gebruik Luna Notte met één stap.');
      prefs.bloom??=Object.fromEntries(Object.entries(graph.parameters).map(([k,p])=>[k,p.default]));
    } catch(error) {problem=error;}
    function program(op) {
      if(!programs.has(op)) {
        const fragment=head+transfer+`
          uniform highp sampler2D a,b,scene;
          uniform float threshold,knee,radius,amount,strength;
          uniform vec2 axis;
          in vec2 vertexUV;
          out vec4 result;
          void main(){`+ops[op]+'}\n';
        programs.set(op,compile({fragment}));
      }
      return programs.get(op);
    }
    function verify() {
      if(problem) throw problem;
      if(verified) return;
      let input,output;
      try {
        // Check a real half-float render target and the midpoint of two
        // contrasting texels. A format token alone does not test filtering.
        input=target(2,1,gl.RGBA16F);
        output=target(1,1);
        gl.bindFramebuffer(gl.FRAMEBUFFER,input.fbo);
        gl.clearBufferfv(gl.COLOR,0,new Float32Array([0,0,0,1]));
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(1,0,1,1);
        gl.clearBufferfv(gl.COLOR,0,new Float32Array([1,1,1,1]));
        gl.disable(gl.SCISSOR_TEST);
        render(program('probe'),output,{a:input});
        const pixel=new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        check();
        require(Math.abs(pixel[0]-127.5)<1 && pixel[0]===pixel[1] && pixel[1]===pixel[2],
          'RGBA16F filtering unavailable. Choose a single-pass look.',
          'RGBA16F-filtering is niet beschikbaar. Kies een look met één stap.');
        verified=true;
      } catch(error) {problem=error;throw error;}
      finally {
        gl.disable(gl.SCISSOR_TEST);
        release(input);release(output);
        release(programs.get('probe'));programs.delete('probe');
      }
    }
    function change(values) {
      if(problem) throw problem;
      const next={...prefs.bloom};
      for(const [key,value] of Object.entries(values)) {
        const p=Object.hasOwn(graph.parameters,key)&&graph.parameters[key];
        require(p && Number.isFinite(value) && value>=p.min && value<=p.max &&
          Math.abs((value-p.min)/p.step-Math.round((value-p.min)/p.step))<1e-5,
          'Invalid bloom value · '+key,'Ongeldige gloedwaarde · '+key,key);
        next[key]=value;
      }
      prefs.bloom=next;
    }
    function draw(buffer,source,processed,strength,scene=source,p=prefs.bloom) {
      verify();
      require(buffer==='original'||nodes.has(buffer),'Unknown pass','Onbekende renderstap');
      if(buffer==='original'||(buffer==='final'&&(!strength||(!p.amount&&scene===source))))
        return {before:scene,after:scene};

      // Evaluate only the chosen output's ancestors. At most one surface per
      // intermediate, reused until resize. Cache keys invalidate children when
      // a dependency changes, never sample and overwrite the same attachment.
      const evaluated=new Map([['scene.sdr',source]]);
      function evaluate(id) {
        if(evaluated.has(id)) return evaluated.get(id);
        const node=nodes.get(id);
        const [a,b]=node.inputs.map(evaluate);
        let output=id==='final'?processed:outputs.get(id);
        if(!output) {
          output=target(Math.ceil(source.width*node.scale),Math.ceil(source.height*node.scale),gl.RGBA16F);
          outputs.set(id,output);
        }
        const blur=node.op.startsWith('blur-');
        const key=[a.revision||0,b?.revision||0];
        if(blur) key.push(p.radius);
        if(id==='threshold') key.push(p.threshold,p.knee);
        const tag=key.join(',');
        if(id==='final'||output.tag!==tag) {
          const shader=program(blur?'blur':node.op);
          const inputs=id==='final'?{a,b,scene}:b?{a,b}:{a};
          render(shader,output,inputs,loc=>{
            if(blur) {
              gl.uniform2f(loc('axis'),node.op==='blur-x'?1:0,node.op==='blur-y'?1:0);
              gl.uniform1f(loc('radius'),p.radius);
            } else if(id==='threshold') {
              gl.uniform1f(loc('knee'),p.knee);gl.uniform1f(loc('threshold'),p.threshold);
            } else if(id==='final') {
              gl.uniform1f(loc('strength'),strength);gl.uniform1f(loc('amount'),p.amount);
            }
          });
          output.tag=tag;
          output.revision=(output.revision||0)+1;
        }
        evaluated.set(id,output);
        return output;
      }
      const result=evaluate(buffer);
      if(result!==processed) render(program('inspect'),processed,{a:result});
      return {before:scene,after:processed};
    }
    function reset() {for(const item of outputs.values()) release(item);outputs.clear();}
    function dispose() {reset();for(const shader of programs.values()) release(shader);programs.clear();}
    function stats() {return {bloomAvailable:!problem,bloomError:problem,parameters:{...prefs.bloom}};}
    return {draw,change,reset,dispose,stats,verify};
  }

  // Only the trusted generated catalog supplies GLSL. The project may set
  // validated numbers in the same fixed uniform slots as the native host.
  const colourSlots=[
    ['gradeExposure','gradeTemperature','gradeTint','gradeLift'],
    ['gradeGamma','gradeGain','gradeRecover','gradeShoulder'],
    ['gradeContrast','gradeSaturation','gradeVibrance','gradeCurve'],
    ['gradeShadows','gradeHighlights','gradeLocal','gradeSharpen'],
    ['gradeDeband','gradeDither','gradeGamut','gradeLut'],
    ['lensDistortion','lensDispersion','lensVignette','lensGrain'],
    ['lensHalation','lensDiffusion','lensStreak','lensGhost'],
    ['lensGrainRate','lensRadius','lensThreshold']
  ];
  function colourPasses({gl,head,compile,release,render}) {
    let program;
    // Immutable 9³ RGB data, never a render target. An upload belongs to
    // the candidate revision. Recreate it after a WebGL context reset.
    let cube=null;
    function sampledCube(text) {
      if(cube?.text===text) return cube;
      const data=new Uint8Array(729*4);
      for(let i=0;i<729;i++) {
        const d=4*(i%9+9*Math.floor(i/81)+81*(Math.floor(i/9)%9));
        for(let c=0;c<3;c++) data[d+c]=parseInt(text.slice(6*i+2*c,6*i+2*c+2),16);
        data[d+3]=255;
      }
      const texture=gl.createTexture();
      require(texture,'Colour table unavailable','Kleurentabel niet beschikbaar');
      const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      const old=gl.getParameter(gl.TEXTURE_BINDING_2D);
      try {
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,81,9,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
        require(gl.getError()===gl.NO_ERROR,'Colour table upload failed','Kleurentabel laden mislukt');
      } catch(error) {
        gl.deleteTexture(texture);
        throw error;
      } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
        gl.bindTexture(gl.TEXTURE_2D,old);
      }
      if(cube) gl.deleteTexture(cube.texture);
      return cube={texture,text};
    }
    function settings(params,lut=null) {
      const {colourGLSL,pipeline}=window.studioCatalog;
      require(typeof colourGLSL==='string' && colourGLSL.length>0,
        'Missing colour shader','Kleurshader ontbreekt');
      const uniforms=new Float32Array(38*4);
      colourSlots.forEach((row,i)=>row.forEach((id,j)=>{
        const field=pipeline.params.find(p=>p.id===id);
        const value=params[id]??field?.default;
        require(field && Number.isFinite(value) && value>=field.min && value<=field.max &&
          (!field.choices||field.choices.some(item=>item.id===value)),
          'Invalid colour setting · '+id,'Ongeldige kleurinstelling · '+id);
        uniforms[4*(30+i)+j]=value;
      }));
      if(!lut) uniforms[4*34+3]=0;
      program??=compile({fragment:head+transfer+`
        in vec2 vertexUV;
        out vec4 result;
        uniform highp sampler2D caneA,caneB,scene;
        uniform vec4 canePassData[38];
        uniform vec2 pixel;
        uniform float time,strength;
        uniform bool lens;
        #define caneDecode decode
        #define caneEncode encode
      `+colourGLSL+`
        void main(){
          ivec2 pos=ivec2(gl_FragCoord.xy);
          vec3 current=texelFetch(caneA,pos,0).rgb;
          vec4 original=texelFetch(scene,pos,0);
          vec3 c=lens?caneLens(vertexUV,current):caneGrade(vertexUV,current);
          result=vec4(mix(original.rgb,c,strength),original.a);
        }
      `});
      return {uniforms,lut,grade:uniforms.subarray(30*4,35*4).join(',')+'|'+(lut||''),
        lens:uniforms.subarray(35*4).join(','),animated:uniforms[35*4+3]>0&&uniforms[37*4]>0};
    }
    function draw(id,state,time,caneA,output,strength,scene) {
      const caneB=id==='grade'&&state.uniforms[4*34+3]>0?sampledCube(state.lut):scene;
      render(program,output,{caneA,caneB,scene},loc=>{
        gl.uniform4fv(loc('canePassData[0]'),state.uniforms);
        gl.uniform2f(loc('pixel'),1/caneA.width,1/caneA.height);
        gl.uniform1i(loc('lens'),id==='lens');
        gl.uniform1f(loc('time'),time);
        gl.uniform1f(loc('strength'),strength);
      });
    }
    return {settings,draw,dispose(){if(cube) gl.deleteTexture(cube.texture);cube=null;release(program);}};
  }

  // Match Sly3-Release/shader_light_fixture.h. The orthographic test plane is
  // 1600 × 900 cm, z=0 with +Z normal. It has no relation to any image upload.
  const cols=16,rows=9,tileSize=64,slots=65;
  const colours=[[1,.42,.18],[.24,.64,1],[.28,1,.46],[.89,.32,1]];
  function fixture({capacity,count,ninth,last,overlap}) {
    const eligible=[];
    const radius=overlap?240:42,z=overlap?50:20,power=overlap ? .0075 : .65;
    for(let j=0;j<count;++j) {
      if((j===8&&!ninth)||(j===63&&!last)) continue;
      const col=j%cols,row=Math.floor(j/cols);
      const x=overlap?col*2-15:col*100-750, y=overlap?row*2-7:row*100-350;
      const rgb=colours[j%4];
      const score=Math.max(...rgb)*power/(1+(x*x+y*y+(z-1200)**2)/(radius*radius));
      eligible.push({id:j+1,x,y,rgb,score});
    }
    // A fresh fixture is deterministic, including ties. Capacity overflow is
    // counted independently of the conservative tile-frustum strip test.
    const active=eligible.sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,capacity).sort((a,b)=>a.id-b.id);
    const tiles=new Uint8Array(slots*cols*rows),positions=new Float32Array(256),radiance=new Float32Array(256);
    let maxOccupancy=0,shaded=0,occupiedTiles=0,references=0;
    for(const [index,lamp] of active.entries()) {
      positions.set([lamp.x,lamp.y,z,radius],index*4);
      radiance.set([...lamp.rgb,power],index*4);
      let visible=false;
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const dx=Math.max(0,Math.abs(lamp.x-(col*100-750))-50);
        const dy=Math.max(0,Math.abs(lamp.y-(row*100-400))-50);
        // Match native padded orthographic strips. The fragment still tests
        // the exact sphere at its receiver, including Z and corner distance.
        if(Math.max(dx,dy)>radius+.0048) continue;
        const base=(row*cols+col)*slots;
        if(!tiles[base]) occupiedTiles++;
        references++;
        tiles[base+(++tiles[base])]=index;
        maxOccupancy=Math.max(maxOccupancy,tiles[base]);
        visible=true;
      }
      if(visible) shaded++;
    }
    return {tiles,positions,radiance,stats:{
      requested:capacity,eligible:eligible.length,submitted:active.length,shaded,
      culled:0,overflow:Math.max(0,eligible.length-capacity),
      maxOccupancy,occupiedTiles,references,radius,shadowed:0,selectedIds:active.map(lamp=>lamp.id)
    }};
  }
  const accumulate=`
    uniform highp usampler2D indices;
    uniform vec4 posRad[64],rgbPower[64];
    in vec2 vertexUV;
    out vec4 result;
    void main() {
      ivec2 tile=ivec2(gl_FragCoord.xy)/64;
      int row=tile.y*16+tile.x;
      int count=int(texelFetch(indices,ivec2(0,row),0).r);
      vec3 p=vec3((vertexUV-.5)*vec2(1600.,900.),0.);
      vec3 total=vec3(0.);
      for(int n=0;n<64;++n) {
        if(n>=count) break;
        int i=int(texelFetch(indices,ivec2(n+1,row),0).r);
        vec3 delta=posRad[i].xyz-p;
        float d2=dot(delta,delta),r2=posRad[i].w*posRad[i].w;
        if(d2<=1e-8||d2>=r2) continue;
        float ndl=max(0.,delta.z*inversesqrt(d2));
        float a=max(1.-d2/r2,0.);
        total+=rgbPower[i].rgb*rgbPower[i].w*ndl*a*a;
      }
      result=vec4(total,1.);
    }`;
  const displayLights=transfer+`
    uniform highp usampler2D indices;
    uniform highp sampler2D irradiance;
    uniform float strength,capacity;
    uniform bool occupancy;
    out vec4 result;
    void main() {
      ivec2 pixel=ivec2(gl_FragCoord.xy);
      vec3 base=vec3(.012);
      if(occupancy) {
        ivec2 tile=pixel/64;
        float n=float(texelFetch(indices,ivec2(0,tile.y*16+tile.x),0).r);
        float heat=log2(n+1.)/log2(1.+capacity);
        vec3 dark=vec3(.013,.023,.042), teal=vec3(.025,.73,.68), gold=vec3(1.,.51,.13);
        vec3 c=mix(mix(dark,teal,smoothstep(0.,.48,heat)),gold,smoothstep(.48,1.,heat));
        if(pixel.x%64==0||pixel.y%64==0) c+=.07;
        result=vec4(encode(c),1.);
      } else {
        vec3 light=texelFetch(irradiance,pixel,0).rgb;
        result=vec4(mix(encode(base),encode(base+light),strength),1.);
      }
    }`;
  function lightPasses(gpu,prefs) {
    const {gl,head,compile,render,target,release,check}=gpu;
    const w=cols*tileSize,h=rows*tileSize;
    prefs.lights??={capacity:64,count:64,ninth:true,last:true,overlap:false};
    let shader,show,indices,raw,before,after,grid;
    const canFloat=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    function change(capacity,options={}) {
      const next={...prefs.lights,...options,capacity};
      require([8,16,32,64].includes(capacity)&&Number.isInteger(next.count)&&next.count>=0&&next.count<=65&&
        ['ninth','last','overlap'].every(k=>typeof next[k]==='boolean'),
        'Invalid light test settings','Ongeldige instellingen voor lichtproef');
      if(Object.keys(prefs.lights).some(k=>next[k]!==prefs.lights[k])) {
        prefs.lights=next;
        grid=null;
      }
    }
    function upload(records) {
      if(!indices) {
        indices={texture:gl.createTexture()};
        require(indices.texture,'Tile texture unavailable','Geen textuur voor tegels beschikbaar');
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,indices.texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      try {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8UI,slots,cols*rows,0,gl.RED_INTEGER,gl.UNSIGNED_BYTE,records.tiles);
      } finally {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      }
      render(shader,raw,{indices},loc=>{
        gl.uniform4fv(loc('posRad[0]'),records.positions);
        gl.uniform4fv(loc('rgbPower[0]'),records.radiance);
      });
      check();
    }
    function draw(buffer,strength) {
      require(['original','final','occupancy'].includes(buffer),'Unknown light view','Onbekende lichtweergave');
      shader??=compile({fragment:head+accumulate});
      show??=compile({fragment:head+displayLights});
      if(!raw) raw=target(w,h,canFloat?gl.RGBA16F:gl.RGBA8);
      before??=target(w,h);
      after??=target(w,h);
      if(!grid) {
        const next=fixture(prefs.lights);
        upload(next);
        grid=next;
      }
      function output(frame,intensity,heat) {
        render(show,frame,{indices,irradiance:raw},loc=>{
          gl.uniform1f(loc('strength'),intensity);
          gl.uniform1f(loc('capacity'),prefs.lights.capacity);
          gl.uniform1i(loc('occupancy'),heat);
        });
      }
      if(!before.filled) {output(before,0,false);before.filled=true;}
      if(buffer!=='original') output(after,strength,buffer==='occupancy');
      return {before,after:buffer==='original'?before:after};
    }
    function readLinear() {
      if(!raw||!canFloat||!grid) return null;
      const values=new Float32Array(4*w*h);
      gl.bindFramebuffer(gl.FRAMEBUFFER,raw.fbo);
      try {
        gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,values);
        check();
      } finally {gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
      return values;
    }
    function reset() {
      if(indices) gl.deleteTexture(indices.texture);
      release(raw);release(before);release(after);
      raw=before=after=indices=grid=null;
    }
    function dispose() {reset();release(shader);release(show);}
    function stats() {return {format:canFloat?'RGBA16F':'RGBA8',...grid?.stats,lights:{...prefs.lights}};}
    return {draw,change,reset,dispose,stats,readLinear};
  }

  window.studioPasses=(gpu,prefs)=>{
    const bloom=bloomPasses(gpu,prefs),lights=lightPasses(gpu,prefs),colour=colourPasses(gpu);
    function draw(mode,buffer,source,processed,strength) {
      return mode==='lights'?lights.draw(buffer,strength):bloom.draw(buffer,source,processed,strength);
    }
    // Release inactive full-resolution surfaces, keeping small linked shaders
    // and numeric preferences so switching back never needs a fresh compile.
    function retire(active) {
      if(active!=='bloom') bloom.reset();
      if(active!=='lights') lights.reset();
    }
    function reset() {retire(null);}
    function dispose() {bloom.dispose();lights.dispose();colour.dispose();}
    function stats(mode) {
      return {...bloom.stats(),...(mode==='lights'?lights.stats():mode==='bloom'?{format:'RGBA16F'}:{})};
    }
    return {draw,reset,retire,dispose,stats,lights:lights.change,bloom:bloom.change,
      authoredBloom:bloom.draw,verifyBloom:bloom.verify,readLinear:lights.readLinear,
      colourSettings:colour.settings,authoredColour:colour.draw};
  };
})();
