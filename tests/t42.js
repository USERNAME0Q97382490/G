/* © 2026 David Sichynava Все права защищены. */
/* Перемычка замыкания контура — не стена: ни объёма в 3D, ни толщины на плане. */
const fs = require('fs'), path = require('path');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ok  ' : '  FAIL ') + t); if (!c) bad++; };

/* комната 4000×3000: одна сторона не домерена — между концами стен остаётся разрыв 400 мм,
   программа замыкает контур перемычкой. За перемычкой нет ни одной линии замера. */
function room(notch) {
  const W = 4000, D = 3000, H = 2700, L = [];
  const ln = (a, b) => L.push(['0', 'LINE', '8', 'ЗАМЕР', '10', a[0].toFixed(1), '20', a[1].toFixed(1), '30', a[2].toFixed(1),
    '11', b[0].toFixed(1), '21', b[1].toFixed(1), '31', b[2].toFixed(1)].join('\n'));
  const seg = (a, b) => { for (const z of [0, H]) ln([a[0], a[1], z], [b[0], b[1], z]); for (const p of [a, b]) ln([p[0], p[1], 0], [p[0], p[1], H]); };
  seg([0, 0], [W, 0]); seg([W, 0], [W, D]); seg([W, D], [1500, D]);
  /* уступ: короткий возврат 1500→(D−notch) не отснят, программа достроит перемычку */
  seg([1500, D - notch], [0, D - notch]); seg([0, D - notch], [0, 0]);
  if (!notch) { }
  return '999\n© 2026 David Sichynava Все права защищены.\n0\nSECTION\n2\nENTITIES\n' + L.join('\n') + '\n0\nENDSEC\n0\nEOF\n';
}
const m = C.build([C.makeFile('t.dxf', room(400))], {});
const ghosts = m.walls.filter(w => w.ghost);
ok(ghosts.length > 0, `перемычка найдена (${ghosts.length})`);
ok(ghosts.every(w => w.synthetic), 'перемычка помечена как достроенная');
const solids = C.solids(m);
ok(!solids.some(f => ghosts.some(w => w.id === f.tag)), 'в 3D у перемычки нет ни одной грани');
ok(m.walls.some(w => !w.ghost), 'настоящие стены остались');
ok(m.report.some(r => /Перемычек замыкания/.test(r.t)), 'отчёт объясняет, что это не стена');
ok(m.loops.some(l => l.kind === 'room' && l.area > 5), `помещение собралось, площадь ${(m.loops.find(l => l.kind === 'room') || {}).area?.toFixed(2)} м²`);

/* заданная вручную толщина превращает перемычку в обычную стену */
const w0 = ghosts[0]; w0.tSrc = 'задано'; w0.t = 100;
ok(C.solids(m).some(f => f.tag === w0.id), 'после задания толщины перемычка становится стеной и появляется в 3D');

/* замер без разрывов перемычек не даёт */
const m2 = C.build([C.makeFile('t2.dxf', room(0))], {});
ok(!m2.walls.some(w => w.ghost), 'на замкнутом замере перемычек нет');

/* толщина стен по умолчанию — 145 мм */
ok(m2.walls.filter(w => w.tSrc === 'по умолчанию').every(w => w.t === 145), 'толщина по умолчанию 145 мм');
console.log(bad ? `t42: ошибок ${bad}` : 't42: всё верно');
process.exit(bad ? 1 : 0);
