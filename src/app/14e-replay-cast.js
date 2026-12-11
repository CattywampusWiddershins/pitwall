/* Pitwall — the 3D replay's broadcast view. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ broadcast cameras */
/*
  The race as it's shown on television. Cameras stand beside the track where the game's own replay cameras do (replay-3d.js
  finds them, and which stretches of the lap each can see). They never move, only turn and zoom to keep the car in view;
  when it's out of sight, another that can see it takes over, any of several. Now and then it's the helicopter, and about
  one overtake in five is seen from the car in view: looking ahead when it makes the pass, behind when it's being passed. The mouse does nothing here: the pictures are the director's.
*/
const CAST = { heli: 0.13, onboard: 0.2, before: 6, after: 3.5, gone: 0.8, long: 11, fast: 5 }; // how often the helicopter and an onboard overtake; s before and after that pass (gone: after being passed); the longest shot (s); above this speed only the helicopter (the cameras would flash by)
/** Is this stretch of the lap in a camera's sight? { left (how much further the car can go and still be seen, m), net (how much of it through a fence) }, or null. */
function castSees(W, c, s) { for (const [a, b, net] of c.see) for (const q of [s, s + W.len]) if (q >= a && q < b) return { left: b - q, net }; return null; }
/** Whether an overtake is being shown from the car in view: 'front' (it's making the pass), 'back' (it's being passed) or null. A few seconds round it, for one in five of those it's part of (always the same ones). */
function castPass(S, f, t) {
  if (S.laps || !RP?.data || RP.data.meta.lapByLap) return null; const L = RP.castPasses ||= replayMoments().filter(e => e.kind === 'pass' && seeded(`cast${RP.data.meta.key}${Math.round(e.t)}${e.pair}`)() < CAST.onboard);
  const e = L.find(x => x.ids.includes(f.i) && t >= x.t - CAST.before && t < x.t + (x.ids[0] === f.i ? CAST.after : CAST.gone)); return e ? e.ids[0] === f.i ? 'front' : 'back' : null;
}
/**
 * The helicopter's way round: the lap with its corners rounded off, so it flies straight over a chicane, and a little to
 * the outside. A closed line of points every 10 m of the lap: { x, z, y (the ground) }.
 */
function castHeli(W) {
  if (W.heli) return W.heli; const n = Math.round(W.len / 10); let P = Array.from({ length: n }, (_, i) => { const p = r3At(W, W.lap, i / n * W.len); return [p.x, p.z, p.y]; }); let area = 0; P.forEach((a, i) => { const b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; });
  for (let k = 0; k < 3; k++) { const r = 13, out = []; const sum = [0, 0, 0]; for (let i = -r; i <= r; i++) P[(i + n) % n].forEach((v, j) => { sum[j] += v; }); for (let i = 0; i < n; i++) { out.push(sum.map(v => v / (2 * r + 1))); P[(i + r + 1) % n].forEach((v, j) => { sum[j] += v; }); P[(i - r + n) % n].forEach((v, j) => { sum[j] -= v; }); } P = out; }
  const side = Math.sign(area) || 1; return W.heli = P.map((p, i) => { const a = P[(i - 3 + n) % n], b = P[(i + 3) % n], dx = b[0] - a[0], dz = b[1] - a[1], e = Math.hypot(dx, dz) || 1; return { x: p[0] + dz / e * side * 28, z: p[1] - dx / e * side * 28, y: p[2] }; });
}
function castHeliAt(W, s) { const H = castHeli(W), n = H.length, u = (((s % W.len) + W.len) % W.len) / W.len * n, i = Math.floor(u) % n, a = H[i], b = H[(i + 1) % n], w = u - Math.floor(u); return new THREE.Vector3(a.x + (b.x - a.x) * w, a.y + (b.y - a.y) * w, a.z + (b.z - a.z) * w); }
/** The next shot of a car that's s metres round the lap, doing v m/s: { kind: 'cam' | 'heli', cam, ... }. */
function castPick(W, s, v, K, heli = false) {
  const now = performance.now(), had = K.had ||= [], base = { at: now, zoom: null, tight: 2.5 + Math.random() * 1.5, seed: Math.random() * 100, time: 0 }; const L = heli ? [] : (W.cams || []).map(c => ({ c, ...castSees(W, c, s) })).filter(x => x.left > 0);
  const spot = r3At(W, W.lap, s + Math.min(90, v)); let best = L.filter(x => x.left > Math.max(70, v * 3)); if (best.some(x => !had.includes(x.c))) best = best.filter(x => !had.includes(x.c)); if (!best.length) best = L.filter(x => x.left > v * 1.3);
  if (!best.length || !heli && !had.slice(-4).includes('heli') && Math.random() < CAST.heli) { had.push('heli'); if (had.length > 5) had.shift(); return { ...base, kind: 'heli', none: !best.length, long: 9 + Math.random() * 5, hs: s }; } // (none: no camera has it now; as soon as one does, back to that)
  // the nearer ones more often, those that will have the car for longer, those with no fence in front of them, and the game's own
  const W1 = best.map(x => { const d = Math.hypot(x.c.at[0] - spot.x, x.c.at[2] - spot.z); return Math.min(1, x.left / (v * 6 + 60)) / (1 + (d / 110) ** 2) * (1 - 0.75 * x.net) * (x.c.made ? 0.4 : 1); }); let r = Math.random() * W1.reduce((a, b) => a + b, 0), k = 0; while (k < best.length - 1 && (r -= W1[k]) > 0) k++;
  had.push(best[k].c); if (had.length > 5) had.shift(); return { ...base, kind: 'cam', cam: best[k].c, long: CAST.long };
}
/**
 * The broadcast camera for this picture of car f. Puts the view's camera where it should be and says what's in it:
 * { c (whose onboard it is, or null), back (looking behind), far (how far away the car is) }.
 */
function castDraw(W, S, f, t, dt) {
  const cam = R3.camera, K = R3.cast ||= {}, p = f.p, speed = S.speed(), gone = K.t == null ? 0 : t - K.t, jump = K.t == null || gone < -0.01 || gone > Math.max(1, speed * 0.4); K.t = t;
  const ob = castPass(S, f, t); if (ob) { const back = ob === 'back'; K.shot = { kind: 'onboard', back }; K.f = f.i; cam.zoom = 1; cam.fov = 72; r3Onboard(cam, f, 0, R3_VIEWS[back ? 'rear' : 'onboard'][1].pitch, back); return { c: f, back, far: 5 }; }
  const pit = !!p.w || p.line !== W.lap, s = pit ? r3Near(W, p.x, p.z).s : ((p.s % W.len) + W.len) % W.len; if (!jump && gone > 0 && K.s != null) { let d = s - K.s; d -= Math.round(d / W.len) * W.len; const v = Math.max(0, Math.min(110, d / gone)); K.v = K.v == null ? v : K.v + (v - K.v) * Math.min(1, gone * 4); } else if (jump) K.v = null; K.s = s; const v = K.v ?? 55;
  const only = pit || speed > CAST.fast; let X = K.shot; if (X) X.time += dt;
  if (!X || jump || K.f !== f.i || X.kind === 'onboard' || (only ? X.kind !== 'heli' : X.kind === 'heli' ? X.only || X.time > X.long || X.none && X.time > 3.5 && (W.cams || []).some(c => castSees(W, c, s)?.left > Math.max(90, v * 2.5)) : !castSees(W, X.cam, s) || X.time > X.long && v > 20)) { if (K.f !== f.i || jump) K.had = []; X = K.shot = castPick(W, s, v, K, only); X.only = only; } K.f = f.i;
  // who's fighting with it comes into the picture too
  const at = f.g.position.clone(); at.y += 0.45; let near = null, nd = 32; for (const c of R3.drawn) { if (c === f || !c.on || c.p.w) continue; const d = c.g.position.distanceTo(f.g.position); if (d < nd) { nd = d; near = c; } } const share = near ? (1 - nd / 32) * 0.5 + 0.15 : 0; K.share = X.zoom == null || K.share == null ? share : K.share + (share - K.share) * Math.min(1, dt * 1.5);
  if (near) K.to = near.g.position.clone().sub(f.g.position); if (K.to) at.addScaledVector(K.to, K.share * 0.7);
  let wide; if (X.kind === 'heli') {
    const go = Math.max(0, gone); let d = s - X.hs; d -= Math.round(d / W.len) * W.len; X.hs += Math.max(-95 * go, Math.min(95 * go, d * (1 - Math.exp(-go / 1.1)))); const h = castHeliAt(W, X.hs - 18); cam.position.set(h.x, h.y + 72, h.z); wide = 46; // (it can't brake like the cars do)
    const b = Math.atan2(at.x - h.x, at.z - h.z); if (X.way == null) X.way = b; else { const e = r3Ang(b - X.way); X.way += Math.max(-0.7 * go, Math.min(0.7 * go, e * Math.min(1, go * 1.5))); } // (nor spin round as a car passes underneath)
  } else { cam.position.set(...X.cam.at); const dx = at.x - cam.position.x, dz = at.z - cam.position.z, d = Math.hypot(dx, dz) || 1, across = Math.abs(dx * p.dz - dz * p.dx) / d; wide = (2 + 3.8 * across + 1.2) * X.tight + (K.to ? K.to.length() * K.share * 1.2 : 0); }
  const far = cam.position.distanceTo(at), want = Math.max(2.2, Math.min(52, 2 * Math.atan(wide / cam.aspect / 2 / far) * 180 / Math.PI)); X.zoom = X.zoom == null ? want : X.zoom * (want / X.zoom) ** (1 - Math.exp(-dt * (want > X.zoom ? 6 : 2.2)));
  // (a person's hand on the camera: never quite still)
  const sway = X.kind === 'heli' ? 0.5 : far * Math.tan(X.zoom * Math.PI / 360) * 0.02, q = t * 1.3 + X.seed; at.x += Math.sin(q) * sway; at.y += Math.sin(q * 1.37 + 1) * sway * 0.7; at.z += Math.cos(q * 0.83) * sway;
  // the lens as a magnification, so the cars are drawn in the detail they're seen in
  if (X.way != null) cam.up.set(Math.sin(X.way), 0, Math.cos(X.way)); else cam.up.set(0, 1, 0); cam.fov = 45; cam.zoom = Math.tan(Math.PI / 8) / Math.tan(X.zoom * Math.PI / 360); cam.lookAt(at); return { c: null, far };
}
