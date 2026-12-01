/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- данные и действия */
function snapshot() { return JSON.stringify({ m: S.model, xf: S.files.map(f => ({ xf: f.xf, manual: f.manual, off: f.off || [] })) }); }
function push() { S.undo.push(snapshot()); if (S.undo.length > 80) S.undo.shift(); S.redo = []; S.dirty = true; }
function restore(s) { const o = JSON.parse(s); S.model = o.m; o.xf.forEach((x, i) => { if (S.files[i]) Object.assign(S.files[i], x); }); changed(); }

function undo() { if (!S.undo.length) return status('Отменять нечего.'); S.redo.push(snapshot()); restore(S.undo.pop()); status('Действие отменено.'); }
function redo() { if (!S.redo.length) return status('Повторять нечего.'); S.undo.push(snapshot()); restore(S.redo.pop()); status('Действие повторено.'); }
function changed() { faces3 = null; codes(); panels(); inspector(); render(); }
function readCfg() { Object.assign(S.cfg, { alignAng: num('cAlignAng'), alignShift: num('cAlignShift'), snap45: $('cSnap45').checked, joinFar: num('cJoinFar'), floorTol: num('cFloorTol'), ceilTol: num('cCeilTol'), doorMin: num('cDoorMin'), wallT: num('cDefT'), commExt: num('commExt') || 1, needSupport: $('cSupport').checked, seams: $('cSeams').checked, beamDrop: num('cBeamDrop') || 200, doorH: num('oDoorH'), winH: num('oWinH') }); }
function writeCfg() { $('cAlignAng').value = S.cfg.alignAng; $('cAlignShift').value = S.cfg.alignShift; $('cSnap45').checked = S.cfg.snap45; $('cJoinFar').value = S.cfg.joinFar; $('cFloorTol').value = S.cfg.floorTol; $('cCeilTol').value = S.cfg.ceilTol; $('cDoorMin').value = S.cfg.doorMin; $('cDefT').value = S.cfg.wallT; $('cSupport').checked = S.cfg.needSupport !== false; $('cSeams').checked = !!S.cfg.seams; $('cBeamDrop').value = S.cfg.beamDrop ?? 200; }
function rebuild(keep = true, noPush = false) {
  readCfg(); const t0 = performance.now();
  const old = S.model, k = keep && old ? { furn: old.furn || [],
    colOpen: old.openings.filter(o => o.col).map(o => { const w = old.walls.find(x => x.id === o.wall); return w ? { p: C.wallAt(w, (o.s0 + o.s1) / 2), col: o.col } : null; }).filter(Boolean),
    colComm: old.comms.filter(c => c.col).map(c => { const p = c.surface === 'wall' ? (() => { const w = old.walls.find(x => x.id === c.wall); return w ? C.wallAt(w, c.s) : null; })() : c.p; return p ? { p, col: c.col } : null; }).filter(Boolean), dims: old.dims || [], comms: old.comms, walls: old.walls, removed: old.removed || [], manualOver: (old.over || []).filter(v => !v.auto), loops: old.loops.map(l => ({ ...l })), manualComms: old.comms.filter(c => !c.auto).map(c => { const w = c.surface === 'wall' && old.walls.find(x => x.id === c.wall); return { ...c, wp: w ? C.wallAt(w, c.s) : null }; }), openings: old.openings.filter(o => !o.auto).map(o => { const w = old.walls.find(x => x.id === o.wall); return { ...o, mid: w ? C.wallAt(w, (o.s0 + o.s1) / 2) : null }; }) } : {};
  if (S.model && !noPush) push();
  S.model = C.build(S.files, S.cfg, k);
  S.sel = null; S.elev = null; changed();
  status(`План построен автоматически за ${Math.round(performance.now() - t0)} мс. ${S.model.report[0].t}.`);
}
/* основное название обработанного файла: заменяет имя файла в помещении, папках и листах PDF */
function renameFile(i, v) {
  const f = S.files[i]; if (!f) return; v = v.trim(); push();
  f.label = v && v !== C.roomBase({ ...f, label: '' }) ? v : '';   // совпало с автоматическим названием — ручное снимаем
  const rl = S.model ? S.model.loops.filter(l => l.file === f.id && l.kind === 'room') : [];
  if (rl.length === 1) rl[0].name = C.roomBase(f);
  S.dirty = true; changed();
  status(rl.length === 1 ? `Название файла «${C.roomBase(f)}» — теперь так называются помещение, папка и листы PDF.` : 'В файле несколько помещений — названия задайте у каждого помещения (раздел 8 или панель справа).', rl.length > 1);
}
async function openDXF(list) {
  list = [...list].filter(f => /\.dxf$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
  if (!list.length) return status('Выберите файлы DXF.', true);
  if (S.files.length && S.dirty && !ask('Открыть новый замер вместо текущего? Несохранённые правки будут потеряны.')) return;
  const files = [], errs = [];
  for (const f of list) { try { files.push(C.makeFile(f.name, await f.text())); } catch (e) { errs.push(e.message); } }
  load(files); if (errs.length) status(errs.join('; '), true);
}
function load(files) {
  S.files = files; S.model = null; S.undo = []; S.redo = []; S.checked.clear(); S.dirty = false;
  C.assemble(S.files); rebuild(false); S.undo = []; S.dirty = false; requestAnimationFrame(fit);
}
function setThickness(scope) {
  const t = num('wT'), keepAuto = $('wKeepAuto').checked; if (!S.model) return; if (t < 0 || t > 2000) return status('Толщина 0–2000 мм.', true);
  let loopId = null;
  if (scope === 'room') { const s = S.sel; loopId = s?.type === 'loop' ? s.id : s?.type === 'wall' ? W(s.id)?.loop : s?.type === 'open' ? W(S.model.openings.find(o => o.id === s.id)?.wall)?.loop : null; if (!loopId) return status('Сначала выберите помещение или любую его стену на плане.', true); }
  push(); let n = 0;
  for (const w of S.model.walls) { const l = loopOf(w); if (l.kind !== 'room' || (loopId && w.loop !== loopId)) continue; if (keepAuto && /соседнему|откоса/.test(w.tSrc)) continue; w.t = t; w.tSrc = 'задано'; n++; }
  changed(); status(`Толщина ${t} мм назначена стенам: ${n}${loopId ? ' (' + Lp(loopId).name + ')' : ' (весь объект)'}.`);
}
function addOpening(w, s, kind) {
  const gap = num('oGap'), L = C.wallLen(w), span = C.freeSpan(w, s, S.model.openings, S.model.walls, S.model.loops, gap);
  if (!span || span[1] - span[0] < 300) return status('В этом месте стены нет свободного участка (проём, угол или короб рядом).', true);
  /* Ниша, стенд и свой элемент: ширина, низ и высота по умолчанию — чтобы сразу встало похоже на правду. */
  const SURF_DEF = { niche: [900, 900, 700], stand: [1800, 350, 550], other: [800, 0, 800] }[kind];
  const defW = SURF_DEF ? SURF_DEF[0] : kind === 'window' ? num('oWinW') : kind === 'hatch' ? num('oHatchW') : num('oDoorW');
  const maxW = { door: 1600, window: 3600, passage: 3000, hatch: 0, niche: 3000, stand: 6000, other: 6000 }[kind];
  let s0, s1; if ($('oFill').checked && span[1] - span[0] <= maxW) [s0, s1] = span; else { s0 = Math.max(span[0], s - defW / 2); s1 = Math.min(span[1], s0 + defW); s0 = Math.max(span[0], s1 - defW); }
  push(); const o = { id: C.uid('o'), wall: w.id, kind, s0: Math.round(s0), s1: Math.round(s1), bottom: SURF_DEF ? SURF_DEF[1] : kind === 'window' ? num('oWinB') : kind === 'hatch' ? num('oHatchB') : 0, h: SURF_DEF ? SURF_DEF[2] : kind === 'window' ? num('oWinH') : kind === 'hatch' ? num('oHatchH') : num('oDoorH'), sill: kind === 'window' ? true : undefined, hinge: kind === 'door' ? 's0' : undefined, depth: 0, auto: false, note: 'добавлено вручную' };
  S.model.openings.push(o); syncTwin(o); S.sel = { type: 'open', id: o.id }; changed(); status(`${KIND[kind]} ${Math.round(s1 - s0)} мм вписан(о) в участок стены ${wallName(w)} с отступом ${gap} мм.`);
}

function promote(o) { if (!o.twinOf) return; const p = S.model.openings.find(x => x.id === o.twinOf); delete o.twinOf; if (p) p.twinOf = o.id; }
/* проём в межкомнатной стене повторяется в стене соседнего помещения */
function syncTwin(o) {
  if (o.kind === 'hatch') return;
  const M = S.model, w = W(o.wall), v = w && C.partnerWall(w, M.walls, o.s0, o.s1); if (!v) return;
  const [s0, s1, d] = C.projectOpening(o, w, v); if (d > w.t + 100) return;
  let q = M.openings.find(x => x.twinOf === o.id) || M.openings.find(x => x.id === o.twinOf);
  if (!q) { q = { id: C.uid('o'), wall: v.id, auto: false, note: 'парный проём соседнего помещения' }; M.openings.push(q); }
  const L = C.wallLen(v); Object.assign(q, { kind: o.kind, s0: Math.max(0, Math.round(s0)), s1: Math.min(L, Math.round(s1)), bottom: o.bottom, h: o.h, depth: o.depth, hinge: o.hinge, swing: o.swing === 'out' ? 'in' : 'out' });
  if (q.id !== o.twinOf) q.twinOf = o.id;
  M.openings = M.openings.filter(x => x === q || x === o || x.wall !== v.id || !(x.s0 < q.s1 && x.s1 > q.s0));
}
