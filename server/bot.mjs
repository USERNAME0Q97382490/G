/* © 2026 David Sichynava Все права защищены. */
/* Интеграция с Telegram-ботом. Бот ставит задание (файл замера + нужный формат) — сразу или
   на время; приложение, открытое в браузере у замерщика, забирает задание, обрабатывает его
   тем же кодом, что и при обычной работе, и возвращает готовый файл. Бот забирает результат,
   смотрит историю работы с файлами и получает отчёты.

   Почему обработка идёт в приложении, а не на сервере: листы, DXF, OBJ, PDF и развёртки
   собирает слой интерфейса, и дублировать его на сервере — значит получить вторую программу,
   которая однажды начнёт рисовать иначе. Задание ждёт в очереди; пока приложение закрыто,
   бот видит состояние «ожидает» и честное время ожидания.

   Доступ — по токену бота: заголовок Authorization: Bearer <токен>. Токен хранится только
   хешем, cookie и CSRF здесь не участвуют: это связь машина—машина. */

import { token, sha256, safeEqual } from './auth.mjs';

export const FORMATS = ['json', 'dxf2d', 'dxf3d', 'obj', 'svg', 'pdf', 'zip'];
const JOB_ID = /^[A-Za-z0-9_-]{10,64}$/;
const MAX_SRC = 24 * 1024 * 1024;        /* файл замера: больше 24 МБ у Leica не бывает */
const MAX_RES = 64 * 1024 * 1024;

export function botSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bot_tokens (
      id      TEXT PRIMARY KEY,
      name    TEXT NOT NULL,
      hash    TEXT NOT NULL,
      created INTEGER NOT NULL,
      last    INTEGER,
      calls   INTEGER NOT NULL DEFAULT 0,
      active  INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id       TEXT PRIMARY KEY,
      tok      TEXT NOT NULL REFERENCES bot_tokens(id) ON DELETE CASCADE,
      chat     TEXT,
      who      TEXT,
      name     TEXT NOT NULL,
      fmt      TEXT NOT NULL,
      opts     TEXT,
      src      TEXT NOT NULL,
      bytes    INTEGER NOT NULL,
      state    TEXT NOT NULL,            -- queued | running | done | error | canceled
      run_at   INTEGER NOT NULL,
      created  INTEGER NOT NULL,
      started  INTEGER,
      finished INTEGER,
      ms       INTEGER,
      err      TEXT,
      res      TEXT,
      rbytes   INTEGER,
      rname    TEXT,
      summary  TEXT,
      tries    INTEGER NOT NULL DEFAULT 0,
      sent     INTEGER,                -- когда бот отдал файл в чат: чтобы не слать дважды
      b64      INTEGER NOT NULL DEFAULT 0   -- результат двоичный и хранится в base64 (DXF в ANSI, PDF, ZIP)
    );
    CREATE INDEX IF NOT EXISTS jobs_state ON jobs(state, run_at);
    CREATE INDEX IF NOT EXISTS jobs_created ON jobs(created);
    CREATE TABLE IF NOT EXISTS job_log (
      n    INTEGER PRIMARY KEY AUTOINCREMENT,
      job  TEXT NOT NULL,
      at   INTEGER NOT NULL,
      ev   TEXT NOT NULL,
      info TEXT
    );
    CREATE INDEX IF NOT EXISTS job_log_job ON job_log(job, at);
  `);
}

export function botQueries(db) {
  const q = sql => db.prepare(sql);
  return {
    tokAdd: q('INSERT INTO bot_tokens(id, name, hash, created) VALUES (?, ?, ?, ?)'),
    tokList: q('SELECT id, name, created, last, calls, active FROM bot_tokens ORDER BY created'),
    tokAll: q('SELECT id, hash, active FROM bot_tokens WHERE active = 1'),
    tokSeen: q('UPDATE bot_tokens SET last = ?, calls = calls + 1 WHERE id = ?'),
    tokOff: q('UPDATE bot_tokens SET active = 0 WHERE id = ? OR name = ?'),

    jobAdd: q(`INSERT INTO jobs(id, tok, chat, who, name, fmt, opts, src, bytes, state, run_at, created)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`),
    jobGet: q('SELECT * FROM jobs WHERE id = ?'),
    jobOwn: q('SELECT * FROM jobs WHERE id = ? AND tok = ?'),
    jobList: q(`SELECT id, chat, who, name, fmt, state, bytes, rbytes, rname, run_at, created, started, finished, ms, err, summary, sent
                FROM jobs WHERE tok = ? ORDER BY created DESC LIMIT ?`),
    jobListState: q(`SELECT id, chat, who, name, fmt, state, bytes, rbytes, rname, run_at, created, started, finished, ms, err, summary, sent
                     FROM jobs WHERE tok = ? AND state = ? ORDER BY created DESC LIMIT ?`),
    jobDue: q(`SELECT id, name, fmt, opts, bytes, src, created, run_at FROM jobs
               WHERE state = 'queued' AND run_at <= ? ORDER BY run_at LIMIT ?`),
    jobQueue: q(`SELECT id, name, fmt, state, run_at, created, tries FROM jobs
                 WHERE state IN ('queued', 'running') ORDER BY run_at LIMIT ?`),
    jobTake: q(`UPDATE jobs SET state = 'running', started = ?, tries = tries + 1 WHERE id = ? AND state = 'queued'`),
    jobDone: q(`UPDATE jobs SET state = 'done', finished = ?, ms = ?, res = ?, rbytes = ?, rname = ?, summary = ?, b64 = ?, err = NULL WHERE id = ?`),
    jobErr: q(`UPDATE jobs SET state = 'error', finished = ?, err = ? WHERE id = ?`),
    jobBack: q(`UPDATE jobs SET state = 'queued', started = NULL WHERE id = ? AND state = 'running'`),
    jobSent: q('UPDATE jobs SET sent = ? WHERE id = ? AND tok = ?'),
    jobCancel: q(`UPDATE jobs SET state = 'canceled', finished = ? WHERE id = ? AND state IN ('queued', 'running')`),
    jobStuck: q(`SELECT id FROM jobs WHERE state = 'running' AND started < ?`),
    jobPurge: q('DELETE FROM jobs WHERE created < ?'),
    jobDropSrc: q(`UPDATE jobs SET src = '' WHERE state IN ('done', 'error', 'canceled') AND src <> '' AND finished < ?`),

    jlogAdd: q('INSERT INTO job_log(job, at, ev, info) VALUES (?, ?, ?, ?)'),
    jlogOf: q('SELECT at, ev, info FROM job_log WHERE job = ? ORDER BY at, n'),
    jlogPurge: q('DELETE FROM job_log WHERE at < ?'),

    repCount: q(`SELECT state, COUNT(*) n, SUM(bytes) inb, SUM(COALESCE(rbytes, 0)) outb,
                        AVG(ms) avg_ms, MAX(ms) max_ms FROM jobs
                 WHERE created BETWEEN ? AND ? GROUP BY state`),
    repFmt: q(`SELECT fmt, COUNT(*) n FROM jobs WHERE created BETWEEN ? AND ? GROUP BY fmt ORDER BY n DESC`),
    repErr: q(`SELECT err, COUNT(*) n FROM jobs WHERE created BETWEEN ? AND ? AND state = 'error'
               GROUP BY err ORDER BY n DESC LIMIT 10`),
    repDays: q(`SELECT CAST(created / 86400000 AS INTEGER) d, COUNT(*) n, SUM(COALESCE(ms, 0)) ms
                FROM jobs WHERE created BETWEEN ? AND ? GROUP BY d ORDER BY d`),
    repWho: q(`SELECT COALESCE(who, '—') who, COUNT(*) n FROM jobs WHERE created BETWEEN ? AND ?
               GROUP BY who ORDER BY n DESC LIMIT 20`)
  };
}

/* Токен бота: показываем один раз при создании, в базе — только хеш. */
export function botTokenNew(Q, name) {
  const id = token(8), secret = token(24), t = `${id}.${secret}`;
  Q.tokAdd.run(id, String(name || 'bot').slice(0, 64), sha256(t), Date.now());
  return { id, token: t };
}
function botAuth(Q, req) {
  const h = String(req.headers.authorization || '');
  const m = /^Bearer\s+([A-Za-z0-9_.-]{20,200})$/.exec(h.trim()); if (!m) return null;
  const hash = sha256(m[1]), id = m[1].split('.')[0];
  for (const r of Q.tokAll.all()) if (r.id === id && safeEqual(r.hash, hash)) { Q.tokSeen.run(Date.now(), r.id); return r; }
  return null;
}

const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d);
const clampLimit = v => Math.max(1, Math.min(500, num(v, 50)));

/* ------------------------------------------------------------------ маршруты бота */
/* helpers передаёт сервер: { send, fail, json, readBody, log, version } */
export async function botApi(req, res, url, Q, H) {
  const p = url.pathname, m = req.method, now = Date.now();
  if (p === '/api/bot/ping' && m === 'GET') {
    const tok = botAuth(Q, req); if (!tok) return H.fail(res, 401, 'Нужен токен бота');
    const q = Q.jobQueue.all(50);
    return H.send(res, 200, { ok: true, version: H.version, now, queued: q.filter(j => j.state === 'queued').length, running: q.filter(j => j.state === 'running').length });
  }
  const tok = botAuth(Q, req);
  if (!tok) return H.fail(res, 401, 'Нужен токен бота');

  /* поставить задание: файл замера + формат; at — время запуска (unix, сек), after — через N секунд */
  if (p === '/api/bot/jobs' && m === 'POST') {
    const b = await H.json(req, MAX_SRC + 1024);
    const name = String(b.name || 'zamer.dxf').replace(/[\\/\0]/g, '_').slice(0, 120);
    const fmt = FORMATS.includes(String(b.fmt)) ? String(b.fmt) : 'json';
    let src = String(b.dxf || b.src || '');
    if (b.base64 === true) src = Buffer.from(src, 'base64').toString('latin1');   /* бот присылает файл как есть или base64 */
    if (!src.trim()) return H.fail(res, 400, 'Пустой файл замера');
    if (Buffer.byteLength(src, 'latin1') > MAX_SRC) return H.fail(res, 413, 'Файл больше 24 МБ');
    if (!/SECTION|ENTITIES|LINE/i.test(src.slice(0, 4096))) return H.fail(res, 400, 'Это не DXF');
    const at = b.at ? num(b.at, 0) * 1000 : b.after ? now + num(b.after, 0) * 1000 : now;
    const id = token(12);
    Q.jobAdd.run(id, tok.id, b.chat != null ? String(b.chat).slice(0, 64) : null, b.who ? String(b.who).slice(0, 64) : null,
      name, fmt, JSON.stringify(b.opts || {}), src, Buffer.byteLength(src, 'latin1'), Math.max(now, at), now);
    Q.jlogAdd.run(id, now, 'принято', `${name} · ${fmt}${at > now ? ` · по таймеру на ${new Date(at).toISOString()}` : ''}`);
    return H.send(res, 201, { id, state: 'queued', run_at: Math.max(now, at), fmt, name });
  }
  /* история работы с файлами */
  if (p === '/api/bot/jobs' && m === 'GET') {
    const st = url.searchParams.get('state'), lim = clampLimit(url.searchParams.get('limit'));
    const rows = st ? Q.jobListState.all(tok.id, st, lim) : Q.jobList.all(tok.id, lim);
    return H.send(res, 200, { jobs: rows });
  }
  const mj = /^\/api\/bot\/jobs\/([A-Za-z0-9_-]{10,64})(\/result|\/log|\/sent)?$/.exec(p);
  if (mj) {
    const j = Q.jobOwn.get(mj[1], tok.id); if (!j) return H.fail(res, 404, 'Задание не найдено');
    if (mj[2] === '/result') {
      if (m !== 'GET') return H.fail(res, 405, 'Метод не поддерживается');
      if (j.state !== 'done') return H.send(res, 202, { id: j.id, state: j.state, err: j.err || null });
      const body = j.b64 ? Buffer.from(j.res, 'base64') : Buffer.from(j.res, 'utf8');
      const type = { json: 'application/json; charset=utf-8', dxf2d: 'application/dxf', dxf3d: 'application/dxf', obj: 'text/plain; charset=utf-8', svg: 'image/svg+xml', pdf: 'application/pdf', zip: 'application/zip' }[j.fmt];
      return H.send(res, 200, body, type, { 'Content-Disposition': `attachment; filename="${encodeURIComponent(j.rname || (j.id + '.' + j.fmt))}"` });
    }
    if (mj[2] === '/log') return H.send(res, 200, { id: j.id, log: Q.jlogOf.all(j.id) });
    if (mj[2] === '/sent' && m === 'POST') {       /* бот отдал файл в чат — второй раз не слать */
      Q.jobSent.run(now, j.id, tok.id); Q.jlogAdd.run(j.id, now, 'отправлено в чат', j.chat || '');
      return H.send(res, 200, { id: j.id, sent: now });
    }
    if (m === 'GET') return H.send(res, 200, {
      id: j.id, name: j.name, fmt: j.fmt, state: j.state, bytes: j.bytes, rbytes: j.rbytes,
      run_at: j.run_at, created: j.created, started: j.started, finished: j.finished, ms: j.ms,
      err: j.err, summary: j.summary ? JSON.parse(j.summary) : null, ready: j.state === 'done'
    });
    if (m === 'DELETE') { Q.jobCancel.run(now, j.id); Q.jlogAdd.run(j.id, now, 'отменено', 'по запросу бота'); return H.send(res, 200, { id: j.id, state: 'canceled' }); }
    return H.fail(res, 405, 'Метод не поддерживается');
  }
  /* отчёт по работе программы */
  if (p === '/api/bot/report' && m === 'GET') {
    /* без параметров — семь суток до сей секунды: округление до секунд теряло только что созданное задание */
    const to = url.searchParams.get('to') ? num(url.searchParams.get('to'), 0) * 1000 : now;
    const from = url.searchParams.get('from') ? num(url.searchParams.get('from'), 0) * 1000 : now - 7 * 864e5;
    const by = {}; let total = 0, inb = 0, outb = 0, avg = 0, mx = 0;
    for (const r of Q.repCount.all(from, to)) {
      by[r.state] = { n: r.n, in: r.inb || 0, out: r.outb || 0, avg_ms: Math.round(r.avg_ms || 0), max_ms: r.max_ms || 0 };
      total += r.n; inb += r.inb || 0; outb += r.outb || 0;
      if (r.state === 'done') { avg = Math.round(r.avg_ms || 0); mx = r.max_ms || 0; }
    }
    return H.send(res, 200, {
      from, to, total, by, bytes_in: inb, bytes_out: outb, avg_ms: avg, max_ms: mx,
      formats: Q.repFmt.all(from, to), errors: Q.repErr.all(from, to), who: Q.repWho.all(from, to),
      days: Q.repDays.all(from, to).map(d => ({ day: new Date(d.d * 864e5).toISOString().slice(0, 10), n: d.n, ms: d.ms }))
    });
  }
  return H.fail(res, 404, 'Нет такого метода бота');
}

/* ------------------------------------------------------------------ маршруты приложения-обработчика */
/* Приложение замерщика забирает задания и возвращает результат. Работает по обычной сессии
   пользователя — отдельный токен здесь не нужен. */
export async function workerApi(req, res, url, Q, H, user) {
  const p = url.pathname, m = req.method, now = Date.now();
  if (p === '/api/work/next' && m === 'POST') {
    const take = Math.max(1, Math.min(5, num((await H.json(req, 1024)).take, 1)));
    const out = [];
    for (const j of Q.jobDue.all(now, take * 3)) {
      if (out.length >= take) break;
      if (!Q.jobTake.run(now, j.id).changes) continue;              /* задание уже взял другой браузер */
      Q.jlogAdd.run(j.id, now, 'в работе', user.login);
      out.push({ id: j.id, name: j.name, fmt: j.fmt, opts: j.opts ? JSON.parse(j.opts) : {}, dxf: j.src, bytes: j.bytes, created: j.created });
    }
    return H.send(res, 200, { jobs: out, queued: Q.jobQueue.all(200).filter(j => j.state === 'queued').length });
  }
  const mj = /^\/api\/work\/jobs\/([A-Za-z0-9_-]{10,64})\/(result|error|back)$/.exec(p);
  if (mj && m === 'POST') {
    const j = Q.jobGet.get(mj[1]); if (!j) return H.fail(res, 404, 'Задание не найдено');
    if (mj[2] === 'back') { Q.jobBack.run(j.id); Q.jlogAdd.run(j.id, now, 'возвращено в очередь', user.login); return H.send(res, 200, { id: j.id, state: 'queued' }); }
    const b = await H.json(req, MAX_RES + 4096);
    if (mj[2] === 'error') {
      const e = String(b.error || 'ошибка обработки').slice(0, 500);
      Q.jobErr.run(now, e, j.id); Q.jlogAdd.run(j.id, now, 'ошибка', e);
      return H.send(res, 200, { id: j.id, state: 'error' });
    }
    const data = String(b.data || ''); if (!data) return H.fail(res, 400, 'Пустой результат');
    if (data.length > MAX_RES) return H.fail(res, 413, 'Результат слишком большой');
    const rname = String(b.name || `${j.name.replace(/\.dxf$/i, '')}_${j.fmt}`).replace(/[\\/\0]/g, '_').slice(0, 160);
    const sum = b.summary ? JSON.stringify(b.summary).slice(0, 4000) : null;
    const b64 = b.b64 === true ? 1 : 0;
    Q.jobDone.run(now, Math.max(0, now - (j.started || now)), data, b64 ? Math.round(data.length * 3 / 4) : Buffer.byteLength(data, 'utf8'), rname, sum, b64, j.id);
    Q.jlogAdd.run(j.id, now, 'готово', `${rname} · ${Math.round(Buffer.byteLength(data, 'utf8') / 1024)} КБ`);
    return H.send(res, 200, { id: j.id, state: 'done', rname });
  }
  if (p === '/api/work/queue' && m === 'GET') return H.send(res, 200, { jobs: Q.jobQueue.all(clampLimit(url.searchParams.get('limit'))) });
  if (p === '/api/work/history' && m === 'GET') {
    const lim = clampLimit(url.searchParams.get('limit'));
    const rows = Q.tokList.all().flatMap(t => Q.jobList.all(t.id, lim).map(j => ({ ...j, bot: t.name })));
    rows.sort((a, b) => b.created - a.created);
    return H.send(res, 200, { jobs: rows.slice(0, lim) });
  }
  return H.fail(res, 404, 'Нет такого метода обработчика');
}

/* Зависшие задания (браузер закрыли посреди обработки) возвращаются в очередь, старые чистятся. */
export function botHousekeeping(Q, cfg = {}) {
  const stuckMs = cfg.stuckMs || 10 * 60_000, keepDays = cfg.keepDays || 90, srcDays = cfg.srcDays || 7;
  const now = Date.now();
  for (const r of Q.jobStuck.all(now - stuckMs)) { Q.jobBack.run(r.id); Q.jlogAdd.run(r.id, now, 'возвращено в очередь', 'обработчик не ответил'); }
  Q.jobDropSrc.run(now - srcDays * 864e5);        /* исходник больше не нужен — результат уже отдан */
  Q.jobPurge.run(now - keepDays * 864e5);
  Q.jlogPurge.run(now - keepDays * 864e5);
}
