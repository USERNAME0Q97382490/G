/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ над головой: ригели, контуры потолка,
   линейные светильники; и швы/разметка у пола. Всё, что не стало стеной и лежит выше overMinZ. */

/* описание связной группы линий: направление, габариты, замкнутый контур */
function describeComp(segs) {
  const f = fitPiece(segs), u = dirU(f.ang), n = dirN(f.ang), pts = segs.flatMap(q => [q.a, q.b]);
  const us = pts.map(p => dot(u, p)), ns = pts.map(p => dot(n, p));
  const s0 = Math.min(...us), s1 = Math.max(...us), n0 = Math.min(...ns), n1 = Math.max(...ns);
  const zs = segs.flatMap(q => [q.z]), P = (s, t) => [u[0] * s + n[0] * t, u[1] * s + n[1] * t];
  return {
    segs, ang: f.ang, u, n, s0, s1, n0, n1, L: s1 - s0, W: n1 - n0,
    z0: Math.min(...zs), z1: Math.max(...zs), P, poly: cyclePts(segs),
    cen: P((s0 + s1) / 2, (n0 + n1) / 2), mid: (n0 + n1) / 2, len: segs.reduce((a, q) => a + q.len, 0)
  };
}
/* замкнутая цепочка точек, если группа образует кольцо */
function cyclePts(segs) {
  const nodes = [], id = p => { let i = nodes.findIndex(q => dist(q.p, p) < 40); if (i < 0) { i = nodes.length; nodes.push({ p, e: [] }); } return i; };
  for (const q of segs) { const a = id(q.a), b = id(q.b); if (a === b) continue; nodes[a].e.push(b); nodes[b].e.push(a); }
  if (nodes.length < 3 || nodes.some(n => n.e.length !== 2)) return null;
  const out = [0]; let prev = 0, cur = nodes[0].e[0];
  while (cur !== 0 && out.length <= nodes.length) { out.push(cur); const nx = nodes[cur].e[0] === prev ? nodes[cur].e[1] : nodes[cur].e[0]; prev = cur; cur = nx; }
  return out.length === nodes.length ? out.map(i => nodes[i].p) : null;
}
const rectOf = (it, a, b, t0, t1) => [it.P(a, t0), it.P(b, t0), it.P(b, t1), it.P(a, t1)];
/* габарит контура: ригель снимается прямоугольником (4 стороны, иногда 3) — рисуем его по габариту,
   направление берём по самой длинной стороне и доворачиваем к осям объекта */
function rectHull(pts, phi) {
  if (!pts || pts.length < 3) return pts;
  let ang = 0, best = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = dist(a, b); if (L > best) { best = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
  ang = normPi(ang);
  if (phi != null && angDiff(ang, phi) < 3 * D2R) { let d = phi - ang; while (d > Math.PI / 2) d -= Math.PI; while (d < -Math.PI / 2) d += Math.PI; ang += d; }
  const u = dirU(ang), n = dirN(ang), us = pts.map(p => dot(u, p)), ns = pts.map(p => dot(n, p));
  const u0 = Math.min(...us), u1 = Math.max(...us), n0 = Math.min(...ns), n1 = Math.max(...ns);
  const P = (a, b) => [Math.round(u[0] * a + n[0] * b), Math.round(u[1] * a + n[1] * b)];
  return [P(u0, n0), P(u1, n0), P(u1, n1), P(u0, n1)];
}
/* контур ригеля: не больше четырёх сторон и не больше двух направлений — зигзаг скана так не выглядит */
function rectLike(segs) {
  if (!segs.length || segs.length > 4) return false;
  const dirs = []; for (const s of segs) { if (!dirs.some(a => angDiff(a, s.ang) < 6 * D2R)) dirs.push(s.ang); }
  return dirs.length <= 2;
}

function detectOverhead(x, walls, loops, comms, over, cfg, rep) {
  const H = x.H, ls = loops.filter(l => l.file === x.f.id);
  const ws = ls.flatMap(l => l.walls.map(id => walls.find(w => w.id === id))).filter(Boolean);
  const pool = x.left.concat(x.mids.filter(m => !m.used), x.shorts || []);
  const roomOf = p => roomAt({ loops: ls, walls }, p, 1e7) || ls[0];   // ближайшее помещение файла, а не первое в списке
  const idOf = it => 'v' + x.f.key + '_' + (it.segs[0].src?.i ?? Math.round(it.cen[0]) + '_' + Math.round(it.cen[1]));
  const items = [], seams = [];

  /* группы ищутся по уровням: иначе линия пола, попавшая в тот же угол, что и кромка ригеля,
     склеивалась с его контуром (z не учитывался) и вся группа отбрасывалась как «низкая» */
  const bands = [], byZ = pool.slice().sort((a0, b0) => a0.z - b0.z);
  for (const q of byZ) { const g = bands[bands.length - 1]; if (g && q.z - g.z1 <= 260) { g.q.push(q); g.z1 = q.z; } else bands.push({ q: [q], z1: q.z }); }
  for (const band of bands) for (const comp of components(band.q.map(q => { const l = [q.a[0], q.a[1], q.z, q.b[0], q.b[1], q.z]; l.q = q; return l; }), 40, true)) {
    const segs = comp.map(l => l.q), it = describeComp(segs);
    if (it.z1 < cfg.floorTol) { seams.push(it); continue; }          // швы плитки, разметка
    if (it.z0 < cfg.overMinZ) continue;                               // мебель, подоконники и прочее — не трогаем
    if (it.z0 >= H - 150) { const rb = ribbonOf(segs); if (rb) { addRibbon(it, rb); continue; } }   // узкая полоса (Г, П, прямая) — светильник/профиль
    if (it.poly && it.z0 >= H - 60 && polyThin(it)) { addLinear(it, 'Светильник линейный'); continue; } // узкий замкнутый контур на потолке
    items.push(it);
  }

  /* 1) пара параллельных линий под потолком = ригель (измерены два его ребра, торцы не сняты) */
  const used = new Set();
  for (let i = 0; i < items.length; i++) {
    const A = items[i]; if (used.has(A) || A.poly || A.W > 200) continue;
    let best = null;
    for (let j = i + 1; j < items.length; j++) {
      const B = items[j]; if (used.has(B) || B.poly || B.W > 200) continue;
      if (angDiff(A.ang, B.ang) > 4 * D2R || Math.abs(A.z0 - B.z0) > 600) continue;   // кромка низа и примыкание к потолку — разная высота
      const d = Math.abs(dot(A.n, B.cen) - dot(A.n, A.cen));
      if (d < cfg.beamMinW || d > cfg.beamMaxW) continue;           // уже 100 мм — профиль светильника, шире 900 мм — не ригель
      const bs = [dot(A.u, B.P(B.s0, B.mid)), dot(A.u, B.P(B.s1, B.mid))];
      const ov = Math.min(A.s1, Math.max(...bs)) - Math.max(A.s0, Math.min(...bs));
      if (ov < 0.5 * Math.min(A.L, B.L)) continue;
      if (!best || d < best.d) best = { B, d, ov };
    }
    if (!best) continue;
    used.add(A); used.add(best.B);
    const t = dot(A.n, best.B.cen) - dot(A.n, A.cen), lo = Math.max(A.s0, Math.min(dot(A.u, best.B.P(best.B.s0, best.B.mid)), dot(A.u, best.B.P(best.B.s1, best.B.mid))));
    const hi = Math.min(A.s1, Math.max(dot(A.u, best.B.P(best.B.s0, best.B.mid)), dot(A.u, best.B.P(best.B.s1, best.B.mid))));
    const m = A.mid, z = Math.min(A.z0, best.B.z0), atCeil = z >= H - 40;
    push(A, rectOf(A, Math.min(A.s0, lo), Math.max(A.s1, hi), m, m + t), atCeil ? H - cfg.beamDrop : z, 'beam', atCeil ? 'два ребра в плоскости потолка — низ уточнить' : 'по двум рёбрам замера');
  }

  /* 2) одиночные группы */
  for (const it of items) {
    if (used.has(it)) continue;
    const atCeil = it.z0 >= H - 40;
    if (it.poly) {
      const A = Math.abs(area(it.poly)) / 1e6, room = roomOf(it.cen), side = Math.min(it.L, it.W);
      if (atCeil && (A > 0.5 * (room?.area || 1e9) || side > 1800))
        over.push({ id: idOf(it), file: x.f.id, loop: room?.id, kind: 'contour', pts: it.poly, z: Math.round(it.z0), h: Math.round(H), auto: true, note: 'контур в плоскости потолка' });
      else
        push(it, it.poly, atCeil ? H - cfg.beamDrop : it.z0, 'beam', atCeil ? 'контур на потолке, низ уточнить' : 'замкнутый контур замера');
      continue;
    }
    // одиночная линия у потолка — линейный светильник (LED), а не ригель
    if (it.z0 >= H - cfg.ceilTol && it.W < 220 && it.L >= 250) { addLinear(it, 'Светильник линейный'); continue; }
    if (it.W >= cfg.beamMinW) {
      const rc = rectOf(it, it.s0, it.s1, it.n0, it.n1);
      // ригель снимается прямоугольником; ломаная из многих звеньев — это скан плоскости, а крупная — контур потолка
      if (rectLike(it.segs)) { push(it, rc, it.z0, 'beam', 'прямоугольник замера'); continue; }
      if (Math.min(it.L, it.W) >= 1200) { push(it, rc, it.z0, 'contour', 'контур замера у потолка'); continue; }
      continue;
    }
    // одиночная кромка ниже потолка — не создаём ни ригель, ни «кромку потолка»

  }

  /* 3) швы и разметка у пола — отдельными элементами, если включено */
  if (seams.length) {
    if (cfg.seams) for (const it of seams) { if (it.L < 150) continue; addLinear(it, 'Шов', 'floor', 0); }
    else rep.push({ t: `${x.f.name}: линий только у пола (швы, разметка) — ${seams.length}; включите «Швы и разметку — в элементы», чтобы нанести их` });
  }

  function addRibbon(it, rb) {
    const loop = roomOf(rb.path[Math.floor(rb.path.length / 2)]), c = { id: 'l' + x.f.key + '_' + (it.segs[0].src?.i ?? Math.round(it.cen[0])), file: x.f.id, surface: 'ceiling', linear: true, loop: loop?.id, path: rb.path, wid: rb.w, z: Math.round(it.z0), ext: cfg.commExt, auto: true, typed: false, type: 'Светильник линейный', shape: rb.path.length > 2 ? 'полоса по замеру (ломаная)' : 'полоса по замеру' };
    pathInfo(c); comms.push(c);
  }
  function polyThin(it) { return Math.min(it.L, it.W) < 220 && Math.max(it.L, it.W) >= 250; }
  function addLinear(it, type, surface = 'ceiling', z = Math.round(it.z0)) {
    const loop = roomOf(it.cen);
    comms.push({
      id: 'l' + x.f.key + '_' + (it.segs[0].src?.i ?? Math.round(it.cen[0])), file: x.f.id, surface, linear: true, loop: loop?.id,
      p: [Math.round(it.cen[0]), Math.round(it.cen[1])], ang: it.ang, len: Math.round(Math.max(it.L, it.W)), wid: Math.max(20, Math.round(Math.min(it.L, it.W))),
      w: Math.round(Math.max(it.L, it.W)), h: Math.max(20, Math.round(Math.min(it.L, it.W))), z: surface === 'floor' ? 0 : Math.round(it.z0),
      ext: cfg.commExt, auto: true, typed: false, type, shape: 'по контуру замера'
    });
  }
  function push(it, pts, z, kind, note) {
    if (kind === 'beam' || kind === 'contour') pts = rectHull(pts, cfg.phi);
    const c = centroid(pts);
    if (cfg.openings) for (const o of cfg.openings) { const w = ws.find(q => q.id === o.wall); if (!w) continue; const L = wallLen(w), pr = segProj(c, w.a, w.b), s = pr.t * L, side = dot(w.out, [c[0] - pr.q[0], c[1] - pr.q[1]]);
      if (s > o.s0 - 60 && s < o.s1 + 60 && side > -150 && side < w.t + 350 && Math.abs(z - (o.bottom + o.h)) < 120) return; }   // низ перемычки над проёмом
    const room = roomOf(c);
    // ригель не бывает шире ~90 см и не занимает заметную долю потолка: такой контур — просто контур потолка
    if (kind === 'beam' && pts.length >= 3) {
      const us = pts.map(p0 => dot(it.u, p0)), ns = pts.map(p0 => dot(it.n, p0)), w = Math.min(Math.max(...us) - Math.min(...us), Math.max(...ns) - Math.min(...ns)), A = Math.abs(area(pts)) / 1e6;
      if (w > cfg.beamMaxW || A > cfg.beamMaxShare * (room?.area || 1e9)) { over.push({ id: idOf(it), file: x.f.id, loop: room?.id, kind: 'contour', pts, z: Math.round(z), h: Math.round(H), auto: true, note: 'контур в плоскости потолка' }); return; }
    }
    over.push({ id: idOf(it), file: x.f.id, loop: room?.id, kind, pts, z: Math.round(z), h: Math.round(H), auto: true, note, est: /уточнить/.test(note) });
  }
}

/* ---- узкая полоса: две параллельные ломаные на постоянном расстоянии (до 250 мм), торцы короткие.
   Возвращает осевую линию path и ширину w — или null */
function chainOf(segs) {
  const nodes = [], id = p => { let i = nodes.findIndex(q => dist(q.p, p) < 15); if (i < 0) { i = nodes.length; nodes.push({ p, e: [] }); } return i; };
  const E = segs.map((q, k) => { const a = id(q.a), b = id(q.b); nodes[a].e.push(k); nodes[b].e.push(k); return { a, b }; });
  if (nodes.some(n => n.e.length > 2)) return null;
  const ends = nodes.map((n, i) => n.e.length === 1 ? i : -1).filter(i => i >= 0); if (ends.length !== 0 && ends.length !== 2) return null;
  let cur = ends.length ? ends[0] : 0, prevE = -1; const pts = [nodes[cur].p], used = new Set();
  for (let g = 0; g < segs.length; g++) { const k = nodes[cur].e.find(e => e !== prevE && !used.has(e)); if (k === undefined) break; used.add(k); cur = E[k].a === cur ? E[k].b : E[k].a; prevE = k; pts.push(nodes[cur].p); }
  if (used.size !== segs.length) return null;
  const closed = !ends.length; if (closed) pts.pop();
  return { pts, closed };
}
function ribbonOf(segs) {
  if (segs.length < 2) return null;
  const ch = chainOf(segs); if (!ch) return null;
  const P = ch.pts, n = P.length, S = []; for (let i = 0; i < (ch.closed ? n : n - 1); i++) { const a = P[i], b = P[(i + 1) % n], L = dist(a, b); S.push({ i, a, b, L, ang: normPi(Math.atan2(b[1] - a[1], b[0] - a[0])) }); }
  const tot = S.reduce((s, q) => s + q.L, 0);
  for (const s of S) {   // ближайший параллельный отрезок той же цепочки с перекрытием
    if (s.L < 60) continue; const u = dirU(s.ang), nn = dirN(s.ang);
    for (const o of S) {
      if (o === s || o.L < 60 || angDiff(o.ang, s.ang) > 5 * D2R) continue;
      const d = Math.abs(dot(nn, o.a) - dot(nn, s.a)); if (d < 8 || d > 250) continue;
      const s0 = Math.min(dot(u, s.a), dot(u, s.b)), s1 = Math.max(dot(u, s.a), dot(u, s.b)), o0 = Math.min(dot(u, o.a), dot(u, o.b)), o1 = Math.max(dot(u, o.a), dot(u, o.b));
      if (Math.min(s1, o1) - Math.max(s0, o0) < 0.5 * Math.min(s.L, o.L)) continue;
      if (!s.p || d < s.d) { s.p = o; s.d = d; }
    }
  }
  const paired = S.filter(s => s.p), w = median(paired.map(s => s.d));
  if (!paired.length || paired.reduce((a, s) => a + s.L, 0) < 0.8 * tot) return null;
  if (paired.some(s => Math.abs(s.d - w) > Math.max(15, w * 0.35))) return null;
  for (const s of S) s.cap = !s.p && s.L <= Math.max(2.5 * w, 80);
  if (S.some(s => !s.p && !s.cap)) return null;
  // стороны полосы = участки между торцами; берём самую длинную
  const runs = []; let cur = [];
  const order = ch.closed ? (() => { const k = S.findIndex(s => s.cap); return k < 0 ? null : S.slice(k).concat(S.slice(0, k)); })() : S;
  if (!order) return null;
  for (const s of order) { if (s.cap) { if (cur.length) runs.push(cur); cur = []; } else cur.push(s); }
  if (cur.length) runs.push(cur);
  const side = runs.reduce((a, r) => r.reduce((t, s) => t + s.L, 0) > a.reduce((t, s) => t + s.L, 0) ? r : a, []);
  if (!side.length) return null;
  const lines = side.map(s => { const nn = dirN(s.ang), sg = Math.sign(dot(nn, s.p.a) - dot(nn, s.a)) || 1; return { ang: s.ang, c: dot(nn, s.a) + sg * w / 2, s }; });
  const path = [], onL = (ln, p) => { const u = dirU(ln.ang), nn = dirN(ln.ang), t = dot(u, p); return [u[0] * t + nn[0] * ln.c, u[1] * t + nn[1] * ln.c]; };
  // концы — до крайних отснятых точек обеих сторон
  const ext = (ln, p, q, toward) => { const u = dirU(ln.ang), cand = [p, q, ln.s.p.a, ln.s.p.b].map(v => dot(u, v)), t = toward > 0 ? Math.max(...cand) : Math.min(...cand), nn = dirN(ln.ang); return [u[0] * t + nn[0] * ln.c, u[1] * t + nn[1] * ln.c]; };
  const f = lines[0], l = lines[lines.length - 1], uf = dirU(f.ang), ul = dirU(l.ang);
  path.push(ext(f, f.s.a, f.s.b, Math.sign(dot(uf, f.s.a) - dot(uf, f.s.b))));
  for (let k = 1; k < lines.length; k++) path.push(intersect(lines[k - 1].ang, lines[k - 1].c, lines[k].ang, lines[k].c) || onL(lines[k], lines[k].s.a));
  path.push(ext(l, l.s.a, l.s.b, Math.sign(dot(ul, l.s.b) - dot(ul, l.s.a))));
  return { path: path.map(p => p.map(v => Math.round(v))), w: Math.round(w) };
}
/* служебные поля линейной коммуникации по осевой ломаной */
function pathInfo(c) {
  const P = c.path; let L = 0, best = 0; for (let i = 1; i < P.length; i++) { const d = dist(P[i - 1], P[i]); L += d; if (d > best) { best = d; c.ang = Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]); } }
  c.len = Math.round(L); c.w = c.len; c.h = c.wid; let m = L / 2;
  for (let i = 1; i < P.length; i++) { const d = dist(P[i - 1], P[i]); if (m <= d) { c.p = [Math.round(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * m / d), Math.round(P[i - 1][1] + (P[i][1] - P[i - 1][1]) * m / d)]; break; } m -= d; }
  return c;
}

/* выравнивание линейных коммуникаций (светильники, ленты) по контурам помещения: если линия идёт почти вдоль стены
   и находится от неё не дальше alignComm (40 см) — она становится параллельной стене на постоянном расстоянии */
function alignLinear(comms, walls, loops, cfg) {
  const tol = cfg.alignComm; if (!tol) return;
  const maxA = (cfg.alignCommAng || 10) * D2R;
  const wallFor = (ws, a, b) => {
    const ang = normPi(Math.atan2(b[1] - a[1], b[0] - a[0])); let best = null;
    for (const w of ws) {
      if (angDiff(ang, w.ang) > maxA) continue;
      const n = dirN(w.ang), da = dot(n, a) - w.c, db = dot(n, b) - w.c;
      if (Math.abs(da) > tol || Math.abs(db) > tol || da * db < 0) continue;
      const u = dirU(w.ang), s0 = Math.min(dot(u, w.a), dot(u, w.b)), s1 = Math.max(dot(u, w.a), dot(u, w.b)), m = (dot(u, a) + dot(u, b)) / 2;
      if (m < s0 - tol || m > s1 + tol) continue;
      const d = (da + db) / 2; if (!best || Math.abs(d) < Math.abs(best.d)) best = { w, d };
    }
    return best;
  };
  for (const c of comms) {
    if (!c.linear) continue;
    const ws = loops.filter(l => l.file === c.file && l.kind === 'room').flatMap(l => l.walls.map(id => walls.find(w => w.id === id))).filter(Boolean); if (!ws.length) continue;
    if (c.path && c.path.length >= 2) {
      const P = c.path, lines = []; let any = false;
      for (let i = 0; i < P.length - 1; i++) {
        const hit = wallFor(ws, P[i], P[i + 1]);
        if (hit) { lines.push({ ang: hit.w.ang, c: hit.w.c + hit.d }); any = true; }
        else { const ang = normPi(Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0])); lines.push({ ang, c: dot(dirN(ang), P[i]) }); }
      }
      if (!any) continue;
      const proj = (ln, p) => { const u = dirU(ln.ang), n = dirN(ln.ang), t = dot(u, p); return [u[0] * t + n[0] * ln.c, u[1] * t + n[1] * ln.c]; };
      const out = [proj(lines[0], P[0])];
      for (let i = 1; i < P.length - 1; i++) out.push(angDiff(lines[i - 1].ang, lines[i].ang) > 5 * D2R ? (intersect(lines[i - 1].ang, lines[i - 1].c, lines[i].ang, lines[i].c) || proj(lines[i], P[i])) : proj(lines[i], P[i]));
      out.push(proj(lines[lines.length - 1], P[P.length - 1]));
      c.path = out.map(p => p.map(v => Math.round(v))); c.aligned = true; pathInfo(c);
    } else if (c.p && c.ang != null && c.len) {
      const u = dirU(c.ang), a = [c.p[0] - u[0] * c.len / 2, c.p[1] - u[1] * c.len / 2], b = [c.p[0] + u[0] * c.len / 2, c.p[1] + u[1] * c.len / 2], hit = wallFor(ws, a, b);
      if (hit) { c.ang = hit.w.ang; c.aligned = true; }
    }
  }
}

/* ригель не проходит через стену и не идёт к ней по диагонали: доля площади ригеля в стене > 15 %,
   и при этом ось ригеля не совпадает с осью стены (до 3°) — такой ригель не может существовать */
function inQuad(p, q) {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (i === 0) s = Math.sign(cr); else if (Math.sign(cr) !== s && Math.abs(cr) > 1e-6) return false;
  }
  return true;
}
function beamCrossesWalls(v, walls) {
  const P = v.pts; if (!P || P.length < 4) return [];
  const u = [P[1][0] - P[0][0], P[1][1] - P[0][1]], e = [P[3][0] - P[0][0], P[3][1] - P[0][1]], ul = Math.hypot(...u) || 1, hit = [];
  for (const w of walls) {
    const o = w.out || [0, 0], t = w.t || 200, a = w.a, b = w.b, q = [a, b, [b[0] + o[0] * t, b[1] + o[1] * t], [a[0] + o[0] * t, a[1] + o[1] * t]];
    let n = 0, tot = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { tot++; if (inQuad([P[0][0] + u[0] * i / 10 + e[0] * j / 10, P[0][1] + u[1] * i / 10 + e[1] * j / 10], q)) n++; }
    if (n / tot < .15) continue;
    const wd = [b[0] - a[0], b[1] - a[1]], wl = Math.hypot(...wd) || 1;
    const along = Math.abs(u[0] * wd[0] + u[1] * wd[1]) / (ul * wl);
    if (along < Math.cos(3 * D2R)) hit.push(w.id);
  }
  return hit;
}
function dropCrossingBeams(over, walls, rep) {
  let n = 0;
  for (let i = over.length - 1; i >= 0; i--) {
    const v = over[i]; if (v.kind !== 'beam' || !v.auto) continue;
    if (beamCrossesWalls(v, walls).length) { over.splice(i, 1); n++; }
  }
  if (n) rep.push({ t: `ригелей, пересекавших стену не вдоль её оси, отброшено — ${n}. Проверьте замер в этом месте` });
  return n;
}
