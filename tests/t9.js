/* © 2026 David Sichynava Все права защищены. */
const C=require('../build/public/js/core.js');
const files=C.demoFiles().map(f=>C.makeFile(f.name,f.text));C.assemble(files);const m=C.build(files,{});
console.log(m.report.map(r=>r.t).join('\n'));
console.log(m.loops.map(l=>l.name+':'+l.walls.length).join(' '));
console.log(m.over.map(v=>[v.kind,v.z,v.pts.length]));
console.log(m.comms.filter(c=>c.shape!=='точка').map(c=>[c.surface,c.type,c.w,c.h,c.z,c.len]));
console.log(m.openings.map(o=>o.kind+Math.round(o.s1-o.s0)));
