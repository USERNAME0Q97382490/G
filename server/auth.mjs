/* © 2026 David Sichynava Все права защищены. */
/* Пароли, сессии, ограничение попыток входа. Только node:crypto. */
import crypto from 'node:crypto';

/* ---------------- пароли: scrypt (N=2^17, r=8, p=1 — рекомендация OWASP), соль 16 байт */
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, KEYLEN = 64;
let running = 0; const waiting = [];                     // не больше 2 вычислений одновременно — ограничение памяти
async function slot(fn) {
  if (running >= 2) await new Promise(r => waiting.push(r));
  running++;
  try { return await fn(); } finally { running--; waiting.shift()?.(); }
}
const scrypt = (pw, salt, o) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, KEYLEN, o, (e, k) => (e ? rej(e) : res(k))));

export const PASS_MIN = 10, PASS_MAX = 256;
export function checkPolicy(pw) {
  if (typeof pw !== 'string') return 'пароль не задан';
  if (pw.length < PASS_MIN) return `пароль короче ${PASS_MIN} символов`;
  if (pw.length > PASS_MAX) return `пароль длиннее ${PASS_MAX} символов`;
  if (/^(.)\1+$/.test(pw)) return 'пароль из одного повторяющегося символа';
  return null;
}
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await slot(() => scrypt(pw.normalize('NFC'), salt, SCRYPT));
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}
export async function verifyPassword(pw, stored) {
  const [alg, N, r, p, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || typeof pw !== 'string' || pw.length > PASS_MAX) return false;
  const want = Buffer.from(hash, 'base64');
  const got = await slot(() => scrypt(pw.normalize('NFC'), Buffer.from(salt, 'base64'), { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem }));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
/* хэш-приманка: при несуществующем логине тратим столько же времени, сколько при настоящем */
let DUMMY = null;
export async function dummyVerify(pw) { DUMMY ||= await hashPassword(crypto.randomBytes(12).toString('hex')); await verifyPassword(String(pw || '').slice(0, PASS_MAX), DUMMY); }

/* ---------------- случайные значения */
export const token = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
/* читаемый стойкий пароль: 20 символов без похожих (0/O, 1/l) — около 115 бит */
export function generatePassword(len = 20) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_!@#%+=';
  let s = ''; for (let i = 0; i < len; i++) s += A[crypto.randomInt(A.length)];
  return s;
}

/* ---------------- ограничение попыток входа (хранится в базе — переживает перезапуск) */
export function makeLimiter(Q, L) {
  const MIN = 60_000;
  return {
    /* до проверки пароля: заблокирован ли адрес или логин; возвращает секунды ожидания или 0 */
    blocked(ip, login, now = Date.now()) {
      const a = Q.ipGet.get(ip), b = Q.failGet.get(login);
      const until = Math.max(a?.blocked_until || 0, b?.locked_until || 0);
      return until > now ? Math.ceil((until - now) / 1000) : 0;
    },
    fail(ip, login, now = Date.now()) {
      const a = Q.ipGet.get(ip);
      let count = 1, first = now;
      if (a && now - a.first < L.ipWindowMin * MIN) { count = a.count + 1; first = a.first; }
      Q.ipSet.run(ip, count, first, count >= L.ipFails ? now + L.ipBlockMin * MIN : 0);
      const b = Q.failGet.get(login), n = (b?.count || 0) + 1;
      const lock = n >= L.loginFails ? now + Math.min(L.loginLockMaxMin, 2 ** (n - L.loginFails)) * MIN : 0;
      Q.failSet.run(login, n, lock, now);
    },
    success(ip, login) { Q.ipClear.run(ip); Q.failClear.run(login); }
  };
}

/* общий предел частоты запросов (в памяти): окно 60 с на адрес */
export function makeRate(perMin) {
  const m = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of m) if (t - v.t > 60_000) m.delete(k); }, 60_000).unref();
  return ip => { const t = Date.now(), v = m.get(ip); if (!v || t - v.t > 60_000) { m.set(ip, { t, n: 1 }); return true; } return ++v.n <= perMin; };
}
