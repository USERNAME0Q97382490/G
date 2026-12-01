/* © 2026 David Sichynava Все права защищены. */
'use strict';
/* ==========================================================================
   ЯДРО v11 — без DOM. DXF Leica → помещения → стены → проёмы → коммуникации.
   Все размеры в мм. Мировая система: XY плана, Z — от пола своего помещения.
   ========================================================================== */
const CORE = (() => {
const D2R = Math.PI / 180;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const normPi = a => { a %= Math.PI; return a < 0 ? a + Math.PI : a; };
const angDiff = (a, b) => { const d = Math.abs(normPi(a) - normPi(b)); return Math.min(d, Math.PI - d); };
const dirU = t => [Math.cos(t), Math.sin(t)];
const dirN = t => [-Math.sin(t), Math.cos(t)];
let seq = 0; const uid = p => p + (++seq).toString(36) + Math.random().toString(36).slice(2, 6);
