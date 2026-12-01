/* © 2026 David Sichynava Все права защищены. */
/* Полукруглые стены. Leica пишет дугу не дугой: замерщик обходит её точками, и в DXF
   приходит цепочка коротких отрезков. Поэтому дуга строится так: по точкам замера
   подбирается окружность, а цепочка коротких стен заменяется хордами, лежащими точно
   на ней. Для всей остальной программы это обычные стены — план, развёртки, 3D, DXF,
   OBJ, проёмы и коммуникации работают без изменений, а на глаз стена действительно
   полукруглая. Все хорды одной дуги помечены общим arcId, радиусом и длиной дуги —
   план подписывает их как одну стену, а не как двадцать четыре. */

/* Окружность по точкам, метод Кёсы: x²+y²+Dx+Ey+F=0 решается как линейная задача. */
function arcFit(pts) {
  const n = pts.length; if (n < 3) return null;
  let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0, Sz = 0;
  for (const p of pts) { const x = p[0], y = p[1], z = x * x + y * y; Sx += x; Sy += y; Sxx += x * x; Syy += y * y; Sxy += x * y; Sxz += x * z; Syz += y * z; Sz += z; }
  const a11 = 2 * (Sxx - Sx * Sx / n), a12 = 2 * (Sxy - Sx * Sy / n), a22 = 2 * (Syy - Sy * Sy / n);
  const b1 = Sxz - Sx * Sz / n, b2 = Syz - Sy * Sz / n, det = a11 * a22 - a12 * a12;
  if (Math.abs(det) < 1e-9) return null;                       /* точки на прямой — дуги нет */
  const cx = (b1 * a22 - b2 * a12) / det, cy = (b2 * a11 - b1 * a12) / det;
  let r = 0; for (const p of pts) r += dist(p, [cx, cy]); r /= n;
  let rms = 0; for (const p of pts) { const d = dist(p, [cx, cy]) - r; rms += d * d; }
  return { cx, cy, r, rms: Math.sqrt(rms / n) };
}
/* Угол точки на окружности, развёрнутый так, чтобы обход шёл в одну сторону без разрыва. */
function arcAngles(pts, cx, cy) {
  const as = pts.map(p => Math.atan2(p[1] - cy, p[0] - cx));
  for (let i = 1; i < as.length; i++) { while (as[i] - as[i - 1] > Math.PI) as[i] -= 2 * Math.PI; while (as[i] - as[i - 1] < -Math.PI) as[i] += 2 * Math.PI; }
  return as;
}
/* Цепочка стен вокруг выбранной: короткие звенья, которые поворачивают всё время в одну
   сторону. Именно так выглядит обойдённая точками дуга. */
function arcChain(m, id, cfg) {
  const l = m.loops.find(q => q.walls.indexOf(id) >= 0); if (!l) return [];
  const W = i => m.walls.find(w => w.id === l.walls[(i + l.walls.length * 2) % l.walls.length]);
  const k0 = l.walls.indexOf(id), n = l.walls.length, maxSeg = cfg.arcSeg || 1400, minTurn = 1.5 * D2R, maxTurn = 60 * D2R;
  const turn = (p, q) => { const u1 = wallU(p), u2 = wallU(q); return Math.atan2(u1[0] * u2[1] - u1[1] * u2[0], u1[0] * u2[0] + u1[1] * u2[1]); };
  const ok = (p, q) => { if (!p || !q || p === q) return false; const t = turn(p, q); return Math.abs(t) >= minTurn && Math.abs(t) <= maxTurn && dist(p.b, q.a) < 300; };
  let i0 = k0, i1 = k0, sgn = 0;
  for (let step = 0; step < n; step++) { const p = W(i1), q = W(i1 + 1); if (!l.closed && i1 + 1 >= n) break; if (!ok(p, q)) break; const s = Math.sign(turn(p, q)); if (!sgn) sgn = s; if (s !== sgn) break; if (wallLen(q) > maxSeg) break; i1++; }
  for (let step = 0; step < n; step++) { const p = W(i0 - 1), q = W(i0); if (!l.closed && i0 - 1 < 0) break; if (!ok(p, q)) break; const s = Math.sign(turn(p, q)); if (!sgn) sgn = s; if (s !== sgn) break; if (wallLen(p) > maxSeg) break; i0--; }
  const ids = []; for (let i = i0; i <= i1; i++) ids.push(W(i).id);
  return ids.length >= 2 ? ids : [];
}
/* Точки замера цепочки: по ним и подбирается окружность. Если замер сырой не сохранён,
   берём концы стен — для ручной расстановки дуги этого достаточно. */
function arcPoints(m, ids) {
  const pts = [];
  for (const id of ids) {
    const w = m.walls.find(q => q.id === id); if (!w) continue;
    const raw = (w.rawF || []).concat(w.rawC || []);
    if (raw.length) for (const p of raw) pts.push([p[0], p[1]]); else { pts.push([...w.a]); pts.push([...w.b]); }
  }
  return pts;
}
/* Заменить цепочку стен хордами на подобранной окружности. parts — число хорд; по
   умолчанию одна хорда на 7.5° дуги, но не меньше 6 и не больше 48: столько хватает,
   чтобы и на листе, и в 3D дуга читалась окружностью, а файл не распухал. */
function arcWalls(m, ids, cfg, rFix) {
  if (!ids || !ids.length || (ids.length < 2 && !rFix)) return { err: 'Для дуги нужны две стены подряд или заданный радиус.' };
  const l = m.loops.find(q => ids.every(id => q.walls.indexOf(id) >= 0));
  if (!l) return { err: 'Стены дуги должны быть в одном помещении.' };
  const ws = ids.map(id => m.walls.find(q => q.id === id)).filter(Boolean);
  const k0 = l.walls.indexOf(ids[0]); if (ids.some((id, i) => l.walls[k0 + i] !== id)) return { err: 'Стены дуги должны идти подряд по контуру.' };
  let fit = arcFit(arcPoints(m, ids));
  if (rFix) {
    /* Ручная дуга: радиус задал замерщик. Окружность проводим через концы цепочки, а центр
       ставим с той стороны, куда отклоняются точки замера (а если их нет — наружу). */
    const A0 = ws[0].a, B0 = ws[ws.length - 1].b, mx = (A0[0] + B0[0]) / 2, my = (A0[1] + B0[1]) / 2;
    const half = dist(A0, B0) / 2; if (rFix < half - 0.5) return { err: `Радиус меньше половины хорды (${Math.round(half)} мм) — такой дуги не бывает.` };
    const u = [(B0[0] - A0[0]) / (half * 2), (B0[1] - A0[1]) / (half * 2)], nn = [-u[1], u[0]];
    const hgt = Math.sqrt(Math.max(0, rFix * rFix - half * half));
    const pts0 = arcPoints(m, ids), bulge = pts0.reduce((s2, p) => s2 + dot(nn, [p[0] - mx, p[1] - my]), 0);
    const sg = bulge !== 0 ? -Math.sign(bulge) : (dot(nn, ws[0].out || [0, 0]) >= 0 ? -1 : 1);
    fit = { cx: mx + nn[0] * hgt * sg, cy: my + nn[1] * hgt * sg, r: rFix, rms: 0 };
  }
  if (!fit) return { err: 'По этим точкам окружность не строится — стены лежат на прямой.' };
  if (fit.r < 150 || fit.r > 60000) return { err: `Радиус ${Math.round(fit.r)} мм — это не дуга стены.` };
  const A = ws[0].a, B = ws[ws.length - 1].b;
  const mid = rFix ? [] : arcPoints(m, ids), as = arcAngles([A].concat(mid, [B]), fit.cx, fit.cy);
  const a0 = as[0], a1 = as[as.length - 1], span = a1 - a0;
  if (Math.abs(span) < 5 * D2R) return { err: 'Поворот меньше 5° — дуга не нужна.' };
  const parts = Math.max(6, Math.min(48, Math.round(Math.abs(span) / (7.5 * D2R))));
  const arcId = uid('A'), r = fit.r, arcLen = Math.abs(span) * r;
  const t0 = ws[0].t, tSrc = ws[0].tSrc, loop = l.id, file = ws[0].file;
  /* наружу — в ту сторону, где лежала наружная нормаль исходных стен */
  const nOut = ws[Math.floor(ws.length / 2)].out || [0, 0];
  const radial = [Math.cos(a0 + span / 2), Math.sin(a0 + span / 2)];
  const nsg = dot(nOut, radial) >= 0 ? 1 : -1;
  const made = [];
  for (let i = 0; i < parts; i++) {
    const p = [fit.cx + Math.cos(a0 + span * i / parts) * r, fit.cy + Math.sin(a0 + span * i / parts) * r];
    const q = [fit.cx + Math.cos(a0 + span * (i + 1) / parts) * r, fit.cy + Math.sin(a0 + span * (i + 1) / parts) * r];
    const ang = normPi(Math.atan2(q[1] - p[1], q[0] - p[0])), nn = dirN(ang);
    const out = dot(nn, [p[0] - fit.cx, p[1] - fit.cy]) * nsg >= 0 ? nn : [-nn[0], -nn[1]];
    const w = {
      id: uid('w'), loop, file, ang, c: dot(dirN(ang), p), a: [...p], b: [...q], out,
      t: t0, tSrc, snapped: false, dev: 0, synthetic: false, ghost: false, note: 'хорда дуги',
      arcId, arcR: Math.round(r), arcLen: Math.round(arcLen), arcC: [Math.round(fit.cx), Math.round(fit.cy)], arcDeg: Math.round(Math.abs(span) / D2R * 10) / 10,
      arcA0: a0, arcA1: a1, arcFirst: i === 0, arcLast: i === parts - 1, arcParts: parts,
      rawF: [], rawC: [], floorCov: [[0, dist(p, q)]], ceilCov: [[0, dist(p, q)]]
    };
    made.push(w);
  }
  /* проёмы и коммуникации переносим на ближайшую хорду, чтобы ничего не потерялось */
  const moved = [];
  for (const o of m.openings.filter(o => ids.indexOf(o.wall) >= 0)) {
    const w = m.walls.find(q => q.id === o.wall), p = wallAt(w, (o.s0 + o.s1) / 2, 0);
    let best = made[0], bd = Infinity; for (const nw of made) { const d = dist(p, wallAt(nw, wallLen(nw) / 2, 0)); if (d < bd) { bd = d; best = nw; } }
    const L2 = wallLen(best), wd = Math.min(o.s1 - o.s0, L2), s = Math.max(0, Math.min(L2 - wd, L2 / 2 - wd / 2));
    o.wall = best.id; o.s0 = Math.round(s); o.s1 = Math.round(s + wd); moved.push(o.id);
  }
  for (const c of m.comms.filter(c => c.surface === 'wall' && ids.indexOf(c.wall) >= 0)) {
    const w = m.walls.find(q => q.id === c.wall); if (!w) continue; const p = wallAt(w, c.s, 0);
    let best = made[0], bd = Infinity; for (const nw of made) { const d = dist(p, wallAt(nw, wallLen(nw) / 2, 0)); if (d < bd) { bd = d; best = nw; } }
    c.wall = best.id; c.s = Math.round(Math.max(0, Math.min(wallLen(best), segProj(p, best.a, best.b).t * wallLen(best))));
  }
  m.walls = m.walls.filter(w => ids.indexOf(w.id) < 0).concat(made);
  l.walls.splice(k0, ids.length, ...made.map(w => w.id));
  return { arcId, r: Math.round(r), parts, arcLen: Math.round(arcLen), rms: Math.round(fit.rms), deg: Math.round(Math.abs(span) / D2R * 10) / 10, moved: moved.length };
}
/* Выпрямить дугу назад в одну стену — на случай, если скругление оказалось лишним. */
function arcUnwalls(m, arcId) {
  const ws = m.walls.filter(w => w.arcId === arcId); if (ws.length < 2) return { err: 'Такой дуги в модели нет.' };
  const l = m.loops.find(q => q.id === ws[0].loop), ids = ws.map(w => w.id);
  const k0 = Math.min(...ids.map(id => l.walls.indexOf(id)).filter(i => i >= 0));
  const ordered = l.walls.slice(k0, k0 + ws.length).map(id => m.walls.find(w => w.id === id));
  const A = ordered[0].a, B = ordered[ordered.length - 1].b, ang = normPi(Math.atan2(B[1] - A[1], B[0] - A[0]));
  const w = { ...ordered[0], id: uid('w'), a: [...A], b: [...B], ang, c: dot(dirN(ang), A), note: 'дуга выпрямлена', arcId: undefined, arcR: undefined, arcLen: undefined, arcC: undefined, arcA0: undefined, arcA1: undefined, arcFirst: undefined, arcLast: undefined, arcParts: undefined, floorCov: [[0, dist(A, B)]], ceilCov: [[0, dist(A, B)]] };
  m.openings = m.openings.filter(o => ids.indexOf(o.wall) < 0 || (o.wall = w.id));
  for (const c of m.comms) if (ids.indexOf(c.wall) >= 0) { c.wall = w.id; c.s = Math.min(c.s, dist(A, B)); }
  m.walls = m.walls.filter(q => ids.indexOf(q.id) < 0).concat([w]);
  l.walls.splice(k0, ordered.length, w.id);
  return { id: w.id, len: Math.round(dist(A, B)) };
}
/* Автопоиск дуг при разборе файла: цепочка коротких звеньев, которая поворачивает в одну
   сторону суммарно больше 25°, и точки замера ложатся на окружность с разбросом до 30 мм. */
function detectArcs(m, cfg, rep) {
  if (cfg.autoArc === false) return;
  const done = new Set(); let n = 0;
  for (const l of m.loops.filter(q => q.kind === 'room')) {
    for (const id of [...l.walls]) {
      if (done.has(id)) continue;
      const w = m.walls.find(q => q.id === id); if (!w || w.arcId || wallLen(w) > (cfg.arcSeg || 1400)) continue;
      const ids = arcChain(m, id, cfg); if (ids.length < 4) continue;
      for (const q of ids) done.add(q);
      const pts = arcPoints(m, ids), fit = arcFit(pts);
      if (!fit || fit.rms > (cfg.arcRms || 30) || fit.r < 300 || fit.r > 30000) continue;
      const as = arcAngles(pts, fit.cx, fit.cy), span = Math.abs(as[as.length - 1] - as[0]);
      if (span < 25 * D2R) continue;
      const r = arcWalls(m, ids, cfg); if (r.err) continue;
      n++; rep?.push({ t: `Дуга: ${ids.length} коротких звеньев собраны в полукруглую стену R${r.r} мм, ${r.deg}°, по дуге ${r.arcLen} мм (разброс точек ${r.rms} мм)` });
    }
  }
  return n;
}

/* Дуги на уровне отрезков замера — до кластеризации. Полукруглую стену замерщик обходит
   точками, и до версии 12.14 эти короткие отрезки сливались по углу в несколько длинных
   кусков, дуга рассыпалась, а контур переставал замыкаться. Здесь цепочка отрезков,
   идущих конец к концу с постоянным поворотом, проверяется на окружность; если ложится —
   концы отрезков садятся точно на неё (это и есть автоматическое скругление), а сами
   отрезки помечаются arc и дальше не сливаются друг с другом. */
function arcSegs(all, cfg) {
  if (cfg.autoArc === false) return 0;
  const tol = cfg.arcRms || 30, maxSeg = cfg.arcSeg || 1400;
  let found = 0;
  for (const level of ['floor', 'ceil']) {
    const segs = all.filter(s => s.level === level && s.len <= maxSeg && !s.arc);
    if (segs.length < 4) continue;
    const used = new Set();
    for (const s0 of segs) {
      if (used.has(s0)) continue;
      /* наращиваем цепочку в обе стороны: следующий отрезок начинается там, где кончился
         предыдущий, и поворачивает в ту же сторону */
      let chain = [s0], sgn = 0;
      const turn = (p, q) => { const t = Math.atan2(Math.sin(q.ang - p.ang), Math.cos(q.ang - p.ang)); return Math.atan2(Math.sin(t), Math.cos(t)); };
      const grow = fwd => {
        for (let step = 0; step < 200; step++) {
          const cur = fwd ? chain[chain.length - 1] : chain[0];
          const end = fwd ? cur.b : cur.a;
          let best = null, bd = 180;
          for (const q of segs) {
            if (used.has(q) || chain.indexOf(q) >= 0) continue;
            const d = Math.min(dist(end, q.a), dist(end, q.b)); if (d >= bd) continue;
            best = q; bd = d;
          }
          if (!best) return;
          /* отрезок может быть записан в обратную сторону — разворачиваем по ходу обхода */
          if (fwd ? dist(end, best.b) < dist(end, best.a) : dist(end, best.a) < dist(end, best.b)) {
            const t = best.a; best.a = best.b; best.b = t; best.ang = normPi(Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]));
            if (best.src) best.src = [best.src[3], best.src[4], best.src[5], best.src[0], best.src[1], best.src[2]];
          }
          const t2 = fwd ? turn(cur, best) : turn(best, cur);
          const at = Math.abs(t2);
          if (at < 1.5 * D2R || at > 45 * D2R) return;
          const sg = Math.sign(t2); if (!sgn) sgn = sg; else if (sg !== sgn) return;
          if (fwd) chain.push(best); else chain.unshift(best);
        }
      };
      grow(true); grow(false);
      if (chain.length < 4) continue;
      const pts = chain.flatMap(s => [s.a, s.b]), fit = arcFit(pts);
      if (!fit || fit.rms > tol || fit.r < 300 || fit.r > 30000) continue;
      const as = arcAngles(chain.map(s => s.a).concat([chain[chain.length - 1].b]), fit.cx, fit.cy);
      const span = as[as.length - 1] - as[0];
      if (Math.abs(span) < 25 * D2R) continue;
      const id = uid('A');
      chain.forEach((s, i) => {
        used.add(s);
        const put = (p, ang) => { p[0] = fit.cx + Math.cos(ang) * fit.r; p[1] = fit.cy + Math.sin(ang) * fit.r; };
        put(s.a, as[i]); put(s.b, as[i + 1]);
        s.mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
        s.len = dist(s.a, s.b); s.ang = normPi(Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]));
        s.arc = { id, cx: fit.cx, cy: fit.cy, r: fit.r, a0: as[0], a1: as[as.length - 1], n: chain.length };
      });
      found++;
    }
  }
  return found;
}
