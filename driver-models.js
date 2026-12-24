// The drivers' models (Editor → Driver): a head, its hair, a team's race suit and a stance, read from the player's own
// F1 25 and put together for the interface to draw (src/app/28-drivers.js). Nothing from the game ships with Pitwall,
// and the game's files are only ever read. The finished pictures are kept in the data folder (editor/drivers).
//
// Reading and posing a driver takes a moment, so it runs on a worker thread: this same file, started again as one.
//
// Where things are, under 2025_asset_groups:
//  - Heads: animation_package/scenes/cinematics/drivers/heads/<who>.erp; their hair in ../morph_poses/<who>.erp, its
//    colour in hair.material.
//  - Suits: character_package/team_livery/<year>-<team>/<year>-<team>.erp (body, boots, patches), and for the drivers
//    the game has in that team, their own patches with name and flag in character_package/drivers/male/<year>-<team>_<who>.
//  - The plain suit painted for My Team and for teams the game has no suit for: livery_package/tier_common_suit.erp,
//    with a pattern (a map of which colour goes where) from livery_package/tierNN/<design>/<design>_suit.erp.
//  - Stances: clips in animation_package/scenes/drivers/frontend_animations.erp.
// Every model shares one skeleton (Bip01), so any head fits any suit in any stance.
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort } = require('worker_threads');
const { readErp, fragOf, lz4Block, bc1Decode, bc3Decode, half2float } = require('./helmet-editor').lib;
const SW = require('./swofty'); // (add-ons installed with the SWOFTY launcher: older seasons' suits)
const FD = require('./face-data'); // (the player's own face, made from a video: see face-data.js)

const HEADS = 'animation_package/scenes/cinematics/drivers/heads', HAIR = 'animation_package/scenes/cinematics/drivers/morph_poses';
const TROPHIES = 'environment_package/core_assets/objects/gen_trophies_agdescs';
// how big each kind of trophy is drawn, and how far below the hand it starts
const TROPHY_HOLD = [[/country/, [0.85, 0.06]], [/grand_prix/, [0.85, 0.08]], [/./, [1, 0.02]]];
const MYSUIT = 'noyear-custom-myteam';
const okName = (s) => typeof s === 'string' && /^[\w-]{1,60}$/.test(s);

// ---- archives
function opener(game) {
  const root = path.join(game, '2025_asset_groups'); const kept = new Map();
  // a few archives stay open: the next driver usually shares the suit or the stances
  // an archive an add-on lays its own over (an older season's suit) is read as one: the add-on's pieces first, each
  // knowing which file it's in (_A), the game's after them
  return (f, must = true) => {
    if (kept.has(f)) { const A = kept.get(f); kept.delete(f); kept.set(f, A); return A; }
    let L; try { L = SW.layered(game, f).map(b => ({ b, E: readErp(b) })); } catch { L = []; } if (!L.length) { if (must) throw new Error('Missing from the game: ' + f); return null; }
    const A = L.length === 1 ? L[0] : { b: null, E: { res: L.flatMap(X => X.E.res.map(r => ({ ...r, _A: X }))) } }; kept.set(f, A); if (kept.size > 8) kept.delete(kept.keys().next().value);
    return A;
  };
}
const res = (A, k) => { const r = A.E.res.find(x => x.id.endsWith(k)); if (!r) throw new Error('Missing ' + k); return r; };
const frag = (A, r, i) => { const X = r._A || A; return fragOf(X.b, X.E, r.frags[i]); };

// ---- matrices (column major, like three.js)
function compose(p, q, s) {
  const l = Math.hypot(...q) || 1, [x, y, z, w] = q.map(v => v / l);
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [(1 - yy - zz) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0, (xy - wz) * s[1], (1 - xx - zz) * s[1], (yz + wx) * s[1], 0, (xz + wy) * s[2], (yz - wx) * s[2], (1 - xx - yy) * s[2], 0, p[0], p[1], p[2], 1];
}
function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }

/*
  Most faces' hair comes twice: the whole of it, and what still shows under a cap, in either order. Each is a 'hair' part, a
  'hair_shadow' one or both. The one for a cap is the smaller; hair that comes once is drawn as it is.
*/
function underCap({ m, n, txt, nb, vb, list, ib, i4 }) {
  const R = []; for (let k = 0; k < n; k++) {
    const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12), name = txt.slice(s, txt.indexOf('\0', s)); if (!/hair/.test(name)) continue;
    const P = vb(list[u(14)]); let top = -9; for (let i = 0; i < u(4); i++) top = Math.max(top, P.d.readFloatLE(((i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5)) * P.st + 4)); R.push({ k, name, size: u(4), top });
  }
  if (R.length < 2 || (R.length === 2 && R[0].name !== R[1].name)) return null;
  // (of three, the middle one goes with whichever of the others reaches as high as it does)
  const at = R.length === 3 ? (Math.abs(R[1].top - R[0].top) < Math.abs(R[1].top - R[2].top) ? 2 : 1) : R.length / 2, sets = [R.slice(0, at), R.slice(at)], size = (L) => L.reduce((a, x) => a + x.size, 0);
  return (size(sets[0]) < size(sets[1]) ? sets[0] : sets[1]).map(x => x.k);
}

// ---- a model's skeleton: 120 bytes a node, then the list that says which node each of the vertices' joints is
function skeleton(md) {
  let o = 0; while (!(md.readUInt32LE(o) === 0 && md.readUInt32LE(o + 4) === 0xffffffff && md.readUInt32LE(o + 8) === 0)) o += 4; o -= 4;
  const n = md.readUInt32LE(8), t = md.toString('latin1'), st = t.indexOf('Scene Root\0'), N = [];
  for (let i = 0; i < n; i++, o += 120) {
    const s = st + md.readUInt32LE(o + 4); const f = (k, c) => Array.from({ length: c }, (_, j) => md.readFloatLE(o + k + j * 4));
    N.push({ name: t.slice(s, t.indexOf('\0', s)), parent: md.readInt32LE(o + 8), p: f(12, 3), q: f(24, 4), s: f(40, 3), ib: f(52, 16) });
  }
  return { N, joint: (i) => md.readUInt16LE(o + 4 + i * 2) };
}

/*
  ---- a stance: one moment of a clip (frame: 30 a second), as { P: { bone: position }, Q: { bone: rotation } }
  A track's keys come in six kinds: 10 and 11 a fixed position and rotation, 5 and 2 moving ones as plain numbers, 8 and 9
  moving ones packed into as few bits as each number needs (w, z, y, x), with the keys' frame numbers packed the same way.
*/
function stance(d, D, frame = 0) {
  const T = d.readUInt32LE(12) & 0x7fffffff; const tabs = Array.from({ length: d.readUInt32LE(T + 4) }, (_, i) => d.readUInt32LE(T + 8 + i * 4) & 0x7fffffff);
  const st = tabs[0] + 8; const S = (o) => d.toString('latin1', st + o + 1, d.indexOf(0, st + o + 1));
  const val = (v) => {
    const t = v >>> 24, i = v & 0xffffff; if (t < 1 || t >= tabs.length) return v;
    const o = tabs[t], ty = d.toString('latin1', o + 4, o + 8), sz = d.readUInt32LE(o + 12), a = o + 16 + i * sz;
    return ty === 'fp32' ? d.readFloatLE(a) : ty === 'si32' ? d.readInt32LE(a) : ty === 'ui32' ? d.readUInt32LE(a) : d.subarray(a, a + sz);
  };
  const dict = (o) => { o &= 0x7fffffff; const n = d.readUInt32LE(o + 4) & 0xffffff, R = {}; for (let i = 0; i < n; i++) R[S(d.readUInt32LE(o + 8 + i * 12))] = d.readUInt32LE(o + 12 + i * 12); return R; };
  const list = (o) => { o &= 0x7fffffff; return Array.from({ length: d.readUInt32LE(o + 4) }, (_, i) => d.readUInt32LE(o + 8 + i * 4)); };
  const P = {}, Q = {}; const s16 = (o) => D.readInt16LE(o) / 32767; const bits = (o, b, n) => { let g = 0; for (let j = 0; j < n; j++) g |= ((D[o + ((b + j) >> 3)] >> ((b + j) & 7)) & 1) << j; return g; };
  /** A track at this frame: the keys either side of it, and how far it is from the first to the second (the game blends between keys). */
  const keyAt = (n, at) => { if (!frame || n < 2) return [0, 0, 0]; let i = 0; while (i + 1 < n && at(i + 1) <= frame) i++; if (i + 1 >= n) return [i, i, 0]; const a = at(i), b = at(i + 1); return [i, i + 1, b > a ? Math.min(1, Math.max(0, (frame - a) / (b - a))) : 0]; };
  /** Two keys blended: a place in a straight line, a turn the short way round (kept a unit turn). */
  const mix = (A, B, u, turn) => { if (!u) return A; let s = 1; if (turn && A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3] < 0) s = -1; const r = A.map((v, c) => v + (B[c] * s - v) * u); if (!turn) return r; const l = Math.hypot(...r) || 1; return r.map(v => v / l); };
  for (const pk of list(dict(0x10).packets)) {
    const q = dict(pk), how = val(q.interpolator);
    for (const ch of list(q.channels)) {
      const x = dict(ch), name = S(x.name), k = val(x.keyptr);
      if ((how === 5 || how === 8 || how === 10) && (val(x.misc)[2] & 31) !== 3) continue; // a size, not a place
      if (how === 10) P[name] ||= [0, 1, 2].map(i => s16(k + i * 2));
      else if (how === 11) Q[name] = [0, 1, 2, 3].map(i => s16(k + i * 2));
      else if ((how === 5 && frame) || how === 2) { const m = val(x.misc), t = val(x.timesptr), n = m.readUInt16LE(0), [i, j, u] = keyAt(n, (j) => D.readFloatLE(t + j * 4) * 30), w = how === 2 ? 4 : 3, key = (i) => Array.from({ length: w }, (_, c) => D.readFloatLE(k + (i * w + c) * 4)); (how === 2 ? Q : P)[name] = mix(key(i), key(j), u, how === 2); }
      else if ((how === 8 && frame) || how === 9) {
        // the misc word, from its third byte, in fives of bits: the kind, how many bits each of the four numbers has, the
        // scale (a number is its least, plus its bits, as a signed 16-bit whole, over 2^(15 - scale) for a turn and
        // 2^(17 - scale) for a place) and how many bits each key's time has. Each key holds its four numbers last first.
        const m = val(x.misc), w48 = m.readUIntLE(2, 6), f5 = (i) => Math.floor(w48 / 2 ** (i * 5)) % 32, mins = val(x.mins), t = val(x.timesptr), nt = f5(6), B = [1, 2, 3, 4].map(f5), all = B[0] + B[1] + B[2] + B[3], sc = 2 ** ((how === 9 ? 15 : 17) - f5(5));
        const key = (i) => { const v = [0, 0, 0, 0]; let b = i * all; for (const c of [3, 2, 1, 0]) { v[c] = (((mins.readInt16LE(c * 2) + bits(k, b, B[c])) << 16) >> 16) / sc; b += B[c]; } return v; };
        const [i, j, u] = keyAt(m.readUInt16LE(0), (j) => bits(t, j * nt, nt)), v = mix(key(i), key(j), u, how === 9);
        if (how === 9) Q[name] = [v[3], v[2], v[1], v[0]]; else P[name] = [v[3], v[2], v[1]];
      }
    }
  }
  return { P, Q };
}

/** How long a clip runs, in seconds: the longest of its packets. */
function clipTime(d) {
  const T = d.readUInt32LE(12) & 0x7fffffff; const tabs = Array.from({ length: d.readUInt32LE(T + 4) }, (_, i) => d.readUInt32LE(T + 8 + i * 4) & 0x7fffffff); const st = tabs[0] + 8; const S = (o) => d.toString('latin1', st + o + 1, d.indexOf(0, st + o + 1));
  const val = (v) => { const t = v >>> 24, i = v & 0xffffff; if (t < 1 || t >= tabs.length) return v; const o = tabs[t], ty = d.toString('latin1', o + 4, o + 8), a = o + 16 + i * d.readUInt32LE(o + 12); return ty === 'fp32' ? d.readFloatLE(a) : ty === 'si32' ? d.readInt32LE(a) : d.readUInt32LE(a); };
  const dict = (o) => { o &= 0x7fffffff; const n = d.readUInt32LE(o + 4) & 0xffffff, R = {}; for (let i = 0; i < n; i++) R[S(d.readUInt32LE(o + 8 + i * 12))] = d.readUInt32LE(o + 12 + i * 12); return R; };
  const list = (o) => { o &= 0x7fffffff; return Array.from({ length: d.readUInt32LE(o + 4) }, (_, i) => d.readUInt32LE(o + 8 + i * 4)); };
  let most = 0; for (const pk of list(dict(0x10).packets)) { const q = dict(pk); if (q.maxtime != null) most = Math.max(most, +val(q.maxtime) || 0); } return most;
}

// ---- normal maps (BC5: two channels, the third worked out)
function bc5Decode(d, w, h) {
  const O = Buffer.alloc(w * h * 4, 255), R = new Uint8Array(16), G = new Uint8Array(16), p = new Uint8Array(8);
  const ch = (o, out) => {
    const a = d[o], b = d[o + 1]; p[0] = a; p[1] = b; if (a > b) for (let i = 1; i < 7; i++) p[i + 1] = ((7 - i) * a + i * b) / 7; else { for (let i = 1; i < 5; i++) p[i + 1] = ((5 - i) * a + i * b) / 5; p[6] = 0; p[7] = 255; }
    const lo = d.readUIntLE(o + 2, 3), hi = d.readUIntLE(o + 5, 3); for (let i = 0; i < 16; i++) out[i] = p[(i < 8 ? lo >> (3 * i) : hi >> (3 * (i - 8))) & 7];
  };
  for (let y = 0, o = 0; y < h; y += 4) for (let x = 0; x < w; x += 4, o += 16) {
    ch(o, R); ch(o + 8, G);
    for (let i = 0; i < 16; i++) { const q = ((y + (i >> 2)) * w + x + (i & 3)) * 4, a = R[i] / 127.5 - 1, b = G[i] / 127.5 - 1; O[q] = R[i]; O[q + 1] = G[i]; O[q + 2] = (Math.sqrt(Math.max(0, 1 - a * a - b * b)) + 1) * 127.5; }
  }
  return O;
}

const open = { game: null, at: null };
const arch = (game) => { if (open.game !== game) { open.game = game; open.at = opener(game); } return open.at; };

/** Where a stance is: one of the game's standing poses by its clip's name, or a moment of a podium celebration: 'e33-60' is frame 60 of emote 33. After a dot, an expression: 'e33-60.happy'. */
function poseFrom(full) {
  const [pose, face] = String(full).split('.'); return { ...clipFrom(pose), face };
}
function clipFrom(pose) {
  const pf = /^pf(\d\d)([a-z0-9]+)-(\d+)$/.exec(pose); if (pf) return { erp: `animation_package/scenes/cinematics/podium/podium2022_celebrate_parcferme_${pf[1]}.erp`, clip: `podium_pf_reaction_d_${pf[1]}_${pf[2]}`, frame: +pf[3] || 1e-3, world: true }; /* (frame 0 as a hair past it: at 0 a stance leaves out the moving tracks, and these carry where in the scene each driver is) */ /* (a moment of a parc ferme celebration: where the scene has them, not turned to the front) */
  const m = /^([a-z])(\d\d)-(\d+)$/.exec(pose); if (!m) return { erp: 'animation_package/scenes/drivers/frontend_animations.erp', clip: pose.split('-')[0], frame: +(pose.split('-')[1] || 0) };
  const [, k, n, f] = m, S = 'animation_package/scenes/cinematics/podium/';
  if (k === 'e') return { erp: `${S}podium_emotes/fe_emotes_${n}.erp`, clip: 'podium_emote_driver1st_onspot', frame: +f };
  if (k === 't') return { erp: `${S}podium2019_trophy_seq${n}.erp`, clip: `podium_trophy_seq${n}_driver1st`, frame: +f };
  return { erp: `${S}podium2019_runon_seq${n}.erp`, clip: `podium_runon_seq${n}_driver1st`, frame: +f };
}
/**
 * A driver put together: spec { head: a head's file name or null (a black helmet), suit: '2025-ferrari' or null (the
 * plain suit, painted), design: the painted suit's pattern, pose: the stance's clip, cap: in the team's cap, caps: where the cap
 * comes from when the suit has none of its own (see ownCap), the first that has: suits by name }. Returns { parts, tex, mats,
 * hair, facial, bin, capPaint }: every part's places in bin (positions already in the stance) and the textures they use;
 * capPaint when no cap of its own was found (to be painted in the team's colour).
 */
function build(game, spec) {
  const at = arch(game); const helmet = !spec.head;
  // the face inside a helmet only fills the neck and the eye port (drawn black, as a balaclava)
  const who = spec.head || 'male_ls144'; const suit = spec.suit;
  // (a suit's name: the team's, 'cs16-mercedes', or a driver's own, 'cs22-ferrari_charles_leclerc', on the team's)
  const SF = suit ? SW.suitFiles(suit) : null; if (suit && !SF) throw new Error('No such suit'); const tsuit = SF?.team || null;
  // the player's own face (spec.faceDir), when it is made on this head: its skin takes the face's shape and everything on it
  // (eyes, lashes, teeth, cap) moves with the skin round it; its hair can be another head's (spec.faceHair, else the face's own choice)
  const faced = (() => { if (helmet || !spec.faceDir) return null; const F = FD.loadFace(spec.faceDir); return F && F.base === who ? F : null; })(), hairOf = faced ? spec.faceHair || faced.hair || who : who;
  const H = at(`${HEADS}/${who}.erp`), M = helmet ? null : at(`${HAIR}/${hairOf}.erp`, false);
  const S = suit ? at(SF.base) : at('livery_package/tier_common_suit.erp');
  const own = SF?.own ? at(SF.own, false) : suit && !helmet ? at(`character_package/drivers/male/${suit}_${who}/${who}.erp`, false) : null, ow = SF?.who || who;
  const X = helmet ? at('livery_package/unassigned/unassigned_livery17/unassigned_livery17_helmet.erp') : null;
  // the cap: the suit's own, else the first of spec.caps that has one of its own, else none (painted)
  const capped = spec.cap && !helmet && suit && (ownCap(own, suit) || (!own && ownCap(S, suit))); let CS = null;
  if (spec.cap && !helmet && !capped) for (const n of spec.caps || []) { const F = SW.suitFiles(n), A = F && at(F.own || F.base, false); if (A && ownCap(A, n)) { CS = A; break; } }
  const common = at('animation_package/common_drivers_male.erp'), from = poseFrom(spec.pose), clips = at(from.erp);
  const pattern = !suit && spec.design ? at(`livery_package/${spec.design.split('_')[0]}/${spec.design}/${spec.design}_suit.erp`, false) : null;
  const cr = clips.E.res.find(x => x.type === 'AnimClip' && x.id.endsWith('clip=' + from.clip)); if (!cr) throw new Error('No stance ' + spec.pose);
  const clip = stance(frag(clips, cr, 0), frag(clips, cr, 1), from.frame);
  // an expression: how far each bone of this face moves for it, on top of the face at rest
  const faces = from.face && !helmet ? at(`animation_package/scenes/cinematics/drivers/morph_poses/${who}.erp`, false) : null; const fr = faces?.E.res.find(x => x.type === 'AnimClip' && x.id.endsWith('clip=' + from.face));
  const face = fr ? stance(frag(faces, fr, 0), frag(faces, fr, 1)) : { P: {}, Q: {} };
  const out = { parts: [], tex: {}, mats: {} }, bins = []; let off = 0, rim = null;
  let skin = null;
  // moving (a parc fermé driver, spec.anim): each part in its rest shape with what bones it hangs on, and every frame's
  // bones (see out.anim below) for the 3D view to move it; bone 0 stands still
  const anim = !!spec.anim && !!from.world, skels = [], gids = new Map(), used = [[-1, -1]];
  /** A skeleton's nodes put in a stance: each one's place in the model's space. */
  const placed = (N, c) => { const W = []; N.forEach((n, i) => { const b = /^Bip01/.test(n.name); const dp = face.P[n.name], dq = face.Q[n.name]; const L = b || !(dp || dq) ? compose((b && c.P[n.name]) || n.p, (b && c.Q[n.name]) || n.q, n.s) : compose(dp ? n.p.map((v, j) => v + dp[j]) : n.p, dq ? qmul(n.q, dq) : n.q, n.s); W[i] = n.parent >= 0 && n.parent < i ? mul(W[n.parent], L) : L; }); return W; };
  const pack = (B) => { const a = off; bins.push(B); off += B.length; const pad = (4 - off % 4) % 4; if (pad) { bins.push(Buffer.alloc(pad)); off += pad; } return [a, B.length]; };

  function part(A, idf, want, rename = null, only = null, rigid = null) {
    const { N, joint } = rigid ? { N: [] } : skeleton(frag(A, res(A, idf + '?model'), 0)); const W = [];
    N.forEach((n, i) => { const c = /^Bip01/.test(n.name); const dp = face.P[n.name], dq = face.Q[n.name]; const L = c || !(dp || dq) ? compose((c && clip.P[n.name]) || n.p, (c && clip.Q[n.name]) || n.q, n.s) : compose(dp ? n.p.map((v, j) => v + dp[j]) : n.p, dq ? qmul(n.q, dq) : n.q, n.s); W[i] = n.parent >= 0 && n.parent < i ? mul(W[n.parent], L) : L; });
    { // whatever the stance, the chest faces the front, in the middle (a celebration is somewhere on the podium)
      if (!out.home && !rigid && from.world) out.home = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      if (!out.home && !rigid) { const b = (n) => W[N.findIndex(x => x.name === n)], l = b('Bip01 L UpperArm') || b('Bip01 L Clavicle'), r = b('Bip01 R UpperArm') || b('Bip01 R Clavicle'); const a = Math.atan2(-(l[14] - r[14]), l[12] - r[12]), c = Math.cos(-a), s = Math.sin(-a), x = (l[12] + r[12]) / 2, z = (l[14] + r[14]) / 2; out.home = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, -(c * x + s * z), 0, s * x - c * z, 1]; const h = N.findIndex(x => x.name === 'Bip01 Head'); if (h >= 0) { const q = mul(out.home, mul(W[h], N[h].ib)); out.look = Math.atan2(q[8], q[10]); } }
      for (let i = 0; i < W.length; i++) W[i] = mul(out.home, W[i]);
    }
    const K = N.map((n, i) => mul(W[i], n.ib));
    if (!out.headAt && !rigid) { const h = N.findIndex(x => x.name === 'Bip01 Head'); if (h >= 0) out.headAt = K[h]; } // (where the head is, as from where it's modelled: to put a helmet of another's on it)
    const si = anim && !rigid ? skels.push(N) - 1 : -1, gid = (j) => { const k = si * 65536 + j; let g = gids.get(k); if (g == null) { g = used.length; gids.set(k, g); used.push([si, j]); } return g; };
    if (si >= 0 && out.headBone == null) { const h = N.findIndex(x => x.name === 'Bip01 Head'); if (h >= 0) out.headBone = gid(h); }
    const m = frag(A, res(A, idf + '?lod=0&mesh'), 0), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6;
    const list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1)); const vbs = {};
    const vb = (k) => vbs[k] ||= (() => { const r = res(A, idf + '?lod=all&vb=' + k); return { st: frag(A, r, 0).readUInt32LE(4), d: frag(A, r, 1) }; })();
    const ir = res(A, idf + '?lod=all&ib=0'), ib = frag(A, ir, 1), i4 = frag(A, ir, 0).readUInt32LE(4) === 4;
    const seen = new Set(), some = only?.({ m, n, txt, nb, vb, list, ib, i4 });
    if (faced && A === H && !skin) for (let k = 0; k < n; k++) { // (the face's base: its skin as it was, and as it is now)
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12); if (txt.slice(s, txt.indexOf('\0', s)) !== 'head_cutscene') continue;
      const B = vb(list[u(14)]), nV = B.d.length / 12; if (nV !== faced.nV) break; const P0 = new Float32Array(nV * 3); for (let i = 0; i < nV * 3; i++) P0[i] = B.d.readFloatLE(i * 4);
      const tri = new Uint32Array(u(4)); for (let i = 0; i < u(4); i++) tri[i] = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5);
      const N0 = FD.normals(P0, tri), N1 = FD.normals(faced.P, tri), move = FD.mover(P0, faced.P, 0.008), fine = FD.mover(P0, faced.P, 0.004), wide = FD.mover(P0, faced.P, 0.015, N0); let eyes0 = null;
      // another head's hair: that head's skin matched to this one's through the texture layout they share, then moved as it goes
      const hairMove = hairOf === who ? wide : (() => { const X = skinOf(at(`${HEADS}/${hairOf}.erp`, false)), R = skinOf(H); if (!X || !R) return wide; const loc = FD.uvLocator(R.U, R.T), XN = FD.normals(X.P, X.T), a = [], b = [], an = [];
        for (let j = 0; j < X.P.length / 3; j++) { const hs = loc(X.U[j * 2], X.U[j * 2 + 1]); if (!hs.length) continue; let h = hs[0], bd = 1e9; if (hs.length > 1) for (const q of hs) { let d = 0; for (let c = 0; c < 3; c++) d += (R.P[q[0] * 3 + c] * q[3] + R.P[q[1] * 3 + c] * q[4] + R.P[q[2] * 3 + c] * q[5] - X.P[j * 3 + c]) ** 2; if (d < bd) { bd = d; h = q; } }
          for (let c = 0; c < 3; c++) { a.push(X.P[j * 3 + c]); an.push(XN[j * 3 + c]); b.push(faced.P[R.ids[h[0]] * 3 + c] * h[3] + faced.P[R.ids[h[1]] * 3 + c] * h[4] + faced.P[R.ids[h[2]] * 3 + c] * h[5]); } }
        return a.length ? FD.mover(new Float32Array(a), new Float32Array(b), 0.015, new Float32Array(an)) : wide; })();
      skin = { P: B, at(A2, nm, Pb, v, px, py, pz, nx, ny, nz) {
        if (A2 !== M && nm === 'head_cutscene' && Pb === B) { const q = v * 3, a = nx + N1[q] - N0[q], b = ny + N1[q + 1] - N0[q + 1], c = nz + N1[q + 2] - N0[q + 2], l = Math.hypot(a, b, c) || 1; return [faced.P[q], faced.P[q + 1], faced.P[q + 2], a / l, b / l, c / l]; }
        if (A2 !== M && nm === 'eyes') { eyes0 ||= FD.eyeMiddles(Pb.d); const e = px > 0 ? 0 : 1; return [px + faced.eyes[e][0] - eyes0[e][0], py + faced.eyes[e][1] - eyes0[e][1], pz + faced.eyes[e][2] - eyes0[e][2], nx, ny, nz]; }
        const [x, y, z] = (A2 === M ? hairMove : /lashes|eye_shadow/.test(nm) ? fine : /mouth|teeth/.test(nm) ? move : wide)(px, py, pz); return [x, y, z, nx, ny, nz]; } };
      break;
    }
    for (let k = 0; k < n; k++) {
      if (some && !some.includes(k)) continue;
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4); const s = nb + u(12), nm = txt.slice(s, txt.indexOf('\0', s));
      // (the suit and its patches come twice: the second is the same again)
      if (want && (!want.includes(nm) || (/^livery_v2/.test(nm) && seen.has(nm + u(4))))) continue; seen.add(nm + u(4));
      const b = Array.from({ length: u(0) }, (_, i) => vb(list[u(14 + i)])); const [P, No, Ta, U] = b, rest = b.slice(4), jw = [];
      for (let i = 0; i + 1 < rest.length; i += 2) if (rest[i + 1].st === 4) jw.push([rest[i], rest[i + 1]]);
      const map = new Map(), cnt = u(4), idx = new Uint32Array(cnt), pos = [], nor = [], tan = [], uv = [], uv2 = [], bi = [], bw = []; const lift = /logo|badge/.test(nm) ? 0.0025 : 0;
      for (let i = 0; i < cnt; i++) {
        const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v);
        if (j == null) {
          j = map.size; map.set(v, j); const h = (B, c) => half2float(B.d.readUInt16LE(v * B.st + c * 2));
          let px = P.d.readFloatLE(v * 12), py = P.d.readFloatLE(v * 12 + 4), pz = P.d.readFloatLE(v * 12 + 8), nx = h(No, 0), ny = h(No, 1), nz = h(No, 2); const tx = h(Ta, 0), ty = h(Ta, 1), tz = h(Ta, 2);
          if (skin && (A === H || A === M)) [px, py, pz, nx, ny, nz] = skin.at(A, nm, P, v, px, py, pz, nx, ny, nz);
          if (si >= 0) { // (moving: its four strongest bones, their shares adding up to one; little or none, it stands still)
            const inf = []; for (const [J, We] of jw) for (let c = 0; c < 4; c++) { const w = We.d[v * 4 + c] / 255; if (!w) continue; const jn = joint(J.st === 8 ? J.d.readUInt16LE(v * 8 + c * 2) : J.d[v * 4 + c]); if (!K[jn]) continue; inf.push([gid(jn), w]); }
            inf.sort((a, b) => b[1] - a[1]); inf.length = Math.min(4, inf.length); const sw = inf.reduce((a, x) => a + x[1], 0);
            for (let c = 0; c < 4; c++) { const x = sw >= 0.5 ? inf[c] : c ? null : [0, 1]; bi.push(x ? x[0] : 0); bw.push(x ? (sw >= 0.5 ? x[1] / sw : 1) : 0); }
            const l = Math.hypot(nx, ny, nz) || 1, lt = Math.hypot(tx, ty, tz) || 1; pos.push(px + nx / l * lift, py + ny / l * lift, pz + nz / l * lift); nor.push(nx / l, ny / l, nz / l); tan.push(tx / lt, ty / lt, tz / lt, h(Ta, 3) < 0 ? -1 : 1); uv.push(h(U, 0), h(U, 1)); if (U.st === 8) uv2.push(h(U, 2), h(U, 3)); map.set(v, j); idx[i] = j; continue;
          }
          let w0 = 0; const B = new Array(16).fill(0); // the vertex's own mix of bones
          if (!rigid) for (const [J, We] of jw) for (let c = 0; c < 4; c++) { const w = We.d[v * 4 + c] / 255; if (!w) continue; const q = K[joint(J.st === 8 ? J.d.readUInt16LE(v * 8 + c * 2) : J.d[v * 4 + c])]; if (!q) continue; w0 += w; for (let e = 0; e < 16; e++) B[e] += q[e] * w; }
          if (rigid) { rigid.forEach((x, e) => { B[e] = x; }); w0 = 1; } else if (w0 < 0.5) { B.fill(0); B[0] = B[5] = B[10] = 1; w0 = 1; }
          const R = (x, y, z) => { const a = B[0] * x + B[4] * y + B[8] * z, e = B[1] * x + B[5] * y + B[9] * z, f = B[2] * x + B[6] * y + B[10] * z, l = Math.hypot(a, e, f) || 1; return [a / l, e / l, f / l]; };
          const N3 = R(nx, ny, nz), T3 = R(tx, ty, tz);
          pos.push((B[0] * px + B[4] * py + B[8] * pz + B[12]) / w0 + N3[0] * lift, (B[1] * px + B[5] * py + B[9] * pz + B[13]) / w0 + N3[1] * lift, (B[2] * px + B[6] * py + B[10] * pz + B[14]) / w0 + N3[2] * lift);
          nor.push(...N3); tan.push(...T3, h(Ta, 3) < 0 ? -1 : 1); uv.push(h(U, 0), h(U, 1)); if (U.st === 8) uv2.push(h(U, 2), h(U, 3));
        }
        idx[i] = j;
      }
      const f = (a) => pack(Buffer.from(new Float32Array(a).buffer));
      // hair that only comes whole: what would stand out of the cap goes
      if (nm === 'cap') { const y = pos.filter((_, i) => i % 3 === 1); rim = [Math.min(...y), Math.max(...y)]; }
      if (only === underCap && !some && rim) { let top = -9; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i]); if (top > rim[1] - 0.01) { const cut = rim[0] + (rim[1] - rim[0]) * 0.3; for (let i = 0; i < cnt; i += 3) if ([0, 1, 2].some(c => pos[idx[i + c] * 3 + 1] > cut)) idx[i + 1] = idx[i + 2] = idx[i]; } }
      out.parts.push({ name: rename ? rename(nm) : nm, pos: f(pos), nor: f(nor), tan: f(tan), uv: f(uv), ...(uv2.length ? { uv2: f(uv2) } : {}), ...(bi.length ? { bi: pack(Buffer.from(new Uint16Array(bi).buffer)), bw: f(bw) } : {}), idx: pack(Buffer.from(idx.buffer)) });
    }
  }

  const all = [own, pattern, S, H, M, common, CS].filter(Boolean); const FMT = { 52: 'bc1', 54: 'bc1', 57: 'bc3', 69: 'bc7', 70: 'bc7', 63: 'bc5', 64: 'bc5', 65: 'bc5', 66: 'bc5' };
  function texture(name, most = 2048) {
    if (out.tex[name]) return; let o = texRaw(name, most); if (!o) return;
    if (o.fmt === 'bc5') o = { ...o, fmt: 'rgba', data: bc5Decode(o.data, o.w, o.h) };
    else if (o.fmt === 'bc3' && /hair|lash/.test(name)) o = { ...o, fmt: 'rgba', data: Buffer.from(bc3Decode(o.data, o.w, o.h)) }; // (so the strands can be drawn from smaller copies too)
    out.tex[name] = { fmt: o.fmt, w: o.w, h: o.h, b: pack(Buffer.from(o.data)) };
  }
  /** A texture as it's kept ({ fmt, w, h, data }), the biggest up to `most` across, from the first of the archives that has it. */
  function texRaw(name, most = 2048, from = all) {
    for (const A of from) {
      const r = A.E.res.find(x => x.type === 'GfxSurfaceRes' && x.id.endsWith('/' + name + '.tif.image')); if (!r) continue;
      const h = frag(A, r, 0), fmt = FMT[h.readUInt32LE(8)]; if (!fmt) return null; const w0 = h.readUInt32LE(12), h0 = h.readUInt32LE(16);
      const size = (w, hh) => Math.max(1, w / 4) * Math.max(1, hh / 4) * (fmt === 'bc1' ? 8 : 16); let o = null;
      // the bigger sizes are in a file of their own next to the archive
      if (r.frags[2]) try {
        const meta = frag(A, r, 2), m0 = 1 + meta[0], n = meta[m0 + 1], mm = fs.readFileSync(SW.where(game, meta.toString('latin1', 1, m0))); /* (an add-on's suit keeps its own next to it) */
        for (let k = 0; k < n; k++) { const w = w0 << (n - k), hh = h0 << (n - k); if (w > most && k < n - 1) continue; const e = m0 + 6 + 26 * k, of = Number(meta.readBigUInt64LE(e + 1)), pk = Number(meta.readBigUInt64LE(e + 9)), sz = Number(meta.readBigUInt64LE(e + 17)); if (sz !== size(w, hh)) break; const raw = mm.subarray(of, of + pk); o = { fmt, w, h: hh, data: pk === sz ? raw : lz4Block(raw, 0, sz)[0] }; break; }
      } catch { o = null; }
      return o || { fmt, w: w0, h: h0, data: frag(A, r, 1).subarray(0, size(w0, h0)) };
    } return null;
  }
  /** The numbers in a material: rows of 36 bytes (the name, its size, where its value is), then the values. */
  function matVals(A, nm) {
    const r = A.E.res.find(x => x.type === 'GfxMaterialRes' && x.id.endsWith('/' + nm + '.material') && !x.id.includes('charname/')) || A.E.res.find(x => x.id.endsWith('/' + nm + '.material')); if (!r) return null;
    const d = frag(A, r, 0), t = d.toString('latin1'), n0 = t.search(/me_[a-zA-Z]/), names = []; for (let o = n0; t.startsWith('me_', o);) { const e = t.indexOf('\0', o); names.push([t.slice(o, e), o - n0]); o = e + 1; }
    const n = names.length; let R = -1; for (let a = 0; a + 36 * n < d.length; a++) if ([0, 1, 2, n - 1].every(i => names[i] && d.readUInt32LE(a + 36 * i) === names[i][1])) { R = a; break; } if (R < 0) return null;
    const V = R + 36 * n, o = {}; names.forEach(([k], i) => { const sz = d.readUInt32LE(R + i * 36 + 16), c = V + d.readUInt32LE(R + i * 36 + 28); if (c + sz > d.length) return; if (sz === 12) o[k] = [0, 1, 2].map(q => d.readFloatLE(c + q * 4)); else if (sz === 4) o[k] = d.readFloatLE(c); }); return o;
  }

  const rig = H.E.res.find(x => x.type === 'GfxMeshRes' && /_rig_head_morph_v1(_malerig)?\.idf\?lod=0&mesh$/.test(x.id)); if (!rig) throw new Error('No head in ' + who);
  const before = out.parts.length;
  /** A head's skin (head_cutscene, else head): places, texture layout places, triangles (of P's places) and which of the buffer's each place is */
  function skinOf(A) {
    const r0 = A && A.E.res.find(x => x.type === 'GfxMeshRes' && /_rig_head_morph_v1(_malerig)?\.idf\?lod=0&mesh$/.test(x.id)); if (!r0) return null; const idf = r0.id.split('/').pop().split('?')[0];
    const m = frag(A, res(A, idf + '?lod=0&mesh'), 0), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6, list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
    const vb = (k) => { const r = res(A, idf + '?lod=all&vb=' + k); return { st: frag(A, r, 0).readUInt32LE(4), d: frag(A, r, 1) }; }, ir = res(A, idf + '?lod=all&ib=0'), ib = frag(A, ir, 1), i4 = frag(A, ir, 0).readUInt32LE(4) === 4;
    for (const want of ['head_cutscene', 'head']) for (let k = 0; k < n; k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12); if (txt.slice(s, txt.indexOf('\0', s)) !== want) continue;
      const Pb = vb(list[u(14)]), Ub = vb(list[u(17)]), map = new Map(), T = new Uint32Array(u(4)), P = [], U = [], ids = [];
      for (let i = 0; i < u(4); i++) { const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); ids.push(v); P.push(Pb.d.readFloatLE(v * 12), Pb.d.readFloatLE(v * 12 + 4), Pb.d.readFloatLE(v * 12 + 8)); U.push(half2float(Ub.d.readUInt16LE(v * Ub.st)), half2float(Ub.d.readUInt16LE(v * Ub.st + 2))); } T[i] = j; }
      return { P: new Float32Array(P), U: new Float32Array(U), T, ids };
    }
    return null;
  }
  part(H, rig.id.split('/').pop().split('?')[0], helmet ? ['head_cutscene', 'undershirt'] : ['eyes', 'mouth', 'head_cutscene', 'undershirt', 'lashes', 'eye_shadow'], helmet ? () => 'balaclava' : null);
  // (a few, Sainz and most of the legends among them, only have the plain head)
  if (!helmet && !out.parts.slice(before).some(p => p.name === 'head_cutscene')) part(H, rig.id.split('/').pop().split('?')[0], ['head'], () => 'head_cutscene');
  if (spec.cap && !helmet) part(H, rig.id.split('/').pop().split('?')[0], ['cap']); // (every head has the team's cap, fitted to it)
  const hm = M?.E.res.find(x => x.type === 'GfxMeshRes' && x.id.includes('hair') && x.id.endsWith('lod=0&mesh'));
  if (hm) part(M, hm.id.split('/').pop().split('?')[0], null, () => 'hair', spec.cap ? underCap : null);
  part(S, 'driver_body_v2_male.idf', ['arm', 'livery_v2']);
  if (suit) { const B = own || S; part(B, own ? `/${ow}.idf` : `${tsuit}_male.idf`, ['boots', 'suit_attachments']); part(B, own ? `${ow}_body_logos.idf` : `${tsuit}_body_logos_male.idf`, ['suit_attachments_logo', 'livery_v2_logo']); }
  else { part(S, `${MYSUIT}_male.idf`, ['boots']); part(S, `${MYSUIT}_body_logos_male.idf`, ['livery_v2_badge']); }
  if (X) part(X, 'helmet_arai_gp_6_01.idf', ['helmet', 'visor']);

  // the trophy, where the ceremony has it: in the left hand, held a little further up than the podium's own
  const held = spec.trophy ? clips.E.res.find(x => x.type === 'AnimClip' && x.id.endsWith('clip=' + from.clip.replace('driver1st', 'trophy1st')) && x.id.includes('trophy1st')) : null, cup = held && at(`${TROPHIES}/${spec.trophy}.erp`, false);
  if (cup) {
    const { P, Q } = stance(frag(clips, held, 0), frag(clips, held, 1), from.frame), [k, up] = TROPHY_HOLD.find(([re]) => re.test(spec.trophy))[1], M4 = mul(out.home, mul(compose(P.trophy_mover, Q.trophy_mover, [k, k, k]), compose([0, -up, 0], [0, 0, 0, 1], [1, 1, 1])));
    const mr = cup.E.res.find(x => x.type === 'GfxMeshRes' && /\/trophy\/[^?]*\?lod=0&mesh$/.test(x.id)); if (mr) { all.push(cup); part(cup, mr.id.split('/').pop().split('?')[0], null, (nm) => ({ '01': 'trophy', '02': 'trophy_plate' })[nm] || 'trophy_ribbon', null, M4); }
  }

  // moving: every frame's bones (30 a second), each a matrix from the rest shape to its place, frame after frame
  if (anim) {
    const d0 = frag(clips, cr, 0), d1 = frag(clips, cr, 1), nF = Math.max(1, Math.round(clipTime(d0) * 30) + 1), nB = used.length, fr = new Float32Array(nF * nB * 16), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (let k = 0; k < nF; k++) { const c = stance(d0, d1, k || 1e-3), Ws = skels.map(N => placed(N, c)); for (let g = 0; g < nB; g++) { const [q, j] = used[g]; fr.set(q < 0 ? I : mul(Ws[q][j], skels[q][j].ib), (k * nB + g) * 16); } }
    out.anim = { n: nF, nb: nB, fr: pack(Buffer.from(fr.buffer)) };
  }
  // which textures each material uses
  const blanks = new Set(); let csCap = false; // (CS's cap: its first, the add-on's own before the game's it lies over)
  for (const A of all) for (const r of A.E.res.filter(x => x.type === 'GfxMaterialRes')) {
    const k = r.id.split('/').pop().replace('.material', ''); if (A === CS && k !== 'cap') continue; const s = frag(A, r, 0).toString('latin1');
    const t = [...new Set((s.match(/eaid:\/\/[^\0]+/g) || []).map(x => x.split('/').pop()).filter(x => /\.tif$/.test(x)).map(x => x.slice(0, -4)))];
    // (the archives carry blank templates too: a driver's or team's own wins over one, and the first found over the rest)
    const blank = /charname|template/.test(r.id); if (A === CS) { if (!blank && !csCap) { out.mats.cap = t; csCap = true; } continue; } if (!out.mats[k] || (blanks.has(k) && !blank)) { out.mats[k] = t; blank ? blanks.add(k) : blanks.delete(k); }
  }
  const need = new Set(['male_arm_d', 'male_arm_n', ...(pattern ? [spec.design + '_livery_v2_m', spec.design + '_livery_v2_n'] : [])]);
  for (const k of [...(helmet ? [] : ['head_cutscene', 'hair', 'lashes', 'eye', 'teeth', 'undershirt', ...(spec.cap ? ['cap'] : [])]), 'livery_v2', ...(suit ? ['boots', 'suit_attachments', 'livery_v2_logo'] : [])]) for (const t of out.mats[k] || []) if ((/_(d|n|m|da)$/.test(t) || (k === 'head_cutscene' && /_head_s$/.test(t))) && !/^blank|crease|detail|fabric|charname_(livery|boots|suit)/.test(t)) need.add(t);
  if (!helmet) for (const t of out.mats.eye_shadow || []) need.add(t);
  if (cup) { out.cup = {}; for (const [k, t] of Object.entries(out.mats)) if (k.startsWith('trophy_')) { out.cup[/_main_a$/.test(k) ? 'trophy' : /_detail_a$/.test(k) ? 'trophy_plate' : 'trophy_ribbon'] = t; for (const x of t) if (/_[dn]$/.test(x)) need.add(x); } }
  // (the face's own colours; with the hair painted on the scalp as the hair's own head has it, when the face leaves that to the hair)
  const scalp = () => { if (!faced.scalp) return null; const A = hairOf === who ? H : at(`${HEADS}/${hairOf}.erp`, false), o = A && texRaw(hairOf + '_head_d', 2048, [A]); return o?.fmt === 'bc1' ? { key: hairOf + o.w, w: o.w, h: o.h, data: bc1Decode(o.data, o.w, o.h) } : null; };
  if (skin) for (const t of out.mats.head_cutscene || []) if (/_head_d$/.test(t)) { const T = faced.skin(spec.faceDetail ?? faced.skinDetail, faced.skinTone, faced.scalp ? { of: hairOf, get: scalp, colour: spec.faceHairColour?.[0] || faced.hairColour?.[0] || null } : null); out.tex[t] = { fmt: 'rgba', w: T.w, h: T.h, b: pack(Buffer.from(T.data)) }; } // (the face's own colours)
  for (const t of need) texture(t, /_head_s$/.test(t) ? 1024 : 2048); // (how shiny the head is: needn't be sharp)
  if (M) { out.hair = matVals(M, 'hair'); out.facial = matVals(M, 'facial_hair'); }
  if (skin && M && (spec.faceHairColour || faced.hairColour)) { const c = spec.faceHairColour || faced.hairColour, K = ['me_MatBaseColour', 'me_MatBaseColour1', 'me_MatBaseColour2'];
    // (the player's own hair colour: three given, those; one, the lightest, and the hair's other two as much darker as they were)
    if (c.length >= 3) K.forEach((k, i) => { out.hair = { ...out.hair, [k]: c[i] }; }); else { const lum = (x) => Array.isArray(x) ? 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2] : 0, L = K.map(k => lum(out.hair?.[k])), mx = Math.max(...L) || 1; out.hair = { ...out.hair }; K.forEach((k, i) => { out.hair[k] = c[0].map(x => x * (L[i] || mx) / mx); }); } }
  if (spec.cap && !helmet && !capped && !CS) out.capPaint = true;
  if (skin && faced.eyeColour) out.eyeColour = faced.eyeColour; // (the player's own eyes' colour, linear)
  if (skin) out.skinDetail = spec.faceDetail ?? faced.skinDetail; // (how strongly the skin's pores show: its relief too)
  out.bin = new Uint8Array(off); let o = 0; for (const b of bins) { out.bin.set(b, o); o += b.length; }
  return out;
}

/**
 * Whether a suit's archive has a cap of its own. An older season's add-on often has the cap's picture point at today's
 * team's in the game (its 2025 cap, sponsors and all): that one isn't. Its own is inside the archive, or in its own folder.
 */
function ownCap(A, name) {
  const F = A && SW.suitFiles(name); if (!F) return false; const r = A.E.res.find(x => x.type === 'GfxSurfaceRes' && /_cap_d\.tif\.image$/.test(x.id) && !/charname/.test(x.id)); if (!r) return false;
  if (!r.frags[2]) return true; const d = frag(A, r, 2), dir = d.toString('latin1', 1, 1 + d[0]).split('/').slice(-3, -2)[0] || '';
  return /^20\d\d-/.test(name) || dir === name || dir === F.team || dir.startsWith(F.team + '_'); // (the game's own suits: always; a driver's own cap in their folder)
}
/** What this game has to dress drivers with: { heads, suits, designs, poses }. */
function options(game) {
  const root = path.join(game, '2025_asset_groups'); const ls = (d) => { try { return fs.readdirSync(path.join(root, d)); } catch { return []; } };
  const heads = ls(HEADS).filter(f => f.endsWith('.erp')).map(f => f.slice(0, -4)), has = new Set(heads); let old = {}; try { old = SW.heads(game); } catch { /* none */ }
  return {
    heads: [...heads.filter(h => h !== 'mannequin' && !has.has(h + '_malerig')), ...Object.keys(old)], // (one that also comes fitted to the suit's body: that one)
    suits: ls('character_package/team_livery').filter(d => /^20\d\d-/.test(d)),
    kits: (() => { try { return SW.kits(game); } catch { return {}; } })(), // (older seasons, from add-ons: what each driver wore)
    old, // (the faces add-ons bring: whose each is, see SW.heads)
    designs: ['tier01', 'tier02', 'tier03', 'tier04', 'tier05'].flatMap(t => ls('livery_package/' + t).filter(d => fs.existsSync(path.join(root, 'livery_package', t, d, d + '_suit.erp')))),
  };
}

module.exports = function createDriverModels({ dataDir, findGame }) {
  let worker = null, n = 0; const wait = new Map();
  const here = (game, spec) => new Promise((ok, no) => setImmediate(() => { try { ok(build(game, spec)); } catch (e) { no(e); } }));
  function ask(game, spec) {
    if (worker === false) return here(game, spec);
    if (!worker) {
      const w = worker = new Worker(__filename); w.unref(); let idle = null;
      const gone = () => { if (worker !== w) return; worker = false; for (const [, q] of wait) here(q.game, q.spec).then(q.ok, q.no); wait.clear(); }; // (no thread here: on the main one instead)
      w.on('message', (m) => { const q = wait.get(m.id); wait.delete(m.id); if (q) m.error ? q.no(new Error(m.error)) : q.ok(m.r); clearTimeout(idle); if (!wait.size) idle = setTimeout(() => { if (!wait.size && worker === w) { worker = null; w.terminate(); } }, 60000); });
      w.on('error', gone); w.on('exit', gone);
    }
    return new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no, game, spec }); worker.postMessage({ id, game, spec }); });
  }
  const dir = () => path.join(dataDir(), 'editor', 'drivers'); const fileOf = (key) => /^[\w~.-]{3,160}$/.test(key) ? path.join(dir(), key + '.webp') : null;
  const faceDirOf = (which) => FD.faceDir(dataDir()) + (which === 'new' ? '-new' : ''); // (your face, or the one just made and not kept yet)
  return {
    options() { const game = findGame(); if (!game) return { ok: false, needGame: true }; return { ok: true, ...options(game) }; },
    async model(spec) {
      const game = findGame(); if (!game) return { ok: false, needGame: true };
      const s = { head: spec?.head || null, suit: spec?.suit || null, design: spec?.design || null, pose: spec?.pose, cap: !!spec?.cap, caps: Array.isArray(spec?.caps) ? spec.caps.slice(0, 8) : [], trophy: spec?.trophy || null, anim: !!spec?.anim, faceDir: spec?.face ? faceDirOf(spec.face) : null, faceHair: spec?.faceHair || null, faceHairColour: Array.isArray(spec?.faceHairColour) && spec.faceHairColour.length <= 3 && spec.faceHairColour.every(c => Array.isArray(c) && c.length === 3 && c.every(x => Number.isFinite(x) && x >= 0 && x <= 1)) ? spec.faceHairColour : null, faceDetail: Number.isFinite(spec?.faceDetail) ? Math.max(0, Math.min(3, spec.faceDetail)) : null };
      if ([s.head, s.suit, s.design, s.trophy, s.faceHair, ...s.caps].some(x => x && !okName(x)) || !/^[\w-]+(\.\w+)?$/.test(s.pose)) return { ok: false, error: 'Bad request' };
      try { return { ok: true, ...await ask(game, s) }; } catch (e) { return { ok: false, error: String(e.message || e) }; }
    },
    /** Your face (made from a video, in the data folder's face/): its settings, or face: null when there's none. */
    face(which) { const d = faceDirOf(which); try { const J = JSON.parse(fs.readFileSync(path.join(d, 'face.json'), 'utf8')); if (!FD.loadFace(d)) return { ok: true, face: null };
      return { ok: true, face: { base: J.base, made: J.made || null, hair: J.hair || J.base, hairColour: J.hairColour || null, eyeColour: J.eyeColour || null, skinDetail: Number.isFinite(J.skinDetail) ? J.skinDetail : 1, skinTone: Number.isFinite(J.skinTone) ? J.skinTone : 0, ...(typeof J.pick === 'string' ? { pick: J.pick } : {}) } }; } catch { return { ok: true, face: null }; } },
    /** Changes your face's settings: hair (a head's name), hairColour ([[r, g, b]], linear 0 to 1; null: the hair's own), eyeColour ([r, g, b]), skinDetail (0 to 3), skinTone (-1 to 1). */
    faceSet(patch, which) { const d = faceDirOf(which), f = path.join(d, 'face.json'), p = patch || {}, col = (c) => Array.isArray(c) && c.length === 3 && c.every(x => Number.isFinite(x) && x >= 0 && x <= 1);
      let J; try { J = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return { ok: false, error: 'No face yet' }; }
      if ('hair' in p) { if (p.hair && !okName(p.hair)) return { ok: false, error: 'Bad request' }; J.hair = p.hair || J.base; }
      if ('hairColour' in p) { if (p.hairColour && !(Array.isArray(p.hairColour) && p.hairColour.length >= 1 && p.hairColour.length <= 3 && p.hairColour.every(col))) return { ok: false, error: 'Bad request' }; if (p.hairColour) J.hairColour = p.hairColour; else delete J.hairColour; }
      if ('eyeColour' in p) { if (p.eyeColour && !col(p.eyeColour)) return { ok: false, error: 'Bad request' }; if (p.eyeColour) J.eyeColour = p.eyeColour; else delete J.eyeColour; }
      if (p.pick === null) delete J.pick; // (taken on: see dmMineTake)
      if ('skinDetail' in p) { if (!Number.isFinite(p.skinDetail)) return { ok: false, error: 'Bad request' }; J.skinDetail = Math.max(0, Math.min(3, p.skinDetail)); }
      if ('skinTone' in p) { if (!Number.isFinite(p.skinTone)) return { ok: false, error: 'Bad request' }; J.skinTone = Math.max(-1, Math.min(1, p.skinTone)); }
      const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(J)); fs.renameSync(tmp, f); return this.face(which); },
    /** Puts your face away (kept as face-removed, the one before it gone), so a mistake can still be undone by hand. */
    faceRemove() { const d = FD.faceDir(dataDir()), old = d + '-removed'; try { if (!fs.existsSync(d)) return { ok: true }; fs.rmSync(old, { recursive: true, force: true }); fs.renameSync(d, old); return { ok: true }; } catch (e) { return { ok: false, error: String(e.message || e) }; } },
    /** A finished picture, as bytes, or null. */
    picture(key) { const f = fileOf(String(key)); try { return f ? fs.readFileSync(f) : null; } catch { return null; } },
    keep(key, bytes) { const f = fileOf(String(key)); if (!f) return false; fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(f, Buffer.from(bytes)); return true; },
    /** Throws away the drivers' pictures made with other settings than these (the ends of their names). */
    tidy(ends) { try { for (const f of fs.readdirSync(dir())) if (f.endsWith('.webp') && !f.startsWith('car~') && !f.startsWith('hair~') && !ends.some(x => f.endsWith(`${x}.webp`))) fs.rmSync(path.join(dir(), f), { force: true }); } catch { } return true; },
    clear() { try { fs.rmSync(dir(), { recursive: true, force: true }); } catch { } return true; },
  };
};
module.exports._build = build;
module.exports.lib = { stance, skeleton, clipTime, compose, mul, qmul };

// (only as this file's own worker: the 3D replay's worker loads it for its stances)
if (!isMainThread && parentPort && require.main === module) parentPort.on('message', ({ id, game, spec }) => { try { const r = build(game, spec); parentPort.postMessage({ id, r }, [r.bin.buffer]); } catch (e) { parentPort.postMessage({ id, error: String(e.message || e) }); } });
