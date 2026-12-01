/* © 2026 David Sichynava Все права защищены. */
/* Элементы, которые не прорезают стену насквозь: люк, ниша, стенд (встроенная мебель) и свой
   элемент замерщика. Они лежат на поверхности стены — в 3D стена под ними остаётся целой. */
const SURF_KINDS = ['hatch', 'niche', 'stand', 'other'];
const surfOpen = o => SURF_KINDS.indexOf(o && o.kind) >= 0;
function detectOpenings(x, walls, loops, openings, cfg, rep) {
  for (const l of loops.filter(l => l.file === x.f.id && l.kind === 'room')) for (const id of l.walls) {
    const w = walls.find(q => q.id === id), L = wallLen(w), u = wallU(w);
    if (L < 600) continue;
    const found = [];
    // разрывы линии пола
    if (w.floorCov.length) {
      let prev = 0; const cov = w.floorCov.map(v => [Math.max(0, v[0]), Math.min(L, v[1])]).filter(v => v[1] > v[0]);
      for (const v of cov.concat([[L, L]])) { const g = v[0] - prev; if (prev > 40 && v[0] < L - 40 && g >= cfg.doorMin && g <= cfg.doorMax) found.push({ kind: 'door', s0: prev, s1: v[0], bottom: 0, h: cfg.doorH, note: 'разрыв линии пола' }); prev = Math.max(prev, v[1]); }
    }
    // линии на средней высоте (подоконник, перемычка) и вертикали откосов
    const ev = [];
    const beamEdge = m => m.z > cfg.overMinZ && x.mids.some(o => o !== m && Math.abs(o.z - m.z) < 60 && angDiff(o.ang, m.ang) < 4 * D2R
      && (d => d >= cfg.beamMinW && d <= cfg.beamMaxW)(Math.abs(dot(dirN(m.ang), o.mid) - dot(dirN(m.ang), m.mid))));
    for (const m of x.mids) {
      if (angDiff(m.ang, w.ang) > 4 * D2R) continue;
      if (beamEdge(m)) continue;                       // две параллельные линии на одной высоте — рёбра ригеля, а не проём
      const e = dot(w.out, [m.mid[0] - w.a[0], m.mid[1] - w.a[1]]); if (e < -150 || e > 700) continue;
      const a = dot(u, [m.a[0] - w.a[0], m.a[1] - w.a[1]]), b = dot(u, [m.b[0] - w.a[0], m.b[1] - w.a[1]]);
      const s0 = Math.max(0, Math.min(a, b)), s1 = Math.min(L, Math.max(a, b)); if (s1 - s0 < 250) continue;
      ev.push({ s0, s1, z0: m.z, z1: m.z, e, h: 1, m });
    }
    for (const vt of x.verts) {
      const e = dot(w.out, [vt.p[0] - w.a[0], vt.p[1] - w.a[1]]); if (e < -150 || e > 700) continue;
      const s = dot(u, [vt.p[0] - w.a[0], vt.p[1] - w.a[1]]); if (s < 30 || s > L - 30) continue;
      ev.push({ s0: s, s1: s, z0: vt.z0, z1: vt.z1, e, h: 0 });
    }
    ev.sort((a, b) => a.s0 - b.s0);
    const groups = [];
    for (const e of ev) { const g = groups[groups.length - 1]; if (g && e.s0 <= g.s1 + 150) { g.items.push(e); g.s1 = Math.max(g.s1, e.s1); } else groups.push({ s0: e.s0, s1: e.s1, items: [e] }); }
    for (const g of groups) {
      const hz = g.items.filter(e => e.h), vz = g.items.filter(e => !e.h);
      if (!hz.length && vz.length < 2) continue;
      if (g.s1 - g.s0 < 300) continue;
      const z0 = Math.min(...g.items.map(e => e.z0)), z1 = Math.max(...g.items.map(e => e.z1)), depth = Math.round(median(g.items.map(e => Math.max(0, e.e))));
      const H = l.h, gap = found.find(f => f.kind === 'door' && f.s0 < g.s1 && f.s1 > g.s0), jambs = vz.filter(v => v.z0 < 150 && v.z1 > 1500).length;
      const use = () => g.items.forEach(e => { if (e.m) e.m.used = true; });
      if (z0 >= 150 && z0 <= 1500 && z1 <= H - 100 && (z1 - z0 > 300 || (hz.length && z0 <= 1300))) { use(); if (g.s1 - g.s0 < cfg.winMinW) { rep?.push({ t: `${x.f.name}: узкий проём ${Math.round(g.s1 - g.s0)}×${Math.round(z1 - z0)} мм на стене не принят за окно (меньше ${cfg.winMinW} мм) — возможно, ниша; при необходимости добавьте вручную` }); continue; } found.push({ kind: 'window', s0: g.s0, s1: g.s1, bottom: Math.round(z0), h: Math.round(z1 - z0 > 300 ? z1 - z0 : cfg.winH), depth, sill: true, note: z1 - z0 > 300 ? 'окно по линиям проёма' : 'окно: высота по умолчанию — проверить' }); }
      else if (z0 < 150 && (jambs >= 1 || gap)) { use(); const h = z1 > 1500 && z1 < H - 30 ? Math.round(z1) : cfg.doorH; if (gap) { gap.h = h; gap.depth = depth; } else found.push({ kind: 'door', s0: g.s0, s1: g.s1, bottom: 0, h, depth, note: 'дверь по линиям проёма' }); }
      // остальное (линии под потолком без откосов до пола) — ригели, см. detectOverhead
    }
    for (const f of found.sort((a, b) => (b.s1 - b.s0) - (a.s1 - a.s0))) {
      if (openings.some(o => o.wall === w.id && o.s0 < f.s1 && o.s1 > f.s0)) continue;
      openings.push({ id: uid('o'), wall: w.id, auto: true, depth: 0, ...f, s0: Math.round(f.s0), s1: Math.round(f.s1) });
    }
  }
}

/* ---------------------------------------------------------------- проход под ригелем.
   Участок стены, где нет линии пола, но есть линия потолка и над ним ригель — это не стена и не дверь,
   а сквозной проход до низа ригеля. Раньше там оставалась сплошная стена (в 3D — «кусок стены» под ригелем). */
function passagesUnderBeams(x, walls, loops, openings, over, cfg, rep) {
  const beams = over.filter(v => v.file === x.f.id && v.kind === 'beam' && v.pts && v.pts.length >= 3 && v.z > 1500);
  if (!beams.length) return;
  for (const l of loops.filter(q => q.file === x.f.id && q.kind === 'room')) for (const id of l.walls) {
    const w = walls.find(q => q.id === id); if (!w || !w.floorCov) continue;
    const L = wallLen(w); if (L < cfg.doorMin) continue;
    const n = dirN(w.ang), sOf = p => segProj(p, w.a, w.b).t * L;
    const clip = c => mergeIntervals((c || []).map(v => [Math.max(0, v[0]), Math.min(L, v[1])]).filter(v => v[1] > v[0]), 60);
    const fl = clip(w.floorCov), cl = clip(w.ceilCov), gaps = [];
    let prev = 0; for (const v of fl.concat([[L, L]])) { if (v[0] - prev >= cfg.doorMin) gaps.push([prev, v[0]]); prev = Math.max(prev, v[1]); }
    for (const [a, b] of gaps) {
      const was = openings.filter(o => o.wall === w.id && o.s0 < b - 50 && o.s1 > a + 50);
      // окна, ручные проёмы и двери с измеренной высотой не трогаем: проходом становится только «дверь по умолчанию»
      if (was.some(o => !o.auto || o.kind === 'window' || o.kind === 'hatch' || (o.kind === 'door' && /по линиям проёма/.test(o.note || '') && o.s1 - o.s0 <= cfg.doorMax))) continue;
      const under = cl.reduce((s, v) => s + Math.max(0, Math.min(b, v[1]) - Math.max(a, v[0])), 0);
      if (under < .5 * (b - a)) continue;                       // стена здесь держится только на линии потолка
      /* Ригель внутри разрыва задаёт сам проём: раньше требовалось, чтобы он закрывал 60 % разрыва,
         и на замере, где линия пола просто обрывается до конца стены, проход не ставился вовсе,
         а верх проёма оставался «ригелем». Теперь проём получается ровно по ригелю. */
      let bm = null, bs = 0, be = 0, flush = false;
      for (const v of beams) {
        const ds = v.pts.map(p => Math.abs(dot(n, p) - w.c)); if (Math.min(...ds) > 200 || Math.min(...ds) > w.t + 400) continue;
        const ss = v.pts.map(sOf), p0 = Math.max(a, Math.min(...ss)), p1 = Math.min(b, Math.max(...ss));
        if (p1 - p0 < cfg.doorMin) continue;
        if (!bm || v.z < bm.z) { bm = v; bs = p0; be = p1; flush = Math.max(...ds) <= w.t / 2 + 120; }
      }
      if (!bm) continue;
      const s0 = Math.round(Math.min(bs, ...was.map(o => o.s0))), s1 = Math.round(Math.max(be, ...was.map(o => o.s1)));
      for (const o of was) openings.splice(openings.indexOf(o), 1);     // дверь «по умолчанию 2100» под ригелем — на самом деле проход
      openings.push({ id: uid('o'), wall: w.id, kind: 'passage', s0, s1, bottom: 0, h: Math.round(bm.z), depth: Math.round(w.t), auto: true, note: flush ? 'проём без двери: сверху стена, а не ригель' : 'сквозной проход: нет линии пола, сверху ригель' });
      if (flush) {
        /* Ригель лежит в теле стены — это не балка, а стена над проёмом (лоб дверной коробки).
           Такого ригеля на объекте нет, поэтому убираем его из модели. */
        const i = over.indexOf(bm); if (i >= 0) over.splice(i, 1);
        rep?.push({ t: `${x.f.name}: проём ${s1 - s0}×${Math.round(bm.z)} мм без двери; стена над ним шла в модель ригелем ${Math.round(bm.h - bm.z)} мм — ригель убран, он не существует` });
      } else rep?.push({ t: `${x.f.name}: проход ${s1 - s0}×${Math.round(bm.z)} мм под ригелем${was.length ? ' (был определён как дверь)' : ''} — стены под ригелем нет` });
    }
  }
}

/* ---------------------------------------------------------------- проверка проёмов на здравый смысл
   Автоматика находит проём по линиям замера и не знает, что бывает на свете. Здесь найденное
   сверяется с тем, какие двери и проёмы существуют в природе:
   — проём во всю стену, который доходит до пола, а линии потолка у этой стены нет, — это не дверь,
     а открытая сторона помещения: там, где комната переходит в соседнюю, стены просто нет;
   — полотно шире 2400 мм или выше 2700 мм не делают: такой проём — проход или арка;
   — шире 1300 мм одностворчатых дверей не бывает: это двустворчатая дверь;
   — уже 550 мм дверей тоже не бывает: это откос, ниша или ошибка замера.
   Руками поставленные проёмы не трогаем: замерщик на объекте видит лучше. */
function sanityOpenings(walls, openings, cfg, rep, names) {
  const covLen = (cov, L) => (cov || []).reduce((s, v) => s + Math.max(0, Math.min(L, v[1]) - Math.max(0, v[0])), 0);
  const drop = new Set();
  for (const o of openings) {
    if (!o.auto || o.kind === 'hatch') continue;
    const w = walls.find(q => q.id === o.wall); if (!w) continue;
    const L = wallLen(w), width = Math.round(o.s1 - o.s0), toFloor = (o.bottom || 0) < 150;
    const name = `${names.get(w.file) || 'Замер'}: `;
    if (toFloor && width >= L * cfg.openSideShare && covLen(w.ceilCov, L) < L * 0.2) {
      drop.add(o.id);
      rep?.push({ w: 1, t: `${name}проём ${width} мм занимает почти всю стену (${Math.round(L)} мм), а линии потолка у этой стены нет — это открытая сторона помещения, а не дверь. Проём не ставим; если дверь там всё же есть, добавьте её вручную` });
      continue;
    }
    if (o.kind !== 'door') continue;
    if (width > cfg.doorMaxW || o.h > cfg.doorMaxH) {
      o.kind = 'passage'; o.sub = 'Арка'; o.note = `проём ${width}×${Math.round(o.h)} мм — для двери велик, показан проходом`;
      rep?.push({ t: `${name}проём ${width}×${Math.round(o.h)} мм дверью быть не может (полотно не шире ${cfg.doorMaxW} и не выше ${cfg.doorMaxH} мм) — поставлен проход` });
    } else if (width < cfg.doorMinW) {
      drop.add(o.id);
      rep?.push({ t: `${name}узкий проём ${width}×${Math.round(o.h)} мм не принят за дверь (уже ${cfg.doorMinW} мм) — возможно, откос или ниша; при необходимости добавьте вручную` });
    } else if (width > cfg.doorLeafMax) {
      o.sub = 'Распашная двустворчатая';
      o.note = (o.note ? o.note + '; ' : '') + 'двустворчатая: одностворчатых шире 1300 мм не бывает';
    }
  }
  if (drop.size) for (let i = openings.length - 1; i >= 0; i--) if (drop.has(openings[i].id)) openings.splice(i, 1);
}
