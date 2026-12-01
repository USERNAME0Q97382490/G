/* © 2026 David Sichynava Все права защищены. */
/* Лучи прибора («паутина» от станции к точкам) не попадают ни в модель, ни в выгрузку. */
const fs = require('fs'), path = require('path');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
const fx = p => C.makeFile(p, fs.readFileSync(path.join(__dirname, 'fixtures', p), 'latin1'));
let bad = 0;
const ok = (c, t) => { console.log((c ? '  ok  ' : '  FAIL ') + t); if (!c) bad++; };

const f = fx('rays_web.dxf');
ok(f.rays.length === 12, `лучей найдено 12 (получено ${f.rays.length})`);
ok(C.worldLines(f).length === f.raw.length - 12, 'worldLines без лучей');
ok(C.worldLines(f, true).length === f.raw.length, 'worldLines с лучами — по запросу');

const m = C.build([f], {});
ok(m.walls.length === 4, `стен 4 (получено ${m.walls.length})`);
ok(m.report.some(r => /Лучей прибора/.test(r.t)), 'отчёт сообщает об отброшенных лучах');

// с включёнными лучами геометрия помещения не должна рассыпаться, но линии остаются в замере
const g = fx('rays_web.dxf'); g.keepRays = true;
ok(C.worldLines(g).length === g.raw.length, 'keepRays возвращает лучи в замер');
ok(!C.build([g], {}).report.some(r => /Лучей прибора/.test(r.t)), 'при keepRays строки отчёта нет');

// на обычных замерах детектор молчит
for (const n of ['two_rooms.dxf', 'niche.dxf', 'big.dxf', 'beam_ring.dxf', 'beam_pass.dxf']) {
  const q = fx(n);
  ok(q.rays.length === 0, `${n}: ложных лучей нет (найдено ${q.rays.length})`);
}
console.log(bad ? `t35: ошибок ${bad}` : 't35: всё верно');
process.exit(bad ? 1 : 0);
