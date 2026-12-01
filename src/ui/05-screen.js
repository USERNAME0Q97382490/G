/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- экран */
/* опции листа плана — общие для показа на экране и для измерения габарита при подгонке вида */
function planOpts() { return { marks: true, raw: $('vRaw').checked || !S.model?.walls.length, dims: $('vDims').checked, ends: $('vEnds').checked, letters: $('vLetters').checked, commLabels: $('vComm').checked, openLabels: $('vOpen').checked, over: $('vOver').checked, sel: S.sel, multi: S.multi, hover: S.hover, fs: 11.5 }; }
function screenT() { const r = cv.getBoundingClientRect(), V = S.view; return p => [(p[0] - V.cx) * V.k + r.width / 2, (V.cy - p[1]) * V.k + r.height / 2]; }
function toWorld(sx, sy) { const r = cv.getBoundingClientRect(), V = S.view; return [(sx - r.width / 2) / V.k + V.cx, V.cy - (sy - r.height / 2) / V.k]; }
let raf = 0; function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  $('drop').style.display = S.files.length ? 'none' : 'flex';
  if (!S.files.length) return;
  if (S.tab === 'plan') { const P = canvasPainter(screenT(), S.view.k); drawPlan(P, planOpts()); obPreview(P); clPreview(P); dimPreview(P); wbPreview(P);  }
  else if (S.tab === 'elev') drawElevScreen(r);
  else draw3D(r);
}
function fit() {
  if (S.tab === 'v3') { S.v3.zoom = 1; S.v3.px = S.v3.py = 0; render(); return; }
  if (S.tab === 'elev') { render(); return; }
  const xs = [], ys = [];
  if (S.model?.walls.length) S.model.walls.forEach(w => { xs.push(w.a[0], w.b[0]); ys.push(w.a[1], w.b[1]); });
  else S.files.forEach(f => C.worldLines(f).forEach(l => { xs.push(l[0], l[3]); ys.push(l[1], l[4]); }));
  if (!xs.length) return;
  const r = cv.getBoundingClientRect(), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  S.view.cx = (x0 + x1) / 2; S.view.cy = (y0 + y1) / 2; let k = 0.86 * Math.min(r.width / Math.max(1000, x1 - x0 + 1600), r.height / Math.max(1000, y1 - y0 + 1600));
  /* вписываем по факту: размеры, подписи и толщины не должны уходить под панель или за край */
  const M = 64, aw = r.width - 2 * M, ah = r.height - 2 * M;
  for (let it = 0; it < 8 && S.model; it++) {
    S.view.k = k; const P = bboxPainter(screenT(), 1, 1 / k); drawPlan(P, planOpts()); const b = P.B; if (b[0] > b[2]) break;
    const bw = b[2] - b[0], bh = b[3] - b[1];
    S.view.cx -= (r.width / 2 - (b[0] + b[2]) / 2) / k; S.view.cy += (r.height / 2 - (b[1] + b[3]) / 2) / k;
    if (bw <= aw && bh <= ah) break;
    k *= Math.min(aw / bw, ah / bh) * 0.97;
  }
  S.view.k = k; render();
}
function drawElevScreen(r) {
  const w = W(S.elev) || (S.sel?.type === 'wall' && W(S.sel.id));
  if (!w) { ctx.fillStyle = '#63768c'; ctx.font = '14px Arial'; ctx.textAlign = 'center'; ctx.fillText('Выберите стену на плане или в списке справа', r.width / 2, r.height / 2); return; }
  S.elev = w.id; const L = C.wallLen(w), H = w.h || loopOf(w).h, k = Math.min((r.width - 220) / L, (r.height - 200) / H), ox = 120, oy = r.height - 110;
  const P = canvasPainter(p => [ox + p[0] * k, oy - p[1] * k], k);
  ctx.fillStyle = '#1f2f42'; ctx.font = '700 14px Arial'; ctx.textAlign = 'left'; ctx.fillText(`${loopOf(w).name} · стена ${wallName(w)} · вид изнутри · ${rnd(L)} × ${rnd(H)} мм`, 16, 24);
  drawElevation(P, w, { fs: 13 });
}
