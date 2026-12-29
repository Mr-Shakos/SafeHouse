// Run with Node 22+ using node --test tests/lut.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['template','catalog','package','shader-libraries','colour-lut','preview'])
  await import('../'+name+'.js');
const cube=window.studioLut,pack=window.studioPack;
const data=text=>new TextEncoder().encode(text);
const read=text=>cube.parse(data(text)).lut;
const table=(f,size=2)=>{
  const rows=['TITLE "LUT #1" # generated locally','DOMAIN_MIN 0. 0e1 0','LUT_3D_SIZE '+size,'DOMAIN_MAX +1 1 1.0'];
  for(let b=0;b<size;b++) for(let g=0;g<size;g++) for(let r=0;r<size;r++)
    rows.push(f(r/(size-1),g/(size-1),b/(size-1)).join(' '));
  return rows.join('\n')+'\n';
};
const text=table((r,g,b)=>[g,b,r]);
const lut=read(text);
const def={version:2,technique:'raster',passes:['grade'],params:{gradeLut:.65},lut};
test('red changes fastest, then green and blue, even for non-dyadic sizes',()=>{
  let mapped='';
  for(let b=0;b<=8;b++)for(let g=0;g<=8;g++)for(let r=0;r<=8;r++)
    for(const c of [g,b,r]) mapped+=Math.round(255*c/8).toString(16).padStart(2,'0');
  assert.equal(lut,mapped);
  assert.equal(lut,read('\ufeff'+text.replaceAll('\n','\r')));
  assert.equal(lut,read(text.replaceAll('\n','\r\n')));
  assert.equal(lut,read(table((r,g,b)=>[g,b,r],12)));
  assert.equal(lut,read(text.replace('SIZE 2','SIZE 0002')));
  assert.equal(lut.length,4374);
});
test('reject malformed tables before replacing any project data',()=>{
  for(const s of ['','LUT_1D_SIZE 2\n0 0 0',text.replace('SIZE 2','SIZE 1'),text.replace('SIZE 2','SIZE 66'),
    text.replace('SIZE 2','SIZE 2.0'),text.replace('MIN 0.', 'MIN -1'),text.replace('MAX +1','MAX .9'),
    text.replace('MAX +1','MAX NaN'),text.replace('0 0 0','0 0 3e39'),text.replace('0 0 0','0 0 -0.02'),
    text.replace('0 0 0','0 0 0 0'),text.replace('0 0 0','0 0 .1,2'),text.slice(0,-6),text+'\n0 0 0',text+text,
    text+'TITLE "after"',text+'\0','\ufeff\ufeff'+text,text.replace('0 0 0','00'.repeat(33)+' 0 0'),text.replace('SIZE 2','SIZE 2\nLUT_3D_SIZE 2')])
    assert.throws(()=>read(s));
  assert.throws(()=>cube.parse(Uint8Array.of(0xff,0xff)));
  assert.throws(()=>cube.parse(new Uint8Array(cube.limit+1)));
});
test('v2 canonical LUT survives both exports and cannot vanish on a v1 conversion',async()=>{
  for(const other of [null,1,[lut],{},'abc',lut+'0',lut+'\n',lut.toUpperCase(),lut.slice(1)+'g'])
    assert.throws(()=>pack.parsePipeline(JSON.stringify({...def,lut:other})));
  for(const value of [-.01,1.01,'1'])
    assert.throws(()=>pack.parsePipeline(JSON.stringify({...def,params:{gradeLut:value}})));
  const files=window.studioCatalog.presets.find(x=>x.id==='luna-notte').files;
  const pipeline=JSON.stringify(def);
  const bytes=pack.generate(files,'Studio',1,true,null,{pipeline});
  const project=await pack.open(bytes);
  assert.equal(project.pipeline,pipeline);
  const mod=pack.generate(files,'Studio',1,false,project.context);
  const bytesMod=Buffer.from(await mod.arrayBuffer());
  assert.ok(bytesMod.includes(Buffer.from('slyforge.shaders.2')));
  assert.ok(bytesMod.includes(Buffer.from(JSON.stringify(pipeline))));
  await assert.rejects(pack.open(mod));
  assert.throws(()=>pack.generate(files,'Studio',1,true,project.context,{pipeline:null}));
  const dormant=pack.parsePipeline(JSON.stringify({...def,passes:['look']}));
  assert.equal(dormant.lut,lut);
});
