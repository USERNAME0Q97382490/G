'use strict';
/* © 2026 David Sichynava Все права защищены. */
/* Страница входа: отправка логина/пароля на /api/login, галерея примеров. Без внешних библиотек. */
(() => {
  const $ = id => document.getElementById(id);
  const msg = (t, info) => { $('msg').textContent = t || ''; $('msg').className = 'msg' + (info ? ' info' : ''); };

  // уже вошли — сразу в приложение
  fetch('/api/me', { credentials: 'same-origin' }).then(r => { if (r.ok) location.replace('/'); }).catch(() => {});

  $('eye').onclick = () => { const p = $('password'); p.type = p.type === 'password' ? 'text' : 'password'; p.focus(); };
  $('forgot').onclick = e => { e.preventDefault(); msg('Пароль меняет администратор. Обратитесь к нему.', true); };

  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const login = $('login').value.trim(), password = $('password').value;
    if (!login || !password) return msg('Введите логин и пароль.');
    $('btn').disabled = true; $('btn').textContent = 'Проверка…'; msg('');
    try {
      const r = await fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password, remember: $('remember').checked }) });
      if (r.ok) { $('btn').textContent = 'Вход…'; location.replace('/'); return; }
      const d = await r.json().catch(() => ({}));
      msg(d.error || 'Не удалось войти.'); $('password').value = ''; $('password').focus();
    } catch { msg('Нет связи с сервером.'); }
    $('btn').disabled = false; $('btn').textContent = 'Войти';
  });

  /* галерея: стрелки, точки, клавиши ← →, смена каждые 6 с */
  const G = [
    ['01-plan.jpg', 'Обмерочный план'], ['02-dimensions.jpg', 'Размерный план'], ['03-elevation.jpg', 'Развёртка стены с выводами'],
    ['04-comms.jpg', 'Проёмы и коммуникации'], ['05-3d.jpg', '3D-модель помещения'], ['06-3d-top.jpg', '3D · вид сверху']
  ];
  let i = 0, timer = 0;
  const dots = $('gDots'); dots.innerHTML = G.map(() => '<i></i>').join('');
  G.forEach(([f]) => { const im = new Image(); im.src = '/assets/gallery/' + f; });   // предзагрузка
  function show(k) {
    i = (k + G.length) % G.length; const img = $('gImg');
    img.classList.add('fade');
    setTimeout(() => { img.src = '/assets/gallery/' + G[i][0]; img.alt = G[i][1]; $('gCap').textContent = G[i][1]; img.classList.remove('fade'); }, 180);
    [...dots.children].forEach((d, n) => d.classList.toggle('on', n === i));
    clearInterval(timer); timer = setInterval(() => show(i + 1), 6000);
  }
  $('gPrev').onclick = () => show(i - 1); $('gNext').onclick = () => show(i + 1);
  [...dots.children].forEach((d, n) => (d.onclick = () => show(n)));
  document.addEventListener('keydown', e => { if (document.activeElement?.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
  show(0);
  $('login').focus();
})();
