/* © 2026 David Sichynava Все права защищены. */
const C=require('../build/public/js/core.js');
const files=C.demoFiles().map(f=>C.makeFile(f.name,f.text));
console.log(files.map(f=>[f.name,f.raw.length,f.pts.length,Math.round(f.floor),Math.round(f.ceil)]));
let t=Date.now();C.assemble(files);console.log('assemble ms',Date.now()-t);files.forEach(f=>console.log(f.name,f.info,f.ties));
t=Date.now();const m=C.build(files,{});console.log('build ms',Date.now()-t);
console.log(m.report.map(r=>r.t).join('\n'));
for(const l of m.loops){console.log(l.name,l.kind,l.closed,l.area?.toFixed(2),l.walls.length);for(const id of l.walls){const w=m.walls.find(w=>w.id===id);console.log('  ',Math.round(C.wallLen(w)),'t',w.t,w.tSrc,(w.ang/C.D2R).toFixed(3),w.snapped,w.dev.toFixed(2),w.note)}}
console.log(m.openings.map(o=>[o.kind,Math.round(o.s1-o.s0),o.bottom,o.h,o.depth,o.note]));
console.log(m.comms.map(c=>[c.surface,c.type,c.s,c.z,c.off]));
