/* © 2026 David Sichynava Все права защищены. */
/* Сервер «4meter»: вход, сессии, роли, проекты, раздача приложения.
   Только встроенные модули Node.js (≥ 22.13). Запуск: node server/server.mjs */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import CFG from './config.mjs';
import { openDb, queries } from './db.mjs';
import { verifyPassword, dummyVerify, hashPassword, checkPolicy, token, sha256, safeEqual, makeLimiter, makeRate } from './auth.mjs';
import { botApi, workerApi, botHousekeeping } from './bot.mjs';

const db = openDb(CFG.dataDir), Q = queries(db), limiter = makeLimiter(Q, CFG.limits), rate = makeRate(CFG.limits.apiPerMin);
const COOKIE = CFG.cookieSecure ? '__Host-sid' : 'sid';
const log = (...a) => console.log(new Date().toISOString(), ...a);

/* ---------------------------------------------------------------- заголовки безопасности */
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');
function secure(res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (CFG.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(data);
}
const fail = (res, code, msg, extra) => send(res, code, { error: msg }, undefined, extra);

/* ---------------------------------------------------------------- адрес клиента, cookie, тело запроса */
function clientIp(req) {
  const peer = req.socket.remoteAddress || '';
  if (CFG.trustProxy && (peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1')) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1].slice(0, 64);      // последний — добавлен нашим Caddy
  }
  return peer.slice(0, 64);
}
function cookies(req) {
  const out = {}; for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return out;
}
function setSession(res, tok, maxAgeSec) {
  const attrs = [`${COOKIE}=${tok}`, 'Path=/', 'HttpOnly', 'SameSite=Strict'];
  if (CFG.cookieSecure) attrs.push('Secure');
  if (maxAgeSec != null) attrs.push(`Max-Age=${maxAgeSec}`);
  res.setHeader('Set-Cookie', attrs.join('; '));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const len = +req.headers['content-length'] || 0;
    if (len > limit) return reject(Object.assign(new Error('слишком большой запрос'), { code: 413 }));
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('слишком большой запрос'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function json(req, limit) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw Object.assign(new Error('ожидается JSON'), { code: 415 });
  try { return JSON.parse(await readBody(req, limit) || '{}'); } catch (e) { if (e.code) throw e; throw Object.assign(new Error('неверный JSON'), { code: 400 }); }
}

/* ---------------------------------------------------------------- сессия */
function getSession(req) {
  const tok = cookies(req)[COOKIE];
  if (!tok || tok.length > 100) return null;
  const s = Q.sessionGet.get(sha256(tok)), now = Date.now();
  if (!s) return null;
  if (s.expires < now || s.seen + s.idle_ms < now) { Q.sessionDel.run(s.id); return null; }
  if (now - s.seen > 60_000) Q.sessionSeen.run(now, s.id);   // не пишем в базу на каждый запрос
  return s;
}
/* защита от подделки запросов: SameSite=Strict + свой Origin + токен в заголовке */
function csrfOk(req, s) {
  const origin = req.headers.origin, host = String(req.headers.host || '');
  if (origin) {
    const allowed = new Set([CFG.origin, `https://${host}`]);
    if (!CFG.cookieSecure || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) allowed.add(`http://${host}`);   // SSH-туннель и отладка
    if (!allowed.has(origin)) return false;
  }
  return !!s && safeEqual(req.headers['x-csrf-token'] || '', s.csrf);
}
setInterval(() => { const t = Date.now(); Q.sessionPurge.run(t, t); Q.logPurge.run(t - 180 * 864e5); }, 3600_000).unref();
setInterval(() => botHousekeeping(Q), 60_000).unref();   /* зависшие задания бота возвращаются в очередь */

/* ---------------------------------------------------------------- API */
const ID = /^[A-Za-z0-9_-]{6,64}$/;
const VERSION = '12.14';
const BOT_H = { send, fail, json, readBody, log, version: VERSION };
async function api(req, res, url, ip) {
  const p = url.pathname, m = req.method;

  /* Телеграм-бот: связь машина—машина по токену, без cookie и CSRF. */
  if (p.startsWith('/api/bot/')) return await botApi(req, res, url, Q, BOT_H);

  if (p === '/api/login' && m === 'POST') {
    const b = await json(req, 4096), login = String(b.login || '').trim().slice(0, 40), pw = b.password;
    const wait = limiter.blocked(ip, login);
    if (wait) { Q.logAdd.run(Date.now(), login, ip, 0, 'заблокировано'); return fail(res, 429, `Слишком много попыток. Повторите через ${Math.ceil(wait / 60)} мин.`, { 'Retry-After': String(wait) }); }
    const u = login ? Q.userByLogin.get(login) : null;
    let ok = false;
    if (u && u.active) ok = await verifyPassword(String(pw ?? ''), u.pass); else await dummyVerify(pw);
    if (!ok) { limiter.fail(ip, login); Q.logAdd.run(Date.now(), login, ip, 0, u ? (u.active ? 'неверный пароль' : 'отключён') : 'нет логина'); return fail(res, 401, 'Неверный логин или пароль'); }
    limiter.success(ip, login);
    const tok = token(), now = Date.now(), remember = !!b.remember, S = CFG.session;
    const life = remember ? S.longDays * 864e5 : S.shortHours * 36e5, idle = remember ? S.idleRememberHours * 36e5 : S.idleMinutes * 6e4;
    const old = cookies(req)[COOKIE]; if (old) Q.sessionDel.run(sha256(old));   // фиксация сессии исключена: всегда новый токен
    Q.sessionAdd.run(sha256(tok), u.id, token(24), now, now, now + life, idle, ip, String(req.headers['user-agent'] || '').slice(0, 200));
    Q.touchLogin.run(now, u.id); Q.logAdd.run(now, u.login, ip, 1, 'вход');
    setSession(res, tok, remember ? Math.floor(life / 1000) : null);
    log('вход', u.login, ip);
    return send(res, 200, { ok: true, role: u.role });
  }

  const s = getSession(req);
  if (!s) return fail(res, 401, 'Требуется вход');
  const state = m !== 'GET' && m !== 'HEAD';
  if (state && !csrfOk(req, s)) return fail(res, 403, 'Запрос отклонён (CSRF)');

  if (p.startsWith('/api/work/')) {
    /* Обработчик — открытое приложение замерщика: обычная сессия и CSRF на запись. */
    const s2 = getSession(req); if (!s2) return fail(res, 401, 'Требуется вход');
    if (m !== 'GET' && !csrfOk(req, s2)) return fail(res, 403, 'Неверный CSRF-токен');
    return await workerApi(req, res, url, Q, BOT_H, s2);
  }
  if (p === '/api/me' && m === 'GET') return send(res, 200, { login: s.login, name: s.name, role: s.role, csrf: s.csrf, expires: s.expires });
  if (p === '/api/logout' && m === 'POST') { Q.sessionDel.run(s.id); setSession(res, '', 0); return send(res, 200, { ok: true }); }
  if (p === '/api/password' && m === 'POST') {
    const b = await json(req, 4096), u = Q.userByLogin.get(s.login);
    if (!await verifyPassword(String(b.current ?? ''), u.pass)) { Q.logAdd.run(Date.now(), s.login, ip, 0, 'смена пароля: неверный текущий'); return fail(res, 400, 'Текущий пароль неверен'); }
    const err = checkPolicy(b.next); if (err) return fail(res, 400, 'Новый ' + err);
    Q.setPass.run(await hashPassword(b.next), Date.now(), u.id);
    Q.sessionDelUserExcept.run(u.id, s.id);                // остальные устройства выходят
    Q.logAdd.run(Date.now(), s.login, ip, 1, 'пароль изменён');
    return send(res, 200, { ok: true });
  }

  /* проекты: пользователь видит свои, администратор — все */
  const admin = s.role === 'admin';
  if (p === '/api/projects' && m === 'GET') return send(res, 200, admin ? Q.projListAll.all() : Q.projList.all(s.user_id));
  const pm = p.match(/^\/api\/projects\/([^/]+)$/);
  if (pm) {
    const id = pm[1]; if (!ID.test(id)) return fail(res, 400, 'Неверный номер проекта');
    const meta = Q.projMeta.get(id), mine = meta && (meta.owner === s.user_id || admin);
    if (m === 'GET') { if (!mine) return fail(res, 404, 'Проект не найден'); const r = Q.projGet.get(id); return send(res, 200, `{"id":${JSON.stringify(r.id)},"name":${JSON.stringify(r.name)},"updated":${r.updated},"data":${r.data}}`); }
    if (m === 'PUT') {
      if (meta && !mine) return fail(res, 404, 'Проект не найден');
      const b = await json(req, CFG.maxProjectMB * 1048576), name = String(b.name || 'Без названия').slice(0, 120);
      if (!b.data || typeof b.data !== 'object') return fail(res, 400, 'Нет данных проекта');
      const data = JSON.stringify(b.data), now = Date.now();
      Q.projPut.run(id, meta ? meta.owner : s.user_id, name, data, data.length, now, now);
      return send(res, 200, { ok: true, id, updated: now });
    }
    if (m === 'DELETE') { if (!mine) return fail(res, 404, 'Проект не найден'); Q.projDel.run(id); return send(res, 200, { ok: true }); }
  }

  if (p.startsWith('/api/admin/')) {
    if (!admin) return fail(res, 403, 'Только для администратора');
    if (p === '/api/admin/users' && m === 'GET') return send(res, 200, Q.users.all());
    if (p === '/api/admin/log' && m === 'GET') return send(res, 200, Q.logList.all(Math.min(1000, +url.searchParams.get('limit') || 200)));
  }
  return fail(res, 404, 'Нет такого адреса');
}

/* ---------------------------------------------------------------- статика */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const PUBLIC = /^\/(login\.(html|css|js)|assets\/[A-Za-z0-9._\/-]+|favicon\.ico)$/;     // доступно без входа
function serveFile(req, res, rel) {
  const file = path.normalize(path.join(CFG.publicDir, rel));
  if (!file.startsWith(CFG.publicDir + path.sep) || path.basename(file).startsWith('.')) return fail(res, 404, 'Не найдено');
  let st; try { st = fs.statSync(file); } catch { return fail(res, 404, 'Не найдено'); }
  if (!st.isFile()) return fail(res, 404, 'Не найдено');
  const ext = path.extname(file).toLowerCase(), etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', ETag: etag,
    'Cache-Control': ext === '.html' ? 'no-store' : PUBLIC.test('/' + rel) ? 'public, max-age=86400' : 'private, max-age=3600' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
  res.writeHead(200, { ...head, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/* ---------------------------------------------------------------- маршрутизатор */
const server = http.createServer(async (req, res) => {
  secure(res);
  const ip = clientIp(req);
  try {
    if (!rate(ip)) return fail(res, 429, 'Слишком много запросов');
    let rawPath; try { rawPath = decodeURIComponent(String(req.url).split('?')[0]); } catch { return fail(res, 400, 'Неверный адрес'); }
    if (rawPath.includes('..') || rawPath.includes('\0') || rawPath.includes('\\')) return fail(res, 400, 'Неверный адрес');   // до нормализации
    const url = new URL(req.url, 'http://x');
    let p; try { p = decodeURIComponent(url.pathname); } catch { return fail(res, 400, 'Неверный адрес'); }
    if (p.includes('\0') || p.includes('..')) return fail(res, 400, 'Неверный адрес');
    if (p.startsWith('/api/')) return await api(req, res, url, ip);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'Метод не поддерживается');
    if (p === '/login') return serveFile(req, res, 'login.html');
    if (PUBLIC.test(p)) return serveFile(req, res, p.slice(1));
    const s = getSession(req);                                   // всё остальное — только после входа
    if (!s) {
      if (p === '/' || p.endsWith('.html')) { res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' }); return res.end(); }
      return fail(res, 401, 'Требуется вход');
    }
    if (p === '/' || p === '/app' || p === '/index.html') return serveFile(req, res, 'app.html');
    return serveFile(req, res, p.slice(1));
  } catch (e) {
    if (e.code >= 400 && e.code < 500) return fail(res, e.code, e.message);
    log('ОШИБКА', req.method, req.url, e.stack || e);
    if (!res.headersSent) fail(res, 500, 'Внутренняя ошибка сервера');
  }
});
server.headersTimeout = 20_000; server.requestTimeout = 120_000; server.keepAliveTimeout = 5_000;
server.listen(CFG.port, CFG.host, () => {
  const n = Q.users.all().length;
  log(`Сервер: http://${CFG.host}:${CFG.port}  пользователей: ${n}${n ? '' : ' — создайте: 4meter init'}  cookie: ${COOKIE}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); });
