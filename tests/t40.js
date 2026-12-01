/* © 2026 David Sichynava Все права защищены. */
/* Проёмы, которых не бывает: ширина и высота двери, открытая сторона помещения. */
const fs = require('fs'), path = require('path');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ok  ' : '  FAIL ') + t); if (!c) bad++; };

/* синтетический замер: комната 4000×3000, высота 2700.
   openSide=true — у дальней стены нет линии потолка и пол снят почти во всю стену (открытая сторона). */
function room(opts) {
  const W = 4000, D = 3000, H = 2700, L = [];
  const ln = (a, b) => L.push(['0', 'LINE', '8', 'ЗАМЕР', '10', a[0].toFixed(1), '20', a[1].toFixed(1), '30', a[2].toFixed(1),
    '11', b[0].toFixed(1), '21', b[1].toFixed(1), '31', b[2].toFixed(1)].join('\n'));
  const c = [[0, 0], [W, 0], [W, D], [0, D]];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    ln([a[0], a[1], 0], [b[0], b[1], 0]);                                  // пол по всем стенам
    if (!(opts.openSide && i === 2)) ln([a[0], a[1], H], [b[0], b[1], H]);  // потолок, кроме открытой стороны
  }
  for (const p of c) ln([p[0], p[1], 0], [p[0], p[1], H]);
  if (opts.door) {                                                          // проём на нижней стене: откосы до пола + перемычка
    const [s0, s1, h] = opts.door;
    ln([s0, 0, 0], [s0, 0, h]); ln([s1, 0, 0], [s1, 0, h]); ln([s0, 0, h], [s1, 0, h]);
  }
  if (opts.openSide) { ln([W - 200, D, 0], [200, D, 2500 * 0]); ln([W - 200, D, 0], [W - 200, D, 2500]); ln([200, D, 0], [200, D, 2500]); ln([200, D, 2500], [W - 200, D, 2500]); }
  return '999\n© 2026 David Sichynava Все права защищены.\n0\nSECTION\n2\nENTITIES\n' + L.join('\n') + '\n0\nENDSEC\n0\nEOF\n';
}
const build = o => { const f = C.makeFile('t.dxf', room(o)); return C.build([f], {}); };
const ops = m => m.openings.map(o => ({ k: o.kind, w: Math.round(o.s1 - o.s0), h: Math.round(o.h), sub: o.sub }));

let m = build({ door: [1200, 2100, 2100] });                     // обычная дверь 900×2100
let d = ops(m).find(o => o.w > 700 && o.w < 1100);
ok(d && d.k === 'door' && !d.sub, `обычная дверь ${d ? d.w + '×' + d.h : 'не найдена'} осталась дверью`);

m = build({ door: [800, 2600, 2100] });                          // 1800 мм — двустворчатая
d = ops(m).find(o => o.w > 1600 && o.w < 2000);
ok(d && d.k === 'door' && /двустворчатая/i.test(d.sub || ''), `проём ${d ? d.w : '?'} мм — двустворчатая дверь, а не одностворчатая`);

m = build({ door: [400, 3200, 2100] });                          // 2800 мм — шире двери не бывает
d = ops(m).find(o => o.w > 2600);
ok(d && d.k === 'passage', `проём ${d ? d.w : '?'} мм стал проходом (дверью быть не может)`);
ok(m.report.some(r => /дверью быть не может/.test(r.t)), 'в отчёте сказано, почему это не дверь');

m = build({ door: [1500, 1900, 2100] });                         // 400 мм — уже двери не бывает
ok(!ops(m).some(o => o.w < 550 && o.k === 'door'), 'узкий проём 400 мм дверью не стал');

m = build({ openSide: true });                                   // открытая сторона помещения
ok(!m.openings.length, `открытая сторона не стала проёмом (проёмов ${m.openings.length})`);
ok(m.report.some(r => /открытая сторона помещения/.test(r.t)), 'в отчёте сказано про открытую сторону');

/* ручной проём правила не трогают: замерщик на объекте видит лучше */
m = build({ door: [1200, 2100, 2100] });
const w = m.walls[0];
m.openings.push({ id: 'manual', wall: w.id, kind: 'door', s0: 0, s1: 3000, bottom: 0, h: 2900, auto: false });
const before = m.openings.length;
C.build([C.makeFile('t.dxf', room({ door: [1200, 2100, 2100] }))], { openings: m.openings });
ok(before === m.openings.length, 'ручной проём не выброшен проверкой');

console.log(bad ? `t40: ошибок ${bad}` : 't40: всё верно');
process.exit(bad ? 1 : 0);
