/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- язык надписей на листах PDF/печати
   При выгрузке листов язык выбирается отдельно от языка интерфейса: все подписи, заголовки и обозначения
   переводятся по словарю во время построения листа (LANG держит код языка только на время сборки листа).
   Названия помещений и объекта, введённые пользователем, не меняются — кроме типовых («Коридор», «Кухня» …).
   Буквы точек по окончаниям стен всегда латинские (см. ABC в 00-head.js) — на любом языке листа. */
let LANG = 'ru';
/* словари листов живут в отдельных файлах locales/<код>.json и вшиваются в сборку как LOCALES
   (см. build.py и docs/LOCALIZATION.md). Переводчику достаточно одного JSON — исходники не нужны. */
const LOC = (typeof LOCALES === 'object' && LOCALES) || {};
let TR_PHRASE = {}, TR_WORD = {}, TR_PATS = [], TR_RE = null;
/* переключить язык листов: собрать словари и регулярку из локали */
function useLang(code) {
  LANG = code !== 'ru' && LOC[code] ? code : 'ru';
  const L = LOC[LANG] || {};
  TR_PHRASE = L.sheetPhrase || {}; TR_WORD = L.sheetWord || {};
  TR_PATS = (L.patterns || []).map(([re, to]) => [new RegExp(re, 'g'), to]);
  const keys = Object.keys(TR_WORD).filter(k => TR_WORD[k]).sort((a, b) => b.length - a.length);
  TR_RE = keys.length ? new RegExp('(?<![А-Яа-яЁё])(?:' + keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![А-Яа-яЁё])', 'g') : null;
  TR_CACHE.clear();
}
const TR_CACHE = new Map();
/* перевод строки для текущего LANG; русский — без изменений */
function tr(s) {
  s = String(s); if (LANG === 'ru' || !/[А-Яа-яЁё]/.test(s)) return s;
  let r = TR_CACHE.get(s); if (r !== undefined) return r;
  r = TR_PHRASE[s] ?? s.replace(/^(.*?) · (.+)$/, (m, a, b) => tr(a) + ' · ' + tr(b));
  if (r === s) {
    r = TR_PATS.reduce((x, [re, to]) => x.replace(re, to), s);
    if (TR_RE) r = r.replace(TR_RE, m => TR_WORD[m]);
    r = r.replace(/(?<![А-Яа-яЁё])[А-Яа-яЁё]+(?![А-Яа-яЁё])/g, m => TR_PHRASE[m] || m);
    for (const k of Object.keys(TR_PHRASE)) if (TR_PHRASE[k] && r.includes(k)) r = r.split(k).join(TR_PHRASE[k]);
  }
  if (TR_CACHE.size > 4000) TR_CACHE.clear(); TR_CACHE.set(s, r); return r;
}
/* выполнить построение листов на выбранном языке */
function withLang(fn) {
  const keep = LANG; useLang($('sLang')?.value || 'ru'); codes();
  try { return fn(); } finally { useLang(keep); codes(); }
}
/* единый шрифт листов: чёткий гротеск + грузинские гарнитуры; на одной странице буквы одного начертания */
const SHEET_FONT = "'Segoe UI','Helvetica Neue',Arial,'Liberation Sans','Noto Sans Georgian',Sylfaen,'DejaVu Sans',sans-serif";
