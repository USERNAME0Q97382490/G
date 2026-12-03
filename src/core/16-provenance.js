/* © 2026 David Sichynava Все права защищены. */
/* ==========================================================================
   ИСТОЧНИК И ТОЧНОСТЬ РАЗМЕРА (правила 2 и 3).
   У каждого размера есть источник и точность: прибор ±1 мм, скан ±5 см, рулетка, фото замерщика,
   подложка, рисунок, распознавание. Лист обязан показывать, какой уровень замера он может заявить:
   скан никогда не выдаётся за мебельный обмер. Для экспресс- и дизайнерского замера (в сантиметрах)
   скан допустим (решение заказчика 1 декабря 2026).
   ========================================================================== */
const SOURCES = {
  device: { acc: 1, name: 'прибор' },            /* лазерный дальномер, одно измерение */
  p2p: { acc: 2, name: 'Leica P2P' },            /* DXF DISTO + DST 360 — уточнить по паспорту */
  tape: { acc: 3, name: 'рулетка' },
  photo: { acc: 5, name: 'фото замерщика' },     /* размер, подписанный на фото (ImageMeter) */
  underlay: { acc: 30, name: 'подложка' },       /* обводка по картинке; точнее — по масштабу двух точек */
  scan: { acc: 50, name: 'скан' },               /* RoomPlan, ARCore: ±5 см */
  sketch: { acc: null, name: 'рисунок' },        /* пропорции без измерения */
  recog: { acc: null, name: 'распознавание' }    /* предложение модели — не размер */
};
const LEVELS = [
  { id: 'furniture', max: 5, name: 'мебельный замер (мм)' },
  { id: 'design', max: 50, name: 'дизайнерский и экспресс-замер (см)' },
  { id: 'draft', max: Infinity, name: 'черновик' }
];

/* размер: v — мм; o.acc — своя точность (например, подложка с измеренным масштабом), o.at, o.by, o.note */
function mkDim(v, src, o = {}) {
  const s = SOURCES[src]; if (!s) throw new Error('неизвестный источник размера: ' + src);
  return { v, src, acc: o.acc !== undefined ? o.acc : s.acc, at: o.at ?? null, by: o.by ?? null, note: o.note ?? '' };
}
const accOf = d => (d && Number.isFinite(d.acc) ? d.acc : Infinity);

/* два измерения одного и того же: какое брать и расходятся ли они больше, чем позволяют их точности */
function reconcile(a, b) {
  const best = accOf(a) < accOf(b) ? a : accOf(b) < accOf(a) ? b : ((b.at || 0) > (a.at || 0) ? b : a);
  const delta = Math.abs(a.v - b.v), tol = accOf(a) + accOf(b);
  return { best, delta, conflict: Number.isFinite(tol) && delta > tol };
}

/* какой уровень замера лист может заявить: по самому неточному размеру */
function levelOf(dims) {
  const worst = dims.reduce((m, d) => Math.max(m, accOf(d)), 0);
  return LEVELS.find(l => worst <= l.max) || LEVELS[LEVELS.length - 1];
}

/* размеры, которые надо уточнить прибором, чтобы заявить уровень levelId */
function needsDevice(dims, levelId = 'furniture') {
  const lvl = LEVELS.find(l => l.id === levelId); if (!lvl) throw new Error('неизвестный уровень: ' + levelId);
  return dims.filter(d => accOf(d) > lvl.max);
}

/* подпись на листе: прибор и рулетка — просто число, остальное — с точностью и источником */
function dimLabel(d, fmt = v => String(Math.round(v))) {
  if (accOf(d) <= 5) return fmt(d.v);
  const s = SOURCES[d.src];
  return fmt(d.v) + (Number.isFinite(d.acc) ? ' ±' + d.acc : '') + ' (' + s.name + ')';
}
