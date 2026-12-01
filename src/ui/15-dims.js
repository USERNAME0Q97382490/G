/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- свои размеры (синие линии с числом в мм)
   Три клика: точка A → точка B (привязка к концам линий замера, углам стен, стенам) → сторона и вынос размерной линии.
   Число по умолчанию — измеренное расстояние; его можно заменить своим (в свойствах размера). Esc — сброс. */
const DM = { pts: [], hover: null };
function dimSnap(p) { const h = obSnap(p); return h.type === 'pt' ? h.p : (h.type === 'line' || h.type === 'wall') ? C.segProj(p, h.a, h.b).q : p; }
function dimNormal(a, b, p) { const L = C.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]]; return { u, n, t: C.dot(n, [p[0] - a[0], p[1] - a[1]]) }; }
function dimClick(p) {
  const q = dimSnap(p);
  if (DM.pts.length < 2) { DM.pts.push([Math.round(q[0]), Math.round(q[1])]); if (DM.pts.length === 2 && C.dist(DM.pts[0], DM.pts[1]) < 20) { DM.pts.pop(); return status('Точки совпадают — выберите другую.', true); } status(DM.pts.length === 1 ? 'Первая точка. Теперь вторая.' : 'Теперь кликните сторону, куда вынести размерную линию.'); render(); return; }
  const [a, b] = DM.pts, d = dimNormal(a, b, p), off = Math.abs(d.t) < 30 ? 300 * (d.t < 0 ? -1 : 1) : Math.round(d.t), M = S.model;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = C.roomAt(M, mid, 3000);
  push(); const v = { id: C.uid('d'), a, b, off, txt: null, loop: l?.id ?? null }; (M.dims ||= []).push(v); DM.pts = []; S.sel = { type: 'dim', id: v.id }; changed();
  status(`Размер ${rnd(C.dist(a, b))} мм нанесён. Число можно заменить своим в свойствах справа. Следующий — тремя кликами, Esc — закончить.`);
}
function dimText(d) { return String(d.txt != null && d.txt !== '' ? rnd(+d.txt) : rnd(C.dist(d.a, d.b))); }
function drawCustomDims(P, o, pl) {
  const M = S.model, fs = o.fs || 11;
  for (const d of M.dims || []) {
    if (o.loop && d.loop !== o.loop) continue;
    const L = C.dist(d.a, d.b); if (L < 1) continue; const n = [-(d.b[1] - d.a[1]) / L, (d.b[0] - d.a[0]) / L], sg = d.off < 0 ? -1 : 1;
    dimLine(P, d.a, d.b, [n[0] * sg, n[1] * sg], Math.abs(d.off), dimText(d), pl, fs, 'РАЗМЕРЫ');
  }
}
function dimPreview(P) {
  if (S.tool !== 'dim') return; const st = { col: '#ef7a12', w: 2 };
  for (const q of DM.pts) P.circle(q, 6, st);
  if (DM.pts.length === 1 && DM.hover) P.line(DM.pts[0], DM.hover, { col: '#ef7a12', w: 1.5, dash: [6, 4] });
  if (DM.pts.length === 2 && DM.hover) { const [a, b] = DM.pts, d = dimNormal(a, b, DM.hover), t = d.t, A = [a[0] + d.n[0] * t, a[1] + d.n[1] * t], B = [b[0] + d.n[0] * t, b[1] + d.n[1] * t]; P.line(a, b, { col: '#ef7a12', w: 1.5, dash: [6, 4] }); P.line(a, A, st); P.line(b, B, st); P.line(A, B, st); }
}
function pickDim(p) {
  for (const d of S.model.dims || []) {
    const L = C.dist(d.a, d.b) || 1, n = [-(d.b[1] - d.a[1]) / L, (d.b[0] - d.a[0]) / L], A = [d.a[0] + n[0] * d.off, d.a[1] + n[1] * d.off], B = [d.b[0] + n[0] * d.off, d.b[1] + n[1] * d.off];
    if (C.segProj(p, A, B).d * S.view.k < 8) return { type: 'dim', id: d.id };
  }
  return null;
}
function dimInspector(el, d) {
  const M = S.model, L = C.dist(d.a, d.b);
  el.innerHTML = `<h2>Размер</h2><p class="hint">Измерено по плану: ${rnd(L)} мм. Можно указать своё число — оно и будет на плане и в PDF/DXF.</p>
  <div class="grid2"><label>Число, мм (пусто — по плану)<input id="dTxt" type="number" value="${d.txt != null && d.txt !== '' ? d.txt : ''}" step="1" placeholder="${rnd(L)}"></label><label>Вынос линии, мм (знак — сторона)<input id="dOff" type="number" value="${Math.round(d.off)}" step="10"></label></div>
  <div class="btns"><button id="dApply" class="primary">Применить</button><button id="dAuto">По плану</button><button id="dFlip">⇅ Сторона</button><button id="dDel">Удалить</button></div>`;
  $('dApply').onclick = () => { push(); const t = $('dTxt').value.trim(); d.txt = t === '' ? null : +t; d.off = +$('dOff').value || d.off; changed(); };
  $('dAuto').onclick = () => { push(); d.txt = null; changed(); };
  $('dFlip').onclick = () => { push(); d.off = -d.off; changed(); };
  $('dDel').onclick = delSel;
}
