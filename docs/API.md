<!-- © 2026 David Sichynava Все права защищены. -->
# 4meter: VR, API и встраивание в сайт

## VR (Meta Quest 2 и 3, любой шлем с WebXR)

1. Выложите `4meter.html` (или сервер 4meter) по адресу с **https** — WebXR без https не работает.
   Для пробы подойдёт и `http://<адрес-компьютера>:порт`, если открыть его в шлеме по локальной сети: Chrome и
   браузер Quest считают такой адрес доверенным только при https, поэтому надёжнее выпустить сертификат (Caddy
   делает это сам, см. `docs/INSTALL_Contabo.md`).
2. Откройте страницу в браузере шлема, загрузите DXF или проект — и нажмите кнопку **VR** в шапке.
   Кнопка появляется только там, где браузер умеет WebXR.
3. Помещение показывается в натуральную величину: стены с проёмами, ригели, подиумы, короба и коммуникации.
   **Левый стик — идти, правый — поворот рывком на 30°.** Выход — кнопка шлема (меню Quest).

Движок свой, на чистом WebGL: сторонних библиотек нет, всё работает офлайн из одного файла.

## API в браузере

В странице доступен объект `FM4`:

| Метод | Что делает |
|---|---|
| `FM4.version()` | версия приложения |
| `FM4.openDXF([{name, text}, …])` | открыть замер из текста DXF |
| `FM4.load(project)` | открыть проект (объект или строка JSON, как в «Сохранить проект») |
| `FM4.project()` | текущий проект целиком (для сохранения на своём сервере) |
| `FM4.model()` | модель: стены, контуры, проёмы, коммуникации, ригели, метки |
| `FM4.rooms()` | помещения: `{id, name, area, h, closed, poly}` |
| `FM4.comms()` | коммуникации: `{id, type, surface, z, p, wall}` |
| `FM4.solids()` | готовые грани для 3D: `{p:[[x,y,z]…], col, tag}`, миллиметры |
| `FM4.sheets()` | листы A3 как SVG: `{title, group, scale, svg}` |
| `FM4.vrReady()` / `FM4.vr()` | есть ли WebXR / запустить просмотр в шлеме |

## Встраивание в свой сайт

```html
<iframe id="plan" src="https://ваш-адрес/4meter.html" allow="xr-spatial-tracking" style="width:100%;height:80vh;border:0"></iframe>
<script>
  const frame = document.getElementById('plan');
  // вызов метода: {type:'4meter:<метод>', id:<любой>, payload:<аргумент>}
  const call = (method, payload) => new Promise(res => {
    const id = Math.random().toString(36).slice(2);
    const on = e => { if (e.data?.type === '4meter:result' && e.data.id === id) { window.removeEventListener('message', on); res(e.data); } };
    window.addEventListener('message', on);
    frame.contentWindow.postMessage({ type: '4meter:' + method, id, payload }, '*');
  });

  frame.onload = async () => {
    await call('openDXF', [{ name: '01_Кухня.dxf', text: dxfText }]);
    const { result: rooms } = await call('rooms');
    console.log(rooms);            // [{id, name, area, h, closed, poly}, …]
  };
</script>
```

Ответ приходит сообщением `{type:'4meter:result', id, method, result, error}`.
Для VR внутри iframe нужен атрибут `allow="xr-spatial-tracking"`.

## Серверная часть

Сервер 4meter хранит проекты пользователя (таблица `projects`). Готового REST поверх неё пока нет: интеграция
идёт через браузер (методы выше). Если понадобится доступ по токену из чужой системы — скажите, добавлю
отдельные адреса `/api/…` с проверкой прав и журналом обращений.
