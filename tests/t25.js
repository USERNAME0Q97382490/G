/* © 2026 David Sichynava Все права защищены. */
/* сборка помещений: результат не зависит от порядка файлов; метки — не коммуникации */
const path = require('path');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };

const mk = () => C.demoFiles().map(f => C.makeFile(f.name, f.text));
const centers = files => {
  const o = {};
  for (const f of files) { const w = C.worldLines(f); let x = 0, y = 0; for (const l of w) { x += (l[0] + l[3]) / 2 / w.length; y += (l[1] + l[4]) / 2 / w.length; } o[f.name] = [Math.round(x), Math.round(y)]; }
  return o;
};
const base = mk(); C.assemble(base); const ref = centers(base);
console.log('порядок файлов не влияет на сборку');
const perms = [[0, 2, 1, 3], [0, 3, 2, 1], [0, 2, 3, 1], [0, 1, 3, 2], [0, 3, 1, 2]];
for (const pm of perms) {
  const f = mk(), g = pm.map(i => f[i]); C.assemble(g);
  const c = centers(g);
  const same = Object.keys(ref).every(k => Math.abs(ref[k][0] - c[k][0]) <= 1 && Math.abs(ref[k][1] - c[k][1]) <= 1);
  ok(same, 'порядок [' + pm + ']: ' + (same ? 'положение то же' : JSON.stringify(c) + ' вместо ' + JSON.stringify(ref)));
}
console.log('все помещения связаны и связки надёжны');
ok(base.every(f => f.placed), 'все 4 помещения встали на место');
ok(base.every(f => !f.tieWeak), 'ненадёжных связок нет');
ok(base.slice(1).every(f => f.tieTo), 'у каждого помещения есть опорное');

console.log('крестик Leica — метка, а не коммуникация');
const m = C.build(base, {});
ok(m.marks.length >= 2, 'метки найдены: ' + m.marks.length);
ok(m.comms.length >= 10, 'коммуникации по контурам найдены: ' + m.comms.length);
ok(!m.comms.some(c => c.shape === 'точка'), 'ни одна коммуникация не сделана из точки');
ok(!m.comms.some(c => /Вывод из пола/.test(c.type)), 'нет ложных «выводов из пола»');
ok(m.marks.every(k => k.p && k.z != null && k.level), 'у меток есть координаты, высота и уровень');

console.log('неоднозначная связка помечается');
/* два одинаковых набора точек: помещение может встать в два места — связка ненадёжна */
const tri = (ox, oy) => [[ox, oy, 0], [ox + 1200, oy, 500], [ox + 300, oy + 900, 1000]];
const A = { id: 'a', name: 'A', pts: tri(0, 0).concat(tri(5000, 0)), xf: { ang: 0, dx: 0, dy: 0, dz: 0 }, raw: [[0, 0, 0, 1, 1, 0]], manual: false };
const B = { id: 'b', name: 'B', pts: tri(0, 0), xf: { ang: 0, dx: 0, dy: 0, dz: 0 }, raw: [[0, 0, 0, 1, 1, 0]], manual: false };
C.assemble([A, B]);
ok(B.placed && B.tieWeak, 'два одинаковых набора точек → связка помечена ненадёжной');

console.log('опорным становится помещение с лучшей связкой, а не первое подходящее');
/* C совпадает с A по 3 точкам с погрешностью 8 мм и с B — по 5 точкам точно */
const P5 = [[0, 0, 0], [1500, 100, 400], [400, 1800, 900], [2100, 1600, 1500], [900, 900, 2000]];
const rot = (p, a, dx, dy) => [Math.cos(a) * p[0] - Math.sin(a) * p[1] + dx, Math.sin(a) * p[0] + Math.cos(a) * p[1] + dy, p[2]];
const F = (id, pts) => ({ id, name: id, pts, xf: { ang: 0, dx: 0, dy: 0, dz: 0 }, raw: [[0, 0, 0, 1, 1, 0]], manual: false });
const nz = [[8, 0, 0], [0, -8, 0], [6, 5, 0]];
const fA = F('A2', P5.slice(0, 3).map((p, i) => rot([p[0] + nz[i][0], p[1] + nz[i][1], p[2]], 0.4, 9000, 200)));
const fB = F('B2', P5.map(p => rot(p, -0.9, -4000, 7000)));
const fC = F('C2', P5.map(p => [...p]));
C.assemble([fA, fB, fC]);
ok(fC.placed && fC.tieTo === 'B2', 'выбрана связка по 5 точкам (B2), а не первая по 3 точкам: ' + fC.tieTo);
ok(/расхождение 0\./.test(fC.info), 'расхождение связки меньше миллиметра: ' + fC.info);

console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсё пройдено.');
process.exit(bad ? 1 : 0);
