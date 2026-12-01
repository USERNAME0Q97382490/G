/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- панели */
function panels() {
  const M = S.model;
  $('files').innerHTML = S.files.length ? S.files.map((f, i) => `<div class="card"><div class="row"><b>${i + 1}.</b><input data-fl="${i}" value="${esc(C.roomBase(f))}" title="Основное название: подставляется в помещение, в папки и листы PDF вместо имени файла" style="flex:1"></div><div class="hint">файл: ${esc(f.name)}.dxf${f.title ? ' · надпись в файле: «' + esc(f.title) + '»' : ''}</div><div class="hint">${f.raw.length} линий · точек ${f.pts.length} (связка ${new Set(f.ties).size}) · H ≈ ${Math.round(f.ceil - f.floor)} мм</div>${f.rays?.length ? `<div class="hint">лучей прибора («паутина» от станции): ${f.rays.length} — ${f.keepRays ? 'показаны' : 'скрыты, в DXF не идут'}</div>` : ''}<div class="${f.placed && !f.tieWeak ? 'ok' : 'warn'}" style="font-size:12px">${f.placed && !f.tieWeak ? '' : '⚠ '}${esc(f.info)}</div>${!f.placed || f.manual || f.tieWeak ? `<div class="row"><span>Поворот°, X, Y</span></div><div class="btns"><input type="number" step="0.1" data-f="${i}" data-k="ang" value="${(f.xf.ang * 180 / Math.PI).toFixed(1)}" style="width:62px"><input type="number" data-f="${i}" data-k="dx" value="${Math.round(f.xf.dx)}" style="width:76px"><input type="number" data-f="${i}" data-k="dy" value="${Math.round(f.xf.dy)}" style="width:76px"></div>` : ''}</div>`).join('') : 'Откройте DXF всех помещений объекта.';
  $('files').querySelectorAll('input[data-fl]').forEach(inp => inp.onchange = () => renameFile(+inp.dataset.fl, inp.value));
  dirsPanel();
  $('files').querySelectorAll('input[data-f]').forEach(inp => inp.onchange = () => { const f = S.files[+inp.dataset.f], v = +inp.value || 0; if (inp.dataset.k === 'ang') f.xf.ang = v * Math.PI / 180; else f.xf[inp.dataset.k] = v; f.manual = true; f.placed = true; f.info = 'положение задано вручную'; rebuild(); });
  furnPanel();
  $('rep').innerHTML = M ? M.report.map(r => `<div class="${r.w ? 'warn' : ''}">${r.w ? '⚠ ' : '✓ '}${esc(r.t)}</div>`).join('') : '';
  // коммуникации
  const comms = M?.comms || [], q = $('commFilter').value.trim().toLowerCase();
  $('commCount').textContent = comms.length;
  const where = c => { if (c.surface === 'wall') { const w = W(c.wall); return w ? `${roomNo(loopOf(w)) || '—'}:${wallName(w)}` : '—'; } const l = Lp(c.loop); return l ? `${roomNo(l)}:${c.surface === 'floor' ? 'пол' : 'потолок'}` : '—'; };
  const tab = S.ctab || 'auto';
  document.querySelectorAll('[data-ctab]').forEach(b => { b.classList.toggle('on', b.dataset.ctab === tab); b.textContent = { auto: 'Авто', manual: 'Ручные', all: 'Все' }[b.dataset.ctab] + ' ' + comms.filter(c => b.dataset.ctab === 'all' || (b.dataset.ctab === 'auto') === !!c.auto).length; });
  const vis = comms.filter(c => tab === 'all' || (tab === 'auto') === !!c.auto).filter(c => !q || (c.type + ' ' + where(c) + ' ' + (Lp(W(c.wall)?.loop || c.loop)?.name || '')).toLowerCase().includes(q));
  S.visibleComms = vis.map(c => c.id);
  $('commList').innerHTML = `<table><tr><th></th><th>Код</th><th>Тип</th><th>Где</th><th>x / H</th><th>Ш×В</th></tr>${vis.map(c => `<tr data-c="${c.id}" class="${S.sel?.id === c.id ? 'sel' : ''}"><td><input type="checkbox" data-chk="${c.id}" ${S.checked.has(c.id) ? 'checked' : ''}></td><td><span class="tag">${esc(CODES[c.type] || '?')}</span></td><td>${esc(c.type)}${c.typed ? '' : ' <span class="hint">?</span>'}</td><td>${esc(where(c))}</td><td>${c.surface === 'wall' && W(c.wall) ? rnd(elevX(W(c.wall), c.s)) + ' / ' + rnd(c.z) : '—'}</td><td>${c.linear ? rnd(c.len) + '×' + rnd(c.wid) : Math.round(c.w || 60) + '×' + Math.round(c.h || 60)}</td></tr>`).join('')}</table>`;
  $('commList').querySelectorAll('tr[data-c]').forEach(tr => tr.onclick = e => { if (e.target.matches('input')) return; S.sel = { type: 'comm', id: tr.dataset.c }; centerOn(commPos(M.comms.find(c => c.id === tr.dataset.c))); inspector(); panels(); render(); });
  $('commList').querySelectorAll('[data-chk]').forEach(ch => ch.onchange = () => { ch.checked ? S.checked.add(ch.dataset.chk) : S.checked.delete(ch.dataset.chk); });
  // все проёмы — выбрать и удалить можно даже недоступные на плане
  const ops = M?.openings.filter(o => !o.twinOf) || [];
  $('openList').innerHTML = ops.length ? `<table><tr><th>Проём</th><th>Где</th><th>Размер</th></tr>${ops.map(o => { const w = W(o.wall); return `<tr data-op="${o.id}" style="cursor:pointer" class="${S.sel?.id === o.id ? 'sel' : ''}"><td>${KIND[o.kind]}${o.auto ? '' : ' ✎'}</td><td>${w ? roomNo(loopOf(w)) + ':' + wallName(w) : '—'}</td><td>${rnd(o.s1 - o.s0)}×${rnd(o.h)}</td></tr>`; }).join('')}</table>` : '';
  $('openList').querySelectorAll('[data-op]').forEach(tr => tr.onclick = () => { S.sel = { type: 'open', id: tr.dataset.op }; const o = M.openings.find(x => x.id === tr.dataset.op), w = W(o.wall); if (w) centerOn(C.wallAt(w, (o.s0 + o.s1) / 2)); inspector(); panels(); render(); });
}
const KIND = { door: 'Дверь', window: 'Окно', passage: 'Проход', hatch: 'Люк', niche: 'Ниша', stand: 'Стенд / встроенная мебель', other: 'Свой элемент' };
/* Материал элемента и стены: что замерщик видит на объекте. Пустая строка — не указан. */
const MATS = ['', 'ГКЛ', 'Монолит', 'Блок', 'Газоблок', 'Кирпич', 'Плитка', 'Дерево', 'Стекло', 'Металл', 'Бетонная панель', 'Штукатурка'];
const matOptions = v => MATS.map(m => `<option value="${esc(m)}" ${(v || '') === m ? 'selected' : ''}>${m ? esc(m) : 'не указан'}</option>`).join('');
/* виды проёмов: что именно стоит в проёме. Влияет на то, как проём рисуется на плане и развёртке
   (створка с дугой открывания, раздвижная со стрелкой вдоль стены, арка без полотна) и попадает
   в подпись. Первый в списке — то, что ставится по умолчанию. */
const SUBS = {
  door: ['Распашная одностворчатая', 'Распашная двустворчатая', 'Раздвижная (слайдинг)', 'Раздвижная двойная', 'Раздвижная в пенал', 'Складная (книжка)', 'Складная гармошка', 'Маятниковая', 'Скрытая', 'Противопожарная', 'Входная', 'Без полотна (арка)'],
  window: ['Одностворчатое', 'Двустворчатое', 'Трёхстворчатое', 'С фрамугой', 'Раздвижное', 'Панорамное', 'Балконный блок', 'Витраж', 'Глухое', 'Арочное', 'Круглое'],
  passage: ['Проход', 'Арка', 'Портал', 'Проём под отделку'],
  hatch: ['Ревизионный люк', 'Вентиляционная решётка', 'Люк в полу'],
  niche: ['Ниша', 'Ниша под подсветку', 'Ниша под радиатор', 'Ниша под оборудование'],
  stand: ['Стенд под ТВ', 'Встроенный шкаф', 'Полка', 'Столешница', 'Короб'],
  other: ['Свой элемент']
};
/* раздвижная створка едет вдоль стены — дугу открывания ей не рисуют */
const isSliding = o => /Раздвижн|слайдинг/i.test(o?.sub || '');
const isLeafless = o => /арка|Арка|Без полотна|Глухое|решётка/i.test(o?.sub || '') || o?.kind === 'passage' || C.surfOpen(o);
function typeOptions(sel) { return Object.entries(allTypes()).map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(t => `<option ${t === sel ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join(''); }
function refreshTypeLists() {
  for (const id of ['mType', 'commBulkType']) { const el = $(id), v = el.value; el.innerHTML = typeOptions(v); if (v) el.value = v; }
  $('customTypes').innerHTML = S.types.length ? 'Свои виды: ' + S.types.map((t, i) => `<span class="tag" style="margin:2px">${esc(t.code || '')} ${esc(t.name)} <a href="#" data-dt="${i}" title="Удалить вид" style="color:inherit;text-decoration:none">×</a></span>`).join('') : '';
  $('customTypes').querySelectorAll('[data-dt]').forEach(a => a.onclick = e => { e.preventDefault(); const t = S.types[+a.dataset.dt]; if (S.model?.comms.some(c => c.type === t.name)) return status(`Вид «${t.name}» используется — сначала замените его у коммуникаций.`, true); S.types.splice(+a.dataset.dt, 1); saveTypes(); refreshTypeLists(); codes(); panels(); });
}
function centerOn(p) { if (!p || S.tab !== 'plan') return; S.view.cx = p[0]; S.view.cy = p[1]; S.view.k = Math.max(S.view.k, 0.12); }
function inspector() {
  const el = $('insp'), M = S.model, s = S.sel;
  if (!M) { el.innerHTML = '<h2>Свойства</h2><p class="hint">Откройте замер.</p>'; return; }
  if (!s) {
    const rooms = M.loops.filter(l => l.kind === 'room'), total = rooms.reduce((a, l) => a + (l.area || 0), 0);
    el.innerHTML = `<h2>Объект</h2><div class="big">${total.toFixed(2).replace('.', ',')} м²</div><p class="hint">Помещений ${rooms.length} · стен ${M.walls.length} · проёмов ${M.openings.length} · коммуникаций ${M.comms.length}${M.marks?.length ? ' · меток ' + M.marks.length : ''}</p><h3>Помещения</h3><table><tr><th>№</th><th>Название</th><th>S, м²</th><th>H</th></tr>${rooms.map((l, i) => `<tr data-l="${l.id}" style="cursor:pointer"><td>${i + 1}</td><td>${esc(l.name)}${l.closed ? '' : ' <span class="warn" title="площадь посчитана по замыканию крайних точек">не замкнут</span>'}</td><td>${l.areaEst ? '≈' : ''}${l.area.toFixed(2)}</td><td>${rnd(l.h)}</td></tr>`).join('')}</table><p class="hint">Кликните по стене, проёму, коммуникации или помещению на плане.</p>${issuesHtml()}`;
    bindIssues(el);
    el.querySelectorAll('[data-l]').forEach(tr => tr.onclick = () => { S.sel = { type: 'loop', id: tr.dataset.l }; centerOn(Lp(tr.dataset.l).cen); inspector(); render(); }); return;
  }
  if (s.type === 'furn') {
    const v = (M.furn || []).find(x => x.id === s.id); if (!v) { S.sel = null; return inspector(); }
    const b = furnBox(furnWorld(v));
    el.innerHTML = `<h2>Мебель</h2><p><b>${esc(v.name)}</b></p>
      <p class="hint">Габарит на плане ${Math.round(b.x1 - b.x0)}×${Math.round(b.y1 - b.y0)} мм · центр X ${Math.round(v.p[0])} Y ${Math.round(v.p[1])}</p>
      <div class="row"><span>Поворот, °</span><input id="fuAng" type="number" value="${Math.round((v.ang || 0) * 180 / Math.PI)}" step="5" style="width:84px"></div>
      <div class="btns"><button id="fuL">↶ 90°</button><button id="fuR">↷ 90°</button></div>
      <div class="row"><span>Высота, мм</span><input id="fuH" type="number" value="${v.h || FURN_H}" min="10" max="4000" step="10" style="width:84px"></div>
      <div class="row"><span>Размер, %</span><input id="fuS" type="number" value="${Math.round((v.scale || 1) * 100)}" min="5" max="1000" step="5" style="width:84px"></div>
      <div class="btns"><button id="fuM">− 10 %</button><button id="fuP">+ 10 %</button><button id="fu1">100 %</button></div>
      <div class="row"><span>Ширина по плану, мм</span><input id="fuW" type="number" value="${Math.round(b.x1 - b.x0)}" min="20" max="20000" step="10" style="width:84px"></div>
      <p class="hint">Цвет — палитрой внизу слева (клавиши 1…6, 0 — снять). Предмет тянется мышью по плану; Delete — убрать.</p>
      <div class="btns"><button id="fuDup">Дублировать</button><button id="fuDel">Удалить</button></div>`;
    const turn = d => { push(); v.ang = (v.ang || 0) + d; changed(); };
    $('fuAng').onchange = e => { push(); v.ang = (+e.target.value || 0) * Math.PI / 180; changed(); };
    $('fuL').onclick = () => turn(-Math.PI / 2); $('fuR').onclick = () => turn(Math.PI / 2);
    $('fuH').onchange = e => { push(); v.h = Math.max(10, +e.target.value || FURN_H); changed(); };
    const zoom = k => { push(); v.scale = Math.min(10, Math.max(0.05, k)); faces3 = null; changed(); };
    $('fuS').onchange = e => zoom((+e.target.value || 100) / 100);
    $('fuM').onclick = () => zoom((v.scale || 1) * 0.9); $('fuP').onclick = () => zoom((v.scale || 1) * 1.1); $('fu1').onclick = () => zoom(1);
    $('fuW').onchange = e => { const cur = b.x1 - b.x0, want = +e.target.value || cur; if (cur > 1) zoom((v.scale || 1) * want / cur); };
    $('fuDup').onclick = () => { push(); const c = { ...v, id: C.uid('f'), p: [v.p[0] + 300, v.p[1] - 300] }; M.furn.push(c); S.sel = { type: 'furn', id: c.id }; changed(); };
    $('fuDel').onclick = () => delSel();
    return;
  }
  if (s.type === 'mark') {
    const k = (M.marks || []).find(x => x.id === s.id); if (!k) { S.sel = null; return inspector(); }
    const lv = { floor: 'у пола', ceiling: 'у потолка', wall: 'на высоте' }[k.level] || '';
    el.innerHTML = `<h2>Метка замера</h2><p class="hint">Крестик режима «точка» (Leica DISTO Plan). Метками связывают помещения и отмечают места. Это не коммуникация: на плане — белый кружок, в 3D, на развёртках и в PDF её нет.</p>
    <div class="big">${rnd(k.z)} мм</div><p class="hint">${lv} · X ${Math.round(k.p[0])} · Y ${Math.round(k.p[1])}</p>
    <div class="btns"><button id="iMkComm" class="primary">Сделать коммуникацией</button><button id="iDel">Удалить метку</button></div>
    <p class="hint">Если этим крестиком отмечена розетка или вывод — переведите метку в коммуникацию, тип потом выберете в списке.</p>`;
    $('iMkComm').onclick = () => {
      push(); const c = { id: C.uid('m'), typed: false, auto: false, w: 60, h: 60, ext: num('commExtM') || 1, shape: 'из метки' };
      let w = null, bd = S.cfg.commWall; for (const q of M.walls) { if (loopOf(q)?.kind !== 'room') continue; const pr = C.segProj(k.p, q.a, q.b); if (pr.d < bd) { bd = pr.d; w = q; } }
      if (w && k.level === 'wall') Object.assign(c, { surface: 'wall', wall: w.id, s: Math.round(C.segProj(k.p, w.a, w.b).t * C.wallLen(w)), z: Math.round(k.z), off: Math.round(bd) });
      else { const l = C.roomAt(M, k.p, 3000) || (w && loopOf(w)); Object.assign(c, { surface: k.level === 'ceiling' ? 'ceiling' : 'floor', loop: l?.id, p: [...k.p], z: k.level === 'ceiling' ? Math.round(l?.h || k.z) : 0 }); }
      c.type = C.guessType(c.surface, k.z, Lp(c.loop)?.h || loopOf(W(c.wall))?.h || 2700);
      M.comms.push(c); M.removed.push({ type: 'mark', id: k.id }); M.marks = M.marks.filter(x => x.id !== k.id);
      S.sel = { type: 'comm', id: c.id }; S.ctab = 'manual'; changed(); status(`Метка переведена в коммуникацию «${c.type}» — уточните тип справа.`);
    };
    $('iDel').onclick = delSel; return;
  }
  if (s.type === 'dim') { const d = (M.dims || []).find(x => x.id === s.id); if (!d) { S.sel = null; return inspector(); } return dimInspector(el, d); }
  if (s.type === 'loop') {
    const l = Lp(s.id); if (!l) { S.sel = null; return inspector(); } const ws = l.walls.map(W), per = ws.reduce((a, w) => a + C.wallLen(w), 0);
    el.innerHTML = `<h2>${esc(l.name)}</h2><div class="big">${l.areaEst ? '≈ ' : ''}${(l.area || 0).toFixed(2).replace('.', ',')} м²</div><p class="hint">Периметр ${rnd(per)} мм · ${l.kind === 'box' ? 'короб / колонна' : 'помещение'}${l.closed ? '' : ' · <b class="warn">контур не замкнут — площадь по замыканию крайних точек (одна стена — ширина 1 м)</b>'}</p>
    <div class="grid2"><label>Название<input id="iName" value="${esc(l.name)}"></label><label>Высота, мм<input id="iH" type="number" value="${Math.round(l.h)}"></label></div>
    <div class="btns"><button id="iApply" class="primary">Применить</button><button id="iDelLoop">Удалить контур</button></div><h3>Стены (вид изнутри)</h3><table><tr><th>Стена</th><th>Длина</th><th>Толщ.</th><th>Угол</th></tr>${ws.map(w => `<tr data-w="${w.id}" style="cursor:pointer"><td>${wallName(w)}</td><td>${rnd(C.wallLen(w))}</td><td>${w.t}</td><td class="${w.snapped || w.synthetic ? 'ok' : 'warn'}">${w.synthetic ? 'перемычка' : w.snapped ? '±' + w.dev.toFixed(2) + '°' : 'наклон'}</td></tr>`).join('')}</table>`;
    $('iApply').onclick = () => { push(); l.name = $('iName').value.trim() || l.name; const h = num('iH'); if (h > 500) { l.h = h; l.hSet = true; } changed(); };
    $('iDelLoop').onclick = delSel;
    el.querySelectorAll('[data-w]').forEach(tr => tr.onclick = () => { S.sel = { type: 'wall', id: tr.dataset.w }; S.elev = tr.dataset.w; inspector(); render(); }); return;
  }
  if (s.type === 'wall' && S.multi.size > 1) {
    const ws = selWalls(), hs = [...new Set(ws.map(w => Math.round(w.h || loopOf(w).h)))], ts = [...new Set(ws.map(w => w.t))];
    el.innerHTML = `<h2>Стены: ${ws.length}</h2><p class="hint">Ctrl+клик по стене — добавить или убрать. Esc — сбросить набор.</p>
    <table><tr><th>Стена</th><th>Длина</th><th>H</th><th>Толщ.</th></tr>${ws.map(w => `<tr data-w="${w.id}" style="cursor:pointer"><td>${esc(loopOf(w).name)} · ${wallName(w)}</td><td>${rnd(C.wallLen(w))}</td><td>${rnd(w.h || loopOf(w).h)}</td><td>${w.t}</td></tr>`).join('')}</table>
    <h3>Высота этих стен</h3><div class="grid2"><label>Высота, мм<input id="iMh" type="number" value="${hs.length === 1 ? hs[0] : ''}" placeholder="${hs.length > 1 ? 'разная' : ''}" step="10"></label><label>&nbsp;<button id="iMhApply" class="primary" style="width:100%">Применить</button></label></div>
    <p class="hint">Высота задаётся стене отдельно от помещения — так строится ступенчатый потолок. В 3D и на развёртке стена станет этой высоты. Кнопка «По помещению» вернёт общую высоту.</p>
    <div class="btns"><button id="iMhRoom">По помещению</button></div>
    <h3>Толщина этих стен</h3><div class="grid2"><label>Толщина, мм<input id="iMt" type="number" value="${ts.length === 1 ? ts[0] : ''}" placeholder="${ts.length > 1 ? 'разная' : ''}" min="0" max="2000" step="10"></label><label>&nbsp;<button id="iMtApply" class="primary" style="width:100%">Применить</button></label></div>
    <div class="btns"><button id="iMdel">Удалить стены</button></div>`;
    el.querySelectorAll('[data-w]').forEach(tr => tr.onclick = () => { S.multi.clear(); S.sel = { type: 'wall', id: tr.dataset.w }; S.elev = tr.dataset.w; inspector(); render(); });
    $('iMhApply').onclick = () => { const h = num('iMh'); if (h < 500 || h > 20000) return status('Высота 500–20000 мм.', true); push(); for (const w of ws) w.h = h; changed(); status(`Высота ${h} мм задана стенам: ${ws.length}.`); };
    $('iMhRoom').onclick = () => { push(); for (const w of ws) delete w.h; changed(); status('Высота стен — снова по помещению.'); };
    $('iMtApply').onclick = () => { const t = num('iMt'); if (t < 0 || t > 2000) return status('Толщина 0–2000 мм.', true); push(); for (const w of ws) { w.t = t; w.tSrc = 'задано'; } changed(); status(`Толщина ${t} мм задана стенам: ${ws.length}.`); };
    $('iMdel').onclick = delSel; return;
  }
  if (s.type === 'wall') {
    const w = W(s.id); if (!w) { S.sel = null; return inspector(); } const l = loopOf(w), ops = M.openings.filter(o => o.wall === w.id), cs = M.comms.filter(c => c.wall === w.id);
    el.innerHTML = `<h2>Стена ${wallName(w)}</h2><p class="hint">${esc(l.name)} · длина по внутренней поверхности</p><div class="big">${rnd(C.wallLen(w))} мм</div>
    <p class="hint">${w.synthetic ? 'Перемычка достроена автоматически.' : w.snapped ? `Выровнена по осям, поправка ${w.dev.toFixed(2)}°.` : `<span class="warn">${esc(w.note || 'Не выровнена')}</span>`}</p>
    <h3>Толщина</h3><div class="grid2"><label>Толщина, мм<input id="iT" type="number" value="${w.t}" min="0" max="2000" step="10"></label><label>Источник<input value="${esc(w.tSrc)}" disabled></label></div><div class="btns"><button id="iTApply" class="primary">Применить толщину</button></div>
    <h3>Высота стены</h3><div class="grid2"><label>Высота, мм<input id="iWh" type="number" value="${Math.round(w.h || l.h)}" step="10"></label><label>&nbsp;<button id="iWhApply" style="width:100%">Применить</button></label></div><p class="hint">${w.h ? 'Задана отдельно от помещения (ступень потолка).' : 'Сейчас — высота помещения ' + rnd(l.h) + ' мм.'} Ctrl+клик по стенам — задать высоту сразу нескольким.</p>${w.h ? '<div class="btns"><button id="iWhRoom">По помещению</button></div>' : ''}
    <h3>Положение</h3><div class="grid2"><label>Сдвинуть наружу (+) / внутрь (−), мм<input id="iShift" type="number" value="0" step="5"></label><label>&nbsp;<button id="iShiftApply" style="width:100%">Сдвинуть</button></label></div><p class="hint">Углы помещения пересчитываются автоматически.</p>
    <h3>Проёмы в стене</h3><div class="btns"><button data-add="door">+ Дверь</button><button data-add="window">+ Окно</button><button data-add="passage">+ Проход</button><button data-add="hatch">+ Люк</button><button data-add="niche">+ Ниша</button><button data-add="stand">+ Стенд</button><button data-add="other">+ Свой элемент</button></div>${ops.map(o => `<div class="card" data-o="${o.id}" style="cursor:pointer">${KIND[o.kind]} ${rnd(o.s1 - o.s0)} × ${rnd(o.h)}, низ ${rnd(o.bottom)}<div class="hint">${esc(o.note || '')}</div></div>`).join('') || '<p class="hint">Нет.</p>'}
    <h3>Коммуникации (${cs.length})</h3>${cs.map(c => `<div class="card" data-c="${c.id}" style="cursor:pointer"><span class="tag">${esc(CODES[c.type])}</span> ${esc(commLabel(c, true))}</div>`).join('') || '<p class="hint">Нет.</p>'}
    <h3>Длина</h3><div class="grid2"><label>Удлинить на, мм (минус — укоротить)<input id="wExt" type="number" value="100" step="10"></label><div class="btns" style="align-self:end"><button id="iExtA">← Начало</button><button id="iExtB">Конец →</button></div></div><p class="hint">Двигается этот конец стены: в углу смежная стена едет следом, у свободного конца цепочки — только эта стена.</p>
    <div class="grid2"><label>Материал стены<select id="iWMat">${matOptions(w.mat)}</select></label><label>&nbsp;<button id="iWMatApply">Назначить материал</button></label></div>
    ${w.arcId ? `<p class="hint">Дуга R${w.arcR} мм · ${w.arcDeg}° · по дуге ${w.arcLen} мм · звеньев ${M.walls.filter(q => q.arcId === w.arcId).length}</p>
    <div class="btns"><button id="iArcOff">Выпрямить дугу</button></div>`
    : `<div class="grid2"><label>Радиус дуги, мм<input id="iArcR" type="number" placeholder="по точкам замера"></label><label>&nbsp;<button id="iArcOn">Скруглить в дугу</button></label></div>
    <p class="hint">Скругление соберёт эту стену и соседние короткие звенья в дугу: по точкам замера подбирается окружность, звенья садятся точно на неё. Радиус можно задать своим числом — тогда дуга пройдёт через концы цепочки.</p>`}
    <div class="btns"><button id="iElev">Развёртка стены</button><button id="iAxis">Выровнять по оси</button><button id="iDelWall">Удалить стену</button></div><p class="hint">Удаление: соседние стены продлеваются до пересечения; если они параллельны — контур размыкается.</p>`;
    $('iDelWall').onclick = delSel;
    $('iWMatApply').onclick = () => { push(); w.mat = $('iWMat').value || undefined; changed(); status(`Стена ${wallName(w)}: материал ${w.mat || 'не указан'}.`); };
    if ($('iArcOn')) $('iArcOn').onclick = () => {
      const ids = C.arcChain(M, w.id, S.cfg), chain = ids.length ? ids : [w.id];
      const rF = num('iArcR');
      if (chain.length < 2 && !rF) return status('Рядом нет коротких звеньев для дуги. Задайте радиус — дуга пройдёт через концы этой стены.', true);
      push(); const r = C.arcWalls(M, chain.length >= 2 ? chain : [w.id], S.cfg, rF || 0);
      if (r.err) { undo(); return status(r.err, true); }
      S.sel = { type: 'wall', id: M.walls.find(q => q.arcId === r.arcId).id }; changed();
      status(`Дуга R${r.r} мм, ${r.deg}°, по дуге ${r.arcLen} мм — ${r.parts} звеньев${r.moved ? `, перенесено проёмов: ${r.moved}` : ''}.`);
    };
    if ($('iArcOff')) $('iArcOff').onclick = () => { push(); const r = C.arcUnwalls(M, w.arcId); if (r.err) { undo(); return status(r.err, true); } S.sel = { type: 'wall', id: r.id }; changed(); status(`Дуга выпрямлена в стену ${r.len} мм.`); };
    { const ext = e => () => { const d = num('wExt'); if (!d) return status('Укажите, на сколько миллиметров.', true); push(); const err = C.extendWall(M, w.id, e, d); changed(); status(err || `Стена ${e ? 'удлинена с конца' : 'удлинена с начала'} на ${d} мм — теперь ${rnd(C.wallLen(W(w.id)))} мм.`, !!err); }; $('iExtA').onclick = ext(0); $('iExtB').onclick = ext(1); }
    $('iAxis').onclick = () => { push(); C.alignWallToAxis(M, w.id); changed(); status('Стена выровнена по ближайшей оси объекта. Ctrl+Z — вернуть.'); };
    $('iTApply').onclick = () => { const t = num('iT'); if (t < 0 || t > 2000) return; push(); w.t = t; w.tSrc = 'задано'; changed(); };
    $('iWhApply').onclick = () => { const h = num('iWh'); if (h < 500 || h > 20000) return status('Высота 500–20000 мм.', true); push(); w.h = h; changed(); status(`Стена ${wallName(w)}: высота ${h} мм.`); };
    if ($('iWhRoom')) $('iWhRoom').onclick = () => { push(); delete w.h; changed(); };
    $('iShiftApply').onclick = () => { const d = num('iShift'); if (!d) return; push(); const n = C.dirN(w.ang); w.c += d * Math.sign(C.dot(w.out, n) || 1); C.recomputeLoop(l, M.walls); changed(); status(`Стена ${wallName(w)} сдвинута на ${d} мм.`); };
    el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const span = C.freeSpan(w, C.wallLen(w) / 2, M.openings, M.walls, M.loops, num('oGap')); let s = C.wallLen(w) / 2; if (!span) { const L = C.wallLen(w), occ = M.openings.filter(o => o.wall === w.id).sort((a, b) => a.s0 - b.s0); let prev = 0, bestG = 0; for (const o of occ.concat([{ s0: L, s1: L }])) { if (o.s0 - prev > bestG) { bestG = o.s0 - prev; s = (prev + o.s0) / 2; } prev = o.s1; } } addOpening(w, s, b.dataset.add); });
    el.querySelectorAll('[data-o]').forEach(d => d.onclick = () => { S.sel = { type: 'open', id: d.dataset.o }; inspector(); render(); });
    el.querySelectorAll('[data-c]').forEach(d => d.onclick = () => { S.sel = { type: 'comm', id: d.dataset.c }; inspector(); panels(); render(); });
    $('iElev').onclick = () => { S.elev = w.id; setTab('elev'); }; return;
  }
  if (s.type === 'open') {
    const o = M.openings.find(x => x.id === s.id); if (!o) { S.sel = null; return inspector(); } const w = W(o.wall), L = C.wallLen(w), x0 = Math.min(elevX(w, o.s0), elevX(w, o.s1));
    el.innerHTML = `<h2>${esc((o.title || '').trim() || KIND[o.kind] || 'Элемент')}</h2><p class="hint">Стена ${wallName(w)} (${rnd(L)} мм) · ${esc(o.note || '')}</p>
    <div class="grid2"><label>Тип<select id="iK">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${o.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>От угла ${leftLetter(w)}, мм<input id="iX" type="number" value="${Math.round(x0)}"></label>
    <label>Ширина, мм<input id="iW" type="number" value="${Math.round(o.s1 - o.s0)}"></label><label>Высота, мм<input id="iHh" type="number" value="${Math.round(o.h)}"></label><label>Низ от пола, мм<input id="iB" type="number" value="${Math.round(o.bottom)}"></label><label>Глубина откоса, мм<input id="iD" type="number" value="${Math.round(o.depth || 0)}"></label>
    ${o.kind !== 'passage' ? `<label>Петли<select id="iHinge">${o.kind !== 'door' ? `<option value="" ${!o.hinge ? 'selected' : ''}>глухое / нет</option>` : ''}<option value="s0" ${o.hinge === 's0' || (o.kind === 'door' && !o.hinge) ? 'selected' : ''}>слева / сторона 1</option><option value="s1" ${o.hinge === 's1' ? 'selected' : ''}>справа / сторона 2</option></select></label><label>Открывание<select id="iSwing"><option value="in">внутрь помещения</option><option value="out" ${o.swing === 'out' ? 'selected' : ''}>наружу</option></select></label>` : ''}
    <label>Вид<select id="iSub">${(SUBS[o.kind] || []).map(v => `<option value="${esc(v)}" ${(o.sub || (SUBS[o.kind] || [])[0]) === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <label>Своё название<input id="iTitle" placeholder="${esc(OP_CODE[o.kind] || 'ЭЛ')} — как подписать" value="${esc(o.title || '')}"></label><label>Материал<select id="iMat">${matOptions(o.mat)}</select></label>
    ${o.kind === 'window' ? `<label>Подоконник<select id="iSill"><option value="1">есть</option><option value="0" ${o.sill === false ? 'selected' : ''}>нет</option></select></label><label>Свес в помещение, мм<input id="iSillOv" type="number" value="${o.sillOver ?? S.cfg.sillOver}"></label><label>Заход за откосы, мм<input id="iSillEx" type="number" value="${o.sillExt ?? S.cfg.sillExt}"></label>` : ''}</div>
    <div class="btns"><button id="iFlipH">⇄ Петли</button><button id="iFlipS">⇅ Внутрь / наружу</button></div>
    <div class="btns"><button id="iApply" class="primary">Применить</button><button id="iFill">Вписать в участок</button><button id="iDel">Удалить</button></div>`;
    $('iK').onchange = e => { const k = e.target.value, sel = $('iSub'); sel.innerHTML = (SUBS[k] || []).map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); };
    const flip = (k, a, b) => { push(); o[k] = o[k] === b ? a : b; if (k === 'hinge' && !o.hinge) o.hinge = 's1'; promote(o); syncTwin(o); changed(); };
    $('iFlipH').onclick = () => flip('hinge', 's0', 's1'); $('iFlipS').onclick = () => flip('swing', 'in', 'out');
    $('iApply').onclick = () => { const x = num('iX'), wd = num('iW'); if (wd < 100 || x < 0 || x + wd > L + 1) return status('Проём не помещается в стену.', true); push(); const a = sFromElevX(w, x), b = sFromElevX(w, x + wd); const nk = $('iK').value, sub = SUBS[nk]?.includes($('iSub').value) ? $('iSub').value : (SUBS[nk] || [])[0];
      Object.assign(o, { kind: nk, sub, s0: Math.min(a, b), s1: Math.max(a, b), h: num('iHh'), bottom: num('iB'), depth: num('iD'), hinge: $('iHinge')?.value || undefined, swing: $('iSwing')?.value, auto: false, title: $('iTitle').value.trim() || undefined, mat: $('iMat').value || undefined }); if ($('iSill')) { o.sill = $('iSill').value === '1'; o.sillOver = num('iSillOv'); o.sillExt = num('iSillEx'); } promote(o); syncTwin(o); changed(); };
    $('iFill').onclick = () => { const others = M.openings.filter(x => x !== o), span = C.freeSpan(w, (o.s0 + o.s1) / 2, others, M.walls, M.loops, num('oGap')); if (!span) return; push(); o.s0 = Math.round(span[0]); o.s1 = Math.round(span[1]); o.auto = false; promote(o); syncTwin(o); changed(); };
    $('iDel').onclick = delSel; return;
  }
  if (s.type === 'comm') {
    const c = M.comms.find(x => x.id === s.id); if (!c) { S.sel = null; return inspector(); } const w = c.surface === 'wall' && W(c.wall);
    el.innerHTML = `<h2>Коммуникация <span class="tag">${esc(CODES[c.type])}</span></h2><p class="hint">${c.auto ? 'Найдена по точке замера' : 'Добавлена вручную'}${c.off ? ` · отстоит от стены на ${c.off} мм` : ''}</p>
    <div class="grid2" style="grid-template-columns:1fr"><label>Тип<select id="iType">${typeOptions(c.type)}</select></label></div>
    <div class="grid2">${w ? `<label>От угла ${leftLetter(w)}, мм<input id="iX" type="number" value="${Math.round(elevX(w, c.s))}"></label><label>Высота от пола, мм<input id="iZ" type="number" value="${Math.round(c.z)}"></label>` : `<label>Поверхность<input value="${c.surface === 'floor' ? 'пол' : 'потолок'}" disabled></label><label>&nbsp;</label>`}
    ${c.linear ? `<label>Длина, мм<input id="iW" type="number" value="${Math.round(c.len)}" ${c.path && c.path.length > 2 ? 'disabled title="Длина ломаной — по замеру"' : ''}></label><label>Ширина, мм<input id="iHt" type="number" value="${Math.round(c.wid)}"></label>` : `<label>Ширина, мм<input id="iW" type="number" value="${Math.round(c.w || 60)}"></label><label>Высота, мм<input id="iHt" type="number" value="${Math.round(c.h || 60)}"></label>`}<label>Выдавливание, мм<input id="iExt" type="number" step="0.5" value="${c.ext ?? 1}"></label><label>Источник<input value="${esc(c.shape || '')}" disabled></label></div>
    <div class="btns"><button id="iApply" class="primary">Применить</button><button id="iSame">Этот тип — всем отмеченным</button><button id="iNewType">＋ Новый тип</button><button id="iDel">Удалить</button></div>
    ${c.linear && c.surface === 'ceiling' ? '<div class="btns"><button id="iToBeam">Это ригель</button><button id="iToCont">Это контур потолка</button></div><p class="hint">Вернуть линейный светильник в ригель или контур потолка (форма берётся из замера).</p>' : ''}
    ${w ? `<p class="hint">Стена ${wallName(w)} · ${esc(loopOf(w).name)}</p>` : `<p class="hint">${esc(C.refsToWalls(c.p, Lp(c.loop), M.walls).map(r => `стена ${wallName(r.w)}: ${rnd(r.d)} мм`).join(' · '))}</p>`}`;
    $('iApply').onclick = () => { push(); c.type = $('iType').value; c.typed = true; if (c.linear) { if (!$('iW').disabled) c.len = num('iW') || c.len; c.wid = num('iHt') || c.wid; if (c.path) C.pathInfo(c); } else { c.w = num('iW') || 60; c.h = num('iHt') || 60; } c.ext = Math.max(.1, num('iExt')); if (w) { const x = num('iX'); c.s = Math.max(0, Math.min(C.wallLen(w), sFromElevX(w, x))); c.z = num('iZ'); } changed(); status('Коммуникация обновлена.'); };
    $('iType').onchange = () => $('iApply').click();
    $('iSame').onclick = () => { if (!S.checked.size) return status('Отметьте коммуникации в списке слева.', true); push(); const t = $('iType').value; for (const x of M.comms) if (S.checked.has(x.id)) { x.type = t; x.typed = true; } changed(); };
    $('iNewType').onclick = () => {
      if ($('ntBox')) { $('ntBox').remove(); return; }
      const box = document.createElement('div'); box.id = 'ntBox'; box.className = 'card';
      box.innerHTML = `<b style="font-size:12px">Новый вид коммуникации</b><div class="grid2" style="grid-template-columns:1fr"><label>Название<input id="ntName" maxlength="60" placeholder="например: Вывод под бойлер"></label><label>Группа<input id="ntGroup" list="ntGroups" maxlength="40" value="Свои типы"></label><datalist id="ntGroups">${Object.keys(allTypes()).map(g => `<option value="${esc(g)}">`).join('')}</datalist><label>Код на плане (до 4 знаков)<input id="ntCode" maxlength="4" placeholder="авто"></label></div><div class="btns"><button id="ntOk" class="primary">Создать и назначить</button><button id="ntCancel">Отмена</button></div>`;
      $('iDel').parentNode.after(box); $('ntName').focus();
      $('ntCancel').onclick = () => box.remove();
      $('ntOk').onclick = () => { const t = addType($('ntName').value, $('ntGroup').value, $('ntCode').value); if (!t) return status('Введите название вида.', true); push(); c.type = t; c.typed = true; refreshTypeLists(); changed(); status(`Вид «${t}» создан и назначен. Он доступен во всех списках.`); };
    };
    if ($('iToBeam')) { const back = kind => () => { push(); const pts = c.from?.pts ? c.from.pts.map(q => [...q]) : C.commOutline(c).map(q => [...q]), lp = Lp(c.loop), H = lp?.h || c.from?.h || c.z || 2700, id = c.from?.id || C.uid('v'); M.comms = M.comms.filter(x => x !== c); M.removed = (M.removed || []).filter(r => !(r.type === 'over' && r.id === id)); M.over = (M.over || []).filter(v => v.id !== id); const z = c.from?.kind === kind ? c.from.z : kind === 'beam' ? Math.max(100, H - 250) : H - 150; M.over.push({ id, kind, pts, z, h: H, loop: c.loop ?? null, auto: false, est: kind === 'beam', note: kind === 'beam' ? 'возвращён из светильника' : 'контур потолка, возвращён из светильника' }); S.sel = { type: 'over', id }; changed(); status(kind === 'beam' ? 'Светильник снова ригель — проверьте высоту низа.' : 'Светильник снова контур потолка.'); }; $('iToBeam').onclick = back('beam'); $('iToCont').onclick = back('contour'); }
    $('iDel').onclick = delSel;
  }
  if (s.type === 'over') {
    const v = M.over.find(x => x.id === s.id); if (!v) { S.sel = null; return inspector(); }
    const fromFloor = v.kind === 'podium' || v.kind === 'wall', pod = v.kind === 'podium', K = OVER_K;
    const opts = Object.entries(K).map(([k, t]) => `<option value="k:${k}" ${v.kind === k && !v.name ? 'selected' : ''}>${t}</option>`)
      .concat(S.overTypes.map((t, i) => `<option value="u:${i}" ${v.name === t.name && v.kind === t.kind ? 'selected' : ''}>${esc(t.name)}${t.kind !== 'beam' ? ' · ' + K[t.kind] : ''}</option>`)).join('');
    el.innerHTML = `<h2>${esc(overName(v))}</h2><p class="hint">${esc(v.note || (v.auto ? 'Найден по линиям замера' : 'Построен вручную'))}. ${fromFloor ? 'На плане — сплошная линия, в 3D — объём от пола до верха.' : 'На плане — пунктир, в 3D — объём от низа до потолка.'}</p>
    <div class="grid2"><label>Тип<select id="iVk">${opts}</select></label><label id="iVzL">${fromFloor ? 'Высота от пола' : 'Низ от пола'}, мм<input id="iVz" type="number" value="${Math.round(v.z)}"></label>
    <label>Потолок здесь, мм<input id="iVh" type="number" value="${Math.round(v.h || 0)}" ${fromFloor ? 'disabled' : ''}></label><label>&nbsp;</label></div>
    ${v.kind === 'line' ? '<p class="hint">Кромка без пары. Достройте её инструментом «+ Ригель»: клик по ней, затем по второй линии, стене или точке.</p>' : ''}
    <div class="btns"><button id="iApply" class="primary">Применить</button><button id="iNewOver">＋ Новый тип</button><button id="iToLed">Это светильник</button><button id="iDel">Удалить</button></div>`;
    const pickKind = () => { const x = $('iVk').value; return x.startsWith('u:') ? { kind: S.overTypes[+x.slice(2)].kind, name: S.overTypes[+x.slice(2)].name } : { kind: x.slice(2), name: null }; };
    $('iVk').onchange = () => { const f = ['podium', 'wall'].includes(pickKind().kind); $('iVzL').firstChild.textContent = f ? 'Высота от пола, мм' : 'Низ от пола, мм'; $('iVh').disabled = f; };
    $('iNewOver').onclick = () => {
      if ($('ntOver')) { $('ntOver').remove(); return; }
      const box = document.createElement('div'); box.id = 'ntOver'; box.className = 'card';
      box.innerHTML = `<b style="font-size:12px">Новый тип элемента</b><div class="grid2" style="grid-template-columns:1fr"><label>Название<input id="ntoName" maxlength="40" placeholder="например: Ригель стенный под окном"></label>
      <label>Геометрия<select id="ntoKind">${Object.entries(OVER_K).map(([k, t]) => `<option value="${k}" ${k === v.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <p class="hint">Геометрия задаёт поведение: «потолочный» — объём от низа до потолка, «стенный» и «подиум» — от пола до своей высоты, «контур» — только линия. Название пишется на плане и в PDF. Типы хранятся в этом браузере.</p>
      <div class="btns"><button id="ntoOk" class="primary">Создать и назначить</button><button id="ntoDel" ${S.overTypes.length ? '' : 'disabled'}>Удалить этот тип</button></div>`;
      $('iNewOver').parentNode.after(box); $('ntoName').focus();
      $('ntoOk').onclick = () => { const nm = $('ntoName').value.trim(); if (!nm) return status('Впишите название типа.', true);
        const t = { name: nm, kind: $('ntoKind').value }; if (!S.overTypes.some(q => q.name === nm && q.kind === t.kind)) { S.overTypes.push(t); saveOverTypes(); }
        push(); v.name = nm; v.kind = t.kind; if (['podium', 'wall'].includes(t.kind)) v.z = Math.min(Math.max(num('iVz') || v.z, 50), v.h || 3000); v.est = false; changed(); status(`Тип «${nm}» создан и назначен.`); };
      $('ntoDel').onclick = () => { const x = $('iVk').value; if (!x.startsWith('u:')) return status('Выберите свой тип в списке — встроенные удалить нельзя.', true);
        const t = S.overTypes.splice(+x.slice(2), 1)[0]; saveOverTypes(); for (const q of M.over) if (q.name === t.name) delete q.name; changed(); status(`Тип «${t.name}» удалён.`); };
    };
    $('iApply').onclick = () => { push(); const { kind: k, name } = pickKind(); if (k === 'podium' && v.kind !== 'podium') { v.z = Math.min(num('iVz'), 900) || 150; } else v.z = num('iVz'); v.kind = k; if (name) v.name = name; else delete v.name; if (!['podium', 'wall'].includes(k)) v.h = num('iVh') || v.h; v.est = false; changed(); };
    $('iToLed').onclick = () => { push(); const c = C.centroid(v.pts), a = Math.atan2(v.pts[1][1] - v.pts[0][1], v.pts[1][0] - v.pts[0][0]), d1 = C.dist(v.pts[0], v.pts[1]), d2 = v.pts[2] ? C.dist(v.pts[1], v.pts[2]) : 30; M.over = M.over.filter(x => x !== v); (M.removed ||= []).push({ type: 'over', id: v.id, cen: c }); M.comms.push({ id: C.uid('m'), type: 'Светильник линейный', typed: true, auto: false, surface: 'ceiling', linear: true, loop: v.loop, p: c, ang: d1 >= d2 ? a : a + Math.PI / 2, len: Math.max(d1, d2), wid: Math.min(d1, d2), z: v.h, ext: num('commExtM') || 1, shape: 'из контура потолка', from: { kind: v.kind, id: v.id, pts: v.pts.map(q => [...q]), z: v.z, h: v.h, loop: v.loop } }); S.sel = { type: 'comm', id: M.comms[M.comms.length - 1].id }; changed(); status('Элемент стал светильником. В свойствах светильника можно вернуть его в ригель или контур потолка.'); };
    $('iDel').onclick = delSel;
  }
}

/* ---------------------------------------------------------------- проверка модели (тестер ошибок) */
function issuesHtml() {
  const list = C.validate(S.model); S.issues = list; if (!list.length) return '<h3>Проверка модели</h3><p class="ok">Ошибок геометрии не найдено.</p>';
  const er = list.filter(i => i.sev === 'err').length;
  return `<h3>Проверка модели · ошибок ${er}, замечаний ${list.length - er}</h3>` + list.slice(0, 40).map((i, k) => `<div class="card" data-iss="${k}" style="cursor:pointer"><span class="${i.sev === 'err' ? 'warn' : ''}"><b>${i.sev === 'err' ? '⚠' : '•'}</b> ${esc(i.msg)}</span>${i.fix === 'axis' ? ' <button data-fix="' + k + '" style="min-height:24px;padding:1px 8px;font-size:11.5px">выровнять по оси</button>' : ''}</div>`).join('') + (list.length > 40 ? `<p class="hint">…и ещё ${list.length - 40}</p>` : '');
}
function bindIssues(el) {
  el.querySelectorAll('[data-iss]').forEach(d => d.onclick = e => {
    const i = S.issues[+d.dataset.iss]; if (!i) return;
    if (e.target.dataset.fix !== undefined) { push(); C.alignWallToAxis(S.model, i.sel.id); changed(); return status('Стена выровнена по оси объекта. Ctrl+Z — вернуть.'); }
    if (i.sel) { S.sel = i.sel; if (i.sel.type === 'wall') { S.elev = i.sel.id; const w = W(i.sel.id); if (w) centerOn([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]); } inspector(); render(); }
  });
}
