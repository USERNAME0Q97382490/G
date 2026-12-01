/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- пути: папки работы
   Три папки: куда выгружать готовое, откуда брать замеры (DXF Leica) и откуда брать мебель.
   Папки выбираются системным окном (File System Access API, Chrome и Edge на компьютере);
   сам браузер не даёт запомнить их между запусками, поэтому имена показываются, а доступ
   к папке запрашивается заново в каждом сеансе — это ограничение браузера, не программы. */
S.paths = { rooms: null, roomsName: '', furn: null, furnName: '' };
const pathsRemember = () => { try { localStorage.setItem('4meter.paths', JSON.stringify({ out: S.dirName || '', rooms: S.paths.roomsName, furn: S.paths.furnName })); } catch (e) { } };
/* забыть одну папку: и выбранную сейчас, и запомненное имя */
const pathsForget = key => { const d = pathsLast(); delete d[key]; try { localStorage.setItem('4meter.paths', JSON.stringify(d)); } catch (e) { } };
const pathsLast = () => { try { return JSON.parse(localStorage.getItem('4meter.paths') || '{}'); } catch (e) { return {}; } };
/* все файлы .dxf в папке (без вложенных) */
async function dirDxf(handle) {
  const out = [];
  for await (const [name, h] of handle.entries()) if (h.kind === 'file' && /\.dxf$/i.test(name)) out.push(await h.getFile());
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
}
async function pickDir(kind) {
  if (!window.showDirectoryPicker) { status('Браузер не умеет выбирать папку: нужен Chrome или Edge на компьютере. Файлы по-прежнему открываются кнопками и перетаскиванием.', true); return null; }
  try { return await window.showDirectoryPicker({ mode: kind === 'out' ? 'readwrite' : 'read', id: '4meter-' + kind }); }
  catch (e) { if (e?.name !== 'AbortError') status('Папка не выбрана: ' + (e?.message || e), true); return null; }
}
function pathsDialog() {
  const last = pathsLast();
  const row = (t, id, now, off) => `<div class="card"><div class="row"><b>${t}</b></div><p class="hint" id="${id}Now">${esc(now)}</p>
    <div class="btns"><button id="${id}Pick">Выбрать папку…</button><button id="${id}Off">${off}</button></div></div>`;
  dialog('Пути: папки работы', `
    ${row('Куда выгружать', 'pOut', S.dirName ? `Сейчас: «${S.dirName}»` : (last.out ? `В прошлый раз: «${last.out}». Сейчас — папка загрузок браузера.` : 'Сейчас файлы идут в папку загрузок браузера.'), 'Сбросить (в загрузки)')}
    ${row('Замеры: откуда открывать DXF', 'pRooms', S.paths.roomsName ? `Сейчас: «${S.paths.roomsName}»` : (last.rooms ? `В прошлый раз: «${last.rooms}».` : 'Не выбрана. Можно открывать кнопкой «Открыть DXF» или перетаскиванием.'), 'Сбросить')}
    ${row('Мебель: откуда брать блоки DXF', 'pFurn', S.paths.furnName ? `Сейчас: «${S.paths.furnName}»` : (last.furn ? `В прошлый раз: «${last.furn}».` : 'Не выбрана. Файлы мебели можно загружать кнопкой в разделе «9 · Мебель».'), 'Сбросить')}
    <p class="hint">Браузер не разрешает запоминать доступ к папкам между запусками: в новом сеансе папку нужно выбрать заново. Имена сохраняются, чтобы было видно, где вы работали.</p>`,
    (d, close) => {
      $('pOutPick').onclick = async () => { const h = await pickDir('out'); if (!h) return; S.dir = h; S.dirName = h.name; $('dirNow').textContent = `Файлы сохраняются в папку «${h.name}». Подпапки помещений создаются сами.`; $('pOutNow').textContent = `Сейчас: «${h.name}»`; pathsRemember(); retranslate(); status(`Папка выгрузки: ${h.name}`); };
      /* сброс каждой папки по отдельности: возврат к пустому значению */
      $('pOutOff').onclick = () => { S.dir = null; S.dirName = ''; $('pOutNow').textContent = 'Сейчас файлы идут в папку загрузок браузера.'; $('dirNow').textContent = 'Сейчас файлы идут в папку загрузок браузера. Выберите папку — PDF, DXF, SVG и архивы будут сохраняться прямо в неё, с подпапками помещений.'; pathsForget('out'); retranslate(); status('Папка выгрузки сброшена: файлы идут в загрузки браузера.'); };
      $('pRoomsOff').onclick = () => { S.paths.rooms = null; S.paths.roomsName = ''; $('pRoomsNow').textContent = 'Не выбрана. Можно открывать кнопкой «Открыть DXF» или перетаскиванием.'; pathsForget('rooms'); retranslate(); status('Папка замеров сброшена.'); };
      $('pFurnOff').onclick = () => { S.paths.furn = null; S.paths.furnName = ''; $('pFurnNow').textContent = 'Не выбрана. Файлы мебели можно загружать кнопкой в разделе «9 · Мебель».'; pathsForget('furn'); retranslate(); status('Папка мебели сброшена.'); };
      $('pRoomsPick').onclick = async () => {
        const h = await pickDir('rooms'); if (!h) return;
        S.paths.rooms = h; S.paths.roomsName = h.name; pathsRemember();
        const fs = await dirDxf(h);
        $('pRoomsNow').textContent = `Сейчас: «${h.name}» · файлов DXF: ${fs.length}`;
        if (!fs.length) return status(`В папке «${h.name}» файлов DXF нет.`, true);
        close(); openDXF(fs);
      };
      $('pFurnPick').onclick = async () => {
        const h = await pickDir('furn'); if (!h) return;
        S.paths.furn = h; S.paths.furnName = h.name; pathsRemember();
        const fs = await dirDxf(h);
        $('pFurnNow').textContent = `Сейчас: «${h.name}» · файлов DXF: ${fs.length}`;
        if (!fs.length) return status(`В папке «${h.name}» файлов DXF нет.`, true);
        close(); await furnImport(fs);
      };
    });
}
$('bPaths').onclick = pathsDialog;
/* Телефон и планшет: у «.dxf» нет известного системе типа, и встроенный браузер (например, внутри
   Telegram) открывает вместо файлов галерею фотографий. Там, где ввод пальцем, убираем ограничение
   по типу — открывается обычный файловый менеджер, и DXF можно взять из любой папки. */
if (matchMedia('(pointer:coarse)').matches) for (const id of ['fDxf', 'fProj', 'fFurn']) $(id)?.removeAttribute('accept');
