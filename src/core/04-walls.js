/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ стены */
const DEF = {
  needSupport: true, sillOver: 50, sillExt: 50, overMinZ: 1500, beamDrop: 200, beamMaxW: 900, beamMinW: 100, minWallPiece: 260, pieceDev: 2.5, beamMaxShare: 0.3, seams: false,
  floorTol: 150, ceilTol: 200, horizTol: 60, minSeg: 40,
  clAng: 3, clOff: 40, alignAng: 2.5, alignShift: 60, snap45: true,
  arcSeg: 1400, arcRms: 30, autoArc: true,   /* дуги: длина звена, допуск по окружности, автопоиск */
  joinTol: 160, joinFar: 1500, wallT: 145, thickMin: 60, thickMax: 650,   /* 145 мм — рабочая толщина по умолчанию */
  doorMin: 500, doorMax: 2600, doorH: 2100, winH: 1400, openGap: 50,
  /* физические пределы дверей: шире и выше таких дверей не бывает, поэтому проём с такими размерами
     автоматика дверью не называет. Одностворчатое полотно — до 1300 мм, двустворчатое — до 2400 мм;
     выше 2700 мм полотен не делают, это проход или арка. Уже 550 мм — не дверь, а откос или ниша. */
  doorMinW: 550, doorLeafMax: 1300, doorMaxW: 2400, doorMaxH: 2700, openSideShare: 0.8,
  commWall: 250, commSize: 60, commExt: 1,
  marks: true, markTol: 70, winMinW: 500, alignComm: 0, alignCommAng: 10, weldTol: 0, weldOut: 0
};

function fitPiece(segs, fixedAng) {
  let sx = 0, sy = 0, W = 0;
  for (const s of segs) { sx += s.len * Math.cos(2 * s.ang); sy += s.len * Math.sin(2 * s.ang); W += s.len; }
  const ang = fixedAng ?? normPi(Math.atan2(sy, sx) / 2), n = dirN(ang), u = dirU(ang);
  let c = 0, g = [0, 0]; for (const s of segs) { c += s.len * dot(n, s.mid); g[0] += s.len * s.mid[0] / W; g[1] += s.len * s.mid[1] / W; }
  c /= W;
  let s0 = Infinity, s1 = -Infinity; for (const s of segs) for (const p of [s.a, s.b]) { const t = dot(u, p); s0 = Math.min(s0, t); s1 = Math.max(s1, t); }
  return { ang, c, s0, s1, g, W };
}
function covOf(segs, ang, level) { const u = dirU(ang); return mergeIntervals(segs.filter(s => !level || s.level === level).map(s => [dot(u, s.a), dot(u, s.b)]), 30); }

function extractSegs(wl, H, cfg) {
  const segs = [], mids = [], verts = [], shorts = [];
  for (const l of wl) {
    const a = [l[0], l[1]], b = [l[3], l[4]], len = dist(a, b), dz = Math.abs(l[5] - l[2]);
    if (len < 60 && dz > 150) { verts.push({ p: [(l[0] + l[3]) / 2, (l[1] + l[4]) / 2], z0: Math.min(l[2], l[5]), z1: Math.max(l[2], l[5]) }); continue; }
    if (dz > cfg.horizTol || len < 8) continue;
    const z = (l[2] + l[5]) / 2, ang = normPi(Math.atan2(b[1] - a[1], b[0] - a[0]));
    const s = { a, b, len, ang, z, src: l, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], level: z < cfg.floorTol ? 'floor' : z > H - cfg.ceilTol ? 'ceil' : 'mid' };
    if (len < cfg.minSeg) { shorts.push(s); continue; }   // торцы узких полос — только для анализа над головой
    (s.level === 'mid' ? mids : segs).push(s);
  }
  return { segs, mids, verts, shorts };
}
function clusterSegs(segs, cfg) {
  const cl = [];
  for (const s of [...segs].sort((a, b) => b.len - a.len)) {
    /* звено дуги — всегда отдельный кусок: иначе соседние звенья сливаются по углу и дуга рассыпается */
    if (s.arc) { const c = { segs: [s], arc: s.arc }; Object.assign(c, fitPiece(c.segs)); cl.push(c); continue; }
    let hit = null;
    for (const c of cl) {
      if (angDiff(c.ang, s.ang) > cfg.clAng * D2R) continue;
      const n = dirN(c.ang);
      if (Math.abs(dot(n, s.a) - c.c) > cfg.clOff || Math.abs(dot(n, s.b) - c.c) > cfg.clOff) continue;
      hit = c; break;
    }
    if (hit) { hit.segs.push(s); Object.assign(hit, fitPiece(hit.segs)); }
    else { const c = { segs: [s] }; Object.assign(c, fitPiece(c.segs)); cl.push(c); }
  }
  return cl;
}
/* разделение коллинеарного кластера, если разрыв ограничен непараллельными линиями (колонна, выступ) */
function splitClusters(cl) {
  const out = [];
  const ends = []; cl.forEach((c, ci) => c.segs.forEach(s => { ends.push({ ci, p: s.a, ang: s.ang }); ends.push({ ci, p: s.b, ang: s.ang }); }));
  for (const [ci, c] of cl.entries()) {
    const u = dirU(c.ang), n = dirN(c.ang), runs = mergeIntervals(c.segs.map(s => [dot(u, s.a), dot(u, s.b)]), 30);
    if (runs.length < 2) { out.push(c); continue; }
    const at = s => [u[0] * s + n[0] * c.c, u[1] * s + n[1] * c.c];
    const bounded = s => ends.some(e => e.ci !== ci && angDiff(e.ang, c.ang) > 30 * D2R && dist(e.p, at(s)) < 100);
    let group = [runs[0]];
    const emit = g => { const lo = g[0][0], hi = g[g.length - 1][1], segs = c.segs.filter(s => { const t = (dot(u, s.a) + dot(u, s.b)) / 2; return t >= lo - 1 && t <= hi + 1; }); if (segs.length) { const p = { segs }; Object.assign(p, fitPiece(segs)); out.push(p); } };
    for (let k = 1; k < runs.length; k++) {
      if (bounded(runs[k - 1][1]) && bounded(runs[k][0])) { emit(group); group = []; }
      group.push(runs[k]);
    }
    emit(group);
  }
  return out;
}
function dominantAngle(pieces) {
  let sx = 0, sy = 0; for (const p of pieces) { const w = p.W || 1; sx += w * Math.cos(4 * p.ang); sy += w * Math.sin(4 * p.ang); }
  return normPi(Math.atan2(sy, sx) / 4);
}
function snapPieces(pieces, phi, cfg) {
  const targets = [phi, phi + Math.PI / 2].concat(cfg.snap45 ? [phi + Math.PI / 4, phi + 3 * Math.PI / 4] : []);
  for (const p of pieces) {
    p.rawAng = p.ang; p.snapped = false; p.dev = 0; p.shift = 0;
    if (!cfg.alignAng) continue;
    let tgt = null, best = Infinity; for (const t of targets) { const d = angDiff(t, p.ang); if (d < best) { best = d; tgt = normPi(t); } }
    if (best > cfg.alignAng * D2R) { p.note = `угол не выровнен: ${(best / D2R).toFixed(2)}° от осей`; continue; }
    const f = fitPiece(p.segs, tgt), u0 = dirU(p.ang), n0 = dirN(p.ang), n1 = dirN(tgt);
    const shift = Math.max(...[p.s0, p.s1].map(s => { const q = [u0[0] * s + n0[0] * p.c, u0[1] * s + n0[1] * p.c]; return Math.abs(dot(n1, q) - f.c); }));
    if (shift > cfg.alignShift) { p.note = `не выровнена: поворот сместил бы конец на ${Math.round(shift)} мм`; continue; }
    Object.assign(p, f); p.snapped = true; p.dev = best / D2R; p.shift = shift;
  }
}
function mergeParallel(pieces) {
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i], b = pieces[j];
      if (a.arc || b.arc) continue;                      /* звенья дуги не сливаем */
      if (angDiff(a.ang, b.ang) > 0.3 * D2R) continue;
      const n = dirN(a.ang), u = dirU(a.ang);
      if (Math.abs(dot(n, b.g) - a.c) > 20) continue;
      const bs = b.segs.flatMap(s => [dot(u, s.a), dot(u, s.b)]), b0 = Math.min(...bs), b1 = Math.max(...bs);
      if (b0 > a.s1 + 30 || b1 < a.s0 - 30) continue;
      const segs = a.segs.concat(b.segs), np = { segs, snapped: a.snapped && b.snapped, dev: Math.max(a.dev, b.dev), shift: Math.max(a.shift, b.shift), rawAng: a.rawAng, note: a.note || b.note };
      Object.assign(np, fitPiece(segs, a.snapped && b.snapped ? a.ang : undefined));
      pieces.splice(j, 1); pieces[i] = np; changed = true; break outer;
    }
  }
}

/* стыковка концов в углы, синтез перемычек для параллельных разрывов, обход контуров */
function joinAndLoops(pieces, cfg) {
  const P = pieces; P.forEach((p, i) => { p.i = i; });
  const endPt = (p, e) => { const s = e ? p.s1 : p.s0, u = dirU(p.ang), n = dirN(p.ang); return [u[0] * s + n[0] * p.c, u[1] * s + n[1] * p.c]; };
  const adj = new Map(), K = (i, e) => i * 2 + e;
  const tryPass = (tol, far) => {
    const cand = [];
    for (let i = 0; i < P.length; i++) for (let e = 0; e < 2; e++) {
      if (adj.has(K(i, e))) continue;
      const A = P[i], pa = endPt(A, e);
      for (let j = i + 1; j < P.length; j++) for (let f = 0; f < 2; f++) {
        if (adj.has(K(j, f))) continue;
        const B = P[j], pb = endPt(B, f);
        if (dist(pa, pb) > tol * 2.2) continue;
        /* Звенья дуги сходятся под малым углом, и пересечение их линий уходит в бесконечность:
           угол между ними считать нельзя, а вершину берём посередине между концами.
           Так же стыкуется дуга с примыкающей прямой стеной — там касательная почти параллельна. */
        const arcJoin = !!(A.arc || B.arc);
        if (!arcJoin && angDiff(A.ang, B.ang) < 20 * D2R) continue;
        const X = arcJoin ? [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2] : intersect(A.ang, A.c, B.ang, B.c); if (!X) continue;
        const da = dist(X, pa), db = dist(X, pb); if (da > tol || db > tol) continue;
        if (far && !arcJoin) { const sa = dot(dirU(A.ang), X), sb = dot(dirU(B.ang), X); if ((e ? sa < A.s1 - 150 : sa > A.s0 + 150) || (f ? sb < B.s1 - 150 : sb > B.s0 + 150)) continue; }
        cand.push({ i, e, j, f, sc: da + db });
      }
    }
    cand.sort((a, b) => a.sc - b.sc);
    for (const c of cand) { if (adj.has(K(c.i, c.e)) || adj.has(K(c.j, c.f))) continue; adj.set(K(c.i, c.e), K(c.j, c.f)); adj.set(K(c.j, c.f), K(c.i, c.e)); }
  };
  tryPass(cfg.joinTol, false);
  tryPass(cfg.joinFar, true);
  // параллельные концы (уступ без замеренного торца) — перемычка
  const free = []; for (let i = 0; i < P.length; i++) for (let e = 0; e < 2; e++) if (!adj.has(K(i, e))) free.push([i, e]);
  const jc = [];
  for (let a = 0; a < free.length; a++) for (let b = a + 1; b < free.length; b++) {
    const [i, e] = free[a], [j, f] = free[b]; if (i === j) continue;
    const A = P[i], B = P[j]; if (angDiff(A.ang, B.ang) > 3 * D2R) continue;
    const pa = endPt(A, e), pb = endPt(B, f), d = dist(pa, pb); if (d > 700) continue;
    const u = dirU(A.ang); if (Math.abs(dot(u, pa) - dot(u, pb)) > 250) continue;
    jc.push({ i, e, j, f, d });
  }
  jc.sort((a, b) => a.d - b.d);
  for (const c of jc) {
    if (adj.has(K(c.i, c.e)) || adj.has(K(c.j, c.f))) continue;
    const A = P[c.i], B = P[c.j], pa = endPt(A, c.e), pb = endPt(B, c.f), u = dirU(A.ang), m = (dot(u, pa) + dot(u, pb)) / 2;
    const ang = normPi(A.ang + Math.PI / 2), nn = dirN(ang), uu = dirU(ang), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    const cp = { segs: [], synthetic: true, ang, c: dot(nn, mid), W: 0, g: mid, s0: Math.min(dot(uu, pa), dot(uu, pb)), s1: Math.max(dot(uu, pa), dot(uu, pb)), snapped: A.snapped, dev: 0, shift: 0, i: P.length };
    // c должен проходить через m по оси u: n_conn = ±u
    cp.c = dot(dirN(ang), [u[0] * m, u[1] * m]); P.push(cp);
    const ep = e => endPt(cp, e), e0 = dist(ep(0), pa) < dist(ep(1), pa) ? 0 : 1;
    adj.set(K(c.i, c.e), K(cp.i, e0)); adj.set(K(cp.i, e0), K(c.i, c.e));
    adj.set(K(c.j, c.f), K(cp.i, 1 - e0)); adj.set(K(cp.i, 1 - e0), K(c.j, c.f));
  }
  // обход
  const seen = new Set(), loops = [];
  for (let i = 0; i < P.length; i++) {
    if (seen.has(i)) continue;
    const chain = [{ p: i, dir: 1 }]; seen.add(i);
    let cur = K(i, 1), closed = false;
    for (let guard = 0; guard < P.length + 2; guard++) {
      const nx = adj.get(cur); if (nx === undefined) break;
      const j = nx >> 1, f = nx & 1;
      if (j === i) { closed = true; break; }
      if (seen.has(j)) break;
      seen.add(j); chain.push({ p: j, dir: f === 0 ? 1 : -1 }); cur = K(j, 1 - f);
    }
    if (!closed) { // назад
      let back = K(i, 0);
      for (let guard = 0; guard < P.length + 2; guard++) {
        const nx = adj.get(back); if (nx === undefined) break;
        const j = nx >> 1, f = nx & 1; if (seen.has(j)) break;
        seen.add(j); chain.unshift({ p: j, dir: f === 1 ? 1 : -1 }); back = K(j, 1 - f);
      }
    }
    loops.push({ chain, closed });
  }
  return { P, loops, endPt };
}
function loopVertices(P, chain, closed, endPt) {
  const n = chain.length, v = [];
  for (let k = 0; k < n; k++) {
    const A = P[chain[k].p];
    if (!closed && k === 0) { v.push(endPt(A, chain[k].dir > 0 ? 0 : 1)); continue; }
    const B = P[chain[(k - 1 + n) % n].p];
    const eA = endPt(A, chain[k].dir > 0 ? 0 : 1);
    if (A.arc || B.arc) {                      /* вершина на дуге — середина между концами звеньев */
      const eB = endPt(B, chain[(k - 1 + n) % n].dir > 0 ? 1 : 0);
      v.push([(eA[0] + eB[0]) / 2, (eA[1] + eB[1]) / 2]); continue;
    }
    v.push(intersect(B.ang, B.c, A.ang, A.c) || eA);
  }
  if (!closed) { const L = P[chain[n - 1].p]; v.push(endPt(L, chain[n - 1].dir > 0 ? 1 : 0)); }
  return v;
}
/* «карман» двери в контуре пола: стена → откос → порог → откос → та же стена */
function collapseNotches(P, chain, closed, endPt) {
  const found = [];
  if (!closed) return found;
  let changed = true;
  while (changed && chain.length >= 6) {
    changed = false;
    const v = loopVertices(P, chain, true, endPt), n = chain.length, ccw = area(v) > 0;
    for (let k = 0; k < n; k++) {
      const ids = [0, 1, 2, 3, 4].map(d => (k + d) % n), [A, R1, D, R2, B] = ids.map(t => P[chain[t].p]);
      if (A === B || angDiff(A.ang, B.ang) > 0.5 * D2R || angDiff(A.ang, D.ang) > 1 * D2R) continue;
      if (angDiff(A.ang, R1.ang) < 60 * D2R || angDiff(A.ang, R2.ang) < 60 * D2R) continue;
      const nA = dirN(A.ang); if (Math.abs(dot(nA, B.g || endPt(B, 0)) - A.c) > 30) continue;
      const vR1 = v[ids[1]], vD = v[ids[2]], vR2 = v[ids[3]], vB = v[ids[4]];
      const r1 = dist(vR1, vD), r2 = dist(vR2, vB), dl = dist(vD, vR2);
      if (r1 < 40 || r1 > 500 || r2 < 40 || r2 > 500 || dl < 400 || dl > 2600) continue;
      const ua = [vD[0] - vR1[0], vD[1] - vR1[1]], ta = [v[ids[1]][0] - v[ids[0]][0], v[ids[1]][1] - v[ids[0]][1]], cr = ta[0] * ua[1] - ta[1] * ua[0];
      if (ccw ? cr > 0 : cr < 0) continue; // откос должен уходить наружу
      const segs = A.segs.concat(B.segs), np = { segs, snapped: A.snapped, dev: A.dev, shift: A.shift, rawAng: A.rawAng, i: P.length };
      Object.assign(np, fitPiece(segs, A.ang)); np.c = A.c;
      const u = dirU(A.ang); np.s0 = Math.min(A.s0, B.s0); np.s1 = Math.max(A.s1, B.s1); P.push(np);
      found.push({ p1: vR1, p2: vR2, depth: (r1 + r2) / 2, piece: np });
      const dir = chain[ids[0]].dir, drop = new Set(ids.slice(1));
      const nc = []; for (let t = 0; t < n; t++) { if (t === ids[0]) nc.push({ p: np.i, dir }); else if (!drop.has(t)) nc.push(chain[t]); }
      chain.splice(0, chain.length, ...nc); changed = true; break;
    }
  }
  return found;
}

/* ---------------------------------------------------------------- стена в стене
   На замере у проёмов и откосов остаются короткие куски линий. Иногда из такого куска
   строится отдельная стена, которая целиком лежит внутри тела соседней: на плане это лишний
   выступ, а в 3D — стена внутри стены. Настоящая стена так не стоит: если короткий кусок
   почти весь укрылся в теле другой стены, он не стена, и его убираем.
   Длинные стены не трогаем: две длинные параллельные стены — это нормальная перегородка. */
function dropNestedWalls(walls, loops, cfg, rep) {
  const body = w => { const t = Math.max(w.t || cfg.wallT, 20), o = w.out || [0, 0]; return [w.a, w.b, [w.b[0] + o[0] * t, w.b[1] + o[1] * t], [w.a[0] + o[0] * t, w.a[1] + o[1] * t]]; };
  const out = [];
  for (const a of walls) {
    const la = wallLen(a); if (la > (cfg.nestMaxLen || 1200)) continue;
    for (const b of walls) {
      if (b === a || b.file !== a.file || wallLen(b) < la * 1.5) continue;
      const R = body(b); let n = 0;
      for (let i = 0; i <= 8; i++) if (inside(wallAt(a, la * i / 8, (a.t || cfg.wallT) / 2), R)) n++;
      if (n >= 8) { out.push(a); break; }
    }
  }
  if (!out.length) return 0;
  /* убираем по одной и только если от этого помещение не разваливается: лишний выступ уходить
     должен, а контур — оставаться одним помещением */
  const rooms = ls => ls.filter(l => l.kind === 'room').length;
  const gone = [];
  for (const w of out) {
    const m = { walls: walls.map(q => ({ ...q })), loops: loops.map(l => ({ ...l, walls: [...l.walls] })), openings: [], comms: [] };
    const was = rooms(m.loops);
    removeWall(m, w.id);
    if (rooms(m.loops) > was || m.loops.length > loops.length) continue;
    walls.splice(0, walls.length, ...m.walls);
    loops.splice(0, loops.length, ...m.loops);
    gone.push(w);
  }
  if (!gone.length) return 0;
  for (const l of loops) recomputeLoop(l, walls);
  rep?.push({ w: 1, t: `Стен внутри других стен убрано: ${gone.length} (${gone.map(w => Math.round(wallLen(w)) + ' мм').join(', ')}) — короткий кусок замера целиком лежал в теле соседней стены` });
  return gone.length;
}
