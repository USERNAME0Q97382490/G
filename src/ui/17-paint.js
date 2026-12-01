/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- окраска элементов
   Цвет хранится в самом элементе (поле col, «#rrggbb»): стены, проёмы, коммуникации,
   элементы над головой и мебель. Он виден на плане, в развёртке и в 3D и уходит в выгрузку:
   в DXF — истинным цветом (код 420), в OBJ — отдельным материалом в .mtl.
   Шесть цветов на панели внизу слева + своя палитра; клавиши 1…6, 0 — снять цвет. */
const PALETTE = ['#1c1c1c', '#17a05c', '#ef8a17', '#2563eb', '#e02b2b', '#ef3cbf'];
/* что сейчас выбрано: пачка стен, один элемент любого вида или все стены помещения */
function selObjects() {
  const M = S.model; if (!M) return [];
  if (S.multi.size) return [...S.multi].map(W).filter(Boolean);
  const s = S.sel; if (!s) return [];
  if (s.type === 'wall') return [W(s.id)].filter(Boolean);
  if (s.type === 'open') return (M.openings || []).filter(o => o.id === s.id);
  if (s.type === 'comm') return (M.comms || []).filter(c => c.id === s.id);
  if (s.type === 'over') return (M.over || []).filter(v => v.id === s.id);
  if (s.type === 'furn') return (M.furn || []).filter(v => v.id === s.id);
  if (s.type === 'loop') { const l = Lp(s.id); return l ? l.walls.map(W).filter(Boolean) : []; }
  return [];
}
function paintSel(col) {
  const list = selObjects();
  if (!list.length) return status('Сначала выберите, что красить: стену, проём, коммуникацию, ригель или мебель. Выбранное помещение красит все свои стены.', true);
  push();
  for (const o of list) { if (col) o.col = col; else delete o.col; }
  changed();
  status(col ? `Окрашено элементов: ${list.length}. Цвет уйдёт в DXF и OBJ.` : `Цвет снят: ${list.length}.`);
}
/* кнопки палитры */
(() => {
  const box = $('pal'); if (!box) return;
  box.querySelectorAll('button[data-c]').forEach(b => {
    const col = PALETTE[+b.dataset.c - 1];
    b.style.background = col; b.title = `Покрасить выбранное (клавиша ${b.dataset.c})`;
    b.onclick = () => paintSel(col);
  });
  $('palAny').oninput = e => paintSel(e.target.value);
  $('palOff').onclick = () => paintSel(null);
})();
window.addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!S.model || !selObjects().length) return;
  if (e.key >= '1' && e.key <= '6') { e.preventDefault(); paintSel(PALETTE[+e.key - 1]); }
  else if (e.key === '0') { e.preventDefault(); paintSel(null); }
});
