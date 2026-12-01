/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- привязка интерфейса */
$('bOpen').onclick = () => $('fDxf').click(); $('fDxf').onchange = e => { openDXF(e.target.files); e.target.value = ''; };
$('bLoad').onclick = () => $('fProj').click(); $('fProj').onchange = async e => { const f = e.target.files[0]; if (f) loadProject(await f.text()); e.target.value = ''; };
$('bSave').onclick = saveProject; $('bDxf').onclick = exportDXF; $('bDxf3').onclick = exportDXF3D; $('bObj').onclick = exportOBJ; $('bPrint').onclick = printSheets; $('bPdf').onclick = exportPDF; $('bZip').onclick = zipSheets;
$('bDemo').onclick = () => { if (S.files.length && S.dirty && !ask('Заменить текущий проект учебным объектом?')) return; load(C.demoFiles().map(f => C.makeFile(f.name, f.text))); $('sObj').value = 'Учебный объект'; status('Учебный объект: 4 DXF с перекосом до 0,5°, разными системами координат и точками связки — собран и выровнен автоматически.'); };
$('bRebuild').onclick = () => { if (!S.files.length) return; rebuild(true); };
$('bTRoom').onclick = () => setThickness('room'); $('bTAll').onclick = () => setThickness('all');
$('bFit').onclick = fit; $('bUndo').onclick = undo; $('bRedo').onclick = redo;
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { setTab(b.dataset.tab); if (b.dataset.tab === 'plan') fit(); });
['vRaw', 'vEnds', 'vDims', 'vLetters', 'vComm', 'vOpen', 'vRound', 'vDimOff'].forEach(id => $(id).addEventListener('input', () => { panels(); inspector(); render(); }));
$('commFilter').oninput = panels;
/* фото объекта: полоска миниатюр на экране, клик — окно по центру с листанием */
S.photos = []; S.pi = 0;
const photoOpen = () => $('photoBox').style.display === 'flex';
function renderStrip() {
  const st = $('pStrip'), n = S.photos.length; st.hidden = !n;
  st.innerHTML = n ? S.photos.map((p, i) => `<img src="${p.url}" data-i="${i}" alt="${esc(p.name)}" title="${esc(p.name)}">`).join('') + `<span class="pcount">${n} фото · клик — открыть</span>` : '';
  st.querySelectorAll('img').forEach(im => im.onclick = () => { S.pi = +im.dataset.i; showPhoto(); });
}
function showPhoto() {
  const n = S.photos.length; if (!n) return closePhoto(); S.pi = (S.pi + n) % n; const ph = S.photos[S.pi];
  $('pImg').src = ph.url; $('pName').textContent = `${S.pi + 1} / ${n} · ${ph.name}`;
  $('photoBox').style.display = 'flex'; $('photoBackdrop').classList.add('on');
}
function closePhoto() { $('photoBox').style.display = 'none'; $('photoBackdrop').classList.remove('on'); }
const stepPhoto = d => { S.pi += d; showPhoto(); };
$('bPhotos').onclick = () => $('fPhotos').click();
$('fPhotos').onchange = async e => { const fs = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })); for (const f of fs) S.photos.push({ name: f.name, url: await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }) }); e.target.value = ''; renderStrip(); status(`Фото загружено: ${fs.length}. Всего ${S.photos.length}. Нажмите миниатюру — откроется окно.`); };
$('bPhotoShow').onclick = () => { if (!S.photos.length) return status('Сначала загрузите фото объекта.', true); photoOpen() ? closePhoto() : showPhoto(); };
['pPrev', 'pPrev2'].forEach(id => $(id).onclick = () => stepPhoto(-1)); ['pNext', 'pNext2'].forEach(id => $(id).onclick = () => stepPhoto(1));
$('pClose').onclick = closePhoto; $('photoBackdrop').onclick = closePhoto;
window.addEventListener('keydown', e => { if (!photoOpen() || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return; if (e.key === 'Escape') closePhoto(); if (e.key === 'PageDown' || e.key === ']' || e.key === 'ArrowRight') stepPhoto(1); if (e.key === 'PageUp' || e.key === '[' || e.key === 'ArrowLeft') stepPhoto(-1); });
/* логотип для листов */
S.logo = ''; S.cover = ''; S.coverOr = 'l';
$('bCover').onclick = () => $('fCover').click(); $('fCover').onchange = e => { const f = e.target.files[0]; e.target.value = ''; loadCoverFile(f); };
$('bCoverDel').onclick = () => { S.cover = ''; $('coverInfo').textContent = 'Не загружена.'; }; $('bReport').onclick = exportReport;
$('bLogo').onclick = () => $('fLogo').click();
$('fLogo').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) return status('Логотип до 2 МБ.', true); const fr = new FileReader(); fr.onload = () => { S.logo = fr.result; $('logoInfo').textContent = 'Загружен: ' + f.name; status('Логотип добавлен на листы (1×1 см, левый нижний угол).'); }; fr.readAsDataURL(f); };
$('bLogoDel').onclick = () => { S.logo = ''; $('logoInfo').textContent = 'Не загружен.'; };
/* виды 3D */
const VIEWS = { iso: [0.7, 0.62], top: [0, Math.PI / 2], side1: [0, 0], side2: [Math.PI / 2, 0] };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { const [y, p] = VIEWS[b.dataset.view]; Object.assign(S.v3, { yaw: y, pitch: p, zoom: 1, px: 0, py: 0 }); document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x === b)); render(); });
document.querySelectorAll('[data-ctab]').forEach(b => b.onclick = () => { S.ctab = b.dataset.ctab; panels(); });
$('mType').innerHTML = typeOptions('Точечный вывод');
$('mSurf').onchange = () => { const v = $('mSurf').value; $('mZ').disabled = v !== 'wall'; };
$('bCommDel').onclick = () => { if (!S.checked.size) return status('Отметьте коммуникации в списке.', true); push(); S.model.removed ||= []; for (const c of S.model.comms) if (S.checked.has(c.id) && c.auto) S.model.removed.push({ type: 'comm', id: c.id }); const n = S.checked.size; S.model.comms = S.model.comms.filter(c => !S.checked.has(c.id)); S.checked.clear(); changed(); status(`Удалено коммуникаций: ${n}.`); };
/* лучи прибора: по умолчанию отброшены, галочка возвращает их в модель и на план */
$('sRays').onchange = e => {
  const on = e.target.checked, n = S.files.reduce((s, f) => s + (f.rays?.length || 0), 0);
  if (!n) return status('Лучей прибора в этих файлах нет.');
  push(); S.files.forEach(f => f.keepRays = on); rebuild(true, true);
  status(on ? `Лучи прибора показаны и пойдут в DXF: ${n}.` : `Лучи прибора отброшены: ${n}. В DXF, на план и в 3D они не идут.`);
};
$('bRawBack').onclick = () => { if (!S.files.some(f => f.off?.length)) return status('Удалённых линий нет.'); push(); S.files.forEach(f => f.off = []); rebuild(true, true); status('Все линии замера возвращены, план перестроен.'); };
['vOver', 'v3Comm'].forEach(id => $(id).addEventListener('input', render));
$('cSupport').onchange = () => S.files.length && rebuild(true);
$('cSeams').onchange = () => S.files.length && rebuild(true);
$('cBeamDrop').onchange = () => S.files.length && rebuild(true);
$('bNewType').onclick = () => { const c = S.model?.comms.find(x => x.id === S.sel?.id); if (c) { inspector(); $('iNewType').click(); return; } const name = $('mType').parentNode; if ($('ntSide')) { $('ntSide').remove(); return; } const d = document.createElement('div'); d.id = 'ntSide'; d.innerHTML = `<div class="row"><input id="ntsName" placeholder="Название вида" maxlength="60" style="flex:1"><input id="ntsCode" placeholder="код" maxlength="4" style="width:52px"></div><div class="btns"><button id="ntsOk" class="primary">Создать</button></div>`; $('customTypes').before(d); $('ntsOk').onclick = () => { const t = addType($('ntsName').value, 'Свои типы', $('ntsCode').value); if (!t) return status('Введите название вида.', true); d.remove(); refreshTypeLists(); $('mType').value = t; codes(); status(`Вид «${t}» создан — выбран для ручного нанесения.`); }; };
refreshTypeLists();
$('commBulkType').innerHTML = typeOptions('Розетка');
$('bCommBulk').onclick = () => { if (!S.checked.size) return status('Отметьте коммуникации в списке.', true); push(); const t = $('commBulkType').value; let n = 0; for (const c of S.model.comms) if (S.checked.has(c.id)) { c.type = t; c.typed = true; n++; } S.checked.clear(); changed(); status(`Тип «${t}» назначен: ${n}.`); };
$('bCommAll').onclick = () => { const vis = S.visibleComms || []; const all = vis.every(id => S.checked.has(id)); vis.forEach(id => all ? S.checked.delete(id) : S.checked.add(id)); panels(); };
$('bCommExt').onclick = () => { if (!S.model) return; const e = Math.max(.1, num('commExt')), m = Math.max(.1, num('commExtM')); push(); S.model.comms.forEach(c => c.ext = c.auto ? e : m); changed(); status(`Выдавливание: авто ${e} мм, ручные ${m} мм.`); };
$('stage').addEventListener('dragover', e => e.preventDefault()); $('stage').addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files]; if (fs.some(f => /\.json$/i.test(f.name))) fs.find(f => /\.json$/i.test(f.name)).text().then(loadProject); else openDXF(fs); });
window.addEventListener('resize', render);
window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
try { $('sDate').value = new Date().toLocaleDateString('ru-RU'); } catch (e) { }
/* вечерний режим: день / вечер / авто (19:00–07:00); выбор запоминается */
function applyTheme() { const m = $('uiTheme').value, h = new Date().getHours(), night = m === 'night' || (m === 'auto' && (h >= 19 || h < 7)); document.body.classList.toggle('night', night); render(); }
try { const t = localStorage.getItem('4meter.theme'); if (t) $('uiTheme').value = t; } catch (e) { }
$('uiTheme').onchange = () => { try { localStorage.setItem('4meter.theme', $('uiTheme').value); } catch (e) { } applyTheme(); };
setInterval(() => { if ($('uiTheme').value === 'auto') applyTheme(); }, 600000);
applyTheme();
writeCfg(); guide(); inspector(); render();

/* папка выгрузки */
$('bDir').onclick = async () => {
  if (!window.showDirectoryPicker) return status('Браузер не умеет выбирать папку (нужен Chrome или Edge на компьютере). Файлы пойдут в загрузки.', true);
  try {
    S.dir = await window.showDirectoryPicker({ mode: 'readwrite', id: '4meter-out' });
    S.dirName = S.dir.name; $('dirNow').textContent = `Файлы сохраняются в папку «${S.dirName}». Подпапки помещений создаются сами.`;
    status(`Папка выгрузки: ${S.dirName}`);
  } catch (e) { if (e?.name !== 'AbortError') status('Папка не выбрана: ' + (e?.message || e), true); }
};
$('bDirOff').onclick = () => { S.dir = null; $('dirNow').textContent = 'Сейчас файлы идут в папку загрузок браузера. Выберите папку — PDF, DXF, SVG и архивы будут сохраняться прямо в неё, с подпапками помещений.'; status('Файлы снова идут в загрузки.'); };

/* телефон: панели выдвигаются поверх плана, клик по чертежу их закрывает */
const mToggle = (cls, on) => { document.body.classList.toggle(cls, on ?? !document.body.classList.contains(cls)); if (document.body.classList.contains(cls)) document.body.classList.remove(cls === 'navL' ? 'navR' : 'navL'); render(); };
const phone = () => matchMedia('(max-width:820px)').matches;
$('mL').onclick = () => mToggle('navL');
$('mR').onclick = () => mToggle('navR');
$('bPanelT').onclick = () => { if (phone()) return mToggle('navL'); document.body.classList.toggle('hideL'); render(); };
$('bPropT').onclick = () => { if (phone()) return mToggle('navR'); document.body.classList.toggle('hideR'); render(); };
/* ширина левой панели: тянуть за правый край; предел сужения — 7 см (≈265 px при 96 dpi) */
const MIN_PANEL = Math.round(7 / 2.54 * 96); let gDrag = null;
const grip = $('sideGrip');
grip.addEventListener('pointerdown', e => { gDrag = { x: e.clientX, w: $('side').getBoundingClientRect().width }; grip.setPointerCapture(e.pointerId); grip.classList.add('drag'); document.body.classList.remove('hideL'); });
grip.addEventListener('pointermove', e => { if (!gDrag) return; const max = Math.min(640, innerWidth * .6); $('side').style.width = Math.max(MIN_PANEL, Math.min(max, gDrag.w + e.clientX - gDrag.x)) + 'px'; render(); });
grip.addEventListener('pointerup', () => { gDrag = null; grip.classList.remove('drag'); render(); });
grip.addEventListener('dblclick', () => { $('side').style.width = ''; render(); });
cv.addEventListener('pointerdown', () => { if (document.body.classList.contains('navL') || document.body.classList.contains('navR')) { document.body.classList.remove('navL', 'navR'); render(); } }, true);

/* кнопка VR появляется только там, где WebXR есть (браузер шлема) */
if (vrPossible()) { $('bVR').hidden = false; $('bVR').onclick = startVR; navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (!ok) $('bVR').title = 'Шлем не найден: откройте страницу в браузере Meta Quest'; }).catch(() => { }); }

/* обработчик заданий телеграм-бота */
if ($('botOn')) { $('botOn').onchange = e => botStart(e.target.checked); $('botRefresh').onclick = botHistory; botPanel(); }
