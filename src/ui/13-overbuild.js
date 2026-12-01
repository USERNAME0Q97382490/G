/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- ручное построение ригелей и подиумов
   Привязка в первую очередь к исходным линиям замера. Два клика:
     1) линия замера (или кромка ригеля)  →  2) вторая параллельная линия: прямоугольник между ними, по длине — до крайних отснятых точек
                                          →  2) стена: от линии до стены
                                          →  2) точка: ширина до этой точки
     1) точка (конец линии замера, угол стены) → 2) точка: прямоугольник по диагонали, по осям плана
   Esc — сброс. Высоту (низ ригеля / верх подиума) потом можно поправить справа. */
const OB = { first: null, hover: null, hoverP: null };
function rawLinesWorld() { const out = []; for (const f of S.files) for (const l of C.worldLines(f)) out.push({ a: [l[0], l[1]], b: [l[3], l[4]], z: Math.min(l[2], l[5]), z1: Math.max(l[2], l[5]), len: Math.hypot(l[3] - l[0], l[4] - l[1]) }); return out; }
/* что под курсором: точка (конец линии / угол стены) приоритетнее линии; затем линия замера, кромка ригеля, стена */
function obSnap(p) {
  const tol = 9 / S.view.k, raws = rawLinesWorld().filter(l => l.len > 60);
  let best = null, bd = tol;
  for (const l of raws) for (const q of [l.a, l.b]) { const d = C.dist(p, q); if (d < bd) { bd = d; best = { type: 'pt', p: q, z: l.z }; } }
  for (const w of S.model.walls) for (const q of [w.a, w.b]) { const d = C.dist(p, q); if (d < bd) { bd = d; best = { type: 'pt', p: q, z: null }; } }
  if (best) return best;
  bd = tol;
  for (const l of raws) { const pr = C.segProj(p, l.a, l.b); if (pr.d < bd) { bd = pr.d; best = { type: 'line', a: l.a, b: l.b, z: l.z, src: 'замер' }; } }
  for (const v of S.model.over || []) if (v.kind === 'line') { const pr = C.segProj(p, v.pts[0], v.pts[1]); if (pr.d < bd + 3 / S.view.k) { bd = pr.d; best = { type: 'line', a: v.pts[0], b: v.pts[1], z: v.z, src: 'кромка', over: v.id }; } }
  if (best) return best;
  const w = pickWall(p, 12); if (w) return { type: 'wall', a: w.a, b: w.b, w };
  return { type: 'free', p };
}
/* прямоугольник по первому и второму выбору */
function obRect(A, B, click) {
  if (!A || !B) return null;
  if (A.type === 'line' || A.type === 'wall') {
    const L = C.dist(A.a, A.b); if (L < 50) return null;
    const u = [(A.b[0] - A.a[0]) / L, (A.b[1] - A.a[1]) / L], n = [-u[1], u[0]], s = q => C.dot(u, [q[0] - A.a[0], q[1] - A.a[1]]), t = q => C.dot(n, [q[0] - A.a[0], q[1] - A.a[1]]);
    let s0 = 0, s1 = L, d;
    if (B.type === 'line' || B.type === 'wall') {
      const Lb = C.dist(B.a, B.b), ub = [(B.b[0] - B.a[0]) / Lb, (B.b[1] - B.a[1]) / Lb];
      if (Math.abs(C.dot(u, ub)) >= 0.985) {
        d = t([(B.a[0] + B.b[0]) / 2, (B.a[1] + B.b[1]) / 2]);
        if (B.type === 'line') { s0 = Math.min(0, s(B.a), s(B.b)); s1 = Math.max(L, s(B.a), s(B.b)); }   // по длине — до крайних отснятых точек обеих линий
      } else d = t(click ? C.segProj(click, B.a, B.b).q : [(B.a[0] + B.b[0]) / 2, (B.a[1] + B.b[1]) / 2]);   // линия не параллельна — берём ширину до места клика на ней
    } else d = t(B.p);
    if (Math.abs(d) < 15) return null;
    const P = (ss, tt) => [A.a[0] + u[0] * ss + n[0] * tt, A.a[1] + u[1] * ss + n[1] * tt];
    return [P(s0, 0), P(s1, 0), P(s1, d), P(s0, d)];
  }
  const p = A.p, q = B.p || (B.a && C.segProj(p, B.a, B.b).q); if (!q) return null;
  if (Math.abs(q[0] - p[0]) < 30 || Math.abs(q[1] - p[1]) < 30) return null;
  return [[p[0], p[1]], [q[0], p[1]], [q[0], q[1]], [p[0], q[1]]];
}
/* прямоугольник доворачивается к осям объекта: линии замера бывают наклонены до полутора градусов,
   и на четырёх метрах ригель уезжал от стены на десяток сантиметров */
function snapRect(pts, tol = 3) {
  const phi = S.model?.phi; if (phi == null || !pts || pts.length < 3) return pts;
  const a = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
  if (C.angDiff(phi, a) > tol * Math.PI / 180) return pts;
  let dl = phi - a; while (dl > Math.PI / 2) dl -= Math.PI; while (dl < -Math.PI / 2) dl += Math.PI;
  const c = C.centroid(pts), co = Math.cos(dl), si = Math.sin(dl);
  return pts.map(q => [Math.round(c[0] + (q[0] - c[0]) * co - (q[1] - c[1]) * si), Math.round(c[1] + (q[0] - c[0]) * si + (q[1] - c[1]) * co)]);
}
function obClick(p) {
  const hit = obSnap(p);
  if (!OB.first) {
    if (hit.type === 'free' && !$('obFree').checked) return status('Начните с линии замера, кромки ригеля, стены или точки — конца линии замера либо угла стены.', true);
    OB.first = hit; status(hit.type === 'pt' ? 'Точка выбрана. Теперь — противоположный угол.' : `${hit.type === 'wall' ? 'Стена' : 'Линия'} выбрана${hit.src ? ' (' + hit.src + ')' : ''}. Теперь — вторая линия, стена или точка ширины.`); render(); return;
  }
  const pts0 = obRect(OB.first, hit, p);
  if (!pts0) return status('Не получается прямоугольник: вторая точка почти на одной линии с первой. Возьмите точку сбоку или постройте «Ригель стенный (3 клика)».', true);
  const pts = snapRect(pts0);
  const kind = S.tool === 'podium' ? 'podium' : 'beam', c = C.centroid(pts), M = S.model;
  const l = C.roomAt(M, c, 3000);   // вне помещений — элемент ничей: он попадёт только на общий план, а не в чужой лист
  const H = l?.h ?? 2700, zs = [OB.first.z, hit.z].filter(z => z != null);
  let z, note;
  if (kind === 'beam') { const zz = zs.filter(z => z > 1200 && z < H - 30); z = zz.length ? Math.min(...zz) : H - num('obDrop'); note = zz.length ? 'низ — по линиям замера' : 'низ по умолчанию — уточнить'; }
  else { const zz = zs.filter(z => z > 20 && z < 900); z = zz.length ? Math.max(...zz) : num('obPodH'); note = zz.length ? 'высота — по линиям замера' : 'высота по умолчанию — уточнить'; }
  push();
  const v = { id: C.uid('v'), kind, pts, z: Math.round(z), h: kind === 'podium' ? 0 : Math.round(H), loop: l?.id ?? null, auto: false, note: 'построен вручную: ' + note, est: /уточнить/.test(note) };
  M.over.push(v);
  if (OB.first.over) M.over = M.over.filter(x => x.id !== OB.first.over);   // кромка вошла в ригель
  OB.first = null; S.sel = { type: 'over', id: v.id }; changed();
  status(`${kind === 'beam' ? 'Ригель' : 'Подиум'} построен (${note}).${l ? '' : ' Он вне помещений — попадёт только на общий план, в листы помещений не войдёт.'} Следующий — двумя кликами, Esc — закончить.`, !l);
}
/* подсказка на плане: выбранное, текущая привязка, будущий прямоугольник */
function obPreview(P) {
  if (!['beam', 'podium'].includes(S.tool)) return;
  const st = { col: '#ef7a12', w: 2.5 };
  const mark = h => { if (!h) return; if (h.type === 'line' || h.type === 'wall') P.line(h.a, h.b, st); if (h.type === 'pt') P.circle(h.p, 7, { col: '#ef7a12', w: 2 }); };
  mark(OB.first); mark(OB.hover);
  const r = OB.first && OB.hover && snapRect(obRect(OB.first, OB.hover, OB.hoverP));
  if (r) P.poly(r, { col: '#ef7a12', w: 1.5, dash: [6, 4], fill: S.tool === 'podium' ? '#cfe8da' : '#efe2fb', alpha: .5 });
}

/* ---------------------------------------------------------------- линейная коммуникация по точкам
   Клики по излому ломаной с привязкой к исходным линиям замера; Enter — закончить, Esc — отменить. */
const CL = { pts: [] };
function clClick(p) {
  const h = obSnap(p), q = h.type === 'pt' ? h.p : h.type === 'line' || h.type === 'wall' ? C.segProj(p, h.a, h.b).q : p;
  CL.pts.push([Math.round(q[0]), Math.round(q[1])]);
  status(`Точек: ${CL.pts.length}. Ещё клик — излом, Enter — закончить, Esc — отменить.`); render();
}
function clFinish() {
  if (CL.pts.length < 2) { CL.pts = []; return status('Нужно минимум две точки.', true); }
  const M = S.model, surf = $('mSurf').value, mid = CL.pts[Math.floor(CL.pts.length / 2)];
  const l = C.roomAt(M, mid, 3000);
  const c = { id: C.uid('m'), type: $('mType').value, typed: true, auto: false, surface: surf === 'wall' ? 'ceiling' : surf, linear: true, loop: l?.id, path: CL.pts.slice(), wid: Math.max(5, num('mWid') || 35), z: surf === 'floor' ? 0 : (l?.h ?? 2700), ext: num('commExtM') || 1, shape: 'нанесено вручную' };
  C.pathInfo(c); push(); M.comms.push(c); CL.pts = []; S.ctab = 'manual'; S.sel = { type: 'comm', id: c.id }; changed();
  status(`${c.type}: ${rnd(c.len)} мм. Следующую — кликами, Esc — закончить.`);
}
function clPreview(P) {
  if (S.tool !== 'cline' || !CL.pts.length) return;
  const w = Math.max(5, num('mWid') || 35), pts = CL.hover ? CL.pts.concat([CL.hover]) : CL.pts;
  if (pts.length > 1) P.poly(C.commOutline({ path: pts, wid: w }), { col: '#ef7a12', w: 1.5, dash: [6, 4], fill: '#f6dcef', alpha: .5 });
  for (const q of CL.pts) P.circle(q, 5, { col: '#ef7a12', w: 2 });
}

/* ---------------------------------------------------------------- стенной ригель по трём точкам
   Ригель — горизонтальный несущий элемент; у стены он идёт от пола вверх (пилястра, выступ колонны).
   Три клика: две точки основания (сторона прямоугольника, в любом направлении) и третья — глубина.
   Высота берётся по самой верхней отснятой точке из трёх, иначе — высота помещения. Esc — сброс. */
const WB = { pts: [], z: [], hover: null };
function wbRect(a, b, p) {
  const L = C.dist(a, b); if (L < 40) return null;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]], t = C.dot(n, [p[0] - a[0], p[1] - a[1]]);
  if (Math.abs(t) < 20) return null;
  return [[...a], [...b], [b[0] + n[0] * t, b[1] + n[1] * t], [a[0] + n[0] * t, a[1] + n[1] * t]];
}
function wbClick(p) {
  const h = obSnap(p), q = h.type === 'pt' ? h.p : h.type === 'line' || h.type === 'wall' ? C.segProj(p, h.a, h.b).q : p;
  if (WB.pts.length < 2) {
    if (WB.pts.length === 1 && C.dist(WB.pts[0], q) < 40) return status('Точки совпадают — выберите другую.', true);
    WB.pts.push([Math.round(q[0]), Math.round(q[1])]); WB.z.push(h.z1 ?? h.z ?? null);
    status(WB.pts.length === 1 ? 'Первая точка основания. Теперь вторая — вдоль стены.' : 'Основание задано. Третий клик — глубина ригеля (в сторону помещения).');
    render(); return;
  }
  const pts1 = wbRect(WB.pts[0], WB.pts[1], q);
  if (!pts1) return status('Глубина слишком мала — кликните дальше от основания.', true);
  const pts = snapRect(pts1);
  WB.z.push(h.z1 ?? h.z ?? null);
  const M = S.model, c = C.centroid(pts), l = C.roomAt(M, c, 3000), H = l?.h ?? 2700;
  const zz = WB.z.filter(z => z != null && z > 200);
  const z = zz.length ? Math.round(Math.max(...zz)) : H, note = zz.length ? 'высота — по линиям замера' : 'высота по умолчанию (до потолка) — уточнить';
  push();
  const v = { id: C.uid('v'), kind: 'wall', name: OVER_K.wall, pts, z: Math.min(z, H), h: Math.round(H), loop: l?.id ?? null, auto: false, note: 'построен вручную: ' + note, est: !zz.length };
  M.over.push(v); WB.pts = []; WB.z = []; S.sel = { type: 'over', id: v.id }; changed();
  status(`Стенной ригель ${rnd(C.dist(pts[0], pts[1]))}×${rnd(C.dist(pts[1], pts[2]))}, высота ${rnd(v.z)} мм (${note}).${l ? '' : ' Он вне помещений — попадёт только на общий план.'} Следующий — тремя кликами, Esc — закончить.`, !l);
}
function wbPreview(P) {
  if (S.tool !== 'wbeam') return;
  const st = { col: '#ef7a12', w: 2.5 };
  for (const q of WB.pts) P.circle(q, 6, st);
  if (WB.pts.length === 1 && WB.hover) P.line(WB.pts[0], WB.hover, { col: '#ef7a12', w: 1.5, dash: [6, 4] });
  if (WB.pts.length === 2) {
    P.line(WB.pts[0], WB.pts[1], st);
    const r = WB.hover && snapRect(wbRect(WB.pts[0], WB.pts[1], WB.hover));
    if (r) P.poly(r, { col: '#ef7a12', w: 1.5, dash: [6, 4], fill: '#efe2fb', alpha: .5 });
  }
}

/* ---------------------------------------------------------------- ригель по контуру замера, один клик
   Ригель снимают замкнутым прямоугольником (иногда тремя сторонами — если Leica видела его с одного ракурса).
   Клик по любой его линии: берётся вся связная группа линий на этой высоте и строится ригель по её габариту. */
function beamByContour(p) {
  const tol = 12 / S.view.k, raws = rawLinesWorld();
  let hit = null, bd = tol;
  for (const l of raws) { const pr = C.segProj(p, l.a, l.b); if (pr.d < bd) { bd = pr.d; hit = l; } }
  if (!hit) return status('Кликните по линии замера, из которой снят ригель.', true);
  // та же высота (±300 мм) и связность по концам в пространстве: линии стен на другой высоте в контур не попадут
  const band = raws.filter(l => l.z1 > hit.z - 300 && l.z < hit.z1 + 300);
  const comps = C.components(band.map(l => { const q = [l.a[0], l.a[1], l.z, l.b[0], l.b[1], l.z1]; q.l = l; return q; }), 60, false);
  const grp = comps.find(c => c.some(q => q.l === hit));
  if (!grp || !grp.length) return status('Не удалось собрать контур — попробуйте другую линию.', true);
  const pts = grp.flatMap(q => [[q[0], q[1]], [q[3], q[4]]]);
  const rect = C.rectHull(pts, S.model.phi);
  const w = Math.min(C.dist(rect[0], rect[1]), C.dist(rect[1], rect[2])), L = Math.max(C.dist(rect[0], rect[1]), C.dist(rect[1], rect[2]));
  if (w < 20 || L < 100) return status('Контур слишком мал для ригеля.', true);
  const M = S.model, c = C.centroid(rect), l = C.roomAt(M, c, 3000), H = l?.h ?? (S.files[0] ? S.files[0].ceil - S.files[0].floor : 2700);
  const zs = grp.map(q => Math.min(q[2], q[5])), z0 = Math.round(Math.min(...zs));
  const low = z0 > 150 && z0 < H - 30, z = low ? z0 : Math.max(100, H - (num('obDrop') || 200));
  push();
  const v = { id: C.uid('v'), kind: 'beam', name: OVER_K.beam, pts: rect, z, h: Math.round(H), loop: l?.id ?? null, auto: false, est: !low,
    note: 'по контуру замера' + (low ? '' : ': низ по умолчанию — уточнить'), lines: grp.length };
  M.over.push(v); S.sel = { type: 'over', id: v.id }; changed();
  status(`Ригель ${rnd(w)}×${rnd(L)}, низ ${rnd(z)} мм — по контуру из ${grp.length} линий.${l ? '' : ' Он вне помещений — попадёт только на общий план.'} Следующий — ещё один клик, Esc — закончить.`, !l);
}
