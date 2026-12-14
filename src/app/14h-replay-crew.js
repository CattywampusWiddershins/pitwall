'use strict';
/* =========================================================================
   Pit crews in the 3D replay: the game's own crew, in the team's kit, doing each stop of a race recording
   (replay-3d.js reads them: crew, crewKit, crewClip). Each stop is found in the recording (a car standing still in the
   pit lane), and is played as one of the game's own kinds of stop:
   - stop / stop2: a normal stop (the game's 2.1 s and 2.58 s ones), whichever fits how long the car stood;
   - slow: a stop with a tyre that won't come off;
   - wing: a new front wing, when the car's front wing was damaged (recorded from 8.4) or, before that, when it stood
     long enough after contact that damaged it;
   and a time penalty served at the stop is the crew waiting before they start. The crew's moves are slowed or sped
   up (within limits) so the car leaves when the recording has it leave.
   ========================================================================= */
const CREW = { base: {}, kits: {}, clips: {}, rigs: [], race: null, off: new Map() };
const CREW_PEOPLE = ['fl_tg', 'fl_tf', 'fl_tr', 'fr_tg', 'fr_tf', 'fr_tr', 'rl_tg', 'rl_tf', 'rl_tr', 'rr_tg', 'rr_tf', 'rr_tr', 'fj', 'rj', 'fwa_l', 'fwa_r'];
const CREW_THINGS = { tyrenew_fl: 'front', tyrenew_fr: 'front', tyrenew_rl: 'back', tyrenew_rr: 'back', tyreold_fl: 'front', tyreold_fr: 'front', tyreold_rl: 'back', tyreold_rr: 'back', new_fw_prop: 'wing', old_fw_prop: 'wing' };
/*
  How each kind of stop runs, in the game's frames (30 a second): `wait` while the car comes down the pit lane, then
  `go` (the car comes to a stop at frame `on`, and is let go at `off`), then `after` as it drives off (moving from
  frame `leave`). A slow stop starts with `come` (the car stopping at its frame `comeOn`) and goes on with `go` from 0.
*/
const CREW_KINDS = {
  stop: { wait: 'streadyidle', go: 'ststptostcom_2point1_adj', on: 20, off: 76, after: 'stcomtostfin', leave: 6 },
  stop2: { wait: 'streadyidle', go: 'ststptostcom_2point58_adj', on: 20, off: 100, after: 'stcomtostfin', leave: 6 },
  slow: { wait: 'streadyidle', come: 'stcomto20fststp_adjust', comeOn: 86, go: 'ststptostcom_tyofferr01_adj', on: 0, off: 144, after: 'stcomtostfin', leave: 6 },
  wing: { wait: 'fwreadyidle', go: 'fwstptofwcom', on: 22, off: 246, after: 'fwcomtofwfin', leave: 6 },
};
const CREW_SEE = 220; // metres: crews further from the camera than this aren't drawn
const CREW_BEFORE = 30, CREW_BLEND = 0.3, CREW_LIFT = 0.05; // s before the stop the crew is out; s to change from one move to the next; m the jacks lift the car

/**
 * Every stop in a race recording, by car: [{ ta, tb (the first and last moments it was recorded standing still), Ts, Te
 * (when the car stops and is let go), pen (s of penalty waited first), kind }].
 */
function crewStops(smp, cars, game, idOf) {
  const out = new Map(); const pens = (game?.penalties || []).filter(p => (p.type === 4 || p.type === 1) && p.t != null).map(p => ({ ...p, at: clipAt(smp, p.t) })).filter(p => p.at != null);
  const hits = (game?.incidents || []).filter(q => q.dmg?.length).map(q => ({ ...q, at: q.t != null ? clipAt(smp, q.t) : null })).filter(q => q.at != null);
  for (const c of cars) {
    const d = idOf(c.i), L = []; let run = null, last = -1e9, from = -1;
    const at = (k) => smp[k]?.f.find(x => x[0] === c.i);
    for (let k = 1; k < smp.length; k++) {
      const a = at(k - 1), b = at(k); if (a?.[6] && from < 0) from = k - 1; if (!a?.[6]) from = -1;
      const still = a && b && a[6] && b[6] && a[7] === 2 && b[7] === 2 && Math.abs(b[3] - a[3]) < 0.3;
      if (still) { if (!run) run = { k0: k - 1, ta: smp[k - 1].t, from, d: a[3] }; run.k1 = k; run.tb = smp[k].t; continue; }
      if (!run) continue; const r = run; run = null;
      if (!r.from || r.from < 1 || !b || b[7] !== 2) continue; // (a start from the pit lane, or a car that stopped there for good)
      // (one stop can show as two, when the car shuffles a few centimetres in its box: the second carries the first on)
      const prev = L[L.length - 1]; if (prev && r.ta - prev.tb <= 1.6 && Math.abs(r.d - prev.d) < 4) { r.ta = prev.ta; r.k0 = prev.k0; L.pop(); last = prev.last; }
      let Ts = r.ta - 0.5, Te = r.tb + 0.5; if (r.tb - r.ta < 0.8) continue; // (a sample a second: the car stopped some time in the second before the first still one, and went in the second after)
      // from 8.6 the recording has the game's own time for the stop: the car stood for that long, round the middle of what the samples show
      let ms = 0; for (let k = r.k0; k <= Math.min(smp.length - 1, r.k1 + 3); k++) ms = Math.max(ms, at(k)?.[14] || 0); if (ms > 500 && ms < 60000) { const m = (r.ta + r.tb) / 2, w = Math.max(ms / 1000, r.tb - r.ta); Ts = m - w / 2; Te = m + w / 2; }
      const P = Te - Ts, est = !(ms > 500 && ms < 60000);
      const pen = Math.min(Math.max(0, P - 1.5), pens.filter(p => p.d === d && p.at > last && p.at < r.ta).reduce((s, p) => s + (+p.time || 0), 0));
      const fw0 = Math.max(-1, ...smp.slice(Math.max(0, r.k0 - 40), r.k0 + 1).map(S => S.f.find(x => x[0] === c.i)?.[13] ?? -1)), fw1 = at(Math.min(smp.length - 1, r.k1 + 2))?.[13] ?? -1;
      const hurt = hits.some(q => (q.dmg.includes(d)) && q.at > last && q.at < r.ta), work = P - pen;
      const wing = fw0 >= 0 && fw1 >= 0 ? fw0 > 0 && fw1 < fw0 : hurt && work >= 5;
      const old = at(r.k0)?.[9]; let nw = old; for (let k = r.k1 + 1; k < Math.min(smp.length, r.k1 + 90); k++) { const x = at(k)?.[9]; if (x != null && x !== old) { nw = x; break; } } // (the tyres it came in on, and the ones it left on)
      L.push({ i: c.i, team: c.team, ta: r.ta, tb: r.tb, k0: r.k0, last, d: r.d, Ts, Te, pen, old, nw, kind: wing ? 'wing' : work > (est ? 4.6 : 3.6) ? 'slow' : work > (est ? 3.3 : 2.5) ? 'stop2' : 'stop' }); last = r.tb; // (est: no timer, the length only to the second)
    }
    out.set(c.i, L);
  }
  return out;
}
/** The stop a car is in (or nearly in) at a moment, or null. */
function crewStopAt(i, t, wide = true) { const L = CREW.race?.stops.get(i); if (!L) return null; for (const s of L) if (t >= s.Ts - (wide ? CREW_BEFORE : 0) && t <= s.Te + (wide ? 4 : 0)) return s; return null; }
const CREW_INTO = 1.5, CREW_NEAR = 5, CREW_IN = 16, CREW_OUT = 14; // s the car takes to settle in its box; s round the stop it can be on its way in or out; m of pit lane it takes to turn in, and to turn out
/**
 * Where a car is, for recordings that only have its distance (before 8.0): in the pit box nearest where it stopped, from
 * a moment before it stops to a moment after it's let go, instead of on the pit lane's line.
 */
function crewInBox(W, i, T, p) {
  if (!W.boxes) return p; const L = CREW.race?.W === W ? CREW.race.stops.get(i) : null, s = L?.find(x => T > x.Ts - CREW_NEAR && T < x.Te + CREW_NEAR); if (!s) return p;
  if (s.box === undefined) s.box = (() => { const q = r3OnLine(W, r3Dist(W, s.d), 0, 1); if (!q.line2) return null; let best = null, bd = 15; for (const b of W.boxes) { const d = Math.hypot(b[0] - q.x, b[2] - q.z); if (d < bd) { bd = d; best = b; } } if (!best) return null; const n = r3Near(W, best[0], best[2], null, q.line2); return { line: q.line2, s: n.s, o: n.o, dx: best[3], dz: best[4] }; })();
  const B = s.box; if (!B || p.line2 !== B.line) return p; const e = (a, b) => Math.min(1, Math.max(0, (T - a) / (b - a))), u = Math.min(e(s.Ts - CREW_INTO, s.Ts), 1 - e(s.Te, s.Te + CREW_INTO)), w = u * u * (3 - 2 * u);
  // across into the box by how far it is from it, not by the clock, so the car turns in and out as a car would: pointing the way it goes
  const s2 = p.s2 + (B.s - p.s2) * w, ss = (x) => x * x * (3 - 2 * x), off = (q) => { const d = q - B.s; return B.o * ss(Math.min(1, Math.max(0, 1 - (d < 0 ? -d / CREW_IN : d / CREW_OUT)))); };
  const o2 = off(s2), a = r3At(W, B.line, s2, o2), f = r3At(W, B.line, s2 + 0.6, off(s2 + 0.6)), b = r3At(W, B.line, s2 - 0.6, off(s2 - 0.6)), g = Math.abs(B.o) > 0.01 ? o2 / B.o : 0;
  let dx = f.x - b.x, dz = f.z - b.z, h = Math.hypot(dx, dz) || 1; dx = dx / h + (B.dx - p.dx) * g; dz = dz / h + (B.dz - p.dz) * g; h = Math.hypot(dx, dz) || 1; // (and squared up to the box at the last)
  return { ...p, x: a.x, z: a.z, dx: dx / h, dz: dz / h, s2, o2, boxed: o2 !== 0 };
}
/** The tyres on a car at a moment: round a stop, the old ones until the crew has changed them, then the new ones (the recording only has them from the next sample, or the next lap). */
function crewTyre(i, t, live) {
  const R = CREW.race, S = R3.src; if (!R || R.key !== (S?.pitsKey || S?.key)) return live; const L = R.stops.get(i); if (!L) return live;
  for (const s of L) if (t >= s.Ts - 40 && t < s.Te + 60) { if (s.kind === 'wing' && s.old === s.nw) return live; const mid = s.Ts + s.pen + (s.Te - s.Ts - s.pen) * 0.45; return t < mid ? (s.old ?? live) : (s.nw ?? live); }
  return live;
}
/** A tyre the crew carries, with its compound's band on each side (marked where the sidewall's lettering goes). */
function crewTyreGeo(g) {
  const x = g.clone(), P = x.attributes.position, n = P.count; x.computeBoundingBox(); const b = x.boundingBox, ext = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], ax = ext.indexOf(Math.min(...ext)), mid = [(b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2];
  const r = new Float32Array(n); let rMax = 0; for (let k = 0; k < n; k++) { const v = [P.getX(k), P.getY(k), P.getZ(k)]; let s = 0; for (let a = 0; a < 3; a++) if (a !== ax) s += (v[a] - mid[a]) ** 2; r[k] = Math.sqrt(s); rMax = Math.max(rMax, r[k]); }
  const mark = new Uint8Array(n); for (let k = 0; k < n; k++) { const off = Math.abs([P.getX(k), P.getY(k), P.getZ(k)][ax] - mid[ax]); mark[k] = r[k] > rMax * 0.74 && r[k] < rMax * 0.87 && off > ext[ax] * 0.3 ? 1 : 0; }
  x.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); Object.assign(x.userData, { mark, ax, mid, r: rMax }); return x;
}
function crewTyrePaint(th, k) {
  if (th.k === k) return; th.k = k; const C = th.x.geometry.attributes.color, m = th.x.geometry.userData.mark, base = new THREE.Color(0x0a0a0b), band = R3_TYRE[k] ? base.clone().lerp(new THREE.Color(R3_TYRE[k]).convertSRGBToLinear(), 0.7) : base;
  for (let j = 0; j < m.length; j++) { const c = m[j] ? band : base; C.setXYZ(j, c.r, c.g, c.b); } C.needsUpdate = true;
}
/** How far the jacks have the car up (m). */
function crewLift(i, t) { const s = crewStopAt(i, t, false); if (!s) return 0; const e = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a))); return CREW_LIFT * Math.min(e(s.Ts + s.pen + 0.15, s.Ts + s.pen + 0.35, t), 1 - e(s.Te - 0.35, s.Te - 0.15, t)); }

// ---- what comes from the game: read once a season (the crew, and each part of a stop) or once a team (the kit)
const crewYear = (y) => (+y >= 2026 ? 2026 : +y === 2025 ? 2025 : 2024);
function crewBase(year) {
  const y = crewYear(year); return CREW.base[y] ||= (async () => {
    const r = await window.api.replay3d.crew(y); if (!r?.ok) throw new Error(r?.error || 'No crew'); const L = r3Read(r), ab = r.bin.buffer, o = r.bin.byteOffset || 0;
    const geo = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.f(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.f(p.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(L.f(p.uv), 2)); if (p.sk) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(ab, o + p.sk[0], p.sk[1] / 2), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(L.u(p.wt), 4, true)); } g.setIndex(new THREE.BufferAttribute(L.i(p.idx), 1)); return g; };
    const parts = r.parts.map(p => ({ name: p.name, g: geo(p) })); const ibs = L.f(r.ib); const inv = r.bones.map((_, k) => new THREE.Matrix4().fromArray(ibs, k * 16));
    // the crew wear one of two bodies and one of the helmets (each with its visor, where it has one), with the boots and gloves (the game calls
    // the boots a body and the gloves a helmet: they're told apart by where they are on a standing man)
    const box = (p) => { p.g.computeBoundingBox(); return p.g.boundingBox; }, heads = [];
    const bodies = parts.filter(p => p.name === 'body' && box(p).max.y > 1).sort((a, b) => b.g.index.count - a.g.index.count).slice(0, 2), feet = parts.find(p => p.name === 'body' && box(p).max.y < 0.4), hands = parts.find(p => p.name === 'helmet' && box(p).min.y < 1.2);
    parts.forEach((p, k) => { if (p.name === 'helmet' && p !== hands) heads.push([p, parts[k + 1]?.name === 'visor' ? parts[k + 1] : null]); });
    const props = {}; for (const [k, p] of Object.entries(r.props || {})) { const g = geo(p); g.computeVertexNormals(); props[k] = g; }
    const kit = {}; for (const [k, J] of Object.entries(r.kit || {})) { const ib = L.f(J.ib); kit[k] = { bones: J.bones, parts: J.parts.map(p => ({ g: geo(p), node: p.node })) }; void ib; } // (the jacks)
    return { bones: r.bones, inv, bodies, heads, feet, hands, props, kit };
  })().catch((e) => { delete CREW.base[y]; throw e; });
}
function crewKit(year, team) {
  const y = crewYear(year), key = `${y}:${team || ''}`; return CREW.kits[key] ||= (async () => {
    const r = await window.api.replay3d.crewKit(y, team || null); if (!r?.ok) throw new Error(r?.error || 'No kit'); const L = r3Read(r); return { body: r3Tex(L, r.tex.body), helmet: r3Tex(L, r.tex.helmet), own: !!r.tex.body?.own };
  })().catch((e) => { delete CREW.kits[key]; throw e; });
}
function crewClip(year, name) {
  const y = crewYear(year), key = `${y}:${name}`; const had = CREW.clips[key]; if (had) return had;
  const job = (async () => {
    const r = await window.api.replay3d.crewClip(y, name); if (!r?.ok) throw new Error(r?.error || 'No clip'); const ab = r.bin.buffer, o = r.bin.byteOffset || 0, L = r3Read(r);
    const who = {}; for (const [k, w] of Object.entries(r.who)) who[k] = { b: w.b, q: new Int16Array(ab, o + w.q[0], w.q[1] / 2), pb: w.pb, p: L.f(w.p), pc: w.pc };
    return (job.v = { n: r.n, fps: r.fps, len: r.len, who });
  })().catch((e) => { delete CREW.clips[key]; throw e; });
  CREW.clips[key] = job; return job;
}

// ---- a crew to put in the scene: everyone on their own skeleton, and the things they carry
function crewRig(B) {
  const g = new THREE.Group(), turn = new THREE.Group(), sc = new THREE.Group(); turn.rotation.y = Math.PI / 2; sc.position.set(-0.11, 0, -0.01); g.add(turn); turn.add(sc); g.visible = false;
  const std = (o) => new THREE.MeshStandardMaterial({ skinning: true, envMap: R3.env, roughness: 0.6, envMapIntensity: 0.6, ...o });
  const M = { body: std({ color: 0xffffff }), helmet: std({ color: 0xffffff, roughness: 0.3 }), visor: std({ color: 0x07080a, roughness: 0.06, envMapIntensity: 1.2 }), gear: std({ color: 0x101114, roughness: 0.75, envMapIntensity: 0.3 }) };
  const people = CREW_PEOPLE.map((name, n) => {
    const bones = B.bones.map((b) => { const x = new THREE.Bone(); x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); return x; });
    const holder = new THREE.Group(); B.bones.forEach((b, k) => { (b.up >= 0 && b.up < k ? bones[b.up] : holder).add(bones[k]); }); sc.add(holder);
    const sk = new THREE.Skeleton(bones, B.inv); const [helm, visor] = B.heads[(n * 5 + 3) % B.heads.length];
    for (const [p, m] of [[B.bodies[n % B.bodies.length], M.body], [helm, M.helmet], [visor, M.visor], [B.feet, M.gear], [B.hands, M.gear]]) { if (!p) continue; const x = new THREE.SkinnedMesh(p.g, m); x.bind(sk, new THREE.Matrix4()); x.frustumCulled = false; x.castShadow = true; holder.add(x); }
    return { name, bones, rest: B.bones };
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.9, envMap: R3.env, envMapIntensity: 0.15 }), carbon = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, envMap: R3.env, envMapIntensity: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, envMap: R3.env, envMapIntensity: 0.15 }); void dark;
  const things = Object.entries(CREW_THINGS).filter(([, k]) => B.props[k]).map(([name, k]) => { const x = new THREE.Mesh(k === 'wing' ? B.props[k] : crewTyreGeo(B.props[k]), k === 'wing' ? carbon : rubber); x.castShadow = true; x.visible = false; sc.add(x); return { name, x, own: x.material, tyre: k !== 'wing' ? (name.startsWith('tyrenew') ? 'nw' : 'old') : null }; });
  // the jacks: each on its own bones, which the stop's moves name (its top one where the scene's middle is, as the moves have it)
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.45, metalness: 0.6, envMap: R3.env, envMapIntensity: 0.7 });
  const jacks = Object.entries(B.kit || {}).map(([name, K]) => {
    const bones = K.bones.map((b) => { const x = new THREE.Bone(); if (b.up < 0) return x; x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); return x; }), holder = new THREE.Group(); K.bones.forEach((b, k) => { (b.up >= 0 && b.up < k ? bones[b.up] : holder).add(bones[k]); }); sc.add(holder);
    for (const { g, node } of K.parts) { const x = new THREE.Mesh(g, steel); x.castShadow = true; (bones[node] || holder).add(x); } // (each part moves whole, with its bone)
    return { name, holder, by: new Map(K.bones.map((b, k) => [b.n, bones[k]])) };
  });
  return { g, people, things, jacks, M: { ...M, steel }, stop: null, team: undefined };
}
/** The tyres the crew carries are the car's own wheels, in the place of the clip's (which are rough), each with its compound. */
function crewWheels(rig, x) {
  const p = R3.drawn.find(d => d.i === x.c.i)?.model;
  if (p && rig.wheelsOf !== p) {
    rig.wheelsOf = p; for (const m of Object.values(rig.walls || {})) m.dispose(); rig.walls = { old: r3Wall(p.wall), nw: r3Wall(p.wall) };
    for (const th of rig.things) {
      if (!th.tyre) continue; if (th.real) th.x.remove(th.real); th.real = null; th.x.material = th.own;
      const w = p.wheels[th.name.slice(-2).replace(/^r/, 'b')], U = th.x.geometry.userData; if (!w) continue;
      const g = new THREE.Group(); for (const [n, G] of Object.entries(w.parts)) { const m = new THREE.Mesh(G[0], n === 'tyre' ? rig.walls[th.tyre] : p.M[n]); m.castShadow = true; g.add(m); }
      g.position.fromArray(U.mid); if (U.ax === 1) g.rotation.z = Math.PI / 2; else if (U.ax === 2) g.rotation.y = -Math.PI / 2; // (the car's wheels turn on x)
      th.x.add(g); th.real = g; th.x.material = CREW.hide ||= new THREE.MeshBasicMaterial({ visible: false });
    }
  }
  for (const [k, m] of Object.entries(rig.walls || {})) { const c = x.s[k] ?? x.s.old, u = m.userData.u; u.uCol.value.set(R3_TYRE[c] || '#0d0d0e').convertSRGBToLinear(); u.uWet.value = c === 7 || c === 8 ? 1 : 0; }
}
/** Puts a rig's crew in a team's kit (the plain one where the game has none for them, tinted the team's colour). */
async function crewDress(rig, c) {
  const key = `${c.team}:${c.year}`; if (rig.team === key) return; rig.team = key; rig.dressed = false; let k = null; try { k = await crewKit(c.year, c.team); } catch { /* plain */ } if (rig.team !== key) return;
  const tint = k?.own ? 0xffffff : new THREE.Color(c.col).convertSRGBToLinear().getHex();
  for (const [n, m] of [['body', rig.M.body], ['helmet', rig.M.helmet]]) { m.map = k?.[n] || null; m.color.set(k?.[n] ? tint : c.col); if (!k?.[n]) m.color.convertSRGBToLinear(); m.needsUpdate = true; }
  rig.dressed = true; R3.dirty = true;
}

// ---- a crew's moves at a moment of its stop
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
/** Which parts of the stop are playing at t, and where in each: [{ clip name, frame (at 30 a second), weight }]. */
function crewWhere(s, t) {
  const K = CREW_KINDS[s.kind], work = s.Te - s.Ts - s.pen, r = Math.min(1.6, Math.max(0.6, (K.off - K.on) / 30 / Math.max(0.3, work))), go0 = s.Ts + s.pen;
  const seg = [{ at: -1e9, c: K.wait, f: () => 0 }];
  if (K.come && !s.pen) seg.push({ at: s.Ts - K.comeOn / 30, c: K.come, f: (x) => (x - (s.Ts - K.comeOn / 30)) * 30 });
  seg.push(s.pen || K.come ? { at: go0, c: K.go, f: (x) => K.on + (x - go0) * 30 * r } : { at: s.Ts - K.on / 30, c: K.go, f: (x) => x < s.Ts ? K.on + (x - s.Ts) * 30 : K.on + (x - s.Ts) * 30 * r });
  seg.push({ at: s.Te - K.leave / 30, c: K.after, f: (x) => (x - (s.Te - K.leave / 30)) * 30 });
  let j = 0; while (j + 1 < seg.length && seg[j + 1].at <= t) j++; const now = seg[j], w = j ? Math.min(1, (t - now.at) / CREW_BLEND) : 1;
  const out = [{ c: now.c, f: Math.max(0, now.f(t)), w }]; if (w < 1) out.push({ c: seg[j - 1].c, f: Math.max(0, seg[j - 1].f(t)), w: 1 - w }); return out;
}
/**
 * The wheel change in a stop's main move, by corner, in the clip's own frames: off (the old tyre leaves the hub) and on
 * (the new one is home). The clip brings the old tyres in on a car of its own, so before they come off they're the
 * car's own wheels; and once the new one is home, it's the car's own wheel again.
 */
const CREW_GO = Object.fromEntries(Object.values(CREW_KINDS).map(K => [K.go, K.on]));
function crewSwap(d, name) {
  if (d.swap) return d.swap; const on = CREW_GO[name], S = d.swap = {}; if (on == null) return S;
  const pos = (A, f) => [A.p[f * 3], A.p[f * 3 + 1], A.p[f * 3 + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const k of ['fl', 'fr', 'rl', 'rr']) {
    const O = d.who['tyreold_' + k], N = d.who['tyrenew_' + k]; if (!O?.pb.length || !N?.pb.length) continue;
    const f0 = Math.min(d.n - 1, Math.round(on * d.fps / 30)), hub = pos(O, f0); let off = null; for (let f = f0; f < d.n; f++) if (far(pos(O, f), hub) > 0.04) { off = f; break; }
    const home = pos(N, d.n - 1); let at = d.n - 1; while (at > 0 && far(pos(N, at - 1), home) < 0.06) at--;
    if (off != null) S[k] = { off, on: Math.max(off + 1, at) };
  }
  return S;
}
/** One bone's turn and place in a clip at a frame (30 a second), mixed into q and p by weight w. */
function crewPose(rig, year, parts, gone = null) {
  const C = parts.map(x => ({ ...x, d: crewClip(year, x.c).v })); if (C.some(x => !x.d)) return false;
  // the main move, if it's playing: which wheels are off the car now
  const G = C.find(x => CREW_GO[x.c] != null), sw = G ? crewSwap(G.d, G.c) : null, gf = G ? Math.min(G.d.n - 1, G.f * G.d.fps / 30) : 0;
  if (sw && gone) for (const [k, w] of Object.entries(sw)) if (gf >= w.off && gf < w.on) gone.add(k);
  for (const per of rig.people) {
    let any = false;
    for (const { d, f, w } of C) {
      const A = d.who[per.name]; if (!A) continue; const fr = Math.min(d.n - 1, f * d.fps / 30), k0 = Math.floor(fr), k1 = Math.min(d.n - 1, k0 + 1), u = fr - k0, nb = A.b.length, first = !any; any = true;
      A.b.forEach((bi, j) => { const q = A.q, a = (k0 * nb + j) * 4, b = (k1 * nb + j) * 4; _q.set(q[a] / 32767, q[a + 1] / 32767, q[a + 2] / 32767, q[a + 3] / 32767); if (u > 0) { _q2.set(q[b] / 32767, q[b + 1] / 32767, q[b + 2] / 32767, q[b + 3] / 32767); _q.slerp(_q2, u); } const x = per.bones[bi].quaternion; if (first) x.copy(_q); else x.slerp(_q, w); });
      for (const [bi, x, y, z] of A.pc) { _v.set(x, y, z); const P = per.bones[bi].position; if (first) P.copy(_v); else P.lerp(_v, w); }
      const np = A.pb.length; A.pb.forEach((bi, j) => { const p = A.p, a = (k0 * np + j) * 3, b = (k1 * np + j) * 3; _v.set(p[a], p[a + 1], p[a + 2]); if (u > 0) _v.lerp(_v2.set(p[b], p[b + 1], p[b + 2]), u); const P = per.bones[bi].position; if (first) P.copy(_v); else P.lerp(_v, w); });
    }
  }
  for (const J of rig.jacks || []) {
    let any = false;
    for (const { d, f, w } of C) {
      const A = d.who[J.name]; if (!A || !A.b.length) continue; const fr = Math.min(d.n - 1, f * d.fps / 30), k0 = Math.floor(fr), k1 = Math.min(d.n - 1, k0 + 1), u = fr - k0, nb = A.b.length, first = !any; any = true;
      A.b.forEach((n, j) => { const x = J.by.get(n)?.quaternion; if (!x) return; const q = A.q, a = (k0 * nb + j) * 4, b = (k1 * nb + j) * 4; _q.set(q[a] / 32767, q[a + 1] / 32767, q[a + 2] / 32767, q[a + 3] / 32767); if (u > 0) { _q2.set(q[b] / 32767, q[b + 1] / 32767, q[b + 2] / 32767, q[b + 3] / 32767); _q.slerp(_q2, u); } if (first) x.copy(_q); else x.slerp(_q, w); });
      for (const [n, x, y, z] of A.pc) { const P = J.by.get(n)?.position; if (!P) continue; _v.set(x, y, z); if (first) P.copy(_v); else P.lerp(_v, w); }
      const np = A.pb.length; A.pb.forEach((n, j) => { const P = J.by.get(n)?.position; if (!P) return; const p = A.p, a = (k0 * np + j) * 3, b = (k1 * np + j) * 3; _v.set(p[a], p[a + 1], p[a + 2]); if (u > 0) _v.lerp(_v2.set(p[b], p[b + 1], p[b + 2]), u); if (first) P.copy(_v); else P.lerp(_v, w); });
    }
    J.holder.visible = any;
  }
  for (const th of rig.things) {
    let any = false;
    for (const { d, f, w } of C) {
      const A = d.who[th.name]; if (!A || !A.b.length) continue; const fr = Math.min(d.n - 1, f * d.fps / 30), k0 = Math.floor(fr), k1 = Math.min(d.n - 1, k0 + 1), u = fr - k0, q = A.q; const first = !any; any = true;
      _q.set(q[k0 * 4] / 32767, q[k0 * 4 + 1] / 32767, q[k0 * 4 + 2] / 32767, q[k0 * 4 + 3] / 32767); if (u > 0) _q.slerp(_q2.set(q[k1 * 4] / 32767, q[k1 * 4 + 1] / 32767, q[k1 * 4 + 2] / 32767, q[k1 * 4 + 3] / 32767), u);
      if (A.pb.length) { const p = A.p; _v.set(p[k0 * 3], p[k0 * 3 + 1], p[k0 * 3 + 2]); if (u > 0) _v.lerp(_v2.set(p[k1 * 3], p[k1 * 3 + 1], p[k1 * 3 + 2]), u); } else if (A.pc[0]) _v.set(A.pc[0][1], A.pc[0][2], A.pc[0][3]);
      if (first) { th.x.quaternion.copy(_q); th.x.position.copy(_v); } else { th.x.quaternion.slerp(_q, w); th.x.position.lerp(_v, w); }
    }
    // a tyre is only carried while it's off the car: the old one from when it comes off, the new one until it's home
    const k = th.tyre ? th.name.slice(-2) : null, sk = k && sw?.[k];
    if (th.tyre === 'old') any = any && (G && sk ? gf >= sk.off : /fin$/.test(C[0].c));
    if (th.tyre === 'nw' && sk && G) any = any && gf < sk.on;
    th.x.visible = any;
  }
  return true;
}

/** Each frame: a crew at every stop near the camera, in the team's kit, where the car stops. */
function crewDraw(W, S, t) {
  CREW.off.clear(); const R = CREW.race; if (!R || R.key !== (S.pitsKey || S.key) || R.W !== W) { for (const rig of CREW.rigs) rig.g.visible = false; return; }
  const cam = R3.camera.position, want = [];
  for (const c of S.cars) { const s = crewStopAt(c.i, t); if (!s) continue; const p = s.p ||= (() => { const q = S.poses(W, (s.ta + s.tb) / 2).get(c.i); return q ? { x: q.x, z: q.z, y: r3At(W, q.line, q.s, q.o).y, yaw: Math.atan2(q.dx, q.dz) } : null; })(); if (!p) continue; const far = Math.hypot(p.x - cam.x, p.z - cam.z); if (far < CREW_SEE) want.push({ s, c, p, far }); }
  // a team has one crew: at a double stop, the stop going on (or the next one)
  const gap = (s) => t < s.Ts - 1 ? s.Ts - 1 - t : t > s.Te + 2 ? t - s.Te - 2 : 0; const one = new Map(); for (const x of want) { const k = x.c.team || x.c.i, o = one.get(k); if (!o || gap(x.s) < gap(o.s) || (gap(x.s) === gap(o.s) && x.s.Ts > o.s.Ts)) one.set(k, x); }
  want.length = 0; want.push(...one.values()); want.sort((a, b) => a.far - b.far); want.length = Math.min(want.length, 3);
  for (const rig of CREW.rigs) if (!want.some(x => x.s === rig.stop)) { rig.stop = null; rig.g.visible = false; }
  for (const x of want) {
    let rig = CREW.rigs.find(r => r.stop === x.s); if (!rig) { rig = CREW.rigs.find(r => !r.stop); if (!rig) { const B = CREW.base[crewYear(x.c.year)]?.v; if (!B) { crewNeed(x.c.year); continue; } if (CREW.rigs.length >= 3) continue; rig = crewRig(B); rig.year = crewYear(x.c.year); W.S.add(rig.g); CREW.rigs.push(rig); } rig.stop = x.s; crewDress(rig, x.c); }
    const parts = crewWhere(x.s, t); for (const q of parts) crewClip(rig.year, q.c).then(() => { R3.dirty = true; }).catch(() => {});
    for (const th of rig.things) if (th.tyre) crewTyrePaint(th, x.s[th.tyre] ?? x.s.old); crewWheels(rig, x);
    rig.g.position.set(x.p.x, x.p.y, x.p.z); rig.g.rotation.y = x.p.yaw; const gone = new Set(); rig.g.visible = !!rig.dressed && crewPose(rig, rig.year, parts, gone); if (rig.g.visible && gone.size) CREW.off.set(x.c.i, gone);
  }
}
/** Starts reading a season's crew (once), redrawing when it's in. */
function crewNeed(year) { const y = crewYear(year); const j = crewBase(y); if (!j.watched) { j.watched = true; j.then((v) => { j.v = v; CREW.base[y].v = v; R3.dirty = true; }).catch((e) => console.warn('crew', e)); } }
/** A race is in view: find its stops, and start reading what its crews need. */
function crewRace(S, W) {
  const key = S?.pitsKey || S?.key; if (!S?.pits || (CREW.race?.key === key && CREW.race.W === W)) return; crewClear(); const stops = S.pits(); CREW.race = { key, W, stops };
  const years = new Set(), kinds = new Set(); for (const c of S.cars) if (stops.get(c.i)?.length) { years.add(crewYear(c.year)); for (const s of stops.get(c.i)) kinds.add(s.kind); }
  for (const y of years) { crewNeed(y); for (const k of kinds) { const K = CREW_KINDS[k]; for (const n of [K.wait, K.come, K.go, K.after]) if (n) crewClip(y, n).catch((e) => console.warn('crew', e)); } }
}
function crewClear() { for (const rig of CREW.rigs) { rig.g.parent?.remove(rig.g); for (const m of [...Object.values(rig.M), ...Object.values(rig.walls || {})]) m.dispose(); } CREW.rigs = []; CREW.race = null; }
