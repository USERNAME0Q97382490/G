/* © 2026 David Sichynava Все права защищены. */
function area(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function centroid(pts) {
  const A = area(pts); if (Math.abs(A) < 1) { let x = 0, y = 0; pts.forEach(p => { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; }
  let cx = 0, cy = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], f = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f; }
  return [cx / (6 * A), cy / (6 * A)];
}
function inside(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function percentile(arr, q) { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; }
function median(arr) { return percentile(arr, 0.5); }
function segProj(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (!l2) return { t: 0, d: dist(p, a), q: a }; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)), q = [a[0] + dx * t, a[1] + dy * t]; return { t, d: dist(p, q), q }; }
/* прямая n·p = c */
function intersect(t1, c1, t2, c2) {
  const n1 = dirN(t1), n2 = dirN(t2), det = n1[0] * n2[1] - n1[1] * n2[0];
  if (Math.abs(det) < 1e-9) return null;
  return [(c1 * n2[1] - n1[1] * c2) / det, (n1[0] * c2 - c1 * n2[0]) / det];
}
function mergeIntervals(iv, gap = 0) {
  const s = iv.map(v => [Math.min(v[0], v[1]), Math.max(v[0], v[1])]).sort((a, b) => a[0] - b[0]), out = [];
  for (const v of s) { const l = out[out.length - 1]; if (l && v[0] <= l[1] + gap) l[1] = Math.max(l[1], v[1]); else out.push([...v]); }
  return out;
}
