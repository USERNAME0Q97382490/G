/* © 2026 David Sichynava Все права защищены. */
/* Каталог мебели: разбор DXF-блоков, единицы файла, вид сверху, объём для 3D. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0; const ok = (c, t) => { console.log((c ? '  ok  ' : '  FAIL ') + t); if (!c) bad++; };

/* модуль интерфейса без браузера: подставляем заглушки DOM и состояния */
const stub = () => ({ onclick: null, onchange: null, click() { }, textContent: '', innerHTML: '', querySelectorAll: () => [] });
global.localStorage = { getItem: () => null, setItem: () => { } };
global.S = { model: { furn: [] } }; let n = 0;
global.C = { uid: p => p + (++n) };
global.$ = stub; global.dark = c => c; global.esc = s => s;
global.status = () => { }; global.push = () => { }; global.changed = () => { }; global.setTool = () => { };
eval(fs.readFileSync(path.join(ROOT, 'src', 'ui', '18-furn.js'), 'utf8').replace(/^const /gm, 'var '));

const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'furn_table.dxf'), 'latin1');
const items = furnItems(text, 'furn_table.dxf');
ok(items.length === 2, `из файла взяты оба вида — сверху и спереди (получено ${items.length})`);
const plan = items.filter(x => x.plan !== false);
ok(plan.length === 1 && plan[0].view === 'план', 'на план по умолчанию идёт только вид сверху');
ok(items.some(x => x.view === 'вид спереди'), 'вид спереди остался в каталоге, но на план не предлагается');
const it = plan[0];
ok(/Test table/.test(it.name) && !/elevation/i.test(it.name), `название без вида спереди: «${it.name}»`);
ok(it.w === 1250 && it.d === 2000, `метры пересчитаны в миллиметры: ${it.w}×${it.d} (ожидалось 1250×2000)`);
ok(it.polys.length > 10, `геометрия разобрана: ломаных ${it.polys.length}`);
ok(it.polys.some(q => q.closed), 'замкнутые контуры распознаны');
ok(it.polys.every(q => q.pts.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1]))), 'координат без NaN');

/* масштаб предмета: размер меняется, центр остаётся на месте */
const vs = { id: 'f2', name: it.name, p: [1000, 1000], ang: 0, scale: 2, h: 750, polys: it.polys };
S.model.furn = [vs];
const bs = furnBox(furnWorld(vs));
ok(Math.abs((bs.x1 - bs.x0) - it.w * 2) < 3, `масштаб 200 % даёт ширину ${Math.round(bs.x1 - bs.x0)} вместо ${it.w}`);
ok(Math.abs((bs.x0 + bs.x1) / 2 - 1000) < 3, 'центр предмета при масштабировании не уезжает');

/* тот же чертёж в дюймах даёт тот же предмет: единицы читаются из заголовка */
const inch = text.replace(/\$INSUNITS(\s*)70(\s*)6/, '$INSUNITS$170$21').replace(/(\d+\.\d{4})/g, m => (+m * 39.3700787).toFixed(4));
const it2 = furnItems(inch, 'inch.dxf').filter(x => x.plan !== false)[0];
ok(it2 && Math.abs(it2.w - 1250) <= 2 && Math.abs(it2.d - 2000) <= 2, `дюймы дают тот же габарит: ${it2 ? it2.w + '×' + it2.d : 'нет'}`);

/* объём: связные куски собираются в группы и выдавливаются */
const v = { id: 'f1', name: it.name, p: [0, 0], ang: 0, h: 750, polys: it.polys, col: '#ef8a17' };
S.model.furn = [v];
const groups = furnGroups(furnWorld(v));
ok(groups.length >= 5, `групп (столешница и сиденья): ${groups.length}`);
const sol = furnSolids(v);
ok(sol.length > 10 && sol.every(f => f.tag === 'f1' && f.col === 'furn'), `граней для 3D: ${sol.length}`);
ok(sol.some(f => f.top) && sol.every(f => f.p.every(p => p.length === 3)), 'есть верхние грани, все точки трёхмерные');
const maxZ = Math.max(...sol.flatMap(f => f.p.map(p => p[2])));
ok(Math.abs(maxZ - 750) < 1, `высота выдавливания 750 мм (получено ${Math.round(maxZ)})`);

/* поворот и перенос */
const v2 = { ...v, p: [1000, 500], ang: Math.PI / 2 };
const w2 = furnWorld(v2), b2 = furnBox(w2);
ok(Math.abs((b2.x1 - b2.x0) - it.d) < 3 && Math.abs((b2.y1 - b2.y0) - it.w) < 3, 'поворот на 90° меняет габарит местами');
ok(Math.abs((b2.x0 + b2.x1) / 2 - 1000) < 3 && Math.abs((b2.y0 + b2.y1) / 2 - 500) < 3, 'центр предмета — в точке постановки');

/* мусор не роняет разбор */
ok(furnItems('не dxf вовсе', 'x.dxf').length === 0, 'на не-DXF возвращается пусто, без исключения');
console.log(bad ? `t38: ошибок ${bad}` : 't38: всё верно');
process.exit(bad ? 1 : 0);
