/* © 2026 David Sichynava Все права защищены. */
function attachComm(o, walls, loops, comms) {
  const c = { ...o };
  if (o.surface === 'wall' && o.wp) {
    let best = null, bd = 350; for (const w of walls) { const pr = segProj(o.wp, w.a, w.b); if (pr.d < bd) { bd = pr.d; best = { w, pr }; } }
    if (!best) return; c.wall = best.w.id; c.s = Math.round(best.pr.t * wallLen(best.w));
  } else if (o.p) { const l = loops.find(l => l.closed && l.kind === 'room' && inside(o.p, loopPoly(l, walls))); c.loop = l?.id; }
  comms.push(c);
}
/* удаление стены: соседние стены продлеваются до пересечения, если оно рядом; иначе контур размыкается/делится
   (раньше далёкое пересечение «уносило» стены на десятки метров) */
function removeWall(m, id) {
  const w = m.walls.find(x => x.id === id); if (!w) return;
  const l = m.loops.find(x => x.id === w.loop), k = l.walls.indexOf(id), gone = wallLen(w);
  m.walls = m.walls.filter(x => x.id !== id); m.openings = m.openings.filter(o => o.wall !== id); m.comms = m.comms.filter(c => c.wall !== id);
  l.walls.splice(k, 1);
  if (l.walls.length < 2) { removeLoop(m, l.id); return; }
  const n = l.walls.length, lim = Math.max(1500, gone * 1.5 + 600);
  const near = (p, q) => { if (angDiff(p.ang, q.ang) < 10 * D2R) return false; const X = intersect(p.ang, p.c, q.ang, q.c); return !!X && dist(X, w.a) < lim && dist(X, w.b) < lim; };
  if (l.closed) {
    const prev = m.walls.find(x => x.id === l.walls[(k - 1 + n) % n]), next = m.walls.find(x => x.id === l.walls[k % n]);
    if (l.walls.length < 3 || !near(prev, next)) { l.walls = l.walls.slice(k % n).concat(l.walls.slice(0, k % n)); l.closed = false; }
  } else if (k > 0 && k < n) { // середина открытой цепочки
    const prev = m.walls.find(x => x.id === l.walls[k - 1]), next = m.walls.find(x => x.id === l.walls[k]);
    if (!near(prev, next)) { // делим на два открытых контура
      const ids2 = l.walls.splice(k); const nl = { ...l, id: uid('L'), name: l.name + ' (2)', walls: ids2, closed: false };
      for (const q of m.walls) if (ids2.includes(q.id)) q.loop = nl.id;
      m.loops.push(nl); recomputeLoop(nl, m.walls);
    }
  }
  recomputeLoop(l, m.walls);
}
function removeLoop(m, id) {
  const l = m.loops.find(x => x.id === id); if (!l) return; const ids = new Set(l.walls);
  m.loops = m.loops.filter(x => x.id !== id); m.walls = m.walls.filter(w => !ids.has(w.id)); m.openings = m.openings.filter(o => !ids.has(o.wall)); m.comms = m.comms.filter(c => !ids.has(c.wall) && c.loop !== id);
  if (m.over) m.over.forEach(v => { if (v.loop === id) v.loop = null; });
}
/* удалённое вручную не возвращается при перестроении */
function applyRemoved(m) {
  for (const r of m.removed) {
    if (r.type === 'comm') m.comms = m.comms.filter(c => c.id !== r.id);
    if (r.type === 'mark') m.marks = m.marks.filter(k => k.id !== r.id);
    if (r.type === 'over') m.over = m.over.filter(v => v.id !== r.id && !(v.pts && r.cen && dist(centroid(v.pts), r.cen) < 150));
    /* удалённый автопроём не возвращается после перестроения: допуск по его ширине, иначе широкий
       проём чуть смещается от перестроения к перестроению и удалить его насовсем не получается */
    if (r.type === 'open') m.openings = m.openings.filter(o => {
      if (!o.auto) return true; const w = m.walls.find(x => x.id === o.wall); if (!w) return true;
      const tol = Math.max(150, (r.w || 0) / 2, (o.s1 - o.s0) / 2);
      return dist(wallAt(w, (o.s0 + o.s1) / 2), r.mid) > tol;
    });
    if (r.type === 'loop') for (const l of [...m.loops]) { if (l.closed && inside(r.cen, loopPoly(l, m.walls)) && Math.abs(l.area - r.area) < Math.max(0.5, r.area * 0.3)) removeLoop(m, l.id); }
    if (r.type === 'wall') for (const w of [...m.walls]) if (sameLine(r, w)) removeWall(m, w.id);
  }
}
/* привязки точки пола/потолка к двум непараллельным стенам помещения */
function refsToWalls(p, loop, walls) {
  if (!loop) return [];
  const ws = loop.walls.map(id => walls.find(w => w.id === id)), list = [];
  for (const w of ws) { const pr = segProj(p, w.a, w.b); if (pr.t <= 0 || pr.t >= 1) continue; list.push({ w, d: pr.d, foot: pr.q, u: wallU(w) }); }
  list.sort((a, b) => a.d - b.d);
  const f = list[0], s = f && list.find(v => Math.abs(dot(v.u, f.u)) < 0.5);
  return [f, s].filter(Boolean);
}

/* участок стены для вписывания проёма: свободный промежуток вокруг s */
function freeSpan(w, s, openings, walls, loops, gap) {
  const L = wallLen(w), occ = openings.filter(o => o.wall === w.id).map(o => [o.s0, o.s1]);
  // короба/колонны, примыкающие к стене, тоже ограничивают участок
  for (const l of loops.filter(l => l.kind === 'box')) for (const id of l.walls) {
    const v = walls.find(q => q.id === id); for (const p of [v.a, v.b]) { const pr = segProj(p, w.a, w.b); if (pr.d < 60) occ.push([pr.t * L - 1, pr.t * L + 1]); }
  }
  let lo = 0, hi = L; for (const [a, b] of occ) { if (b <= s) lo = Math.max(lo, b); else if (a >= s) hi = Math.min(hi, a); else return null; }
  return [lo + gap, hi - gap];
}

/* ---------------------------------------------------------------- удлинить (или укоротить) стену с одного конца.
   Свободный конец цепочки двигается сам; в углу сдвигается смежная стена, поэтому угол остаётся углом. */
function extendWall(m, id, end, delta) {
  const w = m.walls.find(q => q.id === id); if (!w || !delta) return 'Стена не найдена.';
  const l = m.loops.find(q => q.id === w.loop); if (!l) return 'Стена не в контуре.';
  const ws = l.walls.map(q => m.walls.find(v => v.id === q)), n = ws.length, k = ws.indexOf(w);
  const u = wallU(w), nb = end ? ws[(k + 1) % n] : ws[(k - 1 + n) % n];
  const free = !l.closed && (end ? k === n - 1 : k === 0);
  if (free || !nb || nb === w) {
    const p = end ? 'b' : 'a', sg = end ? 1 : -1;
    w[p] = [w[p][0] + u[0] * delta * sg, w[p][1] + u[1] * delta * sg];
  } else {
    const d = dot(dirN(nb.ang), u);
    if (Math.abs(d) < 0.2) return 'Смежная стена почти параллельна — удлинить нельзя, подвиньте её сама.';
    nb.c += delta * d * (end ? 1 : -1);
  }
  recomputeLoop(l, m.walls);
  if (wallLen(w) < 50) return 'Стена стала короче 50 мм — верните Ctrl+Z.';
  return null;
}
