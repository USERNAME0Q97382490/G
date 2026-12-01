/* © 2026 David Sichynava Все права защищены. */
/* ------------------------------------------------------------ учебный объект (синтетика Leica) */
function demoFiles() {
  let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647 - 0.5;
  const rooms = [
    { name: 'Гостиная', poly: [[0, 0], [7800, 0], [7800, 5600], [3000, 5600], [3000, 4200], [0, 4200]], H: 2810 },
    { name: 'Спальня', poly: [[8000, 0], [12000, 0], [12000, 4400], [8000, 4400]], H: 2805 },
    { name: 'Коридор', poly: [[0, 4350], [2850, 4350], [2850, 7600], [0, 7600]], H: 2790 },
    { name: 'Санузел', poly: [[3000, 5720], [5200, 5720], [5200, 7600], [3000, 7600]], H: 2600 }
  ];
  const doors = [ // [комнаты, стена: точка-a, точка-b]
    { r: [0, 2], a: [900, 4200], b: [1700, 4200], a2: [900, 4350], b2: [1700, 4350] },
    { r: [2, 3], a: [2850, 6400], b: [2850, 7100], a2: [3000, 6400], b2: [3000, 7100] },
    { r: [0, 1], a: [7800, 3200], b: [7800, 4000], a2: [8000, 3200], b2: [8000, 4000] }
  ];
  const windows = [{ r: 0, a: [1500, 0], b: [3300, 0], out: [0, -1] }, { r: 0, a: [4800, 0], b: [6600, 0], out: [0, -1] }, { r: 1, a: [9000, 0], b: [11000, 0], out: [0, -1] }];
  // коммуникации сняты контуром (подрозетник, вывод) — как в реальном замере Leica; mark: true — крестик режима «точка» (метка)
  const comms = [{ r: 0, p: [0, 1200], z: 300, n: [1, 0] }, { r: 0, p: [0, 2400], z: 300, n: [1, 0] }, { r: 0, p: [2600, 4200], z: 900, n: [0, -1] }, { r: 0, p: [7800, 1500], z: 1100, n: [-1, 0] }, { r: 0, p: [4000, 5600], z: 2300, n: [0, -1] }, { r: 0, p: [5200, 2600], z: 2810, n: null, mark: true }, { r: 1, p: [12000, 2000], z: 300, n: [-1, 0] }, { r: 1, p: [9500, 4400], z: 1000, n: [0, -1] }, { r: 3, p: [5200, 6300], z: 500, n: [-1, 0] }, { r: 3, p: [4300, 7600], z: 150, n: [0, -1] }, { r: 3, p: [3700, 6500], z: 0, n: null, mark: true }, { r: 2, p: [0, 6000], z: 1600, n: [1, 0] }];
  return rooms.map((rm, ri) => {
    const ang = (ri * 37 + 11) * D2R, ox = 300 + ri * 900, oy = -700 + ri * 400, fz = -1350 - ri * 40, shear = 0.004 + ri * 0.002;
    const T = (p, z) => { const x0 = p[0] + p[1] * shear + R() * 6, y0 = p[1] + R() * 6, c = Math.cos(ang), s = Math.sin(ang); return [c * x0 - s * y0 + ox, s * x0 + c * y0 + oy, z + fz]; };
    const T0 = (p, z) => { const c = Math.cos(ang), s = Math.sin(ang), x0 = p[0] + p[1] * shear; return [c * x0 - s * p[1] + ox, s * x0 + c * p[1] + oy, z + fz]; };
    const out = []; const line = (a, b) => out.push(`0\nLINE\n8\nLeica\n10\n${a[0].toFixed(1)}\n20\n${a[1].toFixed(1)}\n30\n${a[2].toFixed(1)}\n11\n${b[0].toFixed(1)}\n21\n${b[1].toFixed(1)}\n31\n${b[2].toFixed(1)}`);
    const cross = (p, z, n) => { const sz = 50; const P = T0(p, z); if (n) { const t = [-n[1], n[0]]; const a = T0([p[0] - t[0] * sz, p[1] - t[1] * sz], z), b = T0([p[0] + t[0] * sz, p[1] + t[1] * sz], z); line(a, b); line([P[0], P[1], P[2] - sz], [P[0], P[1], P[2] + sz]); } else { line(T0([p[0] - sz, p[1]], z), T0([p[0] + sz, p[1]], z)); line(T0([p[0], p[1] - sz], z), T0([p[0], p[1] + sz], z)); } };
    // контур коммуникации (подрозетник, вывод) 70×70: в плоскости стены или горизонтально у пола/потолка
    const box = (p, z, n) => { const h = 35; if (n) { const t = [-n[1], n[0]], a = [p[0] - t[0] * h, p[1] - t[1] * h], b = [p[0] + t[0] * h, p[1] + t[1] * h]; const q = [[a, z - h], [b, z - h], [b, z + h], [a, z + h]]; q.forEach((v, k) => { const w = q[(k + 1) % 4]; line(T0(v[0], v[1]), T0(w[0], w[1])); }); } else { const q = [[p[0] - h, p[1] - h], [p[0] + h, p[1] - h], [p[0] + h, p[1] + h], [p[0] - h, p[1] + h]]; q.forEach((v, k) => line(T0(v, z), T0(q[(k + 1) % 4], z))); } };
    const H = rm.H, poly = rm.poly, n = poly.length, cz = H + R() * 8;
    const V = poly.map(p => [T(p, 0), T(p, cz)]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = poly[i], B = poly[j];
      line(V[i][1], V[j][1]); line(V[i][0], V[i][1]);
      // пол с разрывами дверей
      const cuts = [];
      for (const d of doors) { const k = d.r.indexOf(ri); if (k < 0) continue; const da = k ? d.a2 : d.a, db = k ? d.b2 : d.b; const on = p => Math.abs((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) < 1 && p[0] >= Math.min(A[0], B[0]) - 1 && p[0] <= Math.max(A[0], B[0]) + 1 && p[1] >= Math.min(A[1], B[1]) - 1 && p[1] <= Math.max(A[1], B[1]) + 1; if (on(da) && on(db)) cuts.push([da, db]); }
      const L = dist(A, B), sOf = p => dist(A, p);
      const cs = cuts.map(([a, b]) => [Math.min(sOf(a), sOf(b)), Math.max(sOf(a), sOf(b))]).sort((a, b) => a[0] - b[0]);
      let s = 0; const at = t => [A[0] + (B[0] - A[0]) * t / L, A[1] + (B[1] - A[1]) * t / L];
      for (const [c0, c1] of cs) { line(s ? T0(at(s), 0) : V[i][0], T0(at(c0), 0)); line(T0(at(c0), 0), T0(at(c0), 2050)); line(T0(at(c1), 0), T0(at(c1), 2050)); line(T0(at(c0), 2050), T0(at(c1), 2050)); s = c1; }
      line(s ? T0(at(s), 0) : V[i][0], V[j][0]);
    }
    for (const w of windows.filter(w => w.r === ri)) { const o = w.out.map(v => v * 160), a = [w.a[0] + o[0], w.a[1] + o[1]], b = [w.b[0] + o[0], w.b[1] + o[1]]; line(T0(a, 850), T0(b, 850)); line(T0(a, 2350), T0(b, 2350)); line(T0(a, 850), T0(a, 2350)); line(T0(b, 850), T0(b, 2350)); }
    for (const c of comms.filter(c => c.r === ri)) { const z = c.z === rm.H ? cz : c.z; c.mark ? cross(c.p, z, c.n) : box(c.p, z, c.n); }
    if (ri === 1) { // ригель снят двумя рёбрами низа, торцы не сняты (как на реальных замерах)
      line(T0([8000, 1800], 2500), T0([12000, 1800], 2500)); line(T0([8000, 2150], 2500), T0([12000, 2150], 2500));
    }
    if (ri === 2) { // ригель обведён контуром в плоскости потолка
      const c = [[0, 5800], [2850, 5800], [2850, 6100], [0, 6100]]; c.forEach((p, i) => line(T0(p, cz), T0(c[(i + 1) % 4], cz)));
    }
    if (ri === 0) { // швы плитки, линейный светильник, ригель, подрозетник квадратом, спот
      line(T0([500, 1500], 0), T0([7300, 1500], 0)); line(T0([500, 2800], 0), T0([7300, 2800], 0)); line(T0([4000, 300], 0), T0([4000, 3900], 0));
      const led = [[1500, 3000], [6000, 3000], [6000, 3035], [1500, 3035]]; led.forEach((p, i) => line(T0(p, cz), T0(led[(i + 1) % 4], cz)));
      line(T0([7400, 0], 2480), T0([7400, 5600], 2480));
      const bm = [[2600, 0], [2950, 0], [2950, 4200], [2600, 4200]]; bm.forEach((p, i) => line(T0(p, 2450), T0(bm[(i + 1) % 4], 2450)));
      const sq = [[3165, 265], [3235, 265], [3235, 335], [3165, 335]]; sq.forEach((p, i) => { const q = sq[(i + 1) % 4]; line(T0([0, p[0]], p[1]), T0([0, q[0]], q[1])); });
      const sp = [[2500, 1000], [2580, 1000], [2580, 1080], [2500, 1080]]; sp.forEach((p, i) => line(T0(p, cz), T0(sp[(i + 1) % 4], cz)));
    }
    for (const d of doors) { const k = d.r.indexOf(ri); if (k < 0) continue; const mx = (d.a[0] + d.b2[0]) / 2, my = (d.a[1] + d.b2[1]) / 2; const pts = [[[mx, my], 0], [d.a, 1000], [[(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2], 2050]]; for (const [p, z] of pts) { const P = T0(p, z); line([P[0] - 30, P[1], P[2]], [P[0] + 30, P[1], P[2]]); line([P[0], P[1] - 30, P[2]], [P[0], P[1] + 30, P[2]]); } }
    // соседняя точка связки должна совпадать в мире: координаты точек связки задаются без сдвига (T0)
    return { name: `${String(ri + 1).padStart(2, '0')}_${rm.name}.dxf`, text: `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${out.join('\n')}\n0\nENDSEC\n0\nEOF\n` };
  });
}
