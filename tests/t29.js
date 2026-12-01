/* © 2026 David Sichynava Все права защищены. */
/* элемент вне помещений не достаётся «первому попавшемуся» помещению; стенной ригель — объём от пола */
const path = require('path');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };

const files = C.demoFiles().map(f => C.makeFile(f.name, f.text)); C.assemble(files);
const m = C.build(files, {});
const rooms = m.loops.filter(l => l.kind === 'room'), first = rooms[0];

console.log('поиск помещения по точке');
ok(C.roomAt(m, first.cen) === first, 'точка внутри контура — своё помещение');
ok(C.roomAt(m, [first.cen[0] + 60000, first.cen[1]]) === null, 'точка в десятках метров — ничьё (раньше доставалась первому помещению)');
const near = rooms.find(l => l !== first) || first;
ok(C.roomAt(m, near.cen, 3000) === near, 'точка в другом помещении — это помещение, а не первое');

console.log('ригель вне помещений виден только на общем плане');
const far = [first.cen[0] + 60000, first.cen[1]];
const v = { id: 'vtest', kind: 'beam', pts: [[far[0], far[1]], [far[0] + 2000, far[1]], [far[0] + 2000, far[1] + 200], [far[0], far[1] + 200]], z: 2400, h: 2700, auto: false };
const m2 = C.build(files, {}, { manualOver: [v] });
const mine = m2.over.find(q => q.id === 'vtest');
ok(mine && mine.loop === null, 'помещение не назначено: ' + (mine && mine.loop));
ok(C.validate(m2).some(i => i.code === 'over-noroom'), 'проверка модели предупреждает об элементе вне помещений');

console.log('стенной ригель: объём от пола до своей высоты');
const l = rooms.find(q => q.closed), w = m.walls.find(q => q.loop === l.id), u = C.wallU(w), inn = [-w.out[0], -w.out[1]];
const a = C.wallAt(w, 300, 0), b = C.wallAt(w, 1100, 0);
const pts = [a, b, [b[0] + inn[0] * 400, b[1] + inn[1] * 400], [a[0] + inn[0] * 400, a[1] + inn[1] * 400]];
m.over.push({ id: 'wb1', kind: 'wall', name: 'Ригель стенный', pts, z: 2500, h: l.h, loop: l.id, auto: false });
const sol = C.solids(m, {}).filter(q => q.tag === 'wb1');
const zs = sol.flatMap(q => q.p.map(p => p[2]));
ok(sol.length >= 5, 'грани стенного ригеля построены: ' + sol.length);
ok(Math.min(...zs) === 0 && Math.max(...zs) === 2500, `объём от пола до высоты: ${Math.min(...zs)}…${Math.max(...zs)}`);
ok(sol.every(q => q.col === 'beam'), 'цвет ригеля, а не подиума');

console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсё пройдено.');
process.exit(bad ? 1 : 0);
