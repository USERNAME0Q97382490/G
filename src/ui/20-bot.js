/* © 2026 David Sichynava Все права защищены. */
/* Приложение как обработчик заданий телеграм-бота.

   Бот кладёт файл замера в очередь на сервере; открытое приложение забирает задание,
   обрабатывает его тем же кодом, которым замерщик пользуется руками (те же функции
   экспорта, те же настройки листа), и возвращает готовый файл. Бот получает его сразу
   или по таймеру, видит историю работы с файлами и отчёты.

   Намеренно не отдельный «серверный движок»: листы, DXF, OBJ, PDF и развёртки собирает
   интерфейс, и второй реализации у этого быть не должно — иначе однажды бот начнёт
   присылать не то, что видит замерщик. */

const BOT = { on: false, t: null, busy: false, every: 15000, done: 0, fail: 0, seen: 0, last: 0, err: '' };

function botCsrf() { return (typeof SRV !== 'undefined' && SRV.csrf) || ''; }
async function botFetch(path, body) {
  const o = { method: body === undefined ? 'GET' : 'POST', headers: {} };
  if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.headers['X-CSRF-Token'] = botCsrf(); o.body = JSON.stringify(body); }
  const r = await fetch(path, o);
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* не JSON */ }
  if (!r.ok) throw new Error((j && j.error) || `${r.status} ${t.slice(0, 120)}`);
  return j;
}
/* Перехват выгрузки: экспорт вместо скачивания в браузер отдаёт данные нам. */
async function botCapture(fn) {
  const orig = download; let got = null;
  download = async (name, data, type) => { got = { name, data, type }; };
  try { await fn(); } finally { download = orig; }
  return got;
}
/* Сводка по модели — её бот показывает в чате, не скачивая файл. */
function botSummary() {
  const M = S.model; if (!M) return null;
  const rooms = M.loops.filter(l => l.kind === 'room');
  return {
    rooms: rooms.length, walls: M.walls.length, openings: M.openings.length, comms: M.comms.length,
    over: (M.over || []).length, arcs: new Set(M.walls.filter(w => w.arcId).map(w => w.arcId)).size,
    area: Math.round(rooms.reduce((s, l) => s + (l.area || 0), 0) * 100) / 100,
    ceil: rooms.length ? Math.round(rooms.reduce((s, l) => s + (l.h || 0), 0) / rooms.length) : 0,
    names: rooms.map(l => l.name).slice(0, 20),
    warnings: (M.report || []).filter(r => r.w).map(r => r.t).slice(0, 20)
  };
}
const BOT_FMT = {
  json: () => ({ name: baseName() + '.json', data: JSON.stringify({ summary: botSummary(), model: modelForBot() }, null, 1) }),
  dxf2d: () => botCapture(exportDXF),
  dxf3d: () => botCapture(exportDXF3D),
  obj: () => botCapture(exportOBJ),
  svg: () => ({ name: baseName() + '.svg', data: sheets().join('\n') }),
  pdf: () => botCapture(exportPDF),
  zip: () => botCapture(exportReport)
};
/* Модель для бота: геометрия без сырых замеров — её достаточно, чтобы собрать смету или
   проверить замер, и она не тащит в чат мегабайты исходных линий. */
function modelForBot() {
  const M = S.model; if (!M) return null;
  return {
    loops: M.loops.map(l => ({ id: l.id, kind: l.kind, name: l.name, closed: !!l.closed, h: l.h, area: l.area, walls: l.walls })),
    walls: M.walls.map(w => ({ id: w.id, a: w.a.map(Math.round), b: w.b.map(Math.round), len: Math.round(C.wallLen(w)), t: w.t, tSrc: w.tSrc, loop: w.loop, h: w.h, mat: w.mat, ghost: !!w.ghost, arcId: w.arcId, arcR: w.arcR, arcLen: w.arcLen, arcDeg: w.arcDeg })),
    openings: M.openings.map(o => ({ id: o.id, wall: o.wall, kind: o.kind, sub: o.sub, title: o.title, mat: o.mat, s0: Math.round(o.s0), s1: Math.round(o.s1), w: Math.round(o.s1 - o.s0), h: Math.round(o.h), bottom: Math.round(o.bottom || 0), depth: o.depth, auto: !!o.auto, note: o.note })),
    comms: M.comms.map(c => ({ id: c.id, type: c.type, code: CODES[c.type] || '', surface: c.surface, wall: c.wall, s: c.s != null ? Math.round(c.s) : null, z: c.z != null ? Math.round(c.z) : null, p: c.p && c.p.map(Math.round), auto: !!c.auto })),
    over: (M.over || []).map(v => ({ kind: v.kind, name: v.name, z: v.z, h: v.h, loop: v.loop, pts: (v.pts || []).map(p => p.map(Math.round)) })),
    report: (M.report || []).map(r => ({ w: !!r.w, t: r.t }))
  };
}
async function botOne(job) {
  const t0 = Date.now();
  try {
    if (!/\S/.test(job.dxf || '')) throw new Error('пустой файл замера');
    load([C.makeFile(job.name, job.dxf)]);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!S.model) throw new Error('замер не разобрался в модель');
    /* настройки из задания: толщина стен, высота, масштаб листа — всё, что бот вправе задать */
    const o = job.opts || {};
    if (+o.wallT > 0) { $('wT').value = +o.wallT; setThickness('all'); }
    if (+o.scale > 0) $('sScale').value = String(+o.scale);
    if (o.object) $('sObj').value = String(o.object).slice(0, 120);
    if (o.name) $('sName').value = String(o.name).slice(0, 120);
    const mk = BOT_FMT[job.fmt] || BOT_FMT.json, got = await mk();
    if (!got || !got.data) throw new Error('формат не собрался');
    /* DXF уходит в кодировке ANSI_1251, PDF и ZIP двоичные — такие результаты отдаём base64 */
    const bin = typeof got.data !== 'string';
    const data = bin ? await botBin(got.data) : got.data;
    await botFetch(`/api/work/jobs/${job.id}/result`, { data, b64: bin, name: got.name, summary: botSummary() });
    BOT.done++; status(`Бот: задание ${job.id} готово — ${got.name} за ${((Date.now() - t0) / 1000).toFixed(1)} с.`);
  } catch (e) {
    BOT.fail++; BOT.err = String(e.message || e);
    try { await botFetch(`/api/work/jobs/${job.id}/error`, { error: BOT.err }); } catch { /* сервер скажет сам */ }
    status(`Бот: задание ${job.id} не выполнено — ${BOT.err}`, true);
  }
  botPanel();
}
/* PDF и ZIP приходят двоичными — отдаём base64 */
async function botBin(data) {
  const buf = data instanceof Blob ? await data.arrayBuffer() : data;
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
async function botTick() {
  if (!BOT.on || BOT.busy) return;
  BOT.busy = true;
  try {
    const r = await botFetch('/api/work/next', { take: 1 });
    BOT.seen = r.queued || 0; BOT.last = Date.now();
    for (const j of r.jobs || []) await botOne(j);
  } catch (e) { BOT.err = String(e.message || e); }
  BOT.busy = false; botPanel();
}
function botStart(on) {
  BOT.on = !!on;
  if (BOT.t) { clearInterval(BOT.t); BOT.t = null; }
  if (BOT.on) { BOT.t = setInterval(botTick, BOT.every); botTick(); status('Приложение обрабатывает задания бота.'); }
  else status('Обработка заданий бота выключена.');
  botPanel();
}
const botDt = t => (t ? new Date(t).toLocaleString('ru-RU') : '—');
const BOT_STATE = { queued: 'в очереди', running: 'в работе', done: 'готово', error: 'ошибка', canceled: 'отменено' };
function botPanel() {
  const el = $('botBox'); if (!el) return;
  el.innerHTML = `<p class="hint">${BOT.on ? `Обработка включена, опрос каждые ${Math.round(BOT.every / 1000)} с. В очереди: ${BOT.seen}. Последний опрос: ${botDt(BOT.last)}.` : 'Обработка выключена: задания бота ждут в очереди на сервере.'}
    ${BOT.done || BOT.fail ? `<br>Сделано за сеанс: ${BOT.done}${BOT.fail ? `, с ошибкой: ${BOT.fail}` : ''}.` : ''}${BOT.err ? `<br>Последняя ошибка: ${esc(BOT.err)}` : ''}</p>`;
}
async function botHistory() {
  const el = $('botHist'); if (!el) return;
  el.innerHTML = '<p class="hint">Загружаю историю…</p>';
  try {
    const r = await botFetch('/api/work/history?limit=50');
    if (!r.jobs.length) return (el.innerHTML = '<p class="hint">Заданий от бота ещё не было.</p>');
    el.innerHTML = `<table class="tbl"><thead><tr><th>Файл</th><th>Формат</th><th>Состояние</th><th>Создано</th><th>Время</th><th>Бот</th></tr></thead><tbody>${
      r.jobs.map(j => `<tr><td>${esc(j.name)}</td><td>${esc(j.fmt)}</td><td>${BOT_STATE[j.state] || esc(j.state)}${j.err ? ` · ${esc(j.err)}` : ''}</td><td>${botDt(j.created)}</td><td>${j.ms ? (j.ms / 1000).toFixed(1) + ' с' : '—'}</td><td>${esc(j.bot || '')}</td></tr>`).join('')}</tbody></table>`;
  } catch (e) { el.innerHTML = `<p class="hint">Историю получить не удалось: ${esc(String(e.message || e))}</p>`; }
}
