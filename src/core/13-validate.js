/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ тестер модели: ищет геометрические ошибки.
   Возвращает список { id, sev: 'err' | 'warn', code, msg, sel: {type, id}, fix } — sel выделяет объект, fix — доступное исправление */
/* главные оси объекта: взвешенное среднее по длине, вторым проходом — только стены в пределах 6° от него (наклонные не смещают оси) */
function axisPhi(walls, skipId) {
  const ws = walls.filter(w => w.id !== skipId && wallLen(w) > 0); if (!ws.length) return 0;
  let phi = 0; for (let pass = 0; pass < 2; pass++) { let sx = 0, sy = 0; for (const w of ws) { if (pass && Math.min(angDiff(w.ang, phi), angDiff(w.ang, phi + Math.PI / 2)) > 6 * D2R) continue; const L = wallLen(w); sx += L * Math.cos(4 * w.ang); sy += L * Math.sin(4 * w.ang); } if (sx || sy) phi = normPi(Math.atan2(sy, sx) / 4); }
  return phi;
}
function validate(m) {
  const out = [], add = (sev, code, msg, sel, fix) => out.push({ id: code + ':' + (sel?.id || out.length), sev, code, msg, sel, fix });
  if (!m) return out;
  const rooms = m.loops.filter(l => l.kind === 'room'), wl = id => m.walls.find(w => w.id === id);
  // доминирующие оси объекта (взвешенно по длине)
  const phi = axisPhi(m.walls);
  const axisDev = a => Math.min(angDiff(a, phi), angDiff(a, phi + Math.PI / 2));
  const lens = m.walls.map(wallLen).sort((a, b) => a - b), med = lens[lens.length >> 1] || 1000;
  for (const l of m.loops) {
    const ws = l.walls.map(wl).filter(Boolean), n = ws.length, nm = l.name || 'контур';
    if (!n) { add('err', 'loop-empty', `${nm}: контур без стен`, { type: 'loop', id: l.id }); continue; }
    if (l.kind === 'room' && !(l.area > 0)) add('err', 'area-zero', `${nm}: площадь не определена`, { type: 'loop', id: l.id });
    if (l.kind === 'room' && !l.closed) add('warn', 'loop-open', `${nm}: контур не замкнут — площадь приблизительная (≈)`, { type: 'loop', id: l.id });
    ws.forEach((w, k) => {
      const L = wallLen(w), nmW = `${nm}, стена ${k + 1}`;
      if (!(L > 0) || !isFinite(L)) { add('err', 'wall-nan', `${nmW}: некорректные координаты`, { type: 'wall', id: w.id }); return; }
      if (L < 40) add('warn', 'wall-tiny', `${nmW}: слишком короткая (${Math.round(L)} мм)`, { type: 'wall', id: w.id });
      if (L > Math.max(25000, med * 12)) add('err', 'wall-far', `${nmW}: длина ${Math.round(L)} мм — стена «улетела», проверьте соседние стены`, { type: 'wall', id: w.id });
      const dev = axisDev(w.ang) / D2R, d45 = Math.abs(angDiff(w.ang, phi + Math.PI / 4) / D2R);
      if (l.kind === 'room' && dev > 0.4 && Math.min(d45, 90) > 0.4 && L > 150) add(dev > 3 ? 'err' : 'warn', 'wall-slant', `${nmW}: наклон ${dev.toFixed(1)}° от осей (${Math.round(L)} мм) — проверьте, это не ошибка замера?`, { type: 'wall', id: w.id }, 'axis');
      if (w.t != null && (w.t < 0 || w.t > 1500)) add('warn', 'wall-thick', `${nmW}: толщина ${Math.round(w.t)} мм вне 0–1500`, { type: 'wall', id: w.id });
      const nx = ws[(k + 1) % n];
      if ((l.closed || k < n - 1) && nx && nx !== w) {
        const gap = dist(w.b, nx.a); if (gap > 5) add('err', 'wall-gap', `${nmW}: разрыв ${Math.round(gap)} мм до следующей стены`, { type: 'wall', id: w.id });
        const ang = angDiff(w.ang, nx.ang) / D2R; if (ang > 0.2 && ang < 20) add('warn', 'corner-sharp', `${nmW}: стыковка под острым углом ${ang.toFixed(1)}° — возможна ошибка`, { type: 'wall', id: nx.id });
      }
    });
    // самопересечение замкнутого контура
    if (l.kind === 'room' && l.closed && n >= 4) {
      const P = ws.map(w => w.a), X = (p, q, r, s) => { const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (Math.abs(d) < 1e-9) return false; const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d, u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; };
      let bad = false; for (let i = 0; i < n && !bad; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (X(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) { bad = true; break; } }
      if (bad) add('err', 'loop-self', `${nm}: контур пересекает сам себя`, { type: 'loop', id: l.id });
    }
    // наложение коллинеарных стен одного контура
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      const a = ws[i], b = ws[j]; if (angDiff(a.ang, b.ang) > 0.5 * D2R || Math.abs(dot(dirN(a.ang), [b.a[0] - a.a[0], b.a[1] - a.a[1]])) > 5) continue;
      const u = wallU(a), a0 = dot(u, a.a), a1 = dot(u, a.b), b0 = dot(u, b.a), b1 = dot(u, b.b), ov = Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1));
      if (ov > 100 && (a.out && b.out) && dot(a.out, b.out) < -0.9) add('err', 'wall-overlap', `${nm}: две стены накладываются на ${Math.round(ov)} мм`, { type: 'wall', id: b.id });
    }
  }
  // элементы вне помещений: в листы помещений они не попадут
  for (const v of m.over || []) if (!v.loop && v.pts && v.pts.length >= 3)
    add('warn', 'over-noroom', `${v.name || (v.kind === 'podium' ? 'Подиум' : v.kind === 'wall' ? 'Ригель стенный' : v.kind === 'contour' ? 'Контур потолка' : 'Ригель')} вне помещений — попадёт только на общий план`, { type: 'over', id: v.id });
  // связки помещений
  for (const t of m.tie || []) {
    if (!t.placed) add('err', 'tie-none', `${t.name}: точки связки не найдены — положение задано вручную`, t.loop ? { type: 'loop', id: t.loop } : null);
    else if (t.weak && !t.manual) add('warn', 'tie-weak', `${t.name}: ${t.info}`, t.loop ? { type: 'loop', id: t.loop } : null);
  }
  // проёмы
  const byWall = new Map();
  for (const o of m.openings) {
    const w = wl(o.wall); if (!w) { add('err', 'open-orphan', 'Проём без стены', { type: 'open', id: o.id }); continue; }
    const L = wallLen(w); if (o.s0 < -1 || o.s1 > L + 1 || o.s1 <= o.s0) add('err', 'open-range', `Проём выходит за стену (${Math.round(o.s0)}…${Math.round(o.s1)} при длине ${Math.round(L)})`, { type: 'open', id: o.id });
    if (o.s1 - o.s0 < 300 && o.kind !== 'hatch') add('warn', 'open-narrow', `Проём ${Math.round(o.s1 - o.s0)} мм — слишком узкий`, { type: 'open', id: o.id });
    (byWall.get(w.id) || byWall.set(w.id, []).get(w.id)).push(o);
  }
  for (const list of byWall.values()) { list.sort((a, b) => a.s0 - b.s0); for (let i = 1; i < list.length; i++) if (list[i].s0 < list[i - 1].s1 - 1 && list[i].kind !== 'hatch' && list[i - 1].kind !== 'hatch') add('err', 'open-overlap', 'Проёмы накладываются друг на друга', { type: 'open', id: list[i].id }); }
  // коммуникации
  for (const c of m.comms) {
    if (c.surface === 'wall') { const w = wl(c.wall); if (!w) { add('err', 'comm-orphan', `${c.type || 'Коммуникация'}: нет стены`, { type: 'comm', id: c.id }); continue; } if (c.s < -5 || c.s > wallLen(w) + 5) add('warn', 'comm-range', `${c.type || 'Коммуникация'}: вне длины стены`, { type: 'comm', id: c.id }); if (c.z > (Lh(m, w) + 50)) add('warn', 'comm-high', `${c.type}: высота ${Math.round(c.z)} мм выше потолка`, { type: 'comm', id: c.id }); }
  }
  return out;
}
function Lh(m, w) { return m.loops.find(l => l.id === w.loop)?.h || 3000; }
/* выровнять стену по ближайшей оси объекта (поворот вокруг середины) */
function alignWallToAxis(m, id) {
  const w = m.walls.find(x => x.id === id); if (!w) return false;
  const phi = axisPhi(m.walls, id), cand = [phi, phi + Math.PI / 2]; let t = cand[0]; if (angDiff(cand[1], w.ang) < angDiff(cand[0], w.ang)) t = cand[1];
  const mid = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; w.ang = normPi(t); w.c = dot(dirN(w.ang), mid);
  const l = m.loops.find(x => x.id === w.loop); if (l) recomputeLoop(l, m.walls); return true;
}
