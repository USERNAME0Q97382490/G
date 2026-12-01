/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- развёртка стены (вид изнутри) */
function drawElevation(P, w, o) {
  const M = S.model, l = loopOf(w), L = C.wallLen(w), H = w.h || l.h, fs = o.fs || 11, pl = placer(), X = s => elevX(w, s), px = v => v * P.u * P.d2w;
  P.poly([[0, 0], [L, 0], [L, H], [0, H]], { fill: '#eef2f6', col: '#2c3e50', w: 1.4 });
  for (const q of M.openings.filter(q => q.wall === w.id)) {
    const x0 = Math.min(X(q.s0), X(q.s1)), x1 = Math.max(X(q.s0), X(q.s1)), col = q.kind === 'window' ? COL.win : COL.door;
    P.poly([[x0, q.bottom], [x1, q.bottom], [x1, q.bottom + q.h], [x0, q.bottom + q.h]], { fill: '#fff', col, w: 1.5 });
    if (isSliding(q)) {                       // раздвижная: стрелка вдоль стены, створка не распахивается
      const y = q.bottom + q.h / 2, dir = q.hinge === 's1' ? 1 : -1, c0 = (x0 + x1) / 2, c1 = c0 + dir * Math.min(x1 - x0, 500) / 2;
      P.line([c0, y], [c1, y], { col, w: 1 });
      for (const k of [1, -1]) P.line([c1, y], [c1 - dir * 90, y + k * 70], { col, w: 1 });
    } else if (isLeafless(q)) { /* арка, глухое, решётка: полотна нет — ничего не рисуем */ }
    else if (q.kind === 'door' || q.hinge) { // треугольник открывания: вершина — сторона петель
      const hx = X(q.hinge === 's1' ? q.s1 : q.s0), ox = hx === x0 ? x1 : x0, st = { col, w: .7, dash: q.swing === 'out' ? [2, 3] : [6, 4] };
      P.line([ox, q.bottom], [hx, q.bottom + q.h / 2], st); P.line([hx, q.bottom + q.h / 2], [ox, q.bottom + q.h], st);
    }
    if (q.kind === 'hatch') { P.line([x0, q.bottom], [x1, q.bottom + q.h], { col, w: .5 }); P.line([x1, q.bottom], [x0, q.bottom + q.h], { col, w: .5 }); }
    if (q.kind === 'window' && q.sill !== false) { const ex = q.sillExt ?? S.cfg.sillExt; P.poly([[x0 - ex, q.bottom - 30], [x1 + ex, q.bottom - 30], [x1 + ex, q.bottom], [x0 - ex, q.bottom]], { fill: '#fff1d0', col: '#a07a2c', w: 1 }); }
    P.text([(x0 + x1) / 2, q.bottom + q.h + px(42)], openLabel(q, true), { size: fs * .85, col, bg: '#fff', layer: 'ПОДПИСИ' });
    dimLine(P, [x0, q.bottom + q.h], [x1, q.bottom + q.h], [0, -1], px(18), String(rnd(x1 - x0)), pl, fs * .9);
    dimLine(P, [x1, q.bottom], [x1, q.bottom + q.h], [-1, 0], px(18), String(rnd(q.h)), pl, fs * .9);
    if (q.bottom > 0) dimLine(P, [x0, 0], [x0, q.bottom], [1, 0], px(18), String(rnd(q.bottom)), pl, fs * .9);
  }
  const cs = M.comms.filter(c => c.wall === w.id).sort((a, b) => X(a.s) - X(b.s));
  cs.forEach((c, i) => {
    const x = X(c.s), rw = (c.w || c.size || 60) / 2, rh = (c.h || c.size || 60) / 2; P.poly([[x - rw, c.z - rh], [x + rw, c.z - rh], [x + rw, c.z + rh], [x - rw, c.z + rh]], { fill: '#f9e3f3', col: COL.comm, w: 1.2 }); P.circle([x, c.z], 2.5, { fill: COL.comm });
    const t = `${CODES[c.type] || '?'} · ${c.type}`, q = P.T([x, c.z]), tw = textW(t, fs * .9 * P.u);
    const sh = pl.take(q[0], q[1], tw, fs * P.u * 1.2, [...Array(12)].map((_, k) => [tw / 2 + 10 * P.u, (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15 * P.u - 14 * P.u]));
    if (sh) { const lp = [q[0] + sh[0], q[1] + sh[1]]; P.line([x, c.z], dev2w(P, [lp[0] - tw / 2, lp[1]], [x, c.z]), { col: COL.comm, w: .7 }); P.text(dev2w(P, lp, [x, c.z]), t, { size: fs * .9, col: COL.comm, bg: '#fff' }); }
  });
  // ригели, упирающиеся в стену или идущие вдоль неё
  for (const v of S.model.over || []) {
    if (!['beam', 'podium', 'wall'].includes(v.kind)) continue; const n = v.pts.length, pod = v.kind === 'podium' || v.kind === 'wall', z0 = pod ? 0 : v.z, z1 = pod ? v.z : H, cl = v.kind === 'podium' ? '#2e7d5b' : COL.over;
    for (let i = 0; i < n; i++) {
      const a = v.pts[i], b = v.pts[(i + 1) % n], pa = C.segProj(a, w.a, w.b), pb = C.segProj(b, w.a, w.b); if (pa.d > 60 || pb.d > 60) continue;
      const xa = X(pa.t * L), xb = X(pb.t * L), u0 = Math.min(xa, xb), u1 = Math.max(xa, xb); if (u1 - u0 < 20) continue;
      P.poly([[u0, z0], [u1, z0], [u1, z1], [u0, z1]], { fill: v.kind === 'podium' ? '#d7eee1' : '#e6dcf5', col: cl, w: 1.2 }); P.line([u0, z0], [u1, z1], { col: cl, w: .5 }); P.line([u1, z0], [u0, z1], { col: cl, w: .5 });
      dimLine(P, [u1, z0], [u1, z1], [1, 0], px(14), String(rnd(z1 - z0)), pl, fs * .85); dimLine(P, [u0, pod ? z1 : z0], [u1, pod ? z1 : z0], [0, pod ? 1 : -1], px(14), String(rnd(u1 - u0)), pl, fs * .85);
    }
  }
  // цепочка по X от левого угла и высоты
  const lane = (i, base) => base + (i % 3) * px(16);
  const ops = M.openings.filter(q => q.wall === w.id), cuts = [0, ...ops.flatMap(q => [X(q.s0), X(q.s1)]), L].sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 1);
  if (cuts.length > 2) for (let i = 1; i < cuts.length; i++) dimLine(P, [cuts[i - 1], 0], [cuts[i], 0], [0, -1], px(22), String(rnd(cuts[i] - cuts[i - 1])), pl, fs * .88);
  const cb = cuts.length > 2 ? px(44) : px(24);
  cs.forEach((c, i) => { dimLine(P, [0, 0], [X(c.s), 0], [0, -1], lane(i, cb), String(rnd(X(c.s))), pl, fs * .88, 'К'); });
  const hs = [...new Set(cs.map(c => rnd(c.z)))].sort((a, b) => a - b);
  hs.forEach((z, i) => dimLine(P, [0, 0], [0, z], [-1, 0], px(24) + i * px(16), String(z), pl, fs * .88));
  dimLine(P, [0, H], [L, H], [0, 1], px(22), String(rnd(L)), pl, fs);
  dimLine(P, [L, 0], [L, H], [1, 0], px(22), String(rnd(H)), pl, fs);
  const lt = leftLetter(w), rt = wallName(w).split('–').find(s => s !== lt) || '';
  const ly = -(cb + px(16) * Math.min(3, cs.length) + px(fs * 1.4)); P.text([0, ly], lt, { size: fs * 1.2, bold: true, col: '#1761cb' }); P.text([L, ly], rt, { size: fs * 1.2, bold: true, col: '#1761cb' });
}
