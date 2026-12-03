/* © 2026 David Sichynava Все права защищены. */
/* Источник и точность размера (этап 0, правила 2 и 3): скан не выдаётся за мебельный обмер. */
const assert = require('node:assert/strict');
const C = require('../build/public/js/core.js');

const dev = C.mkDim(3060, 'device', { at: 2 });
const scan = C.mkDim(3000, 'scan', { at: 1 });
const tape = C.mkDim(3062, 'tape');
assert.equal(dev.acc, 1);
assert.equal(scan.acc, 50);
assert.throws(() => C.mkDim(1, 'на глаз'));
assert.equal(C.mkDim(1000, 'underlay', { acc: 12 }).acc, 12);   /* подложка с измеренным масштабом */

/* сверка: прибор главнее скана; расхождение 60 мм больше 1 + 50 — конфликт */
let r = C.reconcile(scan, dev);
assert.equal(r.best, dev);
assert.equal(r.delta, 60);
assert.equal(r.conflict, true);
r = C.reconcile(dev, tape);
assert.equal(r.best, dev);
assert.equal(r.conflict, false);                                 /* 2 мм ≤ 1 + 3 */
r = C.reconcile(C.mkDim(1000, 'sketch'), dev);                   /* рисунок с прибором не спорит */
assert.equal(r.best, dev);
assert.equal(r.conflict, false);
r = C.reconcile(C.mkDim(10, 'device', { at: 1 }), C.mkDim(11, 'device', { at: 5 }));
assert.equal(r.best.v, 11);                                      /* при равной точности — свежее */

/* уровень листа — по самому неточному размеру */
assert.equal(C.levelOf([dev, tape, C.mkDim(5, 'photo')]).id, 'furniture');
assert.equal(C.levelOf([dev, scan]).id, 'design');               /* один размер со скана — уже не мебельный */
assert.equal(C.levelOf([dev, C.mkDim(1, 'sketch')]).id, 'draft');
assert.equal(C.levelOf([]).id, 'furniture');

/* что уточнить прибором для мебельного уровня */
assert.deepEqual(C.needsDevice([dev, scan, tape], 'furniture'), [scan]);
assert.deepEqual(C.needsDevice([dev, scan], 'design'), []);
assert.throws(() => C.needsDevice([dev], 'космос'));

/* подписи на листе */
const fmt = v => C.fmtLen(v, 'mm');
assert.equal(C.dimLabel(dev, fmt), '3060');
assert.equal(C.dimLabel(scan, fmt), '3000 ±50 (скан)');
assert.equal(C.dimLabel(C.mkDim(1200, 'sketch'), fmt), '1200 (рисунок)');
console.log('t51 источник и точность: ок');
