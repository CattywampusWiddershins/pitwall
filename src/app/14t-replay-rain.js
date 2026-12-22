/*
  Rain in the 3D replay. When it rained in the race, the sky turns grey and the light goes flat, the track gets wet and
  shines (the cars are mirrored in it), the cars throw up spray, rain falls past the camera and drops sit on the lens
  in the onboard shots.

  When it rained comes from the weather the game sent while the race was recorded (none, light cloud, overcast, light
  rain, heavy rain, storm). A race without it (an older recording, a reconstruction, a prediction) goes by the tyres:
  the rain starts 2 to 5 laps before most of the field is on intermediates or wets, and stops 2 to 5 laps before they
  go back to slicks. The track gets wet within a minute or so of the rain and takes several laps to dry.
*/
const RN = { plan: null, key: '', u: null, W: null };
const RN_SKY = [0, 0.1, 0.35, 0.8, 0.92, 1], RN_RAIN = [0, 0, 0, 0.45, 0.8, 1]; /* (by the game's weather: how grey the sky is, how hard it rains) */
/** The uniforms the ground, the sky and the rain share: how wet the track is, and the cars mirrored in it. */
function rnU() {
  return RN.u ||= { uWet: { value: 0 }, uOv: { value: 0 }, uRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uRon: { value: 0 } };
}
const rnHash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** The race's weather, a value a second: { t0, sky, rain, wet } (each 0 to 1), or null for a dry race. */
function rnPlan(D) {
  const smp = D?.samples; if (!smp?.length) return null; const t0 = smp[0].t, t1 = smp[smp.length - 1].t, n = Math.max(2, Math.ceil(t1 - t0) + 2);
  const sky = new Float32Array(n), rain = new Float32Array(n), wet = new Float32Array(n);
  let had = false; { let w = null, k = 0; for (let j = 0; j < n; j++) { const T = t0 + j; while (k < smp.length && smp[k].t <= T) { if (smp[k].w && smp[k].w.now != null) { w = smp[k].w.now; had = true; } k++; } if (w != null) { sky[j] = RN_SKY[w] ?? 0; rain[j] = RN_RAIN[w] ?? 0; } } }
  if (!had) { /* (no weather recorded: from the tyres) */
    const laps = D.meta?.totalLaps || Math.max(1, ...smp[smp.length - 1].f.map(x => x[2] || 0)), lapT = Math.max(60, (t1 - t0) / laps), early = (2 + Math.floor(rnHash(String(D.meta?.key || '').length + laps) * 4)) * lapT;
    const on = smp.map(S => { const f = S.f.filter(x => x[7] !== 3 && x[9] != null); if (f.length < 3) return 0; const w = f.filter(x => x[9] === 7 || x[9] === 8).length / f.length, full = f.filter(x => x[9] === 8).length / f.length; return w >= 0.5 ? (full >= 0.4 ? 1 : 0.55) : 0; });
    const runs = []; let a = -1; for (let k = 0; k <= smp.length; k++) { const v = k < smp.length ? on[k] : 0; if (v && a < 0) a = k; if (!v && a >= 0) { runs.push([smp[a].t, smp[k - 1].t, Math.max(...on.slice(a, k))]); a = -1; } }
    if (!runs.length) return null;
    for (const [ra, rb, h] of runs) { const s0 = ra <= t0 + 30 ? t0 : ra - early, s1 = rb >= t1 - 30 ? t1 : rb - early; for (let j = Math.max(0, Math.floor(s0 - t0)); j < n && t0 + j <= s1; j++) { rain[j] = Math.max(rain[j], h); sky[j] = Math.max(sky[j], 1); } }
    for (let j = 0; j < n; j++) if (!sky[j]) { let d = Infinity; for (const [ra, rb] of runs) d = Math.min(d, Math.abs(t0 + j - (ra - early)), Math.abs(t0 + j - (rb - early))); if (d < 120) sky[j] = 0.7 * (1 - d / 120); } /* (the clouds come before and stay a little after) */
  }
  if (!rain.some(x => x > 0) && !sky.some(x => x > 0.3)) return null;
  /* the sky changes over a minute; the track gets wet in about a minute of heavy rain and dries over several laps */
  const sm = Float32Array.from(sky); for (let j = 0; j < n; j++) { let s = 0, c = 0; for (let k = Math.max(0, j - 30); k <= Math.min(n - 1, j + 30); k++) { s += sky[k]; c++; } sm[j] = s / c; }
  const lapT = Math.max(60, (t1 - t0) / Math.max(1, D.meta?.totalLaps || 50)); let w = rain[0] > 0 ? Math.min(1, 0.55 + rain[0] * 0.5) : 0;
  for (let j = 0; j < n; j++) { const r = rain[j], to = r > 0 ? Math.min(1, 0.55 + r * 0.5) : 0; if (to > w) w = Math.min(to, w + r / 60); else if (to < w) w = Math.max(to, w - 1 / (lapT * 5)); wet[j] = w; }
  return { t0, n, sky: sm, rain, wet };
}
/** The weather at race time t: { sky, rain, wet }. */
function rnAt(t) {
  const D = (R3.clip?.rp || RP)?.data, key = D?.meta?.key || ''; if (RN.key !== key) { RN.key = key; RN.plan = null; try { RN.plan = rnPlan(D); } catch (e) { console.warn('rain', e); } }
  const P = RN.plan; if (!P) return { sky: 0, rain: 0, wet: 0 }; const x = Math.max(0, Math.min(P.n - 1.001, t - P.t0)), j = Math.floor(x), u = x - j, L = (a) => a[j] + (a[j + 1] - a[j]) * u;
  return { sky: L(P.sky), rain: L(P.rain), wet: L(P.wet) };
}
/** What the rain needs in a world, made the first time it rains there: the spray, the falling rain, the mirror picture, the grey sky's reflections. */
function rnWorld(W) {
  if (RN.W === W) return RN.G; RN.W = W; const G = RN.G = {}, bin = W.bin;
  const N = 22 * 3 * 32, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute('s', new THREE.BufferAttribute(new Float32Array(N), 1));
  G.spray = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uK: { value: 600 }, uC: { value: new THREE.Color(0.6, 0.62, 0.65) } },
    vertexShader: 'attribute float a, s; varying float vA; uniform float uK; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = a * smoothstep(3.0, 14.0, -mv.z); gl_PointSize = min(520.0, s * uK / -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vA; uniform vec3 uC; void main() { vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; float a = vA * smoothstep(1.0, 0.1, r) * (0.75 + 0.25 * sin(p.x * 9.0 + p.y * 7.0)); if (a < 0.003) discard; gl_FragColor = vec4(uC, a); }' }));
  G.spray.frustumCulled = false; G.spray.renderOrder = 5; G.spray.visible = false; bin.push(g, G.spray.material);
  const M = 4000, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 6), 3));
  G.drops = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xb8c0cc, transparent: true, opacity: 0.3, depthWrite: false })); G.drops.frustumCulled = false; G.drops.renderOrder = 6; G.drops.visible = false; bin.push(lg, G.drops.material);
  G.seed = Array.from({ length: M }, (_, i) => [rnHash(i), rnHash(i + 1e4), rnHash(i + 2e4)]);
  W.S.add(G.spray, G.drops); for (const l of [W.sun, W.hemi, W.rim]) l.layers.enable(RN_LAYER); if (W.scn?.sky) W.scn.sky.layers.enable(RN_LAYER);
  G.rt = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: true }); bin.push(G.rt); G.vc = new THREE.PerspectiveCamera(); G.vc.layers.set(RN_LAYER);
  return G;
}
const RN_LAYER = 3; /* (what's mirrored in the wet track: the cars and the sky) */
/** The grey sky's reflections, for the cars' paint: made once a world, the first time the sky clouds over. */
function rnEnv(W, G) {
  if (G.env !== undefined) return G.env; G.env = null; const V = W.scn; if (!V || V.night) return null;
  const sc = new THREE.Scene(), s2 = new THREE.Mesh(V.sky.geometry, V.sky.material.clone()); s2.material.uniforms = { ...V.sky.material.uniforms, uOv: { value: 1 } }; s2.scale.setScalar(0.01); sc.add(s2);
  const R = R3.R, tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; const gen = new THREE.PMREMGenerator(R); G.env = gen.fromScene(sc, 0.02, 0.1, 100).texture; gen.dispose(); R.toneMapping = tm; s2.material.dispose(); W.bin.push(G.env); return G.env;
}
/** Swaps what everything reflects: the grey sky's in the rain, the clear one's out of it. */
function rnSwapEnv(W, to) {
  if (!to || R3.env === to) return; const was = R3.env; R3.env = to; const seen = new Set();
  W.S.traverse(q => { for (const m of [].concat(q.material || [])) if (m.envMap === was && !seen.has(m)) { seen.add(m); m.envMap = to; m.needsUpdate = true; } });
}
/**
 * Each picture, just before it's drawn: the light, the sky, the wet track and its mirror picture, the spray and the
 * rain, by the weather at this moment. f: the car in view; onb: from a seat.
 */
function rnDraw(W, S, t, cam, f, onb) {
  const U = rnU(), A = rnAt(t), G = (A.sky > 0.01 || A.wet > 0.01 || RN.W === W) ? rnWorld(W) : null; U.uOv.value = A.sky; U.uWet.value = A.wet; U.uRon.value = 0;
  if (!G) return; const B = W.rnBase && !(W.scn && W.rnBase.lit !== W.lit) ? W.rnBase : (W.rnBase = { lit: W.lit, sun: W.sun.intensity, hemi: W.hemi.intensity, rim: W.rim.intensity, hc: W.hemi.color.clone(), fog: W.S.fog.color.clone() });
  const o = A.sky; W.sun.intensity = B.sun * (1 - 0.95 * o); W.hemi.intensity = B.hemi * (1 + 0.35 * o); W.rim.intensity = B.rim * (1 - 0.6 * o); W.hemi.color.copy(B.hc).lerp(new THREE.Color(0.75, 0.78, 0.82), o);
  if (W.scn && !W.scn.night) W.S.fog.color.copy(B.fog).lerp(new THREE.Color(0.24, 0.25, 0.27), o);
  if (A.rain > 0) { const r = A.rain; W.S.fog.near = Math.min(W.S.fog.near, 400 - 360 * r); W.S.fog.far = Math.min(W.S.fog.far, 7500 - 6000 * r); }
  if (W.scn && !W.scn.night) { G.dry ||= R3.env; rnSwapEnv(W, o > 0.5 ? rnEnv(W, G) : G.dry); } /* (the paint reflects a grey sky) */
  /* the spray: behind each car going quickly on a wet track, as the car went, rising and spreading as it hangs */
  const sp = G.spray.geometry, P = sp.attributes.position.array, AL = sp.attributes.a.array, Z = sp.attributes.s.array, AG = 32, DT = 0.04; let n = 0;
  if (A.wet > 0.15) {
    const at = []; for (let k = 0; k < AG; k++) at.push(S.poses(W, t - k * DT)); const cp = cam.position;
    for (const c of R3.drawn) { if (!c.on) continue; const p0 = at[0].get(c.i), p1 = at[3].get(c.i); if (!p0 || !p1 || Math.hypot(p0.x - cp.x, p0.z - cp.z) > 400) continue; const v = Math.hypot(p0.x - p1.x, p0.z - p1.z) / (3 * DT), fv = Math.max(0, Math.min(1, (v - 12) / 50)) * Math.min(1, (A.wet - 0.15) * 2); if (fv <= 0) continue;
      for (let k = 1; k < AG; k++) { const p = at[k].get(c.i); if (!p) continue; const u = k / AG, hx = p.dx, hz = p.dz, gy = r3Ground(W, p, 0, 0);
        for (let w = 0; w < 3; w++) { const side = w === 2 ? 0 : w ? 0.72 : -0.72, j = c.i * 1000 + k * 3 + w, spread = (0.25 + 2.6 * u) * (rnHash(j) - 0.5) * 2, up = 0.25 + (1.4 + rnHash(j + 7)) * Math.sqrt(u) * 1.6, back = -2.1 - 4 * u;
          P[n * 3] = p.x + hx * back - hz * (side + spread); P[n * 3 + 1] = gy + up; P[n * 3 + 2] = p.z + hz * back + hx * (side + spread);
          AL[n] = fv * (w === 2 ? 0.34 : 0.42) * Math.pow(1 - u, 1.6) * Math.min(1, k / 3); Z[n] = (w === 2 ? 1.6 : 1.2) + 9 * u; n++; } } }
  }
  for (let i = n; i < AL.length; i++) AL[i] = 0; G.spray.visible = n > 0; if (n) { sp.attributes.position.needsUpdate = sp.attributes.a.needsUpdate = sp.attributes.s.needsUpdate = true; G.spray.material.uniforms.uK.value = R3.R.domElement.height * cam.projectionMatrix.elements[5] / 2; G.spray.material.uniforms.uC.value.setRGB(0.6, 0.62, 0.65).multiplyScalar(W.scn?.night ? 0.35 : 1); }
  /* the rain falling past the camera */
  G.drops.visible = A.rain > 0.02; if (G.drops.visible) { const L = G.drops.geometry.attributes.position.array, cp = cam.position, box = onb ? 30 : 70, fall = 22, len = 0.9; G.drops.material.opacity = 0.12 + 0.25 * A.rain;
    const m = Math.round(G.seed.length * Math.min(1, 0.3 + A.rain)); G.seed.forEach(([a, b, c2], i) => { if (i >= m) { L.fill(0, i * 6, i * 6 + 6); return; } const x = cp.x + (a - 0.5) * box, z = cp.z + (c2 - 0.5) * box, y = cp.y - 14 + (((b * 30 - t * fall) % 30) + 30) % 30; L[i * 6] = x; L[i * 6 + 1] = y; L[i * 6 + 2] = z; L[i * 6 + 3] = x + 0.08; L[i * 6 + 4] = y + len; L[i * 6 + 5] = z + 0.05; });
    G.drops.geometry.attributes.position.needsUpdate = true; }
  /* the wet track's mirror picture: the cars and the sky seen from below the track, at the height of the car in view */
  const h = f ? f.g.position.y : null; if (A.wet > 0.05 && h != null && cam.position.y - h < 250) rnMirror(W, G, cam, h, U);
}
/** Draws the cars and the sky mirrored in a level road at height h, for the wet track to show. */
function rnMirror(W, G, cam, h, U) {
  const R = R3.R, sz = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(16, Math.round(sz.x / 2)), hh = Math.max(16, Math.round(sz.y / 2)); if (G.rt.width !== w || G.rt.height !== hh) G.rt.setSize(w, hh);
  for (const c of R3.drawn) if (!c.g.userData.rn) { c.g.userData.rn = true; c.g.traverse(q => q.layers.enable(RN_LAYER)); }
  const vc = G.vc, d = cam.getWorldDirection(new THREE.Vector3()), p = cam.position, tg = p.clone().addScaledVector(d, 10);
  vc.position.set(p.x, 2 * h - p.y, p.z); vc.up.set(cam.up.x, -cam.up.y, cam.up.z); vc.lookAt(tg.x, 2 * h - tg.y, tg.z); vc.projectionMatrix.copy(cam.projectionMatrix); vc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); vc.updateMatrixWorld();
  const sky = W.scn?.sky, was = sky?.position.clone(); if (sky) sky.position.copy(vc.position);
  const au = R.shadowMap.autoUpdate, rt0 = R.getRenderTarget(); R.shadowMap.autoUpdate = false; R.setRenderTarget(G.rt); R.clear(); R.render(W.S, vc); R.setRenderTarget(rt0); R.shadowMap.autoUpdate = au; if (sky) sky.position.copy(was);
  U.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse); U.uRefl.value = G.rt.texture; U.uRon.value = 1;
}
/** After the picture: drops on the lens, from a seat in the rain. They come and go, and some run down. */
function rnLens(onb, t) {
  const A = RN.W === R3.world && RN.plan ? rnAt(t) : null; if (!onb || !A || A.rain < 0.05) return; const R = R3.R, G = RN.G;
  if (!G.lens) { const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; G.lens = { cv, g: cv.getContext('2d'), tex, scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; G.lens.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))); W_bin(G.lens); }
  const { cv, g } = G.lens, Wp = cv.width, Hp = cv.height; g.clearRect(0, 0, Wp, Hp); const nD = Math.round(30 + 50 * A.rain);
  for (let k = 0; k < nD; k++) { const per = 2 + 4 * rnHash(k * 7.1), cyc = Math.floor((t + per * rnHash(k * 3.3)) / per), age = (t + per * rnHash(k * 3.3)) / per - cyc, s = k * 131 + cyc * 17, run = rnHash(s + 5) < 0.18;
    const x = rnHash(s) * Wp, y = (rnHash(s + 1) + (run ? age * 0.25 : 0)) * Hp, r = (0.004 + rnHash(s + 2) * rnHash(s + 3) * 0.02) * Hp, al = Math.min(1, age * 6, (1 - age) * 4);
    g.globalAlpha = al; const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.4, 'rgba(170,180,190,0.2)'); gr.addColorStop(0.82, 'rgba(15,17,20,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0.35)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * (run ? 1.6 : 1.05), 0, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1; G.lens.tex.needsUpdate = true; const ac = R.autoClear; R.autoClear = false; R.render(G.lens.scene, G.lens.cam); R.autoClear = ac;
}
const W_bin = (L) => { const W = RN.W; if (!W) return; L.scene.traverse(q => { if (q.geometry) W.bin.push(q.geometry); if (q.material) W.bin.push(q.material); }); W.bin.push(L.tex); };
