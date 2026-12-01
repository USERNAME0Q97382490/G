/* © 2026 David Sichynava Все права защищены. */
/* Файлы локализации: читаются, ключи совпадают с ru.json, список непереведённого виден. */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'locales');
let bad = 0;
const ok = (c, t) => { console.log((c ? '  ok  ' : '  FAIL ') + t); if (!c) bad++; };

const files = fs.readdirSync(dir).filter(n => n.endsWith('.json'));
ok(files.includes('ru.json'), 'есть locales/ru.json — шаблон исходных строк');
const load = n => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
const ru = load('ru.json');

for (const n of files) {
  const d = load(n), code = n.replace('.json', '');
  ok(d.code === code, `${n}: code = «${code}»`);
  ok(typeof d.name === 'string' && d.name.length > 0, `${n}: задано название языка`);
  for (const part of ['ui', 'sheetPhrase', 'sheetWord']) {
    ok(d[part] && typeof d[part] === 'object', `${n}: есть раздел ${part}`);
    const extra = Object.keys(d[part] || {}).filter(k => !(k in (ru[part] || {})));
    ok(extra.length === 0, `${n}/${part}: нет ключей мимо ru.json${extra.length ? ' — лишние: ' + extra.slice(0, 5).join(', ') : ''}`);
  }
  for (const [re] of d.patterns || []) {
    let good = true; try { new RegExp(re, 'g'); } catch (e) { good = false; }
    ok(good, `${n}: правило «${re}» — рабочее регулярное выражение`);
  }
  if (code !== 'ru') {
    const miss = ['ui', 'sheetPhrase', 'sheetWord'].reduce((s, p) =>
      s + Object.keys(ru[p]).filter(k => !d[p][k]).length, 0);
    const all = ['ui', 'sheetPhrase', 'sheetWord'].reduce((s, p) => s + Object.keys(ru[p]).length, 0);
    console.log(`  —    ${n}: переведено ${all - miss} из ${all}${miss ? `, осталось ${miss} (останутся русскими)` : ''}`);
  }
}
console.log(bad ? `t36: ошибок ${bad}` : 't36: всё верно');
process.exit(bad ? 1 : 0);
