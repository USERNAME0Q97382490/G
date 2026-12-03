/* © 2026 David Sichynava Все права защищены. */
/* Единицы отображения (этап 0, правило 6): показ и разбор, внутри всегда мм. */
const assert = require('node:assert/strict');
const C = require('../build/public/js/core.js');
const f = C.fmtLen, p = C.parseLen;

/* показ */
assert.equal(f(2980, 'mm'), '2980');
assert.equal(f(2980.4, 'mm'), '2980');
assert.equal(f(2985, 'cm'), '298,5');
assert.equal(f(2980, 'cm'), '298');
assert.equal(f(2980, 'm'), '2,98');
assert.equal(f(2980, 'm', { sep: '.' }), '2.98');
assert.equal(f(2980, 'm', { suffix: true }), '2,98 м');
assert.equal(f(2980, 'mm', { suffix: true, lang: 'en' }), '2980 mm');
assert.equal(f(2980, 'mm', { suffix: true, lang: 'ka' }), '2980 მმ');
assert.equal(f(254, 'in'), '10');
assert.equal(f(254, 'in', { suffix: true }), '10″');
assert.equal(f(304.8 * 3, 'ft'), '3');
assert.equal(f(914.4 * 2, 'yd'), '2');
assert.equal(f(1612.9, 'ftin'), '5′ 3 1/2″');            /* 63,5″ */
assert.equal(f(1524, 'ftin'), '5′ 0″');
assert.equal(f(1828.4, 'ftin'), '6′ 0″');                /* 71,98″ округляется до 72″ */
assert.equal(f(1612.9, 'infrac'), '63 1/2″');
assert.equal(f(12.7, 'infrac'), '1/2″');
assert.equal(f(3.175, 'infrac'), '1/8″');
assert.equal(f(1600, 'infrac', { frac: 8 }), '63″');
assert.equal(f(-500, 'cm'), '−50');
assert.equal(f(-0.3, 'mm'), '0');                        /* без «−0» */
assert.equal(f(NaN, 'mm'), '—');
assert.throws(() => f(1, 'парсек'));

/* разбор */
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);
near(p('1250'), 1250);
near(p('1250', 'cm'), 12500);
near(p('1,25 м'), 1250);
near(p('125 см'), 1250);
near(p('125cm'), 1250);
near(p('1250 мм'), 1250);
near(p('5\' 3 1/2"'), 1612.9);
near(p('5′3″'), 1600.2);
near(p('2 ft'), 609.6);
near(p('63 1/2″'), 1612.9);
near(p('1/2"'), 12.7);
near(p('-5\' 3"'), -1600.2);
near(p('−1,5 м'), -1500);
near(p('3 yd'), 2743.2);
assert.ok(Number.isNaN(p('много')));
assert.ok(Number.isNaN(p('')));
assert.ok(Number.isNaN(p(null)));

/* туда и обратно */
for (const mm of [1, 37, 845, 2980, 4567.5])
  for (const u of ['mm', 'cm', 'm']) near(Math.round(p(f(mm, u, { sep: ',', dec: 4 }), u) * 10) / 10, Math.round(mm * 10) / 10);
for (const mm of [100, 1612.9, 2980]) assert.ok(Math.abs(p(f(mm, 'ftin')) - mm) <= 25.4 / 32 + 1e-6);

near(C.convertLen(2980, 'm'), 2.98);
near(C.convertLen(1612.9, 'ftin'), 63.5);
console.log('t50 единицы: ок');
