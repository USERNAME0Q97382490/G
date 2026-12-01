/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- картинка первой страницы и отчёт по шаблону
   Отчёт — всегда с надписью «Обмерочный план» / «აზომვითი გეგმა» и очень краткой автоматической сводкой по объекту.
   Размер — A3 портрет. Идёт в PDF (после своей картинки), в печать и отдельным файлом JPG. */
const RFONT = SHEET_FONT;
const MAX_ROWS = 9;

function reportStats() {
  const M = S.model, rooms = roomDirs().map(d => d.l), total = rooms.reduce((s, l) => s + (l.area || 0), 0);
  const hs = rooms.map(l => Math.round(l.h)).filter(h => h > 0);
  const op = M.openings.filter(o => !o.twinOf || o.id < o.twinOf);   // парный проём соседней стены считаем один раз
  const over = M.over || [];
  return {
    rooms, total, hMin: hs.length ? Math.min(...hs) : 0, hMax: hs.length ? Math.max(...hs) : 0,
    doors: op.filter(o => o.kind === 'door' || o.kind === 'passage').length, windows: op.filter(o => o.kind === 'window').length,
    comms: M.comms.length, beams: over.filter(v => v.kind === 'beam' || v.kind === 'contour').length, podiums: over.filter(v => v.kind === 'podium').length
  };
}
const reportSVG = () => withLang(reportSVGraw);
function reportSVGraw() {
  const st = reportStats(), W = 297, H = 420, ink = '#13233a', grey = '#6a7b8f', navy = '#0e2a47';
  const t = (x, y, s, size, w = 400, fill = ink, a = 'start') => `<text x="${x}" y="${y}" font-family="${RFONT}" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="${a}">${esc(s)}</text>`;
  const fmtA = v => v.toFixed(1).replace('.', ',');
  let b = `<rect width="${W}" height="${H}" fill="#fff"/><rect width="${W}" height="66" fill="${navy}"/><rect y="66" width="${W}" height="1.6" fill="#2fb5ff"/>`
    + t(18, 34, LANG === 'ka' ? 'აზომვითი გეგმა' : 'Обмерочный план', 15, 700, '#fff') + t(18, 50, LANG === 'ka' ? 'Обмерочный план' : 'აზომვითი გეგმა', 10.5, 400, '#8fd3ff');
  if (S.logo) b += `<rect x="251" y="15" width="30" height="30" rx="3" fill="#fff"/><image href="${S.logo}" x="253" y="17" width="26" height="26" preserveAspectRatio="xMidYMid meet"/>`;
  // реквизиты объекта
  const info = [['Объект', $('sObj').value || '—', 18, 78], ['Ответственный', $('sCli').value || '—', 18, 96], ['Замерил', $('sBy').value || '—', 158, 78], ['Дата', $('sDate').value || '—', 158, 96]];
  for (const [ru, v, x, y] of info) b += t(x, y, tr(ru), 3.4, 400, grey) + t(x, y + 6.5, v.length > 34 ? v.slice(0, 33) + '…' : v, 5.4, 700);
  // плитки
  const tiles = [[String(st.rooms.length), 'Помещений'], [fmtA(st.total) + ' м²', 'Общая площадь'], [st.hMin === st.hMax ? st.hMin + ' мм' : st.hMin + '–' + st.hMax + ' мм', 'Высота потолков']];
  tiles.forEach(([v, ru], i) => { const x = 18 + i * 90, y = 118;
    b += `<rect x="${x}" y="${y}" width="81" height="26" rx="2.5" fill="#eef3f9"/><rect x="${x}" y="${y}" width="1.6" height="26" fill="#1f6feb"/>` + t(x + 6, y + 12, tr(v), 9, 700, navy) + t(x + 6, y + 20.5, tr(ru), 3.8, 600, ink); });
  // мини-план объекта
  const bx = [18, 154, 279, 322], bb = planBounds(), pad = 8, bw = Math.max(1, bb[2] - bb[0]), bh = Math.max(1, bb[3] - bb[1]);
  const sc = Math.ceil(Math.max(bw / (bx[2] - bx[0] - 2 * pad), bh / (bx[3] - bx[1] - 2 * pad)) * 1.0), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, mx = (bx[0] + bx[2]) / 2, my = (bx[1] + bx[3]) / 2;
  const P = svgPainter(p => [mx + (p[0] - cx) / sc, my - (p[1] - cy) / sc], .21, sc);
  drawPlan(P, { dims: false, letters: false, openLabels: false, comms: false, noOverText: true, fs: 9 });
  b += `<rect x="${bx[0]}" y="${bx[1]}" width="${bx[2] - bx[0]}" height="${bx[3] - bx[1]}" fill="#fafcfe" stroke="#d9e1ea" stroke-width=".4"/><clipPath id="rcl"><rect x="${bx[0]}" y="${bx[1]}" width="${bx[2] - bx[0]}" height="${bx[3] - bx[1]}"/></clipPath><g clip-path="url(#rcl)">${P.out.join('')}</g>` + t(bx[2] - 2, bx[3] - 2, '1:' + sc, 3, 400, grey, 'end');
  // таблица помещений
  const y0 = 336; b += t(18, y0, '№', 3.2, 600, grey) + t(30, y0, tr('Помещение'), 3.4, 600, grey) + t(228, y0, tr('Площадь'), 3.4, 600, grey, 'end') + t(279, y0, tr('Высота'), 3.4, 600, grey, 'end') + `<rect x="18" y="${y0 + 1.6}" width="261" height=".35" fill="${ink}"/>`;
  const rows = st.rooms.slice(0, MAX_ROWS);
  rows.forEach((l, i) => { const y = y0 + 8 + i * 6.4, nm = l.name.length > 44 ? l.name.slice(0, 43) + '…' : l.name;
    b += t(18, y, String(i + 1), 4, 400, grey) + t(30, y, tr(nm), 4.2, 600) + t(228, y, (l.areaEst ? '≈ ' : '') + fmtA(l.area || 0) + ' ' + tr('м²'), 4.2, 400, ink, 'end') + t(279, y, Math.round(l.h) + ' ' + tr('мм'), 4.2, 400, ink, 'end'); });
  if (st.rooms.length > MAX_ROWS) b += t(30, y0 + 8 + MAX_ROWS * 6.4, `… ${tr('и ещё')} ${st.rooms.length - MAX_ROWS}`, 4, 400, grey);
  b += t(18, 411, `${tr('Размеры в мм')} · ${tr('по внутренней отделке')} · ${tr('автоматический отчёт')}`, 2.8, 400, grey);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm">${b}</svg>`;
}
async function exportReport() {
  if (!S.model) return status('Сначала откройте замер.', true);
  try { const [w, h] = pagePx('p'); download(baseName() + '_отчёт.jpg', new Blob([await svgToJpeg(reportSVG(), w, h)], { type: 'image/jpeg' }), 'image/jpeg'); status('Картинка-отчёт сохранена (A3, 150 dpi).'); }
  catch (e) { status('Отчёт не собран: ' + e.message, true); }
}
/* картинка первой страницы PDF: сжимаем до размера страницы A3 и запоминаем в проекте */
function loadCoverFile(f) {
  if (!f) return; if (f.size > 25e6) return status('Картинка до 25 МБ.', true);
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    const or = img.naturalWidth >= img.naturalHeight ? 'l' : 'p', [pw, ph] = pagePx(or), k = Math.min(1, pw / img.naturalWidth, ph / img.naturalHeight);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    S.cover = c.toDataURL('image/jpeg', .9); S.coverOr = or; S.dirty = true;
    $('coverInfo').textContent = `${f.name} · ${img.naturalWidth}×${img.naturalHeight} · страница ${or === 'p' ? 'вертикальная' : 'горизонтальная'}`; status('Картинка первой страницы загружена.');
  };
  img.onerror = () => { URL.revokeObjectURL(url); status('Не удалось прочитать картинку (нужен JPG, PNG или WebP).', true); };
  img.src = url;
}
/* страница обложки: картинка вписана в A3 (белые поля), ориентация — по картинке */
function coverJpeg() {
  return new Promise((resolve, reject) => {
    const or = S.coverOr || 'l', [pw, ph] = pagePx(or), img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pw, ph);
      const k = Math.min(pw / img.naturalWidth, ph / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; g.drawImage(img, (pw - w) / 2, (ph - h) / 2, w, h);
      c.toBlob(b => b ? b.arrayBuffer().then(a => resolve({ jpeg: new Uint8Array(a), w: pw, h: ph, or }), reject) : reject(new Error('растр обложки')), 'image/jpeg', .9);
    };
    img.onerror = () => reject(new Error('обложка не читается')); img.src = S.cover;
  });
}
/* ---------------- панель «Номера и названия папок» */
function dirsPanel() {
  const box = $('dirs'); if (!box) return;
  if (!S.model) { box.innerHTML = '<div class="hint">После построения плана здесь появятся помещения.</div>'; return; }
  const d = roomDirs();
  box.innerHTML = `<div class="row"><b style="width:46px">№</b><b style="flex:1">Название папки</b></div>` + d.map(x => `<div class="row"><input data-dn="${x.l.id}" value="${esc(x.no)}" style="width:46px" title="Номер папки (можно пустой)"><input data-dm="${x.l.id}" value="${esc(x.l.name)}" style="flex:1" title="Название помещения — попадёт в PDF и имя папки"></div>`).join('')
    + `<div class="hint">Структура архива: ${esc(baseName())}.pdf → папка «${GENERAL}» → ${d.slice(0, 3).map(x => esc(x.folder)).join(', ')}${d.length > 3 ? '…' : ''}</div>`;
  box.querySelectorAll('input[data-dn]').forEach(i => i.onchange = () => { const l = Lp(i.dataset.dn); if (!l) return; push(); l.dirNo = i.value.trim(); changed(); });
  box.querySelectorAll('input[data-dm]').forEach(i => i.onchange = () => { const l = Lp(i.dataset.dm); if (!l) return; const v = i.value.trim(); if (!v) return dirsPanel(); push(); l.name = v; changed(); });
}
