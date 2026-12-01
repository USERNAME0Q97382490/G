/* © 2026 David Sichynava Все права защищены. */
/* База SQLite (встроенный модуль node:sqlite — без сторонних пакетов).
   Все запросы — подготовленные выражения с параметрами: SQL-инъекция невозможна по построению. */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

import { botSchema, botQueries } from './bot.mjs';
const SCHEMA_VERSION = 2;

export function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  // совместимость: база версий 11.x называлась obmer.db — если она есть, а новой нет, продолжаем с ней
  let file = path.join(dataDir, '4meter.db');
  const legacy = path.join(dataDir, 'obmer.db');
  if (!fs.existsSync(file) && fs.existsSync(legacy)) file = legacy;
  const db = new DatabaseSync(file);
  try { fs.chmodSync(file, 0o600); } catch { /* Windows */ }
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (
      id           INTEGER PRIMARY KEY,
      login        TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(login) BETWEEN 2 AND 40),
      name         TEXT NOT NULL DEFAULT '',
      role         TEXT NOT NULL CHECK (role IN ('admin', 'user')),
      pass         TEXT NOT NULL,
      active       INTEGER NOT NULL DEFAULT 1,
      created      INTEGER NOT NULL,
      pass_changed INTEGER NOT NULL,
      last_login   INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id        TEXT PRIMARY KEY,               -- SHA-256 от токена; сам токен хранится только в cookie
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf      TEXT NOT NULL,
      created   INTEGER NOT NULL,
      seen      INTEGER NOT NULL,
      expires   INTEGER NOT NULL,
      idle_ms   INTEGER NOT NULL,
      ip        TEXT, ua TEXT
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS login_fail (    -- по логину, в том числе несуществующему: перебор не выдаёт, есть ли пользователь
      login TEXT PRIMARY KEY COLLATE NOCASE, count INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ip_fail (
      ip TEXT PRIMARY KEY, count INTEGER NOT NULL, first INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS login_log (
      id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, login TEXT, ip TEXT, ok INTEGER NOT NULL, reason TEXT
    );
    CREATE INDEX IF NOT EXISTS login_log_ts ON login_log(ts);
    CREATE TABLE IF NOT EXISTS projects (
      id      TEXT PRIMARY KEY CHECK (length(id) BETWEEN 6 AND 64),
      owner   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name    TEXT NOT NULL,
      data    TEXT NOT NULL,
      size    INTEGER NOT NULL,
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner, updated);
  `);
  botSchema(db);                                   /* таблицы интеграции с телеграм-ботом */
  db.prepare('INSERT OR REPLACE INTO meta(k, v) VALUES (?, ?)').run('schema', String(SCHEMA_VERSION));
  return db;
}

/* Набор подготовленных запросов — единственный способ обращения к базе из сервера. */
export function queries(db) {
  const q = sql => db.prepare(sql);
  return {
    ...botQueries(db),
    userByLogin: q('SELECT * FROM users WHERE login = ?'),
    userById: q('SELECT id, login, name, role, active FROM users WHERE id = ?'),
    users: q('SELECT id, login, name, role, active, created, pass_changed, last_login FROM users ORDER BY id'),
    addUser: q('INSERT INTO users(login, name, role, pass, created, pass_changed) VALUES (?, ?, ?, ?, ?, ?)'),
    setPass: q('UPDATE users SET pass = ?, pass_changed = ? WHERE id = ?'),
    setActive: q('UPDATE users SET active = ? WHERE login = ?'),
    touchLogin: q('UPDATE users SET last_login = ? WHERE id = ?'),

    sessionGet: q(`SELECT s.*, u.login, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
                   WHERE s.id = ? AND u.active = 1`),
    sessionAdd: q('INSERT INTO sessions(id, user_id, csrf, created, seen, expires, idle_ms, ip, ua) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    sessionSeen: q('UPDATE sessions SET seen = ? WHERE id = ?'),
    sessionDel: q('DELETE FROM sessions WHERE id = ?'),
    sessionDelUser: q('DELETE FROM sessions WHERE user_id = ?'),
    sessionDelUserExcept: q('DELETE FROM sessions WHERE user_id = ? AND id <> ?'),
    sessionPurge: q('DELETE FROM sessions WHERE expires < ? OR seen + idle_ms < ?'),

    failGet: q('SELECT * FROM login_fail WHERE login = ?'),
    failSet: q(`INSERT INTO login_fail(login, count, locked_until, last) VALUES (?, ?, ?, ?)
                ON CONFLICT(login) DO UPDATE SET count = excluded.count, locked_until = excluded.locked_until, last = excluded.last`),
    failClear: q('DELETE FROM login_fail WHERE login = ?'),
    failClearAll: q('DELETE FROM login_fail'),
    ipGet: q('SELECT * FROM ip_fail WHERE ip = ?'),
    ipSet: q(`INSERT INTO ip_fail(ip, count, first, blocked_until) VALUES (?, ?, ?, ?)
              ON CONFLICT(ip) DO UPDATE SET count = excluded.count, first = excluded.first, blocked_until = excluded.blocked_until`),
    ipClear: q('DELETE FROM ip_fail WHERE ip = ?'),
    ipClearAll: q('DELETE FROM ip_fail'),
    logAdd: q('INSERT INTO login_log(ts, login, ip, ok, reason) VALUES (?, ?, ?, ?, ?)'),
    logList: q('SELECT ts, login, ip, ok, reason FROM login_log ORDER BY id DESC LIMIT ?'),
    logPurge: q('DELETE FROM login_log WHERE ts < ?'),

    projList: q('SELECT id, name, size, updated FROM projects WHERE owner = ? ORDER BY updated DESC'),
    projListAll: q(`SELECT p.id, p.name, p.size, p.updated, u.login AS owner FROM projects p JOIN users u ON u.id = p.owner
                    ORDER BY p.updated DESC`),
    projMeta: q('SELECT id, owner FROM projects WHERE id = ?'),
    projGet: q('SELECT id, owner, name, data, updated FROM projects WHERE id = ?'),
    projPut: q(`INSERT INTO projects(id, owner, name, data, size, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, size = excluded.size, updated = excluded.updated`),
    projDel: q('DELETE FROM projects WHERE id = ?')
  };
}
