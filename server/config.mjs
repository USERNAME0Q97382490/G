/* © 2026 David Sichynava Все права защищены. */
/* Настройки сервера. Всё задаётся переменными окружения (файл /etc/4meter.env на сервере). */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d);

export default Object.freeze({
  root,
  host: env.HOST || '127.0.0.1',            // слушаем только локально — наружу выпускает Caddy (HTTPS)
  port: num(env.PORT, 8080),
  publicDir: path.join(root, 'public'),
  dataDir: env.DATA_DIR || path.join(root, 'data'),
  trustProxy: env.TRUST_PROXY !== '0',      // доверять X-Forwarded-For только от 127.0.0.1 (Caddy)
  cookieSecure: env.COOKIE_SECURE !== '0',  // 0 — только для локальной отладки по http
  origin: env.PUBLIC_ORIGIN || '',          // https://plan.example.com — сверка заголовка Origin
  maxProjectMB: num(env.MAX_PROJECT_MB, 64),
  session: {
    shortHours: num(env.SESSION_HOURS, 12),     // без «Запомнить меня»
    longDays: num(env.SESSION_REMEMBER_DAYS, 14),
    idleMinutes: num(env.SESSION_IDLE_MIN, 120),
    idleRememberHours: num(env.SESSION_IDLE_REMEMBER_H, 72)
  },
  limits: {
    ipFails: 10, ipWindowMin: 15, ipBlockMin: 15,  // с одного адреса
    loginFails: 5, loginLockMaxMin: 60,            // на один логин: 1, 2, 4 … 60 мин
    apiPerMin: 600                                  // общий предел запросов с адреса
  }
});
