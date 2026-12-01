/* © 2026 David Sichynava Все права защищены. */
function sameLine(a, b) { if (angDiff(a.ang, b.ang) > 1 * D2R) return false; const m = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]; return segProj(m, a.a, a.b).d < 40; }
function removeOverlaps(ops, wall, s0, s1) { for (let i = ops.length - 1; i >= 0; i--) if (ops[i].wall === wall && ops[i].s0 < s1 && ops[i].s1 > s0) ops.splice(i, 1); }
function loopPoly(l, walls) { const ws = l.walls.map(id => walls.find(w => w.id === id)).filter(Boolean); const v = ws.map(w => w.a); if (!l.closed && ws.length) v.push(ws[ws.length - 1].b); return v; }

/* пересчёт углов контура после правки линий стен */
function recomputeLoop(l, walls) {
  const ws = l.walls.map(id => walls.find(w => w.id === id)), n = ws.length;
  for (let k = 0; k < n; k++) {
    const w = ws[k], prev = ws[(k - 1 + n) % n], next = ws[(k + 1) % n];
    if (l.closed || k > 0) { const X = intersect(prev.ang, prev.c, w.ang, w.c); if (X && dist(X, w.a) < 8000) w.a = X; }
    if (l.closed || k < n - 1) { const X = intersect(w.ang, w.c, next.ang, next.c); if (X && dist(X, w.b) < 8000) w.b = X; }
    if (!l.closed && (k === 0 || k === n - 1)) { // свободный конец: проекция на линию
      const u = dirU(w.ang), nn = dirN(w.ang), pr = p => { const s = dot(u, p); return [u[0] * s + nn[0] * w.c, u[1] * s + nn[1] * w.c]; };
      if (k === 0) w.a = pr(w.a); if (k === n - 1) w.b = pr(w.b);
    }
  }
  const poly = loopPoly(l, walls), ccw = area(poly) > 0;
  for (const w of ws) { const u = wallU(w); w.out = ccw ? [u[1], -u[0]] : [-u[1], u[0]]; if (l.kind === 'box') w.out = [-w.out[0], -w.out[1]]; }
  if (l.closed) { l.area = Math.abs(area(poly)) / 1e6; l.cen = centroid(poly); l.areaEst = false; }
  else { const e = openArea(poly, ws); l.area = e.area; l.cen = e.cen; l.areaEst = true; }
}
/* незамкнутый контур: площадь считается всегда — контур мысленно замыкается по крайним (наиболее удалённым) точкам;
   одна стена (или цепочка почти по прямой) — вымышленная ширина не меньше 1 м */
function openArea(poly, ws) {
  const n = poly.length; let far = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) far = Math.max(far, dist(poly[i], poly[j]));
  const segX = (p, q, r, s2) => { const d = (q[0] - p[0]) * (s2[1] - r[1]) - (q[1] - p[1]) * (s2[0] - r[0]); if (Math.abs(d) < 1e-9) return false; const t = ((r[0] - p[0]) * (s2[1] - r[1]) - (r[1] - p[1]) * (s2[0] - r[0])) / d, u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; };
  let simple = n >= 3; for (let i = 0; simple && i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (segX(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) { simple = false; break; } }
  let pts = poly;
  if (n >= 3 && !simple) { // самопересечение — выпуклая оболочка крайних точек
    const P = poly.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    pts = lo.slice(0, -1).concat(up.slice(0, -1));
  }
  let A = n >= 3 ? Math.abs(area(pts)) / 1e6 : 0, cen = n >= 3 && A > 0 ? centroid(pts) : null;
  const minA = far / 1000;   // ширина не меньше 1 м
  if (A < minA) { A = minA; if (!cen) { const m = [(poly[0][0] + poly[n - 1][0]) / 2, (poly[0][1] + poly[n - 1][1]) / 2], w = ws[0], o = w?.out || [0, 0]; cen = [m[0] - o[0] * 500, m[1] - o[1] * 500]; } }
  return { area: A, cen };
}
/* сведение стен: параллельные линии, отличающиеся меньше допуска (3 мм), становятся одной линией;
   наружные грани соседних стен по одной линии (разная толщина) — одной гранью (допуск weldOut) */
function weldWalls(walls, loops, cfg) {
  const rooms = new Set(loops.filter(l => l.kind === 'room').map(l => l.id)), ws = walls.filter(w => rooms.has(w.loop)), dirty = new Set();
  const mid = w => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], gapAlong = (a, b) => { const u = wallU(a), a0 = dot(u, a.a), a1 = dot(u, a.b), b0 = dot(u, b.a), b1 = dot(u, b.b); return Math.max(Math.min(a0, a1), Math.min(b0, b1)) - Math.min(Math.max(a0, a1), Math.max(b0, b1)); };
  if (cfg.weldTol > 0) for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i], b = ws[j]; if (angDiff(a.ang, b.ang) > 0.5 * D2R) continue;
    const n = dirN(a.ang), d = dot(n, mid(b)) - a.c; if (Math.abs(d) > cfg.weldTol || Math.abs(d) < 1e-6) continue;
    if (dot(a.out || [0, 0], b.out || [0, 0]) < 0.9 || gapAlong(a, b) > 1500) continue;
    const La = wallLen(a), Lb = wallLen(b), nc = a.c + d * Lb / (La + Lb), bc = b.c;
    a.c = nc; b.c = nc + (bc - (nc - d * Lb / (La + Lb) + d)); dirty.add(a.loop); dirty.add(b.loop);
  }
  for (const id of dirty) { const l = loops.find(q => q.id === id); if (l) recomputeLoop(l, walls); }
  if (cfg.weldOut > 0) for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i], b = ws[j]; if (angDiff(a.ang, b.ang) > 0.5 * D2R || !a.out || !b.out || dot(a.out, b.out) < 0.98 || gapAlong(a, b) > 600) continue;
    const oa = a.t, ob = dot(a.out, [b.a[0] - a.a[0], b.a[1] - a.a[1]]) + b.t, df = oa - ob;
    if (Math.abs(df) < 0.5 || Math.abs(df) > cfg.weldOut) continue;
    const ch = (w, v) => { if (w.tSrc === 'задано') return false; w.t = Math.round(v); w.tSrc = 'по смежной стене'; return true; };
    const aDef = a.tSrc === 'по умолчанию', bDef = b.tSrc === 'по умолчанию';
    if (aDef && !bDef) ch(a, a.t - df) || ch(b, b.t + df); else if (bDef && !aDef) ch(b, b.t + df) || ch(a, a.t - df); else if (wallLen(a) <= wallLen(b)) ch(a, a.t - df) || ch(b, b.t + df); else ch(b, b.t + df) || ch(a, a.t - df);
  }
}
const wallLen = w => dist(w.a, w.b);
function wallU(w) { const L = wallLen(w) || 1; return [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L]; }
function wallAt(w, s, depth = 0) { const u = wallU(w), o = w.out || [0, 0]; return [w.a[0] + u[0] * s + o[0] * depth, w.a[1] + u[1] * s + o[1] * depth]; }

/* толщина по соседнему помещению (параллельная стена с обратной нормалью) */
function inferThickness(walls, loops, cfg) {
  const kind = id => loops.find(l => l.id === id)?.kind;
  for (const w of walls) {
    if (kind(w.loop) !== 'room' || w.tSrc === 'задано') continue;
    const u = wallU(w), L = wallLen(w), s0 = dot(u, w.a);
    let best = null;
    for (const v of walls) {
      if (v === w || v.loop === w.loop || kind(v.loop) !== 'room') continue;
      if (angDiff(v.ang, w.ang) > 1.5 * D2R || dot(v.out, w.out) > -0.95) continue;
      const d = dot(w.out, [v.a[0] - w.a[0], v.a[1] - w.a[1]]);
      if (d < cfg.thickMin || d > cfg.thickMax) continue;
      const va = dot(u, v.a) - s0, vb = dot(u, v.b) - s0, ov = Math.min(L, Math.max(va, vb)) - Math.max(0, Math.min(va, vb));
      if (ov < Math.min(300, 0.3 * Math.min(L, wallLen(v)))) continue;
      if (!best || d < best.d) best = { d, v };
    }
    if (best) { w.t = Math.round(best.d); w.tSrc = 'по соседнему помещению'; w.pair = best.v.id; }
  }
}

/* помещение в точке: сначала контур, внутри которого точка; иначе ближайшее, но не дальше maxD.
   Раньше элемент, нарисованный вне контура, доставался «первому попавшемуся» помещению и уезжал в его лист PDF. */
function roomAt(m, p, maxD = 2500) {
  const rooms = (m.loops || []).filter(l => l.kind === 'room');
  for (const l of rooms) if (l.closed && inside(p, loopPoly(l, m.walls))) return l;
  let best = null, bd = maxD;
  for (const l of rooms) { const poly = loopPoly(l, m.walls), n = poly.length; for (let i = 0; i < n; i++) { const d = segProj(p, poly[i], poly[(i + 1) % n]).d; if (d < bd) { bd = d; best = l; } } }
  return best;
}
