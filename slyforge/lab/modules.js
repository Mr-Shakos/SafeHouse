// These are editable project sources. They are never evaluated as JavaScript.
(() => {
  'use strict';
  const pack = window.studioPack;
  const sources = Object.freeze({
    sky:`vec3 studioSky(vec3 rgb, vec2 uv) {
    return mix(rgb, sfSkyImage(sfSkyUV(uv)), sfSkyMask(uv) * sfHasSky());
}
`,
    water:`vec3 studioWater(vec3 rgb, vec2 uv) {
    return mix(rgb, sfWaterImage(sfWaterUV(uv)), sfWaterMask(uv) * sfHasWater() * 0.72);
}
`,
    waves:`const float waveSpeed = 1.4;
const float waveFrequency = 58.0;
const float waveAmplitude = 0.0025;
vec3 studioWaves(vec3 rgb, vec2 uv) {
    float shift = sin(uv.y * waveFrequency + time * waveSpeed) * waveAmplitude;
    vec3 displaced = sfSample(uv + vec2(shift, 0.0));
    return mix(rgb, displaced, sfWaterMask(uv) * 0.35);
}
`,
    light:`const float spotX = 0.44;
const float spotY = 0.38;
const float spotRadius = 0.32;
const float spotGain = 0.18;
vec3 studioLight(vec3 rgb, vec2 uv) {
    float d = distance(uv, vec2(spotX, spotY));
    float glow = 1.0 - smoothstep(0.0, spotRadius, d);
    return rgb + vec3(1.0, 0.76, 0.47) * glow * spotGain;
}
`,
    fog:`const float mistCentre = 0.52;
const float mistWidth = 0.23;
const float mistAmount = 0.18;
vec3 studioFog(vec3 rgb, vec2 uv) {
    float density = 1.0 - smoothstep(0.0, mistWidth, abs(uv.y - mistCentre));
    return mix(rgb, vec3(0.53, 0.66, 0.80), density * mistAmount);
}
`,
    tone:`const float tonePivot = 0.42;
const float toneContrast = 1.06;
const float toneWarmth = 0.035;
vec3 studioTone(vec3 rgb, vec2 uv) {
    vec3 colour = (rgb - tonePivot) * toneContrast + tonePivot;
    return clamp(colour + vec3(toneWarmth, 0.0, -toneWarmth), 0.0, 1.0);
}
`
  });
  const ids = Object.freeze(Object.keys(sources));
  const filename = id => 'lib/'+id+'.glsl';
  const method = id => 'studio'+id[0].toUpperCase()+id.slice(1);
  const statement = (id,rgb = 'rgb',uv = 'uv') => rgb+' = '+method(id)+'('+rgb+', '+uv+');';
  const directive = id => '#include "'+filename(id)+'"';
  const eol = source => source.match(/\r\n|\n|\r/)?.[0] || '\n';
  const line = (id,entry,nl) => nl+'    '+statement(id,entry.rgb,entry.uv);
  function checked(files,model) {
    // Includes, duplicate names, recursion, reserved helpers, invalid vertices
    // and instruction budgets must all pass before we commit either file.
    window.studioLibraries.prepare(files,model);
    return {files,model};
  }
  function wire(files,pipeline,requested,existing) {
    const model = pack.reparsePipeline(pipeline);
    model.libraries ||= {};
    const next = {...files};
    const source = files['post.frag'], entry = window.studioLibraries.shadeEntry(source);
    const nl = eol(source), directives = [], calls = [];
    for (const id of requested) {
      if (!ids.includes(id)) throw {en:'Unknown module.',nl:'Onbekende module.'};
      const key = filename(id);
      if (!existing && Object.hasOwn(model.libraries,key)) throw {
        en:key+' already exists. Edit your copy instead.',nl:key+' bestaat al. Bewerk je eigen versie.'
      };
      if (!existing) model.libraries[key] = sources[id];
      directives.push(directive(id)+nl);
      calls.push(line(id,entry,nl));
    }
    const start = source.match(/^\ufeff?(?:\/\/ SlyForge Look:[^\r\n]*(?:\r\n|\r|\n))?/)[0];
    let offset = entry.offset;
    // Keep an earlier module's place in the chain, including custom arguments.
    for (let i=0;i<ids.length;i++) {
      const match = ids.map(id=>line(id,entry,nl)).find(s=>source.startsWith(s,offset));
      if (!match) break;
      offset += match.length;
    }
    next['post.frag'] = start+directives.join('')+source.slice(start.length,offset)+calls.join('')+source.slice(offset);
    return checked(next,model);
  }
  const add = (files,model,requested) => wire(files,model,requested,false);
  function restyle(files,model,next) {
    const libraries = Object.keys(model?.libraries || {});
    if (!libraries.length) return next;
    // A compatible imported look might already carry all the user's includes.
    try {return checked(next,model).files;} catch { /* Try the starter bindings. */ }
    // Only carry forward known, intact calls. Leave custom GLSL untouched and
    // reject a style replacement that would strand libraries in the project.
    const source = files['post.frag'], entry = window.studioLibraries.shadeEntry(source);
    const nl = eol(source), ordered = [];
    let offset = entry.offset;
    for (let i=0;i<libraries.length;i++) {
      const id = ids.find(name=>source.startsWith(line(name,entry,nl),offset));
      if (!id || !libraries.includes(filename(id)) || ordered.includes(id)) throw {
        en:'This style cannot retain your custom library calls. Your project is unchanged.',
        nl:'Deze stijl kan je eigen bibliotheekaanroepen niet bewaren. Je project blijft ongewijzigd.'
      };
      ordered.push(id);
      offset += line(id,entry,nl).length;
    }
    return wire(next,model,ordered,true).files;
  }
  function remove(files,pipeline,id) {
    if (!ids.includes(id)) return null;
    const model = pack.reparsePipeline(pipeline);
    if (!model.libraries?.[filename(id)]) return null;
    const source = files['post.frag'], entry = window.studioLibraries.shadeEntry(source);
    const nl = eol(source), call = line(id,entry,nl), include = directive(id)+nl;
    // Never delete arbitrary code, even when it contains a matching comment.
    let offset = entry.offset;
    for (let i=0;i<ids.length && !source.startsWith(call,offset);i++) {
      const match = ids.map(name=>line(name,entry,nl)).find(s=>source.startsWith(s,offset));
      if (!match) return null;
      offset += match.length;
    }
    if (!source.startsWith(call,offset)) return null;
    const prefix = source.slice(0,entry.offset);
    const at = prefix.indexOf(include);
    if (at<0 || (at && !/[\n\r\ufeff]/.test(prefix[at-1])) || at !== prefix.lastIndexOf(include)) return null;
    const post = source.slice(0,at)+source.slice(at+include.length,offset)+source.slice(offset+call.length);
    delete model.libraries[filename(id)];
    return checked({...files,'post.frag':post},model);
  }
  window.studioModules = Object.freeze({ids,sources,filename,method,statement,add,remove,restyle});
})();
