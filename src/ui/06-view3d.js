/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- 3D */
let faces3 = null;
function proj3() { const ca = Math.cos(S.v3.yaw), sa = Math.sin(S.v3.yaw), sp = Math.sin(S.v3.pitch), cp = Math.cos(S.v3.pitch); return p => { const x = ca * p[0] - sa * p[1], y = sa * p[0] + ca * p[1]; return [x, -(sp * y + cp * p[2]), -cp * y + sp * p[2]]; }; } // камера смотрит вдоль +y' сверху под углом pitch (правая система, без зеркала)
/* Коммуникация не должна просвечивать сквозь стену, но и мигать при повороте ей нельзя.
   Правило «камера снаружи этой стены» давало именно мигание: при повороте стена разом меняла
   сторону, и все её метки пропадали пачкой. Поэтому проверяем перекрытие честно: закрыта ли
   точка какой-нибудь гранью, которая в этом месте экрана ближе к нам. Глубину грани берём не
   среднюю (для большой стены это неверно), а по её плоскости ровно в этой точке. Метка пропадает
   тогда и только тогда, когда её действительно закрыла стена, и больше не мигает. */
function occluder(F) {
  const pl = [];                                   // плоскости граней: d = A·x + B·y + C, плюс рамка
  for (const g of F) {
    const f = g.f, q = g.q; if (!f || !q || q.length < 3 || f.col === 'comm') continue;
    const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    /* n[2] — это удвоенная площадь грани на экране. У грани, повёрнутой почти ребром, она близка
       к нулю, и коэффициенты плоскости A и B уходят в бесконечность: такая грань «накрывала»
       метки по всему экрану и прятала их навсегда. Поэтому сравниваем экранную площадь с настоящей
       и грани тоньше сотой доли от своей площади в расчёт не берём — закрыть они всё равно ничего не могут. */
    const m = f.p, mu = [m[1][0] - m[0][0], m[1][1] - m[0][1], m[1][2] - m[0][2]], mv = [m[2][0] - m[0][0], m[2][1] - m[0][1], m[2][2] - m[0][2]];
    const a3 = Math.hypot(mu[1] * mv[2] - mu[2] * mv[1], mu[2] * mv[0] - mu[0] * mv[2], mu[0] * mv[1] - mu[1] * mv[0]);
    if (Math.abs(n[2]) < Math.max(1e-6, a3 * 0.01)) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of q) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    pl.push({ q, tag: f.tag, A: -n[0] / n[2], B: -n[1] / n[2], C: q[0][2] + (n[0] * q[0][0] + n[1] * q[0][1]) / n[2], x0, x1, y0, y1 });
  }
  const inside = (q, x, y) => {                     // точка внутри выпуклого или вогнутого многоугольника
    let c = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++)
      if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    return c;
  };
  return (x, y, d, tag) => {
    for (const f of pl) {
      if (f.tag === tag || x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) continue;
      if (f.A * x + f.B * y + f.C <= d + 2) continue;   // грань дальше метки — не мешает
      if (inside(f.q, x, y)) return true;
    }
    return false;
  };
}
let drawn3D = { markers: 0, faces: 0 };     // что нарисовано в последнем кадре — для проверок
function draw3D(r) {
  if (!S.model) return; faces3 = faces3 || C.solids(S.model).concat(furnAllSolids());
  const pr = proj3(); let F = faces3.map(f => ({ f, q: f.p.map(pr) })); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of F) for (const p of g.q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const k = Math.min((r.width - 60) / Math.max(1, x1 - x0), (r.height - 60) / Math.max(1, y1 - y0)) * S.v3.zoom, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const scr = p => [(p[0] - cx) * k + r.width / 2 + S.v3.px, (p[1] - cy) * k + r.height / 2 + S.v3.py];
  F.forEach(g => { g.d = g.q.reduce((s, p) => s + p[2], 0) / g.q.length + (g.f.floor ? -1e5 : 0) + (g.f.col === 'comm' ? 20 : 0); g.s = g.q.map(scr); });
  const hidden = occluder(F);
  /* Коммуникация не должна мигать при повороте. Раньше её проверяли на перекрытие в том числе
     её собственной стеной: метка стоит в 14 мм от поверхности, и на пологих углах стена то
     оказывалась ближе, то нет — метки пропадали и появлялись. Теперь своя стена из проверки
     исключена (передаём её id), поэтому метка держится на месте, пока её не закрыл другой объект.
     Прятать метку с изнанки стены — отдельная галочка: по умолчанию выключена, показ статичный. */
  const CB = new Map((S.model.comms || []).map(c => [c.id, c]));
  const ownWall = tag => { const c = CB.get(tag); return c && c.surface === 'wall' ? c.wall : tag; };
  const hideBack = !!$('v3CommBack')?.checked;
  const facing = c => {                            // смотрим ли мы на ту сторону стены, где висит коммуникация
    const w = c.surface === 'wall' && W(c.wall); if (!w) return true;
    const a = pr([...C.wallAt(w, c.s, -14), c.z || 0]), b = pr([...C.wallAt(w, c.s, (w.t || 0) + 14), c.z || 0]);
    return a[2] >= b[2];
  };
  /* По умолчанию метки и тела коммуникаций видны всегда: при повороте модели они не мигают и не
     пропадают пачкой — замерщику нужно видеть все розетки сразу. Галочка «Прятать с обратной
     стороны стены» возвращает строгое поведение. Своя стена из проверки исключена в любом случае:
     метка стоит в 14 мм от поверхности, и на пологих углах стена то закрывала её, то нет. */
  if (hideBack) F = F.filter(g => {
    if (g.f.col !== 'comm') return true;
    const c = CB.get(g.f.tag); if (c && !facing(c)) return false;
    const m = g.q.reduce((a, p) => [a[0] + p[0] / g.q.length, a[1] + p[1] / g.q.length, a[2] + p[2] / g.q.length], [0, 0, 0]);
    return !hidden(m[0], m[1], m[2], ownWall(g.f.tag));
  });
  if ($('v3Comm').checked) for (const c of S.model.comms) { // метки коммуникаций — в общем порядке глубины, стены их закрывают
    const w = c.surface === 'wall' && W(c.wall), l = Lp(c.loop);
    const p = w ? [...C.wallAt(w, c.s, -14), c.z] : c.p ? [...c.p, c.surface === 'floor' ? 0 : (c.z || l?.h || 2700)] : null; if (!p) continue;
    const q = pr(p); if (hideBack && (!facing(c) || hidden(q[0], q[1], q[2], c.surface === 'wall' ? c.wall : c.id))) continue;
    F.push({ marker: c, d: q[2] + 40, s: [scr(q)] });
  }
  drawn3D = { markers: F.filter(g => g.marker).length, faces: F.filter(g => !g.marker).length, ids: F.filter(g => g.marker).map(g => g.marker.id) };
  F.sort((a, b) => a.d - b.d);
  const light = g => { const p = g.f.p; if (p.length < 3) return 1; const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return .6 + .4 * Math.abs((n[0] * .4 + n[1] * .55 + n[2] * .73) / l); };
  /* окрашенный элемент (стена, проём, коммуникация, ригель, мебель) красит и свои грани в 3D */
  const userRGB = tag => { const o = elById(tag), n = o && o.col ? rgbInt(o.col) : null; return n == null ? null : [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const base = { furn: [196, 176, 150], wall: [226, 233, 242], floor: [240, 243, 248], box: [178, 188, 199], comm: [224, 43, 43], glass: [244, 150, 215], door: [239, 60, 191], beam: [175, 160, 205], podium: [170, 205, 185], sill: [235, 205, 140], hatch: [190, 150, 100] };
  for (const g of F) {
    if (g.f?.edge) { ctx.beginPath(); ctx.moveTo(g.s[0][0], g.s[0][1]); ctx.lineTo(g.s[1][0], g.s[1][1]); ctx.strokeStyle = '#6a3fb0'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 3]); ctx.stroke(); ctx.setLineDash([]); continue; }
    if (g.marker) { const c = g.marker, q = g.s[0], sel = S.sel?.id === c.id; ctx.beginPath(); ctx.arc(q[0], q[1], (sel ? 6 : 4) * (unknownComm(c) ? 1.7 : 1), 0, 7); ctx.fillStyle = sel ? '#f4a259' : c.col || (unknownComm(c) ? COL.unk : c.auto ? '#c8ad84' : '#fff'); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = c.col ? dark(c.col) : unknownComm(c) ? COL.unk : '#6b5d48'; ctx.stroke(); if ($('vComm').checked && S.v3.zoom > 1.6) { ctx.font = '600 10px Arial'; ctx.fillStyle = '#7d1f68'; ctx.textAlign = 'left'; ctx.fillText(CODES[c.type] || '?', q[0] + 6, q[1] - 5); } continue; }
    const sel = (S.sel && g.f.tag === S.sel.id) || S.multi.has(g.f.tag); let c = userRGB(g.f.tag) || base[g.f.col] || [200, 200, 200]; const L = light(g); c = c.map(v => Math.round(v * L));
    ctx.beginPath(); g.s.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.globalAlpha = g.f.col === 'glass' ? .45 : g.f.col === 'door' ? .35 : g.f.col === 'beam' ? .8 : 1; ctx.fillStyle = sel ? '#f4a259' : `rgb(${c})`; ctx.fill(); ctx.globalAlpha = 1;
    ctx.lineWidth = g.f.col === 'comm' ? .8 : .6; ctx.strokeStyle = g.f.col === 'comm' ? '#6b5d48' : '#5d6f82'; ctx.stroke();
  }
  S.v3.last = F;
}
