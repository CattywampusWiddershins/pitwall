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
  How each kind of stop runs, in the game's frames (30 a second): the crew come `out` of the garage (`outF` frames),
  `wait` while the car comes down the pit lane, then `go` (the car comes to a stop at frame `on`, and is let go at
  `off`), then `after` as it drives off (moving from frame `leave`; `afterF` frames), and walk `back` into the garage
  (`backF` frames). A slow stop starts with `come` (the car stopping at its frame `comeOn`) and goes on with `go` from 0.
*/
const CREW_KINDS = {
  stop: { out: 'ingatostready', outF: 179, wait: 'streadyidle', go: 'ststptostcom_2point1_adj', on: 20, off: 76, after: 'stcomtostfin', leave: 6, afterF: 40, back: 'stfintoinga', backF: 471 },
  stop2: { out: 'ingatostready', outF: 179, wait: 'streadyidle', go: 'ststptostcom_2point58_adj', on: 20, off: 100, after: 'stcomtostfin', leave: 6, afterF: 40, back: 'stfintoinga', backF: 471 },
  slow: { out: 'ingatostready', outF: 179, wait: 'streadyidle', come: 'stcomto20fststp_adjust', comeOn: 86, go: 'ststptostcom_tyofferr01_adj', on: 0, off: 144, after: 'stcomtostfin', leave: 6, afterF: 40, back: 'stfintoinga', backF: 471 },
  wing: { out: 'ingatofwready', outF: 179, wait: 'fwreadyidle', go: 'fwstptofwcom', on: 22, off: 246, after: 'fwcomtofwfin', leave: 6, afterF: 40, back: 'fwfintoinga', backF: 552 },
};
const CREW_SEE = 220; // metres: crews further from the camera than this aren't drawn
const CREW_BEFORE = 20, CREW_BLEND = 0.3, CREW_LIFT = 0.05; // s before the stop the crew come out; s to change from one move to the next; m the jacks lift the car (before the moves are in)
/** When the crew are back in the garage after a stop. */
const crewEnd = (s) => { const K = CREW_KINDS[s.kind]; return s.Te + (K.afterF - K.leave + K.backF) / 30; };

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
      // (and a car that waited behind its team mate, then moved up into the box, only stopped in the box)
      else if (prev && r.ta - prev.tb <= 3.5 && r.d - prev.d >= 4 && r.d - prev.d < 30) { L.pop(); last = prev.last; }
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
function crewStopAt(i, t, wide = true) { const L = CREW.race?.stops.get(i); if (!L) return null; for (const s of L) if (t >= s.Ts - (wide ? CREW_BEFORE : 0) && t <= (wide ? crewEnd(s) : s.Te)) return s; return null; }
const CREW_INTO = 1.5, CREW_NEAR = 5, CREW_IN = 16, CREW_OUT = 14; // s the car takes to settle in its box; s round the stop it can be on its way in or out; m of pit lane it takes to turn in, and to turn out
/**
 * Where a car is, for recordings that only have its distance (before 8.0): in the pit box nearest where it stopped, from
 * a moment before it stops to a moment after it's let go, instead of on the pit lane's line.
 */
function crewInBox(W, i, T, p) {
  if (!W.boxes) return p; const L = CREW.race?.W === W ? CREW.race.stops.get(i) : null, s = L?.find(x => T > x.Ts - CREW_NEAR && T < x.Te + CREW_NEAR); if (!s) return p;
  if (s.box === undefined) s.box = (() => {
    const q = r3OnLine(W, r3Dist(W, s.d), 0, 1); if (!q.line2) return null; let best = null, bd = 15; for (const b of W.boxes) { const d = Math.hypot(b[0] - q.x, b[2] - q.z); if (d < bd) { bd = d; best = b; } }
    if (best) { const n = r3Near(W, best[0], best[2], null, q.line2); return { line: q.line2, s: n.s, o: n.o, dx: best[3], dz: best[4] }; }
    // a team the track has no box for (the game's pit lanes have ten; a season can have more teams): one of its own where the car stopped, as far across as the others
    const os = W.boxes.map(b => r3Near(W, b[0], b[2], null, q.line2)).filter(n => n.d < 40).map(n => n.o).sort((a, b) => a - b); if (!os.length) return null;
    const o = os[os.length >> 1], a = r3At(W, q.line2, q.s2, o); return { line: q.line2, s: q.s2, o, dx: a.dx, dz: a.dz };
  })();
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
/** How far the jacks have the car up (m): as high as the game's own car is in the moves playing (above where it stands when it comes in), so it goes up and down with the jacks. */
function crewLift(i, t) {
  const s = crewStopAt(i, t, false) || crewStopAt(i, t); if (!s || t < s.Ts - 1 || t > s.Te + 1) return 0; const e = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const old = CREW_LIFT * Math.min(e(s.Ts + s.pen + 0.15, s.Ts + s.pen + 0.35, t), 1 - e(s.Te - 0.35, s.Te - 0.15, t)); if (s.y == null) return old;
  let y = 0, w = 0; for (const q of crewWhere(s, t)) { const d = CREW.clips[`${s.y}:${q.c}`]?.v; if (!d) return old; if (!d.car) continue; /* (a move with no car in it: standing ready) */ const fr = Math.min(d.n - 1, q.f * d.fps / 30), k = Math.floor(fr), u = fr - k, a = d.car[k], b = d.car[Math.min(d.n - 1, k + 1)]; y += (a[1] + (b[1] - a[1]) * u - d.car[0][1]) * q.w; w += q.w; }
  return w ? Math.max(0, y / w) : old;
}

// ---- what comes from the game: read once a season (the crew, and each part of a stop) or once a team (the kit)
const crewYear = (y) => (+y >= 2026 ? 2026 : +y === 2025 ? 2025 : 2024);
function crewBase(year) {
  const y = crewYear(year); return CREW.base[y] ||= (async () => {
    const r = await window.api.replay3d.crew(y); if (!r?.ok) throw new Error(r?.error || 'No crew'); const L = r3Read(r), ab = r.bin.buffer, o = r.bin.byteOffset || 0;
    const geo = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.f(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.f(p.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(L.f(p.uv), 2)); if (p.sk) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(ab, o + p.sk[0], p.sk[1] / 2), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(L.u(p.wt), 4, true)); } g.setIndex(new THREE.BufferAttribute(L.i(p.idx), 1)); return g; };
    const parts = r.parts.map(p => ({ name: p.name, g: geo(p) })); const ibs = L.f(r.ib); const inv = r.bones.map((_, k) => new THREE.Matrix4().fromArray(ibs, k * 16));
    // the crew wear one of two bodies and one of the helmets (each with its visor, where it has one), with the boots and gloves (the game calls
    // the boots a body and the gloves a helmet, as they're coloured from the suit's and the helmet's pictures: they're told apart by where
    // they are on a standing man). One of the suits has a patch on its shoulder that's a part of its own (without it, there's a hole).
    const box = (p) => { p.g.computeBoundingBox(); return p.g.boundingBox; }, heads = [];
    const bodies = parts.filter(p => p.name === 'body' && box(p).max.y > 1).sort((a, b) => b.g.index.count - a.g.index.count).slice(0, 2), feet = parts.find(p => p.name === 'body' && box(p).max.y < 0.4), hands = parts.find(p => p.name === 'helmet' && box(p).min.y < 1.2);
    parts.forEach((p, k) => { if (p.name === 'helmet' && p !== hands) heads.push([p, parts[k + 1]?.name === 'visor' ? parts[k + 1] : null]); });
    for (const p of bodies) { const k = parts.indexOf(p); p.logo = parts[k + 1]?.name === 'body_logo' ? parts[k + 1] : null; }
    const props = {}; for (const [k, p] of Object.entries(r.props || {})) { const g = geo(p); g.computeVertexNormals(); props[k] = g; }
    // the kit (jacks, wing tools, the gantries with the wheel guns): each model once, and which of the stop's actors uses it
    const kit = { models: {}, actors: r.kit?.actors || {} }; for (const [k, J] of Object.entries(r.kit?.models || {})) { const ib = J.skin ? L.f(J.ib) : null; kit.models[k] = { bones: J.bones, skin: !!J.skin, inv: ib ? J.bones.map((_, n) => new THREE.Matrix4().fromArray(ib, n * 16)) : null, parts: J.parts.map(p => ({ g: geo(p), node: p.node, name: p.name })) }; }
    return { bones: r.bones, inv, bodies, heads, feet, hands, props, kit };
  })().catch((e) => { delete CREW.base[y]; throw e; });
}
function crewKit(year, team) {
  const y = crewYear(year), key = `${y}:${team || ''}`; return CREW.kits[key] ||= (async () => {
    const r = await window.api.replay3d.crewKit(y, team || null); if (!r?.ok) throw new Error(r?.error || 'No kit'); const L = r3Read(r); return { body: r3Tex(L, r.tex.body), helmet: r3Tex(L, r.tex.helmet), own: !!r.tex.body?.own, gantry: r3Tex(L, r.tex.gantry), gun: r3Tex(L, r.tex.gun), wgun: r3Tex(L, r.tex.wgun), kit: r3Tex(L, r.tex.kit) };
  })().catch((e) => { delete CREW.kits[key]; throw e; });
}
function crewClip(year, name) {
  const y = crewYear(year), key = `${y}:${name}`; const had = CREW.clips[key]; if (had) return had;
  const job = (async () => {
    const r = await window.api.replay3d.crewClip(y, name); if (!r?.ok) throw new Error(r?.error || 'No clip'); const ab = r.bin.buffer, o = r.bin.byteOffset || 0, L = r3Read(r);
    const who = {}; for (const [k, w] of Object.entries(r.who)) who[k] = { b: w.b, q: new Int16Array(ab, o + w.q[0], w.q[1] / 2), pb: w.pb, p: L.f(w.p), pc: w.pc };
    return (job.v = { n: r.n, fps: r.fps, len: r.len, who, car: r.car || null }); // (car: where the game's own car is, each picture: how high the jacks have it)
  })().catch((e) => { delete CREW.clips[key]; throw e; });
  CREW.clips[key] = job; return job;
}

// ---- a crew to put in the scene: everyone on their own skeleton, and the things they carry
function crewRig(B) {
  const g = new THREE.Group(), turn = new THREE.Group(), sc = new THREE.Group(); turn.rotation.y = Math.PI / 2; sc.position.set(-0.11, 0, -0.01); g.add(turn); turn.add(sc); g.visible = false;
  const std = (o) => new THREE.MeshStandardMaterial({ skinning: true, envMap: R3.env, roughness: 0.6, envMapIntensity: 0.6, ...o });
  const M = { body: std({ color: 0xffffff }), helmet: std({ color: 0xffffff, roughness: 0.3 }), visor: std({ color: 0x07080a, roughness: 0.06, envMapIntensity: 1.2 }) };
  const people = CREW_PEOPLE.map((name, n) => {
    const bones = B.bones.map((b) => { const x = new THREE.Bone(); x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); return x; });
    const holder = new THREE.Group(); B.bones.forEach((b, k) => { (b.up >= 0 && b.up < k ? bones[b.up] : holder).add(bones[k]); }); sc.add(holder);
    const sk = new THREE.Skeleton(bones, B.inv); const [helm, visor] = B.heads[(n * 5 + 3) % B.heads.length];
    const body = B.bodies[n % B.bodies.length];
    for (const [p, m] of [[body, M.body], [body?.logo, M.body], [helm, M.helmet], [visor, M.visor], [B.feet, M.body], [B.hands, M.helmet]]) { if (!p) continue; const x = new THREE.SkinnedMesh(p.g, m); x.bind(sk, new THREE.Matrix4()); x.frustumCulled = false; x.castShadow = true; holder.add(x); }
    return { name, bones, rest: B.bones };
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.9, envMap: R3.env, envMapIntensity: 0.15 }), carbon = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.4, envMap: R3.env, envMapIntensity: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, envMap: R3.env, envMapIntensity: 0.15 }); void dark;
  const things = Object.entries(CREW_THINGS).filter(([, k]) => B.props[k]).map(([name, k]) => { const x = new THREE.Mesh(k === 'wing' ? B.props[k] : crewTyreGeo(B.props[k]), k === 'wing' ? carbon : rubber); x.castShadow = true; x.visible = false; sc.add(x); return { name, x, own: x.material, tyre: k !== 'wing' ? (name.startsWith('tyrenew') ? 'nw' : 'old') : null, wing: k === 'wing' ? (name.startsWith('new') ? 'nw' : 'old') : null }; });
  // the kit: each piece on its own bones, which the stop's moves name. Most pieces move whole with a bone; the gantries' hoses bend (skinned)
  // (each in its picture from the game, once the team's kit is in: until then a dark grey. Colours are given as the eye sees them, and turned to the light's own scale)
  const lin = (h) => new THREE.Color(h).convertSRGBToLinear(), solid = (o) => new THREE.MeshStandardMaterial({ envMap: R3.env, envMapIntensity: 0.6, roughness: 0.5, ...o });
  const steel = solid({ color: lin(0x4a4d55), metalness: 0.3 }), wgun = solid({ color: lin(0x4a4d55), metalness: 0.3 }), frame = std({ color: lin(0x4a4d55), roughness: 0.5, metalness: 0.2 }), hose = std({ color: lin(0x2a2b30), roughness: 0.55, metalness: 0.2 });
  const kit = Object.entries(B.kit?.actors || {}).map(([name, k]) => {
    const K = B.kit.models[k]; if (!K) return null;
    const bones = K.bones.map((b) => { const x = new THREE.Bone(); if (b.up < 0) return x; x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); return x; }), holder = new THREE.Group(); K.bones.forEach((b, n) => { (b.up >= 0 && b.up < n ? bones[b.up] : holder).add(bones[n]); }); sc.add(holder); holder.visible = false;
    if (K.skin) { const sk = new THREE.Skeleton(bones, K.inv); for (const { g, name: pn } of K.parts) { const x = new THREE.SkinnedMesh(g, pn === '01' ? frame : hose); x.bind(sk, new THREE.Matrix4()); x.frustumCulled = false; x.castShadow = true; holder.add(x); } }
    else for (const { g, node } of K.parts) { const x = new THREE.Mesh(g, k === 'winggun' ? wgun : steel); x.castShadow = true; (bones[node] || holder).add(x); }
    return { name, holder, bones: K.bones, by: new Map(K.bones.map((b, n) => [b.n, bones[n]])) };
  }).filter(Boolean);
  return { g, people, things, kit, M: { ...M, steel, wgun, frame, hose }, stop: null, team: undefined };
}
/**
 * Which way a carried tyre's axle points in its own model, from the game's moves: while it's on the hub (the old one
 * before it comes off, the new one once it's home) it points as the car's axle does. (The tyre models are near enough
 * as wide as they're tall, so their shape can't say.) null until a stop's main move is in.
 */
function crewAxle(year, name) {
  const key = `${year}:${name}`, A = CREW.axle ||= {}; if (A[key]) return A[key];
  for (const K of Object.values(CREW_KINDS)) {
    const d = CREW.clips[`${year}:${K.go}`]?.v, T = d?.who[name], C = d?.who.f1_car; if (!T?.q?.length || !C?.q?.length) continue; const sw = crewSwap(d, K.go)[name.slice(-2)]; if (!sw) continue;
    const f = Math.max(0, Math.min(d.n - 1, name.startsWith('tyreold') ? sw.off - 1 : sw.on)), q = (Q) => new THREE.Quaternion(Q[f * 4] / 32767, Q[f * 4 + 1] / 32767, Q[f * 4 + 2] / 32767, Q[f * 4 + 3] / 32767).normalize();
    const v = new THREE.Vector3(1, 0, 0).applyQuaternion(q(C.q)).applyQuaternion(q(T.q).invert()).normalize(), a = [0, 1, 2].reduce((b, k) => (Math.abs(v.getComponent(k)) > Math.abs(v.getComponent(b)) ? k : b), 0);
    return (A[key] = { v, ax: a }); // (the car's wheels turn on its x)
  }
  return null;
}
/** The tyres the crew carries are the car's own wheels, in the place of the clip's (which are rough), each with its compound. */
function crewWheels(rig, x) {
  const p = R3.drawn.find(d => d.i === x.c.i)?.model, mir = !!x.p.m, axes = rig.things.filter(th => th.tyre && crewAxle(rig.year, th.name)).length;
  if (p && (rig.wheelsOf !== p || rig.wheelsMir !== mir || rig.wheelsAx !== axes)) {
    rig.wheelsOf = p; rig.wheelsMir = mir; rig.wheelsAx = axes; for (const m of Object.values(rig.walls || {})) m.dispose(); rig.walls = { old: r3Wall(p.wall), nw: r3Wall(p.wall) };
    for (const th of rig.things) {
      if (!th.tyre) continue; if (th.real) th.x.remove(th.real); th.real = null; th.x.material = th.own;
      const cn = th.name.slice(-2), w = p.wheels[(mir ? crewSide(cn) : cn).replace(/^r/, 'b')], U = th.x.geometry.userData; if (!w) continue; // (the stop mirrored: the clip's left tyre is the car's right one)
      const g = new THREE.Group(); for (const [n, G] of Object.entries(w.parts)) { const m = new THREE.Mesh(G[0], n === 'tyre' ? rig.walls[th.tyre] : p.M[n]); m.castShadow = true; g.add(m); }
      const A = crewAxle(rig.year, th.name); if (A && U.ax !== A.ax) { U.ax = A.ax; th.sym = null; } // (turned round on its axle when the stop's mirrored)
      g.position.fromArray(U.mid); if (A) g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), A.v); else if (U.ax === 1) g.rotation.z = Math.PI / 2; else if (U.ax === 2) g.rotation.y = -Math.PI / 2;
      th.x.add(g); th.real = g; th.x.material = CREW.hide ||= new THREE.MeshBasicMaterial({ visible: false });
    }
  }
  // the nose they carry is the car's own (once the moves that change it are in: they say where it sits)
  if (p?.nose && rig.noseOf !== p) {
    const d = CREW.clips[`${rig.year}:${CREW_KINDS.wing.go}`]?.v, O = d && crewNoseAt(d, p.low);
    if (O) { rig.noseOf = p; for (const th of rig.things) {
      if (!th.wing) continue; if (th.real) th.x.remove(th.real); const g = new THREE.Group(), add = (to, G, n) => { const m = new THREE.Mesh(G[0], p.M[n]); m.castShadow = true; to.add(m); };
      for (const [n, G] of Object.entries(p.nose)) add(g, G, n); for (const [k, w] of Object.entries(p.wings || {})) { if (k === 'rear') continue; const f = new THREE.Group(); f.position.set(...w.at); for (const [n, G] of Object.entries(w.parts)) add(f, G, n); g.add(f); } // (and its flaps)
      g.matrixAutoUpdate = false; g.matrix.copy(O); th.x.add(g); th.real = g; th.x.material = CREW.hide ||= new THREE.MeshBasicMaterial({ visible: false });
    } }
  }
  for (const [k, m] of Object.entries(rig.walls || {})) { const c = x.s[k] ?? x.s.old, u = m.userData.u; u.uCol.value.set(R3_TYRE[c] || '#0d0d0e').convertSRGBToLinear(); u.uWet.value = c === 7 || c === 8 ? 1 : 0; }
}
/** Puts a rig's crew in a team's kit (the plain one where the game has none for them, tinted the team's colour). */
async function crewDress(rig, c) {
  const key = `${c.team}:${c.year}`; if (rig.team === key) return; rig.team = key; rig.dressed = false; let k = null; try { k = await crewKit(c.year, c.team); } catch { /* plain */ } if (rig.team !== key) return;
  const tint = k?.own ? 0xffffff : new THREE.Color(c.col).convertSRGBToLinear().getHex();
  for (const [n, m] of [['body', rig.M.body], ['helmet', rig.M.helmet]]) { m.map = k?.[n] || null; m.color.set(k?.[n] ? tint : c.col); if (!k?.[n]) m.color.convertSRGBToLinear(); m.needsUpdate = true; }
  for (const [n, m] of [['gantry', rig.M.frame], ['gun', rig.M.hose], ['wgun', rig.M.wgun], ['kit', rig.M.steel]]) if (k?.[n]) { m.map = k[n]; m.color.set(0xffffff); m.needsUpdate = true; }
  rig.dressed = true; R3.dirty = true;
}

// ---- a crew's moves at a moment of its stop
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _s3 = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
/** Which parts of the stop are playing at t, and where in each: [{ clip name, frame (at 30 a second), weight }]. */
function crewWhere(s, t) {
  const K = CREW_KINDS[s.kind], work = s.Te - s.Ts - s.pen, r = Math.min(1.6, Math.max(0.6, (K.off - K.on) / 30 / Math.max(0.3, work))), go0 = s.Ts + s.pen;
  const out0 = s.Ts - CREW_BEFORE, seg = [{ at: -1e9, c: K.out, f: (x) => (x - out0) * 30 }, { at: out0 + K.outF / 30, c: K.wait, f: () => 0 }];
  if (K.come && !s.pen) seg.push({ at: s.Ts - K.comeOn / 30, c: K.come, f: (x) => (x - (s.Ts - K.comeOn / 30)) * 30 });
  seg.push(s.pen || K.come ? { at: go0, c: K.go, f: (x) => K.on + (x - go0) * 30 * r } : { at: s.Ts - K.on / 30, c: K.go, f: (x) => x < s.Ts ? K.on + (x - s.Ts) * 30 : K.on + (x - s.Ts) * 30 * r });
  const a0 = s.Te - K.leave / 30, b0 = a0 + K.afterF / 30; seg.push({ at: a0, c: K.after, f: (x) => (x - a0) * 30 }, { at: b0, c: K.back, f: (x) => (x - b0) * 30 });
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
  // the nose: the old one comes away from the car, and the new one is on it for good (measured from the car, as the jacks lift and tip it)
  const O = d.who.old_fw_prop, N = d.who.new_fw_prop, C = d.who.f1_car; if (O?.pb.length && N?.pb.length && d.car && C?.q) {
    const rel = (A, f) => new THREE.Vector3(...pos(A, f)).sub(new THREE.Vector3(...d.car[f])).applyQuaternion(new THREE.Quaternion(C.q[f * 4], C.q[f * 4 + 1], C.q[f * 4 + 2], C.q[f * 4 + 3]).normalize().invert()).toArray(), f0 = Math.min(d.n - 1, Math.round(on * d.fps / 30)), was = rel(O, f0); let off = null; for (let f = f0; f < d.n; f++) if (far(rel(O, f), was) > 0.04) { off = f; break; }
    const home = rel(N, d.n - 1); let at = d.n - 1; while (at > 0 && far(rel(N, at - 1), home) < 0.04) at--; if (off != null) S.nose = { off, on: Math.max(off + 1, at) };
  }
  return S;
}
/** Where the car's own nose sits in the game's wing, as it is on the car when the car stops (low: how far below the car's middle its wheels reach). */
function crewNoseAt(d, low) {
  const C = d.who.f1_car, O = d.who.old_fw_prop; if (!C?.q || !O?.q || !d.car) return null; const f = Math.min(d.n - 1, Math.round(CREW_KINDS.wing.on * d.fps / 30));
  const q = (A) => new THREE.Quaternion(A.q[f * 4] / 32767, A.q[f * 4 + 1] / 32767, A.q[f * 4 + 2] / 32767, A.q[f * 4 + 3] / 32767).normalize(), at = (A) => (A.pb.length ? new THREE.Vector3(A.p[f * 3], A.p[f * 3 + 1], A.p[f * 3 + 2]) : new THREE.Vector3(...A.pc[0].slice(1)));
  const car = new THREE.Matrix4().compose(new THREE.Vector3(d.car[f][0], -low, d.car[f][2]), q(C), _one); return new THREE.Matrix4().compose(at(O), q(O), _one).invert().multiply(car);
}
// ---- a stop played the other way round (pit lanes with the garages on the left)
// Everything is reflected across the car's middle (z in the moves' own space), and then each piece across its own middle
// (people: x, as they stand; the kit: z), which turns it the other way round rather than making it its own mirror image:
// so a gantry stands on the other side as the same gantry, and writing on suits, kit and tyres reads the right way.
const CREW_SZ = new THREE.Matrix4().makeScale(1, 1, -1), CREW_SX = new THREE.Matrix4().makeScale(-1, 1, 1);
const crewTwin = (n) => String(n).replace(/(^|[ _])([LR])(?=[ _])/g, (m, a, c) => a + (c === 'L' ? 'R' : 'L')).replace(/^([LR])H_/, (m, c) => (c === 'L' ? 'R' : 'L') + 'H_');
const crewSide = (k) => k[0] + (k[1] === 'l' ? 'r' : 'l'); // (a corner of the car, on the other side)
/** What mirroring needs of a skeleton, once: each bone's twin (the same bone on the other side, or itself), and the fixed change from the twin's rest to its own (So: the skeleton's own middle). */
function crewMirSkel(bones, So, kit) {
  if (bones.mir) return bones.mir; const L = bones.map(b => (b.up < 0 && kit ? new THREE.Matrix4() : new THREE.Matrix4().compose(new THREE.Vector3(...b.p), new THREE.Quaternion(...b.q), new THREE.Vector3(1, 1, 1)))); // (the kit's roots stay where the model has them)
  const R = []; bones.forEach((b, k) => { R[k] = b.up >= 0 && b.up < k ? new THREE.Matrix4().multiplyMatrices(R[b.up], L[k]) : L[k].clone(); });
  const at = new Map(bones.map((b, k) => [b.n, k])), tw = bones.map((b, k) => at.get(crewTwin(b.n)) ?? k), C = bones.map((b, k) => new THREE.Matrix4().copy(R[tw[k]]).invert().multiply(So).multiply(R[k]));
  return (bones.mir = { tw, C, at, L });
}
/**
 * One actor of a part of a stop, the other way round, in the same shape as the part's own (b: bones that turn, q, pb:
 * bones that move, p, pc), but holding only a few pictures (slot(f): where picture f is, worked out if it isn't there).
 * Each bone does what its twin does, reflected. bones: the actor's skeleton; kit: a piece of kit (its bones named in the
 * moves, rather than numbered). A person only moves as a whole: their other bones keep their places (the skeleton is
 * the same on both sides, so mirrored they're where they were).
 */
const CREW_SLOTS = 4;
function crewMirAct(d, name, bones, kit) {
  const M = d.mirror ||= {}; if (M[name] !== undefined) return M[name]; const A = d.who[name]; if (!A) return (M[name] = null);
  const K = crewMirSkel(bones, kit ? CREW_SZ : CREW_SX, kit), n = bones.length, id = (k) => (kit ? bones[k].n : k), idx = (x) => (kit ? K.at.get(x) : x);
  const bAt = new Map(A.b.map((x, j) => [idx(x), j])), pAt = new Map(A.pb.map((x, j) => [idx(x), j])), pcAt = new Map(A.pc.map(c => [idx(c[0]), c])), all = [...Array(n).keys()];
  const moved = (k) => pAt.has(k) || pcAt.has(k), place = all.filter(k => kit || bones[k].up < 0 || moved(k) || moved(K.tw[k])), np2 = place.length;
  const nb = A.b.length, np = A.pb.length, out = { b: all.map(id), q: new Int16Array(CREW_SLOTS * n * 4), pb: place.map(id), p: new Float32Array(CREW_SLOTS * np2 * 3), pc: [], held: new Array(CREW_SLOTS).fill(-1), next: 0 };
  const W = bones.map(() => new THREE.Matrix4()), Wm = bones.map(() => new THREE.Matrix4()), Lm = new THREE.Matrix4(), inv = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const fill = (f, sl) => {
    for (let k = 0; k < n; k++) {
      const b = bones[k], j = bAt.get(k), pj = pAt.get(k), c = pcAt.get(k);
      if (j == null && pj == null && !c) Lm.copy(K.L[k]); else {
        if (j != null) { const a = (f * nb + j) * 4; q.set(A.q[a], A.q[a + 1], A.q[a + 2], A.q[a + 3]).normalize(); } else K.L[k].decompose(v, q, sc);
        if (pj != null) { const a = (f * np + pj) * 3; v.set(A.p[a], A.p[a + 1], A.p[a + 2]); } else if (c) v.set(c[1], c[2], c[3]); else v.setFromMatrixPosition(K.L[k]);
        Lm.compose(v, q, one);
      }
      if (b.up >= 0 && b.up < k) W[k].multiplyMatrices(W[b.up], Lm); else W[k].copy(Lm);
    }
    for (let k = 0; k < n; k++) Wm[k].multiplyMatrices(CREW_SZ, W[K.tw[k]]).multiply(K.C[k]);
    const pj = new Map(place.map((k, j) => [k, j]));
    for (let k = 0; k < n; k++) {
      const up = bones[k].up; if (up >= 0 && up < k) Lm.multiplyMatrices(inv.copy(Wm[up]).invert(), Wm[k]); else Lm.copy(Wm[k]); Lm.decompose(v, q, sc);
      const a = (sl * n + k) * 4; out.q[a] = Math.round(q.x * 32767); out.q[a + 1] = Math.round(q.y * 32767); out.q[a + 2] = Math.round(q.z * 32767); out.q[a + 3] = Math.round(q.w * 32767); const j = pj.get(k); if (j != null) out.p.set([v.x, v.y, v.z], (sl * np2 + j) * 3);
    }
  };
  out.slot = (f) => { let sl = out.held.indexOf(f); if (sl < 0) { sl = out.next; out.next = (sl + 1) % CREW_SLOTS; out.held[sl] = f; fill(f, sl); } return sl; };
  return (M[name] = out);
}
/** How a carried thing is turned round on itself (its own middle: a tyre's across its axle, a wing's across its width). */
function crewPropSym(th) {
  const g = th.x.geometry, U = g.userData; let ax = U.ax, mid = U.mid; if (ax == null) { g.computeBoundingBox(); const b = g.boundingBox, e = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; ax = e.indexOf(Math.max(...e)); mid = [(b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2]; }
  const s = [1, 1, 1]; s[ax] = -1; return new THREE.Matrix4().makeTranslation(...mid).multiply(new THREE.Matrix4().makeScale(...s)).multiply(new THREE.Matrix4().makeTranslation(-mid[0], -mid[1], -mid[2]));
}
/** One bone's turn and place in a clip at a frame (30 a second), mixed into q and p by weight w. */
function crewPose(rig, year, parts, gone = null, mir = false) {
  const C = parts.map(x => ({ ...x, d: crewClip(year, x.c).v })); if (C.some(x => !x.d)) return false;
  // the main move, if it's playing: which wheels are off the car now
  const G = C.find(x => CREW_GO[x.c] != null), sw = G ? crewSwap(G.d, G.c) : null, gf = G ? Math.min(G.d.n - 1, G.f * G.d.fps / 30) : 0;
  if (sw && gone) for (const [k, w] of Object.entries(sw)) if (gf >= w.off && gf < w.on) gone.add(mir && k !== 'nose' ? crewSide(k) : k);
  const wingStop = C.some(x => /fw/.test(x.c)); // (the spare nose stands by on a stand the game has and Pitwall hasn't: it's only out when it's changed)
  const act = (d, name, bones, kit) => (mir && bones ? crewMirAct(d, name, bones, kit) : d.who[name]), at = (A, k) => (A.slot ? A.slot(k) : k); // (a mirrored move keeps a few pictures: where each is)
  if (rig.mir !== !!mir) { rig.mir = !!mir; /* (the moves only move some bones: the rest go back to where they were) */ for (const per of rig.people) per.rest.forEach((b, k) => { per.bones[k].position.fromArray(b.p); per.bones[k].quaternion.fromArray(b.q); }); for (const J of rig.kit || []) J.bones.forEach((b, k) => { const x = J.by.get(b.n); if (!x) return; if (b.up < 0) { x.position.set(0, 0, 0); x.quaternion.identity(); } else { x.position.fromArray(b.p); x.quaternion.fromArray(b.q); } }); }
  for (const per of rig.people) {
    let any = false;
    for (const { d, f, w } of C) {
      const fr = Math.min(d.n - 1, f * d.fps / 30), A = act(d, per.name, per.rest, false); if (!A) continue; const f0 = Math.floor(fr), k0 = at(A, f0), k1 = at(A, Math.min(d.n - 1, f0 + 1)), u = fr - f0, nb = A.b.length, first = !any; any = true;
      A.b.forEach((bi, j) => { const q = A.q, a = (k0 * nb + j) * 4, b = (k1 * nb + j) * 4; _q.set(q[a] / 32767, q[a + 1] / 32767, q[a + 2] / 32767, q[a + 3] / 32767); if (u > 0) { _q2.set(q[b] / 32767, q[b + 1] / 32767, q[b + 2] / 32767, q[b + 3] / 32767); _q.slerp(_q2, u); } const x = per.bones[bi].quaternion; if (first) x.copy(_q); else x.slerp(_q, w); });
      for (const [bi, x, y, z] of A.pc) { _v.set(x, y, z); const P = per.bones[bi].position; if (first) P.copy(_v); else P.lerp(_v, w); }
      const np = A.pb.length; A.pb.forEach((bi, j) => { const p = A.p, a = (k0 * np + j) * 3, b = (k1 * np + j) * 3; _v.set(p[a], p[a + 1], p[a + 2]); if (u > 0) _v.lerp(_v2.set(p[b], p[b + 1], p[b + 2]), u); const P = per.bones[bi].position; if (first) P.copy(_v); else P.lerp(_v, w); });
    }
  }
  for (const J of rig.kit || []) {
    let any = false;
    for (const { d, f, w } of C) {
      const fr = Math.min(d.n - 1, f * d.fps / 30), A = act(d, J.name, J.bones, true); if (!A || !A.b.length) continue; const f0 = Math.floor(fr), k0 = at(A, f0), k1 = at(A, Math.min(d.n - 1, f0 + 1)), u = fr - f0, nb = A.b.length, first = !any; any = true;
      A.b.forEach((n, j) => { const x = J.by.get(n)?.quaternion; if (!x) return; const q = A.q, a = (k0 * nb + j) * 4, b = (k1 * nb + j) * 4; _q.set(q[a] / 32767, q[a + 1] / 32767, q[a + 2] / 32767, q[a + 3] / 32767); if (u > 0) { _q2.set(q[b] / 32767, q[b + 1] / 32767, q[b + 2] / 32767, q[b + 3] / 32767); _q.slerp(_q2, u); } if (first) x.copy(_q); else x.slerp(_q, w); });
      for (const [n, x, y, z] of A.pc) { const P = J.by.get(n)?.position; if (!P) continue; _v.set(x, y, z); if (first) P.copy(_v); else P.lerp(_v, w); }
      const np = A.pb.length; A.pb.forEach((n, j) => { const P = J.by.get(n)?.position; if (!P) return; const p = A.p, a = (k0 * np + j) * 3, b = (k1 * np + j) * 3; _v.set(p[a], p[a + 1], p[a + 2]); if (u > 0) _v.lerp(_v2.set(p[b], p[b + 1], p[b + 2]), u); if (first) P.copy(_v); else P.lerp(_v, w); });
    }
    J.holder.visible = any;
  }
  for (const th of rig.things) {
    let any = false;
    for (const { d, f, w } of C) {
      const fr = Math.min(d.n - 1, f * d.fps / 30), A = act(d, th.name, null, false); if (!A || !A.b.length) continue; const k0 = Math.floor(fr), k1 = Math.min(d.n - 1, k0 + 1), u = fr - k0, q = A.q; const first = !any; any = true;
      _q.set(q[k0 * 4] / 32767, q[k0 * 4 + 1] / 32767, q[k0 * 4 + 2] / 32767, q[k0 * 4 + 3] / 32767); if (u > 0) _q.slerp(_q2.set(q[k1 * 4] / 32767, q[k1 * 4 + 1] / 32767, q[k1 * 4 + 2] / 32767, q[k1 * 4 + 3] / 32767), u);
      if (A.pb.length) { const p = A.p; _v.set(p[k0 * 3], p[k0 * 3 + 1], p[k0 * 3 + 2]); if (u > 0) _v.lerp(_v2.set(p[k1 * 3], p[k1 * 3 + 1], p[k1 * 3 + 2]), u); } else if (A.pc[0]) _v.set(A.pc[0][1], A.pc[0][2], A.pc[0][3]);
      if (mir) { _m4.compose(_v, _q, _one).premultiply(CREW_SZ).multiply(th.sym ||= crewPropSym(th)).decompose(_v, _q, _s3); }
      if (first) { th.x.quaternion.copy(_q); th.x.position.copy(_v); } else { th.x.quaternion.slerp(_q, w); th.x.position.lerp(_v, w); }
    }
    // a tyre is only carried while it's off the car: the old one from when it comes off, the new one until it's home
    const k = th.tyre ? th.name.slice(-2) : null, sk = k && sw?.[k];
    if (th.tyre === 'old') any = any && (G && sk ? gf >= sk.off : /fin$|inga$/.test(C[0].c));
    if (th.tyre === 'nw' && sk && G) any = any && gf < sk.on;
    if (th.wing) { const sn = sw?.nose; any = any && wingStop && !!th.real; if (th.wing === 'old') any = any && (G && sn ? gf >= sn.off : /fin$|inga$/.test(C[0].c)); if (th.wing === 'nw' && sn && G) any = any && gf < sn.on; }
    th.x.visible = any;
  }
  return true;
}

/** Each frame: a crew at every stop near the camera, in the team's kit, where the car stops. */
function crewDraw(W, S, t) {
  CREW.off.clear(); const R = CREW.race; if (!R || R.key !== (S.pitsKey || S.key) || R.W !== W) { for (const rig of CREW.rigs) rig.g.visible = false; return; }
  const cam = R3.camera.position, want = [];
  for (const c of S.cars) { const s = crewStopAt(c.i, t); if (!s) continue; s.y ??= crewYear(c.year); const p = s.p ||= (() => { const q = S.poses(W, (s.ta + s.tb) / 2).get(c.i); return q ? { x: q.x, z: q.z, y: r3At(W, q.line, q.s, q.o).y, yaw: Math.atan2(q.dx, q.dz), m: crewMirror(W, q) } : null; })(); if (!p) continue; const far = Math.hypot(p.x - cam.x, p.z - cam.z); if (far < CREW_SEE) want.push({ s, c, p, far }); }
  // a team has one crew: at a double stop, the stop going on (or the next one)
  const gap = (s) => t < s.Ts - 1 ? s.Ts - 1 - t : t > s.Te + 2 ? t - s.Te - 2 : 0; const one = new Map(); for (const x of want) { const k = x.c.team || x.c.i, o = one.get(k); if (!o || gap(x.s) < gap(o.s) || (gap(x.s) === gap(o.s) && x.s.Ts > o.s.Ts)) one.set(k, x); }
  want.length = 0; want.push(...one.values()); want.sort((a, b) => a.far - b.far); want.length = Math.min(want.length, 3);
  for (const rig of CREW.rigs) if (!want.some(x => x.s === rig.stop)) { rig.stop = null; rig.g.visible = false; }
  for (const x of want) {
    let rig = CREW.rigs.find(r => r.stop === x.s); if (!rig) { rig = CREW.rigs.find(r => !r.stop); if (!rig) { const B = CREW.base[crewYear(x.c.year)]?.v; if (!B) { crewNeed(x.c.year); continue; } if (CREW.rigs.length >= 3) continue; rig = crewRig(B); rig.year = crewYear(x.c.year); W.S.add(rig.g); CREW.rigs.push(rig); } rig.stop = x.s; crewDress(rig, x.c); }
    const parts = crewWhere(x.s, t); for (const q of parts) crewClip(rig.year, q.c).then(() => { R3.dirty = true; }).catch(() => {});
    for (const th of rig.things) if (th.tyre) crewTyrePaint(th, x.s[th.tyre] ?? x.s.old); crewWheels(rig, x);
    rig.g.position.set(x.p.x, x.p.y, x.p.z); rig.g.rotation.y = x.p.yaw; const gone = new Set(); rig.g.visible = !!rig.dressed && crewPose(rig, rig.year, parts, gone, !!x.p.m); if (rig.g.visible && gone.size) CREW.off.set(x.c.i, gone);
  }
}
/**
 * Whether a stop is drawn the other way round. The game's has the garage on the car's right (where the crew come from
 * and go back to, and where the gantries stand); in some pit lanes the garages are on the left. They're on the side the
 * car's box is on, from the pit lane's line.
 */
function crewMirror(W, q) {
  let best = null; for (const l of W.pits || []) { const n = r3Near(W, q.x, q.z, null, l); if (!best || n.d < best.n.d) best = { n, l }; } if (!best || Math.abs(best.n.o) < 1.5) return false;
  const a = r3At(W, best.l, best.n.s, 0), b = r3At(W, best.l, best.n.s, 1), k = Math.sign(best.n.o), h = Math.hypot(q.dx, q.dz) || 1;
  return ((b.x - a.x) * k) * (-q.dz / h) + ((b.z - a.z) * k) * (q.dx / h) < 0; // (the box's side, against the car's right)
}
/** Starts reading a season's crew (once), redrawing when it's in. */
function crewNeed(year) { const y = crewYear(year); const j = crewBase(y); if (!j.watched) { j.watched = true; j.then((v) => { j.v = v; CREW.base[y].v = v; R3.dirty = true; }).catch((e) => console.warn('crew', e)); } }
/** A race is in view: find its stops, and start reading what its crews need. */
function crewRace(S, W) {
  const key = S?.pitsKey || S?.key; if (!S?.pits || (CREW.race?.key === key && CREW.race.W === W)) return; crewClear(); const stops = S.pits(); CREW.race = { key, W, stops };
  const years = new Set(), kinds = new Set(); for (const c of S.cars) if (stops.get(c.i)?.length) { years.add(crewYear(c.year)); for (const s of stops.get(c.i)) kinds.add(s.kind); }
  for (const y of years) { crewNeed(y); for (const k of kinds) { const K = CREW_KINDS[k]; for (const n of [K.out, K.wait, K.come, K.go, K.after, K.back]) if (n) crewClip(y, n).catch((e) => console.warn('crew', e)); } }
}
function crewClear() { for (const rig of CREW.rigs) { rig.g.parent?.remove(rig.g); for (const m of [...Object.values(rig.M), ...Object.values(rig.walls || {})]) m.dispose(); } CREW.rigs = []; CREW.race = null; }
