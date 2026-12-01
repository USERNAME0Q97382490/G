/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- каталог мебели
   Мебель берётся готовыми блоками DXF (например, библиотеки cadblock.org) и расставляется
   по плану: перетаскиванием мышью, с поворотом и своим цветом. Единицы файла читаются из
   заголовка ($INSUNITS) и переводятся в миллиметры — файлы бывают в метрах, дюймах и футах.
   Каталог хранится в браузере (localStorage), а расставленная мебель — внутри проекта,
   поэтому проект остаётся самодостаточным и открывается на другом компьютере. */

const FURN_UNITS = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 0.0254, 9: 0.0000254, 10: 914.4, 11: 0.0000000254, 12: 0.000001, 13: 0.001, 14: 100, 15: 10000, 16: 1000000 };
const FURN_H = 750;                      // высота по умолчанию, мм (стол)
S.furn = (() => { try { return JSON.parse(localStorage.getItem('4meter.furn') || '[]'); } catch (e) { return []; } })();
function furnSave() { try { localStorage.setItem('4meter.furn', JSON.stringify(S.furn)); return true; } catch (e) { return false; } }

/* ---- разбор DXF: пары «код/значение», блоки и вставки ---- */
function furnPairs(text) {
  const L = String(text).replace(/\r/g, '').split('\n'), out = [];
  for (let i = 0; i + 1 < L.length; i += 2) out.push([L[i].trim(), L[i + 1].trim()]);
  return out;
}
/* дуга и окружность разбиваются на отрезки: хорда не дальше 1 мм от дуги, но не меньше 8 частей */
function furnArc(cx, cy, r, a0, a1) {
  let d = a1 - a0; while (d < 0) d += 2 * Math.PI; while (d > 2 * Math.PI) d -= 2 * Math.PI;
  const n = Math.max(8, Math.min(96, Math.ceil(d / Math.max(0.08, 2 * Math.acos(Math.max(-1, 1 - 1 / Math.max(r, 1)))))));
  const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + d * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
/* собрать сущности секции: {type, d:{код:[значения]}, verts:[[x,y]…]} */
function furnEnts(pairs, from, to) {
  const out = []; let i = from;
  while (i < to) {
    if (pairs[i][0] !== '0') { i++; continue; }
    const type = pairs[i][1]; let j = i + 1; const d = {}, verts = [];
    while (j < to && pairs[j][0] !== '0') {
      const [k, v] = pairs[j];
      if (type === 'LWPOLYLINE' && k === '10') verts.push([+v, 0]);
      else if (type === 'LWPOLYLINE' && k === '20' && verts.length) verts[verts.length - 1][1] = +v;
      else (d[k] ||= []).push(v);
      j++;
    }
    out.push({ type, d, verts }); i = j;
  }
  return out;
}
/* развернуть сущности в ломаные с учётом преобразования вставки */
function furnFlat(ents, blocks, xf, depth, out) {
  if (depth > 6) return out;
  const put = (pts, closed) => { if (pts.length > 1) out.push({ pts: pts.map(xf), closed: !!closed }); };
  let poly = null;                                    // старый POLYLINE собирается из VERTEX
  for (const e of ents) {
    const n = (k, i = 0) => +(e.d[k]?.[i] ?? 0);
    switch (e.type) {
      case 'LINE': put([[n('10'), n('20')], [n('11'), n('21')]], false); break;
      case 'LWPOLYLINE': put(e.verts, (n('70') & 1) === 1); break;
      case 'POLYLINE': poly = { pts: [], closed: (n('70') & 1) === 1 }; break;
      case 'VERTEX': if (poly) poly.pts.push([n('10'), n('20')]); break;
      case 'SEQEND': if (poly) { put(poly.pts, poly.closed); poly = null; } break;
      case 'ARC': put(furnArc(n('10'), n('20'), n('40'), n('50') * Math.PI / 180, n('51') * Math.PI / 180), false); break;
      case 'CIRCLE': put(furnArc(n('10'), n('20'), n('40'), 0, 2 * Math.PI), true); break;
      case 'ELLIPSE': { const r = Math.hypot(n('11'), n('21')); if (r > 0) put(furnArc(n('10'), n('20'), r, 0, 2 * Math.PI), true); break; }
      case 'SOLID': case 'TRACE': put([[n('10'), n('20')], [n('11'), n('21')], [n('13'), n('23')], [n('12'), n('22')]], true); break;
      case 'INSERT': {
        const b = blocks[e.d['2']?.[0]]; if (!b) break;
        const sx = e.d['41'] ? n('41') : 1, sy = e.d['42'] ? n('42') : 1, a = n('50') * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const dx = n('10'), dy = n('20');
        const inner = p => { const x = (p[0] - b.base[0]) * sx, y = (p[1] - b.base[1]) * sy; return xf([dx + x * ca - y * sa, dy + x * sa + y * ca]); };
        furnFlat(b.ents, blocks, inner, depth + 1, out);
        break;
      }
    }
  }
  if (poly) put(poly.pts, poly.closed);
  return out;
}
/* предметы мебели из файла. Один файл библиотеки обычно содержит вид сверху и две развёртки —
   берём только вид сверху («plan»), он и нужен для расстановки по плану помещения. */
function furnItems(text, fileName) {
  const P = furnPairs(text);
  let unit = 0;
  for (let i = 0; i + 1 < P.length; i++) if (P[i][0] === '9' && P[i][1] === '$INSUNITS') { unit = +P[i + 1][1]; break; }
  const sec = name => { for (let i = 0; i < P.length; i++) if (P[i][0] === '2' && P[i][1] === name) { for (let j = i; j < P.length; j++) if (P[j][0] === '0' && P[j][1] === 'ENDSEC') return [i, j]; } return null; };
  const bs = sec('BLOCKS'), es = sec('ENTITIES');
  const blocks = {};
  if (bs) {
    const E = furnEnts(P, bs[0], bs[1]); let cur = null;
    for (const e of E) {
      if (e.type === 'BLOCK') cur = blocks[e.d['2']?.[0] || ''] = { base: [+(e.d['10']?.[0] || 0), +(e.d['20']?.[0] || 0)], ents: [] };
      else if (e.type === 'ENDBLK') cur = null;
      else if (cur) cur.ents.push(e);
    }
  }
  const top = es ? furnEnts(P, es[0], es[1]) : [];
  const views = [];
  const named = top.filter(e => e.type === 'INSERT' && blocks[e.d['2']?.[0]]);
  if (named.length) for (const e of named) views.push({ name: e.d['2'][0], ents: [e] });
  else views.push({ name: (fileName || 'мебель').replace(/\.dxf$/i, ''), ents: top });
  const planRe = /\bplan\b|план|top|сверху/i;
  const items = [];
  for (const v of views) {
    const polys = furnFlat(v.ents, blocks, p => p, 0, []);
    if (!polys.length) continue;
    let k = FURN_UNITS[unit] || 0;
    const bb = furnBox(polys);
    if (!k) k = bb.w > 50 ? 1 : bb.w > 5 ? 10 : 1000;      // единиц в файле нет — по габариту: мм, см или метры
    const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
    const pl = polys.map(q => {
      const pts = q.pts.map(p => [Math.round((p[0] - cx) * k), Math.round((p[1] - cy) * k)]);
      let closed = q.closed;
      if (!closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 2) { pts.pop(); closed = true; }
      return { closed, pts };
    }).filter(q => q.pts.length > 1);
    const b2 = furnBox(pl);
    if (b2.w < 20 || b2.d < 20 || b2.w > 20000 || b2.d > 20000) continue;   // не мебель: рамка листа, штамп, мелочь
    items.push({ id: C.uid('fu'), name: furnName(v.name, fileName), from: fileName || '', view: planRe.test(v.name) ? 'план' : (/front|фронт|спереди/i.test(v.name) ? 'вид спереди' : /side|сбоку|бок/i.test(v.name) ? 'вид сбоку' : ''), polys: pl, w: Math.round(b2.w), d: Math.round(b2.d), h: FURN_H });
  }
  /* вид сверху ставят на план, остальные виды остаются в каталоге — их видно в полном списке */
  const plan = items.filter(it => it.view === 'план');
  for (const it of items) it.plan = plan.length ? it.view === 'план' : true;
  return items;
}
function furnName(block, file) {
  let n = String(block || '').replace(/\s*(plan|вид сверху)\s*$/i, '').trim();
  if (!n || /^\*/.test(n)) n = String(file || 'мебель').replace(/\.dxf$/i, '');
  return n.slice(0, 70);
}
function furnBox(polys) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of polys) for (const p of q.pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0, y0, x1, y1, w: x1 - x0, d: y1 - y0 };
}
/* ---- расстановка ---- */
function furnPlaced() { return S.model?.furn || []; }
function furnAt(p) {                                   // предмет под точкой плана (сверху вниз)
  const list = furnPlaced();
  for (let i = list.length - 1; i >= 0; i--) { const v = list[i], b = furnWorld(v); if (furnHit(b, p)) return v; }
  return null;
}
function furnWorld(v) {                                // ломаные предмета в координатах объекта
  const ca = Math.cos(v.ang || 0), sa = Math.sin(v.ang || 0), k = v.scale || 1;
  return v.polys.map(q => ({ closed: q.closed, pts: q.pts.map(p => [v.p[0] + p[0] * k * ca - p[1] * k * sa, v.p[1] + p[0] * k * sa + p[1] * k * ca]) }));
}
function furnHit(world, p) {
  const b = furnBox(world), m = 40;
  return p[0] > b.x0 - m && p[0] < b.x1 + m && p[1] > b.y0 - m && p[1] < b.y1 + m;
}
function furnAdd(item, p) {
  if (!S.model) return status('Сначала откройте замер.', true);
  push();
  (S.model.furn ||= []).push({ id: C.uid('f'), src: item.id, name: item.name, p: [p[0], p[1]], ang: 0, scale: 1, h: item.h || FURN_H, polys: item.polys });
  S.sel = { type: 'furn', id: S.model.furn[S.model.furn.length - 1].id };
  changed(); status(`Поставлено: ${item.name}. Тяните мышью, поворот — в свойствах.`);
}
/* ---- рисование на плане ---- */
function drawFurn(P, o) {
  const list = furnPlaced(); if (!list.length || o.furn === false) return;
  for (const v of list) {
    const sel = S.sel?.type === 'furn' && S.sel.id === v.id, col = v.col || '#6b5563', rgb = v.col || null;
    for (const q of furnWorld(v)) {
      if (q.closed) P.poly(q.pts, { fill: v.col ? v.col + '2e' : '#efe9ec', col, rgb, w: sel ? 1.8 : 1, layer: 'МЕБЕЛЬ' });
      else P.poly(q.pts, { col, rgb, w: sel ? 1.8 : 1, open: true, layer: 'МЕБЕЛЬ' });
    }
    if (sel && o.furnLabels !== false && P.kind !== 'dxf') {
      const b = furnBox(furnWorld(v));
      P.text([(b.x0 + b.x1) / 2, b.y1 + 60], v.name, { size: (o.fs || 11) * .8, col: dark(col), bg: '#fff', layer: 'МЕБЕЛЬ' });
    }
  }
}
/* ---- объём для 3D, DXF 3D и OBJ ----
   В библиотеках вид сверху нарисован отдельными отрезками и дугами, замкнутых контуров там обычно нет.
   Поэтому для объёма связные куски собираются в группы (столешница, каждое сиденье), и каждая группа
   выдавливается по своей выпуклой оболочке на высоту предмета. Мелочь (ручки, швы) остаётся плоской. */
function furnGroups(polys, tol = 4) {
  const par = polys.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const grid = new Map(), key = (x, y) => Math.round(x / tol) + ',' + Math.round(y / tol);
  polys.forEach((q, i) => {
    for (const p of q.pts) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const k = key(p[0] + dx * tol, p[1] + dy * tol), lst = grid.get(k);
      if (lst) for (const j of lst) par[find(i)] = find(j);
    }
    for (const p of q.pts) { const k = key(p[0], p[1]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  });
  const m = new Map(); polys.forEach((q, i) => { const r = find(i); (m.get(r) || m.set(r, []).get(r)).push(q); });
  return [...m.values()];
}
function furnHull(pts) {                                   // выпуклая оболочка (обход Эндрю)
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
function furnSolids(v) {
  const out = [], h = v.h || FURN_H, world = furnWorld(v);
  for (const g of furnGroups(world)) {
    const pts = g.flatMap(q => q.pts), b = furnBox(g);
    if (b.w >= 150 && b.d >= 150) {
      const hull = furnHull(pts); if (hull.length < 3) continue;
      const n = hull.length;
      for (let i = 0; i < n; i++) { const a = hull[i], c = hull[(i + 1) % n]; out.push({ p: [[...a, 0], [...c, 0], [...c, h], [...a, h]], tag: v.id, col: 'furn' }); }
      out.push({ p: hull.map(p => [...p, h]), tag: v.id, col: 'furn', top: true });
    } else for (const q of g) out.push({ p: q.pts.map(p => [...p, 2]), tag: v.id, col: 'furn', flat: true });
  }
  return out;
}
function furnAllSolids() { return furnPlaced().flatMap(furnSolids); }

/* ---- каталог в левой панели ---- */
function furnPanel() {
  const box = $('furnList'); if (!box) return;
  $('furnCount').textContent = S.furn.length;
  const show = S.furnAll ? S.furn : S.furn.filter(it => it.plan !== false);
  $('furnAllBtn').textContent = S.furnAll ? `Только виды сверху (${S.furn.filter(it => it.plan !== false).length})` : `Показать все виды из файлов (${S.furn.length})`;
  box.innerHTML = show.length ? show.map((it, i) => `<div class="card"><div class="row"><b>${i + 1}.</b><input data-fname="${it.id}" value="${esc(it.name)}" title="Название предмета — можно изменить" style="flex:1"></div>
    <div class="hint">${it.w}×${it.d} мм${it.view ? ' · ' + it.view : ''}${it.from ? ' · ' + esc(it.from) : ''}</div>
    <div class="row"><span class="hint">Высота, мм</span><input type="number" data-fh="${it.id}" value="${it.h || FURN_H}" min="10" max="4000" step="10" style="width:72px"></div>
    <div class="btns"><button data-fput="${it.id}" class="primary">Поставить</button><button data-fdel="${it.id}" title="Убрать из каталога">×</button></div></div>`).join('')
    : '<p class="hint">Каталог пуст. Загрузите файлы DXF — каждый предмет попадёт сюда и останется в браузере до следующего раза.</p>';
  box.querySelectorAll('[data-fput]').forEach(b => b.onclick = () => {
    S.furnPick = S.furn.find(x => x.id === b.dataset.fput); setTool('furn');
    status(`${S.furnPick.name}: кликните по плану, куда поставить.`);
  });
  box.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { S.furn = S.furn.filter(x => x.id !== b.dataset.fdel); furnSave(); furnPanel(); });
  box.querySelectorAll('[data-fh]').forEach(inp => inp.onchange = () => { const it = S.furn.find(x => x.id === inp.dataset.fh); if (it) { it.h = Math.max(10, +inp.value || FURN_H); furnSave(); } });
  box.querySelectorAll('[data-fname]').forEach(inp => inp.onchange = () => {
    const it = S.furn.find(x => x.id === inp.dataset.fname); if (!it) return;
    it.name = inp.value.trim().slice(0, 70) || it.name; furnSave(); furnPanel();
    status(`Предмет переименован: ${it.name}`);
  });
}
/* ---- загрузка файлов каталога ---- */
async function furnImport(files) {
  let added = 0, skipped = 0;
  for (const f of files) {
    let text; try { text = await f.text(); } catch (e) { skipped++; continue; }
    let items = []; try { items = furnItems(text, f.name); } catch (e) { items = []; }
    if (!items.length) { skipped++; continue; }
    for (const it of items) { if (!S.furn.some(x => x.name === it.name && x.w === it.w && x.d === it.d && x.from === it.from)) { S.furn.push(it); added++; } }
  }
  if (!furnSave()) status('Каталог не поместился в память браузера: удалите лишние предметы.', true);
  furnPanel();
  status(added ? `В каталог добавлено: ${added}${skipped ? `, пропущено файлов: ${skipped}` : ''}. Нажмите «Поставить» и кликните по плану.`
    : 'Мебель в файлах не найдена: нужен DXF с видом сверху (блоки, линии или полилинии).', !added);
}
$('furnAllBtn').onclick = () => { S.furnAll = !S.furnAll; furnPanel(); };
$('bFurnAdd').onclick = () => $('fFurn').click();
$('fFurn').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; await furnImport(fs); };
$('bFurnClear').onclick = () => { if (!S.furn.length) return status('Каталог и так пуст.'); S.furn = []; furnSave(); furnPanel(); status('Каталог мебели очищен. Расставленная мебель в проекте остаётся.'); };
furnPanel();
