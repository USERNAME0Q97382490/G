/* © 2026 David Sichynava Все права защищены. */
/* Управление пользователями и базой. Запуск на сервере от пользователя fourmeter:
     node server/cli.mjs init                 — создать базу и пользователей Admin и User (пароли печатаются один раз)
     node server/cli.mjs passwd <логин>       — задать свой пароль (ввод скрыт); --generate — сгенерировать
     node server/cli.mjs add <логин> <admin|user> [имя]
     node server/cli.mjs users                — список
     node server/cli.mjs disable|enable <логин>
     node server/cli.mjs logout <логин|all>   — завершить сессии
     node server/cli.mjs unlock [логин]       — снять блокировку после неудачных входов
     node server/cli.mjs log [N]              — журнал входов
     node server/cli.mjs backup <файл.db>     — горячая копия базы
     node server/cli.mjs bot-token [имя]     — выдать токен телеграм-боту (печатается один раз)
     node server/cli.mjs bot-tokens           — список токенов ботов
     node server/cli.mjs bot-revoke <имя>     — отключить токен
     node server/cli.mjs jobs [N]             — очередь заданий бота
*/
import readline from 'node:readline';
import CFG from './config.mjs';
import { openDb, queries } from './db.mjs';
import { hashPassword, checkPolicy, generatePassword } from './auth.mjs';
import { botTokenNew } from './bot.mjs';

const db = openDb(CFG.dataDir), Q = queries(db);
const [cmd, ...args] = process.argv.slice(2);
const die = m => { console.error('Ошибка: ' + m); process.exit(1); };
const flag = f => args.includes(f);
const pos = args.filter(a => !a.startsWith('--'));
const dt = t => (t ? new Date(t).toLocaleString('ru-RU') : '—');

function askHidden(question) {
  return new Promise(resolve => {
    if (!process.stdin.isTTY) { let d = ''; process.stdin.on('data', c => (d += c)).on('end', () => resolve(d.split(/\r?\n/)[0])); return; }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(question)) rl.output.write(s); };   // ввод не отображается
    rl.question(question, a => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}
async function readNewPassword() {
  if (flag('--generate')) return generatePassword();
  const a = await askHidden('Новый пароль: '), b = process.stdin.isTTY ? await askHidden('Повторите: ') : a;
  if (a !== b) die('пароли не совпадают');
  const e = checkPolicy(a); if (e) die(e);
  return a;
}
async function addUser(login, role, name, pw) {
  if (!/^[A-Za-zА-Яа-яЁё0-9._-]{2,40}$/.test(login)) die('логин: 2–40 букв, цифр, . _ -');
  if (!['admin', 'user'].includes(role)) die('роль: admin или user');
  if (Q.userByLogin.get(login)) die(`пользователь ${login} уже есть`);
  const t = Date.now(); Q.addUser.run(login, name || login, role, await hashPassword(pw), t, t);
}

switch (cmd) {
  case 'init': {
    const made = [];
    for (const [login, role, envKey] of [['Admin', 'admin', 'ADMIN_PASSWORD'], ['User', 'user', 'USER_PASSWORD']]) {
      if (Q.userByLogin.get(login)) { console.log(`${login}: уже существует — пропускаю`); continue; }
      const pw = process.env[envKey] || generatePassword(); const e = checkPolicy(pw); if (e) die(`${envKey}: ${e}`);
      await addUser(login, role, role === 'admin' ? 'Администратор' : 'Пользователь', pw);
      made.push([login, role, process.env[envKey] ? '(из переменной ' + envKey + ')' : pw]);
    }
    if (made.length) {
      console.log('\nСоздано. Сохраните пароли в менеджере паролей — повторно они не показываются:\n');
      for (const [l, r, p] of made) console.log(`  ${l.padEnd(6)} (${r})  ${p}`);
      console.log('\nСменить: 4meter passwd <логин>\n');
    }
    break;
  }
  case 'passwd': {
    const u = Q.userByLogin.get(pos[0] || ''); if (!u) die('нет такого пользователя');
    const pw = await readNewPassword();
    Q.setPass.run(await hashPassword(pw), Date.now(), u.id); Q.sessionDelUser.run(u.id); Q.failClear.run(u.login);
    console.log(`Пароль ${u.login} изменён, все его сессии завершены.` + (flag('--generate') ? `\nНовый пароль: ${pw}` : ''));
    break;
  }
  case 'add': {
    const [login, role, ...name] = pos; if (!login || !role) die('add <логин> <admin|user> [имя]');
    const pw = await readNewPassword();
    await addUser(login, role, name.join(' '), pw);
    console.log(`Создан ${login} (${role}).` + (flag('--generate') ? ` Пароль: ${pw}` : ''));
    break;
  }
  case 'users':
    console.table(Q.users.all().map(u => ({ логин: u.login, роль: u.role, активен: u.active ? 'да' : 'нет', 'пароль изменён': dt(u.pass_changed), 'последний вход': dt(u.last_login) })));
    break;
  case 'disable': case 'enable': {
    const u = Q.userByLogin.get(pos[0] || ''); if (!u) die('нет такого пользователя');
    Q.setActive.run(cmd === 'enable' ? 1 : 0, u.login); if (cmd === 'disable') Q.sessionDelUser.run(u.id);
    console.log(`${u.login}: ${cmd === 'enable' ? 'включён' : 'отключён, сессии завершены'}`);
    break;
  }
  case 'logout': {
    if (pos[0] === 'all') { db.exec('DELETE FROM sessions'); console.log('Все сессии завершены.'); break; }
    const u = Q.userByLogin.get(pos[0] || ''); if (!u) die('нет такого пользователя');
    Q.sessionDelUser.run(u.id); console.log(`Сессии ${u.login} завершены.`);
    break;
  }
  case 'unlock':
    if (pos[0]) Q.failClear.run(pos[0]); else { Q.failClearAll.run(); Q.ipClearAll.run(); }
    console.log('Блокировки сняты.');
    break;
  case 'log':
    console.table(Q.logList.all(+pos[0] || 30).map(r => ({ время: dt(r.ts), логин: r.login, адрес: r.ip, итог: r.ok ? 'успех' : 'отказ', причина: r.reason })));
    break;
  /* Токены телеграм-бота: сам токен печатается один раз, в базе лежит только хеш. */
  case 'bot-token': {
    const name = pos[0] || 'planner_bot';
    const r = botTokenNew(Q, name);
    console.log(`Токен для «${name}» (сохраните, второй раз не покажется):`);
    console.log('  ' + r.token);
    console.log('В боте: FOURMETER_TOKEN=' + r.token);
    break;
  }
  case 'bot-tokens':
    console.table(Q.tokList.all().map(t => ({ имя: t.name, id: t.id, создан: dt(t.created), последний: dt(t.last), запросов: t.calls, активен: t.active ? 'да' : 'нет' })));
    break;
  case 'bot-revoke':
    if (!pos[0]) die('bot-revoke <имя или id>');
    Q.tokOff.run(pos[0], pos[0]); console.log('Токен отключён.');
    break;
  case 'jobs':
    console.table(Q.jobQueue.all(+pos[0] || 30).map(j => ({ задание: j.id, файл: j.name, формат: j.fmt, состояние: j.state, запуск: dt(j.run_at), попыток: j.tries })));
    break;
  case 'backup': {
    if (!pos[0]) die('backup <путь/к/файлу.db>');
    db.prepare('VACUUM INTO ?').run(pos[0]); console.log('Копия базы: ' + pos[0]);
    break;
  }
  default:
    console.log('Команды: init | passwd <логин> [--generate] | add <логин> <admin|user> [имя] | users | disable|enable <логин> | logout <логин|all> | unlock [логин] | log [N] | backup <файл>');
    console.log('Бот: bot-token [имя] | bot-tokens | bot-revoke <имя|id> | jobs [N]');
}
db.close();
