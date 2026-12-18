/* Pitwall — the 3D replay's broadcast view. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ broadcast cameras */
/*
  The race as it's shown on television. Cameras stand beside the track where the game's own replay cameras do (replay-3d.js
  finds them, and which stretches of the lap each can see). They never move, only turn and zoom to keep the car in view;
  when it's out of sight, another that can see it takes over, any of several. Now and then it's the helicopter, and about
  one overtake in five is seen from the car in view: looking ahead when it makes the pass, behind when it's being passed. The mouse does nothing here: the pictures are the director's.
*/
const CAST = { heli: 0.06, onboard: 0.2, before: 6, after: 3.5, gone: 0.8, long: 11, fast: 5 }; // how often the helicopter and an onboard overtake; s before and after that pass (gone: after being passed); the longest shot (s); above this speed only the helicopter (the cameras would flash by)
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
/** Whether the helicopter may fly now: for three laps, then not for seven, from lap 1 (laps 1 to 3, 11 to 13, 21 to 23…, the leader's). It needn't be used when it may. */
function castHeliLap() { const D = RP?.data; if (!D?.samples?.length) return true; const f = D.samples[replayIdx(RP.T)]?.f; if (!f) return true; let lap = 1; for (const x of f) if (x[1] === 1) lap = Math.max(1, x[2]); return (lap - 1) % 10 < 3; }
/**
  Whether a camera at a can see the car at b past the scenery (with it on): the buildings, stands, walls and trees
  near the line between them, each tried against its own shape (its plainest level of detail); glass and the like
  don't count, nor the ground.
*/
function castClear(W, a, b) {
  const V = W.scn; if (!V?.models) return true; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || 1, ux = dx / L, uy = dy / L, uz = dz / L;
  const G = V.hgt === undefined ? (V.hgt = castGround(W)) : V.hgt; if (G) { let n = 0; for (let k = 3; k < L - 6; k += 2) { const x = a.x + ux * k, z = a.z + uz * k, i = Math.floor((x - G.x0) / G.cs), j = Math.floor((z - G.z0) / G.cs); if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) { n = 0; continue; } if (G.h[j * G.nx + i] - (a.y + uy * k) > 1) { if (++n >= 2) return false; } else n = 0; } } /* (a hill or a bank in the way: a metre or more of it, twice running) */
  const Z = castClear.z ||= { ray: new THREE.Ray(), m: new THREE.Matrix4(), hit: new THREE.Vector3(), v: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], d: new THREE.Vector3() };
  for (const M of V.models) {
    const C = M.C; let D = null; for (let w = M.lod.length - 1; w >= 0 && !D; w--) if (M.lod[w]?.x?.length) D = M.lod[w]; if (!D) continue; /* (never drawn: never in sight) */
    for (let i = 0; i < M.n; i++) {
      const j = i * 4, r = C[j + 3]; if (r < 0.8) continue; const px = C[j] - a.x, py = C[j + 1] - a.y, pz = C[j + 2] - a.z, k = px * ux + py * uy + pz * uz; if (k < -r || k > L + r) continue; const qx = px - ux * k, qy = py - uy * k, qz = pz - uz * k; if (qx * qx + qy * qy + qz * qz > r * r) continue;
      Z.m.fromArray(M.T, i * 16); const inv = Z.m.clone().invert(); Z.ray.origin.set(a.x, a.y, a.z).applyMatrix4(inv); Z.d.set(b.x, b.y, b.z).applyMatrix4(inv); Z.ray.direction.copy(Z.d).sub(Z.ray.origin); const len = Z.ray.direction.length(); if (!len) continue; Z.ray.direction.divideScalar(len);
      for (const x of D.x) { if (!x.solid) continue; const g = x.geometry, P = g.attributes.position, I = g.index; const n = I ? I.count : P.count;
        for (let e = 0; e < n; e += 3) { const i0 = I ? I.getX(e) : e, i1 = I ? I.getX(e + 1) : e + 1, i2 = I ? I.getX(e + 2) : e + 2; Z.v[0].fromBufferAttribute(P, i0); Z.v[1].fromBufferAttribute(P, i1); Z.v[2].fromBufferAttribute(P, i2);
          if (Z.ray.intersectTriangle(Z.v[0], Z.v[1], Z.v[2], false, Z.hit)) { const u = Z.hit.distanceTo(Z.ray.origin) / len; if (u > 0.02 && u < 0.97) return false; } } } /* (not right at the camera, nor the car itself) */
    }
  }
  return true;
}
/** The ground's height round the track (with the scenery on), every 4 m out to 400 m beyond it, from the scenery's land: { x0, z0, cs, nx, nz, h }, or null. */
function castGround(W) {
  const V = W.scn; if (!V?.land?.length) return null; const H = castHeli(W); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const p of H) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const cs = 4, m = 400; x0 -= m; z0 -= m; const nx = Math.ceil((x1 + m - x0) / cs), nz = Math.ceil((z1 + m - z0) / cs), h = new Float32Array(nx * nz).fill(-1e9);
  for (const o of V.land) {
    const P = o.geometry.attributes.position.array, I = o.geometry.index?.array, n = I ? I.length : P.length / 3, e = o.matrixWorld.elements, id = e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14]; if (!id) continue; /* (the land is laid out where it stands) */
    for (let q = 0; q < n; q += 3) {
      const A = (I ? I[q] : q) * 3, B = (I ? I[q + 1] : q + 1) * 3, C = (I ? I[q + 2] : q + 2) * 3, ax = P[A], ay = P[A + 1], az = P[A + 2], bx = P[B], by = P[B + 1], bz = P[B + 2], cx = P[C], cy = P[C + 1], cz = P[C + 2];
      let i0 = Math.floor((Math.min(ax, bx, cx) - x0) / cs), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / cs), j0 = Math.floor((Math.min(az, bz, cz) - z0) / cs), j1 = Math.floor((Math.max(az, bz, cz) - z0) / cs); if (i1 < 0 || j1 < 0 || i0 >= nx || j0 >= nz) continue;
      for (const [x, y, z] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) { const i = Math.floor((x - x0) / cs), j = Math.floor((z - z0) / cs); if (i >= 0 && j >= 0 && i < nx && j < nz && y > h[j * nx + i]) h[j * nx + i] = y; }
      i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(nx - 1, i1); j1 = Math.min(nz - 1, j1); const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-6) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * cs, z = z0 + (j + 0.5) * cs, l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2; if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue; const y = l1 * ay + l2 * by + l3 * cy, k = j * nx + i; if (y > h[k]) h[k] = y; }
    }
  }
  return { x0, z0, cs, nx, nz, h };
}
/** A camera of Pitwall's own beside the track ahead of the car, for when none of the game's has it and the helicopter mayn't fly: on whichever side sees it. */
function castMake(W, s, v, car) {
  const ahead = Math.max(110, v * 4), w = (x) => ((x % W.len) + W.len) % W.len, p = r3At(W, W.lap, w(s + ahead)), q = r3At(W, W.lap, w(s + ahead + 6)), dx = q.x - p.x, dz = q.z - p.z, e = Math.hypot(dx, dz) || 1;
  const at = (side) => [p.x + dz / e * side * 24, p.y + 6, p.z - dx / e * side * 24], A = at(1), B = at(-1), ok = (z) => !car || castClear(W, { x: z[0], y: z[1], z: z[2] }, car);
  return { at: ok(A) || !ok(B) ? A : B, see: [[s - 30, s + ahead + 35, 0]], made: true, tmp: true };
}
/** The next shot of a car that's s metres round the lap, doing v m/s (car: where it is): { kind: 'cam' | 'heli', cam, ... }. heli: only the helicopter will do (in the pits, or played fast), if it may fly. */
function castPick(W, s, v, K, heli = false, car = null) {
  const now = performance.now(), had = K.had ||= [], base = { at: now, zoom: null, tight: 2.5 + Math.random() * 1.5, seed: Math.random() * 100, time: 0 }, fly = castHeliLap(); if (!fly) heli = false;
  const L = heli ? [] : (W.cams || []).map(c => ({ c, ...castSees(W, c, s) })).filter(x => x.left > 0 && (!car || castClear(W, { x: x.c.at[0], y: x.c.at[1], z: x.c.at[2] }, car))); /* (one with a building or trees in the way: not) */
  const spot = r3At(W, W.lap, s + Math.min(90, v)); let best = L.filter(x => x.left > Math.max(70, v * 3)); if (best.some(x => !had.includes(x.c))) best = best.filter(x => !had.includes(x.c)); if (!best.length) best = L.filter(x => x.left > v * 1.3);
  if (!best.length && !fly) { const c = castMake(W, s, v, car); had.push(c); if (had.length > 5) had.shift(); return { ...base, kind: 'cam', cam: c, long: CAST.long }; }
  if (!best.length || fly && !had.includes('heli') && Math.random() < CAST.heli) { had.push('heli'); if (had.length > 5) had.shift(); return { ...base, kind: 'heli', none: !best.length, long: 9 + Math.random() * 5, hs: s }; } // (none: no camera has it now; as soon as one does, back to that)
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
  const only = pit || speed > CAST.fast, fly = castHeliLap(); let X = K.shot; if (X) X.time += dt;
  if (!X || jump || K.f !== f.i || X.kind === 'onboard' || X.blk > 0.5 || (X.kind === 'heli' && !fly) || (only && fly ? X.kind !== 'heli' : X.kind === 'heli' ? X.only || X.time > X.long || X.none && X.time > 3.5 && (W.cams || []).some(c => castSees(W, c, s)?.left > Math.max(90, v * 2.5)) : !castSees(W, X.cam, s) || X.time > X.long && v > 20)) { if (K.f !== f.i || jump) K.had = []; X = K.shot = castPick(W, s, v, K, only, f.g.position); X.only = only && fly; } K.f = f.i; /* (blk: how long something's been in the way) */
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
  if (X.way != null) cam.up.set(Math.sin(X.way), 0, Math.cos(X.way)); else cam.up.set(0, 1, 0); cam.fov = 45; cam.zoom = Math.tan(Math.PI / 8) / Math.tan(X.zoom * Math.PI / 360); cam.lookAt(at);
  // now and then: can it still see the car? (a building or trees in the way for half a second: another shot)
  if ((K.ck = (K.ck || 0) + dt) > 0.25) { K.ck = 0; const c = f.g.position.clone(); c.y += 0.6; X.blk = castClear(W, cam.position, c) ? 0 : (X.blk || 0) + 0.25; }
  return { c: null, far };
}
