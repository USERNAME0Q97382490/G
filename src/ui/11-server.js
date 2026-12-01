/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- работа с сервером
   Включается, только если приложение открыто с сервера и пользователь вошёл (GET /api/me = 200).
   В офлайн-файле (file://) этот блок ничего не делает. */
const SRV = { on: false, csrf: '', me: null };
(async () => {
  if (!/^https?:$/.test(location.protocol) || !document.querySelector('meta[name="4meter-server"]')) return;   // офлайн-файл и артефакт — без сервера
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!r.ok) return;
    SRV.me = await r.json(); SRV.csrf = SRV.me.csrf; SRV.on = true; mountServer();
  } catch (e) { /* офлайн — работаем без сервера */ }
})();

async function api(method, url, body) {
  const r = await fetch(url, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: body !== undefined ? { 'Content-Type': 'application/json', 'X-CSRF-Token': SRV.csrf } : { 'X-CSRF-Token': SRV.csrf },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (r.status === 401) { status('Сессия завершена — войдите снова.', true); setTimeout(() => location.assign('/login'), 1200); throw new Error('401'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `ошибка ${r.status}`);
  return d;
}

/* простое модальное окно без внешних библиотек */
function dialog(title, html, onReady) {
  document.getElementById('dlg')?.remove();
  const d = document.createElement('div'); d.id = 'dlg';
  d.innerHTML = `<div class="dlg-box" role="dialog" aria-modal="true"><div class="dlg-head"><b>${esc(title)}</b><button class="dlg-x" title="Закрыть">×</button></div><div class="dlg-body">${html}</div></div>`;
  document.body.append(d);
  const close = () => d.remove();
  retranslate();                       // окно строится из кода — переводим его сразу после вставки
  d.querySelector('.dlg-x').onclick = close; d.onclick = e => { if (e.target === d) close(); };
  d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  onReady?.(d, close);
  d.querySelector('input,button')?.focus();
  return close;
}
const fmtDate = t => (t ? new Date(t).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const fmtSize = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(n / 1024)) + ' КБ');

function mountServer() {
  const css = document.createElement('style');
  css.textContent = `#who{display:flex;align-items:center;gap:6px;margin-left:6px;padding-left:10px;border-left:1px solid var(--line)}
#who .u{font-size:12px;color:var(--muted);line-height:1.1;text-align:right}#who .u b{display:block;color:var(--ink);font-size:13px}
#dlg{position:fixed;inset:0;background:#0f1a2699;z-index:50;display:flex;align-items:center;justify-content:center}
.dlg-box{background:#fff;border-radius:10px;min-width:380px;max-width:min(92vw,820px);max-height:86vh;display:flex;flex-direction:column;box-shadow:0 20px 50px #0007}
.dlg-head{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line)}
.dlg-x{min-height:28px;padding:2px 10px}.dlg-body{padding:12px 14px;overflow:auto}.dlg-body table td{vertical-align:middle}`;
  document.head.append(css);
  const who = document.createElement('div'); who.id = 'who';
  who.innerHTML = `<span class="u"><b>${esc(SRV.me.name || SRV.me.login)}</b>${SRV.me.role === 'admin' ? 'администратор' : 'пользователь'}</span>
    <button id="srvSave" title="Сохранить проект на сервере">⬆ На сервер</button><button id="srvOpen" title="Проекты на сервере">⬇ С сервера</button>
    ${SRV.me.role === 'admin' ? '<button id="srvLog" title="Журнал входов">Журнал</button>' : ''}<button id="srvPass">Пароль</button><button id="srvOut">Выход</button>`;
  document.querySelector('header').append(who);
  $('srvSave').onclick = saveToServer; $('srvOpen').onclick = openFromServer; $('srvPass').onclick = changePassword; $('srvOut').onclick = logout;
  if ($('srvLog')) $('srvLog').onclick = showLog;
  status(`Вы вошли как ${SRV.me.login}. Проекты можно хранить на сервере: «⬆ На сервер».`);
}

async function saveToServer() {
  if (!S.files.length) return status('Сначала откройте замер.', true);
  S.projectId ||= 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const name = ($('sName').value || $('sObj').value || baseName()).trim();
  try { await api('PUT', '/api/projects/' + S.projectId, { name, data: projectData() }); S.dirty = false; status(`Проект «${name}» сохранён на сервере.`); }
  catch (e) { if (e.message !== '401') status('Не сохранено: ' + e.message, true); }
}
async function openFromServer() {
  let list; try { list = await api('GET', '/api/projects'); } catch (e) { return e.message !== '401' && status(e.message, true); }
  const admin = SRV.me.role === 'admin';
  dialog('Проекты на сервере', list.length ? `<table><tr><th>Название</th>${admin ? '<th>Владелец</th>' : ''}<th>Изменён</th><th>Размер</th><th></th></tr>${list.map(p => `<tr><td>${esc(p.name)}</td>${admin ? `<td>${esc(p.owner)}</td>` : ''}<td>${fmtDate(p.updated)}</td><td>${fmtSize(p.size)}</td><td style="white-space:nowrap"><button data-open="${esc(p.id)}" class="primary">Открыть</button> <button data-del="${esc(p.id)}">Удалить</button></td></tr>`).join('')}</table>` : '<p class="hint">На сервере пока нет проектов.</p>', (d, close) => {
    d.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => {
      if (S.dirty && !ask('Открыть проект с сервера? Несохранённые правки будут потеряны.')) return;
      try { const p = await api('GET', '/api/projects/' + b.dataset.open); close(); loadProject(p.data); S.projectId = p.id; status(`Открыт проект «${p.name}» с сервера.`); } catch (e) { status(e.message, true); }
    });
    d.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Точно удалить?'; return; }
      try { await api('DELETE', '/api/projects/' + b.dataset.del); b.closest('tr').remove(); if (S.projectId === b.dataset.del) S.projectId = null; status('Проект удалён с сервера.'); } catch (e) { status(e.message, true); }
    });
  });
}
function changePassword() {
  dialog('Смена пароля', `<div class="grid2" style="grid-template-columns:1fr"><label>Текущий пароль<input id="pwCur" type="password" autocomplete="current-password"></label><label>Новый пароль (не короче 10 символов)<input id="pwNew" type="password" autocomplete="new-password"></label><label>Повторите новый<input id="pwNew2" type="password" autocomplete="new-password"></label></div><p id="pwMsg" class="hint"></p><div class="btns"><button id="pwOk" class="primary">Сменить пароль</button></div>`, (d, close) => {
    $('pwOk').onclick = async () => {
      if ($('pwNew').value !== $('pwNew2').value) { $('pwMsg').textContent = 'Новые пароли не совпадают.'; return; }
      try { await api('POST', '/api/password', { current: $('pwCur').value, next: $('pwNew').value }); close(); status('Пароль изменён. На других устройствах выполнен выход.'); }
      catch (e) { $('pwMsg').textContent = e.message; }
    };
  });
}
async function showLog() {
  let rows; try { rows = await api('GET', '/api/admin/log?limit=200'); } catch (e) { return status(e.message, true); }
  dialog('Журнал входов (последние 200)', `<table><tr><th>Время</th><th>Логин</th><th>Адрес</th><th>Итог</th><th>Причина</th></tr>${rows.map(r => `<tr><td>${fmtDate(r.ts)}</td><td>${esc(r.login || '')}</td><td>${esc(r.ip || '')}</td><td class="${r.ok ? 'ok' : 'warn'}">${r.ok ? 'успех' : 'отказ'}</td><td>${esc(r.reason || '')}</td></tr>`).join('')}</table>`);
}
async function logout() {
  if (S.dirty && !ask('Выйти? Несохранённые правки будут потеряны.')) return;
  try { await api('POST', '/api/logout', {}); } catch (e) { /* всё равно уходим */ }
  S.dirty = false; location.assign('/login');
}
