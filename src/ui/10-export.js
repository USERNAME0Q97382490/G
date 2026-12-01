/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- экспорт и печать */
/* сохранение: локально — обычная загрузка; в окне артефакта — через платформу (DXF упаковывается в ZIP) */
let DL = null; (async () => { try { if (window.claude && typeof window.claude.use === 'function') DL = await window.claude.use('downloads'); } catch (e) { } })();
const ask = msg => { if (DL) return true; try { return confirm(msg); } catch (e) { return true; } };
/* папка выгрузки: File System Access API. Выбранная папка живёт до перезагрузки страницы,
   путь с подпапками («01_Кухня/план.pdf») создаётся сам. */
async function dirWrite(name, data) {
  if (!S.dir) return false;
  try {
    let d = S.dir; const parts = name.split('/'), file = parts.pop();
    for (const p of parts) if (p) d = await d.getDirectoryHandle(p, { create: true });
    const fh = await d.getFileHandle(file, { create: true }), ws = await fh.createWritable();
    await ws.write(data instanceof Blob ? data : new Blob([data])); await ws.close();
    status(`Сохранено: ${S.dirName}/${name}`); return true;
  } catch (e) { status('Не удалось записать в выбранную папку: ' + (e?.message || e) + '. Файл пойдёт в загрузки.', true); S.dir = null; return false; }
}
/* архив при выбранной папке раскладывается в неё файлами — папки помещений создаются сами */
async function downloadSet(files, zipName) {
  if (S.dir) { let n = 0; for (const f of files) { if (!await dirWrite(f.path, f.data instanceof Blob ? f.data : new Blob([f.data]))) break; n++; }
    if (n === files.length) return status(`Сохранено в «${S.dirName}»: файлов ${n}, папки помещений созданы.`); }
  return download(zipName, zip(files), 'application/zip');
}
async function download(name, data, type) {
  if (await dirWrite(name, data)) return;
  if (DL) {
    if (!/\.(json|zip|svg|txt|csv)$/i.test(name)) { data = zip([{ path: name, data: data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data }]); name += '.zip'; }
    try { await DL.save({ filename: name, data }); status('Файл передан на сохранение: ' + name); } catch (e) { status(e?.code === 'declined' ? 'Сохранение отменено.' : 'Сохранение недоступно здесь: ' + (e?.message || e?.code || e), true); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function baseName() { return ($('sObj').value || (S.files[0] && C.roomBase(S.files[0])) || '4meter').replace(/[\\/:*?"<>|]+/g, '_').replace(/^\d+_/, ''); }
function planBounds(loop) { const xs = [], ys = []; for (const w of S.model.walls) { if (loop && w.loop !== loop) continue; for (const p of [w.a, w.b, C.wallAt(w, 0, w.t), C.wallAt(w, C.wallLen(w), w.t)]) { xs.push(p[0]); ys.push(p[1]); } } return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
function sheetScale(b, fw = 390, fh = 230) { const v = $('sScale').value; if (v !== 'auto') return +v; const need = Math.max((b[2] - b[0] + 1400) / fw, (b[3] - b[1] + 1400) / fh); return [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500].find(s => s >= need) || 1000; }
const DXF_LAYERS = [['МЕБЕЛЬ', 34], ['3D_МЕБЕЛЬ', 34], ['СТЕНЫ', 7], ['СТЕНЫ_ЗАЛИВКА', 8], ['ПРОЕМЫ', 30], ['ПРОЕМЫ_ТЕКСТ', 30], ['РАЗМЕРЫ', 5], ['КОММУНИКАЦИИ', 6], ['КОММУНИКАЦИИ_ТЕКСТ', 6], ['ТЕКСТ', 7], ['ПОЛ', 9], ['ЗАМЕР_ПОЛ', 8], ['ЗАМЕР_ПОТОЛОК', 6], ['ЗАМЕР_ПРОЧЕЕ', 9], ['3D_СТЕНЫ', 7], ['3D_ПОЛ', 9], ['3D_КОРОБА', 8], ['3D_КОММУНИКАЦИИ', 6], ['3D_ПРОЕМЫ', 4], ['РИГЕЛИ', 200], ['ПОТОЛОК', 200], ['ПОДОКОННИКИ', 40], ['3D_РИГЕЛИ', 200], ['3D_ПОДОКОННИКИ', 40], ['3D_СТЕНЫ_ТРИ', 7], ['3D_ПОТОЛОК', 200], ['ПОДИУМЫ', 94], ['3D_ПОДИУМЫ', 94]];
/* DXF R2000 с кодовой страницей 1251 — так его читают Базис, AutoCAD, Rhino */
function cp1251(str) {
  const map = { 0x401: 0xA8, 0x451: 0xB8, 0x2013: 0x96, 0x2014: 0x97, 0xB7: 0xB7, 0xB0: 0xB0, 0x2116: 0xB9, 0x2026: 0x85, 0xAB: 0xAB, 0xBB: 0xBB, 0xB2: 0x32, 0xD7: 0x78, 0x2212: 0x2D, 0xA0: 0x20 };
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); out[i] = c < 128 ? c : c >= 0x410 && c <= 0x44F ? c - 0x350 : map[c] ?? 0x3F; }
  return new Blob([out], { type: 'application/dxf' });
}
function dxfDoc(ents) { const h = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '9', '$INSUNITS', '70', '4', '9', '$DWGCODEPAGE', '3', 'ANSI_1251', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(DXF_LAYERS.length)]; for (const [n, c] of DXF_LAYERS) h.push('0', 'LAYER', '2', n, '70', '0', '62', String(c), '6', 'CONTINUOUS'); h.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...ents, '0', 'ENDSEC', '0', 'EOF'); return cp1251(h.join('\r\n')); }
function exportDXF() {
  if (!S.model) return; const sc = sheetScale(planBounds()), P = dxfPainter(0.21 * sc);
  const fill = P.poly; P.poly = (pts, s) => { if (/_ЗАЛИВКА$/.test(s.layer || '') || s.layer === 'ПОЛ') return; fill(pts, s); }; // штриховку не экспортируем
  drawPlan(P, { raw: $('sRawDxf').checked, rawAlpha: 1, dims: $('vDims').checked, letters: $('vLetters').checked, commLabels: true, openLabels: true, fs: 11 });
  // дедупликация совпадающих линий (общие стены соседних помещений)
  const seen = new Set(), ents = [], o = P.out;
  for (let i = 0; i < o.length;) {
    let j = i + 2; while (j < o.length && o[j] !== '0') j += 2; const e = o.slice(i, j);
    if (e[1] === 'LINE') {                                    // ключ строим по кодам групп, а не по местам в массиве:
      const g = {}; for (let q = 2; q + 1 < e.length; q += 2) g[e[q]] ??= e[q + 1];   // у окрашенной линии есть лишний код 420
      const a = [g['10'], g['20']].join(), b = [g['11'], g['21']].join(), k = [g['8'], g['420'] || '', [a, b].sort().join('|')].join('|');
      if (seen.has(k)) { i = j; continue; } seen.add(k);
    }
    ents.push(...e); i = j;
  }
  download(baseName() + '_обмерочный_план.dxf', dxfDoc(ents), 'application/dxf'); status(`DXF 2D сохранён (текст под масштаб 1:${sc}).`);
}
function exportDXF3D() {
  if (!S.model) return; const out = [], f = v => (+v).toFixed(1), lay = { wall: '3D_СТЕНЫ', floor: '3D_ПОЛ', box: '3D_КОРОБА', comm: '3D_КОММУНИКАЦИИ', glass: '3D_ПРОЕМЫ', door: '3D_ПРОЕМЫ', hatch: '3D_ПРОЕМЫ', beam: '3D_РИГЕЛИ', podium: '3D_ПОДИУМЫ', sill: '3D_ПОДОКОННИКИ' };
  const col3 = F => { const o = elById(F.tag); return o && o.col ? rgbInt(o.col) : null; };
  const face = (p, L, c) => { const q = p.length === 3 ? [...p, p[2]] : p; out.push('0', '3DFACE', '8', L); if (c != null) out.push('420', String(c)); q.forEach((v, i) => out.push(String(10 + i), f(v[0]), String(20 + i), f(v[1]), String(30 + i), f(v[2]))); };
  const tri = $('sTri').checked, list = C.solids(S.model, S.cfg, { noWalls: tri }).concat(tri ? C.triWalls(S.model, Math.max(.1, num('sTriT'))) : []).concat(furnAllSolids());
  lay.tri = '3D_СТЕНЫ_ТРИ'; lay.contour = '3D_ПОТОЛОК'; lay.furn = '3D_МЕБЕЛЬ';
  for (const F of list) { const L = lay[F.col] || '0', cc = col3(F); if (F.p.length < 3) out.push('0', 'LINE', '8', L, ...(cc == null ? [] : ['420', String(cc)]), '10', f(F.p[0][0]), '20', f(F.p[0][1]), '30', f(F.p[0][2]), '11', f(F.p[1][0]), '21', f(F.p[1][1]), '31', f(F.p[1][2])); else if (F.p.length <= 4) face(F.p, L, cc); else for (const t of earcut(F.p)) face(t, L, cc); }
  download(baseName() + (tri ? '_3D_триангуляция.dxf' : '_3D.dxf'), dxfDoc(out), 'application/dxf'); status(tri ? `DXF 3D: стены — треугольники по замеру, выдавлены на ${num('sTriT')} мм; ригели, подоконники, коммуникации.` : 'DXF 3D (3DFACE): стены с проёмами, пол, ригели, подоконники, коммуникации с выдавливанием.');
}
/* ---------------------------------------------------------------- OBJ + MTL (цвет уходит материалом)
   Единицы — миллиметры, ось Z вверх: так же, как в DXF этой программы. Blender, 3ds Max, Rhino
   и Базис открывают такой OBJ как есть; масштаб при импорте менять не нужно. */
function objColor(F, base) { const o = elById(F.tag); return o && o.col ? o.col.toLowerCase() : base[F.col] || '#b9c1ca'; }
function exportOBJ() {
  if (!S.model) return;
  const base = { wall: '#e2e9f2', floor: '#f0f3f8', box: '#b2bcc7', comm: '#e4dccc', glass: '#78bedc', door: '#be9664', hatch: '#be9664', beam: '#afa0cd', podium: '#aacdb9', sill: '#ebcd8c', furn: '#c4b096', tri: '#e2e9f2', contour: '#afa0cd' };
  const list = C.solids(S.model, S.cfg).concat(furnAllSolids());
  if (!list.length) return status('Нечего выгружать: модель пуста.', true);
  const name = baseName(), vs = [], groups = new Map(), key = new Map();
  for (const F of list) {
    if (!F.p || F.p.length < 3) continue;
    const col = objColor(F, base), idx = [];
    for (const v of F.p) { vs.push(`v ${(+v[0]).toFixed(1)} ${(+v[1]).toFixed(1)} ${(+v[2]).toFixed(1)}`); idx.push(vs.length); }
    if (!key.has(col)) key.set(col, 'col' + (key.size + 1));
    const m = key.get(col); (groups.get(m) || groups.set(m, []).get(m)).push('f ' + idx.join(' '));
  }
  const obj = [`# 4meter · ${name} · © 2026 David Sichynava Все права защищены.`, '# единицы: миллиметры, ось Z вверх', `mtllib ${name}.mtl`, 'o ' + name, ...vs];
  for (const [m, fs] of groups) { obj.push(`usemtl ${m}`, ...fs); }
  const mtl = ['# 4meter · © 2026 David Sichynava Все права защищены.'];
  for (const [col, m] of key) {
    const n = rgbInt(col) ?? 0xb9c1ca, r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    mtl.push(`newmtl ${m}`, `Kd ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`, 'Ka 0.100 0.100 0.100', 'Ks 0.050 0.050 0.050', 'Ns 16', 'd 1', 'illum 2');
  }
  downloadSet([{ path: name + '.obj', data: obj.join('\n') + '\n' }, { path: name + '.mtl', data: mtl.join('\n') + '\n' }], name + '_OBJ.zip');
  status(`OBJ сохранён: граней ${list.length}, материалов ${key.size}. Единицы — миллиметры, ось Z вверх; цвета — в файле .mtl рядом.`);
}
function earcut(P) { // плоский многоугольник → треугольники
  const pts = P.slice(), out = [], ar = C.area(pts.map(p => [p[0], p[1]])), sgn = ar > 0 ? 1 : -1, idx = pts.map((_, i) => i);
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0; while (idx.length > 3 && guard++ < 5000) { let cut = false; for (let i = 0; i < idx.length; i++) { const a = pts[idx[(i - 1 + idx.length) % idx.length]], b = pts[idx[i]], c = pts[idx[(i + 1) % idx.length]]; if (cr(a, b, c) * sgn <= 0) continue; if (idx.some(j => { const p = pts[j]; if (p === a || p === b || p === c) return false; return cr(a, b, p) * sgn > 0 && cr(b, c, p) * sgn > 0 && cr(c, a, p) * sgn > 0; })) continue; out.push([a, b, c]); idx.splice(i, 1); cut = true; break; } if (!cut) break; }
  if (idx.length === 3) out.push(idx.map(i => pts[i])); return out;
}
function stamp(title, scale, n, N, G = SHEET_L) {
  const navy = '#0e2a47', grey = '#5d6f84', F = `font-family="${SHEET_FONT}"`;
  const t = (x, y, v, size = 3, w = 400, a = 'start', fill = navy) => `<text x="${x}" y="${y}" ${F} font-size="${size}" font-weight="${w}" text-anchor="${a}" fill="${fill}">${esc(tr(v))}</text>`;
  const name = $('sName').value || 'Обмерочный план', logo = S.logo ? `<image href="${S.logo}" x="12.6" y="${G.H - 44.6}" width="32" height="32" opacity="${Math.max(.05, Math.min(1, num('sLogoOp') / 100))}" preserveAspectRatio="xMidYMid meet"/>` : '';
  const fit = (v, max) => { v = String(v); return v.length > max ? v.slice(0, max - 1) + '…' : v; };
  return `<rect x="10" y="10" width="${G.W - 20}" height="${G.H - 20}" fill="none" stroke="${navy}" stroke-width=".6"/><rect x="11.2" y="11.2" width="${G.W - 22.4}" height="${G.H - 22.4}" fill="none" stroke="${navy}" stroke-width=".15"/>`
    + `<g transform="translate(${G.W - 420} ${G.H - 297})"><rect x="225" y="247" width="185" height="10" fill="${navy}"/><rect x="225" y="257" width="185" height="30" fill="#f4f7fb"/><g fill="none" stroke="${navy}" stroke-width=".3"><rect x="225" y="247" width="185" height="40"/><line x1="225" y1="267" x2="410" y2="267"/><line x1="225" y1="277" x2="410" y2="277"/><line x1="350" y1="247" x2="350" y2="287"/><line x1="370" y1="257" x2="370" y2="267"/><line x1="390" y1="257" x2="390" y2="267"/><line x1="350" y1="257" x2="410" y2="257"/></g>`
    + t(228, 254, fit(name, 46), 4, 700, 'start', '#fff') + t(228, 264, fit($('sObj').value || 'Объект', 50), 3.4, 600) + t(228, 274, fit(title, 62), 3.2, 400) + t(228, 283, fit(`${tr('Ответственный')}: ${$('sCli').value}   ${tr('Замерил')}: ${$('sBy').value}   ${tr('Дата')}: ${$('sDate').value}`, 78), 2.4, 400, 'start', grey)
    + t(353, 253.6, 'Название листа / комплекта', 2, 400, 'start', '#cfe3f7') + t(360, 261, 'Масштаб', 1.9, 400, 'middle', grey) + t(360, 265.6, scale ? '1:' + scale : '—', 2.8, 700, 'middle') + t(380, 261, 'Лист', 1.9, 400, 'middle', grey) + t(380, 265.6, n, 2.8, 700, 'middle') + t(400, 261, 'Листов', 1.9, 400, 'middle', grey) + t(400, 265.6, N, 2.8, 700, 'middle')
    + t(353, 274, 'размеры в мм', 2.4, 400, 'start', grey) + t(353, 284, 'по внутренней отделке', 2.4, 400, 'start', grey) + '</g>' + logo;
}
/* ---------------- листы A3: общие + по помещениям (план 2D → развёртки → 3D, последним — изометрия) */
/* A3: альбомный 420×297 и портретный 297×420; штамп всегда в правом нижнем углу; поля 2 см сверху и снизу */
const SHEET_L = { W: 420, H: 297, x0: 15, x1: 405, y0: 20, y1: 277, stampX: 225, stampY: 247, or: 'l' };
const SHEET_P = { W: 297, H: 420, x0: 15, x1: 282, y0: 20, y1: 400, stampX: 102, stampY: 370, or: 'p' };
let SHEET = SHEET_L;
const useSheet = or => (SHEET = or === 'p' ? SHEET_P : SHEET_L);
/* масштаб, при котором прямоугольник мира b (мм) помещается на лист G (над штампом или левее него) */
function needScale(b, G, pad = 14) { const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]); return Math.min(...[[G.x0, G.y0, G.x1, G.stampY - 5], [G.x0, G.y0, G.stampX - 5, G.y1]].map(z => Math.max(bw / (z[2] - z[0] - 2 * pad), bh / (z[3] - z[1] - 2 * pad)))); }
/* портрет — если форма вертикальная и на портретном листе чертёж заметно крупнее; иначе альбом */
const pickOrient = b => needScale(b, SHEET_P) < needScale(b, SHEET_L) * 0.98 ? 'p' : 'l';
/* вписать прямоугольник мира (мм) в лист: либо над штампом во всю ширину, либо во всю высоту левее штампа — что крупнее */
function fitSheet(b, pad = 14) {
  const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]), fixed = $('sScale').value !== 'auto' ? +$('sScale').value : 0;
  const zones = [[SHEET.x0, SHEET.y0, SHEET.x1, SHEET.stampY - 5], [SHEET.x0, SHEET.y0, SHEET.stampX - 5, SHEET.y1]];
  let best = null;
  for (const z of zones) { const sc = Math.max(bw / (z[2] - z[0] - 2 * pad), bh / (z[3] - z[1] - 2 * pad)); if (!best || sc < best.sc) best = { sc, z }; }
  const sc = fixed || Math.ceil(best.sc), z = best.z, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, mx = (z[0] + z[2]) / 2, my = (z[1] + z[3]) / 2;
  return { sc, zone: z, T: p => [mx + (p[0] - cx) / sc, my - (p[1] - cy) / sc] };
}
/* папки помещений: «NN_Название». Номер по умолчанию — порядок файлов замера; его можно править (l.dirNo, пустой — без номера).
   Название папки = название помещения (то, что введено в программе), а не имя исходного файла. */
const safeName = x => tr(x).replace(/[\\/:*?"<>|]+/g, '_').trim();
function roomDirs() {
  const fi = l => S.files.findIndex(f => f.id === l.file);
  const rooms = S.model.loops.filter(x => x.kind === 'room').sort((a, b) => fi(a) - fi(b) || a.name.localeCompare(b.name, 'ru'));
  const arr = rooms.map((l, i) => { const def = String(i + 1).padStart(2, '0'), no = (l.dirNo != null ? String(l.dirNo) : def).trim(); return { l, i, def, no, key: parseFloat(no) }; });
  arr.sort((a, b) => (isNaN(a.key) ? 1e9 + a.i : a.key) - (isNaN(b.key) ? 1e9 + b.i : b.key) || a.i - b.i);
  const used = new Set();
  return arr.map(x => { const base = (x.no ? safeName(x.no) + '_' : '') + safeName(x.l.name); let k = base, n = 2; while (used.has(k)) k = base + '_' + n++; used.add(k); return { ...x, folder: k }; });
}
function subModel(l) {   // помещение отдельно: его стены, короба внутри, проёмы, коммуникации, ригели, размеры
  const M = S.model, poly = C.loopPoly(l, M.walls);
  const loops = M.loops.filter(x => x === l || (x.kind === 'box' && x.file === l.file && x.cen && C.inside(x.cen, poly)));
  const ids = new Set(loops.flatMap(x => x.walls));
  /* на листе помещения — только его элементы: соседняя комната не должна попадать на страницу ни своими
     коммуникациями (держатели штор, светильники), ни ригелями, ни размерами — даже если помещение им назначено неверно */
  const near = (p, mg) => !!p && (C.inside(p, poly) || poly.some((q, i) => C.segProj(p, q, poly[(i + 1) % poly.length]).d <= mg));
  const cPt = c => c.p || (c.path && c.path[Math.floor(c.path.length / 2)]) || (c.wall && C.wallAt(M.walls.find(w => w.id === c.wall) || {}, c.s || 0, 0)) || null;
  return {
    ...M, loops, walls: M.walls.filter(w => ids.has(w.id)),
    openings: M.openings.filter(o => ids.has(o.wall)),
    comms: M.comms.filter(c => (c.wall && ids.has(c.wall)) || (c.loop === l.id && near(cPt(c), 150))),
    over: (M.over || []).filter(v => v.loop === l.id && v.pts && near(C.centroid(v.pts), 400)),
    dims: (M.dims || []).filter(d => d.loop === l.id && (near(d.a, 400) || near(d.b, 400))),
    marks: (M.marks || []).filter(k => near(k.p, 150))
  };
}
/* лист помещения строится на модели одного помещения: соседние комнаты не попадают на страницу ни одним элементом */
function withRoom(l, fn) { if (!l) return fn(); const keep = S.model; try { S.model = subModel(l); return fn(); } finally { S.model = keep; } }
/* Вписывание по факту: чертёж строится «измеряющим» рисовальщиком вместе с размерами, толщиной стен и подписями;
   если габарит вылезает за рамку (с зазором GAP мм) — масштаб увеличивается, затем чертёж центрируется в зоне. */
const GAP = 4;
function fitDraw(zones, sc0, base, draw) {   // base(sc) → T без сдвига; draw(P)
  let best = null;
  for (const z of zones) {
    let sc = sc0, ok = false;
    for (let it = 0; it < 12; it++) {
      const P = bboxPainter(base(sc), .21, sc); draw(P); const B = P.B, bw = B[2] - B[0], bh = B[3] - B[1], zw = z[2] - z[0] - 2 * GAP, zh = z[3] - z[1] - 2 * GAP;
      if (B[0] > B[2]) { ok = true; best = best && best.sc <= sc ? best : { sc, z, dx: (z[0] + z[2]) / 2, dy: (z[1] + z[3]) / 2 }; break; }
      if (bw <= zw && bh <= zh) { const dx = (z[0] + z[2]) / 2 - (B[0] + B[2]) / 2, dy = (z[1] + z[3]) / 2 - (B[1] + B[3]) / 2; if (!best || sc < best.sc) best = { sc, z, dx, dy }; ok = true; break; }
      sc = Math.max(sc + 1, Math.ceil(sc * Math.max(bw / zw, bh / zh) * 0.97));
    }
    if (!ok && !best) best = { sc: sc0 * 4, z, dx: (z[0] + z[2]) / 2, dy: (z[1] + z[3]) / 2 };
  }
  return best;
}
const sheetZones = () => [[SHEET.x0, SHEET.y0, SHEET.x1, SHEET.stampY - 5], [SHEET.x0, SHEET.y0, SHEET.stampX - 5, SHEET.y1]];
function planSheet(title, o, group, loop) {
  return withRoom(loop, () => {
    const b = planBounds(loop?.id); useSheet(pickOrient(b)); const f0 = fitSheet(b), fixed = $('sScale').value !== 'auto' ? +$('sScale').value : 0;
    const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, opt = { ...o, loop: loop?.id, fs: 12 };
    const base = sc => p => [(p[0] - cx) / sc, -(p[1] - cy) / sc];
    const r = fitDraw(sheetZones(), Math.max(1, fixed || Math.floor(f0.sc * 0.8)), base, P => drawPlan(P, opt));
    const mx = r.dx, my = r.dy, P = svgPainter(p => [mx + (p[0] - cx) / r.sc, my - (p[1] - cy) / r.sc], .21, r.sc);
    drawPlan(P, opt);
    let body = P.out.join('');
    if (o.legend) { const used = [...new Set(S.model.comms.map(c => c.type))], lx = r.z[2] < SHEET.stampX ? SHEET.stampX + 4 : SHEET.x0 + 2, ly = r.z[2] < SHEET.stampX ? SHEET.y0 + 4 : SHEET.stampY - 6;
      body += used.map((t, i) => `<text x="${lx + Math.floor(i / 9) * 62}" y="${ly + (i % 9) * 4.6}" font-family="${SHEET_FONT}" font-size="2.8" fill="${COL.comm}"><tspan font-weight="700">${esc(CODES[t])}</tspan>  ${esc(tr(t))}</text>`).join(''); }
    return { title, group, scale: r.sc, body, or: SHEET.or };
  });
}
function elevSheet(w, group) { return withRoom(loopOf(w), () => elevSheetIn(w, group)); }
function elevSheetIn(w, group) {
  const L = C.wallLen(w), H = w.h || loopOf(w).h, need = G => Math.max(L / (G.x1 - G.x0 - 60), H / (G.stampY - 5 - G.y0 - 70));
  useSheet(need(SHEET_P) < need(SHEET_L) * 0.8 ? 'p' : 'l');   // узкая высокая стена — на вертикальном листе
  const zw = SHEET.x1 - SHEET.x0 - 60, zh = SHEET.stampY - 5 - SHEET.y0 - 70, fixed = $('sScale').value !== 'auto' ? +$('sScale').value : 0;
  const es0 = fixed || Math.ceil(Math.max(L / zw, H / zh)), z = [SHEET.x0, SHEET.y0 + 8, SHEET.x1, SHEET.stampY - 5];
  const r = fitDraw([z], Math.max(1, Math.floor(es0 * 0.8)), sc => p => [p[0] / sc, -p[1] / sc], P => drawElevation(P, w, { fs: 12 }));
  const es = r.sc, P = svgPainter(p => [r.dx + p[0] / es, r.dy - p[1] / es], .21, es);
  drawElevation(P, w, { fs: 12 });
  const title = `${loopOf(w).name} · стена ${wallName(w)} · вид изнутри`;
  return { title, group, scale: es, or: SHEET.or, body: `<text x="${SHEET.x0 + 2}" y="${SHEET.y0 + 4}" font-family="${SHEET_FONT}" font-size="4.2" font-weight="700" fill="#0e2a47">${esc(tr(title))} · 1:${es}</text>` + P.out.join('') };
}
const VIEW3 = { top: [0, Math.PI / 2, '3D · сверху'], side1: [0, 0, '3D · сбоку 1'], side2: [Math.PI / 2, 0, '3D · сбоку 2'], iso: [0.7, 0.62, '3D · изометрия'] };
function render3D(model, view, w, h) {   // 3D в отдельный холст (тот же рисовальщик, что на экране)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.setTransform(2, 0, 0, 2, 0, 0);
  const keep = { ctx, model: S.model, v3: S.v3, sel: S.sel, f: faces3 };
  try { ctx = g; S.model = model; S.v3 = { yaw: view[0], pitch: view[1], zoom: 1, px: 0, py: 0 }; S.sel = null; faces3 = null; draw3D({ width: w / 2, height: h / 2 }); }
  finally { ctx = keep.ctx; S.model = keep.model; S.v3 = keep.v3; S.sel = keep.sel; faces3 = keep.f; }
  return c;
}
function view3DSheet(l, key, group, or = 'l') {
  useSheet(or); const [yaw, pitch, name] = VIEW3[key], zw = SHEET.x1 - SHEET.x0, zh = SHEET.stampY - 5 - SHEET.y0 - 8, dpmm = 150 / 25.4;
  const img = render3D(subModel(l), [yaw, pitch], Math.round(zw * dpmm), Math.round(zh * dpmm)).toDataURL('image/jpeg', .9);
  const title = `${l.name} · ${name}`;
  return { title, group, scale: 0, or: SHEET.or, body: `<text x="${SHEET.x0 + 2}" y="${SHEET.y0 + 4}" font-family="${SHEET_FONT}" font-size="4.2" font-weight="700" fill="#0e2a47">${esc(tr(title))}</text><image href="${img}" x="${SHEET.x0}" y="${SHEET.y0 + 8}" width="${zw}" height="${zh}"/>` };
}
const GENERAL = 'Общие листы';
const generalName = () => tr(GENERAL);
function sheetList() {
  codes(); const M = S.model, list = [];
  list.push(planSheet('Обмерочный план', { dims: true, letters: true, openLabels: true, comms: false }, generalName()));
  if (M.comms.length) list.push(planSheet('План коммуникаций', { dims: false, letters: true, openLabels: false, commLabels: true, legend: true }, generalName()));
  for (const { l, folder: g } of roomDirs()) {
    const or = pickOrient(planBounds(l.id));   // форма помещения: узкое вертикальное — на вертикальном листе
    list.push(planSheet(`${l.name} · план 2D`, { dims: true, letters: true, openLabels: true, commLabels: true, legend: true }, g, l));
    for (const id of l.walls) list.push(elevSheet(W(id), g));
    for (const k of ['top', 'side1', 'side2', 'iso']) list.push(view3DSheet(l, k, g, or));   // изометрия — последней
  }
  useSheet('l'); return list;
}
const sheetSVG = (s, i, N) => { const G = s.or === 'p' ? SHEET_P : SHEET_L; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${G.W} ${G.H}" width="${G.W}mm" height="${G.H}mm" text-rendering="geometricPrecision" shape-rendering="geometricPrecision"><rect width="${G.W}" height="${G.H}" fill="#fff"/>${s.body}${stamp(s.title, s.scale, i + 1, N, G)}</svg>`; };
function sheets() { return withLang(() => { const l = sheetList(); return l.map((s, i) => sheetSVG(s, i, l.length)); }); }
/* картинка первой страницы и отчёт: сначала загруженная картинка, затем отчёт по шаблону (если включён) */
const coverOn = () => !!S.cover, reportOn = () => !!$('pReport')?.checked;
function printSheets() {
  if (!S.model) return; if (DL) return status('Печать в окне артефакта недоступна: нажмите «PDF» или откройте файл программы в браузере.', true);
  status('Готовлю листы к печати…');
  setTimeout(() => {
    const { l, pre, svgs } = withLang(() => { const l = sheetList(), pre = []; return { l, pre, svgs: l.map((s, i) => sheetSVG(s, i, l.length)) }; });
    if (coverOn()) pre.push(`<div class="sheet ${S.coverOr === 'p' ? 'pt' : ''}"><img src="${S.cover}" style="width:100%;height:100%;object-fit:contain;display:block"></div>`);
    if (reportOn()) pre.push(`<div class="sheet pt">${reportSVG()}</div>`);
    $('print').innerHTML = pre.join('') + svgs.map((v, i) => `<div class="sheet ${l[i].or === 'p' ? 'pt' : ''}">${v}</div>`).join('');
    try { window.print(); } catch (e) { status('Печать недоступна здесь — используйте «PDF».', true); }
  }, 30);
}
const fileSafe = t => t.replace(/^.*? · /, '').replace(/[\\/:*?"<>|]+/g, '_');
function zipSheets() {
  if (!S.model) return; const root = withLang(() => safeName(baseName()));
  const { files } = withLang(() => { const l = sheetList(), n = {}, G = tr(GENERAL), rpt = tr('Отчёт');
    const files = l.map((s, i) => { n[s.group] = (n[s.group] || 0) + 1; return { path: `${root}/${s.group}/${String(n[s.group]).padStart(2, '0')}_${fileSafe(tr(s.title))}.svg`, data: sheetSVG(s, i, l.length) }; });
    if (reportOn()) files.unshift({ path: `${root}/${G}/00_${rpt}.svg`, data: reportSVG() });
    files.sort((a, b) => (a.path.split('/')[1] === G ? 0 : 1) - (b.path.split('/')[1] === G ? 0 : 1));   // «Общие листы» — первыми
    return { files }; });
  downloadSet(files, root + '_листы_svg.zip');
}
function zip(files) { const enc = new TextEncoder(), parts = [], central = []; let off = 0; const u16 = (a, n) => a.push(n & 255, n >>> 8 & 255), u32 = (a, n) => { u16(a, n); u16(a, n >>> 16); }; const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); const crc = b => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  for (const f of files) { const n = enc.encode(f.path), b = typeof f.data === 'string' ? enc.encode(f.data) : f.data, c = crc(b), h = []; u32(h, 0x04034b50); [20, 2048, 0, 0, 0].forEach(v => u16(h, v)); [c, b.length, b.length].forEach(v => u32(h, v)); u16(h, n.length); u16(h, 0); parts.push(new Uint8Array(h), n, b); const d = []; u32(d, 0x02014b50); [20, 20, 2048, 0, 0, 0].forEach(v => u16(d, v)); [c, b.length, b.length].forEach(v => u32(d, v)); [n.length, 0, 0, 0, 0].forEach(v => u16(d, v)); u32(d, 0); u32(d, off); central.push(new Uint8Array(d), n); off += h.length + n.length + b.length; }
  const size = central.reduce((s, a) => s + a.length, 0), e = []; u32(e, 0x06054b50); [0, 0, files.length, files.length].forEach(v => u16(e, v)); u32(e, size); u32(e, off); u16(e, 0); return new Blob([...parts, ...central, new Uint8Array(e)], { type: 'application/zip' }); }
function projectData() {
  readCfg();
  return { v: 11, cfg: S.cfg, stamp: ['sName', 'sObj', 'sCli', 'sDate', 'sBy', 'sLogoOp', 'sTriT'].reduce((m, k) => (m[k] = $(k).value, m), {}), logo: S.logo, photos: S.photos, types: S.types, cover: S.cover, coverOr: S.coverOr, report: $('pReport').checked, lang: $('sLang').value, dpi: $('sDpi').value, files: S.files.map(f => ({ id: f.id, name: f.name, title: f.title || '', label: f.label || '', key: f.key, raw: f.raw.map(l => l.map(v => Math.round(v * 10) / 10)), pts: f.pts, floor: f.floor, ceil: f.ceil, xf: f.xf, manual: f.manual, placed: f.placed, ties: f.ties, info: f.info, off: f.off || [] })), model: S.model };
}
function saveProject() {
  if (!S.files.length) return;
  download(baseName() + '_проект_v11.json', JSON.stringify(projectData()), 'application/json'); S.dirty = false; status('Проект сохранён в файл (с исходным замером внутри).');
}
function loadProject(text) {
  const d = typeof text === 'string' ? JSON.parse(text) : text; if (d.v !== 11 || !d.files) return status('Это проект старой версии. Откройте исходные DXF — план построится автоматически.', true);
  S.files = d.files.map(f => ({ id: f.id || C.uid('f'), ...f })); Object.assign(S.cfg, d.cfg || {}); writeCfg(); Object.entries(d.stamp || {}).forEach(([k, v]) => { if ($(k)) $(k).value = v; });
  S.model = d.model; S.cover = d.cover || ''; S.coverOr = d.coverOr || 'l'; $('pReport').checked = d.report !== false; $('sLang').value = d.lang === 'ka' ? 'ka' : 'ru'; $('sDpi').value = d.dpi || '200'; $('coverInfo').textContent = S.cover ? 'Загружена из проекта' : 'Не загружена.'; S.logo = d.logo || ''; $('logoInfo').textContent = S.logo ? 'Загружен из проекта' : 'Не загружен.'; S.photos = d.photos || []; S.pi = 0; renderStrip(); for (const t of d.types || []) addType(t.name, t.group, t.code); refreshTypeLists();
  if (!S.model) rebuild(false); S.undo = []; S.redo = []; S.sel = null; S.dirty = false; changed(); requestAnimationFrame(fit); status('Проект открыт.');
}
