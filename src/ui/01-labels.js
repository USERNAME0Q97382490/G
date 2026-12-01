/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- коды и названия */
let CODES = {};
/* свои типы коммуникаций: библиотека в браузере + копия в проекте */
S.types = (() => { try { return JSON.parse(localStorage.getItem('4meter.types') || localStorage.getItem('obmer.types') || '[]'); } catch (e) { return []; } })();
function saveTypes() { try { localStorage.setItem('4meter.types', JSON.stringify(S.types)); } catch (e) { } }
function allTypes() {
  const g = {}; for (const [k, v] of Object.entries(C.COMM_TYPES)) g[k] = [...v];
  for (const t of S.types) { (g[t.group] ||= []); if (!g[t.group].includes(t.name)) g[t.group].push(t.name); }
  return g;
}
function addType(name, group, code) {
  name = String(name || '').trim().slice(0, 60); group = String(group || 'Свои типы').trim().slice(0, 40) || 'Свои типы'; code = String(code || '').trim().slice(0, 4);
  if (!name) return null; if (Object.values(allTypes()).flat().includes(name)) return name;
  S.types.push({ name, group, code }); saveTypes(); return name;
}
const CODE_FIX = { 'Розетка': 'Р', 'Розетка двойная': 'Р2', 'Блок розеток': 'Рб', 'Розетка влагозащищённая': 'РВ', 'Розетка силовая': 'РС', 'Розетка USB': 'USB', 'Выключатель': 'В', 'Выключатель двухклавишный': 'В2', 'Проходной выключатель': 'ВП', 'Диммер': 'Дм', 'Вывод кабеля': 'К', 'Вывод освещения': 'Св', 'Бра': 'Бр', 'Светильник': 'С', 'Щит электрический': 'ЩЭ', 'Щит слаботочный': 'ЩС', 'Интернет RJ45': 'RJ', 'ТВ': 'ТВ', 'Домофон': 'Дф', 'Термостат': 'Тс', 'Датчик': 'Дт', 'Вывод ХВС': 'Х', 'Вывод ГВС': 'Г', 'Смеситель': 'См', 'Кран': 'Кр', 'Канализация': 'Кн', 'Стояк': 'Ст', 'Трап': 'Тр', 'Коллектор': 'Кл', 'Счётчик воды': 'Сч', 'Вывод стиральной машины': 'СМ', 'Вывод посудомоечной машины': 'ПМ', 'Инсталляция': 'Ин', 'Радиатор (подводка)': 'Рд', 'Конвектор': 'Кв', 'Тёплый пол': 'ТП', 'Кондиционер': 'Кд', 'Дренаж кондиционера': 'Дк', 'Вентиляция': 'Вн', 'Вытяжка': 'Вт', 'Газовая труба': 'Гз', 'Газовый кран': 'ГК', 'Газовый счётчик': 'ГС', 'Вывод из пола': 'Пл', 'Точечный вывод': 'Т', 'Подрозетник': 'ПР', 'Спот': 'Сп', 'Светильник линейный': 'СЛ', 'Трековый светильник': 'Трк', 'Светодиодная лента': 'LED', 'Люк ревизионный': 'Л', 'Вывод из потолка': 'Пт', 'Вывод у пола': 'Н', 'Точка (уточнить)': '?' };
function codes() {
  const all = Object.values(allTypes()).flat(), used = new Set(), out = {};
  for (const t of S.types) if (t.code && !used.has(t.code)) { out[t.name] = t.code; used.add(t.code); }
  const ru = LANG === 'ru', ka = LANG === 'ka', mk = t => { t = ru ? t : tr(t); return t.replace(/[()]/g, '').split(/[\s-]+/).filter(Boolean).map((w, i) => ka ? w[0] : i ? w[0].toLowerCase() : w[0].toUpperCase()).join('').slice(0, 3); };
  const fix = ru ? CODE_FIX : (LOC[LANG]?.codeFix || {});   // свои сокращения языка, если заданы в locales/<код>.json
  for (const t of all.concat((S.model?.comms || []).map(c => c.type))) { if (out[t]) continue; if (fix[t] && !used.has(fix[t])) { out[t] = fix[t]; used.add(out[t]); continue; } let c = /\d/.test(t) ? t.replace(/\D/g, '').slice(0, 2) || mk(t) : mk(t), k = 2; if (ru && t === 'Розетка') c = 'Р'; if (ru && t === 'Выключатель') c = 'В'; while (used.has(c)) c = mk(t) + k++; used.add(c); out[t] = c; }
  CODES = out;
}
function wallName(w) { const l = loopOf(w), i = l.walls.indexOf(w.id), n = l.walls.length; return `${letter(i)}–${letter(l.closed ? (i + 1) % n : i + 1)}`; }
function roomNo(l) { return S.model.loops.filter(x => x.kind === 'room').indexOf(l) + 1; }
/* смотрим на стену изнутри помещения: x от левого угла */
function leftIsB(w) { const u = C.wallU(w), o = w.out; return (-o[1]) * u[0] + o[0] * u[1] > 0; }
function elevX(w, s) { return leftIsB(w) ? C.wallLen(w) - s : s; }
function sFromElevX(w, x) { return leftIsB(w) ? C.wallLen(w) - x : x; }
/* Буквы по углам помещения. Звенья дуги — для чтения чертежа одна стена, поэтому
   внутренние вершины дуги буквы не получают, а нумерация идёт без пропусков. */
function cornerLetters(l) {
  const ws = l.walls.map(id => W(id)), n = ws.length, out = new Array(n).fill(null);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const prev = ws[(i - 1 + n) % n], cur = ws[i];
    const inArc = cur && prev && cur.arcId && prev.arcId === cur.arcId && (l.closed || i > 0);
    if (!inArc) out[i] = letter(k++);
  }
  return out;
}
/* буква угла с учётом дуги: внутри дуги берём букву её начала */
function letterAt(l, i) { const lt = cornerLetters(l), n = lt.length; for (let k = 0; k < n; k++) { const j = (i - k + n * 2) % n; if (lt[j]) return lt[j]; } return letter(i); }
function leftLetter(w) { const l = loopOf(w), i = l.walls.indexOf(w.id), n = l.walls.length; return leftIsB(w) ? letterAt(l, l.closed ? (i + 1) % n : i + 1) : letterAt(l, i); }
function commPos(c) { if (c.surface === 'wall') { const w = W(c.wall); return w ? C.wallAt(w, c.s) : null; } return c.p; }
/* «не определено»: тип, который автоматика не распознала. Такие точки видны тёмно-фиолетовыми
   и крупнее остальных, пока замерщик не выберет им конкретный тип. */
const UNKNOWN_TYPE = 'Точка (уточнить)';
function unknownComm(c) { return !!c && (c.type === UNKNOWN_TYPE || !CODES[c.type]); }
/* подпись проёма: короткий код, размеры и вид. Один и тот же текст на плане и на развёртке,
   чтобы по двум чертежам нельзя было понять проём по-разному. */
const OP_CODE = { window: 'ОК', door: 'ДВ', hatch: 'ЛЮК', passage: 'ПР', niche: 'НШ', stand: 'СТ', other: 'ЭЛ' };
function openLabel(q, withSub) {
  const wd = Math.round(q.s1 - q.s0), h = Math.round(q.h), low = Math.round(q.bottom || 0);
  /* Своё название элемента (стенд под ТВ, гардина, короб) идёт вместо кода вида. */
  let t = `${(q.title || '').trim() || OP_CODE[q.kind] || 'ПР'} ${wd}×${h}`;
  if (q.kind === 'window' || C.surfOpen(q)) t += ` низ ${low}`;
  else if (low > 0) t += ` низ ${low}`;
  if (withSub && q.sub && q.sub !== (q.title || '').trim()) t += ` · ${q.sub}`;   /* своё название и вид не дублируем */
  if (withSub && q.mat) t += ` · ${q.mat}`;
  return t;
}
function commLabel(c, full) {
  const code = CODES[c.type] || '?';
  if (c.linear) return full ? `${c.type} · ${rnd(c.len)}×${rnd(c.wid)}${c.path && c.path.length > 2 ? ' (ломаная)' : ''} · ${c.surface === 'floor' ? 'пол' : 'потолок'}` : `${code} ${rnd(c.len)}`;
  if (c.surface === 'wall') { const w = W(c.wall); if (!w) return code; const x = rnd(elevX(w, c.s)); return full ? `${c.type} · ${x} от ${leftLetter(w)} · H ${rnd(c.z)}` : `${code} ${x}/${rnd(c.z)}`; }
  return full ? `${c.type} · ${c.surface === 'floor' ? 'пол' : 'потолок'}` : `${code} ${c.surface === 'floor' ? 'пол' : 'пт'}`;
}

/* ---- виды элементов «над головой» и у стен. kind задаёт геометрию, название — что написать на плане */
const OVER_K = { beam: 'Ригель потолочный', wall: 'Ригель стенный', podium: 'Подиум (подмост)', contour: 'Контур потолка', line: 'Кромка' };
S.overTypes = (() => { try { return JSON.parse(localStorage.getItem('4meter.overTypes') || '[]'); } catch (e) { return []; } })();
function saveOverTypes() { try { localStorage.setItem('4meter.overTypes', JSON.stringify(S.overTypes)); } catch (e) { } }
function overName(v) { return v.name || OVER_K[v.kind] || 'Элемент'; }
