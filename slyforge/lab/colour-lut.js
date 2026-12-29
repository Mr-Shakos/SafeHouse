// Files are local SDR .cube grids. Keep only the canonical bounded 9³ table
// in the portable project. No file names, titles or external lookups survive.
(() => {
  'use strict';
  const limit=12*1024*1024;
  const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  function parse(bytes) {
    if(!(bytes instanceof Uint8Array)||bytes.byteLength>limit) throw {
      en:'Select an SDR .cube file up to 12 MiB.',nl:'Kies een SDR-bestand van maximaal 12 MiB (.cube).'
    };
    let text;
    try {
      text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r\n?/g,'\n');
      if(text.includes('\0')||text.includes('\ufeff')) throw Error();
    } catch {throw {en:'Use UTF-8 text with at most one leading BOM and no NUL bytes.',nl:'Gebruik UTF-8 zonder NUL-bytes en met hoogstens één BOM aan het begin.'};}
    const headers=new Set();
    let n=0,grid,count=0,lineNo=0;
    function fail(en,nl) {throw {en:'LUT · line '+lineNo+' · '+en,nl:'LUT · regel '+lineNo+' · '+nl};}
    function triple(row) {
      if(row.length===3&&row.every(s=>s.length<=64&&number.test(s))) {
        const channels=row.map(Number);
        if(channels.every(c=>Number.isFinite(c)&&c>=0&&c<=1)) return channels;
      }
      fail('Use three SDR channels from 0 to 1.','Gebruik drie SDR-kanalen tussen 0 en 1.');
    }
    for(let start=0,end;start<text.length;start=end+1) {
      ++lineNo;
      end=text.indexOf('\n',start);
      if(end<0) end=text.length;
      let s=text.slice(start,end).trim();
      if(!s||s.startsWith('#')) continue;
      if(/^TITLE\s/.test(s)) {
        if(headers.has('TITLE')||count||!/^TITLE\s+"[^"]*"\s*(?:#.*)?$/.test(s))
          fail('Place one quoted title before the data.','Zet één titel tussen aanhalingstekens vóór de waarden.');
        headers.add('TITLE');
        continue;
      }
      const comment=s.indexOf('#');
      if(comment>=0) s=s.slice(0,comment).trim();
      const parts=s.split(/\s+/,5),h=parts[0];
      if(['LUT_3D_SIZE','DOMAIN_MIN','DOMAIN_MAX'].includes(h)) {
        if(count||headers.has(h)) fail('Repeated or misplaced header.','Dubbele of verkeerd geplaatste kop.');
        headers.add(h);
        if(h==='LUT_3D_SIZE') {
          if(parts.length!==2||parts[1].length>64||!/^\d+$/.test(parts[1])||
            (n=Number(parts[1]))<2||n>65)
            fail('Use a cube size from 2 to 65.','Gebruik een kubusgrootte van 2 tot en met 65.');
          grid=new Float64Array(n*n*n*3);
        } else if(!triple(parts.slice(1)).every(c=>c===(h==='DOMAIN_MIN'?0:1)))
          fail('Use the SDR domain 0 to 1.','Gebruik het SDR-bereik 0 tot 1.');
        continue;
      }
      if(!grid) fail('Set LUT_3D_SIZE before the RGB values.','Vermeld LUT_3D_SIZE vóór de RGB-waarden.');
      if(count===grid.length) fail('Too many RGB rows.','Te veel rijen met RGB-waarden.');
      grid.set(triple(parts),count);
      count+=3;
    }
    if(!grid||count!==grid.length) fail('Incomplete 3D colour table.','Onvolledige 3D-kleurentabel.');
    const mix=(a,b,t)=>a+(b-a)*t;
    let lut='';
    for(let b=0;b<=8;b++) for(let g=0;g<=8;g++) for(let r=0;r<=8;r++) {
      const x=r*(n-1)/8,y=g*(n-1)/8,z=b*(n-1)/8;
      const i=Math.min(n-2,Math.floor(x)),j=Math.min(n-2,Math.floor(y)),k=Math.min(n-2,Math.floor(z));
      for(let c=0;c<3;c++) {
        const red=(v,w)=>{
          const at=3*(i+n*(v+n*w))+c;
          return mix(grid[at],grid[at+3],x-i);
        };
        const green=w=>mix(red(j,w),red(j+1,w),y-j);
        const value=mix(green(k),green(k+1),z-k);
        lut+=Math.min(255,Math.floor(value*255+.5000000001)).toString(16).padStart(2,'0');
      }
    }
    return {lut,size:n};
  }
  window.studioLut=Object.freeze({parse,limit});
})();
