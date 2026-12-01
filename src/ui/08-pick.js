/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- выбор на плане */
function pick(sx, sy) {
  const M = S.model; if (!M) return null; const T = screenT(), p = toWorld(sx, sy);
  let best = null, bd = 12;
  for (const c of M.comms) { const q = commPos(c); if (!q) continue; const s = T(q), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; best = { type: 'comm', id: c.id }; } }
  if (best) return best;
  for (const c of M.comms) if (c.linear && C.commQuads(c).some(q => C.inside(p, q))) return { type: 'comm', id: c.id };
  for (const o of M.openings) { const w = W(o.wall); if (!w) continue; const a = C.wallAt(w, o.s0, w.t / 2), b = C.wallAt(w, o.s1, w.t / 2), pr = C.segProj(p, a, b); if (pr.d * S.view.k < Math.max(10, w.t * S.view.k / 2 + 3)) return { type: 'open', id: o.id }; }
  for (const k of M.marks || []) { const s = T(k.p), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < 9) return { type: 'mark', id: k.id }; }
  const fv = furnAt(p); if (fv) return { type: 'furn', id: fv.id };
  const dm = pickDim(p); if (dm) return dm;
  const wl = pickWall(p, 14); if (wl) return { type: 'wall', id: wl.id };
  if ($('vOver').checked) for (const v of M.over || []) { const n = v.pts.length; for (let i = 0; i < (v.kind === 'line' ? n - 1 : n); i++) if (C.segProj(p, v.pts[i], v.pts[(i + 1) % n]).d * S.view.k < 8) return { type: 'over', id: v.id }; if ((v.kind === 'beam' || v.kind === 'podium') && C.inside(p, v.pts)) return { type: 'over', id: v.id }; }
  for (const l of M.loops) if (l.closed && C.inside(p, C.loopPoly(l, M.walls))) return { type: 'loop', id: l.id };
  return null;
}
function pickWall(p, tolPx) {
  let best = null, bd = Infinity;
  for (const w of S.model.walls) { if (loopOf(w).kind !== 'room') continue; const pr = C.segProj(p, w.a, w.b), side = C.dot(w.out, [p[0] - pr.q[0], p[1] - pr.q[1]]), d = side > 0 && side < w.t + 5 && pr.t > 0 && pr.t < 1 ? 0 : pr.d; if (d < bd) { bd = d; best = w; } }
  return bd * S.view.k < tolPx ? best : null;
}
let drag = null, spaceDown = false;
/* правая кнопка — отмена: сначала снимает незаконченное построение, затем инструмент, затем отменяет последнее действие */
cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (['beam', 'podium'].includes(S.tool) && OB.first) { OB.first = null; OB.hover = null; render(); return status('Построение отменено.'); }
  if (S.tool === 'cline' && CL.pts.length) { CL.pts = []; render(); return status('Линия отменена.'); }
  if (S.tool === 'dim' && DM.pts.length) { DM.pts = []; render(); return status('Размер отменён.'); }
  if (S.tool === 'wbeam' && WB.pts.length) { WB.pts = []; WB.z = []; render(); return status('Построение отменено.'); }
  if (S.tool !== 'select') { setTool('select'); return status('Инструмент отключён.'); }
});
cv.addEventListener('mousedown', e => {
  if (e.button === 2) return;
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  drag = { sx, sy, cx: S.view.cx, cy: S.view.cy, yaw: S.v3.yaw, pitch: S.v3.pitch, px: S.v3.px, py: S.v3.py, moved: false, btn: e.button, shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey };
  if (S.tab === 'plan' && S.tool === 'select' && !e.shiftKey && !e.ctrlKey) { const fv = furnAt(toWorld(sx, sy)); if (fv) { drag.furn = fv; drag.fp = [fv.p[0], fv.p[1]]; } }
});
window.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (drag) {
    const dx = sx - drag.sx, dy = sy - drag.sy; if (Math.hypot(dx, dy) > 3) drag.moved = true; if (!drag.moved) return;
    if (drag.furn) {                                    // тянем мебель по плану
      if (!drag.pushed) { drag.pushed = 1; push(); }
      drag.furn.p = [drag.fp[0] + dx / S.view.k, drag.fp[1] - dy / S.view.k];
      faces3 = null; render(); status(`${drag.furn.name}: X ${Math.round(drag.furn.p[0])}  Y ${Math.round(drag.furn.p[1])}`); return;
    }
    if (S.tab === 'v3') { if (drag.shift || drag.btn === 1) { S.v3.px = drag.px + dx; S.v3.py = drag.py + dy; } else { S.v3.yaw = drag.yaw + dx * .008; S.v3.pitch = Math.max(0, Math.min(Math.PI / 2, drag.pitch + dy * .006)); } }
    else if (S.tab === 'plan') { S.view.cx = drag.cx - dx / S.view.k; S.view.cy = drag.cy + dy / S.view.k; }
    render(); return;
  }
  if (e.target !== cv || S.tab !== 'plan' || !S.model) return;
  if (S.tool === 'dim') { const q = dimSnap(toWorld(sx, sy)); DM.hover = q; render(); return; }
  if (S.tool === 'wbeam') { const p0 = toWorld(sx, sy), h = obSnap(p0); WB.hover = h.type === 'pt' ? h.p : h.type === 'line' || h.type === 'wall' ? C.segProj(p0, h.a, h.b).q : p0; render(); return; }
  if (S.tool === 'cline') { const h = obSnap(toWorld(sx, sy)), q = h.type === 'pt' ? h.p : h.type === 'line' || h.type === 'wall' ? C.segProj(toWorld(sx, sy), h.a, h.b).q : h.p; if (JSON.stringify(q) !== JSON.stringify(CL.hover)) { CL.hover = q; render(); } return; }
  if (S.tool === 'beam' || S.tool === 'podium') { const p0 = toWorld(sx, sy), h = obSnap(p0); OB.hoverP = p0; if (JSON.stringify(h) !== JSON.stringify(OB.hover)) { OB.hover = h; render(); } else render(); return; }
  const p = toWorld(sx, sy), h = C.SURF_KINDS.concat(['door', 'window', 'passage']).includes(S.tool) || (S.tool === 'comm' && $('mSurf').value === 'wall') ? (w => w && { type: 'wall', id: w.id })(pickWall(p, 20)) : pick(sx, sy);
  if (JSON.stringify(h) !== JSON.stringify(S.hover)) { S.hover = h; render(); }
  status(`X ${Math.round(p[0])}  Y ${Math.round(p[1])}` + (h ? ' · ' + hoverText(h) : ''));
});
window.addEventListener('mouseup', e => {
  if (!drag) return; const d = drag; drag = null;
  if (d.furn && d.moved) { S.sel = { type: 'furn', id: d.furn.id }; changed(); return; }
  if (d.moved || e.target !== cv) return;
  if (S.tab === 'v3') { const F = S.v3.last || [], r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; for (let i = F.length - 1; i >= 0; i--) if (F[i].marker ? Math.hypot(F[i].s[0][0] - x, F[i].s[0][1] - y) < 7 : inPoly([x, y], F[i].s)) { if (F[i].marker) { S.multi.clear(); S.sel = { type: 'comm', id: F[i].marker.id }; break; } const t = F[i].f.tag;
    if ((d.ctrl || d.meta || d.shift) && S.model.walls.some(w => w.id === t)) { multiToggle(t); return; } S.multi.clear(); S.sel = S.model.walls.some(w => w.id === t) ? { type: 'wall', id: t } : S.model.openings.some(o => o.id === t) ? { type: 'open', id: t } : S.model.comms.some(c => c.id === t) ? { type: 'comm', id: t } : S.model.over?.some(v => v.id === t) ? { type: 'over', id: t } : { type: 'loop', id: t }; break; } inspector(); render(); return; }
  if (S.tab !== 'plan') return;
  const p = toWorld(d.sx, d.sy);
  if (C.SURF_KINDS.concat(['door', 'window', 'passage']).includes(S.tool)) { const w = pickWall(p, 20); if (!w) return status('Кликните по стене.', true); const s = C.segProj(p, w.a, w.b).t * C.wallLen(w); addOpening(w, s, S.tool); return; }
  if (S.tool === 'furn') { if (S.furnPick) furnAdd(S.furnPick, p); else status('Выберите предмет в каталоге мебели.', true); return; }
  if (S.tool === 'comm') { addManualComm(p); return; }
  if (S.tool === 'cline') { clClick(p); return; }
  if (S.tool === 'dim') { dimClick(p); return; }
  if (S.tool === 'wbeam') { wbClick(p); return; }
  if (S.tool === 'beamc') { beamByContour(p); return; }
  if (S.tool === 'beam' || S.tool === 'podium') { obClick(p); return; }
  if (S.tool === 'rawdel') { delRawLine(d.sx, d.sy); return; }
  const hit = pick(d.sx, d.sy);
  if ((d.ctrl || d.meta || d.shift) && hit?.type === 'wall') return multiToggle(hit.id);
  S.multi.clear(); S.sel = hit; if (S.sel?.type === 'wall') S.elev = S.sel.id; inspector(); panels(); render();
});
/* Ctrl/Shift + клик по стене — добавить или убрать её из набора */
function multiToggle(id) {
  if (S.sel?.type === 'wall' && !S.multi.size) S.multi.add(S.sel.id);
  S.multi.has(id) ? S.multi.delete(id) : S.multi.add(id);
  S.sel = S.multi.size ? { type: 'wall', id: [...S.multi][S.multi.size - 1] } : null;
  if (S.multi.size === 1) S.multi.clear();
  inspector(); panels(); render();
  status(S.multi.size ? `Выбрано стен: ${S.multi.size}. Высоту и толщину можно задать сразу всем.` : 'Выбрана одна стена.');
}
function selWalls() { return (S.multi.size ? [...S.multi] : S.sel?.type === 'wall' ? [S.sel.id] : []).map(W).filter(Boolean); }
function inPoly(p, q) { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function hoverText(h) { if (h.type === 'mark') { const k = (S.model.marks || []).find(x => x.id === h.id); return `метка замера · ${rnd(k?.z || 0)} мм от пола`; } if (h.type === 'wall') { const w = W(h.id); return `стена ${wallName(w)} · ${rnd(C.wallLen(w))} мм · толщина ${w.t}`; } if (h.type === 'comm') return commLabel(S.model.comms.find(c => c.id === h.id), true); if (h.type === 'open') { const o = S.model.openings.find(o => o.id === h.id); return `${o.kind === 'window' ? 'окно' : 'проём'} ${rnd(o.s1 - o.s0)}`; } return Lp(h.id)?.name || ''; }
cv.addEventListener('wheel', e => {
  e.preventDefault(); const f = e.deltaY < 0 ? 1.18 : 1 / 1.18;
  if (S.tab === 'v3') { S.v3.zoom = Math.max(.2, Math.min(20, S.v3.zoom * f)); render(); return; }
  if (S.tab !== 'plan') return;
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, a = toWorld(sx, sy); S.view.k = Math.max(.003, Math.min(5, S.view.k * f)); const b = toWorld(sx, sy); S.view.cx += a[0] - b[0]; S.view.cy += a[1] - b[1]; render();
}, { passive: false });
window.addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (e.key === 'Enter' && S.tool === 'cline') { clFinish(); }
  else if (e.key === 'Escape' && S.tool === 'wbeam' && WB.pts.length) { WB.pts = []; WB.z = []; status('Построение отменено.'); render(); }
  else if (e.key === 'Escape' && S.tool === 'dim' && DM.pts.length) { DM.pts = []; status('Размер отменён.'); render(); }
  else if (e.key === 'Escape' && S.tool === 'cline' && CL.pts.length) { CL.pts = []; status('Построение линии отменено.'); render(); }
  else if (e.key === 'Escape' && OB.first) { OB.first = null; status('Построение сброшено.'); render(); }
  else if (e.key === 'Escape') { setTool('select'); S.sel = null; S.multi.clear(); inspector(); render(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') delSel();
});
function delSel() {
  const s = S.sel, M = S.model; if (!s || !M) return; M.removed ||= [];
  if (S.multi.size > 1) { push(); const ids = [...S.multi]; for (const id of ids) { const w = W(id); if (!w) continue; M.removed.push({ type: 'wall', ang: w.ang, a: w.a, b: w.b }); C.removeWall(M, id); } S.multi.clear(); S.sel = null; changed(); return status(`Удалено стен: ${ids.length}. Ctrl+Z — вернуть.`); }
  push();
  if (s.type === 'open') { const o = M.openings.find(x => x.id === s.id), w = o && W(o.wall); if (w) M.removed.push({ type: 'open', mid: C.wallAt(w, (o.s0 + o.s1) / 2), w: Math.round(o.s1 - o.s0) }); for (const t of M.openings.filter(x => x.id === o?.twinOf || x.twinOf === s.id)) { const v = W(t.wall); if (v) M.removed.push({ type: 'open', mid: C.wallAt(v, (t.s0 + t.s1) / 2) }); } M.openings = M.openings.filter(x => x.id !== s.id && x.twinOf !== s.id && x.id !== o?.twinOf); }
  else if (s.type === 'comm') { const c = M.comms.find(x => x.id === s.id); if (c?.auto) M.removed.push({ type: 'comm', id: c.id }); M.comms = M.comms.filter(c => c.id !== s.id); S.checked.delete(s.id); }
  else if (s.type === 'wall') { const w = W(s.id); if (!w) return; M.removed.push({ type: 'wall', ang: w.ang, a: w.a, b: w.b }); C.removeWall(M, s.id); }
  else if (s.type === 'loop') { const l = Lp(s.id); if (!l) return; M.removed.push({ type: 'loop', cen: l.cen, area: l.area }); C.removeLoop(M, s.id); }
  else if (s.type === 'mark') { M.removed.push({ type: 'mark', id: s.id }); M.marks = M.marks.filter(x => x.id !== s.id); }
  else if (s.type === 'dim') { M.dims = (M.dims || []).filter(x => x.id !== s.id); }
  else if (s.type === 'furn') { M.furn = (M.furn || []).filter(x => x.id !== s.id); }
  else if (s.type === 'over') { const v = M.over.find(x => x.id === s.id); if (v) M.removed.push({ type: 'over', id: v.id, cen: C.centroid(v.pts) }); M.over = M.over.filter(x => x.id !== s.id); }
  else { S.undo.pop(); return; }
  S.sel = null; changed(); status('Удалено. Ctrl+Z — вернуть. При перестроении плана удалённое не вернётся.');
}
function addManualComm(p) {
  const M = S.model, surf = $('mSurf').value, type = $('mType').value, c = { id: C.uid('m'), type, typed: true, auto: false, surface: surf, w: num('mW') || 60, h: num('mH') || 60, ext: num('commExtM') || 1, shape: 'вручную' };
  if (surf === 'wall') { const w = pickWall(p, 30); if (!w) return status('Кликните ближе к стене (или выберите «пол» / «потолок»).', true); c.wall = w.id; c.s = Math.round(C.segProj(p, w.a, w.b).t * C.wallLen(w)); c.z = num('mZ'); }
  else { const l = M.loops.find(l => l.closed && l.kind === 'room' && C.inside(p, C.loopPoly(l, M.walls))); if (!l) return status('Кликните внутри помещения.', true); c.loop = l.id; c.p = [Math.round(p[0]), Math.round(p[1])]; c.z = surf === 'floor' ? 0 : l.h; }
  push(); M.comms.push(c); S.sel = { type: 'comm', id: c.id }; S.ctab = 'manual'; changed(); status(`${type} нанесён(а) вручную. Клик — ещё одну, Esc — закончить.`);
}
function delRawLine(sx, sy) {
  const p = toWorld(sx, sy); let best = null, bd = 9 / S.view.k;
  for (const f of S.files) for (const l of C.worldLines(f)) { const d = C.segProj(p, [l[0], l[1]], [l[3], l[4]]).d; if (d < bd) { bd = d; best = { f, i: l.i }; } }
  if (!best) return status('Рядом нет линии замера.', true);
  push(); (best.f.off ||= []).push(best.i); rebuild(true, true); setTool('rawdel'); status('Линия замера удалена, план перестроен. Ctrl+Z — вернуть.');
}
function setTool(t) { S.tool = t; OB.first = null; OB.hover = null; CL.pts = []; CL.hover = null; DM.pts = []; DM.hover = null; WB.pts = []; WB.z = []; WB.hover = null; if (t === 'dim' || t === 'wbeam' || t === 'beamc' || t === 'rawdel' || t === 'beam' || t === 'podium' || t === 'cline') $('vRaw').checked = true; document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); if (t !== 'select') setTab('plan'); guide(); cv.style.cursor = t === 'select' ? 'default' : 'crosshair'; }
function setTab(t) { S.tab = t; $('views3').style.display = t === 'v3' ? 'inline-flex' : 'none'; document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); guide(); render(); }
function guide() {
  const g = { beamc: 'Ригель по контуру: один клик по любой линии контура ригеля — он строится по габариту этой группы линий. Низ берётся по самой нижней линии контура. Правая кнопка или Esc — выключить.', wbeam: 'Стенной ригель: три клика — две точки основания вдоль стены и третья на глубину. Высота берётся по верхней отснятой точке, поправить можно справа. Правая кнопка или Esc — сброс.', dim: 'Размер: клик — первая точка, клик — вторая (привязка к концам линий и углам стен), клик — сторона выноса. Число можно заменить своим справа. Esc — сброс.', select: 'Клик — выбрать стену, проём, коммуникацию или помещение. Перетаскивание — сдвиг, колесо — масштаб. Del — удалить выбранное (стену, контур, ригель, проём, коммуникацию).', door: 'Дверь: кликните по стене — дверь впишется в свободный участок.', hatch: 'Люк: кликните по стене.', comm: 'Коммуникация: кликните на плане — у стены (с заданной высотой) или внутри помещения (пол/потолок). Esc — закончить.', beam: 'Ригель: клик по линии замера (кромке), затем по второй параллельной линии, стене или точке ширины. Точка → точка — по диагонали. Esc — сброс.', podium: 'Подиум (подмост): клик по линии замера у пола, затем по второй линии, стене или точке. Точка → точка — по диагонали. Esc — сброс.', cline: 'Линия по точкам: кликайте по изломам (привязка к линиям замера и углам), Enter — закончить, Esc — отменить.', rawdel: 'Удаление линий замера: кликните по ошибочной линии — план перестроится без неё. Esc — закончить.', window: 'Окно: кликните по стене — окно впишется в свободный участок.', passage: 'Проход: кликните по стене.' };
  $('guide').textContent = S.tab === 'v3' ? '3D: перетаскивание — вращение, Shift+перетаскивание — сдвиг, колесо — масштаб, клик — выбор.' : S.tab === 'elev' ? 'Развёртка выбранной стены, вид изнутри помещения. Размеры от левого угла.' : g[S.tool];
}
