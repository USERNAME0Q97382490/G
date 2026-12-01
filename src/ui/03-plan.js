/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- план */
/* цвета по умолчанию: проёмы розовые (клавиша 6 палитры), коммуникации красные (клавиша 5).
   Свой цвет элемента всегда главнее — он задаётся палитрой и хранится в самом элементе. */
const COL = { unk: '#4b0d6b', wall: '#e4e9ef', wallHi: '#ffffff', wallSh: '#3d4a5a', wallLine: '#2b3440', box: '#b9c1ca', dim: '#0a3dff', over: '#6a3fb0', comm: '#e02b2b', door: '#ef3cbf', win: '#ef3cbf', doorT: '#c91f9b', winT: '#c91f9b', sel: '#ef7a12', raw: { floor: '#2b2b2b', ceil: '#8a48b4', mid: '#9aa0a6' } };
function drawPlan(P, o) {
  const M = S.model, px = v => v * P.u * P.d2w, pl = placer(), fs = o.fs || 11;
  // исходный замер
  if (o.raw) for (const f of S.files) for (const l of C.worldLines(f)) {
    const H = f.ceil - f.floor, lev = Math.max(l[2], l[5]) < S.cfg.floorTol ? 'floor' : Math.min(l[2], l[5]) > H - S.cfg.ceilTol ? 'ceil' : 'mid';
    P.line([l[0], l[1]], [l[3], l[4]], { col: COL.raw[lev], w: lev === 'floor' ? 1 : .7, alpha: o.rawAlpha ?? .55, dash: lev === 'ceil' ? [6, 4] : null, layer: 'ЗАМЕР_' + (lev === 'floor' ? 'ПОЛ' : lev === 'ceil' ? 'ПОТОЛОК' : 'ПРОЧЕЕ') });
  }
  if (!M) return;
  const loops = M.loops.filter(l => !o.loop || l.id === o.loop);
  // заливки помещений
  for (const l of loops) { if (!l.closed) continue; const poly = C.loopPoly(l, M.walls); if (l.kind === 'room') P.poly(poly, { fill: o.sel?.type === 'loop' && o.sel.id === l.id ? '#dbe9fb' : '#f7f9fb', layer: 'ПОЛ' }); else P.poly(poly, { fill: COL.box, col: COL.wallLine, w: 1.2, layer: 'СТЕНЫ' }); }
  // стены
  for (const l of loops) {
    if (l.kind !== 'room') continue;
    const outer = C.outerCorners(l, M.walls);
    l.walls.forEach((id, k) => {
      const w = W(id), L = C.wallLen(w), all = M.openings.filter(q => q.wall === id), ops = all.filter(q => !C.surfOpen(q)).sort((a, b) => a.s0 - b.s0), ivs = []; let s = 0;
      for (const q of ops) { if (q.s0 > s) ivs.push([s, q.s0]); s = Math.max(s, q.s1); } if (s < L) ivs.push([s, L]);
      if (w.ghost && w.tSrc !== 'задано') {   // перемычка замыкания: стены нет, показываем тонким пунктиром
        P.line(w.a, w.b, { col: '#9aa6b4', w: 1.2, dash: [7, 5], layer: 'СТЕНЫ' });
        return;
      }
      const at = (v, d) => v <= .5 && !d ? w.a : v >= L - .5 && !d ? w.b : C.wallAt(w, v, d);
      const oat = v => v <= .5 ? outer[k][0] : v >= L - .5 ? outer[k][1] : C.wallAt(w, v, w.t);
      for (const [a, b] of ivs) {
        if (w.t > 0) {
          const q = [at(a), at(b), oat(b), oat(a)];
          if (P.kind !== 'dxf') { const d = px(2.6); P.poly(q.map(v => [v[0] + d, v[1] - d]), { fill: COL.wallSh, alpha: .2, layer: 'СТЕНЫ_ЗАЛИВКА' }); }   // мягкая тень — объём
          P.poly(q, { fill: w.col || COL.wall, rgb: w.col, layer: 'СТЕНЫ_ЗАЛИВКА' });
          if (P.kind !== 'dxf') P.line(C.wallAt(w, a, px(2.2)), C.wallAt(w, b, px(2.2)), { col: COL.wallHi, w: 1.6, alpha: .85, layer: 'СТЕНЫ_ЗАЛИВКА' });   // блик у внутренней грани
        }
        P.line(at(a), at(b), { col: w.col ? dark(w.col) : COL.wallLine, rgb: w.col, w: w.t > 0 ? 1.4 : 2.4, layer: 'СТЕНЫ' });
        if (w.t > 0) P.line(oat(a), oat(b), { col: w.col ? dark(w.col) : COL.wallLine, rgb: w.col, w: 1.4, layer: 'СТЕНЫ' });
      }
      if (w.t > 0) for (const q of ops) { P.line(at(q.s0), C.wallAt(w, q.s0, w.t), { col: COL.wallLine, w: 1.2, layer: 'СТЕНЫ' }); P.line(at(q.s1), C.wallAt(w, q.s1, w.t), { col: COL.wallLine, w: 1.2, layer: 'СТЕНЫ' }); }
      for (const q of all) drawOpening(P, w, q, o, pl);
    });
  }
  // подписи помещений (место резервируется до подписей коммуникаций)
  const labels = [];
  for (const l of loops) {
    if (l.kind !== 'room' || !(l.closed || l.area > 0)) continue;
    const c = l.cen, lines = [[l.name, true, '#1f2f42'], [`S ${l.areaEst ? '≈' : '='} ${l.area.toFixed(2).replace('.', ',')} м²`, false, '#b0372a'], [`H = ${rnd(l.h)} мм`, false, '#1f2f42']];
    /* подпись не шире самого помещения: при отдалении имя сжимается, затем укорачивается и бледнеет,
       иначе длинное название (дата, адрес, помещение) перекрывает весь чертёж */
    const dev = C.loopPoly(l, M.walls).map(q => P.T(q)), wd = Math.max(...dev.map(q => q[0])) - Math.min(...dev.map(q => q[0])), ht = Math.max(...dev.map(q => q[1])) - Math.min(...dev.map(q => q[1]));
    if (wd < 22 || ht < 14) continue;                                   // помещение на экране с ноготь — подпись не ставим
    const room = Math.max(26, wd * .94), wide = Math.max(...lines.map(([t, b]) => textW(t, fs * P.u * (b ? 1.15 : 1))));
    const k = Math.min(1, Math.max(.5, room / Math.max(1, wide))), few = ht < fs * P.u * 4.2;
    if (k < .99) { const lim = room / k; for (const ln of lines) { let t = ln[0]; if (textW(t, fs * P.u * 1.15) <= lim) continue; while (t.length > 4 && textW(t + '…', fs * P.u * 1.15) > lim) t = t.slice(0, -1); ln[0] = t + '…'; } }
    if (k < .8) { lines[0][2] = '#59697a'; lines[1][2] = '#a8705f'; lines[2][2] = '#59697a'; }
    (few ? lines.slice(0, 1) : lines).forEach(([t, b, col], i) => { const p = [c[0], c[1] - px((few ? 0 : i - 1) * fs * k * 1.45)]; labels.push([p, t, { size: fs * k * (b ? 1.15 : 1), bold: b, col, halo: true, layer: 'ТЕКСТ' }]); const q = P.T(p); pl.add(q[0], q[1], textW(t, fs * P.u * k * 1.1), fs * P.u * k * 1.4); });
  }
  // буквы углов
  if (o.letters) for (const l of loops) {
    if (l.kind !== 'room') continue; const poly = C.loopPoly(l, M.walls), n = poly.length, ccw = C.area(poly) > 0;
    const lt = cornerLetters(l);
    poly.forEach((v, i) => {
      if (!lt[i]) return;                       /* вершина внутри дуги — отдельной буквы не получает */
      const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n], u1 = norm([v[0] - a[0], v[1] - a[1]]), u2 = norm([b[0] - v[0], b[1] - v[1]]);
      let bis = norm([u2[0] - u1[0], u2[1] - u1[1]]); const cr = u1[0] * u2[1] - u1[1] * u2[0]; if ((cr > 0) !== ccw) bis = [-bis[0], -bis[1]];
      if (!l.closed && (i === 0 || i === n - 1)) bis = [0, 0];
      // буква — первой, ищет свободное место по биссектрисе угла внутрь; размеры потом обходят её
      const v0 = P.T(v), bS = (() => { const t = P.T([v[0] + bis[0] * 100, v[1] + bis[1] * 100]); return norm([t[0] - v0[0], t[1] - v0[1]]); })(), tries = [];
      for (const d of [13, 22, 32, 44, 58]) for (const rot of [0, .5, -.5, 1, -1]) { const c = Math.cos(rot), sn = Math.sin(rot), dx = bS[0] * c - bS[1] * sn, dy = bS[0] * sn + bS[1] * c; tries.push([dx * d * P.u, dy * d * P.u]); }
      const sh = pl.take(v0[0], v0[1], 19 * P.u, 19 * P.u, tries) || tries[0];
      const p = dev2w(P, [v0[0] + sh[0], v0[1] + sh[1]], v);
      P.circle(p, 8, { fill: '#fff', col: '#1761cb', w: 1, layer: 'ТЕКСТ' }); P.text(p, lt[i], { size: fs * .95, col: '#1761cb', bold: true, layer: 'ТЕКСТ' });
    });
  }
  drawFurn(P, o);
  if (o.over !== false && M.over) drawOver(P, o, pl);
  if (o.dims) { drawDims(P, loops, o, pl); if (o.ends !== false) drawEnds(P, loops, o, pl); drawCustomDims(P, o, pl); }
  if (o.comms !== false) drawComms(P, o, pl);
  if (o.marks && M.marks) for (const m of M.marks) { if (o.loop && Lp(o.loop) && !C.inside(m.p, C.loopPoly(Lp(o.loop), M.walls))) continue; P.circle(m.p, 3.4, { fill: '#fff', col: '#9aa6b2', w: .8, layer: 'МЕТКИ' }); }   // метки: белые, не коммуникации
  for (const [p, t, st] of labels) P.text(p, t, st);
  // выделение
  const sel = o.sel; if (sel) {
    if (sel.type === 'furn') { const v = (M.furn || []).find(x => x.id === sel.id); if (v) { const b = furnBox(furnWorld(v)); P.poly([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], { col: COL.sel, w: 2, dash: [8, 5] }); } }
    if (sel.type === 'wall') { const w = W(sel.id); if (w) P.line(w.a, w.b, { col: COL.sel, w: 5, alpha: .9 }); }
    if (o.multi) for (const id of o.multi) { const w = W(id); if (w && id !== sel.id) P.line(w.a, w.b, { col: COL.sel, w: 4, alpha: .6 }); }
    if (sel.type === 'open') { const q = M.openings.find(x => x.id === sel.id), w = q && W(q.wall); if (w) P.poly([C.wallAt(w, q.s0), C.wallAt(w, q.s1), C.wallAt(w, q.s1, w.t), C.wallAt(w, q.s0, w.t)], { col: COL.sel, w: 3 }); }
    if (sel.type === 'comm') { const c = M.comms.find(x => x.id === sel.id), p = c && commPos(c); if (c?.linear) P.poly(C.commOutline(c), { col: COL.sel, w: 3 }); else if (p) P.circle(p, 11, { col: COL.sel, w: 3 }); }
    if (sel.type === 'mark') { const k = (M.marks || []).find(x => x.id === sel.id); if (k) P.circle(k.p, 9, { col: COL.sel, w: 3 }); }
    if (sel.type === 'dim') { const d = (M.dims || []).find(x => x.id === sel.id); if (d) { P.circle(d.a, 6, { col: COL.sel, w: 3 }); P.circle(d.b, 6, { col: COL.sel, w: 3 }); } }
    if (sel.type === 'over') { const v = M.over?.find(x => x.id === sel.id); if (v) P.poly(v.pts, { col: COL.sel, w: 3, open: v.kind === 'line' }); }
  }
  if (o.hover && o.hover.type === 'wall') { const w = W(o.hover.id); if (w) P.line(w.a, w.b, { col: COL.sel, w: 3, alpha: .45 }); }
}
/* ригели (пунктир — проекция элементов над секущей плоскостью) и контуры потолка */
function drawOver(P, o, pl) {
  const fs = (o.fs || 11) * .85;
  for (const v of S.model.over) {
    if (o.loop && v.loop !== o.loop) continue;
    const pod = v.kind === 'podium', wal = v.kind === 'wall', beam = v.kind === 'beam' || pod || wal, col = v.col || (pod ? '#2e7d5b' : COL.over), lay = pod ? 'ПОДИУМЫ' : beam ? 'РИГЕЛИ' : 'ПОТОЛОК';
    const st = { col, w: beam ? 1.3 : .9, dash: pod || wal ? null : beam ? [12, 4] : [8, 3, 2, 3], layer: lay, open: v.kind === 'line' };   // от пола (подиум, стенной ригель) — сплошной   // подиум ниже секущей — сплошной
    if (beam) P.poly(v.pts, { fill: pod ? '#d7eee1' : '#e6dcf5', alpha: .45, layer: lay + '_ЗАЛИВКА' });
    P.poly(v.pts, st);
    if (beam) { const n = v.pts.length; if (n === 4) { P.line(v.pts[0], v.pts[2], { col, w: .5, dash: [3, 4], layer: lay }); P.line(v.pts[1], v.pts[3], { col, w: .5, dash: [3, 4], layer: lay }); } }
    if (o.noOverText || !beam) continue;   // мини-план отчёта и контуры потолка — без подписей
    const c = C.centroid(v.pts), d1 = C.dist(v.pts[0], v.pts[1]), d2 = v.pts[2] ? C.dist(v.pts[1], v.pts[2]) : 0;
    const txt = pod || wal ? `${overName(v)} ${rnd(Math.min(d1, d2))}×${rnd(Math.max(d1, d2))}, выс. ${v.est ? '≈' : ''}${rnd(v.z)}${v.est ? ' — уточнить' : ''}` : beam ? `${overName(v)} ${rnd(Math.min(d1, d2))}×${rnd(Math.max(d1, d2))}, низ ${v.est ? '≈' : ''}${rnd(v.z)}, выс. ${rnd(v.h - v.z)}${v.est ? ' — уточнить' : ''}` : '';
    // подпись — вдоль длинной стороны, внутри ригеля; при наложении сдвигается вдоль оси
    const lng = v.pts[2] && d2 > d1 ? [v.pts[1], v.pts[2]] : [v.pts[0], v.pts[1]], dir = norm([lng[1][0] - lng[0][0], lng[1][1] - lng[0][1]]);
    const q = P.T(c), q2 = P.T([c[0] + dir[0] * 100, c[1] + dir[1] * 100]), sd = norm([q2[0] - q[0], q2[1] - q[1]]), lw = textW(txt, fs * P.u), th = fs * P.u * 1.3;
    const horiz = Math.abs(sd[0]) >= Math.abs(sd[1]), bw = horiz ? lw : th, bh = horiz ? th : lw, tries = [];
    // подпись ищет место вдоль ригеля, но не уходит за его пределы (раньше могла оказаться далеко от объекта)
    const lenPx = Math.max(d1, d2) / (P.d2w || 1), lim = Math.max(0, (lenPx - lw) / 2) + lw * .3;
    for (let k = 0; k < 9; k++) { const t = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * lw * .55; if (Math.abs(t) > lim) continue; tries.push([sd[0] * t, sd[1] * t]); }
    for (const m of [1.2, 2.4, 3.6]) for (const off of [1, -1]) tries.push([-sd[1] * th * m * off, sd[0] * th * m * off]);   // не поместилась вдоль ригеля — рядом с ним
    const sh = pl.take(q[0], q[1], bw, bh, tries);
    if (sh) P.text(dev2w(P, [q[0] + sh[0], q[1] + sh[1]], c), txt, { size: fs, col, dir, bg: '#fff', layer: lay });
    if (o.dims !== false) beamDims(P, v, pl, (o.fs || 11) * .9);
  }
}
/* размеры ригеля и его привязка к ближайшим параллельным стенам */
function beamDims(P, v, pl, fs) {
  const closed = v.kind !== 'line', pts = v.pts, n = pts.length, cen = closed ? C.centroid(pts) : [(pts[0][0] + pts[1][0]) / 2 + 1, (pts[0][1] + pts[1][1]) / 2 + 1], px = q => q * P.u * P.d2w, walls = S.model.walls.filter(w => loopOf(w)?.kind === 'room' && (!v.loop || w.loop === v.loop));
  const edges = (closed ? pts : pts.slice(0, 1)).map((p, i) => { const q = pts[(i + 1) % n], u = norm([q[0] - p[0], q[1] - p[1]]); let nn = [-u[1], u[0]]; const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if ((m[0] - cen[0]) * nn[0] + (m[1] - cen[1]) * nn[1] < 0) nn = [-nn[0], -nn[1]]; return { p, q, u, nn, m, L: C.dist(p, q) }; });
  // ширина и длина — по двум смежным сторонам
  for (const e of edges.slice(0, closed ? 2 : 1)) if (e.L > 50) dimLine(P, e.p, e.q, e.nn, px(12), String(rnd(e.L)), pl, fs, 'РИГЕЛИ');
  // привязки: от каждой стороны до ближайшей параллельной стены снаружи ригеля
  const cand = [];
  for (const e of edges) { // до ближайшей параллельной стены снаружи стороны; «вплотную» — если стена ближе 15 мм
    let best = null, adj = false;
    for (const w of walls) {
      if (C.angDiff(w.ang, Math.atan2(e.u[1], e.u[0])) > 3 * C.D2R) continue;
      const pr = C.segProj(e.m, w.a, w.b); if (pr.t <= 0 || pr.t >= 1) continue;
      const d = (pr.q[0] - e.m[0]) * e.nn[0] + (pr.q[1] - e.m[1]) * e.nn[1];
      if (Math.abs(d) <= 15) adj = true; else if (d > 15 && d < 8000 && (!best || d < best.d)) best = { d };
    }
    cand.push({ e, d: best?.d, adj });
  }
  // по каждой оси — одна привязка до ближайшей стены; если ригель примыкает к стене по этой оси, привязка не нужна
  const axes = []; for (const c of cand) { const ax = axes.find(a => Math.abs(a[0].e.u[0] * c.e.u[0] + a[0].e.u[1] * c.e.u[1]) > .95); ax ? ax.push(c) : axes.push([c]); }
  for (const ax of axes) {
    if (ax.some(c => c.adj)) continue; const has = ax.filter(c => c.d != null); if (!has.length) continue;
    const c = has.reduce((a, b) => a.d <= b.d ? a : b);
    dimLine(P, c.e.m, [c.e.m[0] + c.e.nn[0] * c.d, c.e.m[1] + c.e.nn[1] * c.d], c.e.u, 0, String(rnd(c.d)), pl, fs, 'РИГЕЛИ');
  }
}
const norm = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
function drawOpening(P, w, q, o, pl) {
  const CO = q.col ? { ...COL, win: q.col, door: q.col, winT: q.col, doorT: q.col } : COL;
  P = tintPainter(P, q.col);
  const t = Math.max(w.t, 60), inn = [-w.out[0], -w.out[1]], wd = q.s1 - q.s0;
  if (q.kind === 'window') {
    const fd = q.depth > 0 ? Math.min(q.depth, w.t || q.depth) : t * .5; // рама на глубине откоса
    for (const d of [Math.max(0, fd - 30), fd, fd + 30]) P.line(C.wallAt(w, q.s0, d), C.wallAt(w, q.s1, d), { col: CO.win, w: d === fd ? .7 : 1.2, layer: 'ПРОЕМЫ' });
    if (q.sill !== false) { // подоконник: от рамы до откоса + свес в помещение, с заходом за откосы
      const ov = q.sillOver ?? S.cfg.sillOver, ex = q.sillExt ?? S.cfg.sillExt, fr = Math.max(0, fd - 30);
      P.poly([C.wallAt(w, q.s0, fr), C.wallAt(w, q.s1, fr), C.wallAt(w, q.s1, 0), C.wallAt(w, q.s1 + ex, 0), C.wallAt(w, q.s1 + ex, -ov), C.wallAt(w, q.s0 - ex, -ov), C.wallAt(w, q.s0 - ex, 0), C.wallAt(w, q.s0, 0)], { fill: '#fff8e8', col: '#a07a2c', w: 1, layer: 'ПОДОКОННИКИ' });
    }
    if (q.hinge) { const hg = q.hinge === 's1' ? q.s1 : q.s0, ot = q.hinge === 's1' ? q.s0 : q.s1, h = C.wallAt(w, hg, fd), lw = Math.min(Math.abs(ot - hg), 900), e = C.wallAt(w, hg + Math.sign(ot - hg) * lw, fd), sd = q.swing === 'out' ? w.out : inn, lf = [h[0] + sd[0] * lw * .7, h[1] + sd[1] * lw * .7]; P.line(h, lf, { col: CO.win, w: .8, dash: [4, 3], layer: 'ПРОЕМЫ' }); P.line(lf, e, { col: CO.win, w: .8, dash: [4, 3], layer: 'ПРОЕМЫ' }); }
  } else if (C.surfOpen(q)) {
    /* Люк, ниша, стенд, свой элемент: стену не прорезают — на плане это глубина выступа от
       поверхности стены в помещение (ниша уходит в стену, стенд выступает в помещение). */
    const d = q.kind === 'hatch' ? -15 : -Math.max(60, Math.min(q.depth || 0, 1200) || (q.kind === 'stand' ? 450 : 150));
    const inward = q.kind === 'niche' ? -d : d;
    P.line(C.wallAt(w, q.s0, inward), C.wallAt(w, q.s1, inward), { col: CO.door, w: 1.4, layer: 'ПРОЕМЫ' });
    P.line(C.wallAt(w, q.s0, 0), C.wallAt(w, q.s0, inward), { col: CO.door, w: 1, layer: 'ПРОЕМЫ' });
    P.line(C.wallAt(w, q.s1, 0), C.wallAt(w, q.s1, inward), { col: CO.door, w: 1, layer: 'ПРОЕМЫ' });
  } else if (q.kind === 'door' && isSliding(q) && !q.twinOf) {
    /* раздвижная створка: полотно вдоль стены со стрелкой в сторону откатывания, дуги открывания нет */
    const hg = q.hinge === 's1' ? q.s1 : q.s0, ot = q.hinge === 's1' ? q.s0 : q.s1, dir = Math.sign(hg - ot) || 1, wd = Math.abs(q.s1 - q.s0);
    const off = w.t * 0.75, a0 = C.wallAt(w, q.s0, off), a1 = C.wallAt(w, q.s1, off);
    P.line(a0, a1, { col: CO.door, w: 2.4, layer: 'ПРОЕМЫ' });
    const tip = C.wallAt(w, hg + dir * Math.min(wd, 400), off), bk = C.wallAt(w, hg + dir * Math.min(wd, 400) - dir * 120, off);
    P.line(C.wallAt(w, hg, off), tip, { col: CO.door, w: 1, dash: [5, 3], layer: 'ПРОЕМЫ' });
    for (const k of [1, -1]) P.line(tip, [bk[0] + inn[0] * 60 * k, bk[1] + inn[1] * 60 * k], { col: CO.door, w: 1, layer: 'ПРОЕМЫ' });
  } else if (q.kind === 'door' && isLeafless(q) && !q.twinOf) {
    /* арка или проём без полотна: только края, без створки */
    P.line(C.wallAt(w, q.s0, 0), C.wallAt(w, q.s0, w.t), { col: CO.door, w: 1.2, layer: 'ПРОЕМЫ' });
    P.line(C.wallAt(w, q.s1, 0), C.wallAt(w, q.s1, w.t), { col: CO.door, w: 1.2, layer: 'ПРОЕМЫ' });
  } else if (q.kind === 'door' && !q.twinOf) {
    const hinge = q.hinge === 's1' ? q.s1 : q.s0, other = q.hinge === 's1' ? q.s0 : q.s1, side = q.swing === 'out' ? w.out : inn;
    const h = q.swing === 'out' ? C.wallAt(w, hinge, w.t) : C.wallAt(w, hinge), leaf = [h[0] + side[0] * wd, h[1] + side[1] * wd];
    P.line(h, leaf, { col: CO.door, w: 1.6, layer: 'ПРОЕМЫ' });
    const p0 = P.T(h), p1 = P.T(leaf), p2 = P.T(q.swing === 'out' ? C.wallAt(w, other, w.t) : C.wallAt(w, other));
    const r = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / P.u; let a0 = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), a1 = Math.atan2(p2[1] - p0[1], p2[0] - p0[0]);
    let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (P.kind === 'dxf') { const A0 = Math.atan2(leaf[1] - h[1], leaf[0] - h[0]), B = C.wallAt(w, other), A1 = Math.atan2(B[1] - h[1], B[0] - h[0]); let dd = A1 - A0; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI; P.arc(h, wd, -A0, -(A0 + dd), { col: CO.door, w: .8, layer: 'ПРОЕМЫ' }); }
    else P.arc(h, r, a0, a0 + d, { col: CO.door, w: .8, dash: [4, 3] });
  } else if (q.kind === 'passage') P.line(C.wallAt(w, q.s0, w.t / 2), C.wallAt(w, q.s1, w.t / 2), { col: CO.door, w: 1, dash: [6, 4], layer: 'ПРОЕМЫ' });
  if (o.openLabels && !q.twinOf) {
    const fs = (o.fs || 11) * .9, txt = openLabel(q);
    const mid = C.wallAt(w, (q.s0 + q.s1) / 2, w.t + P.u * P.d2w * 12), dir = C.wallU(w), p = P.T(mid), tw = textW(txt, fs * P.u);
    const sh = pl.take(p[0], p[1], Math.abs(dir[0]) > .7 ? tw : fs * P.u * 1.3, Math.abs(dir[0]) > .7 ? fs * P.u * 1.3 : tw, [[0, 0], [0, -14 * P.u], [0, 14 * P.u], [14 * P.u, 0], [-14 * P.u, 0]]);
    if (sh) P.text(dev2w(P, [p[0] + sh[0], p[1] + sh[1]], mid), txt, { size: fs, col: q.kind === 'window' ? CO.winT : CO.doorT, bold: true, dir, bg: '#fff', layer: 'ПРОЕМЫ_ТЕКСТ' });
  }
}
/* обратное преобразование сдвига в мировые координаты */
function dev2w(P, d, ref) { const r = P.T(ref), e = P.T([ref[0] + 1000, ref[1]]), f = P.T([ref[0], ref[1] + 1000]); const ax = [(e[0] - r[0]) / 1000, (e[1] - r[1]) / 1000], ay = [(f[0] - r[0]) / 1000, (f[1] - r[1]) / 1000], det = ax[0] * ay[1] - ax[1] * ay[0], dx = d[0] - r[0], dy = d[1] - r[1]; return [ref[0] + (dx * ay[1] - dy * ay[0]) / det, ref[1] + (ax[0] * dy - ax[1] * dx) / det]; }
function dimLine(P, a, b, nrm, off, txt, pl, fs, layer = 'РАЗМЕРЫ') {
  const A = [a[0] + nrm[0] * off, a[1] + nrm[1] * off], B = [b[0] + nrm[0] * off, b[1] + nrm[1] * off], st = { col: COL.dim, w: .9, layer };
  P.line(a, A, st); P.line(b, B, st); P.line(A, B, st);
  const L = C.dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], tk = 3.5 * P.u * P.d2w;
  for (const p of [A, B]) P.line([p[0] - (u[0] + nrm[0]) * tk, p[1] - (u[1] + nrm[1]) * tk], [p[0] + (u[0] + nrm[0]) * tk, p[1] + (u[1] + nrm[1]) * tk], { col: COL.dim, w: 1.6, layer });
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], m = P.T(mid), q = P.T([mid[0] + u[0] * 100, mid[1] + u[1] * 100]), horiz = Math.abs(q[0] - m[0]) >= Math.abs(q[1] - m[1]);
  const tw = textW(txt, fs * P.u), th = fs * P.u * 1.25, w = horiz ? tw : th, h = horiz ? th : tw, segPx = Math.hypot(q[0] - m[0], q[1] - m[1]) / 100 * L;
  // место для числа: середина → вдоль линии → за концами (короткий размер) → сдвиг от стены на 1–3 строки
  const aS = norm([q[0] - m[0], q[1] - m[1]]), nT = P.T([mid[0] + nrm[0] * 100, mid[1] + nrm[1] * 100]), nS = norm([nT[0] - m[0], nT[1] - m[1]]), tries = [[0, 0]];
  for (let i = 1; i < 6; i++) { const d = i * tw * .6; if (d < segPx / 2) tries.push([aS[0] * d, aS[1] * d], [-aS[0] * d, -aS[1] * d]); }
  for (const k of [1, -1]) for (const e of [.5, 1.1, 1.8]) { const d = segPx / 2 + tw * e; tries.push([aS[0] * d * k, aS[1] * d * k]); }
  for (const r of [1, 2, 3]) for (const t of [0, .7, -.7]) { const d = r * (horiz ? th : tw) * 1.05, dd = t * Math.min(segPx / 2, tw); tries.push([nS[0] * d + aS[0] * dd, nS[1] * d + aS[1] * dd]); }
  const sh = pl.take(m[0], m[1], w, h, tries) || tries[tries.length - 7];
  if (sh[0] || sh[1]) { const lp = [m[0] + sh[0], m[1] + sh[1]], off2 = Math.hypot(...sh); if (off2 > Math.max(tw, th)) P.line(mid, dev2w(P, lp, mid), { col: COL.dim, w: .5, dash: [2, 2], layer }); }
  P.text(dev2w(P, [m[0] + sh[0], m[1] + sh[1]], mid), txt, { size: fs, col: COL.dim, dir: u, bg: '#fff', bold: true, layer });
}
function drawDims(P, loops, o, pl) {
  const M = S.model, fs = (o.fs || 11), off = num('vDimOff');
  for (const l of loops) {
    if (l.kind !== 'room') continue;
    const arcDone = new Set();
    for (const id of l.walls) {
      const w = W(id), L = C.wallLen(w); if (L < 150 && !w.arcId) continue;
      const inn = [-w.out[0], -w.out[1]], ops = M.openings.filter(q => q.wall === id).sort((a, b) => a.s0 - b.s0);
      if (w.arcId) {
        /* Дуга обмеряется радиусом и длиной по дуге: двадцать хорд по отдельности
           на чертеже не нужны и только забивают лист. */
        if (!arcDone.has(w.arcId)) {
          arcDone.add(w.arcId);
          const ws = l.walls.map(W).filter(q => q && q.arcId === w.arcId);
          const mid = ws[Math.floor(ws.length / 2)], c = w.arcC || [0, 0];
          const m0 = C.wallAt(mid, C.wallLen(mid) / 2, 0), dir = norm([m0[0] - c[0], m0[1] - c[1]]);
          const tp = [m0[0] + dir[0] * (off + 60), m0[1] + dir[1] * (off + 60)];
          P.text(tp, `R${w.arcR} · ${tr('дуга')} ${w.arcLen} · ${w.arcDeg}\u00b0`, { size: fs * .95, col: '#1761cb', bold: true, bg: '#fff', layer: 'РАЗМЕРЫ' });
          P.line(c, m0, { col: '#1761cb', w: .5, dash: [6, 4], layer: 'РАЗМЕРЫ' });
          P.circle(c, 2.6, { fill: '#1761cb', col: '#1761cb', w: .5, layer: 'РАЗМЕРЫ' });
        }
        if (!ops.length) continue;
      } else dimLine(P, w.a, w.b, inn, Math.min(off, L / 2), String(rnd(L)), pl, fs);
      if (ops.length) {
        const cuts = [0, ...ops.flatMap(q => [q.s0, q.s1]), L].filter((v, i, a) => i === 0 || v - a[i - 1] > 1);
        const inner = !!C.partnerWall(w, M.walls);
        for (let i = 1; i < cuts.length; i++) dimLine(P, C.wallAt(w, cuts[i - 1]), C.wallAt(w, cuts[i]), inner ? inn : w.out, inner ? Math.min(off * 1.9, L / 2) : w.t + off * .8, String(rnd(cuts[i] - cuts[i - 1])), pl, fs * .92);
      }
    }
  }
}
/* размеры торцов: толщина стены у свободных концов контура и в местах, где толщина соседних стен различается */
function drawEnds(P, loops, o, pl) {
  const fs = (o.fs || 11) * .85, off = Math.max(120, num('vDimOff') * .5), seen = new Set();
  const face = (p, w, dirOut) => { const key = Math.round(p[0] / 20) + ':' + Math.round(p[1] / 20); if (seen.has(key) || !(w.t > 20)) return; seen.add(key); const q = [p[0] + w.out[0] * w.t, p[1] + w.out[1] * w.t]; dimLine(P, p, q, dirOut, off, String(rnd(w.t)), pl, fs); };
  for (const l of loops) {
    if (l.kind !== 'room') continue; const ws = l.walls.map(W).filter(Boolean), n = ws.length;
    { let ar = 0; for (let i = 0; i < n; i++) { const p = ws[i].a, q = ws[(i + 1) % n].a; ar += p[0] * q[1] - q[0] * p[1]; }
      const orient = ar >= 0 ? 1 : -1;        /* обход контура: против или по часовой — от него зависит, какая сторона внутри */
      ws.forEach((w, k) => { const nx0 = ws[(k + 1) % n]; if ((l.closed || k < n - 1) && nx0 && nx0 !== w) cornerAngle(P, w, nx0, o, orient); }); }
    ws.forEach((w, k) => {
      if (!l.closed && k === 0) face(w.a, w, C.wallU(w).map(v => -v));
      if (!l.closed && k === n - 1) face(w.b, w, C.wallU(w));
      const nx = ws[(k + 1) % n]; if ((l.closed || k < n - 1) && nx && nx !== w && Math.abs(nx.t - w.t) > 5 && nx.t > 20 && w.t > 20) face(w.b, w.t >= nx.t ? w : nx, C.wallU(w));
    });
  }
}
/* Угол между стенами. На кухнях, эркерах и мансардах стены сходятся далеко не под 90°,
   и на плане угол должен стоять числом, иначе по чертежу не изготовить ни мебель, ни откосы.
   Прямые углы не подписываем — они и так читаются. */
function cornerAngle(P, w, nx, o, orient) {
  const c0 = w.b, fs = (o.fs || 11) * .8;
  if (Math.hypot(c0[0] - nx.a[0], c0[1] - nx.a[1]) > 400) return;      /* стены не сходятся в одной точке */
  const u1 = C.wallU(w), u2 = C.wallU(nx);
  const cr = u1[0] * u2[1] - u1[1] * u2[0], dp = u1[0] * u2[0] + u1[1] * u2[1];
  const a = 180 - Math.atan2(cr, dp) * 180 / Math.PI * orient;         /* внутренний угол помещения */
  if (Math.abs(a - 90) < 2.5 || a < 1 || a > 359) return;              /* прямой угол подписывать не нужно */
  const L = Math.min(C.wallLen(w), C.wallLen(nx)), r = Math.max(150, Math.min(420, L / 4));
  const a1 = Math.atan2(-u1[1], -u1[0]), sweep = -orient * a * Math.PI / 180;
  const pts = []; for (let i = 0; i <= 24; i++) { const t = a1 + sweep * i / 24; pts.push([c0[0] + Math.cos(t) * r, c0[1] + Math.sin(t) * r]); }
  P.poly(pts, { col: '#1761cb', w: .8, open: true, layer: 'УГЛЫ' });
  const tb = a1 + sweep / 2, rr = r * (a > 200 ? .72 : 1.45);
  P.text([c0[0] + Math.cos(tb) * rr, c0[1] + Math.sin(tb) * rr], `${a % 1 ? a.toFixed(1) : a.toFixed(0)}°`, { size: fs, col: '#1761cb', bold: true, bg: '#fff', layer: 'УГЛЫ' });
}
function drawComms(P, o, pl) {
  const M = S.model, fs = (o.fs || 11) * .88, onlyLoop = o.loop;
  const items = M.comms.filter(c => !onlyLoop || (c.surface === 'wall' ? W(c.wall)?.loop === onlyLoop : c.loop === onlyLoop));
  for (const c of items) {
    const p = commPos(c); if (!p) continue;
    const un = unknownComm(c), CM = c.col || (un ? COL.unk : COL.comm), RGB = c.col || (un ? COL.unk : null), big = un ? 1.75 : 1;
    if (c.surface === 'wall') {
      P.circle(p, (c.auto ? 4.2 : 4.6) * big, { fill: c.auto && !un ? CM : '#fff', col: c.auto && !un ? '#fff' : CM, w: (c.auto && !un ? 1 : 2) * (un ? 1.4 : 1), rgb: RGB, layer: 'КОММУНИКАЦИИ' });
    } else if (c.linear) {
      P.poly(C.commOutline(c), { fill: c.col ? c.col + '44' : '#f6dcef', col: CM, rgb: RGB, w: 1.2, dash: [6, 3], layer: 'КОММУНИКАЦИИ' });
    } else {
      const r = 6 * big; P.circle(p, r, { fill: '#fff', col: CM, rgb: RGB, w: 1.4 * (un ? 1.4 : 1), layer: 'КОММУНИКАЦИИ' });
      const d = r * P.u * P.d2w; P.line([p[0] - d, p[1]], [p[0] + d, p[1]], { col: CM, w: 1, layer: 'КОММУНИКАЦИИ' }); P.line([p[0], p[1] - d], [p[0], p[1] + d], { col: CM, w: 1, layer: 'КОММУНИКАЦИИ' });
      if (o.commLabels) for (const ref of C.refsToWalls(p, Lp(c.loop), M.walls)) { P.line(p, ref.foot, { col: CM, w: .7, dash: [3, 2], layer: 'КОММУНИКАЦИИ' }); const mid = [(p[0] + ref.foot[0]) / 2, (p[1] + ref.foot[1]) / 2], m = P.T(mid), t = String(rnd(ref.d)); const sh = pl.take(m[0], m[1], textW(t, fs * P.u), fs * P.u * 1.2, [[0, 0], [8 * P.u, 8 * P.u], [-8 * P.u, -8 * P.u]]); if (sh) P.text(dev2w(P, [m[0] + sh[0], m[1] + sh[1]], mid), t, { size: fs, col: CM, bg: '#fff', layer: 'КОММУНИКАЦИИ' }); }
    }
    if (!o.commLabels) continue;
    const txt = commLabel(c, o.fullComm), q = P.T(p), tw = textW(txt, fs * P.u) + 6 * P.u, th = fs * P.u * 1.3;
    const inn = c.surface === 'wall' ? (() => { const w = W(c.wall), a = P.T(p), b = P.T([p[0] - w.out[0] * 100, p[1] - w.out[1] * 100]); return norm([b[0] - a[0], b[1] - a[1]]); })() : [0.7, -0.7];
    const tries = []; for (let r = 1; r < 9; r++) for (const sgn of [0, 1, -1]) { const base = (22 + r * 13) * P.u; tries.push([inn[0] * base + sgn * inn[1] * r * 16 * P.u + (inn[0] >= 0 ? tw / 2 : -tw / 2) * .9, inn[1] * base - sgn * inn[0] * r * 16 * P.u]); }
    const sh = pl.take(q[0], q[1], tw, th, tries); if (!sh) continue;
    const lp = [q[0] + sh[0], q[1] + sh[1]], end = [lp[0] - Math.sign(sh[0] || 1) * tw / 2, lp[1]];
    P.line(p, dev2w(P, end, p), { col: '#c98bb9', w: .6, layer: 'КОММУНИКАЦИИ' });
    P.text(dev2w(P, lp, p), txt, { size: fs, col: c.col ? dark(c.col) : un ? COL.unk : '#5a0f48', bg: '#fff', layer: 'КОММУНИКАЦИИ_ТЕКСТ' });
  }
}
