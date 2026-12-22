// Parc fermé: the game's own celebration after a race (the top three's cars parked in front of their boards, the drivers
// jumping out to their teams, everyone else around the railings), read from the player's own F1 25. Nothing from the game
// ships with Pitwall, and its files are only ever read. Runs on replay-3d.js's worker thread.
//
// Where things are, under 2025_asset_groups/animation_package/scenes:
//  - The scene: cinematics/podium/podium2022_celebrate_parcferme_NN.erp (the top three, their teams' people, the cars, the
//    cameras), played over cinematics/podium/podium2022_celebrate_parcferme_bg.erp (marshals, officials, more of the teams'
//    people, a cameraman, the next cars coming in, the floor with its railings and the P1-P3 boards). Each person is an
//    actor dressed by a macro (global/global.erp, globalmacroactors.scene) and moved by a clip of the scene's sequence.
//  - The team staff: garagecrew/garagecrew.erp (the bodies and the team kit's shape), garagecrew/<year>/crew_livery.erp
//    (each team's kit pictures). Faces: global/malegenericheads.erp, global/femalereducedheads.erp (with their hair and
//    headphones). The officials' clothes: cinematics/parcferme_reactions_d_bg.erp, cinematics_common.erp, cinematicspodium.erp.
// Every body, piece of clothing and face shares one skeleton (Bip01), each with a few bones of its own: a person is put
// together on the bones of all of them, matched by name.
const fs = require('fs');
const path = require('path');
const { readErp, fragOf, half2float, lz4Block } = require('./helmet-editor').lib;
const { skeleton, stance, clipTime } = require('./driver-models').lib;

const S = 'animation_package/scenes/', CIN = S + 'cinematics/';
const SRC = { crew: S + 'garagecrew/garagecrew.erp', bg: CIN + 'parcferme_reactions_d_bg.erp', common: CIN + 'cinematics_common.erp', podium: CIN + 'cinematicspodium.erp', heads: S + 'global/malegenericheads.erp', fheads: S + 'global/femalereducedheads.erp', set: CIN + 'podium/podium2022_celebrate_parcferme_bg.erp' };
const SCENE = (nn) => `${CIN}podium/podium2022_celebrate_parcferme_${nn}.erp`;
const LIVERY = (y) => `${S}garagecrew/${y >= 2026 ? 2026 : y === 2025 ? 2025 : 2024}/crew_livery.erp`;
const FMT = { 52: 'bc1', 54: 'bc1', 57: 'bc3', 69: 'bc7', 70: 'bc7' };

// the models a person can be put together from: [archive, the model's path end, the parts wanted (null: all)]
const KIT = ['livery_shirt', 'livery_trousers', 'livery_trainers'];
const MODELS = {
  arm: ['crew', 'body_template/male/idf/male_arm'], farm: ['crew', 'body_template/female/idf/female_arms', ['arm']],
  kit: ['crew', 'racecrew/male/idf/racecrew_kitpart', KIT], fkit: ['crew', 'racecrew/female/idf/racecrew_kitpart', KIT],
  polo: ['bg', 'upperbody/poloshirt_tuckedin_01/idf/poloshirt_tuckedin_01'], polo2: ['bg', 'upperbody/poloshirt_untucked_01/idf/poloshirt_untucked_01'], shirt: ['bg', 'upperbody/shirt_tuckedin_01/idf/shirt_tuckedin_01'],
  jeans: ['bg', 'lowerbody/jeans_baggy_01/idf/jeans_baggy_01'], jeans2: ['bg', 'lowerbody/jeans_fitted_01/idf/jeans_fitted_01'],
  boots: ['bg', 'shoes/boots_01/idf/boots_01'], trainers: ['bg', 'shoes/trainers_01/idf/trainers_01'], trainers2: ['bg', 'shoes/trainers_03/idf/trainers_03'],
  marshal: ['podium', 'upperbody/tabard_marshal_01/idf/tabard_marshal_01'], scrutineer: ['common', 'upperbody/tabard_scrutineer_01/idf/tabard_scrutineer_01'], media: ['common', 'upperbody/tabard_media_01/idf/tabard_media_01'],
  phones: ['heads', 'headphones_02/idf/headphones_02'],
  phone: ['set', 'smart_phone_a'], camera: ['set', 'film_camera_01'], cone: ['set', 'pitlane_cone'], floor: ['set', 'parcferme_floor_a'],
};
// the faces used (of the forty men and the women the game has): enough that no two people near each other look alike
const MEN = [1, 2, 16, 19, 30, 33, 38, 42, 100, 107, 113, 127, 131, 158, 166, 178, 182, 190, 198, 229];
const WOMEN = [1, 10, 11];
// what the officials wear: the game picks one of each at random
const TOPS = ['polo', 'polo2', 'shirt'], LEGS = ['jeans', 'jeans2'], SHOES = ['boots', 'trainers', 'trainers2'];

function opener(game) {
  const root = path.join(game, '2025_asset_groups'), kept = new Map();
  return (f, must = true) => {
    if (kept.has(f)) return kept.get(f);
    let b; try { b = fs.readFileSync(path.join(root, f)); } catch { if (must) throw new Error('Missing from the game: ' + f); return null; }
    const A = { f, b, E: readErp(b) }; kept.set(f, A); return A;
  };
}
function packer() {
  const bins = []; let off = 0; const pack = (B) => { if (!Buffer.isBuffer(B)) B = Buffer.from(B.buffer, B.byteOffset, B.byteLength); const a = off; bins.push(B); off += B.length; const p = (4 - off % 4) % 4; if (p) { bins.push(Buffer.alloc(p)); off += p; } return [a, B.length]; };
  return { pack, done() { const bin = new Uint8Array(off); let o = 0; for (const b of bins) { bin.set(b, o); o += b.length; } return bin; } };
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const tokens = (A, r, i = 0) => fragOf(A.b, A.E, r.frags[i]).toString('latin1').split('\0').filter(x => /^[\x20-\x7e]+$/.test(x));

/** A model: { bones: [{ n, up, p, q, s }], ib (inverse bind matrices), parts: [{ name, pos, nor, uv, idx, sk, wt, node? }] }, its parts at one level of detail. */
function model(A, tail, want, lod, pack) {
  const get = (k) => A.E.res.find(x => x.id.endsWith(k)), fr = (r, i) => fragOf(A.b, A.E, r.frags[i]);
  const mr = get(`/${tail}.idf?model`); if (!mr) throw new Error('No model ' + tail); const { N, joint } = skeleton(fr(mr, 0));
  const idf = mr.id.slice(0, -'?model'.length); let mesh = null; for (let l = lod; l >= 0 && !mesh; l--) mesh = A.E.res.find(x => x.id === `${idf}?lod=${l}&mesh`); if (!mesh) throw new Error('No mesh ' + tail);
  const m = fr(mesh, 0), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6, list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
  const vbs = {}, vb = (k) => vbs[k] ||= (() => { const r = A.E.res.find(x => x.id === `${idf}?lod=all&vb=${k}`); return { st: fr(r, 0).readUInt32LE(4), d: fr(r, 1) }; })();
  const ir = A.E.res.find(x => x.id === `${idf}?lod=all&ib=0`), ib = fr(ir, 1), i4 = fr(ir, 0).readUInt32LE(4) === 4, rigid = N.every(x => !/^Bip01/.test(x.name));
  const parts = [];
  for (let k = 0; k < n; k++) {
    const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s0 = nb + u(12), name = txt.slice(s0, txt.indexOf('\0', s0)); if (want && !want.includes(name)) continue;
    const B = Array.from({ length: u(0) }, (_, i) => vb(list[u(14 + i)])), [P, No, , U] = B, jw = []; if (!P || P.st !== 12) continue;
    for (let i = 4; i + 1 < B.length; i += 2) if (B[i + 1].st === 4) jw.push([B[i], B[i + 1]]);
    const map = new Map(), pos = [], nor = [], uv = [], sk = [], wt = [], idx = new Uint32Array(u(4));
    for (let i = 0; i < idx.length; i++) {
      const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v);
      if (j == null) {
        map.set(v, j = map.size); const h = (Q, c) => half2float(Q.d.readUInt16LE(v * Q.st + c * 2));
        pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); nor.push(h(No, 0), h(No, 1), h(No, 2)); uv.push(h(U, 0), h(U, 1));
        if (!rigid) { // (the four bones that move it most, as the model's own nodes)
          const all = []; for (const [Jt, We] of jw) for (let c = 0; c < 4; c++) { const w = We.d[v * 4 + c]; if (w) all.push([joint(Jt.st === 8 ? Jt.d.readUInt16LE(v * 8 + c * 2) : Jt.d[v * 4 + c]), w]); }
          all.sort((a, c) => c[1] - a[1]); const top = all.slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0) || 1; const q = [0, 1, 2, 3].map(c => Math.round((top[c]?.[1] || 0) / sum * 255)); q[0] += 255 - q[0] - q[1] - q[2] - q[3]; /* (exactly 255 in all: a point's shares that add up to a little more or less move it toward or away from the model's middle, a few centimetres on someone stood away from it) */ for (let c = 0; c < 4; c++) { sk.push(top[c]?.[0] || 0); wt.push(q[c]); }
        }
      }
      idx[i] = j;
    }
    const o = { name, pos: pack(new Float32Array(pos)), nor: pack(new Float32Array(nor)), uv: pack(new Float32Array(uv)), idx: pack(idx) };
    if (rigid) { const v = m.readUInt32LE(76 + n * 88 + k * 92 + 68); o.node = v + 1 < N.length ? v + 1 : -1; let um = 0; for (let i = 0; i < uv.length; i += 2) if (uv[i] > um) um = uv[i]; o.umax = um; } /* (its node, counted after the scene root; past the last, none: it is modelled in place, like the parc fermé railings) */ else { o.sk = pack(new Uint16Array(sk)); o.wt = pack(new Uint8Array(wt)); }
    parts.push(o);
  }
  return { bones: N.map(x => ({ n: x.name, up: x.parent, p: x.p, q: x.q, s: x.s })), ib: pack(new Float32Array(N.flatMap(x => x.ib))), parts, rigid };
}

/** Which material each of a model's parts wears: its bind's names, then the materials in the same order. */
function binds(A, tail, ctx = 'default') {
  const r = A.E.res.find(x => x.type === 'GfxMatBindRes' && x.id.endsWith(`/${tail.split('/').pop()}.emb?context=${ctx}`)); if (!r) return {};
  const t = tokens(A, r), mats = t.filter(x => x.startsWith('eaid://')), names = t.filter(x => !x.startsWith('eaid://') && /^[\w]+$/.test(x)).slice(-mats.length), o = {};
  names.forEach((n, i) => { o[n] = mats[i]; }); return o;
}
/** A material's pictures, by kind: { d (colours), a (where it's see-through) }, and for hair its colour (col: linear RGB). */
function matTex(all, id) {
  for (const A of all) {
    const r = A.E.res.find(x => x.type === 'GfxMaterialRes' && x.id === id); if (!r) continue;
    const t = [...new Set((fragOf(A.b, A.E, r.frags[0]).toString('latin1').match(/[\w-]+\.tif/g) || []).map(x => x.slice(0, -4)))];
    const d = fragOf(A.b, A.E, r.frags[0]), o = { d: t.find(x => /_d$/.test(x) && !/^blank/.test(x)) || null, a: t.find(x => /_a$/.test(x) && !/_v2_a$|head_v2_a/.test(x)) || null };
    if (/character_hair\/char_hair_(alpha|cap)/.test(d.toString('latin1'))) { // (its three colours come one after another past the names: the first nine numbers in a row that are all colours)
      const ok = (v) => v > 0.001 && v < 0.95; for (let at = 0; at + 36 <= d.length; at += 4) { const v = Array.from({ length: 9 }, (_, k) => d.readFloatLE(at + k * 4)); if (v.slice(0, 3).every(ok) && v.every(x => x >= 0 && x < 0.95)) { o.col = [0, 1, 2].map(c => (v[c] + v[3 + c] + v[6 + c]) / 3); break; } }
    }
    return o;
  }
  return null;
}
/** A picture as the graphics card takes it, its biggest size up to `most` wide: { fmt, w, h, lv: [place in bin] }, or null. */
function texture(game, all, name, most, pack) {
  for (const A of all) {
    const r = A.E.res.find(x => x.type === 'GfxSurfaceRes' && x.id.endsWith('/' + name + '.tif.image')); if (!r) continue;
    const h = fragOf(A.b, A.E, r.frags[0]), code = h.readUInt32LE(8); let fmt = FMT[code]; const w0 = h.readUInt32LE(12), h0 = h.readUInt32LE(16);
    const single = code === 80 || code === 81; if (!fmt && !single) return null; // (BC4: one channel, how see-through, turned to a picture below)
    const size = (w, q) => Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(q / 4)) * (fmt === 'bc1' || single ? 8 : 16), lv = []; let top = [w0, h0];
    // every size down to the smallest (drawn small, a picture without them breaks up): the bigger ones are in a file of their own next to the
    // archive, the smaller ones follow from the archive itself
    if (r.frags[2] && Math.max(w0, h0) < most) try {
      const meta = fragOf(A.b, A.E, r.frags[2]), m0 = 1 + meta[0], n = meta[m0 + 1], mm = fs.readFileSync(path.join(game, meta.toString('latin1', 1, m0)));
      for (let k = 0; k < n; k++) { const w = w0 << (n - k), q = h0 << (n - k); if (Math.max(w, q) > most) continue; const e = m0 + 6 + 26 * k, of = Number(meta.readBigUInt64LE(e + 1)), pk = Number(meta.readBigUInt64LE(e + 9)), sz = Number(meta.readBigUInt64LE(e + 17)); if (sz !== size(w, q)) { lv.length = 0; break; } const raw = mm.subarray(of, of + pk); if (!lv.length) top = [w, q]; lv.push(pk === sz ? raw : lz4Block(raw, 0, sz)[0]); }
    } catch { lv.length = 0; }
    if (!lv.length) top = [w0, h0]; const small = fragOf(A.b, A.E, r.frags[1]); let so = 0;
    for (let w = w0, q = h0; ; w = Math.max(1, w >> 1), q = Math.max(1, q >> 1)) { const s = size(w, q); if (so + s > small.length) break; if (Math.max(w, q) <= most || !lv.length) { if (lv.length && Math.max(...top) > most * 2) lv.length = 0; if (!lv.length) top = [w, q]; lv.push(small.subarray(so, so + s)); } so += s; if (w === 1 && q === 1) break; }
    if (!lv.length) return null; if (single) fmt = 'bc1';
    return { fmt, w: top[0], h: top[1], lv: lv.map(d => pack(Buffer.from(single ? bc4AsBc1(d) : d))) };
  }
  return null;
}
/** One channel (BC4) as grey (BC1), near enough for where hair is see-through: each block's two ends and its 2-bit picks from the 3-bit ones. */
function bc4AsBc1(d) {
  const o = Buffer.alloc(d.length);
  for (let b = 0; b < d.length; b += 8) {
    const a0 = d[b], a1 = d[b + 1]; let bits = 0n; for (let i = 0; i < 6; i++) bits |= BigInt(d[b + 2 + i]) << BigInt(8 * i);
    const val = (k) => (k === 0 ? a0 : k === 1 ? a1 : a0 > a1 ? ((8 - k) * a0 + (k - 1) * a1) / 7 : k === 6 ? 0 : k === 7 ? 255 : ((6 - k) * a0 + (k - 1) * a1) / 5);
    const hi = Math.max(a0, a1), lo = Math.min(a0, a1), c565 = (v) => ((v >> 3) << 11) | ((v >> 2) << 5) | (v >> 3); let c0 = c565(hi), c1 = c565(lo); if (c0 === c1) { c0 = Math.min(0xffff, c0 + 1); }
    let idx = 0; for (let i = 0; i < 16; i++) { const v = val(Number((bits >> BigInt(3 * i)) & 7n)), t = hi === lo ? 0 : (hi - v) / (hi - lo), k = t < 1 / 6 ? 0 : t < 1 / 2 ? 2 : t < 5 / 6 ? 3 : 1; idx |= k << (2 * i); }
    o.writeUInt16LE(Math.max(c0, c1), b); o.writeUInt16LE(Math.min(c0, c1), b + 2); o.writeUInt32LE(idx >>> 0, b + 4);
  }
  return o;
}

/** A scene's actors: id -> its macro, from the scene file's macros. */
function macros(A) {
  const o = {}; for (const r of A.E.res.filter(x => x.type === 'ActorSceneData')) { const t = tokens(A, r); for (let i = 0; i + 4 < t.length; i++) if (t[i] === 'macro' && t[i + 1] === 'id' && t[i + 3] === 'new_id') o[t[i + 4]] = t[i + 2].replace(/^MACRO_/, ''); }
  return o;
}
/** A sequence's actors and the clip each plays: [[actor, clip]]. */
function cast(A, seq) {
  const r = A.E.res.find(x => x.type === 'Sequence' && x.id.endsWith('/' + seq)); if (!r) throw new Error('No sequence ' + seq); const t = tokens(A, r), o = []; let who = null, had = false;
  for (let i = 0; i < t.length; i++) { if (t[i] === 'NeSequenceClip' && t[i + 1] === 'name') { who = t[i + 2].replace(/^~/, ''); had = false; } if (t[i] === 'AnimKey' && t[i + 1] === 'name' && who && !had) { o.push([who, t[i + 2]]); had = true; } }
  return o;
}
const clipRes = (A, name) => A.E.res.find(x => x.type === 'AnimClip' && x.id.toLowerCase().endsWith('clip=' + name.toLowerCase()));

/**
 * One person's or thing's moves, every picture (30 a second): { n, still: [[bone, p|null, q]], b: moving bones,
 * q: their turns (n x b x 4, in 1/32767), pb: bones whose places move, p: those places (n x pb x 3) }.
 */
function moves(A, name, pack) {
  const r = clipRes(A, name); if (!r) return null; const d = fragOf(A.b, A.E, r.frags[0]), D = fragOf(A.b, A.E, r.frags[1]);
  const n = Math.max(1, Math.round(clipTime(d) * 30) + 1), F = []; for (let f = 0; f < n; f++) F.push(stance(d, D, f || 0.001));
  const keys = Object.keys(F[0].Q), moved = (k, K, e) => F.some(s => s[K][k] && F[0][K][k] && s[K][k].some((v, j) => Math.abs(v - F[0][K][k][j]) > e));
  const b = keys.filter(k => moved(k, 'Q', 1e-3)), pb = Object.keys(F[0].P).filter(k => moved(k, 'P', 1e-3));
  const q = new Int16Array(n * b.length * 4), p = new Float32Array(n * pb.length * 3);
  F.forEach((s, f) => { b.forEach((k, j) => { const Q = s.Q[k] || F[0].Q[k], l = Math.hypot(...Q) || 1; for (let c = 0; c < 4; c++) q[(f * b.length + j) * 4 + c] = Math.round(Q[c] / l * 32767); }); pb.forEach((k, j) => { const P = s.P[k] || F[0].P[k]; for (let c = 0; c < 3; c++) p[(f * pb.length + j) * 3 + c] = P[c]; }); });
  const still = keys.filter(k => !b.includes(k)).map(k => [k, pb.includes(k) ? null : F[0].P[k] || null, F[0].Q[k]]);
  for (const k of Object.keys(F[0].P)) if (!keys.includes(k) && !pb.includes(k)) still.push([k, F[0].P[k], null]);
  return { n, still, b, q: pack(q), pb, p: pack(p) };
}
/** A one-bone thing's path (a camera, a car, a phone): every picture's [x, y, z, qx, qy, qz, qw]. */
function track(A, name, bone = null) {
  const r = clipRes(A, name); if (!r) return null; const d = fragOf(A.b, A.E, r.frags[0]), D = fragOf(A.b, A.E, r.frags[1]), n = Math.max(1, Math.round(clipTime(d) * 30) + 1), o = [];
  for (let f = 0; f < n; f++) { const s = stance(d, D, f || 0.001), k = bone && s.P[bone] ? bone : Object.keys(s.P)[0]; o.push([...(s.P[k] || [0, 0, 0]), ...(s.Q[k] || [0, 0, 0, 1])].map(v => Math.round(v * 1e5) / 1e5)); }
  return o;
}

/**
 * A parc fermé scene (nn: '01' or '02'), everything but the teams' own pictures (parcKit): { models, tex, people, things,
 * cams, cars, floor, bin }. people: [{ id, kind ('crew' | 'crewf' | 'marshal' | 'scrutineer' | 'media'), side ('1st' | '2nd' |
 * '' for any team, or none), wear: model keys, moves }]; things: phones, the cameraman's camera, the cones, the cars coming
 * in, each { model | car, path }.
 */
function parcScene(game, nn = '01') {
  const at = opener(game), { pack, done } = packer(), J = { models: {}, tex: {}, mats: {}, people: [], things: [], cams: {}, cars: {} };
  const main = at(SCENE(nn)), set = at(SRC.set), all = () => Object.keys(SRC).map(k => at(SRC[k]));
  const M = { ...macros(main), ...macros(set) };
  const want = (key, lod) => { // a model, once (its level of detail: the people up close have the finest)
    const k = lod ? `${key}@${lod}` : key; if (J.models[k]) return k; let src, tail, parts;
    const h = /^(f?)(head|hair|hp)(\d+)$/.exec(key);
    if (h) { src = h[1] ? 'fheads' : 'heads'; const who = `${h[1] ? 'female' : 'male'}_${h[3]}`; tail = h[2] === 'head' ? `${who}_rig_head_morph_v2` : h[2] === 'hair' ? `kitpart_hair/${who}_hair` : `kitpart_headwear/${who}_headphones_02`; parts = h[2] === 'head' ? ['head', 'head_cutscene', 'eyes', 'mouth', 'lashes'] : h[2] === 'hp' ? [] : null; }
    else [src, tail, parts] = MODELS[key];
    const A = at(SRC[src]); J.models[k] = model(A, tail, parts, lod || 0, pack); J.models[k].src = src;
    // which picture each part wears (the team kit's are the team's, filled in by parcKit: kit:<slot>)
    const B = binds(A, tail), mt = {}; for (const p of J.models[k].parts) { if (h && p.name === 'head') B.head = B.head_cutscene; const id = B[p.name]; if (!id) continue; if (/team_livery\/teamname\//.test(id)) { mt[p.name] = { kit: p.name.replace(/^livery_/, '') }; continue; } const t = matTex(all(), id); if (t) mt[p.name] = t; }
    J.mats[k] = mt; return k;
  };
  // the people, dressed as the game's macros say (what can vary is picked from the actor's name, so it's the same each time)
  const scenes = [[main, `podium2022_celebrate_parcferme_${nn}.sequence`, true], [set, 'podium_parcferme_background.sequence', false]];
  for (const [A, seq, near] of scenes) for (const [id, clip] of cast(A, seq)) {
    const mac = M[id] || '', lod = near ? 0 : 1, r = hash(id), pick = (L, s = 0) => L[(r >>> s) % L.length];
    let kind = /^CREWF/.test(mac) ? 'crewf' : /^CREW/.test(mac) ? 'crew' : /^MARSHAL/.test(mac) ? 'marshal' : /^SCRUTINEER/.test(mac) ? 'scrutineer' : /^CAMERAMAN/.test(mac) ? 'media' : null;
    if (!kind) {
      const L = clip.toLowerCase();
      if (/cam0\d$/.test(L) && /camera\d$/.test(id)) J.cams[id.replace(/^.*camera/, 'cam0')] = track(A, clip);
      else if (/(1st|2nd|3rd)car$/.test(L)) J.cars[L.match(/(1st|2nd|3rd)car$/)[1]] = track(A, clip, 'F1Car_AnimBone')[0];
      else if (/_car0\d$/.test(L)) J.things.push({ car: +L.slice(-1), path: track(A, clip, 'F1Car_AnimBone') });
      else if (/(_p|_phone)$/.test(L)) J.things.push({ model: want('phone'), path: track(A, clip) });
      else if (/film_camera$/.test(L)) J.things.push({ model: want('camera'), path: track(A, clip) });
      else if (/_cone$/.test(L)) J.things.push({ model: want('cone'), path: track(A, clip).slice(0, 1) });
      continue;
    }
    const side = /1st/i.test(id + clip) && /crew/i.test(id) && !/crowd/i.test(id) ? '1st' : /2nd/i.test(id + clip) && /crew/i.test(id) && !/crowd/i.test(id) ? '2nd' : kind.startsWith('crew') ? '' : null;
    const f = kind === 'crewf', face = f ? pick(WOMEN) : pick(MEN, 3), wear = [want(f ? 'farm' : 'arm', lod)];
    if (kind.startsWith('crew')) wear.push(want(f ? 'fkit' : 'kit', lod)); else wear.push(want(pick(TOPS, 7), lod), want(pick(LEGS, 11), lod), want(pick(SHOES, 13), lod), want(kind, lod));
    wear.push(want(`${f ? 'f' : ''}head${face}`, lod), want(`${f ? 'f' : ''}hair${face}`, lod));
    if (kind === 'crew' && !/NO_HEADPHONES/.test(mac)) wear.push(want(`hp${face}`), want('phones', lod)); // (the headphones sit on bones fitted to this face)
    const mv = moves(A, clip, pack); if (!mv) continue;
    J.people.push({ id, clip, kind, side, wear, near, moves: mv });
  }
  // the floor, its railings and the boards
  J.floor = want('floor');
  // the P1-P3 boards: the same shape three times, each showing its number from its own strip of one picture (the 1 on the left, then the 2, then the 3): each in front of its car
  { const F = J.models[J.floor], node = (nm) => F.bones.findIndex(b => b.n === nm), st = F.parts.filter(p => /^standee_/.test(F.bones[p.node]?.n || '')).sort((p, q) => p.umax - q.umax); st.forEach((p, i) => { const k = node('standee_parcfermeplace_' + 'abc'[i]); if (k >= 0) p.node = k; }); }
  // the pictures: each once, the faces and the clothes of the people up close sharper
  const sharp = new Set(J.people.filter(p => p.near).flatMap(p => p.wear));
  for (const [k, mt] of Object.entries(J.mats)) for (const t of Object.values(mt)) for (const x of [t.d, t.a]) if (x && !J.tex[x]) J.tex[x] = texture(game, all(), x, /floor/.test(k) ? 2048 : sharp.has(k) ? 1024 : 512, pack);
  J.n = Math.max(...Object.values(J.cams).map(c => c.length)); J.bin = done(); return J;
}

/** A team's kit pictures (team: Pitwall's team name, or null for the plain kit, to be painted): { own, tex: { shirt, trousers, trainers, headphones } }. */
function parcKit(game, year, team) {
  const at = opener(game), A = at(LIVERY(year)), { pack, done } = packer(), y = year >= 2026 ? 2026 : year === 2025 ? 2025 : 2024, J = { tex: {} };
  for (const who of [team && `${y}-${team}`, 'noyear-custom-myteam'].filter(Boolean)) {
    for (const k of ['shirt', 'trousers', 'trainers', 'headphones']) { const t = texture(game, [A], `${who}_racecrew_${k}_d`, 1024, pack); if (t) J.tex[k] = t; }
    if (J.tex.shirt) { J.own = who !== 'noyear-custom-myteam'; break; }
  }
  J.bin = done(); return J;
}

module.exports = { parcScene, parcKit };
