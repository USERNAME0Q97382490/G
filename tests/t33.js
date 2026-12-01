/* © 2026 David Sichynava Все права защищены. */
/* кромка ригеля и откос проёма больше не становятся стеной; ригель рисуется по габариту */
const path = require('path'), fs = require('fs');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };

const f = C.makeFile('01_Комната.dxf', fs.readFileSync(path.join(__dirname, 'fixtures', 'beam_ring.dxf'), 'utf8'));
C.assemble([f]);
const m = C.build([f], {});
const l = m.loops[0], deg = w => Math.min(C.angDiff(w.ang, m.phi), C.angDiff(w.ang, m.phi + Math.PI / 2)) * 180 / Math.PI;

console.log('контур с ригелем по двум стенам');
ok(m.walls.length === 6, 'шесть стен, а не «стена в стене»: ' + m.walls.length);
ok(l.closed, 'контур замкнулся');
ok(Math.abs(l.area - 13.53) < 0.05, 'площадь 13,53 м² (4700×2890 минус уступ 220×220): ' + l.area.toFixed(2));
ok(m.walls.every(w => deg(w) < 0.5), 'все стены по осям, наклонной стены нет: макс ' + Math.max(...m.walls.map(deg)).toFixed(2) + '°');
ok(!m.walls.some(w => C.wallLen(w) < 150), 'коротких обрывков в стенах нет');
ok(m.report.some(r => /обрывков у проёмов/.test(r.t)), 'в отчёте сказано про обрывки у проёмов');
ok(m.report.some(r => /кромок ригеля/.test(r.t)), 'в отчёте сказано про кромки ригеля');

console.log('ригель по габариту');
const beam = m.over.find(v => v.kind === 'beam');
ok(!!beam, 'замкнутый прямоугольник распознан как ригель');
const side = (a, b) => Math.round(C.dist(beam.pts[a], beam.pts[b]));
ok(side(0, 1) === side(3, 2) && side(1, 2) === side(0, 3), `габарит — прямоугольник: ${side(0, 1)}×${side(1, 2)} и ${side(3, 2)}×${side(0, 3)}`);
const bang = Math.atan2(beam.pts[1][1] - beam.pts[0][1], beam.pts[1][0] - beam.pts[0][0]);
ok(C.angDiff(bang, m.phi) * 180 / Math.PI < 0.1, 'ригель довёрнут к осям объекта');
ok(Math.abs(side(0, 1) - 2601) < 6 && Math.abs(side(1, 2) - 78) < 6, `размер по замеру: ${side(0, 1)}×${side(1, 2)}`);

console.log('габаритный прямоугольник сам по себе');
const r = C.rectHull([[0, 0], [1000, 40], [990, 300], [-10, 260]], 0);
ok(r.length === 4 && Math.abs(C.dist(r[0], r[1]) - 1010) < 2 && Math.abs(C.dist(r[1], r[2]) - 300) < 2, 'габарит скошенного контура: ' + JSON.stringify(r));
ok(Math.abs(r[0][1] - r[1][1]) < 1, 'с доворотом к оси 0° стороны горизонтальны');

console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсё пройдено.');
process.exit(bad ? 1 : 0);
