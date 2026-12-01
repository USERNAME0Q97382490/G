/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ сборка помещений по точкам связки */
function xfPoint(f, p) { const c = Math.cos(f.xf.ang), s = Math.sin(f.xf.ang); return [c * p[0] - s * p[1] + f.xf.dx, s * p[0] + c * p[1] + f.xf.dy, p[2] + f.xf.dz]; }
function rigidFit(A, B) { // B → A, поворот вокруг Z
  const n = A.length, ca = [0, 0], cb = [0, 0];
  A.forEach(p => { ca[0] += p[0] / n; ca[1] += p[1] / n; }); B.forEach(p => { cb[0] += p[0] / n; cb[1] += p[1] / n; });
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const ax = A[i][0] - ca[0], ay = A[i][1] - ca[1], bx = B[i][0] - cb[0], by = B[i][1] - cb[1]; sxx += bx * ax + by * ay; sxy += bx * ay - by * ax; }
  const ang = Math.atan2(sxy, sxx), c = Math.cos(ang), s = Math.sin(ang);
  const dx = ca[0] - (c * cb[0] - s * cb[1]), dy = ca[1] - (s * cb[0] + c * cb[1]);
  let dz = 0; for (let i = 0; i < n; i++) dz += (A[i][2] - B[i][2]) / n;
  let err = 0; for (let i = 0; i < n; i++) { const x = c * B[i][0] - s * B[i][1] + dx, y = s * B[i][0] + c * B[i][1] + dy; err = Math.max(err, Math.hypot(x - A[i][0], y - A[i][1], B[i][2] + dz - A[i][2])); }
  return { ang, dx, dy, dz, err };
}
const normPi2 = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
const angDelta = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
/* два преобразования подряд: сначала inner (B → A), затем outer (A → мир) */
function composeXf(outer, inner) {
  const c = Math.cos(outer.ang), s = Math.sin(outer.ang);
  return { ang: outer.ang + inner.ang, dx: c * inner.dx - s * inner.dy + outer.dx, dy: s * inner.dx + c * inner.dy + outer.dy, dz: outer.dz + inner.dz };
}
/* разброс точек связки поперёк их главной линии: почти одна линия → поворот определяется ненадёжно */
function spreadOf(P) {
  if (P.length < 3) return 0;
  let far = 0, a = P[0], b = P[0];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = dist(P[i], P[j]); if (d > far) { far = d; a = P[i]; b = P[j]; } }
  if (far < 1) return 0;
  const u = [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
  let h = 0; for (const p of P) h = Math.max(h, Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]));
  return h;
}
function matchPoints(A, B, tol = 30) {
  if (A.length < 3 || B.length < 3) return null;
  const pairs = P => { const out = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = d3(P[i], P[j]), xy = dist(P[i], P[j]); if (d > 300 && xy > 200) out.push({ i, j, d }); } return out.sort((a, b) => a.d - b.d); };
  const pa = pairs(A).slice(0, 6000), pb = pairs(B);
  const grid = new Map(), cell = 60, gk = (x, y, z) => x + ',' + y + ',' + z;
  A.forEach((p, i) => { const k = gk(...p.map(v => Math.floor(v / cell))); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const near = p => { const g = p.map(v => Math.floor(v / cell)); let best = -1, bd = tol; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const i of grid.get(gk(g[0] + x, g[1] + y, g[2] + z)) || []) { const d = d3(A[i], p); if (d < bd) { bd = d; best = i; } } return best; };
  let best = null, checks = 0; const cand = [];
  for (const a of pa) {
    let lo = 0, hi = pb.length; while (lo < hi) { const m = (lo + hi) >> 1; if (pb[m].d < a.d - tol) lo = m + 1; else hi = m; }
    for (let k = lo; k < pb.length && pb[k].d <= a.d + tol; k++) {
      const b = pb[k];
      for (const [bi, bj] of [[b.i, b.j], [b.j, b.i]]) {
        if (++checks > 400000) break;
        const A1 = A[a.i], A2 = A[a.j], B1 = B[bi], B2 = B[bj];
        if (Math.abs((A1[2] - B1[2]) - (A2[2] - B2[2])) > tol) continue;
        const ang = Math.atan2(A2[1] - A1[1], A2[0] - A1[0]) - Math.atan2(B2[1] - B1[1], B2[0] - B1[0]), c = Math.cos(ang), s = Math.sin(ang);
        const dx = A1[0] - (c * B1[0] - s * B1[1]), dy = A1[1] - (s * B1[0] + c * B1[1]), dz = A1[2] - B1[2];
        const inl = []; let sum = 0;
        for (let q = 0; q < B.length; q++) { const p = B[q], t = [c * p[0] - s * p[1] + dx, s * p[0] + c * p[1] + dy, p[2] + dz], i = near(t); if (i >= 0 && !inl.some(x => x[0] === i)) { inl.push([i, q]); sum += d3(A[i], t); } }
        if (inl.length < 3) continue;
        // кандидаты копятся по самим преобразованиям: так видно, встаёт ли помещение на это место не единственным образом
        const cur = { inl, sum, ang: normPi2(ang), dx, dy };
        const same = cand.find(o => Math.abs(angDelta(o.ang, cur.ang)) < 2 * D2R && Math.abs(o.dx - dx) < 100 && Math.abs(o.dy - dy) < 100);
        if (same) { if (inl.length > same.inl.length || (inl.length === same.inl.length && sum < same.sum - 1e-9)) Object.assign(same, cur); }
        else if (cand.length < 60) cand.push(cur);
        if (!best || inl.length > best.inl.length || (inl.length === best.inl.length && sum < best.sum - 1e-9)) best = cur;
      }
    }
  }
  if (!best) return null;
  const r = rigidFit(best.inl.map(x => A[x[0]]), best.inl.map(x => B[x[1]]));
  if (r.err > tol * 1.5) return null;
  // связка неоднозначна, если помещение так же хорошо встаёт и в другое положение (симметричный или почти прямой набор точек)
  let alt = null;
  for (const c of cand) {
    if (c === best || c.inl.length < best.inl.length) continue;
    if (Math.abs(angDelta(c.ang, best.ang)) < 2 * D2R && Math.abs(c.dx - best.dx) < 100 && Math.abs(c.dy - best.dy) < 100) continue;
    if (c.sum > best.sum + Math.max(6, best.sum * 1.5)) continue;
    if (!alt || c.sum < alt.sum) alt = c;
  }
  return { ...r, inl: best.inl, spread: Math.min(spreadOf(best.inl.map(x => A[x[0]])), spreadOf(best.inl.map(x => B[x[1]]))), ambiguous: !!alt };
}
/* связка ненадёжна: помещение встаёт не единственным образом, либо точки сошлись плохо */
function tieWeak(m) { return m.ambiguous || m.err > 12; }
function tieBetter(a, b) {
  const wa = tieWeak(a), wb = tieWeak(b); if (wa !== wb) return wb;
  if (a.inl.length !== b.inl.length) return a.inl.length > b.inl.length;
  if (Math.abs(a.err - b.err) > 0.05) return a.err < b.err;
  return a.spread > b.spread + 0.05;
}
function assemble(files) {
  files.forEach((f, i) => { f.ties = []; f.tieTo = null; f.tieWeak = false; f.placed = i === 0 || f.manual; if (i === 0 && !f.manual) { f.xf = { ang: 0, dx: 0, dy: 0, dz: 0 }; f.info = 'базовое помещение'; } });
  /* связки считаются в собственных координатах файлов и кешируются: результат не зависит от того,
     в каком порядке помещения встали на место. На каждом шаге берётся лучшая связка из всех возможных. */
  const cache = new Map();
  const pairMatch = (q, r) => { const k = q.id + '>' + r.id; if (!cache.has(k)) cache.set(k, matchPoints(q.pts, r.pts)); return cache.get(k); };
  for (; ;) {
    let best = null;
    for (const r of files) {
      if (r.placed) continue;
      for (const q of files) {
        if (!q.placed || q === r) continue;
        const m = pairMatch(q, r); if (!m) continue;
        if (!best || tieBetter(m, best.m)) best = { r, q, m };
      }
    }
    if (!best) break;
    const { r, q, m } = best;
    r.xf = composeXf(q.xf, { ang: m.ang, dx: m.dx, dy: m.dy, dz: m.dz }); r.placed = true;
    r.tieTo = q.id; r.tieWeak = tieWeak(m);
    r.info = `связано с «${q.name}» по ${m.inl.length} точкам, расхождение ${m.err.toFixed(1)} мм` + (r.tieWeak ? ' — связка ненадёжна, проверьте положение' : '');
    m.inl.forEach(([i, j]) => { q.ties.push(i); r.ties.push(j); });
  }
  // выравнивание всего объекта: главные оси стен → оси листа
  const segs = files.filter(f => f.placed).flatMap(f => worldLines(f)).filter(l => Math.abs(l[2] - l[5]) < 60 && Math.hypot(l[3] - l[0], l[4] - l[1]) > 300);
  let sx = 0, sy = 0; for (const l of segs) { const len = Math.hypot(l[3] - l[0], l[4] - l[1]), t = Math.atan2(l[4] - l[1], l[3] - l[0]); sx += len * Math.cos(4 * t); sy += len * Math.sin(4 * t); }
  const phi = segs.length ? Math.atan2(sy, sx) / 4 : 0;
  if (Math.abs(phi) > 1e-6) files.forEach(f => { if (!f.placed || f.manual) return; const c = Math.cos(-phi), s = Math.sin(-phi), { dx, dy } = f.xf; f.xf = { ang: f.xf.ang - phi, dx: c * dx - s * dy, dy: s * dx + c * dy, dz: f.xf.dz }; });
  let x = -Infinity;
  files.forEach(f => { if (f.placed) for (const l of f.raw) x = Math.max(x, xfPoint(f, l)[0], xfPoint(f, l.slice(3))[0]); });
  if (!isFinite(x)) x = 0;
  files.forEach(f => { if (!f.placed) { x += 2500; f.xf = { ang: 0, dx: x - Math.min(...f.raw.map(l => Math.min(l[0], l[3]))), dy: 0, dz: 0 }; f.info = 'точки связки не найдены — положение задайте вручную'; x += Math.max(...f.raw.map(l => Math.max(l[0], l[3]))) - Math.min(...f.raw.map(l => Math.min(l[0], l[3]))); } });
}
/* лучи прибора («паутина»): DST 360 и Disto пишут отдельную линию от станции к каждой измеренной точке —
   к коммуникациям, меткам, углам. Для помещения это не геометрия, а след прибора: в модель, на план,
   в развёртки и в DXF такие лучи не идут. Признак луча: длинная линия, выходящая из узла, где сходится
   много линий (станция), причём дальний её конец ни с чем не связан. Узел считаем станцией от 4 лучей —
   одиночная линия из угла комнаты под правило не подходит и остаётся на месте. */
function findRays(raw) {
  const K = 2, key = p => Math.round(p[0] / K) + ',' + Math.round(p[1] / K) + ',' + Math.round(p[2] / K);
  const ends = raw.map(l => [key(l), key(l.slice(3))]), deg = new Map();
  for (const [a, b] of ends) { deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
  const hubs = new Map();
  raw.forEach((l, i) => {
    if (Math.hypot(l[3] - l[0], l[4] - l[1], l[5] - l[2]) < 200) return;
    for (const [h, t] of [[ends[i][0], ends[i][1]], [ends[i][1], ends[i][0]]])
      if ((deg.get(h) || 0) >= 5 && (deg.get(t) || 0) <= 2) (hubs.get(h) || hubs.set(h, []).get(h)).push(i);
  });
  const out = new Set();
  for (const idx of hubs.values()) if (idx.length >= 4) for (const i of idx) out.add(i);
  return [...out].sort((a, b) => a - b);
}
/* мировые линии: z от пола своего помещения. Лучи прибора пропускаем, пока их не включили вручную */
function worldLines(f, withRays) {
  const off = new Set(f.off || []), out = [];
  if (!withRays && !f.keepRays) for (const i of f.rays || []) off.add(i);
  f.raw.forEach((l, i) => { if (off.has(i)) return; const a = xfPoint(f, l), b = xfPoint(f, l.slice(3)), w = [a[0], a[1], l[2] - f.floor, b[0], b[1], l[5] - f.floor]; w.i = i; out.push(w); });
  return out;
}
/* связные группы линий (концы ближе tol) */
function components(lines, tol, flat) {
  const par = lines.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  lines.forEach((l, i) => { for (const p of [l.slice(0, 3), l.slice(3, 6)]) { const g = [p[0], p[1], flat ? 0 : p[2]].map(v => Math.floor(v / tol)); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const o of grid.get(key(g[0] + a, g[1] + b, g[2] + c)) || []) { if (Math.hypot(o.p[0] - p[0], o.p[1] - p[1], flat ? 0 : o.p[2] - p[2]) <= tol) par[find(i)] = find(o.i); } const k = key(...g); (grid.get(k) || grid.set(k, []).get(k)).push({ i, p }); } });
  const m = new Map(); lines.forEach((l, i) => { const r = find(i); (m.get(r) || m.set(r, []).get(r)).push(l); });
  return [...m.values()];
}
/* зигзаг-сканы плоскостей (пол, стена, потолок): цепочки с острыми разворотами. В построении не участвуют */
function splitScans(wl) {
  const tol = 15, nodes = [], key = p => { let i = nodes.findIndex(n => Math.hypot(n.p[0] - p[0], n.p[1] - p[1], n.p[2] - p[2]) < tol); if (i < 0) { i = nodes.length; nodes.push({ p, e: [] }); } return i; };
  const L = wl.map(l => ({ l, a: key(l.slice(0, 3)), b: key(l.slice(3, 6)), len: Math.hypot(l[3] - l[0], l[4] - l[1], l[5] - l[2]) }));
  L.forEach((s, k) => { nodes[s.a].e.push(k); nodes[s.b].e.push(k); });
  const scan = new Set(), slant = s => { const xy = Math.hypot(s.l[3] - s.l[0], s.l[4] - s.l[1]), dz = Math.abs(s.l[5] - s.l[2]); return xy > 60 && dz > 80 && dz / xy > 0.18 && dz / xy < 12; };
  const free = i => nodes[i].e.length === 1;
  nodes.forEach((n, ni) => {
    if (n.e.length !== 2) return; const [s1, s2] = n.e.map(k => L[k]); if (s1.len < 60 || s2.len < 60) return;
    const away = s => { const o = nodes[s.a === ni ? s.b : s.a].p; return [0, 1, 2].map(k => (o[k] - n.p[k]) / s.len); };
    const u1 = away(s1), u2 = away(s2), c = u1[0] * u2[0] + u1[1] * u2[1] + u1[2] * u2[2];
    const iso = free(s1.a === ni ? s1.b : s1.a) && free(s2.a === ni ? s2.b : s2.a);          // одиночная «галочка»
    if (c > 0.17 || (slant(s1) && slant(s2)) || (iso && c < -0.17 && c > -0.87)) n.e.forEach(k => scan.add(k));   // острый разворот, наклонный зигзаг, тупая галочка
    // поворот в узле (не прямой угол и не прямая): нормаль плоскости поворота — для поиска чередования «влево-вправо»
    if (c < -0.17 && c > -0.985) { const t = [-u1[0], -u1[1], -u1[2]]; n.turn = [t[1] * u2[2] - t[2] * u2[1], t[2] * u2[0] - t[0] * u2[2], t[0] * u2[1] - t[1] * u2[0]]; }
  });
  // зигзаг с тупыми углами: соседние узлы одного отрезка поворачивают в разные стороны
  L.forEach((s, k) => { const A = nodes[s.a].turn, B = nodes[s.b].turn; if (!A || !B) return; const la = Math.hypot(...A), lb = Math.hypot(...B); if ((A[0] * B[0] + A[1] * B[1] + A[2] * B[2]) / (la * lb) < -0.7) { scan.add(k); for (const e of nodes[s.a].e.concat(nodes[s.b].e)) scan.add(e); } });
  return { scans: L.filter((_, k) => scan.has(k)).map(s => s.l), rest: L.filter((_, k) => !scan.has(k)).map(s => s.l) };
}
/* маленькие замкнутые фигуры (подрозетник, вывод, люк) → точечные коммуникации */
function smallFeatures(wl) {
  const pts = [], used = new Set();
  for (const comp of components(wl, 12)) {
    if (comp.length < 2 || comp.some(l => Math.hypot(l[3] - l[0], l[4] - l[1], l[5] - l[2]) > 350)) continue;
    const xs = comp.flatMap(l => [l[0], l[3]]), ys = comp.flatMap(l => [l[1], l[4]]), zs = comp.flatMap(l => [l[2], l[5]]);
    const ex = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs)];
    if (Math.max(...ex) > 400 || Math.max(...ex) < 15) continue;
    const c = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, (Math.max(...zs) + Math.min(...zs)) / 2], horiz = ex[2] < 20;
    pts.push({ p: c, w: Math.round(horiz ? Math.max(ex[0], ex[1]) : Math.hypot(ex[0], ex[1])), h: Math.round(horiz ? Math.min(ex[0], ex[1]) : ex[2]), key: 'p' + comp[0].i });
    comp.forEach(l => used.add(l));
  }
  return { pts, rest: wl.filter(l => !used.has(l)) };
}
