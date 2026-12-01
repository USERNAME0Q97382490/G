/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- PDF (без библиотек)
   Каждый лист A3 (альбомный или портретный — по форме помещения) растрируется (по умолчанию 200 dpi, JPEG) и кладётся страницей PDF.
   Закладки: «Титул» (картинка и отчёт), «Общие листы» и папка на каждое помещение «NN_Название», внутри — листы по порядку:
   план 2D … 3D изометрия. Выгрузка — ZIP: <объект>/<объект>.pdf, затем <объект>/Общие листы/, затем <объект>/NN_Название/ */
const pdfDpi = () => Math.max(100, Math.min(300, +($('sDpi')?.value) || 200));
function svgToJpeg(svg, w, h) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${w}" height="${h}"`)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      c.toBlob(b => b ? b.arrayBuffer().then(a => resolve(new Uint8Array(a)), reject) : reject(new Error('растр')), 'image/jpeg', 0.88);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('лист не растрируется')); };
    img.src = url;
  });
}
/* строка PDF в UTF-16BE (кириллица в закладках) */
const pdfText = s => '<FEFF' + [...String(s)].map(ch => { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; return ((0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 1023)).toString(16)).toUpperCase(); } return c.toString(16).padStart(4, '0').toUpperCase(); }).join('') + '>';
function buildPdf(pages, docTitle) {   // pages: [{jpeg, w, h, title, group}]
  const enc = new TextEncoder(), chunks = [], offs = []; let pos = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); pos += b.length; };
  const nPage = pages.length, A3 = [1190.55, 841.89], box = p => (p.or === 'p' ? [A3[1], A3[0]] : A3);   // A3, пункты; страница — альбом или портрет
  const pageId = i => 4 + i * 3, contId = i => 5 + i * 3, imgId = i => 6 + i * 3;
  // закладки: группы в порядке появления
  const groups = []; pages.forEach((p, i) => { let g = groups.find(x => x.name === p.group); if (!g) groups.push(g = { name: p.group, pages: [] }); g.pages.push(i); });
  let next = 4 + nPage * 3; const gIds = groups.map(() => next++), itemIds = pages.map(() => next++), infoId = next++;
  const obj = (id, body) => { offs[id] = pos; put(`${id} 0 obj\n`); if (typeof body === 'string') put(body); else body(); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, `<< /Type /Catalog /Pages 2 0 R /Outlines 3 0 R /PageMode /UseOutlines >>`);
  obj(2, `<< /Type /Pages /Count ${nPage} /Kids [${pages.map((_, i) => pageId(i) + ' 0 R').join(' ')}] >>`);
  obj(3, `<< /Type /Outlines /First ${gIds[0]} 0 R /Last ${gIds[gIds.length - 1]} 0 R /Count ${groups.length} >>`);
  pages.forEach((p, i) => {
    const [PW, PH] = box(p);
    obj(pageId(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${imgId(i)} 0 R >> >> /Contents ${contId(i)} 0 R >>`);
    const cs = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
    obj(contId(i), `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    obj(imgId(i), () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); put(p.jpeg); put('\nendstream'); });
  });
  groups.forEach((g, k) => {
    const kids = g.pages.map(i => itemIds[i]);
    obj(gIds[k], `<< /Title ${pdfText(g.name)} /Parent 3 0 R${k ? ` /Prev ${gIds[k - 1]} 0 R` : ''}${k < groups.length - 1 ? ` /Next ${gIds[k + 1]} 0 R` : ''} /First ${kids[0]} 0 R /Last ${kids[kids.length - 1]} 0 R /Count ${kids.length} /Dest [${pageId(g.pages[0])} 0 R /Fit] >>`);
    g.pages.forEach((i, n) => obj(itemIds[i], `<< /Title ${pdfText(`${String(n + 1).padStart(2, '0')}. ${pages[i].title}`)} /Parent ${gIds[k]} 0 R${n ? ` /Prev ${itemIds[g.pages[n - 1]]} 0 R` : ''}${n < kids.length - 1 ? ` /Next ${itemIds[g.pages[n + 1]]} 0 R` : ''} /Dest [${pageId(i)} 0 R /Fit] >>`));
  });
  obj(infoId, `<< /Title ${pdfText(docTitle)} /Producer ${pdfText('4meter')} >>`);
  const xref = pos, total = infoId + 1;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) put(String(offs[id]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(pos); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
let pdfBusy = false;
const pagePx = or => { const L = Math.round(420 / 25.4 * pdfDpi()), Sh = Math.round(297 / 25.4 * pdfDpi()); return or === 'p' ? [Sh, L] : [L, Sh]; };   // A3 в пикселях
async function exportPDF() {
  if (!S.model) return status('Сначала откройте замер.', true);
  if (pdfBusy) return; pdfBusy = true; $('bPdf').disabled = true;
  try {
    status('PDF: готовлю листы…'); await new Promise(r => setTimeout(r, 20));
    const root = withLang(() => safeName(baseName())), titleGrp = withLang(() => tr('Титул'));
    const built = withLang(() => { const list = sheetList(); return { list, svgs: list.map((x, i) => sheetSVG(x, i, list.length)), rep: reportOn() ? reportSVG() : '', gen: tr(GENERAL), cov: tr('Обложка'), rpt: tr('Отчёт'), plan: tr('Обмерочный план'), docTitle: tr($('sName').value || 'Обмерочный план') }; });
    const { list, svgs } = built, N = list.length, pages = [], files = [], n = {}, G = built.gen;
    if (coverOn()) {   // 1) своя картинка первой страницей
      const c = await coverJpeg(); pages.push({ jpeg: c.jpeg, w: c.w, h: c.h, or: c.or, title: built.cov, group: titleGrp });
      files.push({ path: `${root}/${G}/00_${built.cov}.jpg`, data: c.jpeg });
    }
    if (reportOn()) {  // 2) картинка-отчёт по шаблону
      const [w, h] = pagePx('p'), jpeg = await svgToJpeg(built.rep, w, h);
      pages.push({ jpeg, w, h, or: 'p', title: built.rpt + ' · ' + built.plan, group: titleGrp });
      files.push({ path: `${root}/${G}/00_${built.rpt}.jpg`, data: jpeg });
    }
    for (let i = 0; i < N; i++) {
      status(`PDF: лист ${i + 1} из ${N} — ${list[i].title}`);
      const [w, h] = pagePx(list[i].or), jpeg = await svgToJpeg(svgs[i], w, h);
      pages.push({ jpeg, w, h, or: list[i].or, title: withLang(() => tr(list[i].title)), group: list[i].group });
      n[list[i].group] = (n[list[i].group] || 0) + 1;
      files.push({ path: `${root}/${list[i].group}/${String(n[list[i].group]).padStart(2, '0')}_${withLang(() => fileSafe(tr(list[i].title)))}.jpg`, data: jpeg });
    }
    const pdf = buildPdf(pages, built.docTitle + ' — ' + root);
    files.unshift({ path: `${root}/${root}.pdf`, data: pdf });   // порядок в архиве: PDF → Общие листы → папки помещений
    downloadSet(files, root + '_PDF.zip');
    status(`PDF: ${pages.length} стр. В архиве: общий PDF (закладки по помещениям), папка «${G}» и папки помещений по номерам.`);
  } catch (e) { status('PDF не собран: ' + e.message, true); }
  finally { pdfBusy = false; $('bPdf').disabled = false; }
}
