/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- язык интерфейса: RU (основной) · EN · KA
   Переводятся надписи кнопок, разделов и полей разметки. Русский остаётся основным там, где это важно для замера
   (юридически значимые пояснения, листы и штамп перевода не получают). Непереведённый текст остаётся русским. */
/* словари интерфейса берутся из locales/<код>.json: build.py вшивает их в сборку как LOCALES.
   Добавить язык — положить ещё один JSON рядом и пересобрать; код трогать не нужно. */
const I18N = Object.fromEntries(Object.entries(LOC).filter(([k]) => k !== 'ru').map(([k, v]) => [k, v.ui || {}]));
/* список языков в выпадающих списках — по тем же файлам */
function langOptions(sel, withRu) {
  if (!sel) return; const cur = sel.value;
  sel.innerHTML = (withRu ? ['<option value="ru">Русский</option>'] : [])
    .concat(Object.values(LOC).filter(l => l.code !== 'ru').map(l => `<option value="${l.code}">${l.name}</option>`)).join('');
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}
/* исходный русский текст каждого узла — чтобы переключать язык туда и обратно без потери оригинала */
const I18N_SRC = new WeakMap();
/* перевод одной строки интерфейса. Сначала словарь интерфейса, затем словари листов
   (типы коммуникаций, названия помещений — они уже переведены для чертежей), затем шаблоны
   с числами («Стен: 18, выровнено по осям: 18…»), затем разбор строки по разделителю « · ».
   Что не нашлось — остаётся как есть: это данные пользователя, их переводить нельзя. */
const uiRe = new Map();
function uiPatterns(lang) {
  if (!uiRe.has(lang)) uiRe.set(lang, (LOC[lang]?.uiPatterns || []).map(([re, to]) => [new RegExp(re), to.replace(/\$(\d)/g, '$$$1')]));
  return uiRe.get(lang);
}
function uiWord(src, lang) {                       // только по словарям, без шаблонов — для кусков внутри строки
  const L = LOC[lang]; if (!L) return null;
  const hit = L.ui?.[src] ?? L.sheetPhrase?.[src] ?? L.sheetWord?.[src]; if (hit) return hit;
  /* имена файлов учебного объекта вида «01_Гостиная.dxf»: номер и расширение оставляем, название переводим */
  const m = /^(\d+[_ ])(.+?)(\.[a-z0-9]+)?$/i.exec(src);
  if (m) { const t = L.sheetWord?.[m[2]] ?? L.sheetPhrase?.[m[2]]; if (t) return m[1] + t + (m[3] || ''); }
  if (/, /.test(src) && !/[:→«»]/.test(src)) {      // простое перечисление: переводим по частям
    const parts = src.split(', '), done = parts.map(q => uiWord(q.replace(/…$/, ''), lang));
    if (done.some(Boolean)) return parts.map((q, i) => done[i] ? done[i] + (q.endsWith('…') ? '…' : '') : q).join(', ');
  }
  return null;
}
function uiJoin(src, lang) {                       // «план · файл.dxf» — переводим части через разделитель
  if (!src.includes(' · ') || /[:→«»]/.test(src)) return null;
  const parts = src.split(' · '), done = parts.map(q => uiWord(q, lang));
  return done.some(Boolean) ? parts.map((q, i) => done[i] || q).join(' · ') : null;
}
function uiText(src, lang) {
  const L = LOC[lang]; if (!L) return null;
  const hit = uiWord(src, lang); if (hit) return hit;
  const mark = /^([✓⚠•·—–-]\s+)([\s\S]+)$/.exec(src);   // строки отчёта идут с галочкой или восклицанием
  if (mark) { const in2 = uiText(mark[2], lang); if (in2) return mark[1] + in2; }
  for (const [re, to] of uiPatterns(lang)) {
    if (!re.test(src)) continue;
    return src.replace(re, (...m) => to.replace(/\$(\d)/g, (_, i) => { const v = m[+i]; return uiWord(v, lang) || uiJoin(v, lang) || v; }));
  }
  if (src.includes(' · ')) {
    const parts = src.split(' · '), done = parts.map(q => uiText(q, lang));
    if (done.some(Boolean)) return parts.map((q, i) => done[i] || q).join(' · ');
  }
  return null;
}
function translateDom(lang) {
  localStorage.setItem('4meter.lang', lang); document.documentElement.lang = lang;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (n.parentNode && ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(n.parentNode.tagName)) continue;
    if (!I18N_SRC.has(n)) I18N_SRC.set(n, n.nodeValue);
    const src = I18N_SRC.get(n), key = src.trim(); if (!key) continue;
    const to = lang === 'ru' ? null : uiText(key, lang); n.nodeValue = to ? src.replace(key, to) : src;
  }
  document.querySelectorAll('[title],[placeholder]').forEach(el => {
    for (const a of ['title', 'placeholder']) {
      if (!el.hasAttribute(a)) continue;
      const k = '_' + a + 'Src'; if (!el.dataset[k]) el.dataset[k] = el.getAttribute(a);
      const key = el.dataset[k], to = lang === 'ru' ? null : uiText(key, lang); el.setAttribute(a, to || key);
    }
  });
  const sel = document.getElementById('uiLang'); if (sel) sel.value = lang;
}
/* динамические панели перерисовываются по-русски; после каждой перерисовки переводим заново */
const _panels0 = panels; panels = function () { _panels0(); translateDom(curLang()); };
const _inspector0 = inspector; inspector = function () { _inspector0(); translateDom(curLang()); };
const curLang = () => localStorage.getItem('4meter.lang') || 'ru';
/* перевод строки состояния: целиком или с числами, заменёнными на «#» */
function trStatus(s) {
  const lang = curLang(); if (lang === 'ru' || !/[А-Яа-яЁё]/.test(s)) return s;
  const whole = uiText(s.trim(), lang); if (whole) return whole;
  const nums = [], key = s.trim().replace(/\d+(?:[.,]\d+)?/g, m => { nums.push(m); return '#'; });
  const t = uiText(key, lang); if (!t) return s;
  let i = 0; return t.replace(/#/g, () => nums[i++] ?? '#');
}
/* перевести то, что построено кодом уже после загрузки (окна, подсказки, перерисованные панели) */
function retranslate() { try { translateDom(curLang()); } catch (e) { } }
langOptions($('uiLang'), true); langOptions($('sLang'), true);
$('uiLang').onchange = e => { translateDom(e.target.value); fit(); };
translateDom(curLang());
