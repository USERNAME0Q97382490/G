/* © 2026 David Sichynava Все права защищены. */
'use strict';
/* ==========================================================================
   ИНТЕРФЕЙС v11. Один рисовальщик для экрана (canvas), листа (SVG) и DXF.
   ========================================================================== */
const C = CORE, $ = id => document.getElementById(id), num = id => parseFloat($(id).value) || 0;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const S = {
  files: [], model: null, cfg: { ...C.DEF }, tool: 'select', tab: 'plan', sel: null, hover: null,
  view: { cx: 0, cy: 0, k: 0.1 }, v3: { yaw: 0.7, pitch: 0.62, zoom: 1, px: 0, py: 0 }, elev: null,
  undo: [], redo: [], checked: new Set(), multi: new Set(), dirty: false
};
const cv = $('cv'); let ctx = cv.getContext('2d');
/* буквы точек по окончаниям стен — всегда латиница, на любом языке листа: так план читают и в Грузии,
   и за рубежом, и в Базисе. I и O пропущены, чтобы не путать с 1 и 0 (как в осях по чертёжным нормам). */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const letter = i => ABC[i % ABC.length] + (i >= ABC.length ? Math.floor(i / ABC.length) : '');
/* цвет: #rrggbb → число для DXF (код 420) и затемнение для обводки окрашенного элемента */
const rgbInt = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); return m ? parseInt(m[1], 16) : null; };
const dark = (c, f = 0.62) => { const n = rgbInt(c); if (n == null) return c; const q = v => Math.round(v * f); return '#' + [q(n >> 16 & 255), q(n >> 8 & 255), q(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); };
const rnd = v => { const r = +$('vRound').value || 1; return Math.round(v / r) * r; };
const W = id => S.model?.walls.find(w => w.id === id), Lp = id => S.model?.loops.find(l => l.id === id);
const loopOf = w => Lp(w.loop);
/* элемент модели по id — любого вида: стена, проём, коммуникация, элемент над головой, мебель */
function elById(id) {
  const M = S.model; if (!M || !id) return null;
  return M.walls.find(w => w.id === id) || (M.openings || []).find(o => o.id === id) || (M.comms || []).find(c => c.id === id)
    || (M.over || []).find(v => v.id === id) || (M.furn || []).find(v => v.id === id) || null;
}
/* строка состояния переводится по тому же словарю, что и остальной интерфейс: сначала ищем
   строку целиком, затем — с числами, заменёнными на «#» (так одна запись словаря покрывает
   «Стен: 4» и «Стен: 12»). Чего в словаре нет — остаётся как есть, по-русски. */
const status = (t, warn) => { $('status').textContent = typeof trStatus === 'function' ? trStatus(String(t ?? '')) : t; $('status').style.color = warn ? 'var(--warn)' : ''; };
