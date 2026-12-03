/* © 2026 David Sichynava Все права защищены. */
const C=require('../build/public/js/core.js');const fs=require('fs');const D=C._dbg;
const f=C.makeFile('../big.dxf',fs.readFileSync(require('path').join(require('os').tmpdir(),'4meter-tests-big.dxf'),'utf8'));C.assemble([f]);
const wl=C.worldLines(f),H=f.ceil-f.floor,cfg=C.DEF;const ex=D.extractSegs(wl,H,cfg);
const cl=D.clusterSegs(ex.segs,cfg);const pc=D.splitClusters(cl);
for(const p of pc) if(p.s1-p.s0>6000){const u=C.dirU(p.ang);const iv=C.mergeIntervals(p.segs.map(s=>[C.dot(u,s.a),C.dot(u,s.b)]),30);console.log(Math.round(p.s1-p.s0),(p.ang/C.D2R).toFixed(2),Math.round(p.c),p.segs.length,iv.map(v=>v.map(Math.round)).join(' | '), p.segs.map(s=>s.level[0]).join(''))}
