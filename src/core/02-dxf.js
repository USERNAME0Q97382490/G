/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------------ DXF */
function parseDXF(text) {
  const L = text.split(/\r?\n/);
  let units = 0;
  for (let i = 0; i < Math.min(L.length - 3, 4000); i++) if (L[i].trim() === '$INSUNITS') { units = parseInt(L[i + 2]) || 0; break; }
  let i = 0;
  for (; i < L.length - 1; i++) if (L[i].trim() === '2' && L[i + 1].trim() === 'ENTITIES') break;
  if (i >= L.length - 1) i = 0;
  const lines = [], pts = [], texts = [];
  let ent = null, poly = null;
  const flush = () => {
    if (!ent) return;
    const g = ent.g, f = c => { const r = g.find(x => x[0] === c); return r ? +r[1] : 0; };
    if (ent.t === 'LINE') lines.push([f(10), f(20), f(30), f(11), f(21), f(31)]);
    else if (ent.t === 'LWPOLYLINE') {
      const xs = [], ys = []; for (const [c, v] of g) { if (c === 10) xs.push(+v); if (c === 20) ys.push(+v); }
      const z = f(38), closed = (f(70) & 1) === 1;
      for (let k = 0; k + 1 < xs.length; k++) lines.push([xs[k], ys[k], z, xs[k + 1], ys[k + 1], z]);
      if (closed && xs.length > 2) lines.push([xs[xs.length - 1], ys[ys.length - 1], z, xs[0], ys[0], z]);
    } else if (ent.t === 'POLYLINE') poly = { v: [], closed: (f(70) & 1) === 1, mesh: (f(70) & (16 | 64)) !== 0 };
    else if (ent.t === 'VERTEX' && poly) { if (!poly.mesh && !(f(70) & 128)) poly.v.push([f(10), f(20), f(30)]); }
    else if (ent.t === 'SEQEND' && poly) {
      const v = poly.v; for (let k = 0; k + 1 < v.length; k++) lines.push([...v[k], ...v[k + 1]]);
      if (poly.closed && v.length > 2) lines.push([...v[v.length - 1], ...v[0]]); poly = null;
    } else if (ent.t === 'POINT') pts.push([f(10), f(20), f(30)]);
    else if (ent.t === 'TEXT' || ent.t === 'MTEXT') {   // надпись внутри файла — возможное название помещения
      const t = g.filter(x => x[0] === 1 || x[0] === 3).map(x => x[1]).join('').replace(/\\P/gi, ' ').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      if (t) texts.push(t);
    }
    ent = null;
  };
  for (i += 2; i < L.length - 1; i += 2) {
    const c = L[i].trim(), v = L[i + 1].trim();
    if (c === '0') { flush(); if (v === 'ENDSEC' || v === 'EOF') break; ent = { t: v, g: [] }; }
    else if (ent) ent.g.push([+c, v]);
  }
  flush();
  let k = units === 6 ? 1000 : units === 5 ? 10 : units === 1 ? 25.4 : 1;
  if (!units || units === 4) { // эвристика: замер в метрах без единиц
    let m = 0; for (const l of lines) m = Math.max(m, Math.abs(l[0]), Math.abs(l[1]), Math.abs(l[3]), Math.abs(l[4]));
    if (!units && m > 0 && m < 150) k = 1000;
  }
  if (k !== 1) { for (const l of lines) for (let j = 0; j < 6; j++) l[j] *= k; for (const p of pts) for (let j = 0; j < 3; j++) p[j] *= k; }
  return { lines, pts, scale: k, texts };
}

/* Точка Leica: 2–3 коротких взаимно перпендикулярных отрезка с общей серединой */
function findCrosses(lines) {
  const cand = [], grid = new Map(), cell = 20, key = (x, y, z) => x + ',' + y + ',' + z;
  lines.forEach((l, i) => {
    const v = [l[3] - l[0], l[4] - l[1], l[5] - l[2]], len = Math.hypot(...v);
    if (len < 8 || len > 300) return;
    const c = { i, len, m: [(l[0] + l[3]) / 2, (l[1] + l[4]) / 2, (l[2] + l[5]) / 2], v: v.map(x => x / len) };
    cand.push(c); const k = key(...c.m.map(x => Math.floor(x / cell))); (grid.get(k) || grid.set(k, []).get(k)).push(c);
  });
  const used = new Set(), out = [];
  for (const c of cand) {
    if (used.has(c.i)) continue;
    const [gx, gy, gz] = c.m.map(x => Math.floor(x / cell)), group = [c];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
      for (const o of grid.get(key(gx + dx, gy + dy, gz + dz)) || []) {
        if (o === c || used.has(o.i) || d3(o.m, c.m) > 4 || Math.abs(o.len - c.len) > Math.max(5, c.len * 0.2)) continue;
        if (group.every(g => Math.abs(g.v[0] * o.v[0] + g.v[1] * o.v[1] + g.v[2] * o.v[2]) < 0.35)) group.push(o);
      }
    if (group.length < 2) continue;
    group.forEach(g => used.add(g.i));
    const p = [0, 0, 0]; group.forEach(g => { for (let j = 0; j < 3; j++) p[j] += g.m[j] / group.length; });
    out.push({ p, idx: group.map(g => g.i) });
  }
  return out;
}

function makeFile(name, text, opts = {}) {
  const { lines, pts, scale, texts } = parseDXF(text);
  if (!lines.length && !pts.length) throw new Error(`В файле «${name}» нет линий замера`);
  const crosses = findCrosses(lines), skip = new Set(crosses.flatMap(c => c.idx));
  const raw = lines.filter((_, i) => !skip.has(i));
  const horiz = raw.filter(l => Math.abs(l[2] - l[5]) < 60 && Math.hypot(l[3] - l[0], l[4] - l[1]) > 100);
  const zs = (horiz.length ? horiz : raw).flatMap(l => [l[2], l[5]]);
  const floor = percentile(zs, 0.02);
  const verts = raw.filter(l => Math.hypot(l[3] - l[0], l[4] - l[1]) < 60 && Math.abs(l[5] - l[2]) > 1500);
  let ceil = verts.length >= 2 ? median(verts.map(l => Math.max(l[2], l[5]))) : percentile(zs, 0.98);
  // потолок — самый высокий уровень горизонтальных линий суммарной длины от 1,5 м (верх двери/ниши не годится)
  const hz = horiz.map(l => ({ z: (l[2] + l[5]) / 2, len: Math.hypot(l[3] - l[0], l[4] - l[1]) })).sort((a, b) => b.z - a.z);
  for (const c of hz) { if (c.z - floor < 1500) break; const lv = hz.filter(q => Math.abs(q.z - c.z) < 60); if (lv.reduce((s, q) => s + q.len, 0) >= 1500) { ceil = Math.max(ceil, median(lv.map(q => q.z))); break; } }
  if (ceil - floor < 1500) ceil = floor + 2700;
  return {
    id: uid('f'), name: name.replace(/\.(dxf|dwg)$/i, ''), key: hash(text), title: fileTitle(texts), label: '',
    raw, pts: crosses.map(c => c.p).concat(pts), floor, ceil, scale, rays: findRays(raw), keepRays: false,
    xf: { ang: 0, dx: 0, dy: 0, dz: 0 }, placed: false, ties: [], info: ''
  };
}
/* название, написанное внутри файла: первая осмысленная надпись (служебные «Экспортируется на…», версии — не в счёт) */
function fileTitle(texts) { return (texts || []).find(t => t.length >= 2 && t.length <= 60 && /[A-Za-zА-Яа-яЁё\u10A0-\u10FF]/.test(t) && !/^(Экспортируется|Exported|AC\d{4}|u\d_a\d+)/i.test(t)) || ''; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i += Math.max(1, s.length >> 14)) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }
