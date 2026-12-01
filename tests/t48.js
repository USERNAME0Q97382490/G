/* © 2026 David Sichynava Все права защищены. */
/* Ложный ригель: верх дверного короба без двери не должен становиться ригелем,
   а должен давать проём от пола до низа короба. */
const C = require('../build/public/js/core.js'), fs = require('fs'), path = require('path');
const f = C.makeFile('h.dxf', fs.readFileSync(path.join(__dirname, 'fixtures', 'door_head.dxf'), 'latin1'));
const m = C.build([f], {});
const bad = [];
if (m.over.length) bad.push(`ригель остался: ${m.over.map(v => v.kind).join(',')}`);
if (m.openings.length !== 1) bad.push(`проёмов ${m.openings.length}, ждали 1`);
const o = m.openings[0];
if (o) {
  if (o.kind !== 'passage') bad.push(`вид проёма ${o.kind}, ждали passage`);
  if (Math.abs((o.s1 - o.s0) - 1000) > 60) bad.push(`ширина ${Math.round(o.s1 - o.s0)}, ждали 1000`);
  if (Math.abs(o.h - 2780) > 30) bad.push(`высота ${Math.round(o.h)}, ждали 2780`);
  if (Math.round(o.bottom) !== 0) bad.push(`низ ${Math.round(o.bottom)}, ждали 0`);
}
if (!m.report.some(r => /ригель убран/.test(r.t))) bad.push('в отчёте нет пояснения про убранный ригель');
/* настоящий ригель над проходом (отдельный фикстур) трогать нельзя */
const f2 = C.makeFile('b.dxf', fs.readFileSync(path.join(__dirname, 'fixtures', 'beam_pass.dxf'), 'latin1'));
const m2 = C.build([f2], {});
if (!m2.over.some(v => v.kind === 'beam')) bad.push('настоящий ригель над проходом пропал');
console.log(bad.length ? 't48: ' + bad.join('; ') : 't48: всё верно');
process.exit(bad.length ? 1 : 0);
