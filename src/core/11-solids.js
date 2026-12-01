/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ 3D: грани */
function solids(model, cfg = DEF, opt = {}) {
  const faces = []; const { walls, loops, openings, comms } = model;
  const box = (q, z0, z1, tag, col) => { // q: 4 точки плана
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; faces.push({ p: [[...a, z0], [...b, z0], [...b, z1], [...a, z1]], tag, col }); }
    faces.push({ p: q.map(v => [...v, z1]), tag, col, top: true });
  };
  for (const l of loops) {
    const ws = l.walls.map(id => walls.find(w => w.id === id)), poly = loopPoly(l, walls);
    if (l.closed && l.kind === 'room') faces.push({ p: poly.map(v => [...v, 0]), tag: l.id, col: 'floor', floor: true });
    if (l.kind === 'box' && l.closed) { const n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; faces.push({ p: [[...a, 0], [...b, 0], [...b, l.h], [...a, l.h]], tag: l.id, col: 'box' }); } faces.push({ p: poly.map(v => [...v, l.h]), tag: l.id, col: 'box', top: true }); continue; }
    if (opt.noWalls) { for (const w of ws) for (const o of openings.filter(o => o.wall === w.id && !surfOpen(o))) if (o.kind !== 'passage') faces.push({ p: [[...wallAt(w, o.s0, w.t / 2), o.bottom], [...wallAt(w, o.s1, w.t / 2), o.bottom], [...wallAt(w, o.s1, w.t / 2), o.bottom + o.h], [...wallAt(w, o.s0, w.t / 2), o.bottom + o.h]], tag: o.id, col: o.kind === 'window' ? 'glass' : 'door', thin: true }); continue; }
    const outer = outerCorners(l, walls);
    ws.forEach((w, k) => {
      if (w.ghost && w.tSrc !== 'задано') return;    // перемычка замыкания контура — не стена, объёма у неё нет
      const L = wallLen(w), H = w.h || l.h, ops = openings.filter(o => o.wall === w.id).sort((a, b) => a.s0 - b.s0);
      const qd = (s0, s1) => [s0 <= 0.5 ? w.a : wallAt(w, s0), s1 >= L - 0.5 ? w.b : wallAt(w, s1), s1 >= L - 0.5 ? outer[k][1] : wallAt(w, s1, w.t), s0 <= 0.5 ? outer[k][0] : wallAt(w, s0, w.t)];
      if (w.t <= 0) { // без толщины — плоскость
        let s = 0; for (const o of ops.concat([{ s0: L, s1: L }])) { if (o.s0 > s) faces.push({ p: [[...wallAt(w, s), 0], [...wallAt(w, o.s0), 0], [...wallAt(w, o.s0), H], [...wallAt(w, s), H]], tag: w.id, col: 'wall' }); if (o.s1 < L) { if (o.bottom > 0) faces.push({ p: [[...wallAt(w, o.s0), 0], [...wallAt(w, o.s1), 0], [...wallAt(w, o.s1), o.bottom], [...wallAt(w, o.s0), o.bottom]], tag: w.id, col: 'wall' }); if (o.bottom + o.h < H) faces.push({ p: [[...wallAt(w, o.s0), o.bottom + o.h], [...wallAt(w, o.s1), o.bottom + o.h], [...wallAt(w, o.s1), H], [...wallAt(w, o.s0), H]], tag: w.id, col: 'wall' }); } s = Math.max(s, o.s1); }
        return;
      }
      let s = 0;
      for (const o of ops) { if (surfOpen(o)) continue; if (o.s0 > s) box(qd(s, o.s0), 0, H, w.id, 'wall'); if (o.bottom > 0) box(qd(o.s0, o.s1), 0, o.bottom, w.id, 'wall'); if (o.bottom + o.h < H) box(qd(o.s0, o.s1), o.bottom + o.h, H, w.id, 'wall'); if (o.kind !== 'passage') faces.push({ p: [[...wallAt(w, o.s0, w.t / 2), o.bottom], [...wallAt(w, o.s1, w.t / 2), o.bottom], [...wallAt(w, o.s1, w.t / 2), o.bottom + o.h], [...wallAt(w, o.s0, w.t / 2), o.bottom + o.h]], tag: o.id, col: o.kind === 'window' ? 'glass' : 'door', thin: true }); s = o.s1; }
      if (s < L) box(qd(s, L), 0, H, w.id, 'wall');
      for (const o of ops.filter(surfOpen)) faces.push({ p: [[...wallAt(w, o.s0, -2), o.bottom], [...wallAt(w, o.s1, -2), o.bottom], [...wallAt(w, o.s1, -2), o.bottom + o.h], [...wallAt(w, o.s0, -2), o.bottom + o.h]], tag: o.id, col: 'hatch', thin: true });
    });
  }
  for (const c of comms) {
    const hw = (c.w || c.size || 60) / 2, hh = (c.h || c.size || 60) / 2, e = Math.max(0.1, c.ext ?? 1);
    if (c.surface === 'wall') {
      const w = walls.find(q => q.id === c.wall); if (!w) continue;
      const q = [wallAt(w, c.s - hw, 0), wallAt(w, c.s + hw, 0), wallAt(w, c.s + hw, -e), wallAt(w, c.s - hw, -e)];
      box(q, c.z - hh, c.z + hh, c.id, 'comm');
    } else {
      const l = loops.find(v => v.id === c.loop), H = c.z && c.surface === 'ceiling' ? c.z : l?.h ?? 2700;
      for (const q of commQuads(c)) { if (c.surface === 'floor') box(q, 0, e, c.id, 'comm'); else box(q, H - e, H, c.id, 'comm'); }
    }
  }
  for (const v of model.over || []) {
    if ((v.kind === 'podium' || v.kind === 'wall') && v.pts?.length >= 3) { // подиум и стенной ригель: от пола до своей высоты
      const n = v.pts.length; for (let i = 0; i < n; i++) { const a = v.pts[i], b = v.pts[(i + 1) % n]; faces.push({ p: [[...a, 0], [...b, 0], [...b, v.z], [...a, v.z]], tag: v.id, col: v.kind === 'wall' ? 'beam' : 'podium' }); }
      faces.push({ p: v.pts.map(p => [...p, v.z]), tag: v.id, col: v.kind === 'wall' ? 'beam' : 'podium', top: true }); continue;
    }
    if (v.kind !== 'beam' && v.kind !== 'wall' && v.pts?.length >= 2) { const n = v.pts.length; for (let i = 0; i < (v.kind === 'line' ? n - 1 : n); i++) { const a = v.pts[i], b = v.pts[(i + 1) % n]; faces.push({ p: [[...a, v.z], [...b, v.z]], tag: v.id, col: 'contour', edge: true }); } continue; }
    if (!v.pts || v.pts.length < 3) continue;
    const n = v.pts.length; for (let i = 0; i < n; i++) { const a = v.pts[i], b = v.pts[(i + 1) % n]; faces.push({ p: [[...a, v.z], [...b, v.z], [...b, v.h], [...a, v.h]], tag: v.id, col: 'beam' }); }
    faces.push({ p: v.pts.map(p => [...p, v.z]), tag: v.id, col: 'beam', top: true });
  }
  for (const o of openings) {
    if (o.kind !== 'window' || o.sill === false) continue; const w = walls.find(q => q.id === o.wall); if (!w) continue;
    const ext = o.sillExt ?? cfg.sillExt, ov = o.sillOver ?? cfg.sillOver, d = o.depth || w.t * 0.4;
    box([wallAt(w, o.s0 - ext, -ov), wallAt(w, o.s1 + ext, -ov), wallAt(w, o.s1 + ext, Math.min(d, ov)), wallAt(w, o.s0 - ext, Math.min(d, ov))], o.bottom - 30, o.bottom, o.id, 'sill');
    box([wallAt(w, o.s0, 0), wallAt(w, o.s1, 0), wallAt(w, o.s1, d), wallAt(w, o.s0, d)], o.bottom - 30, o.bottom, o.id, 'sill');
  }
  return faces;
}
/* ---- стены «по замеру»: треугольники по реальным линиям пола и потолка, каждый выдавлен на тех. толщину
   (тот же принцип, что у скрипта Базиса «Триангулярное построение стен»: полоса между цепочками, диагональ — по кратчайшему 3D-расстоянию) */
function zipper(A, B) {
  const t = [], d3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); let i = 0, j = 0;
  while (i < A.length - 1 && j < B.length - 1) { if (d3(A[i + 1], B[j]) <= d3(A[i], B[j + 1])) { t.push([A[i], A[i + 1], B[j]]); i++; } else { t.push([A[i], B[j], B[j + 1]]); j++; } }
  while (i < A.length - 1) { t.push([A[i], A[i + 1], B[B.length - 1]]); i++; }
  while (j < B.length - 1) { t.push([A[A.length - 1], B[j], B[j + 1]]); j++; }
  return t;
}
function triWalls(model, techT = 1) {
  const out = [], { walls, loops, openings } = model;
  for (const l of loops) {
    if (l.kind !== 'room') continue;
    for (const id of l.walls) {
      const w = walls.find(x => x.id === id), L = wallLen(w), u = wallU(w), H = w.h || l.h, sOf = p => dot(u, [p[0] - w.a[0], p[1] - w.a[1]]);
      const chain = (raw, zDef) => { // точки замера вдоль стены + углы стены
        const pts = (raw || []).map(p => ({ s: sOf(p), p })).filter(q => q.s > 30 && q.s < L - 30).sort((a, b) => a.s - b.s), out2 = [];
        for (const q of pts) if (!out2.length || q.s - out2[out2.length - 1].s > 20) out2.push(q);
        const zEnd = k => out2.length ? out2[k === 0 ? 0 : out2.length - 1].p[2] : zDef;
        return [{ s: 0, p: [w.a[0], w.a[1], (raw?.length ? Math.min(...raw.map(p => Math.abs(sOf(p)) < 80 ? p[2] : Infinity)) : Infinity) < Infinity ? raw.filter(p => Math.abs(sOf(p)) < 80)[0][2] : zEnd(0)] }, ...out2, { s: L, p: [w.b[0], w.b[1], raw?.some(p => Math.abs(sOf(p) - L) < 80) ? raw.find(p => Math.abs(sOf(p) - L) < 80)[2] : zEnd(1)] }];
      };
      const F = chain(w.rawF, 0), Cc = w.h ? F.map(q => ({ s: q.s, p: [q.p[0], q.p[1], w.h] })) : chain(w.rawC, H);
      const cut = (ch, a, b) => { const at = s => { for (let i = 1; i < ch.length; i++) if (ch[i].s >= s) { const A = ch[i - 1], B = ch[i], t = (s - A.s) / ((B.s - A.s) || 1); return A.p.map((v, k) => v + (B.p[k] - v) * t); } return ch[ch.length - 1].p; }; return [at(a), ...ch.filter(q => q.s > a + 1 && q.s < b - 1).map(q => q.p), at(b)]; };
      const ops = openings.filter(o => o.wall === id && !surfOpen(o)).sort((a, b) => a.s0 - b.s0), tris = []; let s = 0;
      for (const o of ops.concat([{ s0: L, s1: L }])) {
        if (o.s0 > s + 1) tris.push(...zipper(cut(F, s, o.s0), cut(Cc, s, o.s0)));
        if (o.s1 > o.s0 && o.s0 < L) {
          const f = cut(F, o.s0, o.s1), c = cut(Cc, o.s0, o.s1);
          if (o.bottom > 0) tris.push(...zipper(f, f.map(p => [p[0], p[1], o.bottom])));
          if (o.bottom + o.h < H) tris.push(...zipper(c.map(p => [p[0], p[1], o.bottom + o.h]), c));
        }
        s = Math.max(s, o.s1);
      }
      for (const t of tris) { // выдавливание треугольника наружу (в тело стены)
        const e1 = [0, 1, 2].map(k => t[1][k] - t[0][k]), e2 = [0, 1, 2].map(k => t[2][k] - t[0][k]);
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const ln = Math.hypot(...n); if (ln < 1) continue;
        n = n.map(v => v / ln); if (n[0] * w.out[0] + n[1] * w.out[1] < 0) n = n.map(v => -v);
        const o = t.map(p => p.map((v, k) => v + n[k] * techT));
        out.push({ p: t, tag: w.id, col: 'tri' }, { p: o, tag: w.id, col: 'tri' });
        for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; out.push({ p: [a, b, o[(k + 1) % 3], o[k]], tag: w.id, col: 'tri' }); }
      }
    }
  }
  return out;
}
/* прямоугольник коммуникации пола/потолка (с поворотом для линейных) */
function commQuads(c) {   // ломаная полоса → четырёхугольники по отрезкам (стыки — по биссектрисе)
  if (!c.path) return [commRect(c)];
  const P = c.path, h = (c.wid || 30) / 2, n = P.length, out = [];
  const off = (i, sg) => { // точка смещения на стыке i
    const a = P[Math.max(0, i - 1)], b = P[i], d = P[Math.min(n - 1, i + 1)];
    const n1 = i > 0 ? dirN(Math.atan2(b[1] - a[1], b[0] - a[0])) : null, n2 = i < n - 1 ? dirN(Math.atan2(d[1] - b[1], d[0] - b[0])) : null;
    if (!n1 || !n2) { const m = n1 || n2; return [b[0] + m[0] * h * sg, b[1] + m[1] * h * sg]; }
    const m = [n1[0] + n2[0], n1[1] + n2[1]], k = (m[0] * n1[0] + m[1] * n1[1]) || 1; return [b[0] + m[0] / k * h * sg, b[1] + m[1] / k * h * sg];
  };
  for (let i = 0; i < n - 1; i++) out.push([off(i, -1), off(i + 1, -1), off(i + 1, 1), off(i, 1)]);
  return out;
}
function commOutline(c) { if (!c.path) return commRect(c); const q = commQuads(c); return q.map(v => v[0]).concat([q[q.length - 1][1], q[q.length - 1][2]], q.slice().reverse().map(v => v[3])); }
function commRect(c) {
  const hw = (c.linear ? c.len : c.w || c.size || 60) / 2, hh = (c.linear ? c.wid : c.h || c.size || 60) / 2, u = dirU(c.ang || 0), n = dirN(c.ang || 0), [x, y] = c.p;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => [x + u[0] * a + n[0] * b, y + u[1] * a + n[1] * b]);
}
/* наружные углы со смещением на толщину каждой стены (митра) */
function outerCorners(l, walls) {
  const ws = l.walls.map(id => walls.find(w => w.id === id)), n = ws.length;
  const off = w => { const o = w.out; return { ang: w.ang, c: dot(dirN(w.ang), [w.a[0] + o[0] * w.t, w.a[1] + o[1] * w.t]) }; };
  return ws.map((w, k) => {
    const prev = ws[(k - 1 + n) % n], next = ws[(k + 1) % n], me = off(w);
    let A = (l.closed || k > 0) ? intersect(off(prev).ang, off(prev).c, me.ang, me.c) : null;
    let B = (l.closed || k < n - 1) ? intersect(me.ang, me.c, off(next).ang, off(next).c) : null;
    if (!A || dist(A, w.a) > w.t * 6 + 400) A = wallAt(w, 0, w.t);
    if (!B || dist(B, w.b) > w.t * 6 + 400) B = wallAt(w, wallLen(w), w.t);
    return [A, B];
  });
}
