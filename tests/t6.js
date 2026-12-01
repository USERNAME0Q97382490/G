/* © 2026 David Sichynava Все права защищены. */
const C=require('../build/public/js/core.js');
const files=C.demoFiles().map(f=>C.makeFile(f.name,f.text));C.assemble(files);const m=C.build(files,{});
for(const o of m.openings){const w=m.walls.find(w=>w.id===o.wall),l=m.loops.find(l=>l.id===w.loop),v=C.partnerWall(w,m.walls);console.log(l.name,o.kind,o.s0,o.s1,'twinOf',!!o.twinOf,'pair',!!v, v?C.projectOpening(o,w,v).map(Math.round):'')}
