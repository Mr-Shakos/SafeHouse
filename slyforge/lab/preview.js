// Colour-only WebGL 2 preview. The installed host owns depth, lamps and world state.
(() => {
  'use strict';
  const names=window.studioPack.names;
  const banned=new Set(('layout uniform attribute varying buffer shared asm coherent volatile readonly writeonly in out inout discard main while for sfLoopLimit do struct sampler subroutine frameData caneImages caneSamplers sceneTexture depthTexture caneLampData indices colorIndex depthIndex fragOutput vertexUV texture texelFetch').split(' '));
  const gameOnly=/^(?:camera|surface|clipToWorld|sfDepth|sfWorld|sfLampCount|sfLampPos|sfLampColor|sfCanal\w*|sfPath\w*)$/;
  function fault(file,line,en,nl=en) {
    throw Object.assign(new Error(en),{file,line,en,nl});
  }
  function clean(text,file,stage) {
    let line=1,braces=0,parens=0,out='',i=0;
    const fail=(en,nl)=>fault(file,line,en,nl);
    const id=word=>{
      if(banned.has(word)||/^(gl_|image|atomic|sampler|subpass)/.test(word))
        fail('Unavailable in Studio Look · '+word,'Niet beschikbaar in Studio Look · '+word);
      if(gameOnly.test(word))fail(word+' needs the game. Save the project and use F5 in Studio.',
        word+' vereist het spel. Sla het project op en gebruik F5 in Studio.');
    };
    if(window.studioPack.bytes(text).length>16384)fail('Limit of 16 KiB per file','Maximaal 16 KiB per bestand');
    while(i<text.length) {
      const c=text[i];
      if(c==='/'&&text[i+1]==='/') {
        while(i<text.length&&!/[\r\n]/.test(text[i]))i++;
        continue;
      }
      if(c==='/'&&text[i+1]==='*') {
        const end=text.indexOf('*/',i+2);
        if(end===-1)fail('Unclosed comment','Sluit de opmerking af');
        const spaces=text.slice(i,end+2).replace(/[^\n]/g,' ');
        out+=spaces;line+=spaces.split('\n').length-1;i=end+2;continue;
      }
      if(/[a-zA-Z0-9_]/.test(c)) {
        const start=i++;
        while(i<text.length&&/[a-zA-Z0-9_]/.test(text[i]))i++;
        const token=text.slice(start,i);
        if(token!=='for'){id(token);out+=token;continue;}
        if(stage.used||!braces||parens)fail('One bounded loop per stage','Eén begrensde lus per fase');
        stage.used=true;
        const loop=/^[ \t\r\n]*\([ \t\r\n]*int[ \t\r\n]+([A-Za-z_]\w*)[ \t\r\n]*=[ \t\r\n]*0[ \t\r\n]*;[ \t\r\n]*\1[ \t\r\n]*<[ \t\r\n]*([1-8])[ \t\r\n]*;[ \t\r\n]*(?:\+\+[ \t\r\n]*\1|\1[ \t\r\n]*\+\+)[ \t\r\n]*\)[ \t\r\n]*\{/.exec(text.slice(i));
        if(!loop)fail('Use for (int i=0; i<4; ++i) { … } · 1–8','Gebruik for (int i=0; i<4; ++i) { … } · 1–8');
        id(loop[1]);braces++;i+=loop[0].length;
        if(braces>16)fail('Nesting exceeds 16 blocks','Meer dan 16 geneste blokken');
        const n=loop[0].split('\n').length-1;
        line+=n;
        out+='for(int sfLoopLimit=0;sfLoopLimit<'+loop[2]+';++sfLoopLimit){int '+loop[1]+'=sfLoopLimit;'+'\n'.repeat(n);
        continue;
      }
      if(!' \t\r\n.(){};,+-*/%?:=!&|<>'.includes(c))
        fail('Unsupported character · '+c,'Niet-ondersteund teken · '+c);
      if(c==='{')braces++;
      if(c==='}')braces--;
      if(c==='(')parens++;
      if(c===')')parens--;
      if(braces<0||braces>16||parens<0||parens>64)fail('Check braces and parentheses','Controleer de haakjes');
      if(c==='\n')line++;
      out+=c;i++;
    }
    if(braces||parens)fail('Unclosed block','Sluit het blok af');
    return out;
  }
  function prepare(files) {
    const stage={};
    const vs=clean(files[names[0]],names[0],{});
    const common=clean(files[names[1]],names[1],stage);
    const post=clean(files[names[2]],names[2],stage);
    const head='#version 300 es\nprecision highp float;\nprecision highp int;\n';
    const vertex=head+'out vec2 vertexUV;\n#line 1 1\n'+vs+
      '\n#line 1 0\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vertexUV=sfVertex(p);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}\n';
    const fragment=head+
      'in vec2 vertexUV; out vec4 fragOutput; uniform sampler2D sceneTexture; uniform vec4 frameData;\n'+
      '#define pixel frameData.xy\n#define time frameData.z\n'+
      'vec3 sfSample(vec2 p){return texture(sceneTexture,clamp(p,pixel*0.5,1.0-pixel*0.5)).rgb;}\n'+
      '#line 1 2\n'+common+'\n#line 1 3\n'+post+
      '\n#line 1 0\nvoid main(){vec4 initial=texture(sceneTexture,vertexUV);vec3 rgb=sfShade(initial.rgb,vertexUV);'+
      'if(any(isnan(rgb))||any(isinf(rgb)))rgb=initial.rgb;fragOutput=vec4(mix(initial.rgb,clamp(rgb,0.0,1.0),frameData.w),1.0);}\n';
    return {vertex,fragment,animate:/\btime\b/.test(common+post)};
  }
  function driver(log) {
    const first=log.split('\n').find(Boolean)||'GLSL error';
    const at=/(?:ERROR:\s*)?([0-3])[:(](\d+)[):]+\s*(.*)/.exec(first);
    if(!at||at[1]==='0')fault(null,null,first.slice(0,240));
    fault(names[+at[1]-1],+at[2],at[3].slice(0,240));
  }
  window.frameRenderer=(canvas,img)=>{
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
    if(!gl)return null;
    const tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    let active=null,frameData=null,animated=false,paused=false,visible=true,ready=false,strength=1;
    let t=0,last=0,raf=0;
    function draw(now) {
      if(!active||!ready||gl.isContextLost())return;
      if(now) {
        if(last&&now-last<32){raf=requestAnimationFrame(draw);return;}
        t+=last?Math.min((now-last)/1000,.1):0;last=now;
      }
      gl.uniform4f(frameData,1/canvas.width,1/canvas.height,t,strength);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(animated&&!paused&&visible&&!document.hidden)raf=requestAnimationFrame(draw);
    }
    function refresh(){
      cancelAnimationFrame(raf);raf=0;last=0;
      if(!document.hidden&&visible)draw(0);
    }
    document.addEventListener('visibilitychange',refresh);
    if('IntersectionObserver' in window)new IntersectionObserver(items=>{
      visible=items[0].isIntersecting;refresh();
    }).observe(canvas);
    function load() {
      if(!img.naturalWidth||gl.isContextLost())return;
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      canvas.parentElement.style.aspectRatio=canvas.width+' / '+canvas.height;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      ready=true;refresh();
    }
    function run(files) {
      const program=prepare(files);
      const next=gl.createProgram();
      let linked=false;
      try {
        for(const [type,source] of [[gl.VERTEX_SHADER,program.vertex],[gl.FRAGMENT_SHADER,program.fragment]]) {
          const s=gl.createShader(type);
          try {
            gl.shaderSource(s,source);gl.compileShader(s);
            if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))driver(gl.getShaderInfoLog(s));
            gl.attachShader(next,s);
          } finally {gl.deleteShader(s);}
        }
        gl.linkProgram(next);
        if(!gl.getProgramParameter(next,gl.LINK_STATUS))driver(gl.getProgramInfoLog(next));
        gl.useProgram(next);
        linked=true;
        if(active)gl.deleteProgram(active);
        active=next;frameData=gl.getUniformLocation(next,'frameData');
        gl.uniform1i(gl.getUniformLocation(next,'sceneTexture'),0);
        animated=program.animate;refresh();
        return animated;
      } finally {if(!linked)gl.deleteProgram(next);}
    }
    return {run,load,strength(value){strength=value;refresh();},pause(value){paused=value;refresh();}};
  };
})();
