/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- рисовальщики */
function textW(str, size) { return tr(str).length * size * 0.58; }
function canvasPainter(T, k) {
  return {
    T, u: 1, d2w: 1 / k, kind: 'canvas',
    line(a, b, s) { const p = T(a), q = T(b); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); stroke(s); },
    poly(pts, s) { if (pts.length < 2) return; ctx.beginPath(); pts.forEach((v, i) => { const p = T(v); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); if (s.open !== true) ctx.closePath(); if (s.fill) { ctx.globalAlpha = s.alpha ?? 1; ctx.fillStyle = s.fill; ctx.fill('evenodd'); ctx.globalAlpha = 1; } if (s.col) stroke(s); },
    circle(c, r, s) { const p = T(c); ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(); } if (s.col) stroke(s); },
    arc(c, r, a0, a1, s) { const p = T(c); ctx.beginPath(); ctx.arc(p[0], p[1], r, a0, a1, a1 < a0); stroke(s); },
    text(c, str, s) {
      const p = T(c); let ang = 0; if (s.dir) { const q = T([c[0] + s.dir[0], c[1] + s.dir[1]]); ang = Math.atan2(q[1] - p[1], q[0] - p[0]); if (ang > Math.PI / 2 + 1e-3) ang -= Math.PI; if (ang < -Math.PI / 2 - 1e-3) ang += Math.PI; }
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(ang); ctx.font = `${s.bold ? 700 : 500} ${s.size}px Arial,sans-serif`; ctx.textAlign = s.anchor === 'start' ? 'left' : s.anchor === 'end' ? 'right' : 'center'; ctx.textBaseline = 'middle';
      if (s.bg) { const w = ctx.measureText(str).width, x0 = s.anchor === 'start' ? 0 : s.anchor === 'end' ? -w : -w / 2; ctx.fillStyle = s.bg; ctx.globalAlpha = .9; ctx.fillRect(x0 - 2, -s.size * .62, w + 4, s.size * 1.24); ctx.globalAlpha = 1; }
      if (s.halo) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(str, 0, 0); }
      ctx.fillStyle = s.col || '#222'; ctx.fillText(str, 0, 0); ctx.restore();
    }
  };
  function stroke(s) { ctx.lineWidth = s.w ?? 1; ctx.strokeStyle = s.col; ctx.setLineDash(s.dash || []); ctx.globalAlpha = s.alpha ?? 1; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]); }
}
function svgPainter(T, u, d2w) {
  const out = [], f = v => v.toFixed(2);
  const st = s => `stroke="${s.col || 'none'}" stroke-width="${f((s.w ?? 1) * u)}"${s.dash ? ` stroke-dasharray="${s.dash.map(d => f(d * u)).join(' ')}"` : ''}${s.alpha != null ? ` stroke-opacity="${s.alpha}"` : ''}`;
  return {
    T, u, d2w, kind: 'svg', out,
    line(a, b, s) { const p = T(a), q = T(b); out.push(`<line x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}" ${st(s)}/>`); },
    poly(pts, s) { if (pts.length < 2) return; out.push(`<path d="M${pts.map(v => T(v).map(f).join(' ')).join('L')}${s.open ? '' : 'Z'}" fill="${s.fill || 'none'}"${s.fill && s.alpha != null ? ` fill-opacity="${s.alpha}"` : ''} fill-rule="evenodd" ${s.col ? st(s) : 'stroke="none"'}/>`); },
    circle(c, r, s) { const p = T(c); out.push(`<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r * u)}" fill="${s.fill || 'none'}" ${s.col ? st(s) : ''}/>`); },
    arc(c, r, a0, a1, s) { const p = T(c), x0 = p[0] + Math.cos(a0) * r * u, y0 = p[1] + Math.sin(a0) * r * u, x1 = p[0] + Math.cos(a1) * r * u, y1 = p[1] + Math.sin(a1) * r * u; out.push(`<path d="M${f(x0)} ${f(y0)}A${f(r * u)} ${f(r * u)} 0 0 ${a1 > a0 ? 1 : 0} ${f(x1)} ${f(y1)}" fill="none" ${st(s)}/>`); },
    text(c, str, s) {
      const p = T(c); let ang = 0; if (s.dir) { const q = T([c[0] + s.dir[0], c[1] + s.dir[1]]); ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; if (ang > 90.1) ang -= 180; if (ang < -90.1) ang += 180; }
      const size = s.size * u, anchor = s.anchor || 'middle', w = textW(str, size), x0 = anchor === 'start' ? 0 : anchor === 'end' ? -w : -w / 2;
      out.push(`<g transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(ang)})">${s.bg ? `<rect x="${f(x0 - u)}" y="${f(-size * .62)}" width="${f(w + 2 * u)}" height="${f(size * 1.24)}" fill="${s.bg}" fill-opacity=".92"/>` : ''}<text x="0" y="${f(size * .35)}" font-family="${SHEET_FONT}" font-size="${f(size)}" font-weight="${s.bold ? 700 : 400}" text-anchor="${anchor}" fill="${s.col || '#222'}"${s.halo ? ` stroke="#fff" stroke-width="${f(.8 * u)}" paint-order="stroke" stroke-linejoin="round"` : ''}>${esc(tr(str))}</text></g>`);
    }
  };
}
/* измеряющий «рисовальщик»: ничего не рисует, а собирает габариты всего нарисованного (в единицах устройства, мм листа) */
function bboxPainter(T, u, d2w) {
  const B = [1e9, 1e9, -1e9, -1e9], add = (x, y) => { if (x < B[0]) B[0] = x; if (y < B[1]) B[1] = y; if (x > B[2]) B[2] = x; if (y > B[3]) B[3] = y; };
  return {
    T, u, d2w, kind: 'svg', out: [], B,
    line(a, b, s) { const p = T(a), q = T(b), h = (s.w ?? 1) * u / 2; add(p[0] - h, p[1] - h); add(p[0] + h, p[1] + h); add(q[0] - h, q[1] - h); add(q[0] + h, q[1] + h); },
    poly(pts, s) { const h = s.col ? (s.w ?? 1) * u / 2 : 0; for (const v of pts) { const p = T(v); add(p[0] - h, p[1] - h); add(p[0] + h, p[1] + h); } },
    circle(c, r, s) { const p = T(c), q = r * u; add(p[0] - q, p[1] - q); add(p[0] + q, p[1] + q); },
    arc(c, r, a0, a1, s) { const p = T(c), q = r * u; add(p[0] - q, p[1] - q); add(p[0] + q, p[1] + q); },
    text(c, str, s) {
      const p = T(c); let ang = 0; if (s.dir) { const q = T([c[0] + s.dir[0], c[1] + s.dir[1]]); ang = Math.atan2(q[1] - p[1], q[0] - p[0]); if (ang > Math.PI / 2 + 1e-3) ang -= Math.PI; if (ang < -Math.PI / 2 - 1e-3) ang += Math.PI; }
      const size = s.size * u, w = textW(str, size) + 2 * u, anchor = s.anchor || 'middle', x0 = anchor === 'start' ? 0 : anchor === 'end' ? -w : -w / 2, hh = size * .62, co = Math.cos(ang), si = Math.sin(ang);
      for (const [x, y] of [[x0, -hh], [x0 + w, -hh], [x0, hh], [x0 + w, hh]]) add(p[0] + x * co - y * si, p[1] + x * si + y * co);
    }
  };
}
/* рисовальщик, который доклеивает цвет элемента ко всем стилям: нужен там, где палитра задана
   набором констант (проёмы), чтобы окраска доходила и до DXF */
function tintPainter(P, rgb) {
  if (!rgb) return P;
  const t = s => ({ ...s, rgb });
  return { ...P, line: (a, b, s) => P.line(a, b, t(s)), poly: (q, s) => P.poly(q, t(s)), circle: (c, r, s) => P.circle(c, r, t(s)), arc: (c, r, a0, a1, s) => P.arc(c, r, a0, a1, t(s)), text: (c, x, s) => P.text(c, x, t(s)) };
}
function dxfPainter(u) {
  const out = [], T = p => p, f = v => (+v).toFixed(1), L = s => s.layer || '0';
  /* окрашенный элемент уходит в DXF истинным цветом (код 420); остальное остаётся ByLayer */
  const CL = s => { const n = rgbInt(s.rgb); return n == null ? [] : ['420', String(n)]; };
  const ln = (a, b, s) => out.push('0', 'LINE', '8', L(s), ...CL(s), '10', f(a[0]), '20', f(a[1]), '30', '0', '11', f(b[0]), '21', f(b[1]), '31', '0');
  return {
    T, u, d2w: 1, kind: 'dxf', out,
    line(a, b, s) { out.push('0', 'LINE', '8', L(s), ...CL(s), '10', f(a[0]), '20', f(a[1]), '30', '0', '11', f(b[0]), '21', f(b[1]), '31', '0'); },
    poly(pts, s) { if ((!s.col && !s.rgb) || pts.length < 2) return; const n = pts.length; for (let i = 0; i < (s.open ? n - 1 : n); i++) ln(pts[i], pts[(i + 1) % n], s); },
    circle(c, r, s) { out.push('0', 'CIRCLE', '8', L(s), ...CL(s), '10', f(c[0]), '20', f(c[1]), '30', '0', '40', f(r * u)); },
    arc(c, r, a0, a1, s) { const d = x => -x * 180 / Math.PI; let A = d(a1), B = d(a0); if (a1 < a0) [A, B] = [B, A]; out.push('0', 'ARC', '8', L(s), ...CL(s), '10', f(c[0]), '20', f(c[1]), '30', '0', '40', f(r), '50', f(A), '51', f(B)); },
    text(c, str, s) { let ang = 0; if (s.dir) { ang = Math.atan2(s.dir[1], s.dir[0]) * 180 / Math.PI; if (ang > 90.1) ang -= 180; if (ang < -90.1) ang += 180; } const h = (s.size || 10) * u * 0.8, j = s.anchor === 'start' ? 0 : s.anchor === 'end' ? 2 : 1; out.push('0', 'TEXT', '8', L(s), ...CL(s), '10', f(c[0]), '20', f(c[1]), '30', '0', '40', f(h), '1', String(str), '50', f(ang), '72', String(j), '73', '2', '11', f(c[0]), '21', f(c[1]), '31', '0'); }
  };
}
/* размещение подписей без наложений (в единицах устройства) */
function placer() {
  const boxes = [];
  const hit = (x, y, w, h) => boxes.some(b => Math.abs(b.x - x) < (b.w + w) / 2 + 2 && Math.abs(b.y - y) < (b.h + h) / 2 + 1);
  return {
    take(x, y, w, h, tries) { for (const [dx, dy] of tries) if (!hit(x + dx, y + dy, w, h)) { boxes.push({ x: x + dx, y: y + dy, w, h }); return [dx, dy]; } return null; },
    add(x, y, w, h) { boxes.push({ x, y, w, h }); }
  };
}
