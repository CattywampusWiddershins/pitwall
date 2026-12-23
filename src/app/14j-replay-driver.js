'use strict';
/* =========================================================================
   The drivers in the 3D replay: the game's own driver sits in every car, in their team's suit, with the helmet the
   replay already gives them (r3Helmet) on their head (replay-3d.js reads them: driver, driverKit, driverClips).
   They steer: the arms and hands follow the steering wheel, as the game's own in-car moves have them (each team's car
   has its own, as its wheel sits in its own place). Now and then they press a button on the wheel, flick the DRS or
   straight mode open, put the pit limiter on at the pit entry, shake a fist after contact that did damage, and wave on
   the way in when the race is over.
   Every driver is the same model, so they're drawn together: each team's drivers at once (one InstancedMesh a team and
   level of detail), their bones in one picture of numbers (a row of matrices a car) that the drawing reads. The
   steering is worked out once for every picture of the game's move, so most drivers only need two of them mixed.
   ========================================================================= */
const DRV = { job: null, base: null, sets: {}, kits: {}, shows: {}, meshes: new Map(), W: null, tex: null, data: null, rows: 0, U: { value: null } };
const DRV_NEAR = 9, DRV_FAR = 110; // m: the finer body for a car this close to the camera (and the one we're in); none past the far one, as the helmets
const DRV_SLOTS = { suit: [0, 0, 0.5, 1], gloves: [0.5, 0, 0.25, 0.5], harness: [0.75, 0, 0.25, 0.5], hans: [0.5, 0.5, 0.25, 0.5] }; // where each of a team's pictures goes in its one picture (x, y, w, h)
const DRV_PART = { incar_livery_v2: 'suit', gloves: 'gloves', harness: 'harness', hans_device: 'hans' };
const DRV_LEG = /Thigh|Calf|Foot|Toe|Knee|Femoris|knee/; // (inside the car: not drawn)
const DRV_BUTTONS = ['radio', 'brake_bias_up', 'brake_bias_down', 'ers_activated', 'tyre_mix_dial_change'];
const DRV_WAVES = ['1st_place_celebration_01', '1st_place_celebration_02', '1st_place_celebration_03', '1st_place_celebration_04', '1st_place_celebration_05', '1st_place_celebration_06'];
const DRV_ANGRY = ['gesture_l_angry', 'gesture_r_angry', 'gesture02_l_angry', 'gesture02_r_angry', 'gesture03_l_angry', 'gesture03_r_angry'];
const DRV_EVERY = 34; // s: about how often a driver presses something on the wheel
const drvHash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- what comes from the game: the body once, each team's suit and each car's moves once
function drvBase() {
  return DRV.job ||= window.api.replay3d.driver().then((r) => {
    if (!r?.ok) throw new Error(r?.error || 'No driver'); const L = r3Read(r), ab = r.bin.buffer, o = r.bin.byteOffset || 0, B = r.bones, n = B.length, ibs = L.f(r.ib);
    const ib = B.map((_, k) => new THREE.Matrix4().fromArray(ibs, k * 16)), leg = B.map(b => DRV_LEG.test(b.n));
    const lods = r.lods.map(P => P.map(p => ({ name: p.name, pos: L.f(p.pos), nor: L.f(p.nor), uv: L.f(p.uv), idx: L.i(p.idx), sk: new Uint16Array(ab, o + p.sk[0], p.sk[1] / 2), wt: L.u(p.wt) })));
    // only the bones that move what's drawn go to the drawing
    const used = new Set(); for (const P of lods) for (const p of P) for (let v = 0; v < p.sk.length; v++) if (p.wt[v]) used.add(p.sk[v]);
    const head = B.findIndex(b => b.n === 'Bip01 Head'); const list = [...used].sort((a, b) => a - b), at = new Map(list.map((k, j) => [k, j]));
    const geos = lods.map((P) => {
      let nv = 0, ni = 0; for (const p of P) { nv += p.pos.length / 3; ni += p.idx.length; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), sk = new Uint16Array(nv * 4), wt = new Uint8Array(nv * 4), tint = new Uint8Array(nv), idx = []; let v0 = 0;
      for (const p of P) {
        const slot = DRV_SLOTS[DRV_PART[p.name]], m = p.pos.length / 3; if (!slot) continue; pos.set(p.pos, v0 * 3); nor.set(p.nor, v0 * 3);
        for (let v = 0; v < m; v++) {
          uv[(v0 + v) * 2] = slot[0] + Math.min(1, Math.max(0, p.uv[v * 2])) * slot[2]; uv[(v0 + v) * 2 + 1] = slot[1] + Math.min(1, Math.max(0, p.uv[v * 2 + 1])) * slot[3];
          for (let c = 0; c < 4; c++) { sk[(v0 + v) * 4 + c] = at.get(p.sk[v * 4 + c]) ?? 0; wt[(v0 + v) * 4 + c] = p.wt[v * 4 + c]; }
          tint[v0 + v] = p.name === 'incar_livery_v2' || p.name === 'gloves' ? 255 : 0;
        }
        const top = (v) => { let b = 0; for (let c = 1; c < 4; c++) if (p.wt[v * 4 + c] > p.wt[v * 4 + b]) b = c; return leg[p.sk[v * 4 + b]]; };
        for (let i = 0; i < p.idx.length; i += 3) { const a = p.idx[i], b = p.idx[i + 1], c = p.idx[i + 2]; if (top(a) && top(b) && top(c)) continue; idx.push(a + v0, b + v0, c + v0); } // (the legs are inside the car)
        v0 += m;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(sk, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 1, true)); g.setIndex(idx); return g;
    });
    const D = { B, n, ib, head, used: list, nu: list.length, geos, root: B.findIndex(b => b.n === 'Bip01'), byName: new Map(B.map((b, k) => [b.n, k])) };
    D.W = B.map(() => new THREE.Matrix4()); D.glove = lods[0].find(p => p.name === 'gloves') || null; return (DRV.base = D);
  }).catch((e) => { console.warn('driver', e); DRV.failed = true; throw e; });
}
/** A car's moves (year: its car's; team: Pitwall's, or null for the plain car), with the steering worked out for each of its pictures. */
function drvSet(year, team, grip) {
  const key = `${year}:${team || ''}:${grip?.key || ''}`; const had = DRV.sets[key]; if (had) return had;
  const job = DRV.sets[key] = window.api.replay3d.driverClips(year, team).then((r) => {
    if (!r?.ok) throw new Error(r?.error || 'No moves'); const D = DRV.base, L = r3Read(r), ab = r.bin.buffer, o = r.bin.byteOffset || 0, st = r.steer, nf = st.n, n = D.n;
    const Q = new Float32Array(nf * n * 4), root = L.f(st.root), qs = new Int16Array(ab, o + st.q[0], st.q[1] / 2), ix = st.b.map(x => D.byName.get(x) ?? -1);
    for (let f = 0; f < nf; f++) { for (let k = 0; k < n; k++) Q.set(D.B[k].q, (f * n + k) * 4); ix.forEach((k, j) => { if (k < 0) return; const a = (f * st.b.length + j) * 4; Q.set([qs[a] / 32767, qs[a + 1] / 32767, qs[a + 2] / 32767, qs[a + 3] / 32767], (f * n + k) * 4); }); }
    drvReach(D, Q, root, st.wheel, grip);
    const skin = new Float32Array(nf * D.nu * 16), head = new Float32Array(nf * 16); for (let f = 0; f < nf; f++) drvFK(D, Q.subarray(f * n * 4, (f + 1) * n * 4), root.subarray(f * 3, f * 3 + 3), skin, f * D.nu * 16, head, f * 16);
    const moves = {}; for (const [k, m] of Object.entries(r.moves)) moves[k] = drvMove(D, m, ab, o, true);
    return (job.v = { Q, root, skin, head, wheel: st.wheel, nf, moves, set: r.set });
  }).catch((e) => { console.warn('driver moves', e); throw e; });
  return job;
}
/**
 * Where a car's steering wheel is held (from the wheel as Pitwall draws it): its middle, and the middle of each grip as
 * it sits on the wheel (x out to the side; the left one's at +x). Null for a car without a wheel.
 */
function drvGrip(c) {
  const m = c.model; if (m.drvGrip !== undefined) return m.drvGrip; const g = c.b.steers[0], X = g?.children.filter(k => k.isMesh) || []; if (!X.length) return (m.drvGrip = null);
  const P = X.length === 1 ? X[0].geometry.attributes.position.array : Float32Array.from(X.flatMap(x => Array.from(x.geometry.attributes.position.array))); /* (all the wheel's pieces: the carbon too) */ let far = 0; for (let i = 0; i < P.length; i += 3) far = Math.max(far, Math.abs(P[i]));
  const side = (sg) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) { if (P[i] * sg < far * 0.75) continue; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[i + j]); hi[j] = Math.max(hi[j], P[i + j]); } } return lo.map((v, j) => (v + hi[j]) / 2); };
  const at = g.position.toArray(), L = side(1), R = side(-1); return (m.drvGrip = { at, L, R, key: [...at, ...L, ...R].map(v => Math.round(v * 1000)).join(',') });
}
/**
 * The game's steering is made for the game's own car, whose wheel can sit a few centimetres from where this car has it:
 * each arm is bent (shoulder and elbow, the hand kept as it is) so the closed hand is round its grip, all the way round.
 */
const _rv = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()), _rq = [0, 1, 2, 3, 4, 5].map(() => new THREE.Quaternion()), _rm = new THREE.Matrix4();
function drvReach(D, Q, root, wheel, grip) {
  const p = D.glove; if (!p || !grip) return; const n = D.n, nf = wheel.length, scratch = new Float32Array(D.nu * 16), hs = new Float32Array(16); let mid = 0; for (let f = 1; f < nf; f++) if (Math.abs(wheel[f]) < Math.abs(wheel[mid])) mid = f;
  const fk = (f) => drvFK(D, Q.subarray(f * n * 4, (f + 1) * n * 4), root.subarray(f * 3, f * 3 + 3), scratch, 0, hs, 0), W = D.W, B = D.B;
  const arms = ['L', 'R'].map((s) => { const ua = D.byName.get(`Bip01 ${s} UpperArm`), fa = D.byName.get(`Bip01 ${s} Forearm`), h = D.byName.get(`Bip01 ${s} Hand`); return ua != null && fa != null && h != null && B[h].up === fa && B[fa].up === ua ? { s, ua, fa, h, g: new THREE.Vector3(...grip[s]) } : null; }).filter(Boolean);
  // where the closed hand is on each hand (the glove's hand and fingers, as the steering holds them straight ahead)
  fk(mid); const v = _rv[0], acc = _rv[1];
  for (const a of arms) {
    const own = new RegExp(`Bip01 ${a.s} (Hand|Finger)`); acc.set(0, 0, 0); let k = 0;
    for (let i = 0; i < p.pos.length / 3; i++) { let b = 0; for (let c = 1; c < 4; c++) if (p.wt[i * 4 + c] > p.wt[i * 4 + b]) b = c; if (!own.test(B[p.sk[i * 4 + b]].n)) continue; const sum = _rv[2].set(0, 0, 0); for (let c = 0; c < 4; c++) { const w = p.wt[i * 4 + c] / 255; if (!w) continue; const bn = p.sk[i * 4 + c]; sum.addScaledVector(v.fromArray(p.pos, i * 3).applyMatrix4(_rm.multiplyMatrices(W[bn], D.ib[bn])), w); } acc.add(sum); k++; }
    a.fist = k ? acc.divideScalar(k).applyMatrix4(_rm.copy(W[a.h]).invert()).clone() : null;
  }
  for (let f = 0; f < nf; f++) {
    fk(f); const turn = _rm.makeRotationZ(wheel[f]).clone();
    for (const a of arms) {
      if (!a.fist) continue; const A = _rv[0].setFromMatrixPosition(W[a.ua]), Bp = _rv[1].setFromMatrixPosition(W[a.fa]), C = _rv[2].setFromMatrixPosition(W[a.h]);
      const want = _rv[3].copy(a.g).applyMatrix4(turn).add(_rv[4].fromArray(grip.at)), miss = want.sub(_rv[4].copy(a.fist).applyMatrix4(W[a.h])); if (miss.length() > 0.2) miss.setLength(0.2); const T = _rv[4].copy(C).add(miss);
      const l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C), d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, A.distanceTo(T)));
      const u = _rv[5].subVectors(A, Bp), w2 = new THREE.Vector3().subVectors(C, Bp), axis = new THREE.Vector3().crossVectors(u, w2); if (axis.lengthSq() < 1e-12) continue; axis.normalize();
      const now = u.angleTo(w2), to = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))), Re = _rq[0].setFromAxisAngle(axis, to - now);
      const C2 = w2.applyQuaternion(Re).add(Bp), Rs = _rq[1].setFromUnitVectors(C2.sub(A).normalize(), new THREE.Vector3().subVectors(T, A).normalize());
      const qU = _rq[2].setFromRotationMatrix(W[a.ua]), qF = _rq[3].setFromRotationMatrix(W[a.fa]), qH = _rq[4].setFromRotationMatrix(W[a.h]), qP = _rq[5].setFromRotationMatrix(W[B[a.ua].up]);
      const nU = Rs.clone().multiply(qU), nF = Rs.clone().multiply(Re).multiply(qF), put = (k, q) => q.toArray(Q, (f * n + k) * 4);
      put(a.ua, qP.invert().multiply(nU)); put(a.fa, nU.clone().invert().multiply(nF)); put(a.h, nF.invert().multiply(qH));
    }
  }
}
/** A car's driver's suit: an older season's from an add-on (dmKit), else their team's in the game's nearest year, else null (the plain one). */
function drvSuit(c) {
  if (c.season <= 2024 && c.id && DM.opt) { if (!('kitSuit' in c)) c.kitSuit = dmKit(c.full, c.tm, c.season)?.suit || null; if (c.kitSuit) return c.kitSuit; } // (asked once a car, once what the add-ons have is known)
  return DM_SUITS[c.root] ? `${Math.min(2026, Math.max(2024, c.season || 2026))}-${DM_SUITS[c.root]}` : null;
}
/** Everything a car's driver is drawn with, read from the game before the race plays (me: the car as drawn). Never fails: what can't be read is left out, as when drawing. */
async function drvReady(me) {
  try { await drvBase(); } catch { return; } await dmOptions().catch(() => null); const c = me.c, suit = drvSuit(c);
  await Promise.all([drvSet(c.year, c.team, drvGrip(me)), drvKit(suit), drvShows(c.year)].map(p => p.catch(() => null)));
}
/** The gestures every driver has, for a season's cars. */
function drvShows(year) {
  const had = DRV.shows[year]; if (had) return had;
  const job = DRV.shows[year] = window.api.replay3d.driverClips(year, '*').then((r) => { if (!r?.ok) throw new Error(r?.error); const ab = r.bin.buffer, o = r.bin.byteOffset || 0, out = {}; for (const [k, m] of Object.entries(r.moves)) out[k] = drvMove(DRV.base, m, ab, o, false); return (job.v = out); }).catch((e) => { console.warn('driver gestures', e); throw e; });
  return job;
}
/**
 * A move ready to play over the steering. A button's is added to the hand as it is (the press of a finger, wherever the
 * wheel is: from its first picture); a gesture's takes over the bones it moves (an arm, the head), from wherever they were.
 */
function drvMove(D, m, ab, o, add) {
  const q = new Int16Array(ab, o + m.q[0], m.q[1] / 2), nb = m.b.length, ix = m.b.map(x => D.byName.get(x) ?? -1), Q = new Float32Array(q.length); for (let i = 0; i < q.length; i++) Q[i] = q[i] / 32767;
  const moved = ix.map((k, j) => { if (k < 0) return false; for (let f = 1; f < m.n; f++) { const a = j * 4, b = (f * nb + j) * 4; if (Math.abs(Q[a] * Q[b] + Q[a + 1] * Q[b + 1] + Q[a + 2] * Q[b + 2] + Q[a + 3] * Q[b + 3]) < 0.9995) return true; } return false; });
  return { n: m.n, fps: m.fps, nb, ix, Q, moved, add, len: (m.n - 1) / m.fps };
}
/** A team's suit, gloves, harness and HANS device in one picture (suit: '2026-ferrari', or null for the plain one, painted). */
function drvKit(suit) {
  const key = suit || 'plain'; const had = DRV.kits[key]; if (had) return had;
  const job = DRV.kits[key] = window.api.replay3d.driverKit(suit).then((r) => { if (!r?.ok) throw new Error(r?.error || 'No suit'); return (job.v = { map: drvAtlas(r), own: !!r.own }); }).catch((e) => { console.warn('driver suit', e); throw e; });
  return job;
}
function drvAtlas(r) {
  const L = r3Read(r), R = R3.R, rt = new THREE.WebGLRenderTarget(2048, 1024, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, stencilBuffer: false });
  rt.texture.encoding = THREE.sRGBEncoding; rt.texture.anisotropy = 8; const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new THREE.PlaneGeometry(2, 2), junk = [geo];
  for (const [k, cell] of Object.entries(DRV_SLOTS)) {
    const t = r3Tex(L, r.tex[k]); if (t) { t.minFilter = THREE.LinearFilter; junk.push(t); } // (the picture copied as it's stored: it's read as sRGB when drawn)
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: t }, has: { value: t ? 1 : 0 }, cell: { value: new THREE.Vector4(...cell) } }, depthTest: false, depthWrite: false,
      vertexShader: 'uniform vec4 cell; varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4((cell.xy + uv * cell.zw) * 2.0 - 1.0, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float has; varying vec2 vUv; void main() { gl_FragColor = has > 0.5 ? vec4(texture2D(map, vUv).rgb, 1.0) : vec4(0.45, 0.45, 0.45, 1.0); }' });
    junk.push(m); sc.add(new THREE.Mesh(geo, m));
  }
  const was = R.getRenderTarget(); R.setRenderTarget(rt); R.render(sc, cam); R.setRenderTarget(was); for (const x of junk) x.dispose(); return rt.texture;
}

// ---- a pose: the bones' places from their turns (Q: each bone's, n x 4; root: the body's place), as the matrices the drawing needs
const _dq = new THREE.Quaternion(), _dv = new THREE.Vector3(), _ds = new THREE.Vector3(), _dm = new THREE.Matrix4(), _dm2 = new THREE.Matrix4();
function drvFK(D, Q, root, out, o, head, ho) {
  const { B, W, n } = D;
  for (let k = 0; k < n; k++) {
    const b = B[k]; if (k === D.root) _dv.set(root[0], root[1], root[2]); else _dv.fromArray(b.p); _dq.set(Q[k * 4], Q[k * 4 + 1], Q[k * 4 + 2], Q[k * 4 + 3]).normalize(); _ds.fromArray(b.s); _dm.compose(_dv, _dq, _ds);
    if (b.up >= 0 && b.up < k) W[k].multiplyMatrices(W[b.up], _dm); else W[k].copy(_dm);
  }
  for (let j = 0; j < D.nu; j++) { const k = D.used[j]; _dm2.multiplyMatrices(W[k], D.ib[k]); out.set(_dm2.elements, o + j * 16); }
  if (D.head >= 0) { _dm2.multiplyMatrices(W[D.head], D.ib[D.head]); head.set(_dm2.elements, ho); }
}
/** Which picture of the steering move has the wheel turned this far (radians): a picture and how far on to the next. */
function drvFrame(A, a) {
  const w = A.wheel, n = w.length; if (a <= w[0]) return [0, 0]; if (a >= w[n - 1]) return [n - 1, 0]; let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (w[m] <= a) lo = m; else hi = m; } return [lo, (a - w[lo]) / (w[hi] - w[lo] || 1)];
}
/** A move's turns at a moment (s into it), into Q: added to what's there (a button), or over it by weight w (a gesture: only the bones it moves). */
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _ql = new THREE.Quaternion();
function drvLay(M, s, w, Q) {
  const fr = Math.max(0, Math.min(M.n - 1, s * M.fps)), f0 = Math.floor(fr), f1 = Math.min(M.n - 1, f0 + 1), u = fr - f0, nb = M.nb;
  for (let j = 0; j < nb; j++) {
    const k = M.ix[j]; if (k < 0 || !M.moved[j]) continue; const a = (f0 * nb + j) * 4, b = (f1 * nb + j) * 4;
    _qa.set(M.Q[a], M.Q[a + 1], M.Q[a + 2], M.Q[a + 3]); if (u > 0) _qa.slerp(_qb.set(M.Q[b], M.Q[b + 1], M.Q[b + 2], M.Q[b + 3]), u); _ql.set(Q[k * 4], Q[k * 4 + 1], Q[k * 4 + 2], Q[k * 4 + 3]);
    if (M.add) { _q0.set(M.Q[j * 4], M.Q[j * 4 + 1], M.Q[j * 4 + 2], M.Q[j * 4 + 3]).invert().multiply(_qa); _qa.copy(_ql).multiply(_q0); }
    _ql.slerp(_qa, w); Q[k * 4] = _ql.x; Q[k * 4 + 1] = _ql.y; Q[k * 4 + 2] = _ql.z; Q[k * 4 + 3] = _ql.w;
  }
}

/*
  ---- what each driver does, and when: from the recording, worked out once a race. A button now and then (at moments
  fixed for each driver, so a replay shows the same each time); the pit limiter as they enter the pits; a fist shaken just
  after contact that damaged their car; and as the race ends, the winner celebrates twice on the way in and the next two
  wave once. DRS and straight mode open with a flick of the thumb, as the wings open.
*/
function drvLife(smp, cars, game, idOf) {
  const out = new Map(cars.map(c => [c.i, []]));
  for (let k = 1; k < smp.length; k++) {
    const prev = new Map(smp[k - 1].f.map(x => [x[0], x])), t = smp[k].t;
    for (const x of smp[k].f) {
      const p = prev.get(x[0]), L = out.get(x[0]); if (!p || !L) continue;
      if (x[7] === 3 && p[7] !== 3) { const h = drvHash(x[0], 7); if (x[1] === 1) L.push({ t: t + 2.5, k: DRV_WAVES[Math.floor(h * 6)] }, { t: t + 13, k: DRV_WAVES[Math.floor(drvHash(x[0], 8) * 6)] }); else if (x[1] <= 3) L.push({ t: t + 3 + h * 4, k: DRV_WAVES[Math.floor(h * 6)] }); }
      if (x[6] && !p[6] && x[7] === 2) L.push({ t, k: 'pit_limiter_activate' });
    }
  }
  for (const q of game?.incidents || []) {
    if (!q.dmg?.length || q.t == null) continue; const at = clipAt(smp, q.t); if (at == null) continue;
    for (const d of q.dmg) { const c = cars.find(x => idOf(x.i) === d); if (c) out.get(c.i).push({ t: at + 1.2, k: DRV_ANGRY[Math.floor(drvHash(c.i, Math.round(at)) * 6)] }); }
  }
  for (const L of out.values()) L.sort((a, b) => a.t - b.t); return out;
}
/** What a driver's doing at t, besides steering: [{ M (the move), s (how far into it), w (how much) }]. */
function drvNow(c, A, G, life, t, wheel) {
  const out = [], put = (M, t0, show) => { if (!M) return; const s = t - t0; if (s < 0 || s > M.len) return; const e = (x) => Math.min(1, Math.max(0, x)); let w = show ? Math.min(e(s / 0.35), e((M.len - s) / 0.45)) : 1; if (show) w *= e((0.9 - Math.abs(wheel)) / 0.4); /* (a gesture only with the wheel near straight: the hand's off it) */ if (w > 0.01) out.push({ M, s, w }); };
  const slot = Math.floor(t / DRV_EVERY), h = drvHash(c.i, slot); put(A.moves[DRV_BUTTONS[Math.floor(drvHash(c.i, slot + 9999) * DRV_BUTTONS.length)]], slot * DRV_EVERY + h * (DRV_EVERY - 2), false);
  if (c.drs != null) put(A.moves.drs_activated, c.drs, false);
  for (const e of life || []) { if (e.t > t) break; put(A.moves[e.k] || G?.[e.k], e.t, !A.moves[e.k]); }
  return out;
}

// ---- drawing them
function drvMat(map, tint) {
  const u = { uBones: DRV.U, uTint: { value: new THREE.Color(tint ?? 0xffffff) } }, m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0, envMap: R3.env, envMapIntensity: 0.45 }); m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skinIndex; attribute vec4 skinWeight; attribute float aRow; attribute float tint; uniform highp sampler2D uBones; varying float vTint;\nmat4 drvBone(float i) { int x = int(i + 0.5) * 4, y = int(aRow + 0.5); return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }')
      .replace('#include <skinbase_vertex>', 'mat4 drvSkin = skinWeight.x * drvBone(skinIndex.x) + skinWeight.y * drvBone(skinIndex.y) + skinWeight.z * drvBone(skinIndex.z) + skinWeight.w * drvBone(skinIndex.w); vTint = tint;')
      .replace('#include <skinnormal_vertex>', 'objectNormal = normalize((drvSkin * vec4(objectNormal, 0.0)).xyz);').replace('#include <skinning_vertex>', 'transformed = (drvSkin * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; varying float vTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uTint, vTint);');
  };
  m.customProgramCacheKey = () => 'r3drv'; return m;
}
/** A team's drivers at one level of detail, drawn at once (made the first time it's needed; grows if there are more of them). */
function drvMesh(W, key, lod, map, tint, need) {
  const k = `${key}|${lod}`; let x = DRV.meshes.get(k);
  if (x && x.cap < need) { x.mesh.parent?.remove(x.mesh); x.mesh.dispose(); DRV.meshes.delete(k); x = null; }
  if (!x) {
    const cap = Math.max(4, need), src = DRV.base.geos[lod], g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a); g.setIndex(src.index); // (the body's shared; each lot has its rows)
    const row = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row);
    const mat = DRV.mats?.[key] || ((DRV.mats ||= {})[key] = drvMat(map, tint)); const mesh = new THREE.InstancedMesh(g, mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.count = 0;
    x = { mesh, row, cap, n: 0 }; DRV.meshes.set(k, x);
  }
  if (x.mesh.parent !== W.S) W.S.add(x.mesh); return x;
}
/** The bones' picture: a row for each car. */
function drvRows(n) {
  if (DRV.tex && DRV.rows >= n) return; DRV.tex?.dispose(); DRV.rows = Math.max(24, n); const w = DRV.base.nu * 4;
  DRV.data = new Float32Array(w * DRV.rows * 4); const t = DRV.tex = new THREE.DataTexture(DRV.data, w, DRV.rows, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; DRV.U.value = t;
}
const _dcar = new THREE.Matrix4(), _dlow = new THREE.Matrix4(), _dhel = new THREE.Matrix4().makeTranslation(0, 1.61, 0), _dQ = { a: null }, _dH = new Float32Array(16);
/** Each picture: every car near enough has its driver, posed for its steering and whatever else they're doing; their helmets go on their heads. */
function drvDraw(W, S, t, seat) {
  if (DRV.failed) return; const D = DRV.base; if (!D) { drvBase().then(() => { R3.dirty = true; }).catch(() => {}); return; }
  if (S.life && DRV.lifeKey !== S.key) { DRV.lifeKey = S.key; DRV.life = S.life(); } const life = S.life ? DRV.life : null;
  for (const x of DRV.meshes.values()) x.n = 0; drvRows(R3.drawn.length); const cam = R3.camera.position, nu16 = D.nu * 16, put = [];
  R3.drawn.forEach((c, row) => {
    if (!c.on || !c.p) return; const far = c.g.position.distanceTo(cam); if (far > DRV_FAR && c !== seat) return;
    const grip = drvGrip(c), A = drvSet(c.c.year, c.c.team, grip).v; if (!A) { drvSet(c.c.year, c.c.team, grip).then(() => { R3.dirty = true; }).catch(() => {}); return; }
    const suit = drvSuit(c.c), K = drvKit(suit).v; if (!K) { drvKit(suit).then(() => { R3.dirty = true; }).catch(() => {}); return; }
    const G = drvShows(c.c.year).v; if (!G) drvShows(c.c.year).then(() => { R3.dirty = true; }).catch(() => {});
    // the wheel as the car has it (r3Wheels), the moves of the moment, and the pose
    const wheel = -(c.ang || 0) * 7, [f0, u] = drvFrame(A, wheel), f1 = Math.min(A.nf - 1, f0 + 1); const wr = c.wr ?? 0, wf = c.wf ?? 0, open = Math.max(wr, wf) > 0.05; if (open && !c.drvOpen && t >= (c.drvT ?? -1e9)) c.drs = t; c.drvOpen = open; if (c.drs != null && (t < c.drs || t > c.drs + 2)) c.drs = null; c.drvT = t;
    const now = drvNow(c, A, G, life?.get(c.i), t, wheel), o = row * nu16, out = DRV.data;
    if (!now.length) { const a = f0 * nu16, b = f1 * nu16; for (let j = 0; j < nu16; j++) out[o + j] = A.skin[a + j] + (A.skin[b + j] - A.skin[a + j]) * u; for (let j = 0; j < 16; j++) _dH[j] = A.head[f0 * 16 + j] + (A.head[f1 * 16 + j] - A.head[f0 * 16 + j]) * u; }
    else {
      const n = D.n, Q = _dQ.a?.length === n * 4 ? _dQ.a : (_dQ.a = new Float32Array(n * 4)), a = f0 * n * 4, b = f1 * n * 4; for (let j = 0; j < n * 4; j += 4) { _qa.set(A.Q[a + j], A.Q[a + j + 1], A.Q[a + j + 2], A.Q[a + j + 3]); if (u > 0) _qa.slerp(_qb.set(A.Q[b + j], A.Q[b + j + 1], A.Q[b + j + 2], A.Q[b + j + 3]), u); Q[j] = _qa.x; Q[j + 1] = _qa.y; Q[j + 2] = _qa.z; Q[j + 3] = _qa.w; }
      for (const m of now) drvLay(m.M, m.s, m.w, Q); const r0 = A.root.subarray(f0 * 3, f0 * 3 + 3); drvFK(D, Q, r0, out, o, _dH, 0);
    }
    // the helmet on the head (it's modelled on a standing driver, 1.61 m up), at both of the car's nearer levels of detail
    _dcar.fromArray(_dH).multiply(_dhel); for (const h of c.b.heads) { h.matrixAutoUpdate = false; h.matrix.copy(_dcar); h.matrixWorldNeedsUpdate = true; }
    // the body: with the team's drivers, at the car's place (the model stands its wheels' lowest point on the ground)
    c.g.updateMatrix(); const key = `${suit || 'plain'}${K.own ? '' : ':' + c.c.col}`; put.push({ key, lod: c === seat || far < DRV_NEAR ? 0 : 1, K, col: c.c.col, row, m: new THREE.Matrix4().multiplyMatrices(c.g.matrix, _dlow.makeTranslation(0, -c.model.low, 0)) });
  });
  const need = new Map(); for (const q of put) need.set(`${q.key}|${q.lod}`, (need.get(`${q.key}|${q.lod}`) || 0) + 1);
  for (const q of put) { const x = drvMesh(W, q.key, q.lod, q.K.map, q.K.own ? 0xffffff : new THREE.Color(q.col).convertSRGBToLinear(), need.get(`${q.key}|${q.lod}`)); x.mesh.setMatrixAt(x.n, q.m); x.row.array[x.n] = q.row; x.n++; }
  for (const x of DRV.meshes.values()) { x.mesh.count = x.n; x.mesh.visible = x.n > 0; if (x.n) { x.mesh.instanceMatrix.needsUpdate = true; x.row.needsUpdate = true; } }
  if (put.length) DRV.tex.needsUpdate = true;
}
function drvClear() { for (const x of DRV.meshes.values()) x.mesh.parent?.remove(x.mesh); }
