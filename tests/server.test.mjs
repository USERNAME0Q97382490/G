/* © 2026 David Sichynava Все права защищены. */
/* Проверка сервера по-настоящему: поднимаем процесс, ходим по HTTP. node tests/server.test.mjs */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const ROOT = path.resolve(import.meta.dirname, '..', 'build');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), '4meter-'));
const PORT = 18000 + Math.floor(Math.random() * 1000), BASE = `http://127.0.0.1:${PORT}`;
const ENV = { ...process.env, DATA_DIR: DATA, PORT: String(PORT), COOKIE_SECURE: process.env.SECURE || '0', NODE_NO_WARNINGS: '1' };
const ADMIN = 'Adm1n-Strong-Pass-42', USER = 'Us3r-Strong-Pass-42';
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };

execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'init'], { env: { ...ENV, ADMIN_PASSWORD: ADMIN, USER_PASSWORD: USER }, stdio: 'pipe' });
const srv = spawn('node', [path.join(ROOT, 'server/server.mjs')], { env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; srv.stdout.on('data', d => (out += d)); srv.stderr.on('data', d => (out += d));
for (let i = 0; i < 50 && !out.includes('Сервер:'); i++) await new Promise(r => setTimeout(r, 100));

const jar = {}; // cookie по «клиентам»
async function req(who, method, url, body, headers = {}) {
  const h = { ...headers }; if (jar[who]) h.Cookie = jar[who];
  if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + url, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), redirect: 'manual' });
  const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0];
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { s: r.status, h: r.headers, d: data, sc };
}
/* «сырой» запрос: путь уходит как есть, без нормализации */
const raw = (p, cookie) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port: PORT, path: p, headers: cookie ? { Cookie: cookie } : {} }, x => { x.resume(); res(x.statusCode); }); r.end(); });
const login = (who, l, p, remember) => req(who, 'POST', '/api/login', { login: l, password: p, remember });

try {
  console.log('Без входа');
  let r = await req('anon', 'GET', '/'); ok(r.s === 302 && r.h.get('location') === '/login', 'корень → /login');
  r = await req('anon', 'GET', '/login'); ok(r.s === 200 && /4meter/.test(r.d), 'страница входа открыта');
  ok(/frame-ancestors 'none'/.test(r.h.get('content-security-policy')) && r.h.get('x-content-type-options') === 'nosniff', 'заголовки безопасности (CSP, nosniff)');
  r = await req('anon', 'GET', '/assets/bg.svg'); ok(r.s === 200, 'фон входа доступен без входа'); r = await req('anon', 'GET', '/assets/brand/logo-dark.svg'); ok(r.s === 200, 'логотип доступен без входа'); r = await req('anon', 'GET', '/assets/gallery/01-plan.jpg'); ok(r.s === 200, 'галерея доступна без входа');
  r = await req('anon', 'GET', '/js/core.js'); ok(r.s === 401, 'код приложения закрыт без входа');
  r = await req('anon', 'GET', '/app.html'); ok(r.s === 302, 'app.html закрыт без входа');
  r = await req('anon', 'GET', '/api/projects'); ok(r.s === 401, 'API закрыт без входа');
  ok(await raw('/%2e%2e/%2e%2e/etc/passwd') === 400, 'обход каталога %2e%2e отклонён');
  ok(await raw('/assets/../../server/db.mjs') === 400, 'обход каталога ../ отклонён');
  ok(await raw('/assets/%2e%2e%2f%2e%2e%2fserver%2fdb.mjs') === 400, 'обход каталога %2f отклонён');

  console.log('Вход');
  r = await login('x', 'User', 'неверный-пароль'); ok(r.s === 401 && r.d.error === 'Неверный логин или пароль', 'неверный пароль → общий ответ');
  r = await login('x', 'nobody', 'что-то'); ok(r.s === 401 && r.d.error === 'Неверный логин или пароль', 'несуществующий логин → тот же ответ');
  r = await login('x', "' OR 1=1 --", 'x'); ok(r.s === 401, 'SQL-инъекция в логине не проходит');
  r = await req('x', 'POST', '/api/login', 'login=Admin&password=' + ADMIN, { 'Content-Type': 'application/x-www-form-urlencoded' }); ok(r.s === 415, 'вход только JSON (формы с чужих сайтов не работают)');
  let t0 = Date.now(); await login('t', 'nobody2', 'x'); const tNo = Date.now() - t0;
  t0 = Date.now(); await login('t', 'Admin', 'wrong-pass'); const tYes = Date.now() - t0;
  ok(Math.abs(tNo - tYes) < Math.max(80, tYes * 0.6), `время ответа не выдаёт логин (${tNo} / ${tYes} мс)`);
  r = await login('admin', 'admin', ADMIN); ok(r.s === 200, 'вход Admin (регистр логина не важен)');
  ok(/HttpOnly/i.test(r.sc) && /SameSite=Strict/i.test(r.sc), 'cookie HttpOnly + SameSite=Strict');
  r = await req('admin', 'GET', '/api/me'); ok(r.s === 200 && r.d.role === 'admin' && r.d.csrf, 'сессия, роль admin, CSRF-токен');
  const csrfA = r.d.csrf;
  r = await req('admin', 'GET', '/'); ok(r.s === 200 && /4meter/.test(r.d), 'приложение открывается после входа');
  r = await req('admin', 'GET', '/js/core.js'); ok(r.s === 200, 'код приложения доступен после входа');
  ok(await raw('/server/db.mjs', jar.admin) === 404 && await raw('/data/4meter.db', jar.admin) === 404, 'код сервера и база не раздаются даже после входа');

  console.log('CSRF и проекты');
  r = await req('admin', 'PUT', '/api/projects/proj001', { name: 'Тест', data: { v: 11 } }); ok(r.s === 403, 'запись без CSRF-токена отклонена');
  r = await req('admin', 'PUT', '/api/projects/proj001', { name: 'Тест', data: { v: 11 } }, { 'X-CSRF-Token': csrfA, Origin: 'https://evil.example' }); ok(r.s === 403, 'чужой Origin отклонён');
  r = await req('admin', 'PUT', '/api/projects/proj001', { name: 'Тест', data: { v: 11, a: [1, 2] } }, { 'X-CSRF-Token': csrfA }); ok(r.s === 200, 'проект сохранён');
  r = await req('admin', 'GET', '/api/projects/proj001'); ok(r.s === 200 && r.d.data.a[1] === 2, 'проект читается');
  r = await req('admin', 'PUT', '/api/projects/x', { data: {} }, { 'X-CSRF-Token': csrfA }); ok(r.s === 400, 'неверный номер проекта отклонён');
  r = await req('admin', 'PUT', '/api/projects/proj002', { name: 'big', data: { x: 'a'.repeat(70 * 1048576) } }, { 'X-CSRF-Token': csrfA }); ok(r.s === 413, 'слишком большой проект (> 64 МБ) отклонён');

  r = await login('user', 'User', USER); ok(r.s === 200, 'вход User');
  r = await req('user', 'GET', '/api/me'); const csrfU = r.d.csrf; ok(r.d.role === 'user', 'роль user');
  r = await req('user', 'GET', '/api/projects/proj001'); ok(r.s === 404, 'User не видит проект Admin');
  r = await req('user', 'PUT', '/api/projects/proj001', { name: 'взлом', data: {} }, { 'X-CSRF-Token': csrfU }); ok(r.s === 404, 'User не может перезаписать проект Admin');
  r = await req('user', 'GET', '/api/admin/log'); ok(r.s === 403, 'журнал входов — только Admin');
  r = await req('admin', 'GET', '/api/admin/log'); ok(r.s === 200 && r.d.some(x => x.reason === 'неверный пароль'), 'журнал входов пишется');
  r = await req('user', 'POST', '/api/logout', {}, { 'X-CSRF-Token': csrfA }); ok(r.s === 403, 'CSRF-токен чужой сессии не подходит');

  console.log('Смена пароля');
  await login('user2', 'User', USER); // второе устройство
  r = await req('user', 'POST', '/api/password', { current: 'wrong', next: 'Новый-пароль-1234' }, { 'X-CSRF-Token': csrfU }); ok(r.s === 400, 'неверный текущий пароль');
  r = await req('user', 'POST', '/api/password', { current: USER, next: '123' }, { 'X-CSRF-Token': csrfU }); ok(r.s === 400, 'короткий новый пароль отклонён');
  r = await req('user', 'POST', '/api/password', { current: USER, next: 'Новый-пароль-1234' }, { 'X-CSRF-Token': csrfU }); ok(r.s === 200, 'пароль изменён');
  r = await req('user2', 'GET', '/api/me'); ok(r.s === 401, 'на другом устройстве выполнен выход');
  r = await req('user', 'GET', '/api/me'); ok(r.s === 200, 'текущая сессия сохранена');
  r = await login('z', 'User', USER); ok(r.s === 401, 'старый пароль больше не подходит');
  r = await req('user', 'POST', '/api/logout', {}, { 'X-CSRF-Token': csrfU }); ok(r.s === 200, 'выход');
  r = await req('user', 'GET', '/api/me'); ok(r.s === 401, 'после выхода сессии нет');

  console.log('Перебор паролей');
  execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'unlock'], { env: ENV, stdio: 'pipe' });
  for (let i = 0; i < 5; i++) await login('b', 'Admin', 'guess-' + i);
  r = await login('b', 'Admin', ADMIN); ok(r.s === 429 && r.h.get('retry-after'), 'после 5 ошибок логин заблокирован — даже верный пароль не пускает');
  r = await req('admin', 'GET', '/api/me'); ok(r.s === 200, 'уже открытая сессия Admin не пострадала');
  execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'unlock', 'Admin'], { env: ENV, stdio: 'pipe' });
  r = await login('b', 'Admin', ADMIN); ok(r.s === 200, 'cli unlock снимает блокировку');
  execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'unlock'], { env: ENV, stdio: 'pipe' });
  for (let i = 0; i < 10; i++) await login('c', 'u' + i, 'x');
  r = await login('c', 'User', 'Новый-пароль-1234'); ok(r.s === 429, 'после 10 ошибок с адреса адрес заблокирован');

  console.log('Хранение');
  const db = fs.readdirSync(DATA); ok(db.includes('4meter.db'), 'база создана');
  const dump = fs.readFileSync(path.join(DATA, '4meter.db')).toString('latin1');
  ok(!dump.includes(ADMIN) && /scrypt\$131072\$8\$1\$/.test(dump), 'пароли хранятся только как scrypt-хэш');
  const toks = Object.values(jar).map(c => c.split('=')[1]).filter(t => t && t.length > 20);
  ok(toks.length > 0 && !toks.some(t => dump.includes(t)), 'токены сессий в базе не хранятся (только SHA-256)');
  ok((fs.statSync(path.join(DATA, '4meter.db')).mode & 0o077) === 0, 'права на базу 600');

  console.log('\nИнтеграция с телеграм-ботом');
  const tokOut = execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'bot-token', 'test_bot'], { env: ENV, encoding: 'utf8' });
  const BT = (/\n\s{2}([A-Za-z0-9_.-]{20,})/.exec(tokOut) || [])[1];
  ok(!!BT, 'токен бота выдан консолью');
  const bot = (method, url, body, tk = BT) => req('bot', method, url, body, tk ? { Authorization: 'Bearer ' + tk } : {});
  r = await bot('GET', '/api/bot/ping', undefined, null); ok(r.s === 401, 'без токена бот не пускается');
  r = await bot('GET', '/api/bot/ping', undefined, BT.slice(0, -1) + 'x'); ok(r.s === 401, 'чужой токен отвергается');
  r = await bot('GET', '/api/bot/ping'); ok(r.s === 200 && r.d.ok === true, 'проверка связи бота');
  const DXF = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'arc_room.dxf'), 'latin1');
  r = await bot('POST', '/api/bot/jobs', { name: 'zamer.dxf', dxf: 'not a dxf at all' }); ok(r.s === 400, 'не-DXF не принимается');
  r = await bot('POST', '/api/bot/jobs', { name: 'zamer.dxf', dxf: DXF, fmt: 'json', chat: '12345', who: 'david' });
  const JOB = r.d.id; ok(r.s === 201 && !!JOB && r.d.state === 'queued', 'задание принято в очередь');
  r = await bot('GET', '/api/bot/jobs/' + JOB); ok(r.s === 200 && r.d.ready === false, 'состояние задания видно боту');
  r = await bot('GET', '/api/bot/jobs/' + JOB + '/result'); ok(r.s === 202, 'результата пока нет — 202');
  r = await bot('POST', '/api/bot/jobs', { name: 'later.dxf', dxf: DXF, fmt: 'dxf2d', after: 3600 });
  const LATER = r.d.id; ok(r.s === 201 && r.d.run_at > Date.now() + 3000_000, 'задание по таймеру');
  r = await req('anon', 'POST', '/api/work/next', { take: 1 }); ok(r.s === 401, 'обработчик требует входа');
  execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'unlock'], { env: ENV, stdio: 'pipe' });   /* выше адрес был заблокирован нарочно */
  await login('w', 'User', 'Новый-пароль-1234');   /* пароль User изменён выше в тесте */
  const me = await req('w', 'GET', '/api/me'); const CS = { 'X-CSRF-Token': me.d.csrf };
  r = await req('w', 'POST', '/api/work/next', { take: 1 }); ok(r.s === 403, 'без CSRF обработчик не работает');
  r = await req('w', 'POST', '/api/work/next', { take: 5 }, CS);
  ok(r.s === 200 && r.d.jobs.length === 1 && r.d.jobs[0].id === JOB, 'приложение забрало только срочное задание');
  ok(r.d.jobs[0].dxf.includes('ENTITIES'), 'файл замера пришёл обработчику');
  r = await req('w', 'POST', '/api/work/next', { take: 5 }, CS); ok(r.s === 200 && r.d.jobs.length === 0, 'взятое задание другому не достаётся');
  r = await req('w', 'POST', `/api/work/jobs/${JOB}/result`, { data: '{"ok":true}', name: 'zamer.json', summary: { rooms: 1, walls: 21 } }, CS);
  ok(r.s === 200 && r.d.state === 'done', 'результат принят сервером');
  r = await bot('GET', '/api/bot/jobs/' + JOB); ok(r.s === 200 && r.d.ready === true && r.d.summary.walls === 21, 'бот видит сводку');
  r = await bot('GET', '/api/bot/jobs/' + JOB + '/result');
  ok(r.s === 200 && r.d.ok === true && /attachment; filename=/.test(r.h.get('content-disposition') || ''), 'бот забрал готовый файл');
  r = await bot('GET', '/api/bot/jobs/' + JOB + '/log'); ok(r.s === 200 && r.d.log.length >= 3, 'история работы с файлом ведётся');
  r = await bot('POST', '/api/bot/jobs/' + JOB + '/sent'); ok(r.s === 200 && r.d.sent > 0, 'отметка об отправке в чат');
  r = await bot('GET', '/api/bot/jobs?state=done&limit=10'); ok(r.s === 200 && r.d.jobs[0].sent > 0, 'повторно файл в чат не уйдёт');
  r = await bot('GET', '/api/bot/jobs?limit=10'); ok(r.s === 200 && r.d.jobs.length === 2, 'список заданий бота');
  r = await bot('DELETE', '/api/bot/jobs/' + LATER); ok(r.s === 200 && r.d.state === 'canceled', 'задание по таймеру отменяется');
  r = await bot('GET', '/api/bot/report');
  ok(r.s === 200 && r.d.total === 2 && r.d.by.done.n === 1 && r.d.formats.length === 2, 'отчёт по работе программы');
  const tok2 = execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'bot-token', 'other'], { env: ENV, encoding: 'utf8' });
  const BT2 = (/\n\s{2}([A-Za-z0-9_.-]{20,})/.exec(tok2) || [])[1];
  r = await bot('GET', '/api/bot/jobs/' + JOB, undefined, BT2); ok(r.s === 404, 'чужой бот к заданию не лезет');
  execFileSync('node', [path.join(ROOT, 'server/cli.mjs'), 'bot-revoke', 'test_bot'], { env: ENV, stdio: 'pipe' });
  r = await bot('GET', '/api/bot/ping'); ok(r.s === 401, 'отключённый токен не работает');
  const dump2 = fs.readFileSync(path.join(DATA, '4meter.db'), 'latin1');
  ok(!dump2.includes(BT) && !dump2.includes(BT2), 'токены ботов в базе не хранятся');
} catch (e) { failN++; console.error(e); }
finally {
  srv.kill('SIGTERM');
  console.log(`\nИтог: ${pass} пройдено, ${failN} не пройдено`);
  if (failN) console.log(out.slice(-2000));
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(failN ? 1 : 0);
}
