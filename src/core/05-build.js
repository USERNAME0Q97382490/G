/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ главный конвейер */
/* название помещения из файла. Приоритет: введённое вручную → надпись внутри файла → имя файла */
function roomBase(f) { return (f.label || f.title || f.name.replace(/^[\d\s._-]+/, '').replace(/_/g, ' ')).trim(); }
function build(files, cfgIn, keep = {}) {
  const cfg = { ...DEF, ...cfgIn }, rep = [];
  const per = files.map(f => {
    const H = f.ceil - f.floor, sf = smallFeatures(worldLines(f)), sc = splitScans(sf.rest), ex = extractSegs(sc.rest, H, cfg);
    /* сначала дуги: звенья садятся на окружность и дальше не сливаются друг с другом */
    const nArc = arcSegs(ex.segs, cfg);
    let pieces = splitClusters(clusterSegs(ex.segs, cfg));
    // стена должна иметь опору: линия у пола И у потолка, либо вертикаль угла. Одиночные линии (швы плитки, светильники) — не стены.
    const fl = ex.segs.filter(q => q.level === 'floor').reduce((a, q) => a + q.len, 0), cl = ex.segs.filter(q => q.level === 'ceil').reduce((a, q) => a + q.len, 0);
    const twoLevel = cfg.needSupport && fl > 0 && cl > 0.25 * fl, tall = ex.verts.filter(v => v.z1 - v.z0 > 0.4 * H), left = [];
    if (twoLevel) pieces = pieces.filter(p => {
      const hf = p.segs.some(q => q.level === 'floor'), hc = p.segs.some(q => q.level === 'ceil'); if (hf && hc) return true;
      const u = dirU(p.ang), n = dirN(p.ang), vs = tall.filter(v => Math.abs(dot(n, v.p) - p.c) < 80 && dot(u, v.p) > p.s0 - 80 && dot(u, v.p) < p.s1 + 80).length;
      if (vs >= 1 && hf) return true;
      left.push(...p.segs); return false;
    });
    /* короткий кусок не по осям объекта — это глубина откоса проёма или обрывок скана, а не стена:
       такие куски разворачивали контур и давали «стену в стене» */
    let sx = 0, sy = 0; for (const p of pieces) { const L = p.s1 - p.s0; sx += L * Math.cos(4 * p.ang); sy += L * Math.sin(4 * p.ang); }
    const phi0 = (sx || sy) ? normPi(Math.atan2(sy, sx) / 4) : 0, dev = a => Math.min(angDiff(a, phi0), angDiff(a, phi0 + Math.PI / 2));
    let junk = 0;
    pieces = pieces.filter(p => {
      if (p.s1 - p.s0 >= cfg.minWallPiece || p.arc) return true;   /* звено дуги — не обрывок */
      const u = dirU(p.ang), n = dirN(p.ang), end = s => ex.verts.some(v => Math.abs(dot(n, v.p) - p.c) < 120 && Math.abs(dot(u, v.p) - s) < 120);
      if (dev(p.ang) <= cfg.pieceDev * D2R && !(end(p.s0) && end(p.s1))) return true;
      left.push(...p.segs); junk++; return false;
    });
    if (junk) rep.push({ t: `${f.name}: коротких обрывков у проёмов и сканов — ${junk}, в стены не взяты` });
    /* кромка ригеля в стенах: участок, где есть только потолочная линия, а рядом (не дальше ригеля) идёт
       параллельная стена с линией пола — это не стена, а ребро ригеля. Из-за него контур «уезжал» на ширину ригеля. */
    let edges = 0;
    for (const p of pieces) {
      const u = dirU(p.ang), fr = mergeIntervals(p.segs.filter(q => q.level === 'floor').map(q => [dot(u, q.a), dot(u, q.b)].sort((m, k) => m - k)), 150);
      const cov = fr.reduce((a, v) => a + v[1] - v[0], 0), len = p.s1 - p.s0;
      if (!fr.length || cov > .6 * len || len < 800) continue;
      const nb = pieces.some(q => q !== p && angDiff(q.ang, p.ang) < 3 * D2R && (d => d >= cfg.beamMinW && d <= cfg.beamMaxW)(Math.abs(q.c - p.c))
        && q.segs.some(s => s.level === 'floor') && Math.min(q.s1, p.s1) - Math.max(q.s0, p.s0) > .5 * len);
      if (!nb) continue;
      const keep = p.segs.filter(q => q.level === 'floor' || fr.some(v => dot(u, q.mid) > v[0] - 150 && dot(u, q.mid) < v[1] + 150));
      if (!keep.length || keep.length === p.segs.length) continue;
      left.push(...p.segs.filter(q => !keep.includes(q))); p.segs = keep; Object.assign(p, fitPiece(keep, p.ang)); edges++;
    }
    if (edges) rep.push({ t: `${f.name}: кромок ригеля, принятых за стену, исправлено — ${edges}` });
    return { f, H, ...ex, pieces, left, small: sf.pts, twoLevel, scans: sc.scans };
  });
  const phi = dominantAngle(per.flatMap(x => x.pieces));
  const walls = [], loops = [], openings = [], comms = [], marks = [];
  let snapped = 0, total = 0, maxDev = 0, unaligned = [];
  for (const x of per) {
    snapPieces(x.pieces, phi, cfg); mergeParallel(x.pieces);
    const { P, loops: L, endPt } = joinAndLoops(x.pieces, cfg);
    let roomNo = 0, unused = 0;
    const built = [];
    for (const lp of L) {
      const len = lp.chain.reduce((s, c) => s + (P[c.p].s1 - P[c.p].s0), 0);
      if (lp.chain.length < (lp.closed ? 3 : 2) || len < 1500) { lp.chain.forEach(c => x.left.push(...P[c.p].segs)); continue; }
      const notches = collapseNotches(P, lp.chain, lp.closed, endPt);
      const v = loopVertices(P, lp.chain, lp.closed, endPt);
      if (lp.closed && Math.abs(area(v)) < 2e5) { lp.chain.forEach(c => x.left.push(...P[c.p].segs)); continue; }
      built.push({ lp, v, notches });
    }
    // помещение или короб/колонна внутри другого контура
    built.sort((a, b) => Math.abs(area(b.v)) - Math.abs(area(a.v)));
    for (const b of built) {
      const A = Math.abs(area(b.v)) / 1e6, host = built.find(o => o !== b && o.lp.closed && Math.abs(area(o.v)) > Math.abs(area(b.v)) && inside(centroid(b.v), o.v));
      const kind = b.lp.closed && host && A < 6 ? 'box' : 'room';
      const loop = { id: uid('L'), file: x.f.id, kind, closed: b.lp.closed, h: Math.round(x.H), name: kind === 'box' ? 'Короб / колонна' : `Помещение ${loops.filter(l => l.kind === 'room').length + 1}`, walls: [] };
      if (kind === 'room') roomNo++;
      const n = b.lp.chain.length, ccw = area(b.v) > 0, segN = b.lp.closed ? n : n;
      for (let k = 0; k < segN; k++) {
        const c = b.lp.chain[k], pc = P[c.p], a = b.v[k], bb = b.v[(k + 1) % b.v.length];
        if (!b.lp.closed && k === n) break;
        const u = dirU(pc.ang), s = p => (dot(u, p) - dot(u, a)) * c.dir;
        const w = {
          id: uid('w'), loop: loop.id, file: x.f.id, ang: pc.ang, c: pc.c, a: [...a], b: [...bb],
          t: kind === 'box' ? 0 : cfg.wallT, tSrc: kind === 'box' ? 'короб' : 'по умолчанию',
          snapped: !!pc.snapped, dev: pc.dev || 0, synthetic: !!pc.synthetic, note: pc.note || '',
          arcId: pc.arc && pc.arc.id, arcR: pc.arc && Math.round(pc.arc.r), arcC: pc.arc && [Math.round(pc.arc.cx), Math.round(pc.arc.cy)],
          arcLen: pc.arc && Math.round(Math.abs(pc.arc.a1 - pc.arc.a0) * pc.arc.r), arcDeg: pc.arc && Math.round(Math.abs(pc.arc.a1 - pc.arc.a0) / D2R * 10) / 10,
          /* перемычка замыкания: отрезков замера за ней нет, значит стены там тоже нет */
          ghost: !!pc.synthetic && !(pc.segs || []).length,
          rawF: pc.segs.filter(q => q.level === 'floor' && q.src).flatMap(q => [[q.src[0], q.src[1], q.src[2]], [q.src[3], q.src[4], q.src[5]]]).map(v => v.map(Math.round)),
          rawC: pc.segs.filter(q => q.level === 'ceil' && q.src).flatMap(q => [[q.src[0], q.src[1], q.src[2]], [q.src[3], q.src[4], q.src[5]]]).map(v => v.map(Math.round)),
          floorCov: pc.segs.filter(q => q.level === 'floor').map(q => [s(q.a), s(q.b)].sort((m, n2) => m - n2)),
          ceilCov: pc.segs.filter(q => q.level === 'ceil').map(q => [s(q.a), s(q.b)].sort((m, n2) => m - n2))
        };
        w.floorCov = mergeIntervals(w.floorCov, 30); w.ceilCov = mergeIntervals(w.ceilCov, 30);
        walls.push(w); loop.walls.push(w.id); total++; if (w.snapped) snapped++; maxDev = Math.max(maxDev, w.dev);
        if (!w.snapped && !w.synthetic && !w.arcId && kind === 'room') unaligned.push(w);   /* звенья дуги по осям не выравниваются намеренно */
        for (const nt of b.notches.filter(q => q.piece === pc)) {
          const s1 = s(nt.p1), s2 = s(nt.p2);
          openings.push({ id: uid('o'), wall: w.id, kind: 'door', s0: Math.min(s1, s2), s1: Math.max(s1, s2), bottom: 0, h: cfg.doorH, depth: Math.round(nt.depth), auto: true, note: 'дверь по откосам в контуре пола' });
          if (w.tSrc === 'по умолчанию') { w.t = Math.round(nt.depth / 10) * 10; w.tSrc = 'по глубине откоса'; }
        }
      }
      if (!b.lp.closed) rep.push({ w: 1, t: `${x.f.name}: контур «${loop.name}» не замкнут — проверьте разрыв; площадь посчитана по замыканию крайних точек` });
      loops.push(loop);
    }
    x.loops = loops.filter(l => l.file === x.f.id);
    const rl = x.loops.filter(l => l.kind === 'room'), base = roomBase(x.f);
    if (rl.length === 1 && base && (x.f.label || x.f.title || !/^\d*$/.test(base))) rl[0].name = base;
  }
  for (const l of loops) recomputeLoop(l, walls);
  const rooms = loops.filter(l => l.kind === 'room'), others = loops.filter(l => l.kind !== 'room');
  rooms.sort((a, b) => Math.round(b.cen[1] / 2500) - Math.round(a.cen[1] / 2500) || a.cen[0] - b.cen[0]);
  rooms.forEach((l, i) => { if (/^Помещение \d+$/.test(l.name)) l.name = `Помещение ${i + 1}`; });
  loops.splice(0, loops.length, ...rooms, ...others);
  inferThickness(walls, loops, cfg);
  dropNestedWalls(walls, loops, cfg, rep);
  weldWalls(walls, loops, cfg);
  for (const x of per) detectOpenings(x, walls, loops, openings, cfg, rep);
  sanityOpenings(walls, openings, cfg, rep, new Map(per.map(x => [x.f.id, x.f.name])));
  for (const x of per) detectComms(x, walls, loops, comms, cfg, marks);
  const over = [];
  cfg.openings = openings; cfg.phi = phi; for (const x of per) detectOverhead(x, walls, loops, comms, over, cfg, rep); delete cfg.openings;
  for (const x of per) passagesUnderBeams(x, walls, loops, openings, over, cfg, rep);
  dropCrossingBeams(over, walls, rep);
  alignLinear(comms, walls, loops, cfg);
  linkTwins(walls, openings);
  // восстановление ручных правок
  if (keep.comms) for (const c of comms) { const o = keep.comms.find(k => k.id === c.id); if (o) Object.assign(c, { type: o.type, ext: o.ext, w: o.w, h: o.h, note: o.note, typed: o.typed }); }
  if (keep.manualComms) for (const o of keep.manualComms) attachComm(o, walls, loops, comms);
  if (keep.walls) for (const w of walls) { const o = keep.walls.find(k => k.tSrc === 'задано' && sameLine(k, w)); if (o) { w.t = o.t; w.tSrc = 'задано'; } }
  if (keep.openings) for (const o of keep.openings.filter(o => !o.auto && o.mid)) {
    let best = null, bd = 300; for (const w of walls) { const pr = segProj(o.mid, w.a, w.b); if (pr.d < bd) { bd = pr.d; best = w; } }
    if (!best) continue; const L = dist(best.a, best.b), sm = segProj(o.mid, best.a, best.b).t * L, half = (o.s1 - o.s0) / 2;
    removeOverlaps(openings, best.id, sm - half, sm + half); openings.push({ ...o, wall: best.id, s0: Math.max(0, sm - half), s1: Math.min(L, sm + half) });
  }
  if (keep.loops) for (const l of loops) { const o = keep.loops.find(k => k.cen && inside(k.cen, loopPoly(l, walls))); if (o) { l.name = o.name; if (o.dirNo != null) l.dirNo = o.dirNo; if (o.hSet) { l.h = o.h; l.hSet = true; } } }
  if (keep.walls) for (const w of walls) { const o = keep.walls.find(k => k.h && sameLine(k, w)); if (o) w.h = o.h; }
  /* цвет, заданный замерщиком, переживает перестроение плана: стена — по своей линии,
     проём и коммуникация — по ближайшей точке, где они стояли до перестроения */
  if (keep.walls) for (const w of walls) { const o = keep.walls.find(k => k.col && sameLine(k, w)); if (o) w.col = o.col; }
  if (keep.walls) for (const w of walls) { const o = keep.walls.find(k => k.mat && sameLine(k, w)); if (o) w.mat = o.mat; }   // материал стены, заданный замерщиком
  for (const [list, src, tol] of [[openings, keep.colOpen, 400], [comms, keep.colComm, 250]]) {
    if (!src || !src.length) continue;
    for (const o of list) {
      const p = o.wall ? (() => { const w = walls.find(x => x.id === o.wall); return w ? wallAt(w, o.s0 != null ? (o.s0 + o.s1) / 2 : o.s) : null; })() : o.p;
      if (!p) continue;
      let best = null, bd = tol;
      for (const k of src) { const d = dist(k.p, p); if (d < bd) { bd = d; best = k; } }
      if (best) o.col = best.col;
    }
  }
  const nScan = per.reduce((s, x) => s + x.scans.length, 0); if (nScan) rep.push({ t: `Сканы плоскостей (зигзаги): ${nScan} линий — в построении не участвуют` });
  const ghosts = walls.filter(w => w.ghost);
  if (ghosts.length) rep.push({ w: 1, t: `Перемычек замыкания контура: ${ghosts.length} (${ghosts.map(w => Math.round(wallLen(w)) + ' мм').join(', ')}). За ними нет ни одной линии замера, поэтому стеной они не считаются: контур замкнут, но в 3D и в выгрузке их нет. Если стена там есть — задайте ей толщину, и она станет обычной стеной` });
  const nRay = files.reduce((s, f) => s + (f.keepRays ? 0 : (f.rays || []).length), 0);
  if (nRay) rep.push({ t: `Лучей прибора («паутина» от станции к точкам) отброшено: ${nRay} — в модель, на план и в DXF не идут` });
  const model = { walls, loops, openings, comms, marks, over, furn: keep.furn || [], removed: keep.removed || [], scans: per.flatMap(x => x.scans.map(l => l.slice(0, 6))) };
  // ригели и подиумы, построенные вручную, переживают перестроение
  for (const v of keep.manualOver || []) { const c = centroid(v.pts), l = roomAt({ loops, walls }, c, 3000); over.push({ ...v, loop: l?.id ?? null, h: v.kind === 'podium' ? v.h : (l?.h ?? v.h) }); }
  applyRemoved(model);
  /* Дуги собраны ещё на отрезках замера — здесь только пишем в отчёт, что именно получилось. */
  {
    const seen = new Map();
    for (const w of model.walls) if (w.arcId && !seen.has(w.arcId)) seen.set(w.arcId, { w, n: 0 });
    for (const w of model.walls) if (w.arcId) seen.get(w.arcId).n++;
    for (const { w, n } of seen.values()) rep.push({ t: `Дуга: полукруглая стена R${w.arcR} мм, ${w.arcDeg}°, по дуге ${w.arcLen} мм — ${n} звеньев по точкам замера` });
  }
  rep.unshift({ t: `Стен: ${total}, выровнено по осям: ${snapped}, макс. поправка угла ${maxDev.toFixed(2)}°` });
  if (unaligned.length) rep.push({ w: 1, t: `Не выровнено стен: ${unaligned.length} (наклонные или за пределом допуска)` });
  rep.push({ t: `Помещений: ${model.loops.filter(l => l.kind === 'room').length}, коробов/колонн: ${model.loops.filter(l => l.kind === 'box').length}, проёмов: ${model.openings.length}, коммуникаций: ${model.comms.length}${marks.length ? `, меток: ${marks.length}` : ''}, ригелей/контуров потолка: ${over.length}` });
  model.tie = files.map(f => { const l = loops.find(q => q.file === f.id && q.kind === 'room'); return { file: f.id, name: roomBase(f), placed: !!f.placed, manual: !!f.manual, weak: !!f.tieWeak, info: f.info, loop: l?.id || null }; });
  model.dims = (keep.dims || []).map(d => ({ ...d })); model.report = rep; model.phi = phi; return model;
}
/* проём в межкомнатной стене виден из обоих помещений: связываем пару */
function partnerWall(w, walls, s0 = 0, s1 = wallLen(w)) { // стена соседнего помещения напротив участка [s0, s1]
  const u = wallU(w), base = dot(u, w.a); let best = null;
  for (const v of walls) {
    if (v === w || v.loop === w.loop || !v.out || angDiff(v.ang, w.ang) > 1.5 * D2R || dot(v.out, w.out) > -0.95) continue;
    const d = dot(w.out, [v.a[0] - w.a[0], v.a[1] - w.a[1]]); if (d < 20 || d > Math.max(w.t + 120, 300)) continue;
    const va = dot(u, v.a) - base, vb = dot(u, v.b) - base, ov = Math.min(s1, Math.max(va, vb)) - Math.max(s0, Math.min(va, vb));
    if (ov < Math.min(100, (s1 - s0) * 0.5)) continue;
    if (!best || d < best.d) best = { v, d };
  }
  return best?.v || null;
}
function projectOpening(o, w, v) { const L = wallLen(v), a = segProj(wallAt(w, o.s0), v.a, v.b), b = segProj(wallAt(w, o.s1), v.a, v.b); return [Math.min(a.t, b.t) * L, Math.max(a.t, b.t) * L, Math.max(a.d, b.d)]; }
function linkTwins(walls, openings) {
  for (const o of openings) delete o.twinOf;
  for (const o of openings) {
    if (o.twinOf) continue; const w = walls.find(x => x.id === o.wall), v = w && partnerWall(w, walls, o.s0, o.s1); if (!v) continue;
    const [s0, s1] = projectOpening(o, w, v), q = openings.find(q => q !== o && q.wall === v.id && !q.twinOf && q.s0 < s1 - 50 && q.s1 > s0 + 50);
    if (q) q.twinOf = o.id;
  }
}
