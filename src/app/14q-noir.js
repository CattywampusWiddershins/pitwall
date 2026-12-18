/* Pitwall — the title sequence's racing shots (dev mode). Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  Between the drivers of the extended highlights' title sequence: short shots of racing, filmed in the 3D replay but
  stripped to black, white and red. Every car plain gloss black, the track only its asphalt, black and glossy, fading
  into black; everything else gone. A white light from above, a red one low from the side, and the gloss shows a red
  glow along the horizon with a thin white line over it. The camera is close and low, as a title sequence's is.
  A part of a clip with { noir: { cam } } is one of these; nothing changes anywhere else.
*/
const NOIR = { mats: null, env: null };
const NOIR_CAMS = ['side', 'front', 'wheel', 'top', 'rear'];
/** The shine the black takes: a red glow along the horizon, a thin white line above it, black everywhere else. */
function noirEnv() {
  if (NOIR.env) return NOIR.env; const es = new THREE.Scene(); es.background = new THREE.Color(0x000000);
  const band = (col, y, h, ring = true) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, h, 48, 1, true), new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide })); m.position.y = y; if (ring) es.add(m); return m; };
  band(0xd01006, 1.2, 4); band(0x300200, -2, 4); band(0xffffff, 7, 0.9);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(30, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); top.position.set(0, 40, 0); top.rotation.x = Math.PI / 2; es.add(top);
  const gen = new THREE.PMREMGenerator(R3.R); NOIR.env = gen.fromScene(es, 0.02).texture; gen.dispose(); return NOIR.env;
}
function noirMats() {
  if (NOIR.mats) return NOIR.mats; const env = noirEnv();
  return (NOIR.mats = { car: new THREE.MeshPhysicalMaterial({ color: 0x050505, metalness: 0.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 1.3 }) /* (a clear coat: the white key light shows on it as thin white lines) */, road: new THREE.MeshStandardMaterial({ color: 0x030303, metalness: 0.5, roughness: 0.14, envMap: env, envMapIntensity: 0.4 }) });
}
const noirPart = () => { const C = R3.clip; if (C) { const p = C.parts?.[C.part]; return p?.noir ? p : null; } const s = typeof TB !== 'undefined' && TB.on && TB.open?.seg; return s?.noir ? s : null; }; /* (a video's shot, or the Broadcast mode opening's) */
const noirU = (p) => R3.clip ? Math.max(0, (R3.clip.at ?? 0) - p.at) : Math.max(0, (TB.open?.t ?? 0) - p.at);
/** Before each picture is drawn: the look on for one of these shots, and off again after. */
function noirFrame(W) {
  gtFrame(W); const on = !!noirPart(), cam = R3.camera; if (!on && !W.noir) return;
  if (!on) { // back as it was
    const N = W.noir; W.noir = null; for (const [m, mat] of N.mats) m.material = mat; cam.layers.set(0); W.sun.shadow.camera.layers.set(0);
    W.S.background = N.bg; W.S.fog.color.copy(N.fog); W.sun.color.copy(N.sun[0]); W.sun.intensity = N.sun[1]; W.rim.color.copy(N.rim[0]); W.rim.intensity = N.rim[1]; W.hemi.intensity = N.hemi; R3.R.toneMappingExposure = N.exp; return;
  }
  const M = noirMats(), N = W.noir ||= { mats: new Map(), bg: W.S.background, fog: W.S.fog.color.clone(), sun: [W.sun.color.clone(), W.sun.intensity], rim: [W.rim.color.clone(), W.rim.intensity], hemi: W.hemi.intensity, exp: R3.R.toneMappingExposure };
  for (const m of [M.car, M.road]) if (m.envMap !== NOIR.env) { m.envMap = NOIR.env; m.needsUpdate = true; } /* (the scenery's light hands its sky to every shiny thing when the scene changes) */
  // only what's on layer 5 is drawn (nothing else is touched, so the scenery's own showing and hiding carries on): the asphalt, the cars' bodies, the lights
  const put = (m, mat) => { if (!N.mats.has(m)) N.mats.set(m, m.material); m.material = mat; m.layers.enable(5); };
  if (!N.road) { N.road = true; W.S.traverse(o => { if (o.isMesh && o.material?.userData?.kind === 'road') put(o, M.road); }); for (const l of [W.sun, W.rim, W.hemi]) l.layers.enable(5); }
  for (const c of R3.drawn) c.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !(N.mats.get(o) || o.material)?.transparent && o.material !== M.car) put(o, M.car); });
  cam.layers.set(5); W.sun.shadow.camera.layers.set(5);
  W.S.background = new THREE.Color(0x000000); W.S.fog.color.set(0x000000); W.S.fog.near = 20; W.S.fog.far = 150; W.sun.color.set(0xffffff); W.sun.intensity = 1.6; W.rim.color.set(0xff1a0a); W.rim.intensity = 2.6; W.hemi.intensity = 0.02; R3.R.toneMappingExposure = 1;
}
/** The camera of one of these shots: close to the car the shot is about, moving with it. { x, y, z, l, fov, near } or null. */
function noirCam(W, f) {
  const gt = gtNow(); if (gt) return gtCam(W, gt); /* (the intro's circuit) */ const p = noirPart(); if (!p || !f?.g) return null; const u = noirU(p), len = Math.max(0.5, p.to - p.from), k = u / len;
  const P = f.g.position, dx = f.p?.dx ?? 1, dz = f.p?.dz ?? 0, at = (fw, rt, up) => new THREE.Vector3(P.x + dx * fw - dz * rt, P.y + up, P.z + dz * fw + dx * rt);
  const c = p.noir.cam; let e, l, fov = 38;
  if (c === 'side') { e = at(2.6 - k * 5.2, 3.3, 0.45); l = at(0.4, 0, 0.35); }
  else if (c === 'front') { e = at(3.9 - k * 0.5, 1.5 + k * 0.4, 0.42); l = at(0, 0, 0.36); fov = 52; } /* (close: in a battle the car ahead is only a few metres on) */
  else if (c === 'wheel') { e = at(1.9, 1.65, 0.3); l = at(1.0 - k * 0.6, 0.55, 0.26); fov = 58; }
  else if (c === 'top') { e = at(-2.4 + k * 4.8, 0.6, 7.5); l = at(0.3, 0, 0); fov = 46; }
  else { e = at(-5.6, 0.3 - k * 0.6, 0.65); l = at(3.5, 0, 0.3); fov = 40; }
  return { x: e.x, y: e.y, z: e.z, l, fov, near: 4 };
}
/** The racing for the title sequence's shots: moments with cars close together, apart from each other in the race. */
function noirShots(rp, n) {
  const M = reelMoments(rp).list.filter(m => (m.kind === 'battle' || m.kind === 'pass') && m.ids.length > 1).sort((a, b) => b.score - a.score), out = [];
  for (const m of M) { if (out.length >= n) break; if (out.every(o => Math.abs(o.t - m.t) > 60)) out.push(m); }
  return out.sort((a, b) => a.t - b.t).map((m, k) => ({ t: m.kind === 'pass' ? m.t - 1.2 : m.t, i: m.i, cam: NOIR_CAMS[k % NOIR_CAMS.length] }));
}

/*
  The intro's circuit, as the real broadcast shows it: the track's own 3D, every texture gone and everything a plain grey,
  seen from high up and turning, fading out past the circuit, with the lap and its sectors drawn over it. Only where the
  replay's 3D is of this circuit (a video of the race, or Broadcast mode's opening); otherwise the flat map, as before.
  GT.rec: set for one frame while a video is made.
*/
const GT = { mats: null, rec: null };
function gtMats() {
  if (GT.mats) return GT.mats; const G = (hex) => new THREE.MeshLambertMaterial({ color: hex });
  GT.mats = { road: G(0x202226), grass: G(0x3e4248), gravel: G(0x474b51), kerb: G(0x50545a), line: G(0x76797e), paint: G(0x50545a), other: G(0x494d53), bld: G(0x63676e), none: new THREE.MeshBasicMaterial({ visible: false }) };
  GT.set = new Set(Object.values(GT.mats)); return GT.mats;
}
/** Can this intro's circuit be the 3D one: the replay's 3D is of this track. */
const gtOk = (B) => !!(B?.r && R3.R && R3.world?.lap && R3.world.tid === trackOf(B.r));
/** The intro's circuit on screen now: { t (seconds into it), len } or null. */
function gtNow() {
  if (GT.rec) return GT.rec; if (R3.clip) return null;
  const O = typeof TB !== 'undefined' && TB.on && TB.open, s = O?.seg; if (s?.gfx !== 'bc-intro' || !gtOk(O.B)) return null;
  const t = (O.t ?? 0) - s.at + (s.from || 0) - BCI.track, len = BCI.tyres - BCI.track; return t >= 0 && t < len ? { t, len } : null;
}
/** The lap's line in the 3D (240 points, as the flat map has), its middle and its size: worked out once a track. */
function gtLap(W) {
  if (W.gtLap) return W.gtLap; const L = W.length || W.len, pts = [];
  for (let j = 0, d = 0; j <= 240; d = L * ++j / 240) { const p = r3At(W, W.lap, W.dist ? r3Dist(W, Math.min(d, L - 0.01)) : d, 0); pts.push(new THREE.Vector3(p.x, p.y + 1.5, p.z)); }
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z), ctr = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, pts.reduce((a, p) => a + p.y, 0) / pts.length, (Math.min(...zs) + Math.max(...zs)) / 2);
  return (W.gtLap = { pts, ctr, R: Math.max(200, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) });
}
const gtAng = (e0) => { const e = e0 < 0.5 ? 2 * e0 * e0 : 1 - (-2 * e0 + 2) ** 2 / 2; return [-0.9 + 1.8 * e, 0.95 - 0.12 * e0, 1 - 0.1 * e0]; }; /* (turning, tipping up a little, closing in) */
const gtPos = (ctr, yaw, pitch, dist) => new THREE.Vector3(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
/** How far back the camera must be, all the way round, for the whole lap to stay clear of the name above and the numbers below: 25 steps, each the most of it and its neighbours (no sudden zooms). */
function gtFit(W, aspect) {
  const key = aspect.toFixed(2), F = (W.gtFit ||= {}); if (F[key]) return F[key]; const { pts, ctr, R } = gtLap(W), cam = new THREE.PerspectiveCamera(40, aspect, 1, R * 20), N = 24, need = [];
  const fits = (yaw, pitch, d) => { cam.position.copy(gtPos(ctr, yaw, pitch, d)); cam.lookAt(ctr); cam.updateMatrixWorld(); for (let i = 0; i < pts.length; i += 2) { const p = pts[i].clone().project(cam); if (p.z > 1 || p.x < -0.92 || p.x > 0.92 || p.y > 0.66 || p.y < -0.66) return false; } return true; };
  for (let k = 0; k <= N; k++) { const [yaw, pitch] = gtAng(k / N); let a = R * 0.2, b = R * 6; for (let it = 0; it < 22; it++) { const m = (a + b) / 2; if (fits(yaw, pitch, m)) b = m; else a = m; } need.push(b); }
  return (F[key] = need.map((v, k) => Math.max(...need.slice(Math.max(0, k - 2), k + 3))));
}
/** The camera: high, the whole lap in view, turning round it and closing in a little. */
function gtCam(W, n, aspect = R3.camera?.aspect || 16 / 9) {
  const { ctr } = gtLap(W), e0 = Math.min(1, n.t / n.len), [yaw, pitch, z] = gtAng(e0), F = gtFit(W, aspect), x = e0 * (F.length - 1), k = Math.min(F.length - 2, Math.floor(x)), dist = (F[k] + (F[k + 1] - F[k]) * (x - k)) * (z + 0.1), e = gtPos(ctr, yaw, pitch, dist);
  return { x: e.x, y: e.y, z: e.z, l: ctr.clone(), fov: 40, near: dist };
}
/** Before each picture: the grey look on while the circuit's on screen, and everything back after. */
function gtFrame(W) {
  const on = !!gtNow(); if (!on && !W.gt) return;
  if (!on) { const N = W.gt; W.gt = null; for (const [m, mat] of N.mats) m.material = mat; if (W.scn?.sky) W.scn.sky.visible = N.sky; R3.el?.classList.remove('gt-on');
    W.S.background = N.bg; W.S.fog.color.copy(N.fog); W.sun.intensity = N.sun; W.hemi.intensity = N.hemi; W.rim.intensity = N.rim; R3.R.toneMappingExposure = N.exp; return; }
  const M = gtMats(), N = W.gt ||= { mats: new Map(), bg: W.S.background, fog: W.S.fog.color.clone(), sun: W.sun.intensity, hemi: W.hemi.intensity, rim: W.rim.intensity, exp: R3.R.toneMappingExposure, sky: W.scn?.sky?.visible ?? true };
  const cars = new Set(); for (const c of R3.drawn) { c.g.visible = false; if (c.trail) c.trail.visible = false; c.g.traverse(o => cars.add(o)); }
  W.S.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || cars.has(o) || GT.set.has(o.material)) return; const m0 = Array.isArray(o.material) ? o.material[0] : o.material, k = m0?.userData?.kind; if (!N.mats.has(o)) N.mats.set(o, o.material); o.material = k ? (M[k] || M.other) : m0?.transparent || m0?.alphaTest > 0 ? M.none : M.bld; }); /* (scenery read in meanwhile turns grey too; leaves and see-through things go) */
  for (const g of W.groups) g.x.visible = true; if (W.scn?.sky) W.scn.sky.visible = false; if (typeof SC3 !== 'undefined' && SC3.on?.g) SC3.on.g.visible = false; R3.el?.classList.add('gt-on');
  const d = R3.camera.position.distanceTo(gtLap(W).ctr); W.S.background = new THREE.Color(0x15171c); W.S.fog.color.set(0x15171c); W.S.fog.near = d * 0.9; W.S.fog.far = d * 1.8; /* (from where the camera is: what's past the circuit fades) */ W.sun.intensity = 1.2; W.hemi.intensity = 0.42; W.rim.intensity = 0; R3.R.toneMappingExposure = 1;
}
/** For the map drawn over it: the lap where the camera sees it, in a w × h picture, and the circuit's middle. */
function gtView(B, n, w, h) {
  if (!gtOk(B) || !gtNow()) return null; const W = R3.world, f = gtCam(W, n, w / h), cam = GT.cam ||= new THREE.PerspectiveCamera();
  cam.fov = f.fov; cam.aspect = w / h; cam.near = 8; cam.far = f.near * 4; cam.position.set(f.x, f.y, f.z); cam.up.set(0, 1, 0); cam.lookAt(f.l); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const pj = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; }; const G = gtLap(W); return { S: G.pts.map(pj), c: pj(G.ctr), plan: G.pts.map(v => [v.x, v.z]) }; /* (plan: the lap from above, for where its corners are) */
}
/** A video's frame of the intro's circuit: the 3D drawn (true), or not this circuit (false). */
function gtRec(B, u, first, fps) {
  const t = u - BCI.track, len = BCI.tyres - BCI.track; if (t < 0 || t >= len || !gtOk(B) || !R3.ready) return false;
  GT.rec = { t, len }; r3Draw(first ? 0 : 1 / fps); return true;
}
