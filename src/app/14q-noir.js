/* Pitwall — the title sequence's racing shots. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  Between the drivers of the extended highlights' title sequence: short shots of racing, filmed in the 3D replay but
  stripped to black, white and red. Every car plain gloss black, the track only its asphalt, black and glossy, fading
  into black; everything else gone. A white light from above, a red one low from the side, and the gloss shows a red
  glow along the horizon with a thin white line over it. The camera is close and low, as a title sequence's is.
  A part of a clip with { noir: { cam } } is one of these; nothing changes anywhere else.
*/
const NOIR = { mats: null, env: null };
const NOIR_CAMS = ['side', 'front', 'wheel', 'track', 'rear']; /* (and 'flaps': behind and above, the wings opening) */
/** The shine the black takes: a red glow along the horizon, a thin white line above it, black everywhere else. */
function noirEnv(road = false) {
  if (road ? NOIR.env0 : NOIR.env) return road ? NOIR.env0 : NOIR.env; const es = new THREE.Scene(); es.background = new THREE.Color(0x000000);
  const band = (col, y, h, ring = true) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(50, 50, h, 48, 1, true), new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide })); m.position.y = y; if (ring) es.add(m); return m; };
  if (road) { band(0xd01006, 1.2, 4); band(0x300200, -2, 4); band(0xffffff, 7, 0.9); } /* (the asphalt: a thin red line along the horizon, black above) */
  else { band(0xc00402, 1.2, 5); band(0x580201, 7.5, 8); band(0x2a0100, 17, 12); band(0x300000, -3, 4); band(0xffffff, 12, 0.9); } /* (the cars: red strongest at the horizon and fading up the sky, so a face turned any way shows some of it) */
  const top = new THREE.Mesh(new THREE.PlaneGeometry(30, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); top.position.set(0, 40, 0); top.rotation.x = Math.PI / 2; es.add(top);
  const gen = new THREE.PMREMGenerator(R3.R), tx = gen.fromScene(es, 0.02).texture; gen.dispose(); return road ? (NOIR.env0 = tx) : (NOIR.env = tx);
}
function noirMats() {
  if (NOIR.mats) return NOIR.mats; const env = noirEnv(), env0 = noirEnv(true);
  return (NOIR.mats = { car: new THREE.MeshPhysicalMaterial({ color: 0x050505, metalness: 0.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 1.3 }) /* (a clear coat: the white key light shows on it as thin white lines) */, road: new THREE.MeshStandardMaterial({ color: 0x030303, metalness: 0.5, roughness: 0.3, envMap: env0, envMapIntensity: 0.45 }) });
}
const noirPart = () => { const C = R3.clip; if (C) { const p = C.parts?.[C.part]; return p?.noir ? p : null; } const s = typeof TB !== 'undefined' && TB.on && TB.open?.seg; return s?.noir ? s : null; }; /* (a video's shot, or the Broadcast mode opening's) */
const noirU = (p) => R3.clip ? Math.max(0, (R3.clip.at ?? 0) - p.at) : Math.max(0, (TB.open?.t ?? 0) - p.at);
/** Before each picture is drawn: the look on for one of these shots, and off again after. */
function noirFrame(W) {
  gtFrame(W); if (typeof tyFrame === 'function') tyFrame(W); const on = !!noirPart(), cam = R3.camera; if (!on && !W.noir) { if (cam.layers.mask !== 1) { cam.layers.set(0); W.sun.shadow.camera.layers.set(0); } return; } /* (the camera's shared by every track: one filmed in this look on another track is put back) */
  R3.el?.classList.toggle('noir-on', on); /* (the names over the cars hidden: these are anybody's) */
  if (!on) { // back as it was
    const N = W.noir; W.noir = null; W.rim.position.copy(N.rimAt); for (const [m, mat] of N.mats) m.material = mat; cam.layers.set(0); W.sun.shadow.camera.layers.set(0);
    W.S.background = N.bg; W.S.fog.color.copy(N.fog); W.sun.color.copy(N.sun[0]); W.sun.intensity = N.sun[1]; W.rim.color.copy(N.rim[0]); W.rim.intensity = N.rim[1]; W.hemi.intensity = N.hemi; R3.R.toneMappingExposure = N.exp; return;
  }
  const M = noirMats(), N = W.noir ||= { mats: new Map(), bg: W.S.background, fog: W.S.fog.color.clone(), sun: [W.sun.color.clone(), W.sun.intensity], rim: [W.rim.color.clone(), W.rim.intensity], hemi: W.hemi.intensity, exp: R3.R.toneMappingExposure, rimAt: W.rim.position.clone() };
  for (const [m, e] of [[M.car, NOIR.env], [M.road, NOIR.env0]]) if (m.envMap !== e) { m.envMap = e; m.needsUpdate = true; } /* (the scenery's light hands its sky to every shiny thing when the scene changes) */
  // only what's on layer 5 is drawn (nothing else is touched, so the scenery's own showing and hiding carries on): the asphalt, the cars' bodies, the lights
  const put = (m, mat) => { if (!N.mats.has(m)) N.mats.set(m, m.material); m.material = mat; m.layers.enable(5); };
  if (!N.road) { N.road = true; W.S.traverse(o => { if (o.isMesh && o.material?.userData?.kind === 'road') put(o, M.road); }); for (const l of [W.sun, W.rim, W.hemi]) l.layers.enable(5); }
  for (const c of R3.drawn) c.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !(N.mats.get(o) || o.material)?.transparent && o.material !== M.car) put(o, M.car); });
  cam.layers.set(5); W.sun.shadow.camera.layers.set(5);
  W.S.background = new THREE.Color(0x000000); W.S.fog.color.set(0x000000); { const f = R3.drawn.find(c => c.i === R3.focus)?.g.position, d = f ? cam.position.distanceTo(f) : 0; W.S.fog.near = 20 + d; W.S.fog.far = 150 + d; } /* (black from a little past the car, however far off it's filmed) */ W.sun.color.set(0xffffff); W.sun.intensity = 1.1; W.rim.color.set(0xff0300); W.rim.intensity = 2.6; W.hemi.intensity = 0.02; R3.R.toneMappingExposure = 1;
  { const f = R3.drawn.find(c => c.i === R3.focus)?.g.position; if (f) { const d = new THREE.Vector3(f.x - cam.position.x, 0, f.z - cam.position.z); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize(); W.rim.position.set(d.z * 0.85 + d.x * 0.3, 0.5, -d.x * 0.85 + d.z * 0.3).multiplyScalar(100); } } /* (the red light from the side of the car as it's seen, a little beyond it and raised: its flank glows red whichever way it's seen, and the asphalt's shine of it goes off to the side, not into the lens) */
}
/** Where each shot's camera is from the car it's about: [ahead, to the right, up] (m), k going 0 to 1 through the shot ('track' stands still: see noirCam). */
const NOIR_EYE = { side: (k) => [2.6 - k * 5.2, 3.3, 0.45], front: (k) => [3.9 - k * 0.5, 1.5 + k * 0.4, 0.42], wheel: () => [1.9, 1.65, 0.3], top: (k) => [-2.4 + k * 4.8, 3.4, 5.6], flaps: (k) => [-7.2 + k * 1.2, 3.4, 1.25], rear: (k) => [-5.6, 0.3 - k * 0.6, 0.65] };
/** The camera of one of these shots: close to the car the shot is about, moving with it. { x, y, z, l, fov, near } or null. */
function noirCam(W, f) {
  if (typeof TY !== 'undefined' && TY.rec) return tyCam(W, TY.rec.t, f); /* (the intro's tyres, see opening-3d.js) */ const gt = gtNow(); if (gt && !gtPre()) return gtCam(W, gt); /* (the intro's circuit) */ const p = noirPart(); if (!p || !f?.g) return null; const u = noirU(p), len = Math.max(0.5, p.to - p.from), k = u / len;
  const P = f.g.position, dx = f.p?.dx ?? 1, dz = f.p?.dz ?? 0, at = (fw, rt, up) => new THREE.Vector3(P.x + dx * fw - dz * rt, P.y + up, P.z + dz * fw + dx * rt);
  const c = p.noir.cam; let e, l, fov = 38;
  if (c === 'side') { e = at(...NOIR_EYE.side(k)); l = at(0.4, 0, 0.35); }
  else if (c === 'front') { e = at(...NOIR_EYE.front(k)); l = at(0, 0, 0.36); fov = 52; } /* (close: in a battle the car ahead is only a few metres on) */
  else if (c === 'wheel') { e = at(...NOIR_EYE.wheel(k)); l = at(1.0 - k * 0.6, 0.55, 0.26); fov = 58; }
  else if (c === 'top') { e = at(...NOIR_EYE.top(k)); l = at(0.3, 0, 0.2); fov = 46; }
  else if (c === 'track') { // low beside the track where the car will be in 1.35 s, standing still: the car races at it and past, the lens closing in as it comes
    const F = p.fix ||= (() => { const q = R3.src?.poses(W, RP.T - u + 1.35 * len / NOIR_REEL.len)?.get(f.i); const qx = q?.x ?? P.x + dx * 110, qz = q?.z ?? P.z + dz * 110, qdx = q?.dx ?? dx, qdz = q?.dz ?? dz; return { e: new THREE.Vector3(qx + qdz * 6.5, P.y + 0.6, qz - qdx * 6.5) }; })();
    e = F.e; l = at(1.2, 0, 0.4); const d = e.distanceTo(l); fov = Math.max(3.5, Math.min(55, 2 * Math.atan(3.6 / d) * 180 / Math.PI)); }
  else if (c === 'flaps') { e = at(...NOIR_EYE.flaps(k)); l = at(-1.6, 0, 0.85); fov = 30; } /* (behind and to the side, at the rear wing's height: the flap opening against the glow) */
  else { e = at(...NOIR_EYE.rear(k)); l = at(3.5, 0, 0.3); fov = 40; }
  return { x: e.x, y: e.y, z: e.z, l, fov, near: 4 };
}
/* ---- the season's racing shots: picked, filmed once, kept ---- */
/*
  The title sequence's racing is the same in every race of a season: filmed from the season's first race with a
  recording (its own cars on its own track, though only the asphalt and the cars are seen), eight shots of cars racing
  close that never touch and never jump, one of them (a 2026 car's) with the flaps opening on a straight. Filmed a
  picture at a time while the replay or the video gets ready, and kept on this PC, one set for each picture size: the
  Broadcast mode opening and the videos show the very same pictures, race after race. A new season, new shots.
*/
const NOIR_REEL = { v: 3, len: 2.4, fps: 30, n: 8, mem: {} }; /* (v3: no car through the camera: every season's shots filmed again) */
/** The season's race the shots are filmed from: the first with a recording (else the first worked out from its result). { r, key } or null. */
function noirSource(s) {
  const L = (typeof activeRounds === 'function' ? activeRounds(s) : s.calendar).map(x => s.calendar.find(y => y.id === x.id) || x).filter(r => r && !r.off);
  for (const recon of [false, true]) for (const r of L) { const key = reelKey(s, r, 'R', recon); if (key) return { r, key }; }
  return null;
}
const noirKey = (s, src, w, h) => `noir:${NOIR_REEL.v}:${s.year}:${s.index}:${src.key}:${w}x${h}`;
/** Whether the flaps (or the DRS) are open on car i at t, as the 3D shows them. */
function noirOpen(S, i, t) { const was = S.time; S.time = () => t; try { const a = r3Aero(i); return !!(a.front || a.rear); } catch { return false; } finally { S.time = was; } }
/**
  The shots: the race's battles and passes (passes first), each a few seconds long, kept only if over all of it no two
  cars near the one it's about come within touching (their bodies, with a little room, never overlap) and none of them
  jumps (moves further, sideways or round than a car can in a 30th of a second). Each filmed from a camera no other car
  comes through, or between it and the car, at any moment (the user saw cars drive through the lens). Apart in the race;
  in its order, the cameras taking turns where they can. A 2026 season's has one where the car's flaps open as it's filmed.
*/
function noirPick(rp, S, W, n, aero) {
  const L = NOIR_REEL.len, dt = 1 / NOIR_REEL.fps, HL = 2.75, HW = 1.05, out = [];
  const box = (p) => { const dx = p.dx ?? 1, dz = p.dz ?? 0; return { x: p.x, z: p.z, ax: [dx, dz], ay: [-dz, dx] }; };
  const hit = (a, b) => { const A = box(a), B = box(b), d = [B.x - A.x, B.z - A.z]; if (d[0] * d[0] + d[1] * d[1] > 49) return false; /* (two boxes: apart if any of their four sides' lines separates them) */
    for (const ax of [A.ax, A.ay, B.ax, B.ay]) { const pr = (Q) => HL * Math.abs(Q.ax[0] * ax[0] + Q.ax[1] * ax[1]) + HW * Math.abs(Q.ay[0] * ax[0] + Q.ay[1] * ax[1]); if (Math.abs(d[0] * ax[0] + d[1] * ax[1]) > pr(A) + pr(B)) return false; } return true; };
  const clean = (t0, i) => {
    let prev = null, near = 0;
    for (let t = t0 - 0.2; t <= t0 + L + 0.05; t += dt) {
      const P = S.poses(W, t), f = P.get(i); if (!f || f.w || f.line2) return false; const now = new Map();
      for (const [j, p] of P) { if (p.w || p.line2) continue; const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < 45) now.set(j, { x: p.x, z: p.z, dx: p.dx ?? 1, dz: p.dz ?? 0 }); if (j !== i && d < 22) near++; }
      const Q = [...now.values()]; for (let a = 0; a < Q.length; a++) for (let b = a + 1; b < Q.length; b++) if (hit(Q[a], Q[b])) return false;
      if (prev) for (const [j, p] of now) { const q = prev.get(j); if (!q) continue; const mx = p.x - q.x, mz = p.z - q.z, along = mx * q.dx + mz * q.dz, side = Math.abs(mx * q.dz - mz * q.dx), turn = Math.abs(Math.atan2(q.dx * p.dz - q.dz * p.dx, q.dx * p.dx + q.dz * p.dz)); if (along > 105 * dt || along < -0.2 || side > 0.4 || turn > 0.15) return false; }
      prev = now;
    }
    return near > L * NOIR_REEL.fps * 0.5; /* (and another car close by for most of it: racing, not a car alone) */
  };
  // the cameras no other car comes near (a metre's room round its body: nearer, it fills the picture), nor between the lens and the car, all through the shot
  const inCar = (q, p, mL, mW) => { const dx = p.dx ?? 1, dz = p.dz ?? 0, rx = q.x - p.x, rz = q.z - p.z; return Math.abs(rx * dx + rz * dz) < HL + mL && Math.abs(-rx * dz + rz * dx) < HW + mW; };
  const cams = (t0, i, list = [...NOIR_CAMS, 'flaps']) => { const ok = new Set(list), q0 = S.poses(W, t0 + 1.35)?.get(i), fix = q0 && { x: q0.x + (q0.dz ?? 0) * 6.5, z: q0.z - (q0.dx ?? 1) * 6.5, y: 0.6 }; if (!fix) ok.delete('track');
    for (let t = t0; t <= t0 + L + 1e-6 && ok.size; t += dt) { const P = S.poses(W, t), f = P.get(i); if (!f) return []; const k = (t - t0) / L, dx = f.dx ?? 1, dz = f.dz ?? 0;
      for (const c of [...ok]) { let e; if (c === 'track') e = fix; else { const [fw, rt, up] = NOIR_EYE[c](k); e = { x: f.x + dx * fw - dz * rt, z: f.z + dz * fw + dx * rt, y: up }; } if (e.y > 1.6) continue;
        for (const [j, p] of P) { if (j === i || p.w || p.line2 || Math.hypot(p.x - e.x, p.z - e.z) > 14) continue; if (inCar(e, p, 1, 1) || [0.25, 0.5, 0.75].some(s => inCar({ x: e.x + (f.x - e.x) * s, z: e.z + (f.z - e.z) * s }, p, 0, 0))) { ok.delete(c); break; } } } }
    return [...ok]; };
  const M = reelMoments(rp).list.filter(m => (m.kind === 'battle' || m.kind === 'pass') && m.ids.length > 1).sort((a, b) => (b.kind === 'pass') - (a.kind === 'pass') || b.score - a.score || a.t - b.t);
  for (const m of M) { if (out.length >= n) break; for (const t of m.kind === 'pass' ? [m.t - 1.2, m.t - 1.8, m.t - 0.6] : [m.t, m.t + 1.5, m.t - 1.5]) { if (t < 5 || !out.every(o => Math.abs(o.t - t) > 40) || !clean(t, m.i)) continue; const ok = cams(t, m.i, NOIR_CAMS); if (!ok.length) continue; out.push({ t, i: m.i, pass: m.kind === 'pass', ok }); break; } }
  { const used = {}; out.sort((a, b) => a.t - b.t).forEach((x, k) => { const want = NOIR_CAMS[k % NOIR_CAMS.length], prev = out[k - 1]?.cam; const nxt = NOIR_CAMS[(k + 1) % NOIR_CAMS.length]; x.cam = x.ok.includes(want) ? want : x.ok.filter(c => c !== prev).sort((a, b) => (a === nxt) - (b === nxt) || (used[a] || 0) - (used[b] || 0))[0] || x.ok[0]; used[x.cam] = (used[x.cam] || 0) + 1; }); } /* (the cameras in turn, another that's clear where that one isn't: not the last shot's, nor the next one's if it can be helped) */
  if (aero && out.length) { // the flaps: one of these where they open early in the shot, else another moment where they do
    const opens = (t, i) => !noirOpen(S, i, t + 0.25) && noirOpen(S, i, t + 1.1) && cams(t, i, ['flaps']).length > 0;
    let x = out.find(o => opens(o.t, o.i)); if (!x) for (const m of M) { const near = out.findIndex(o => Math.abs(o.t - m.t) < 40); for (let t = m.t - 6; t < m.t + 6 && !x; t += 0.25) if (opens(t, m.i) && clean(t, m.i)) x = { t, i: m.i }; if (x) { if (near >= 0) out[near] = x; else out[out.length - 1] = x; break; } }
    if (x) { x.cam = 'flaps'; out.sort((a, b) => a.t - b.t); }
  }
  return out;
}
/**
  The season's shots at a picture size: { w, h, fps, len, shots: [{ cam, frames: [webp Blob] }] }, from memory, from
  this PC's store, or filmed now (say: how far along). null: none to be had (no recording this season).
*/
async function noirReel(s, w, h, say) {
  const src = noirSource(s); if (!src || !window.VideoFrame) return null; const key = noirKey(s, src, w, h); if (NOIR_REEL.mem[key]) return NOIR_REEL.mem[key];
  const kept = await mtGet(key).catch(() => null); if (kept?.shots?.length) return NOIR_REEL.mem[key] = kept;
  const reel = await noirBuild(s, src, w, h, say); if (reel?.shots?.length) { NOIR_REEL.mem[key] = reel; mtPut(key, reel).catch(e => console.warn('noir keep', e)); } return reel;
}
/** Films the season's shots in a 3D view of its own, out of sight (the one on screen, if any, set aside and put back after). */
async function noirBuild(s, src, w, h, say) {
  const host = document.createElement('div'); host.className = 'r3 clip'; host.dataset.r3mode = 'clip'; host.style.cssText = `position:fixed;left:${-w - 200}px;top:0;width:${w}px;height:${h}px;pointer-events:none;`;
  document.body.appendChild(host); clipEnd(); R3.host = host;
  const was = { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus, mode: TV.mode }, ratio = R3.R?.getPixelRatio() ?? 1, L = NOIR_REEL.len, fps = NOIR_REEL.fps, per = Math.round(L * fps);
  const base = { key: src.key, si: s.index, rid: src.r.id, k: 'R', label: '' };
  const C = R3.clip = { id: 'noir:' + src.key, reel: 'noir', si: s.index, rid: src.r.id, k: 'R', key: src.key, parts: [{ ...base, i: 0, from: 0, to: 1, at: 0, noir: { cam: 'side' } }], dur: 1, tower: false, view: ui.view, at: 0, playing: false, part: -1, idx: -1, poster: '', pairs: [], moves: null, was };
  try {
    TV.mode = 0; R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; R3.names = false; C.want = 0; say?.(`Reading ${src.r.name} for the season’s title sequence…`, 0);
    await clipSwap(); r3Mount(); if (!await clipReady(C)) return null;
    const W = R3.world, S = R3.src, picks = noirPick(C.rp, S, W, NOIR_REEL.n, s.year >= 2026); if (!picks.length) return null; base.key = C.rp?.data?.meta?.key || base.key; /* (the race as it was read) */
    C.parts = picks.map((x, j) => ({ ...base, i: x.i, from: x.t, to: x.t + L, at: j * L, noir: { cam: x.cam } })); C.dur = picks.length * L; C.part = -1; C.saving = true;
    R3.R.setPixelRatio(1); R3.R.setSize(w, h, false); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), yieldNow = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); }), shots = [], wait = [];
    for (let j = 0; j < picks.length; j++) {
      const frames = new Array(per); shots.push({ cam: picks[j].cam, frames });
      for (let f = 0; f < per; f++) {
        if (R3.clip !== C) return null; clipTo(j * L + f / fps); r3Draw(f ? 1 / fps : 0); g.drawImage(R3.R.domElement, 0, 0, w, h);
        wait.push(new Promise(res => cv.toBlob(b => { frames[f] = b; res(); }, 'image/webp', 0.9))); if (wait.length > 6) await wait.shift(); /* (a picture taken as it is when asked: a few at once) */
        if (!(f % 6)) { say?.(`Filming the season’s title sequence… ${Math.round((j * per + f) / (picks.length * per) * 100)}% (once a season)`, (j * per + f) / (picks.length * per)); await yieldNow(); }
      }
    }
    await Promise.all(wait); if (shots.some(x => x.frames.some(b => !b))) return null;
    return { w, h, fps, len: L, src: src.key, shots };
  } catch (e) { console.warn('noir reel', e); return null; }
  finally { C.saving = false; clipEnd(); R3.host = null; host.remove(); R3.camera?.layers.set(0); R3.el?.classList.remove('noir-on'); if (R3.R) { R3.R.setPixelRatio(ratio); } }
}
/* the kept pictures shown: each read once into a picture the screen can draw at once, a few ahead, the oldest let go */
const PRE = { bm: new Map(), p: new Map() };
/** A picture drawn to fill the screen, its middle kept (a 16:9 one on a wider screen loses a little top and bottom). */
function preCover(g, bm, W, H) { const k = Math.max(W / bm.width, H / bm.height), w = bm.width * k, h = bm.height * k; g.drawImage(bm, (W - w) / 2, (H - h) / 2, w, h); }
/** A point in a w × h picture made beforehand, where it lands once the picture's fitted to W × H as preCover fits it. */
const preFit = (w, h, W, H) => { const k = Math.max(W / w, H / h); return ([x, y]) => [(W - w * k) / 2 + x * k, (H - h * k) / 2 + y * k]; };
function preBitmap(b) {
  let p = PRE.p.get(b); if (!p) { p = createImageBitmap(b).then(bm => { PRE.bm.set(b, bm); while (PRE.bm.size > 40) { const [k, v] = PRE.bm.entries().next().value; PRE.bm.delete(k); PRE.p.delete(k); v.close(); } return bm; }); PRE.p.set(b, p); } return p;
}
/** Draws picture i of a kept set (the nearest one ready if it isn't yet), and asks for the next few. false: none ready. */
function preDraw(g, W, H, frames, i) {
  const n = frames.length; i = Math.max(0, Math.min(n - 1, Math.floor(i))); for (let k = i; k < Math.min(n, i + 8); k++) preBitmap(frames[k]);
  for (let k = i; k >= Math.max(0, i - 8); k--) { const bm = PRE.bm.get(frames[k]); if (bm) { preCover(g, bm, W, H); return true; } } return false;
}
/** The same in a video: waits for picture i. */
async function prePut(g, W, H, frames, i) { const n = frames.length; i = Math.max(0, Math.min(n - 1, Math.floor(i))); for (let k = i + 1; k < Math.min(n, i + 4); k++) preBitmap(frames[k]); preCover(g, await preBitmap(frames[i]), W, H); }

/*
  The intro's circuit, as the real broadcast shows it: the track's own 3D, every texture gone and everything a plain grey,
  seen from high up and turning, fading out past the circuit, with the lap and its sectors drawn over it. Only where the
  replay's 3D is of this circuit (a video of the race, or Broadcast mode's opening); otherwise the flat map, as before.
  GT.rec: set for one frame while a video is made.
*/
const GT = { mats: null, rec: null };
function gtMats() {
  if (GT.mats) return GT.mats; const G = (hex) => new THREE.MeshLambertMaterial({ color: hex });
  GT.mats = { road: G(0x202226), grass: G(0x3e4248), gravel: G(0x474b51), kerb: G(0x50545a), line: G(0x76797e), paint: G(0x50545a), other: G(0x494d53), bld: G(0x63676e), ground: G(0x3e4248), none: new THREE.MeshBasicMaterial({ visible: false }) };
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
/** The Broadcast mode opening's circuit from pictures made beforehand: the 3D isn't changed for it. */
const gtPre = () => !GT.rec && !R3.clip && typeof TB !== 'undefined' && !!TB.open?.gt;
function gtFrame(W) {
  const on = !!gtNow() && !gtPre(); if (!on && !W.gt) return;
  if (!on) { const N = W.gt; W.gt = null; for (const [m, mat] of N.mats) m.material = mat; if (W.scn?.sky) W.scn.sky.visible = N.sky; R3.el?.classList.remove('gt-on'); if (W.gtGround) W.S.remove(W.gtGround);
    W.S.background = N.bg; W.S.fog.color.copy(N.fog); W.sun.intensity = N.sun; W.hemi.intensity = N.hemi; W.rim.intensity = N.rim; R3.R.toneMappingExposure = N.exp; return; }
  const M = gtMats(), N = W.gt ||= { mats: new Map(), bg: W.S.background, fog: W.S.fog.color.clone(), sun: W.sun.intensity, hemi: W.hemi.intensity, rim: W.rim.intensity, exp: R3.R.toneMappingExposure, sky: W.scn?.sky?.visible ?? true };
  const cars = new Set(); for (const c of R3.drawn) { c.g.visible = false; if (c.trail) c.trail.visible = false; c.g.traverse(o => cars.add(o)); } if (typeof op3NoPeople === 'function') op3NoPeople();
  W.S.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || cars.has(o) || GT.set.has(o.material)) return; const m0 = Array.isArray(o.material) ? o.material[0] : o.material, k = m0?.userData?.kind; if (!N.mats.has(o)) N.mats.set(o, o.material); o.material = k ? (M[k] || M.other) : m0?.transparent || m0?.alphaTest > 0 ? M.none : M.bld; }); /* (scenery read in meanwhile turns grey too; leaves and see-through things go) */
  for (const g of W.groups) g.x.visible = true; if (W.scn?.sky) W.scn.sky.visible = false;
  if (!W.gtGround) { const L0 = gtLap(W), lo = Math.min(...L0.pts.map(p => p.y)), pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.ground); pl.rotation.x = -Math.PI / 2; pl.scale.set(L0.R * 24, L0.R * 24, 1); pl.position.set(L0.ctr.x, lo - 4, L0.ctr.z); pl.receiveShadow = true; W.gtGround = pl; } if (W.gtGround.parent !== W.S) W.S.add(W.gtGround); /* (grey ground as far as the eye goes: some tracks have little round them) */ if (typeof SC3 !== 'undefined' && SC3.on?.g) SC3.on.g.visible = false; R3.el?.classList.add('gt-on');
  const d = R3.camera.position.distanceTo(gtLap(W).ctr); W.S.background = new THREE.Color(0x15171c); W.S.fog.color.set(0x15171c); W.S.fog.near = d * 0.9; W.S.fog.far = d * 1.8; /* (from where the camera is: what's past the circuit fades) */ W.sun.intensity = 1.2; W.hemi.intensity = 0.42; W.rim.intensity = 0; R3.R.toneMappingExposure = 1;
}
/** For the map drawn over it: the lap where the camera sees it, in a w × h picture, and the circuit's middle. */
function gtView(B, n, W0, H0) {
  if (!gtOk(B) || !gtNow()) return null; const P = gtPre() ? TB.open.gt : null, w = P?.w || W0, h = P?.h || H0, fit = P ? preFit(w, h, W0, H0) : (p) => p; /* (pictures made beforehand: as they were made, then fitted to this picture as they are: a window another shape crops them) */
  const W = R3.world, f = gtCam(W, n, w / h), cam = GT.cam ||= new THREE.PerspectiveCamera();
  cam.fov = f.fov; cam.aspect = w / h; cam.near = 8; cam.far = f.near * 4; cam.position.set(f.x, f.y, f.z); cam.up.set(0, 1, 0); cam.lookAt(f.l); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const pj = (v) => { const p = v.clone().project(cam); return fit([(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]); }; const G = gtLap(W); return { S: G.pts.map(pj), c: pj(G.ctr), plan: G.pts.map(v => [v.x, v.z]) }; /* (plan: the lap from above, for where its corners are) */
}
/** The Broadcast mode opening's circuit made beforehand: { fps, w, h, frames: [webp Blob] } at w × h, or null (not this circuit). */
async function gtPrep(B, w, h, say) {
  if (!gtOk(B) || !R3.ready) return null; const fps = 30, len = BCI.tyres - BCI.track, n = Math.ceil(len * fps), frames = new Array(n), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), wait = [], ratio = R3.R.getPixelRatio(), yieldNow = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); });
  R3.busy = true; try {
    R3.R.setPixelRatio(1); R3.R.setSize(w, h, false); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix();
    for (let f = 0; f < n; f++) { if (!gtRec(B, BCI.track + f / fps, !f, fps)) return null; g.drawImage(R3.R.domElement, 0, 0, w, h); wait.push(new Promise(res => cv.toBlob(b => { frames[f] = b; res(); }, 'image/webp', 0.88))); if (wait.length > 6) await wait.shift(); if (!(f % 10)) { say?.(`Getting the circuit ready… ${Math.round(f / n * 100)}%`); await yieldNow(); } }
    await Promise.all(wait); return frames.every(Boolean) ? { fps, w, h, frames } : null;
  } finally { GT.rec = null; R3.busy = false; R3.R.setPixelRatio(ratio); r3Size(); R3.dirty = true; }
}
/** A video's frame of the intro's circuit: the 3D drawn (true), or not this circuit (false). */
function gtRec(B, u, first, fps) {
  const t = u - BCI.track, len = BCI.tyres - BCI.track; if (t < 0 || t >= len || !gtOk(B) || !R3.ready) return false;
  GT.rec = { t, len }; r3Draw(first ? 0 : 1 / fps); return true;
}
