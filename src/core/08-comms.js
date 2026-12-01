/* © 2026 David Sichynava Все права защищены. */
const COMM_TYPES = {
  'Электрика': ['Точечный вывод', 'Подрозетник', 'Розетка', 'Розетка двойная', 'Розетка влагозащищённая', 'Розетка силовая', 'Розетка USB', 'Блок розеток', 'Выключатель', 'Выключатель двухклавишный', 'Проходной выключатель', 'Диммер', 'Вывод кабеля', 'Вывод освещения', 'Бра', 'Светильник', 'Спот', 'Светильник линейный', 'Трековый светильник', 'Светодиодная лента', 'Щит электрический', 'Щит слаботочный', 'Интернет RJ45', 'ТВ', 'Домофон', 'Термостат', 'Датчик'],
  'Вода и канализация': ['Вывод ХВС', 'Вывод ГВС', 'Смеситель', 'Кран', 'Канализация', 'Стояк', 'Трап', 'Коллектор', 'Счётчик воды', 'Вывод стиральной машины', 'Вывод посудомоечной машины', 'Инсталляция'],
  'Отопление и климат': ['Радиатор (подводка)', 'Конвектор', 'Тёплый пол', 'Кондиционер', 'Дренаж кондиционера', 'Вентиляция', 'Вытяжка'],
  'Газ': ['Газовая труба', 'Газовый кран', 'Газовый счётчик'],
  'Отделка и разметка': ['Шов', 'Шов плитки', 'Стык материалов', 'Разметка'],
  'Люки и прочее': ['Люк ревизионный', 'Вывод из пола', 'Вывод из потолка', 'Вывод у пола', 'Точка (уточнить)']
};
/* вид по поверхности, высоте и форме. Ориентир — фото объектов: розетки у пола (~300), выключатели ~900–1200, блоки розеток для ТВ (~1450),
   многопостовые рамки — широкие горизонтальные контуры; всё неоднозначное выше 2050 мм — «Точка (уточнить)», а не кондиционер */
function guessType(surface, z, H, w, h) {
  if (surface === 'floor') return 'Вывод из пола';
  if (surface === 'ceiling') return 'Вывод освещения';
  if (surface === 'point') return 'Точка (уточнить)';
  if (z < 150) return 'Вывод у пола';
  if (w && h && z <= 1700) { const a = Math.max(w, h), b = Math.min(w, h); if (a >= 190 && a / b >= 1.5) return 'Блок розеток'; if (a >= 120 && a / b >= 1.5) return 'Розетка двойная'; }
  if (z <= 650) return 'Розетка';
  if (z <= 1350) return 'Выключатель';
  if (z <= 1700) return 'Розетка';
  if (z <= 2050) return 'Вывод кабеля';
  return z > H - 400 ? 'Вывод освещения' : 'Точка (уточнить)';
}
function detectComms(x, walls, loops, comms, cfg, marks) {
  const ties = new Set(x.f.ties), H = x.H, ls = loops.filter(l => l.file === x.f.id);
  const ws = ls.flatMap(l => l.walls.map(id => walls.find(w => w.id === id)));
  const items = x.f.pts.map((lp, i) => { if (ties.has(i)) return null; const g = xfPoint(x.f, lp); return { p: [g[0], g[1], lp[2] - x.f.floor], key: 'c' + x.f.key + '_' + i }; }).filter(Boolean)
    .concat(x.small.map(q => ({ p: q.p, key: 'c' + x.f.key + '_' + q.key, w: q.w, h: q.h })));
  items.forEach(it => {
    const p = [it.p[0], it.p[1]], z = it.p[2];
    /* Метка: крестик режима «точка» в Leica DISTO Plan (два отрезка 70,7 мм с общей серединой) и одиночная точка DXF.
       Это не коммуникация: метками связывают помещения и отмечают места. На плане — белый кружок, в 3D, развёртках и PDF их нет. */
    if (cfg.marks && !it.w) {
      if (!marks.some(m => m.file === x.f.id && Math.hypot(m.p[0] - p[0], m.p[1] - p[1]) < 15 && Math.abs(m.z - z) < 30))
        marks.push({ id: 'm' + it.key.slice(1), file: x.f.id, p: [Math.round(p[0]), Math.round(p[1])], z: Math.round(z), level: z <= cfg.markTol ? 'floor' : z >= H - cfg.markTol ? 'ceiling' : 'wall' });
      return;
    }
    let best = null, bd = Infinity; for (const w of ws) { const pr = segProj(p, w.a, w.b); if (pr.d < bd) { bd = pr.d; best = { w, pr }; } }
    let surface;
    if (z <= 80 && bd > 30) surface = 'floor'; else if (z >= H - 80 && bd > 30) surface = 'ceiling'; else if (best && bd <= cfg.commWall) surface = 'wall'; else surface = z < H / 2 ? 'floor' : 'ceiling';
    const c = { id: it.key, file: x.f.id, surface, w: Math.max(20, it.w || cfg.commSize), h: Math.max(20, it.h || cfg.commSize), ext: cfg.commExt, auto: true, typed: false, shape: it.w ? 'по контуру замера' : 'точка' };
    if (surface === 'wall') { const L = wallLen(best.w); Object.assign(c, { wall: best.w.id, s: Math.round(best.pr.t * L), z: Math.round(z), off: Math.round(bd) }); }
    else { const loop = roomAt({ loops: ls, walls }, p, 1e7) || ls[0]; Object.assign(c, { loop: loop?.id, p: [Math.round(p[0]), Math.round(p[1])], z: Math.round(surface === 'floor' ? 0 : H) }); }
    c.type = guessType(surface, z, H, it.w, it.h); c.xy = [Math.round(p[0]), Math.round(p[1])]; c.zRaw = Math.round(z);
    comms.push(c);
  });
}
/* линии под потолком и на потолке вне стен: ригели, контуры потолка, линейные светильники */
