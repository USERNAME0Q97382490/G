/* © 2026 David Sichynava Все права защищены. */
/* ---------------------------------------------------------------- просмотр замера в VR (WebXR)
   Работает в браузере шлема (Oculus / Meta Quest 2 и 3, Pico, Wolvic) и в любом браузере с WebXR.
   Своего движка не подключаем: это чистый WebGL без зависимостей. Помещение показывается в натуральную
   величину: стены, проёмы, ригели, подиумы и коммуникации. Левый стик — идти, правый — поворот рывком. */
const VR = { session: null, gl: null, prog: null, buf: null, n: 0, pos: [0, 0, 0], yaw: 0, snap: 0, ref: null };
const VR_COL = {
  wall: [0.80, 0.84, 0.89], tri: [0.78, 0.82, 0.87], box: [0.74, 0.79, 0.85], floor: [0.90, 0.90, 0.88],
  beam: [0.75, 0.70, 0.88], podium: [0.62, 0.82, 0.72], contour: [0.80, 0.76, 0.92], hatch: [0.86, 0.84, 0.80],
  door: [0.86, 0.76, 0.56], glass: [0.62, 0.80, 0.88], comm: [0.86, 0.26, 0.70]
};
function vrPossible() { return !!(navigator.xr && window.WebGLRenderingContext); }

/* модель → треугольники в метрах: план X→X, высота Z→Y, план Y→−Z (так «вперёд» совпадает с направлением взгляда) */
function vrMesh(m) {
  const faces = C.solids(m, S.cfg, {}), xs = [], ys = [];
  for (const w of m.walls) for (const p of [w.a, w.b]) { xs.push(p[0]); ys.push(p[1]); }
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const V = p => [(p[0] - cx) / 1000, (p[2] || 0) / 1000, -(p[1] - cy) / 1000];
  const out = [];
  const add = (a, b, c, col) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / L, n[1] / L, n[2] / L];
    for (const p of [a, b, c]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  };
  for (const f of faces) {
    const col = VR_COL[f.col] || VR_COL.wall, pts = f.p.map(V);
    for (let i = 1; i < pts.length - 1; i++) { add(pts[0], pts[i], pts[i + 1], col); add(pts[0], pts[i + 1], pts[i], col); }
  }
  for (const l of m.loops.filter(q => q.kind === 'room' && q.closed)) {   // пол помещения, чтобы было на чём стоять
    const poly = C.loopPoly(l, m.walls).map(p => V([p[0], p[1], 2]));
    for (let i = 1; i < poly.length - 1; i++) add(poly[0], poly[i], poly[i + 1], VR_COL.floor);
  }
  return new Float32Array(out);
}
const VR_VS = `attribute vec3 aP, aN, aC; uniform mat4 uProj, uView; varying vec3 vN, vC;
void main(){ vN = aN; vC = aC; gl_Position = uProj * uView * vec4(aP, 1.0); }`;
const VR_FS = `precision mediump float; varying vec3 vN, vC;
void main(){ float d = 0.55 + 0.45 * abs(dot(normalize(vN), normalize(vec3(0.35, 0.85, 0.4)))); gl_FragColor = vec4(vC * d, 1.0); }`;
function vrProgram(gl) {
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VR_VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, VR_FS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
/* матрица вида: поворот игрока вокруг вертикали и его смещение, затем матрица глаза от шлема */
function vrView(eye, pos, yaw) {
  const c = Math.cos(-yaw), s = Math.sin(-yaw);
  const R = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, -(c * pos[0] - s * pos[2]), -pos[1], -(s * pos[0] + c * pos[2]), 1];
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let k = 0; k < 4; k++) v += eye[k * 4 + j] * R[i * 4 + k]; o[i * 4 + j] = v; }
  return o;
}
async function startVR() {
  if (!vrPossible()) return status('Этот браузер не умеет WebXR. Откройте страницу в браузере шлема (Meta Quest 2 или 3) — кнопка «VR» появится там.', true);
  if (!S.model || !S.model.walls.length) return status('Сначала откройте замер или учебный объект.', true);
  let ok = false; try { ok = await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { }
  if (!ok) return status('Шлем не найден. Откройте эту же страницу в браузере Meta Quest — там кнопка «VR» запустит просмотр.', true);
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { xrCompatible: true, antialias: true });
    await gl.makeXRCompatible();
    const prog = vrProgram(gl), data = vrMesh(S.model), buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = { P: gl.getAttribLocation(prog, 'aP'), N: gl.getAttribLocation(prog, 'aN'), C: gl.getAttribLocation(prog, 'aC'), proj: gl.getUniformLocation(prog, 'uProj'), view: gl.getUniformLocation(prog, 'uView') };
    Object.assign(VR, { session, gl, prog, buf, n: data.length / 9, pos: [0, 0, 0], yaw: 0, snap: 0 });
    session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
    VR.ref = await session.requestReferenceSpace('local-floor').catch(() => session.requestReferenceSpace('local'));
    session.addEventListener('end', () => { VR.session = null; status('Просмотр в VR закончен.'); });
    let last = 0;
    const frame = (t, xf) => {
      if (!VR.session) return;
      VR.session.requestAnimationFrame(frame);
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      for (const src of VR.session.inputSources) {   // левый стик — идти, правый — поворот рывком по 30°
        const ax = src.gamepad?.axes; if (!ax || ax.length < 4) continue;
        const x = ax[2] || ax[0], y = ax[3] || ax[1];
        if (src.handedness === 'right') { if (Math.abs(x) > 0.7) { if (!VR.snap) { VR.yaw += Math.sign(x) * Math.PI / 6; VR.snap = 1; } } else VR.snap = 0; continue; }
        if (Math.abs(x) < 0.12 && Math.abs(y) < 0.12) continue;
        const sp = 1.6 * dt, c = Math.cos(VR.yaw), s = Math.sin(VR.yaw);
        VR.pos[0] += (x * c - (-y) * s) * sp; VR.pos[2] += (x * s + (-y) * c) * sp;
      }
      const pose = xf.getViewerPose(VR.ref); if (!pose) return;
      const layer = VR.session.renderState.baseLayer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.enable(gl.DEPTH_TEST); gl.clearColor(0.09, 0.11, 0.14, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const st = 36; for (const [a, off] of [[loc.P, 0], [loc.N, 12], [loc.C, 24]]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, st, off); }
      for (const v of pose.views) {
        const vp = layer.getViewport(v); gl.viewport(vp.x, vp.y, vp.width, vp.height);
        gl.uniformMatrix4fv(loc.proj, false, v.projectionMatrix);
        gl.uniformMatrix4fv(loc.view, false, vrView(v.transform.inverse.matrix, VR.pos, VR.yaw));
        gl.drawArrays(gl.TRIANGLES, 0, VR.n);
      }
    };
    session.requestAnimationFrame(frame);
    status(`VR: помещения показаны в натуральную величину, треугольников ${Math.round(data.length / 27)}. Левый стик — идти, правый — поворот.`);
  } catch (e) { status('Не удалось запустить VR: ' + (e?.message || e), true); }
}

/* ---------------------------------------------------------------- API для встраивания в сайт.
   Страницу можно открыть в iframe и управлять ею сообщениями, либо звать те же методы из своего кода. */
const FM4 = {
  version: () => '{{VERSION}}',
  model: () => S.model,
  project: () => projectData(),
  load: p => { loadProject(typeof p === 'string' ? p : JSON.stringify(p)); return true; },
  openDXF: list => { load(list.map(x => C.makeFile(x.name, x.text))); return S.files.length; },
  sheets: () => withLang(() => { const l = sheetList(); return l.map((s, i) => ({ title: tr(s.title), group: tr(s.group), scale: s.scale, svg: sheetSVG(s, i, l.length) })); }),
  solids: () => C.solids(S.model, S.cfg, {}),
  rooms: () => S.model.loops.filter(l => l.kind === 'room').map(l => ({ id: l.id, name: l.name, area: l.area, h: l.h, closed: l.closed, poly: C.loopPoly(l, S.model.walls) })),
  comms: () => S.model.comms.map(c => ({ id: c.id, type: c.type, surface: c.surface, z: c.z, p: c.p || null, wall: c.wall || null })),
  vr: () => startVR(),
  vrReady: () => vrPossible()
};
window.FM4 = FM4;
window.addEventListener('message', async e => {
  const d = e.data; if (!d || typeof d !== 'object' || !/^4meter:/.test(d.type || '')) return;
  const name = d.type.slice(7), fn = FM4[name];
  let res = null, err = null;
  try { res = fn ? await fn(d.payload) : (err = 'неизвестный метод: ' + name); } catch (x) { err = String(x?.message || x); }
  e.source?.postMessage({ type: '4meter:result', id: d.id, method: name, result: err ? null : res, error: err }, '*');
});
