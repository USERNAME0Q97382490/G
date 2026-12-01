/* © 2026 David Sichynava Все права защищены. */
/* ригель над проходом: под ригелем не должно быть стены; удлинение стены; распознавание ригеля по уровням */
const path = require('path'), fs = require('fs');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };

console.log('ригель над сквозным проходом');
const f = C.makeFile('01_Кухня.dxf', fs.readFileSync(path.join(__dirname, 'fixtures', 'beam_pass.dxf'), 'utf8'));
C.assemble([f]);
const m = C.build([f], {});
const beams = m.over.filter(v => v.kind === 'beam');
ok(beams.length === 1, 'ригель распознан: ' + beams.length);
ok(beams[0] && beams[0].z === 2650, 'низ ригеля 2650: ' + beams[0]?.z);
const pass = m.openings.filter(o => o.kind === 'passage');
ok(pass.length === 1, 'под ригелем сквозной проход: ' + JSON.stringify(m.openings.map(o => o.kind)));
ok(pass[0] && pass[0].bottom === 0 && pass[0].h === 2650, 'проход от пола до низа ригеля: ' + pass[0]?.bottom + '…' + pass[0]?.h);
ok(!m.openings.some(o => o.kind === 'door'), 'двери «по умолчанию 2100» под ригелем больше нет');
/* в 3D под проходом не должно быть ни одной грани стены */
const sol = C.solids(m, {});
if (!pass[0]) { console.log('  ✗ прохода нет — проверки 3D пропущены'); bad++; }
const w = pass[0] && m.walls.find(q => q.id === pass[0].wall);
const u = w && C.wallU(w), base = w && C.dot(u, w.a);
const inPass = q => { if (!w) return false; const c = q.p.reduce((a0, p0) => [a0[0] + p0[0] / q.p.length, a0[1] + p0[1] / q.p.length], [0, 0]); const s0 = C.dot(u, c) - base; return s0 > pass[0].s0 + 120 && s0 < pass[0].s1 - 120; };
const below = !w ? [] : sol.filter(q => q.col === 'wall' && q.p.every(p0 => p0[2] <= 2600) && q.p.some(p0 => p0[2] < 2400) && inPass(q));
ok(below.length === 0, 'в 3D под проходом нет граней стены: ' + below.length);
ok(sol.some(q => q.col === 'beam'), 'сам ригель в 3D есть');

console.log('уровни при поиске ригелей не слипаются');
/* линия пола в том же углу, что и кромка ригеля, не должна «утопить» контур ригеля */
ok(m.over.length >= 1, 'контур ригеля не потерян из-за линии пола рядом');

console.log('удлинение стены');
const g = C.demoFiles().map(q => C.makeFile(q.name, q.text)); C.assemble(g);
const m2 = C.build(g, {});
const l2 = m2.loops.find(q => q.kind === 'room' && q.closed), w2 = m2.walls.find(q => q.loop === l2.id);
const L0 = Math.round(C.wallLen(w2)), A0 = l2.area;
ok(C.extendWall(m2, w2.id, 1, 300) === null, 'конец стены удлиняется без ошибки');
ok(Math.round(C.wallLen(w2)) === L0 + 300, `длина ${L0} → ${Math.round(C.wallLen(w2))}`);
ok(l2.area > A0, 'площадь помещения пересчитана: ' + A0.toFixed(2) + ' → ' + l2.area.toFixed(2));
C.extendWall(m2, w2.id, 1, -300);
ok(Math.round(C.wallLen(w2)) === L0 && Math.abs(l2.area - A0) < 1e-6, 'отрицательное значение возвращает как было');
ok(C.extendWall(m2, w2.id, 0, 200) === null && Math.round(C.wallLen(w2)) === L0 + 200, 'начало стены тоже двигается');

console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсё пройдено.');
process.exit(bad ? 1 : 0);
