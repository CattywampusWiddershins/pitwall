/*
  Pitwall — a track from F1 25, for the 3D replay. Everything is read from the game on this PC each
  time (a second or three) and never saved, trimmed to what a replay needs: the ground and the barriers between one side's barrier and the
  other's, with the pit lane. Past the barriers there's nothing: no stands, buildings, trees or fields.

  How the edge is found: the game's own driving gates (its AI's line round the lap, with the width of the road at each)
  give the road. From every two metres of it, a ray goes out to each side until it meets a barrier, drawn from above on
  a grid. What the rays cover is the track; a gap in the barriers is bridged from its neighbours. The result is a mask
  seen from above, which the ground is cut to here and, to the pixel, when it's drawn (src/app/14b-replay-3d.js).
*/
const path = require('path');
const fs = require('fs');
const { Worker, isMainThread, parentPort } = require('worker_threads');
const { readErp, fragOf, lz4Block, half2float } = require('./helmet-editor').lib;
const SW = require('./swofty'); // (add-ons installed with the SWOFTY launcher: older seasons' helmets and suits)

const TRACKS = '2025_asset_groups/environment_package/tracks';
// Pitwall's circuits in the game's folders; a track added with SWOFTY is looked for by its name
const FOLDER = { aus: 'melbourne', chn: 'shanghai', jpn: 'suzuka', bhr: 'bahrain', sau: 'jeddah', mia: 'miami', emi: 'imola', mon: 'monaco', esp: 'catalunya', can: 'montreal', aut: 'austria', gbr: 'silverstone', bel: 'spa_francorchamps', hun: 'hungaroring', ned: 'zandvoort', ita: 'monza', aze: 'baku', sgp: 'singapore', usa: 'texas', mex: 'mexico', bra: 'brazil', lvg: 'las_vegas', qat: 'losail', abu: 'abu_dhabi', mad: 'madrid', por: 'portimao', tur: 'istanbul_park' };
const FMT = { 52: 'bc1', 54: 'bc1', 57: 'bc3', 60: 'bc4', 61: 'bc4', 69: 'bc7', 70: 'bc7' };
const BARRIER = /barr|fence|armco|tyre|tecpro|wall|guardrail|railguard|bollard|concrete|conc_|hoarding|balustrade|pit_railing/i;
// barriers for keeping people out or off the view: they can be the edge, but they aren't drawn
const UNSEEN = /spectator|privacy|perimeter|balustrade|security|barb|sports|crowd|construction|ornate|_resi|cover|wheel|trestle|stair|building|garage/i;
const EXTRA = /core_marker_safety|sponsor_brake|pit_platform/i;
// tracks made by modders can have their road, kerbs and grass as objects instead of terrain
const LAID = /roaddry|visroad|vis_tar|kerb|painted_line|_1?grass_\d|embankment|_gravel_|_sand_\d|rumble|runoff/i;

/** The game's folder for a circuit: the known ones, else one whose name is in the circuit's (one added with SWOFTY). */
// tracks a SWOFTY add-on brings that aren't in the game (Kyalami, Portimao and so on): each add-on keeps its track as one
// archive in its own folder, with a manifest naming the track's code and the file
function modTracks() {
  const root = path.join(process.env.LOCALAPPDATA || '', 'Swofty', 'addons'), out = []; let all = []; try { all = fs.readdirSync(root); } catch { return out; }
  for (const a of all) { try { const d = path.join(root, a, 'track'), m = JSON.parse(fs.readFileSync(path.join(d, 'manifest.json'), 'utf8')); const code = String(m.track_code || '').toLowerCase(), erp = path.basename(String(m.erp || '')); if (/^\w{3,}$/.test(code) && /\.erp$/i.test(erp) && fs.existsSync(path.join(d, erp))) out.push({ code, file: path.join(d, erp) }); } catch { /* not a track */ } }
  return out;
}
const modFile = (want) => modTracks().find(t => t.code === want)?.file || null;
function folderOf(game, id, name) {
  if (FOLDER[id]) return FOLDER[id]; const n = `${id} ${name || ''}`.normalize('NFD').toLowerCase().replace(/[^a-z]+/g, '_');
  for (const root of ['swofty-cache/overlay/' + TRACKS, TRACKS]) { let all = []; try { all = fs.readdirSync(path.join(game, root)); } catch { /* none */ } const f = all.find(d => /^\w{4,}$/.test(d) && !/_reverse$/.test(d) && (n.includes(d) || n.includes(d.split('_')[0]) && d.split('_')[0].length > 5)); if (f) return f; }
  const m = modTracks().find(t => n.includes(t.code) || n.includes(t.code.split('_')[0]) && t.code.split('_')[0].length > 5); if (m) return m.code;
  return null;
}
// ---- archives
function opener(game, id, name, wide = false) {
  const at = [path.join(game, TRACKS), path.join(game, 'swofty-cache/overlay', TRACKS)]; const want = folderOf(game, id, name);
  const A = []; const add = (f) => { try { const b = fs.readFileSync(f); const E = readErp(b); A.push({ b, E, m: new Map(E.res.map(r => [r.id + '|' + r.type, r])) }); } catch { /* not there */ } };
  for (const root of at) { const d = path.join(root, want); if (!fs.existsSync(d)) continue; add(path.join(d, 'wep', want + '_common.erp')); add(path.join(d, want + '_common.erp')); if (!A.length) add(path.join(d, want + '.erp')); if (A.length) break; }
  if (!A.length) { const m = modFile(want); if (m) add(m); }
  if (!A.length) return null;
  // with the scenery: the series' own file too, for its garages (their insides, each team's walls and doors, the stands on the pit wall); only its garage layers are read from it
  if (wide) for (const root of at) { const d = path.join(root, want, 'wep'); const f = ['_f1_26', '_f1'].map(x => path.join(d, want + x + '.erp')).find(x => fs.existsSync(x)); if (!f) continue; const n = A.length; add(f); if (A.length > n) A[n].series = true; break; }
  return { get: (k, type) => { for (const a of A) { const r = a.m.get(k + '|' + type); if (r) return { A: a, r }; } return null; }, all: (type) => A.flatMap(a => a.E.res.filter(r => r.type === type && (!a.series || type !== 'WOInstances' || /objects_garages/.test(r.id))).map(r => ({ A: a, r }))), fr: (h, i) => fragOf(h.A.b, h.A.E, h.r.frags[i]) };
}
/** Where a track's files are, and when they last changed: null if the game doesn't have it. */
function trackFile(game, id, name) {
  const want = folderOf(game, id, name); if (!want) return null;
  for (const root of [TRACKS, 'swofty-cache/overlay/' + TRACKS]) for (const f of [`${want}/wep/${want}_common.erp`, `${want}/${want}.erp`]) { try { const s = fs.statSync(path.join(game, root, f)); return { want, stamp: `${s.size}-${Math.round(s.mtimeMs)}` }; } catch { /* next */ } }
  const m = modFile(want); if (m) { const s = fs.statSync(m); return { want, stamp: `${s.size}-${Math.round(s.mtimeMs)}` }; }
  return null;
}
/** A layer: the objects placed on the track, as plain objects. */
function layer(d) {
  const u = (o) => d.readUInt32LE(o); let sb = -1; const v = u(12) & 0x7fffffff, vbs = [];
  for (let i = 0; i < u(v + 4); i++) { const o = u(v + 8 + i * 4) & 0x7fffffff, t = d.toString('latin1', o, o + 4); if (t === '!sbi') sb = o + 8; if (t === '!vbi') vbs.push({ t: d.toString('latin1', o + 4, o + 8), w: u(o + 12), o: o + 16 }); }
  const str = (x) => d.toString('latin1', sb + x + 1, d.indexOf(0, sb + x + 1));
  const val = (x) => {
    if (x & 0x80000000) { const o = x & 0x7fffffff, t = d.toString('latin1', o, o + 4), n = u(o + 4) & 0xffffff; if (t === '!ili') return Array.from({ length: n }, (_, i) => val(u(o + 8 + i * 4))); if (t === '!idi') { const r = {}; for (let i = 0; i < n; i++) r[str(u(o + 8 + i * 12))] = val(u(o + 12 + i * 12)); return r; } return null; }
    const b = x >>> 24; if (!b) return str(x); const B = vbs[b - 1]; if (!B) return null; const q = B.o + (x & 0xffffff) * B.w; return /^(vec|quat|mat|fp|rgb)/.test(B.t) ? Array.from({ length: B.w / 4 }, (_, k) => d.readFloatLE(q + k * 4)) : null;
  };
  return val(u(8));
}

function build(game, id, name, wide) {
  const G = opener(game, id, name, wide); if (!G) throw new Error('F1 25 has no such track here'); const { get, all, fr } = G;
  const bins = []; let off = 0; const pack = (B) => { if (!Buffer.isBuffer(B)) B = Buffer.from(B.buffer, B.byteOffset, B.byteLength); const a = off; bins.push(B); off += B.length; const p = (4 - off % 4) % 4; if (p) { bins.push(Buffer.alloc(p)); off += p; } return [a, B.length]; };
  const J = { mats: {}, tex: {}, inst: [], ground: [], road: [], pit: [] };

  // ---- the gates: the racing line's place, the way across (to the right), and how far the road goes either side
  const sp = all('AISplineData')[0]; if (!sp) throw new Error('This track has no driving line'); const st = fr(sp, 0).toString('latin1').replace(/[^\x20-\x7e]+/g, '·'); const gates = [];
  for (const g of st.split('·gate·id·').slice(1)) {
    const m = g.match(/position·x·([-\d.e+]+)·y·([-\d.e+]+)·z·([-\d.e+]+).*?normal·x·([-\d.e+]+)·y·([-\d.e+]+)·z·([-\d.e+]+)/); if (!m) continue;
    const w = {}; for (const q of g.matchAll(/type·(\w+)·length·([-\d.e+]+)/g)) w[q[1]] = +q[2]; const v = m.slice(1).map(Number), l = Math.hypot(v[3], v[5]) || 1;
    gates.push([v[0], v[1], v[2], v[3] / l, v[4] / l, v[5] / l, w.left_track_limit ?? -6, w.right_track_limit ?? 6]);
  }
  const routes = [...st.slice(st.lastIndexOf('·routes·')).matchAll(/type·(\w+)·from_link·(\d+)·to_link·(\d+)/g)].map(m => ({ t: m[1], a: +m[2], b: +m[3] }));
  const main = routes.find(r => r.t === 'track') || { a: 0, b: gates.length - 1 }; J.road = gates.slice(main.a, main.b + 1); J.pit = routes.filter(r => r.t === 'pit').map(r => gates.slice(r.a, r.b + 1));
  // ---- where DRS and straight mode may be used, as the game has them: shares of the lap [from, to]. det: the DRS detection
  // points; x: straight mode, xp: in the wet (the front wing alone, and not everywhere); ot: where Overtake is earned
  try {
    const tm = all('TM')[0]; if (tm) {
      const Z = { drs: [], det: [], x: [], xp: [], ot: null }; for (const e of fr(tm, 0).toString('latin1').split('MarkupElement\0').slice(1)) {
        const m = /^Name\0([^\0]+)\0Start\0([\d.]+)\0End\0([\d.]+)\0SplineName\0maintrack\0/.exec(e.slice(e.indexOf('Name\0'))); if (!m) continue; const [, n, a, b] = m, z = [+a, +b];
        if (/^drs_activation/.test(n)) Z.drs.push(z); else if (/^drs_detection/.test(n)) Z.det.push(z[0]); else if (/^x_mode_\d+$/.test(n)) Z.x.push(z); else if (/^x_mode_\d+_partial$/.test(n)) Z.xp.push(z); else if (/^ers_over\w*_detection/.test(n)) Z.ot = z[0];
      } J.wings = Z;
    }
  } catch { /* none: the wings are only known where they were recorded */ }
  // ---- the grid boxes, in order: [x, y, z, dx, dz] (dx, dz: the way the car faces)
  const grid = []; for (const h of all('WOInstances')) { if (!/vehicles\.layer$/.test(h.r.id)) continue; let R; try { R = layer(fr(h, 0)); } catch { continue; } for (const I of R?.instances || []) { const m = /GridSlot(\d+)$/.exec(I.name || I.uniqueid || ''), T = I.overrides?.WorldObject?.transform; if (m && T?.length === 16) grid[+m[1] - 1] = [T[12], T[13], T[14], T[8], T[10]]; } }
  if (grid.length && !grid.includes(undefined)) J.grid = grid;
  // the pit boxes, where the cars stop: [x, y, z, dx, dz]
  const boxes = []; for (const h of all('WOInstances')) { if (!/vehicles\.layer$/.test(h.r.id)) continue; let R; try { R = layer(fr(h, 0)); } catch { continue; } for (const I of R?.instances || []) { const T = I.overrides?.WorldObject?.transform; if (/PitBox\d+$/.test(I.name || '') && T?.length === 16) boxes.push([T[12], T[13], T[14], T[8], T[10]]); } } if (boxes.length) J.boxes = boxes;
  // where the parc fermé is put after the race (its scene's own place, as a matrix)
  for (const h of all('WOInstances')) { if (!/cutsceneplacement.layer$/.test(h.r.id)) continue; let R; try { R = layer(fr(h, 0)); } catch { continue; } const I = (R?.instances || []).find(x => x.template === 'CutscenePlacementParcFerme'), T = I?.overrides?.WorldObject?.transform; if (T?.length === 16) { J.parc = T; break; } }
  /** A route a step at a time, the gates joined by a smooth curve. */
  const along = (R, closed, step = 2) => {
    const out = [], n = R.length; const at = (i) => closed ? R[(i + n) % n] : R[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; const len = Math.hypot(c[0] - b[0], c[2] - b[2]), k = Math.max(1, Math.round(len / step)); if (len > 400) continue;
      for (let j = 0; j < k; j++) { const u = j / k; const q = b.map((v, x) => x < 3 ? 0.5 * (2 * v + (c[x] - a[x]) * u + (2 * a[x] - 5 * v + 4 * c[x] - d[x]) * u * u + (3 * v - a[x] - 3 * c[x] + d[x]) * u * u * u) : v + (c[x] - v) * u); const l = Math.hypot(q[3], q[5]) || 1; q[3] /= l; q[5] /= l; out.push(q); } }
    return out;
  };
  const lap = along(J.road, true), pits = J.pit.map(p => along(p, false));

  // ---- the grid, from above
  const all3 = [lap, ...pits].flat(); const PAD = 170; const x0 = Math.min(...all3.map(p => p[0])) - PAD, z0 = Math.min(...all3.map(p => p[2])) - PAD, W0 = Math.max(...all3.map(p => p[0])) + PAD - x0, H0 = Math.max(...all3.map(p => p[2])) + PAD - z0;
  const cell = Math.max(0.5, Math.max(W0, H0) / 4096), W = Math.ceil(W0 / cell), H = Math.ceil(H0 / cell); const solid = new Uint8Array(W * H), mask = new Uint8Array(W * H);
  // how high the road is nearby, so a bridge's barriers don't close the road under it
  const C = 24, hw = Math.ceil(W0 / C), hh = Math.ceil(H0 / C), near = new Map(); for (const p of all3) { const i = Math.floor((p[0] - x0) / C), j = Math.floor((p[2] - z0) / C); for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const k = (j + b) * hw + i + a; if (i + a < 0 || i + a >= hw || j + b < 0 || j + b >= hh) continue; let s = near.get(k); if (!s) near.set(k, s = []); if (!s.length || Math.abs(s[s.length - 1] - p[1]) > 0.5) s.push(p[1]); } }
  const roads = (x, z) => near.get(Math.floor((z - z0) / C) * hw + Math.floor((x - x0) / C));

  // ---- the objects
  const cache = {}; const low = (id1) => lod(id1, [2, 1, 0]), full = (id1) => lod(id1, [1, 0, 2]);
  function lod(model, order) { const base = model.split('?')[0]; for (const l of order) { const h = get(`${base}?lod=${l}&mesh`, 'GfxMeshRes'); if (h) return { h, base }; } return null; }
  function mesh(q, bare) {
    if (!q) return null; const key = q.h.r.id + (bare ? '|b' : ''); if (cache[key] !== undefined) return cache[key]; cache[key] = null;
    const m = fr(q.h, 0), n = m.readUInt32LE(0), t = m.toString('latin1'), list = t.match(/eaid:\/\/[^\0]+/g) || [], ih = get(list.find(x => /&ib=0$/.test(x)), 'GfxBufferRes'); if (!ih) return null;
    const nb = t.indexOf('&ib=0\0') + 6, ib = fr(ih, 1), i4 = fr(ih, 0).readUInt32LE(4) === 4, parts = [], vbs = {}; const vb = (k) => vbs[k] ||= (() => { const g = get(list[k], 'GfxBufferRes'); return g && { st: fr(g, 0).readUInt32LE(4), d: fr(g, 1) }; })();
    for (let k = 0; k < n; k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12), nm = t.slice(s, t.indexOf('\0', s)), P = vb(u(14)), N = vb(u(15)), U = u(0) > 3 ? vb(u(17)) : null; if (!P || P.st !== 12) continue;
      const map = new Map(), cnt = u(4), idx = new Uint32Array(cnt), pos = [], nor = [], uv = []; const hf = (b, v, c) => b && v * b.st + c * 2 + 2 <= b.d.length ? half2float(b.d.readUInt16LE(v * b.st + c * 2)) : 0;
      for (let i = 0; i < cnt; i++) { const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); if (!bare) { nor.push(hf(N, v, 0), hf(N, v, 1), hf(N, v, 2)); uv.push(hf(U, v, 0), hf(U, v, 1)); } } idx[i] = j; }
      parts.push({ nm, pos, nor, uv, idx });
    }
    return cache[key] = parts;
  }
  const placed = {}, laid = [];
  for (const L of all('WOInstances')) {
    if (/cutscene|podium|firework|crowd|speedtree|decal|vfx|lightprobe|animatedchar/.test(L.r.id)) continue; let R; try { R = layer(fr(L, 0)); } catch { continue; }
    for (const I of R?.instances || []) { if (!/RenderModel/.test(I.template)) continue; const md = I.overrides?.Model?.model; if (typeof md !== 'string') continue; const f = md.split('?')[0].split('/').slice(-2).join('/'); const T = I.overrides.WorldObject?.transform || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      if (LAID.test(f) && !/spt_|wet|rubber/.test(f)) { laid.push({ md, mb: I.overrides.Model['mat binding'] || '', T }); continue; } if (!(BARRIER.test(f) || EXTRA.test(f))) continue; (placed[md + '|' + (I.overrides.Model['mat binding'] || '')] ||= []).push(T); }
  }
  const spot = (T, x, y, z) => [T[0] * x + T[4] * y + T[8] * z + T[12], T[1] * x + T[5] * y + T[9] * z + T[13], T[2] * x + T[6] * y + T[10] * z + T[14]];
  // each barrier's outline on the grid: every edge of its simplest shape
  for (const [k, Ts] of Object.entries(placed)) {
    const f = k.split('|')[0].split('?')[0].split('/').slice(-2).join('/'); if (EXTRA.test(f)) continue; const g = mesh(low(k.split('|')[0]), true); if (!g) continue;
    for (const T of Ts) for (const p of g) {
      const n = p.pos.length / 3, X = new Float32Array(n), Z = new Float32Array(n), ok = new Uint8Array(n); for (let i = 0; i < n; i++) { const q = spot(T, p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); X[i] = (q[0] - x0) / cell; Z[i] = (q[2] - z0) / cell; const y = roads(q[0], q[2]); ok[i] = y && y.some(v => q[1] > v - 4 && q[1] < v + 3.5) ? 1 : 0; }
      for (let i = 0; i < p.idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = p.idx[i + e], b = p.idx[i + (e + 1) % 3]; if (a > b && e < 2 || !ok[a] || !ok[b]) continue; const s = Math.max(1, Math.ceil(Math.max(Math.abs(X[b] - X[a]), Math.abs(Z[b] - Z[a])))); if (s > 200) continue; for (let j = 0; j <= s; j++) { const x = X[a] + (X[b] - X[a]) * j / s | 0, z = Z[a] + (Z[b] - Z[a]) * j / s | 0; if (x >= 0 && z >= 0 && x < W && z < H) solid[z * W + x] = 1; } }
    }
  }

  // ---- the rays, and the mask they cover
  const stats = { found: 0, rays: 0 };
  function cover(L, closed, far, spare) {
    const n = L.length; if (n < 2) return; const step = cell * 0.9; const lim = [6, 7];
    for (const side of [0, 1]) {
      const sg = side ? 1 : -1; const D = L.map(p => { const from = Math.abs(side ? Math.max(1, p[lim[1]]) : Math.min(-1, p[lim[0]])); stats.rays++; for (let d = Math.max(1, from - 0.6); d < from + far; d += step) { const x = (p[0] + p[3] * sg * d - x0) / cell | 0, z = (p[2] + p[5] * sg * d - z0) / cell | 0; if (x < 1 || z < 1 || x >= W - 1 || z >= H - 1) break; if (solid[z * W + x]) { stats.found++; return d + 0.5; } } return Infinity; });
      // a gap in the barriers: no further out than what's 14 m either side of it; then, where there are none at all, a strip
      const w = 7, pick = (A, i, f) => { let v = A[i]; for (let k = -w; k <= w; k++) { const j = closed ? (i + k + n) % n : Math.max(0, Math.min(n - 1, i + k)); v = f(v, A[j]); } return v; };
      const lo = D.map((_, i) => pick(D, i, Math.min)), O = lo.map((_, i) => pick(lo, i, Math.max)); const E = O.map((v, i) => { const base = Math.abs(side ? L[i][lim[1]] : L[i][lim[0]]); return Number.isFinite(v) ? Math.max(base + 0.3, v) : base + spare; });
      for (let i = 0; i < (closed ? n : n - 1); i++) { const a = L[i], b = L[(i + 1) % n], da = E[i] * sg, db = E[(i + 1) % n] * sg; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 30) continue;
        quad([a[0], a[2]], [b[0], b[2]], [b[0] + b[3] * db, b[2] + b[5] * db], [a[0] + a[3] * da, a[2] + a[5] * da]); }
    }
  }
  function tri(a, b, c) { const x1 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x2 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y1 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y2 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (!s) return; const g = Math.sign(s);
    const e = (p, q, x, y) => ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) * g >= -0.75 * Math.hypot(q[0] - p[0], q[1] - p[1]); for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) if (e(a, b, x + 0.5, y + 0.5) && e(b, c, x + 0.5, y + 0.5) && e(c, a, x + 0.5, y + 0.5)) mask[y * W + x] = 255; }
  const quad = (...q) => { const [a, b, c, d] = q.map(p => [(p[0] - x0) / cell, (p[1] - z0) / cell]); tri(a, b, c); tri(a, c, d); };
  cover(lap, true, 130, 9); for (const p of pits) cover(p, false, 14, 7);
  // softened a little, so the edge isn't steps
  const soft = blur(mask, W, H, Math.max(1, Math.round(1 / cell)));
  // a running count, to ask quickly whether anything of a square is track
  const sum = new Uint32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += soft[y * W + x] > 8 ? 1 : 0; sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + r; } }
  const any = (ax, az, bx, bz, pad = 0) => { const a = Math.max(0, Math.min(W, Math.floor((ax - pad - x0) / cell))), b = Math.max(0, Math.min(W, Math.ceil((bx + pad - x0) / cell))), c = Math.max(0, Math.min(H, Math.floor((az - pad - z0) / cell))), d = Math.max(0, Math.min(H, Math.ceil((bz + pad - z0) / cell))); if (b <= a || d <= c) return 0; return sum[d * (W + 1) + b] - sum[c * (W + 1) + b] - sum[d * (W + 1) + a] + sum[c * (W + 1) + a]; };
  J.mask = { x: x0, z: z0, cell, w: W, h: H, d: pack(Buffer.from(soft.buffer)) };

  // ---- textures and materials
  function tex(tid, most) {
    if (J.tex[tid] !== undefined) return; J.tex[tid] = null; const h = get(tid + '.image', 'GfxSurfaceRes'); if (!h) return; const d = fr(h, 0), fmt = FMT[d.readUInt32LE(8)]; if (!fmt) return;
    const w0 = d.readUInt32LE(12), h0 = d.readUInt32LE(16), size = (w, q) => Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(q / 4)) * (fmt === 'bc1' || fmt === 'bc4' ? 8 : 16); const lv = []; let top = [w0, h0];
    // the bigger sizes are in a file of their own next to the archive; the smaller ones follow them from here
    if (h.r.frags[2] && Math.max(w0, h0) < most) try { const meta = fr(h, 2), m0 = 1 + meta[0], n = meta[m0 + 1], mm = fs.readFileSync(path.join(game, meta.toString('latin1', 1, m0))); for (let k = 0; k < n; k++) { const w = w0 << (n - k), q = h0 << (n - k); if (Math.max(w, q) > most) continue; const e = m0 + 6 + 26 * k, of = Number(meta.readBigUInt64LE(e + 1)), pk = Number(meta.readBigUInt64LE(e + 9)), sz = Number(meta.readBigUInt64LE(e + 17)); if (sz !== size(w, q)) { lv.length = 0; break; } const raw = mm.subarray(of, of + pk); if (!lv.length) top = [w, q]; lv.push(pk === sz ? raw : lz4Block(raw, 0, sz)[0]); } } catch { lv.length = 0; }
    if (!lv.length) top = [w0, h0]; const small = fr(h, 1); let so = 0; for (let w = w0, q = h0; ; w = Math.max(1, w >> 1), q = Math.max(1, q >> 1)) { const s = size(w, q); if (so + s > small.length) break; if (Math.max(w, q) <= most || !lv.length) { if (lv.length && Math.max(...top) > most * 2) lv.length = 0; if (!lv.length) top = [w, q]; lv.push(small.subarray(so, so + s)); } so += s; if (w === 1 && q === 1) break; }
    J.tex[tid] = { fmt, w: top[0], h: top[1], lv: lv.map(b => pack(Buffer.from(b))) };
  }
  function vals(d) {
    const t = d.toString('latin1'), n0 = t.search(/me_[a-zA-Z]/), names = []; if (n0 < 0) return {}; for (let o = n0; t.startsWith('me_', o);) { const e = t.indexOf('\0', o); names.push([t.slice(o, e), o - n0]); o = e + 1; }
    const n = names.length; let R = -1; for (let a = 0; a + 36 * n < d.length; a++) if ([0, 1, 2, n - 1].every(i => names[i] && d.readUInt32LE(a + 36 * i) === names[i][1])) { R = a; break; } if (R < 0) return {};
    const V = R + 36 * n, o = {}; names.forEach(([k], i) => { const sz = d.readUInt32LE(R + i * 36 + 16), c = V + d.readUInt32LE(R + i * 36 + 28); if (c + sz > d.length) return; if (sz >= 12) o[k] = [0, 1, 2].map(q => d.readFloatLE(c + q * 4)); else if (sz === 4) { const f = d.readFloatLE(c); o[k] = f !== 0 && Math.abs(f) < 1e-30 ? d.readUInt32LE(c) : f; } }); return o;
  }
  function mat(mid, most) {
    if (J.mats[mid] !== undefined) return; const h = get(mid, 'GfxMaterialRes'); if (!h) { J.mats[mid] = null; return; } const d = fr(h, 0), t = d.toString('latin1'), fx = (t.match(/shader_package\/([^\0]+)/) || [])[1] || '', tx = [...new Set(t.match(/eaid:\/\/[^\0]+\.tif/g) || [])];
    let map = tx.find(x => /_(d|da|dh|pd|b|bm|dm|ds)\.tif$/.test(x)) || tx.find(x => !/_(n|s|m|inf|e)\.tif$/.test(x));
    if (/rumble|kerb|kurb|curb|sausage/.test(mid.split('/').pop())) map = tx.find(x => /rumble|kerb|kurb|curb|sausage/.test(x) && !/_(n|s|m|e|inf)\.tif$/.test(x)) || map;
    if (/4way/.test(fx)) { const g = tx.filter(x => !/_(n|s|m|inf|e|bm|ns|h)\.tif$/.test(x)), gr = /gravel|sand/.test(mid) ? /gr?avel/ : /grass/; map = g.find(x => gr.test(x) && /_dh?\.tif$/.test(x)) || g.find(x => /_dh\.tif$/.test(x)) || g[0]; }
    const v = vals(d), keep = {}; for (const k in v) if (/tint|colour|color|wsm|scale|tile|tiling/i.test(k)) keep[k] = v[k]; J.mats[mid] = { fx, map: map || null, v: keep }; if (map) tex(map, most);
    if (wide && /4way/.test(fx)) { const bm = tx.find(x => /_bm\.tif$/.test(x)), four = (t.match(/eaid:\/\/[^\0]+\.tif/g) || []).filter(x => /_dh?\.tif$/.test(x)).slice(0, 4); if (bm && four.length === 4) { tex(bm, 2048); four.forEach(x => tex(x, 1024)); J.mats[mid].four = { bm, maps: four, sc: [1, 2, 3, 4].map(i => v['me_layer' + i + '_wsm'] ? (v['me_layer' + i + '_wsm_scale'] || 0.03) * (v['me_layer' + i + '_uscale'] || 1) : 0.1), tint: [1, 2, 3, 4].map(i => v['me_layer' + i + '_tint'] || [1, 1, 1]), v: [v.me_blend_wsm, v.me_blend_wsm_scale] }; } }
  }

  const binds = {}; const bind = (b) => binds[b] ||= (() => { const h = get(b, 'GfxMatBindRes'); if (!h) return {}; const d = fr(h, 0), t = d.toString('latin1'), i0 = t.indexOf('eaid://'); return { mats: t.slice(i0).split('\0').filter(Boolean), names: t.slice(0, i0).split('\0').filter(x => /^[\w .-]+$/.test(x)).slice(-d.readUInt32LE(0)) }; })();
  const matOf = (B, nm) => { const i = B.names ? B.names.indexOf(nm) : -1; return B.mats?.[i >= 0 ? i : 0] || null; };
  // ---- the ground, cut to the mask
  const floor = []; // what's driven on, for how high the road is
  const lay = (id1, pos, nor, uv, idx) => { J.ground.push({ mat: id1, pos: pack(new Float32Array(pos)), nor: pack(new Float32Array(nor)), uv: pack(new Float32Array(uv)), idx: pack(new Uint32Array(idx)) }); floor.push({ pos, idx }); mat(id1, 1024); };
  const spare = []; // the kerbs as the tyres feel them: drawn (as plain concrete) only on a mod's track with no kerbs of its own
  for (const h of all('TerrainRes')) {
    const d = fr(h, 0), u = (o) => d.readUInt32LE(o), [nN, nM, nB] = [0, 4, 8].map(u), bo = 16 + nN * 64, mo = bo + nB * 16, so = mo + nB * 4, txt = d.toString('latin1'), i0 = txt.indexOf('eaid://'), ids = txt.slice(i0).split('\0').filter(Boolean), mats = Array.from({ length: nM }, (_, k) => { const o = i0 + u(i0 - (nM - k) * 4); return txt.slice(o, txt.indexOf('\0', o)); }); if (!mats.length) continue; // (each material's name by its place in the table before the names: two can share one) 

    const ih = get(ids[0], 'GfxBufferRes'); if (!ih) continue; const ib = fr(ih, 1), i4 = fr(ih, 0).readUInt32LE(4) === 4, V = ids.filter(x => /&vb=/.test(x)).map(x => { const q = get(x, 'GfxBufferRes'); return q && { st: fr(q, 0).readUInt32LE(4), d: fr(q, 1) }; }); const by = {}; for (let i = 0; i < nB; i++) (by[u(mo + i * 4)] ||= []).push([0, 4, 8].map(k => u(bo + i * 16 + k)));
    for (const [mi, bs] of Object.entries(by)) {
      const sl = Array.from({ length: 8 }, (_, k) => d.readInt32LE(so + mi * 32 + k * 4)), P = V[sl[0]], N = V[sl[1]], U = V[sl[4]]; if (!P || P.st !== 12) { J.skipped = (J.skipped || 0) + 1; continue; } const id1 = mats[mi], felt = /physics_rumble/.test(id1); if (!id1 || !felt && /physics_|sock_|so_skid|splineoffset|water|vista|distant|skids|detritus|mountain|_sat_|satellite/.test(id1)) continue;
      const map = new Map(), idx = [], pos = [], nor = [], uv = []; const vert = (v) => { let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); for (const k of [0, 2, 4]) nor.push(N ? half2float(N.d.readUInt16LE(v * N.st + k)) : k === 2 ? 1 : 0); if (U && U.st >= 8) uv.push(U.d.readFloatLE(v * U.st), U.d.readFloatLE(v * U.st + 4)); else uv.push(0, 0); } return j; };
      for (const b of bs) for (let i = 0; i + 2 < b[1]; i += 3) {
        const t = [0, 1, 2].map(k => (i4 ? ib.readUInt32LE((b[0] + i + k) * 4) : ib.readUInt16LE((b[0] + i + k) * 2)) + b[2]), X = t.map(v => P.d.readFloatLE(v * 12)), Z = t.map(v => P.d.readFloatLE(v * 12 + 8));
        if (any(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z))) idx.push(vert(t[0]), vert(t[1]), vert(t[2]));
      }
      if (idx.length) { if (felt) spare.push([pos, nor, uv, idx]); else lay(id1, pos, nor, uv, idx); }
    }
  }
  if (spare.length && !laid.length && !J.ground.some(g => /kerb|rumble|curb/.test(g.mat))) { J.mats['kerb'] = { fx: '', map: null, v: { me_paintLineColour: [0.16, 0.16, 0.165] } }; for (const s of spare) lay('kerb', ...s); }
  for (const { md, mb, T } of laid) {
    const B = bind(mb || md.replace(/\.idf.*/, '.emb?context=default'));
    for (const p of mesh(lod(md, [0, 1, 2]), false) || []) {
      const pos = [], nor = [], idx = []; for (let i = 0; i < p.pos.length; i += 3) { pos.push(...spot(T, p.pos[i], p.pos[i + 1], p.pos[i + 2])); const a = spot(T, p.nor[i], p.nor[i + 1], p.nor[i + 2]); nor.push(a[0] - T[12], a[1] - T[13], a[2] - T[14]); }
      for (let i = 0; i + 2 < p.idx.length; i += 3) { const t = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], X = t.map(v => pos[v * 3]), Z = t.map(v => pos[v * 3 + 2]); if (any(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z))) idx.push(...t); }
      const m = matOf(B, p.nm); if (idx.length && m) lay(m, pos, nor, p.uv, idx);
    }
  }

  // ---- the barriers at the edge, and how high each stands (what a camera can't see through)
  const top = new Float32Array(W * H).fill(-1e9), foot = new Float32Array(W * H).fill(1e9), net = new Float32Array(W * H).fill(-1e9);
  const stand = (T, p, thin) => { const n = p.pos.length / 3, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = spot(T, p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); A[i * 3] = (q[0] - x0) / cell; A[i * 3 + 1] = q[1]; A[i * 3 + 2] = (q[2] - z0) / cell; }
    for (let i = 0; i < p.idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = p.idx[i + e] * 3, b = p.idx[i + (e + 1) % 3] * 3; if (a > b && e < 2) continue; const s = Math.max(1, Math.ceil(Math.max(Math.abs(A[b] - A[a]), Math.abs(A[b + 2] - A[a + 2])))); if (s > 200) continue; for (let j = 0; j <= s; j++) { const x = A[a] + (A[b] - A[a]) * j / s | 0, z = A[a + 2] + (A[b + 2] - A[a + 2]) * j / s | 0, y = A[a + 1] + (A[b + 1] - A[a + 1]) * j / s; if (x < 0 || z < 0 || x >= W || z >= H) continue; const k = z * W + x; if (thin) { if (y > net[k]) net[k] = y; continue; } if (y > top[k]) top[k] = y; if (y < foot[k]) foot[k] = y; } } };
  let drawn = 0;
  for (const [k, Ts] of Object.entries(placed)) {
    const [md, mb] = k.split('|'), f = md.split('?')[0].split('/').slice(-2).join('/'); if (UNSEEN.test(f)) continue; const g0 = mesh(low(md), true); if (!g0) continue;
    const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of g0) for (let i = 0; i < p.pos.length; i += 3) for (let c = 0; c < 3; c++) { bb[c] = Math.min(bb[c], p.pos[i + c]); bb[c + 3] = Math.max(bb[c + 3], p.pos[i + c]); }
    const keep = Ts.filter(T => { const q = [0, 1, 2, 3].map(i => spot(T, i & 1 ? bb[3] : bb[0], 0, i & 2 ? bb[5] : bb[2])); const y = roads(q[0][0], q[0][2]); return y && y.some(v => Math.abs(q[0][1] - v) < 9) && any(Math.min(...q.map(a => a[0])), Math.min(...q.map(a => a[2])), Math.max(...q.map(a => a[0])), Math.max(...q.map(a => a[2])), 0.3); }); if (!keep.length) continue;
    const g = mesh(full(md), false); if (!g) continue; const B = bind(mb || md.replace(/\.idf.*/, '.emb?context=default')); drawn += keep.length;
    for (const p of g) { const m = matOf(B, p.nm); if (m) mat(m, 512); const thin = /alpha|mask|fence|double/.test(J.mats[m]?.fx || '') || /fence|mesh|wire|chain/.test((m || '').split('/').pop()); for (const T of keep) stand(T, p, thin); } // (a fence can be seen through)
    J.inst.push({ f, T: pack(new Float32Array(keep.flat())), n: keep.length, parts: g.map(p => { const m = matOf(B, p.nm); if (m) mat(m, 512); p.out ||= { pos: pack(new Float32Array(p.pos)), nor: pack(new Float32Array(p.nor)), uv: pack(new Float32Array(p.uv)), idx: pack(p.idx) }; return { mat: m, ...p.out }; }) });
  }

  // ---- how high the road is: across it every metre and a half, from 18 m left to 18 m right of the line, every two metres
  const Q = 4, hash = new Map(); const tris = []; for (const g of floor) for (let i = 0; i < g.idx.length; i += 3) { const a = g.idx[i] * 3, b = g.idx[i + 1] * 3, c = g.idx[i + 2] * 3, P = g.pos, t = [P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]]; const n = tris.push(t) - 1;
    for (let z = Math.floor(Math.min(t[2], t[5], t[8]) / Q); z <= Math.floor(Math.max(t[2], t[5], t[8]) / Q); z++) for (let x = Math.floor(Math.min(t[0], t[3], t[6]) / Q); x <= Math.floor(Math.max(t[0], t[3], t[6]) / Q); x++) { const k = z * 100003 + x; let s = hash.get(k); if (!s) hash.set(k, s = []); s.push(n); } }
  const high = (x, y, z) => { let best = null, bd = 3.5; for (const n of hash.get(Math.floor(z / Q) * 100003 + Math.floor(x / Q)) || []) { const t = tris[n], d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (!d) continue; const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; const h = u * t[1] + v * t[4] + (1 - u - v) * t[7], e = Math.abs(h - y); if (e < bd || best !== null && e < 1.2 && h > best && h - best < 0.3) { best = h; bd = Math.min(bd, e); } } return best; };
  const ACROSS = 25, GAP = 1.5; const line = (L) => {
    const n = L.length, a = new Float32Array(n * 5), h = new Float32Array(n * ACROSS), lim = new Float32Array(n * 2); let s = 0;
    L.forEach((p, i) => { if (i) s += Math.hypot(p[0] - L[i - 1][0], p[2] - L[i - 1][2]); a.set([p[0], p[2], p[3], p[5], s], i * 5); lim.set([p[6], p[7]], i * 2); const y0 = high(p[0], p[1], p[2]) ?? p[1]; let l = y0; h[i * ACROSS + 12] = y0; for (const g of [1, -1]) { l = y0; for (let k = 1; k <= 12; k++) { const d = k * g * GAP; const v = high(p[0] + p[3] * d, l, p[2] + p[5] * d); if (v != null && Math.abs(v - l) < 1) l = v; h[i * ACROSS + 12 + k * g] = l; } } });
    return { n, pts: pack(a), h: pack(h), lim: pack(lim) }; // (lim: how far the road goes to the left and right of the line, m)
  };
  /*
    The trackside cameras of the broadcast view: the places the game's own replay cameras stand, and for each the stretches
    of the lap (metres along it, start and end, and how much of it is through a fence, 0 to 1) where a car is in plain sight: within
    320 m, with no barrier or crest in the way. Where none of them sees the next 110 m (or a modder left another circuit's cameras in), one is put up just outside it.
  */
  function cameras() {
    const raw = []; for (const h of all('WOInstances')) { if (!/cameras_(replay_main|hero)\.layer$/.test(h.r.id)) continue; let R; try { R = layer(fr(h, 0)); } catch { continue; } for (const I of R?.instances || []) { const T = I.overrides?.WorldObject?.transform; if (/^(ReplayCam|StaticCamera)$/.test(I.template) && T?.length === 16) raw.push([T[12], T[13], T[14]]); } }
    const n = lap.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(lap[i][0] - lap[i - 1][0], lap[i][2] - lap[i - 1][2])); const len = S[n - 1] + Math.hypot(lap[0][0] - lap[n - 1][0], lap[0][2] - lap[n - 1][2]), EVERY = 4; // (every fourth point: 8 m)
    const gap = (c) => { let d = 1e9; for (let i = 0; i < n; i += 2) d = Math.min(d, Math.hypot(lap[i][0] - c[0], lap[i][2] - c[2])); return d; };
    let own = []; for (const c of raw) if (!own.some(o => Math.hypot(o[0] - c[0], o[2] - c[2]) < 2.5 && Math.abs(o[1] - c[1]) < 2.5)) own.push(c); const at = own.filter(c => gap(c) < 120); own = at.length > own.length * 0.6 ? at : [];
    const clear = (c, p) => {
      const ty = p[1] + 0.3, dx = p[0] - c[0], dz = p[2] - c[2], dy = ty - c[1], d = Math.hypot(dx, dz); if (d > 320) return 0; const st = cell * 0.8; let thin = 0;
      for (let a = 1.6; a < d - 2; a += st) { const u = a / d, x = (c[0] + dx * u - x0) / cell | 0, z = (c[2] + dz * u - z0) / cell | 0; if (x < 0 || z < 0 || x >= W || z >= H) continue; const k = z * W + x, y = c[1] + dy * u; if (y < top[k] - 0.05 && y > foot[k] - 0.3) return 0; if (y < net[k]) thin = 1; }
      for (let a = 10; a < d - 6; a += 10) { const u = a / d, y = c[1] + dy * u, h = high(c[0] + dx * u, y, c[2] + dz * u); if (h != null && h > y + 0.15) return 0; }
      return 1 + thin;
    };
    const seen = new Uint8Array(Math.ceil(n / EVERY)), out = []; const put = (c, made) => {
      const g = high(c[0], c[1], c[2]); if (g != null && c[1] < g + 0.35) c = [c[0], g + 0.35, c[2]]; const ok = [...seen].map((_, k) => clear(c, lap[k * EVERY])); const m = ok.length, see = [], from = ok.findIndex((v, k) => v && !ok[(k - 1 + m) % m]); if (from < 0) return false;
      for (let k = 0; k < m;) { const a = (from + k) % m; if (!ok[a]) { k++; continue; } let e = 0; while (e < m && ok[(a + e) % m]) e++; if (e >= 6) { let thin = 0; for (let j = 0; j < e; j++) thin += ok[(a + j) % m] - 1; const s0 = S[a * EVERY], s1 = S[((a + e - 1) % m) * EVERY]; see.push([Math.round(s0), Math.round(s1 < s0 ? s1 + len : s1), Math.round(thin / e * 100) / 100]); for (let j = 0; j < e - 14; j++) seen[(a + j) % m] = 1; } /* (covered: where it still has the car for 110 m or more) */ k += e; }
      if (see.length) out.push({ at: c.map(v => Math.round(v * 100) / 100), see, ...(made ? { made } : {}) }); return see.length > 0;
    };
    for (const c of own) put(c);
    // how far out the track goes at a point, on one side
    const edge = (p, sg) => { for (let d = 3; d < 120; d += 1) { const x = (p[0] + p[3] * sg * d - x0) / cell | 0, z = (p[2] + p[5] * sg * d - z0) / cell | 0; if (x < 0 || z < 0 || x >= W || z >= H || soft[z * W + x] < 8) return d; } return 120; };
    let area = 0; for (let i = 0; i < n; i++) { const a = lap[i], b = lap[(i + 1) % n]; area += a[0] * b[2] - b[0] * a[2]; } const outer = Math.sign(area) || 1;
    for (let k = 0; k < seen.length; k++) { if (seen[k]) continue; const p = lap[(k + 16) * EVERY % n]; for (const [sg, hgt] of [[outer, 5], [-outer, 5], [outer, 11], [-outer, 11]]) { const d = edge(p, sg) + 3; put([p[0] + p[3] * sg * d, p[1] + hgt, p[2] + p[5] * sg * d], true); if (seen[k]) break; } }
    return out;
  }
  /** Everything past the barriers, for the scenery (when it's switched on): the rest of the ground, every object (the garages with their insides too), and the cloud in the sky. */
  function scenery() {
    const E0 = J.env = { land: [], inst: [] };
    // the ground past the barriers: every triangle the replay leaves out
    for (const h of all('TerrainRes')) {
      const d = fr(h, 0), u = (o) => d.readUInt32LE(o), [nN, nM, nB] = [0, 4, 8].map(u), bo = 16 + nN * 64, mo = bo + nB * 16, so = mo + nB * 4, txt = d.toString('latin1'), i0 = txt.indexOf('eaid://'), ids = txt.slice(i0).split('\0').filter(Boolean), mats = Array.from({ length: nM }, (_, k) => { const o = i0 + u(i0 - (nM - k) * 4); return txt.slice(o, txt.indexOf('\0', o)); }); if (!mats.length) continue;
      const ih = get(ids[0], 'GfxBufferRes'); if (!ih) continue; const ib = fr(ih, 1), i4 = fr(ih, 0).readUInt32LE(4) === 4, V = ids.filter(x => /&vb=/.test(x)).map(x => { const q = get(x, 'GfxBufferRes'); return q && { st: fr(q, 0).readUInt32LE(4), d: fr(q, 1) }; }); const by = {}; for (let i = 0; i < nB; i++) (by[u(mo + i * 4)] ||= []).push([0, 4, 8].map(k => u(bo + i * 16 + k)));
      for (const [mi, bs] of Object.entries(by)) {
        const sl = Array.from({ length: 8 }, (_, k) => d.readInt32LE(so + mi * 32 + k * 4)), P = V[sl[0]], N = V[sl[1]], U = V[sl[4]]; if (!P || P.st !== 12) continue; const id1 = mats[mi]; if (!id1 || /physics_|sock_|so_skid|splineoffset|skids|detritus/.test(id1)) continue; const wet = /water|vista|distant|mountain|_sat_|satellite/.test(id1);
        const map = new Map(), idx = [], pos = [], nor = [], uv = []; const vert = (v) => { let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); for (const k of [0, 2, 4]) nor.push(N ? half2float(N.d.readUInt16LE(v * N.st + k)) : k === 2 ? 1 : 0); if (U && U.st >= 8) uv.push(U.d.readFloatLE(v * U.st), U.d.readFloatLE(v * U.st + 4)); else uv.push(0, 0); } return j; };
        for (const b of bs) for (let i = 0; i + 2 < b[1]; i += 3) { const t = [0, 1, 2].map(k => (i4 ? ib.readUInt32LE((b[0] + i + k) * 4) : ib.readUInt16LE((b[0] + i + k) * 2)) + b[2]), X = t.map(v => P.d.readFloatLE(v * 12)), Z = t.map(v => P.d.readFloatLE(v * 12 + 8)); if (wet || !any(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z))) idx.push(vert(t[0]), vert(t[1]), vert(t[2])); }
        if (idx.length) { mat(id1, 1024); E0.land.push({ mat: id1, pos: pack(new Float32Array(pos)), nor: pack(new Float32Array(nor)), uv: pack(new Float32Array(uv)), idx: pack(new Uint32Array(idx)) }); }
      }
    }
    // the game's high cloud, over a sky that's worked out
    try { const b = fs.readFileSync(path.join(game, 'environment_package/core_assets/sky/textures/highcloud_a_da.tif.2025.mipmaps')); const [a] = lz4Block(b, 0, 8388608), px = new Uint8Array(4096 * 2048 * 2); for (let B = 0; B < 524288; B++) for (let c = 0; c < 2; c++) { const o = B * 16 + c * 8, p0 = a[o], p1 = a[o + 1], P = [p0, p1]; for (let i = 1; i < (p0 > p1 ? 7 : 5); i++) P.push(p0 > p1 ? ((7 - i) * p0 + i * p1) / 7 : ((5 - i) * p0 + i * p1) / 5); if (p0 <= p1) P.push(0, 255); let lo = a[o + 2] | a[o + 3] << 8 | a[o + 4] << 16, hi = a[o + 5] | a[o + 6] << 8 | a[o + 7] << 16; const x = (B % 1024) * 4, y = (B >> 10) * 4; for (let i = 0; i < 16; i++) { const k = i < 8 ? (lo >> (i * 3)) & 7 : (hi >> ((i - 8) * 3)) & 7; px[((y + (i >> 2)) * 4096 + x + (i & 3)) * 2 + c] = P[k]; } } J.cloud = { w: 4096, h: 2048, px: pack(px) }; } catch { J.cloud = null; }
    // everything standing on it, at each of the game's levels of detail
    const G1 = {}; const from = (x, z) => { let d = 1e9; for (let i = 0; i < lap.length; i += 8) d = Math.min(d, (lap[i][0] - x) ** 2 + (lap[i][2] - z) ** 2); return Math.sqrt(d); };
    for (const L of all('WOInstances')) {
      const ln = L.r.id.split('/').pop(); if (/cutscene|podium|firework|vfx|-sky|-sm\.layer|lightprobe|animations|drs\.layer|xmode|chequered|intro|career/.test(ln)) continue; let R; try { R = layer(fr(L, 0)); } catch { continue; }
      for (const I of R?.instances || []) { if (!/RenderModel/.test(I.template) || /_career$/.test(I.name || '')) continue; /* (a garage's walls in career mode stand where the team's own are) */ const md = I.overrides?.Model?.model; if (typeof md !== 'string') continue; const f = md.split('?')[0].split('/').slice(-2).join('/'); if (LAID.test(f) || /shadow_?only|_proxy|occlu|_ref(_\d+)?\.|_ref$/.test(f)) continue; /* (a _ref model is a plain stand-in the game only shows in reflections, with the real one in the same place: Monaco's tunnel has one with its mouth closed) */ const T = I.overrides.WorldObject?.transform || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; const g = G1[md + '|' + (I.overrides.Model['mat binding'] || '')] ||= { T: [], d: 1e9 }; g.T.push(T); g.d = Math.min(g.d, from(T[12], T[14])); }
    }
    for (const [k, G2] of Object.entries(G1)) {
      const [md, mb] = k.split('|'), tree = /speedtree|\/spt?_/.test(md), B = bind(mb || md.replace(/\.idf.*/, '.emb?context=default')); let s = null;
      const lods = [0, 1, 2, 3].map(q => {
        if (q === 0 && (tree && get(`${md.split('?')[0]}?lod=1&mesh`, 'GfxMeshRes') || !tree && G2.d > 45 && get(`${md.split('?')[0]}?lod=1&mesh`, 'GfxMeshRes'))) return null; // (the finest only for what stands right by the track)
        const h = lod(md, [q]), g = h && (mesh(h, false)?.length ? mesh(h, false) : tree ? flat(h) : null); if (!g) return null;
        const by = {}; for (const p of g) { const m = matOf(B, p.nm); if (m && p.idx.length && !/_shadow\.material|shadowonly|shadow_\d+\.material/.test(m)) (by[m] ||= []).push(p); }
        const parts = Object.entries(by).map(([m, P]) => { mat(m, q > 1 && !tree ? 512 : 1024); const k2 = P.map(p => p.nm).join(); s ||= ball(g); return { mat: m, ...((g.out ||= {})[k2] ||= join(P)) }; }); return parts.length ? parts : null; // (what's painted alike is drawn in one go)
      });
      if (s) J.env.inst.push({ tree, T: pack(new Float32Array(G2.T.flat())), n: G2.T.length, s, lods });
    }
  }
  /** Parts of a shape as one, packed. */
  function join(P) { const c = P.reduce((a, p) => a + p.pos.length, 0), pos = new Float32Array(c), nor = new Float32Array(c), uv = new Float32Array(c / 3 * 2), idx = new Uint32Array(P.reduce((a, p) => a + p.idx.length, 0)); let o = 0, i = 0; for (const p of P) { pos.set(p.pos, o); nor.set(p.nor, o); uv.set(p.uv, o / 3 * 2); for (const x of p.idx) idx[i++] = x + o / 3; o += p.pos.length; } return { pos: pack(pos), nor: pack(nor), uv: pack(uv), idx: pack(idx) }; }
  /** A model's middle and how far it reaches from there. */
  function ball(g) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const p of g) for (let i = 0; i < p.pos.length; i++) { const v = p.pos[i], k = i % 3; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } return [...a.map((v, k) => (v + b[k]) / 2), Math.hypot(...a.map((v, k) => b[k] - v)) / 2]; }
  /** A far-off tree: the game has a picture of it from eight sides, on a shape cut to its outline (across, up, and its place in the picture, two bytes each). Two of them crossed here. */
  function flat(q) {
    const m = fr(q.h, 0), t = m.toString('latin1'), list = t.match(/eaid:\/\/[^\0]+/g) || [], ih = get(list.find(x => /&ib=0$/.test(x)), 'GfxBufferRes'), nb = t.indexOf('&ib=0\0') + 6; if (!ih) return null; const ib = fr(ih, 1), i4 = fr(ih, 0).readUInt32LE(4) === 4;
    for (let k = 0; k < m.readUInt32LE(0); k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12), nm = t.slice(s, t.indexOf('\0', s)); if (!/billboard/.test(nm)) continue; const vh = get(list[u(14)], 'GfxBufferRes'); if (!vh || fr(vh, 0).readUInt32LE(4) !== 8) return null; const d = fr(vh, 1), pos = [], nor = [], uv = [], n = u(4), idx = new Uint32Array(n * 2);
      for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) { const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5), [x, y, a, b] = [0, 2, 4, 6].map(o => half2float(d.readUInt16LE(v * 8 + o))); pos.push(c ? 0 : x, y, c ? x : 0); nor.push(c ? 1 : 0, 0.3, c ? 0 : 1); uv.push((a + (c ? 2 : 0)) / 8, b); idx[c * n + i] = c * n + i; }
      return [{ nm, pos, nor, uv, idx }];
    }
    return null;
  }
  J.lap = line(lap); J.lap.len = lap.reduce((a, p, i) => a + Math.hypot(p[0] - lap[(i + 1) % lap.length][0], p[2] - lap[(i + 1) % lap.length][2]), 0); J.pits = pits.map(line); J.across = ACROSS; J.gap = GAP;
  // the game's distance round the lap is measured along a line of its own, from the start: where every 5 m of it is on the line above
  { const ts = all('TrackSpace').map(h => fr(h, 0).toString('latin1').replace(/[^\x20-\x7e]+/g, '·')).find(t => /maintrack/.test(t)); const K = ts ? [...ts.slice(ts.indexOf('maintrack')).split('TrackSpaceSpline')[0].matchAll(/position·([-\d.e]+), ([-\d.e]+), ([-\d.e]+)/g)].map(m => [+m[1], +m[2], +m[3]]) : []; const out = []; let at = 0, len = 0;
    if (K.length > 20) { const n = lap.length; let cur = -1; const st = []; let s = 0; lap.forEach((p, i) => { if (i) s += Math.hypot(p[0] - lap[i - 1][0], p[2] - lap[i - 1][2]); st.push(s); });
      for (let k = 0; k < K.length; k++) { const a = K[k], b = K[(k + 1) % K.length], l = Math.hypot(a[0] - b[0], a[2] - b[2]); while (at < len + l) { const u = (at - len) / l, x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u; let bd = 1e9, bi = 0; for (let j = cur < 0 ? 0 : -12; j < (cur < 0 ? n : 40); j++) { const i = cur < 0 ? j : (cur + j + n) % n, d = Math.hypot(lap[i][0] - x, lap[i][2] - z); if (d < bd) { bd = d; bi = i; } } cur = bi; const p = lap[bi]; out.push(st[bi] + (x - p[0]) * p[5] - (z - p[2]) * p[3]); at += 5; } len += l; }
      J.dist = pack(new Float32Array(out)); J.length = len; } else J.length = J.lap.len; }
  J.cams = cameras(); if (wide) scenery();
  const bin = new Uint8Array(off); let o = 0; for (const b of bins) { bin.set(b, o); o += b.length; }
  J.stats = { ...stats, drawn, cell, size: [W, H], mb: Math.round(off / 1e6) }; J.bin = bin; return J;
}
/** A box blur, twice. */
function blur(A, W, H, r) {
  let src = A; for (let p = 0; p < 2; p++) for (const across of [true, false]) { const out = new Uint8Array(W * H), n = across ? W : H, m = across ? H : W, st = across ? 1 : W, ln = across ? W : 1; for (let j = 0; j < m; j++) { let s = 0; const o = j * ln; for (let i = -r; i < n; i++) { if (i + r < n) s += src[o + (i + r) * st]; if (i - r - 1 >= 0) s -= src[o + (i - r - 1) * st]; if (i >= 0) out[o + i * st] = s / (2 * r + 1); } } src = out; } return src;
}

/*
  A car, ready to draw: every part (the paint with its logos, carbon, wheels, tyres…) in three levels of detail, the far
  ones made by merging the points that share a small cube. Teams without a car in the game get My Team's shape, painted
  in their colour (or with the livery you made) by the replay itself.
*/
const floats = (g) => new Float32Array(g.buffer.slice(g.byteOffset, g.byteOffset + g.length)), whole = (g) => new Uint32Array(g.buffer.slice(g.byteOffset, g.byteOffset + g.length));
/** What's sent back, put one after another: pack gives each piece's place, [offset, length]. */
function packer() {
  const bins = []; let off = 0; const pack = (B) => { if (!Buffer.isBuffer(B)) B = Buffer.from(B.buffer, B.byteOffset, B.byteLength); const a = off; bins.push(B); off += B.length; const p = (4 - off % 4) % 4; if (p) { bins.push(Buffer.alloc(p)); off += p; } return [a, B.length]; };
  return { pack, done() { const bin = new Uint8Array(off); let o = 0; for (const b of bins) { bin.set(b, o); o += b.length; } return bin; } };
}
/** A simpler copy of a shape for further away: points closer than s metres become one. */
function thin(pos, idx, s) { const seen = new Map(), to = new Uint32Array(pos.length / 3); for (let i = 0; i < to.length; i++) { const key = `${Math.round(pos[i * 3] / s)},${Math.round(pos[i * 3 + 1] / s)},${Math.round(pos[i * 3 + 2] / s)}`; let j = seen.get(key); if (j == null) seen.set(key, j = i); to[i] = j; } const out = [], had = new Set(); for (let i = 0; i < idx.length; i += 3) { const a = to[idx[i]], b = to[idx[i + 1]], d = to[idx[i + 2]]; if (a === b || b === d || a === d) continue; const t = [a, b, d].sort((x, y) => x - y).join(); if (had.has(t)) continue; had.add(t); out.push(a, b, d); } return new Uint32Array(out); }
/**
 * A team's car: what doesn't move (parts), each wheel round its own middle (wheels: { fl: { at, parts } … }, so it can roll
 * and steer), the steering wheel (steer) and the pictures on them.
 */
function car(dir, team, year) {
  const ed = require('./helmet-editor')({ dataDir: () => dir }); let c = team ? ed.teamCar(team, year, true) : ed.carModel(year, [3, 0], null, true); if (!c.ok && team) c = ed.teamCar(team, year === 2025 ? 2026 : 2025, true); if (!c.ok) throw new Error(c.error || 'No car');
  const { pack, done } = packer(); const J = { team: team || null, parts: {}, wheels: {}, tex: {}, low: 0 };
  const put = (pos, idx, uv, uv2) => ({ pos: pack(pos), idx: [idx, thin(pos, idx, 0.03), thin(pos, idx, 0.09)].map(pack), ...(uv ? { uv: pack(uv) } : {}), ...(uv2 ? { uv2: pack(uv2) } : {}) });
  /** Only what some of the index list uses, moved so that `at` is the middle. */
  const cut = (g, run, at) => {
    const pos = floats(g.pos), uv = g.uv && floats(g.uv), u2 = g.uv2 && floats(g.uv2), map = new Map(), P = [], U = [], U2 = [], I = []; for (const [from, n] of run) for (let i = from; i < from + n; i++) { const v = g.ix[i]; let j = map.get(v); if (j == null) { map.set(v, j = map.size); P.push(pos[v * 3] - at[0], pos[v * 3 + 1] - at[1], pos[v * 3 + 2] - at[2]); if (uv) U.push(uv[v * 2], uv[v * 2 + 1]); if (u2) U2.push(u2[v * 2], u2[v * 2 + 1]); } I.push(j); }
    return put(new Float32Array(P), new Uint32Array(I), uv ? new Float32Array(U) : null, u2 ? new Float32Array(U2) : null);
  };
  // the wings that open: kept apart from the rest, each round its own hinge (at, and ax: the way the hinge runs)
  const moves = {}; const HG = c.tex?.wings || {}; J.wings = {}; if (HG.rear) moves.rearwingmoving_top = 'rear'; for (const k of ['fl', 'fr']) if (HG[k]) moves['frontwingmoving_' + k] = k;
  for (const [part, k] of Object.entries(moves)) { const at = k === 'rear' ? HG.rear : HG[k][0], d = k === 'rear' ? [1, 0, 0] : HG[k][1].map((v, a) => v - at[a]), n = Math.hypot(...d) * (d[0] < 0 ? -1 : 1); J.wings[k] = { at, ax: d.map(v => v / n), parts: {} }; }
  // and the nose with the front wing, which the crew change at a stop (nose: where the model has it)
  const NOSE = /^(nosecone|frontwing_f[lr]_\d+|frontspoiler_fm|frontflap_f[lr])$/;
  for (const k of ['liv', 'rest', 'glass', 'carbon', 'detail', 'number']) {
    const g = c[k]; if (!g?.idx?.length) continue; let ix = whole(g.idx); const nose = k === 'number' ? [] : (g.parts || []).filter(p => !moves[p.name] && NOSE.test(p.name)), go = [...(g.parts || []).filter(p => moves[p.name]), ...nose];
    if (nose.length) { g.ix = ix; (J.nose ||= { parts: {} }).parts[k] = cut(g, nose.map(p => [p.start, p.count]), [0, 0, 0]); }
    if (go.length) { g.ix = ix; for (const p of go) if (moves[p.name]) J.wings[moves[p.name]].parts[k] = cut(g, [[p.start, p.count]], J.wings[moves[p.name]].at); const keep = new Uint32Array(ix.length - go.reduce((a, p) => a + p.count, 0)); let o = 0, from = 0; for (const p of [...go.sort((a, b) => a.start - b.start), { start: ix.length, count: 0 }]) { keep.set(ix.subarray(from, p.start), o); o += p.start - from; from = p.start + p.count; } ix = keep; }
    if (ix.length) J.parts[k] = put(floats(g.pos), ix, g.uv, g.uv2);
  }
  for (const k of ['tyre', 'tread', 'wheel', 'metal', 'steer', 'steerC', 'screen', 'steerL']) if (c[k]?.idx?.length) c[k].ix = whole(c[k].idx);
  for (const w of ['fl', 'fr', 'bl', 'br']) {
    const t = c.tyre?.parts?.find(p => p.name === 'wheel_' + w); if (!t) continue; const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const g of [c.tyre, c.tread]) { const q = g?.parts?.find(p => p.name === 'wheel_' + w); if (!q) continue; const P = floats(g.pos); for (let i = q.start; i < q.start + q.count; i++) for (let a = 0; a < 3; a++) { const v = P[g.ix[i] * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } }
    const at = lo.map((v, a) => (v + hi[a]) / 2); J.low = Math.min(J.low, lo[1]); const W = J.wheels[w] = { at, r: (hi[1] - lo[1]) / 2, parts: {} };
    for (const k of ['tyre', 'tread', 'wheel', 'metal']) { const run = (c[k]?.parts || []).filter(p => new RegExp(`_${w}$`).test(p.name)).map(p => [p.start, p.count]); if (run.length) W.parts[k] = cut(c[k], run, at); }
  }
  for (const k of ['wheel', 'metal']) { const run = (c[k]?.parts || []).filter(p => !/_(fl|fr|bl|br)$/.test(p.name)).map(p => [p.start, p.count]); if (run.length) J.parts[k] = cut(c[k], run, [0, 0, 0]); } // (anything else made of the same)
  if (c.steer?.ix?.length && c.tex?.steerAt) J.steer = { at: c.tex.steerAt.p, q: c.tex.steerAt.q, part: cut(c.steer, [[0, c.steer.ix.length]], c.tex.steerAt.p), more: Object.fromEntries([['steerC', 'carbon'], ['screen', 'screen'], ['steerL', 'lights']].filter(([k]) => c[k]?.ix?.length).map(([k, n]) => [n, cut(c[k], [[0, c[k].ix.length]], c.tex.steerAt.p)])) }; // (the wheel's carbon, its screen and its lights, each drawn as such)
  for (const [k, t] of Object.entries(c.tex || {})) if (t?.data) J.tex[k] = { fmt: t.fmt, w: t.w, h: t.h, lv: [pack(t.data)] };
  J.bin = done(); return J;
}
/** The picture of a car's number. */
function number(dir, team, n, year) {
  const ed = require('./helmet-editor')({ dataDir: () => dir }), t = ed.carNumberTex(team, n, year); if (!t) throw new Error('No number'); const { pack, done } = packer(); const J = { tex: { fmt: t.fmt, w: t.w, h: t.h, lv: [pack(t.data)] } }; J.bin = done(); return J;
}
/*
  A driver's helmet. The game has one for every driver it has, by season and team, in
  character_package/drivers/<male|female>/<season>-<team>_<driver>/: the one nearest to what's asked for is taken (their
  team and year, then the same year, then the nearest year; the one-off helmets of single races last). who null: the plain
  one the helmet editor paints. kit: a helmet by its name, as an older season's add-on has the driver wear it
  ('cs16-mercedes_lewis_hamilton'): the add-on's pieces laid over the game's helmet it's made from.
*/
function helmet(game, dir, who, team, year, kit = null) {
  const root = path.join(game, '2025_asset_groups'); let f = null, L = null;
  const kf = kit && SW.helmetFile(game, kit); if (kf) L = SW.layered(game, kf).map(b => ({ b, E: readErp(b) }));
  if (L?.length) { /* (read below, each piece from its own archive) */ } else if (who) {
    const all = []; for (const g of ['male', 'female']) { const d = path.join(root, 'character_package', 'drivers', g); let L = []; try { L = fs.readdirSync(d); } catch { /* none */ } for (const x of L) if (x.endsWith('_' + who) && fs.existsSync(path.join(d, x, who + '_helmet.erp'))) all.push({ x, f: path.join(d, x, who + '_helmet.erp'), y: +(x.match(/^(\d{4})-/) || [])[1] || 0, t: x.slice(0, -who.length - 1).replace(/^\d{4}-/, '') }); }
    const main = new Set(['redbull', 'mclaren', 'ferrari', 'mercedes', 'williams', 'haas', 'renault', 'forceindia', 'tororosso', 'sauber', 'cadillac', 'konnersport', 'zenith']);
    const cost = (q) => (q.y ? Math.abs(q.y - year) * 4 : 60) + (q.t === team ? 0 : main.has(q.t) ? 2 : q.t.startsWith('f2-') ? 30 : 9); f = all.sort((a, b) => cost(a) - cost(b))[0]?.f; if (!f) throw new Error('No helmet for ' + who);
  } else f = path.join(root, 'livery_package', 'unassigned', 'unassigned_livery17', 'unassigned_livery17_helmet.erp');
  const { gameTexture } = require('./helmet-editor')({ dataDir: () => dir }); if (!L?.length) { const b0 = fs.readFileSync(f); L = [{ b: b0, E: readErp(b0) }]; } const { pack, done } = packer(); const J = { who: kit || who, parts: [], tex: {} };
  const meshes = [], seen = new Set(); for (const A of L) for (const r of A.E.res) if (r.type === 'GfxMeshRes' && /\?lod=0&mesh$/.test(r.id)) { const k = r.id.split('?')[0].split('/').pop(); if (!seen.has(k)) { seen.add(k); meshes.push([A, r]); } } // (an add-on's piece in place of the game's of the same name)
  for (const [{ b, E }, r] of meshes) {
    const idf = r.id.split('?')[0], get = (k) => E.res.find(x => x.id === idf + k), vbs = {}, vb = (k) => vbs[k] ||= (() => { const q = get('?lod=all&vb=' + k); return { st: fragOf(b, E, q.frags[0]).readUInt32LE(4), d: fragOf(b, E, q.frags[1]) }; })();
    const ir = get('?lod=all&ib=0'); if (!ir) continue; const ib = fragOf(b, E, ir.frags[1]), i4 = fragOf(b, E, ir.frags[0]).readUInt32LE(4) === 4; const m = fragOf(b, E, r.frags[0]), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6; const list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
    for (let k = 0; k < n; k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s0 = nb + u(12), nm = txt.slice(s0, txt.indexOf('\0', s0)); if (/transparent|tear|rain|logo|badge/.test(nm)) continue; const P = vb(list[u(14)]), U = vb(list[u(17)]); if (P.st !== 12) continue;
      const map = new Map(), pos = [], uv = [], idx = new Uint32Array(u(4)); for (let i = 0; i < idx.length; i++) { const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v); if (j == null) { map.set(v, j = map.size); pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); uv.push(half2float(U.d.readUInt16LE(v * U.st)), half2float(U.d.readUInt16LE(v * U.st + 2))); } idx[i] = j; }
      const A = new Float32Array(pos); J.parts.push({ name: nm, pos: pack(A), uv: pack(new Float32Array(uv)), idx: [idx, thin(A, idx, 0.012)].map(pack) });
    }
  }
  const look = (p) => SW.where(game, p); // (a texture's bigger sizes: next to the add-on's archive, or the game's)
  for (const nm of new Set(J.parts.map(p => p.name))) {
    let A = null, mr = null; for (const X of L) { mr = X.E.res.filter(x => x.type === 'GfxMaterialRes' && (x.id.endsWith(`/${nm}.material`) || nm === 'wing' && x.id.endsWith('/helmet_wing.material'))).sort((a, c) => /charname|template/.test(a.id) - /charname|template/.test(c.id))[0]; if (mr) { A = X; break; } } if (!mr) continue;
    const t = [...new Set((fragOf(A.b, A.E, mr.frags[0]).toString('latin1').match(/eaid:\/\/[^\0]+/g) || []).map(x => x.split('/').pop()).filter(x => /_da?\.tif$/.test(x)).map(x => x.slice(0, -4)))].sort((a, c) => /^charname|blank/.test(a) - /^charname|blank/.test(c))[0];
    let x = null; for (const X of [A, ...L.filter(y => y !== A)]) if (t && (x = gameTexture(look, X.b, X.E, t, 1024))) break; if (x) J.tex[nm] = { fmt: x.fmt, w: x.w, h: x.h, lv: [pack(x.data)] };
  }
  J.bin = done(); return J;
}

/*
  An engine's sound (dev mode, for the 3D replay): audio/2025/bundles/<maker>_<year>.bdl has four recordings of it going
  through its revs at 48,000 samples a second, each followed by the revs at 1,024 moments along it: one with more depth and
  one with more bite, each on the throttle (revs rising) and off it (falling).
*/
function engine(game, name) {
  if (!/^\w+$/.test(name)) throw new Error('No such engine'); const b = fs.readFileSync(path.join(game, 'audio', '2025', 'bundles', name + '.bdl')), { pack, done } = packer(), J = { set: [] }; let i = -1;
  while ((i = b.indexOf('egoe', i + 1)) >= 0 && J.set.length < 4) { if (i + 21840 > b.length) break; const n = b.readUInt32LE(i + 21832), s = i + 21836, t = s + n * 2; if (!n || t + 4100 > b.length || b.readUInt32LE(t) !== 1024) continue; J.set.push({ pcm: pack(Buffer.from(b.subarray(s, t))), rpm: pack(Buffer.from(b.subarray(t + 4, t + 4100))) }); }
  if (J.set.length !== 4) throw new Error('This engine’s sound couldn’t be read'); J.bin = done(); return J;
}

/*
  ---- A pit crew (for the stops), from the game's own pit stop scene, animation_package/scenes/pitstops/f1/pitstop_<yy>.erp:
  the crew's model on its skeleton (a body, helmets and visors to choose from), the tyres and front wing they carry, and
  their moves in each part of a stop, 15 times a second. The scene has the car facing -x, its middle at x 0 and the ground
  at y 0: everyone and everything in it is placed from there.
*/
const CREW_FILE = (year) => `animation_package/scenes/pitstops/f1/pitstop_${year >= 2026 ? 26 : year === 2025 ? 25 : 24}.erp`;
const CREW_FPS = 15;
const CREW_KIT = [ // [name, which scene (gen: the game's general one), its model, skinned, the actors in the stop's moves that use it]
  ['swivjack', 'gen', 'character_package/equipment/pitstop_swiveljack/idf/pitstopkit_swiveljack_anim', false, ['swivjack_prop']],
  ['rearjack', 'gen', 'character_package/equipment/pitstop_rearjack/idf/pitstopkit_rearjack_anim', false, ['rj_prop']],
  ['remover', 'gen', 'character_package/equipment/pitstop_fwremover/idf/pitstopkit_fwremover_anim', false, ['fwa_l_remtool', 'fwa_r_remtool']],
  ['winggun', 'own', 'environment_package/core_assets/objects/idf/pitlane/wing_adjuster_gun_a_rigged', false, ['fwa_l_gun', 'fwa_r_gun']],
  ['gantry', 'own', 'environment_package/cinematics/objects/idf/props/pitlane/pitstopkit_gantry_sim_rigged', true, ['frontguns', 'rearguns']],
];
let crewAt = null; // (the last pit stop scene read: it's needed again for each part of a stop)
function crewErp(game, year) {
  const f = path.join(game, '2025_asset_groups', CREW_FILE(year)); if (crewAt?.f === f) return crewAt; const { readErp } = require('./helmet-editor').lib;
  let b; try { b = fs.readFileSync(f); } catch { throw new Error('F1 25 has no pit crew for this season'); } return (crewAt = { f, b, E: readErp(b) });
}
/** Reads models' parts from an archive: read(idf, skin (a vertex joint to a bone), rigid, lod) gives [{ name, pos, nor, uv, idx, sk, wt, node }], packed with pack. */
function meshReader(b, E, pack) {
  const fr = (r, i) => fragOf(b, E, r.frags[i]), get = (id) => E.res.find(x => x.id.endsWith(id)); return function read(idf, skin, rigid = false, lod = 0, want = null) {
    const m = fr(get(`${idf}?lod=${lod}&mesh`), 0), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6; const list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
    const vbs = {}, vb = (k) => vbs[k] ||= (() => { const r = get(idf + '?lod=all&vb=' + k); return { st: fr(r, 0).readUInt32LE(4), d: fr(r, 1) }; })(); const ir = get(idf + '?lod=all&ib=0'), ib = fr(ir, 1), i4 = fr(ir, 0).readUInt32LE(4) === 4; const out = [];
    for (let k = 0; k < n; k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s0 = nb + u(12), name = txt.slice(s0, txt.indexOf('\0', s0)); const B = Array.from({ length: u(0) }, (_, i) => vb(list[u(14 + i)])); const [P, No, , U] = B, jw = []; if (!P || P.st !== 12 || (want && !want.has(name))) continue;
      for (let i = 4; i + 1 < B.length; i += 2) if (B[i + 1].st === 4) jw.push([B[i], B[i + 1]]);
      const map = new Map(), pos = [], nor = [], uv = [], sk = [], wt = [], idx = new Uint32Array(u(4));
      for (let i = 0; i < idx.length; i++) {
        const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v);
        if (j == null) {
          map.set(v, j = map.size); const h = (Q, c) => half2float(Q.d.readUInt16LE(v * Q.st + c * 2)); pos.push(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8)); nor.push(h(No, 0), h(No, 1), h(No, 2)); uv.push(h(U, 0), h(U, 1));
          if (skin) { // (the four bones that move it most)
            const all = []; for (const [Jt, We] of jw) for (let c = 0; c < 4; c++) { const w = We.d[v * 4 + c]; if (w) all.push([skin(Jt.st === 8 ? Jt.d.readUInt16LE(v * 8 + c * 2) : Jt.d[v * 4 + c]), w]); }
            all.sort((a, c) => c[1] - a[1]); const top = all.slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0) || 1; const q = [0, 1, 2, 3].map(c => Math.round((top[c]?.[1] || 0) / sum * 255)); q[0] += 255 - q[0] - q[1] - q[2] - q[3]; /* (exactly 255 in all: a point's shares that add up to a little more or less move it toward or away from the model's middle, a few centimetres on someone stood away from it) */ for (let c = 0; c < 4; c++) { sk.push(top[c]?.[0] || 0); wt.push(q[c]); }
          }
        }
        idx[i] = j;
      }
      const o = { name, pos: pack(new Float32Array(pos)), nor: pack(new Float32Array(nor)), uv: pack(new Float32Array(uv)), idx: pack(idx) }; if (rigid) o.node = m.readUInt32LE(76 + n * 88 + k * 92 + 68); /* (a part that moves whole, with one node of the model: after the parts, a 92-byte record each, its node 68 bytes in) */ if (skin) { o.sk = pack(new Uint16Array(sk)); o.wt = pack(new Uint8Array(wt)); } out.push(o);
    }
    return out;
  }; }
/** The crew's model and skeleton, and the props: { bones: [{ n, up, p, q, s }], ib, parts: [{ name, pos, nor, uv, sk, wt, idx }], props: { front, back, wing } }. */
function crew(game, year) {
  const { fragOf, half2float } = require('./helmet-editor').lib, { skeleton } = require('./driver-models').lib; const { b, E } = crewErp(game, year); const fr = (r, i) => fragOf(b, E, r.frags[i]);
  const { pack, done } = packer(); const J = { parts: [], props: {}, kit: {} };
  const readerOf = (b, E) => meshReader(b, E, pack);
  const read = readerOf(b, E), get = (id) => E.res.find(x => x.id.endsWith(id)); const md = fr(get('pitcrew/idf/pitcrew.idf?model'), 0), { N, joint } = skeleton(md);
  J.bones = N.map(x => ({ n: x.name, up: x.parent, p: x.p, q: x.q, s: x.s })); J.ib = pack(new Float32Array(N.flatMap(x => x.ib)));
  J.parts = read('character_package/pitcrew/idf/pitcrew.idf', joint);
  for (const [k, f] of [['front', 'front_tyre_proxy/idf/front_tyre_proxy.idf'], ['back', 'back_tyre_proxy/idf/back_tyre_proxy.idf'], ['wing', 'front_wing_proxy_22.idf']]) { const r = E.res.find(x => x.type === 'GfxMeshRes' && x.id.includes('/' + f + '?lod=0')); if (r) J.props[k] = read(r.id.replace(/^eaid:\/\//, '').split('?')[0], null)[0]; }
  // the kit the stop's moves use, each on a skeleton of its own that the moves name bone by bone: the jacks and the wing
  // remover (from the game's other pit stop scene), the front wing guns, and the gantries that hold the wheel guns' hoses
  // over each axle (their hoses bend: those parts are skinned; the rest each move whole with one bone). Not the side jack:
  // it's for a wheel that won't come off, and stands up oddly the rest of the time.
  J.kit = { models: {}, actors: {} };
  let gen = null; try { const b2 = fs.readFileSync(path.join(game, '2025_asset_groups', 'animation_package/scenes/pitstops/pitstop.erp')), E2 = readErp(b2); gen = { b: b2, E: E2, read: readerOf(b2, E2) }; } catch { /* only this season's scene */ }
  const own = { b, E, read };
  for (const [k, from, nm, skin, actors] of CREW_KIT) {
    const X = from === 'gen' ? gen : own; if (!X) continue;
    try { const mr = X.E.res.find(x => x.id.endsWith(nm + '.idf?model')); if (!mr) continue; const sk = skeleton(fragOf(X.b, X.E, mr.frags[0]));
      J.kit.models[k] = { bones: sk.N.map(x => ({ n: x.name, up: x.parent, p: x.p, q: x.q, s: x.s })), ib: pack(new Float32Array(sk.N.flatMap(x => x.ib))), skin, parts: X.read(nm + '.idf', skin ? sk.joint : null, !skin) };
      for (const a of actors) J.kit.actors[a] = k; } catch { /* without it */ }
  }
  J.bin = done(); return J;
}
/** A team's crew kit: the pictures of their overalls and helmets. */
function crewKit(game, dir, year, team) {
  const { gameTexture } = require('./helmet-editor')({ dataDir: () => dir }); const { b, E } = crewErp(game, year); const yy = year >= 2026 ? 2026 : year === 2025 ? 2025 : 2024; const { pack, done } = packer(); const J = { tex: {} };
  for (const [k, nm] of [['body', 'pitcrew'], ['helmet', 'pitcrew_helmet']]) for (const who of [team && `${yy}-${team}`, 'noyear-custom-myteam'].filter(Boolean)) { const x = gameTexture(game, b, E, `${who}_${nm}_d`, 1024); if (x) { J.tex[k] = { fmt: x.fmt, w: x.w, h: x.h, lv: [pack(x.data)], own: who !== 'noyear-custom-myteam' }; break; } }
  // the gantries in the team's colours (the plain ones where the game has none for them), and the wheel and wing guns
  try { const { fragOf } = require('./helmet-editor').lib, r = team && E.res.find(x => x.id.endsWith(`pitstopkit_gantry_sim_rigged.emb?context=${yy}-${team}`)), nm = r ? (fragOf(b, E, r.frags[0]).toString('latin1').match(/pitlane\/(pitstop_gantry_\w+?_c)\.material/) || [])[1] : null;
    let gen = null; const other = () => gen ||= (() => { const b2 = fs.readFileSync(path.join(game, '2025_asset_groups', 'animation_package/scenes/pitstops/pitstop.erp')); return { b: b2, E: readErp(b2) }; })(); // (the jacks' picture is in the game's general pit stop scene)
    for (const [k, ns] of [['gantry', [nm && nm + '_d', 'pitstop_gantry_a_d']], ['gun', ['wheel_gun_a_d']], ['wgun', ['wing_adjuster_gun_a_d']], ['kit', ['pit_stop_kit_d']]]) for (const n of ns.filter(Boolean)) { let x = gameTexture(game, b, E, n, 512); if (!x && k === 'kit') { const o = other(); x = gameTexture(game, o.b, o.E, n, 512); } if (x) { J.tex[k] = { fmt: x.fmt, w: x.w, h: x.h, lv: [pack(x.data)] }; break; } }
  } catch { /* plain */ }
  J.bin = done(); return J;
}
/*
  One part of a stop, as the crew and the props move in it: { len (s), fps, n (pictures), car: the car's place
  (n x 3), who: { name: { b: bones that turn, q: their turns (n x b x 4, in 1/32767), pb: bones that move, p: their
  places (n x pb x 3), pc: [bone, x, y, z] the rest of the places it sets } } }. A prop is one bone.
*/
const CREW_PART = /^(streadyidle|fwreadyidle|stcomidle|ststptostcom_2point1_adj|ststptostcom_2point58_adj|stcomto20fststp_adjust|ststptostcom_tyofferr01_adj|fwstptofwcom|stcomtostfin|fwcomtofwfin|ingatostready|ingatofwready|stfintoinga|fwfintoinga)$/;
function crewClip(game, year, name) {
  if (!CREW_PART.test(name)) throw new Error('No such part of a stop'); const { fragOf } = require('./helmet-editor').lib, { stance, clipTime } = require('./driver-models').lib; const { b, E } = crewErp(game, year); const fr = (r, i) => fragOf(b, E, r.frags[i]);
  const N = crew.bonesOf ||= new Map(); if (!N.has(year)) { const { skeleton } = require('./driver-models').lib; N.set(year, skeleton(fr(E.res.find(x => x.id.endsWith('pitcrew/idf/pitcrew.idf?model')), 0)).N.map(x => x.name)); } const names = N.get(year), at = new Map(names.map((x, i) => [x, i]));
  const pre = 'clip=pits_' + name + '_', rs = E.res.filter(x => x.type === 'AnimClip' && x.id.includes(pre)); if (!rs.length) throw new Error('No such part of a stop');
  const len = Math.max(...rs.map(r => clipTime(fr(r, 0)))), n = Math.max(1, Math.round(len * CREW_FPS) + 1); const { pack, done } = packer(); const J = { len, fps: CREW_FPS, n, who: {} };
  for (const r of rs) {
    const who = r.id.slice(r.id.indexOf(pre) + pre.length).replace(/^pits_/, '').replace(/^new_fwprop$|^fwnew_prop$/, 'new_fw_prop').replace(/^fw_([lr])remtool$/, 'fwa_$1_remtool'); const d = fr(r, 0), D = fr(r, 1);
    const S = Array.from({ length: n }, (_, k) => stance(d, D, k * 30 / CREW_FPS || 0.001)); const one = !at.has(Object.keys(S[0].Q)[0]) && Object.keys(S[0].Q).length === 1, rig = !one && !Object.keys(S[0].Q).some(k => at.has(k)); // (a prop; or a jack, on bones of its own, named)
    const keys = one || rig ? Object.keys(S[0].Q) : Object.keys(S[0].Q).filter(k => at.has(k)), pk = one || rig ? Object.keys(S[0].P) : Object.keys(S[0].P).filter(k => k === 'Bip01'); // (of a person only the root moves: the other bones only turn, and some of their places read wrongly)
    const moves = pk.filter(k => S.some(s => s.P[k] && Math.hypot(...s.P[k].map((v, c) => v - S[0].P[k][c])) > 0.001)), still = pk.filter(k => !moves.includes(k));
    const q = new Int16Array(n * keys.length * 4), p = new Float32Array(n * moves.length * 3);
    S.forEach((s, k) => { keys.forEach((x, j) => { const v = s.Q[x] || S[0].Q[x], l = Math.hypot(...v) || 1; for (let c = 0; c < 4; c++) q[(k * keys.length + j) * 4 + c] = Math.round(v[c] / l * 32767); }); moves.forEach((x, j) => { const v = s.P[x] || S[0].P[x]; for (let c = 0; c < 3; c++) p[(k * moves.length + j) * 3 + c] = v[c]; }); });
    const id = (x) => one ? 0 : rig ? x : at.get(x); J.who[who] = { b: keys.map(id), q: pack(q), pb: moves.map(id), p: pack(p), pc: still.map(x => [id(x), ...S[0].P[x]]) };
    if (who === 'f1_car') J.car = Array.from({ length: n }, (_, k) => S[k].P[keys[0]] || S[0].P[keys[0]]);
  }
  J.bin = done(); return J;
}

/*
  ---- The safety car (f1_safetycar_package/safety_car/wep/safety_car.erp; the game has a second, not used): its shell, cabin, wheels and
  brakes, each put where the model's own node list has it (a node every 120 bytes of the model, from "Scene Root": its
  place x, y, z). The paint, details, glass, lights, carbon and wheels each with their own picture.
*/
function safetyCar(game, dir) {
  const nm = 'safety_car'; const f = path.join(game, '2025_asset_groups', 'f1_safetycar_package', nm, 'wep', nm + '.erp');
  const { readErp, fragOf, half2float } = require('./helmet-editor').lib, { gameTexture } = require('./helmet-editor')({ dataDir: () => dir }); const b = fs.readFileSync(f), E = readErp(b); const { pack, done } = packer(); const J = { parts: [], tex: {} };
  const mr = E.res.find(r => r.type === 'GfxModelRes' && r.id.endsWith(nm + '.idf?model')); const md = fragOf(b, E, mr.frags[0]); const mt = md.toString('latin1'); const names = mt.slice(mt.indexOf('Scene Root')).split('\0').filter(Boolean);
  const at = {}; names.forEach((n, k) => { const o = 128 + 120 * k; if (o + 12 <= md.length) at[n] = [0, 1, 2].map(j => md.readFloatLE(o + j * 4)); });
  const MAT = { body: 'paint', details: 'details', glass: 'glass', lights: 'lights', 'carbon tile 1': 'carbon', wheel: 'wheel' };
  for (const r of E.res.filter(x => x.type === 'GfxMeshRes' && /\?lod=0&(\w+)&mesh$/.test(x.id))) {
    const part = r.id.match(/&(\w+)&mesh$/)[1]; if (/^suspension/.test(part)) continue; const spin = /^(wheel|disc)_/.test(part), off = spin ? [0, 0, 0] : at[part] || [0, 0, 0]; if (spin) (J.at ||= {})[part] = at[part] || [0, 0, 0]; // (what turns stays round its own middle, at J.at)
    const idf = r.id.split('?')[0], get = (k) => E.res.find(x => x.id === idf + k), vbs = {}, vb = (k) => vbs[k] ||= (() => { const q = get('?lod=all&vb=' + k); return q ? { st: fragOf(b, E, q.frags[0]).readUInt32LE(4), d: fragOf(b, E, q.frags[1]) } : null; })();
    const ir = get('?lod=all&ib=0'); if (!ir) continue; const ib = fragOf(b, E, ir.frags[1]), i4 = fragOf(b, E, ir.frags[0]).readUInt32LE(4) === 4; const m = fragOf(b, E, r.frags[0]), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6; const list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
    for (let k = 0; k < n; k++) {
      const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s0 = nb + u(12), sub = txt.slice(s0, txt.indexOf('\0', s0)); const mat = MAT[sub]; if (!mat) continue; const P = vb(list[u(14)]), U = vb(list[u(17)]); if (!P || P.st !== 12 || !U) continue;
      const map = new Map(), pos = [], uv = [], idx = new Uint32Array(u(4)); for (let i = 0; i < idx.length; i++) { const v = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5); let j = map.get(v); if (j == null) { map.set(v, j = map.size); pos.push(P.d.readFloatLE(v * 12) + off[0], P.d.readFloatLE(v * 12 + 4) + off[1], P.d.readFloatLE(v * 12 + 8) + off[2]); uv.push(half2float(U.d.readUInt16LE(v * U.st)), half2float(U.d.readUInt16LE(v * U.st + 2))); } idx[i] = j; }
      const A = new Float32Array(pos); J.parts.push({ name: part, mat, pos: pack(A), uv: pack(new Float32Array(uv)), idx: [idx, thin(A, idx, 0.03)].map(pack) });
    }
  }
  const TEX = { paint: '2021_safetycar_paint_d', details: '2021_safetycar_details_d', glass: '2021_safetycar_glass_d', lights: '2021_safetycar_light_patterns_d', carbon: 'cf_pattern_1_d', wheel: '2021_safetycar_wheels_d', decal: '2021_safetycar_decal_da' };
  for (const [k, t] of Object.entries(TEX)) { let x = null; try { x = gameTexture(game, b, E, t, 1024); } catch { x = null; } if (x) J.tex[k] = { fmt: x.fmt, w: x.w, h: x.h, lv: [pack(x.data)] }; }
  J.bin = done(); return J;
}

/*
  ---- The drivers in the cars, from the game's own driver in the cockpit. Their body, on the skeleton every driver shares
  (Bip01), from a team's suit archive (every one has it): the in-car suit, the HANS device, the
  harness and the gloves, at the game's two finest levels of detail. A team's suit is the pictures from its own archive
  (character_package/team_livery/<year>-<team>); the plain one is painted in the team's colour. Their moves are in
  animation_package/scenes/incardriver/<year>/incardriver_f1.erp: each team's steering (a clip that turns the wheel from
  lock to lock, 30 pictures a second, with the hands on it), the buttons on the wheel, and the gestures every driver has
  (the winner's celebrations, the angry ones).
*/
const DRV_WEAR = new Set(['incar_livery_v2', 'harness', 'hans_device']);
function driver(game) {
  const { skeleton } = require('./driver-models').lib, root = path.join(game, '2025_asset_groups', 'character_package', 'team_livery'); let L = []; try { L = fs.readdirSync(root).filter(x => /^20\d\d-[a-z]+$/.test(x) && !/-f2-/.test(x)).sort().reverse(); } catch { /* none */ }
  // (the body and gloves are the same in every team's archive: the newest season's first one that has them)
  let b = null, E = null; for (const x of L) { try { b = fs.readFileSync(path.join(root, x, x + '.erp')); E = readErp(b); } catch { continue; } if (E.res.some(r => r.id.endsWith('/driver_gloves.idf?model'))) break; b = null; } if (!b) throw new Error('F1 25 has no driver model'); const { pack, done } = packer();
  const model = (idf) => { const r = E.res.find(x => x.type === 'GfxModelRes' && x.id.endsWith('/' + idf + '?model')); if (!r) throw new Error('F1 25 has no driver model'); return skeleton(fragOf(b, E, r.frags[0])); };
  const body = model('driver_body_v2_male.idf'), gl = model('driver_gloves.idf'), at = new Map(body.N.map((x, i) => [x.name, i])), read = meshReader(b, E, pack);
  const hand = (j) => at.get(gl.N[gl.joint(j)]?.name) ?? 0; // (the gloves have a skeleton of their own: the same bones, numbered their own way)
  const J = { bones: body.N.map(x => ({ n: x.name, up: x.parent, p: x.p, q: x.q, s: x.s })), ib: pack(new Float32Array(body.N.flatMap(x => x.ib))), lods: [] };
  for (const lod of [0, 1]) { const had = new Set(); J.lods.push([...read('/driver_body_v2_male.idf', body.joint, false, lod, DRV_WEAR), ...read('/driver_gloves.idf', hand, false, lod, new Set(['gloves']))].filter(p => !had.has(p.name) && had.add(p.name))); } // (the harness comes twice: once is enough)
  J.bin = done(); return J;
}
/** A team's suit, gloves and harness (and the HANS device everyone has): own, if they're the team's own pictures (else the plain ones, to paint). */
// (suit: the game's '2025-mercedes', or an older season's from an add-on, the team's 'cs16-mercedes' or a driver's own
// 'cs22-ferrari_charles_leclerc', read with the game's archive it's laid over)
function driverKit(game, dir, suit) {
  const { gameTexture } = require('./helmet-editor')({ dataDir: () => dir }), root = path.join(game, '2025_asset_groups'), SF = suit ? SW.suitFiles(suit) : null, look = (p) => SW.where(game, p);
  let L = []; try { if (SF) L = [...(SF.own ? SW.layered(game, SF.own) : []), ...SW.layered(game, SF.base)].map(b => ({ b, E: readErp(b) })); } catch { L = []; }
  const own = L.length > 0; if (!own) { const b = fs.readFileSync(path.join(root, 'livery_package', 'tier_common_suit.erp')); L = [{ b, E: readErp(b) }]; } const { pack, done } = packer(), J = { own, tex: {} }, pre = own ? SF.team : 'charname';
  // (the picture a material paints with, from the first archive that has the material: an add-on's own, else the game's)
  const matTex = (nm) => { if (!own) return null; for (const A of L) { const r = A.E.res.find(x => x.type === 'GfxMaterialRes' && x.id.endsWith('/' + nm + '.material') && !/charname|template/.test(x.id)); if (!r) continue; const t = (fragOf(A.b, A.E, r.frags[0]).toString('latin1').match(/eaid:\/\/[^\0]+/g) || []).map(x => x.split('/').pop()).find(x => /_d\.tif$/.test(x) && !/^(blank|charname)/.test(x)); if (t) return t.slice(0, -4); } return null; };
  for (const [k, ns, most] of [['suit', [matTex('incar_livery_v2'), pre + '_livery_v2_d', 'charname_livery_v2_d'], 1024], ['gloves', [matTex('gloves'), pre + '_glove_d', 'charname_glove_d'], 512], ['harness', [matTex('harness'), pre + '_harness_v2_d', 'charname_harness_v2_d'], 512], ['hans', ['charname_hans_device_v2_d'], 512]])
    for (const n of ns.filter(Boolean)) { let x = null; for (const A of L) if ((x = gameTexture(look, A.b, A.E, n, most))) break; if (x) { J.tex[k] = { fmt: x.fmt, w: x.w, h: x.h, lv: [pack(x.data)] }; break; } }
  J.bin = done(); return J;
}
const DRV_FILE = (y) => `animation_package/scenes/incardriver/${y >= 2026 ? 2026 : y === 2025 ? 2025 : 2024}/incardriver_f1.erp`;
const DRV_BUTTONS = ['drs_activated', 'radio', 'pit_limiter_activate', 'brake_bias_up', 'brake_bias_down', 'ers_activated', 'tyre_mix_dial_change'];
const DRV_SHOWS = ['1st_place_celebration_01', '1st_place_celebration_02', '1st_place_celebration_03', '1st_place_celebration_04', '1st_place_celebration_05', '1st_place_celebration_06', 'gesture_l_angry', 'gesture_r_angry', 'gesture02_l_angry', 'gesture02_r_angry', 'gesture03_l_angry', 'gesture03_r_angry'];
let drvAt = null; // (the last moves archive read)
/**
 * The moves of a team's driver (team: Pitwall's team, or null for the plain car), or with team '*' the gestures every
 * driver has. Each: { n, fps, b: bone names, q: their turns (n x b x 4, in 1/32767) }; the steering also has root (the
 * body's place, n x 3) and wheel (how far the wheel's turned in each picture, radians, from lock to lock).
 */
function driverClips(game, year, team) {
  const { stance, clipTime } = require('./driver-models').lib, { NUM_TEAMS } = require('./helmet-editor').lib; const f = path.join(game, '2025_asset_groups', DRV_FILE(year));
  if (drvAt?.f !== f) { let b; try { b = fs.readFileSync(f); } catch { throw new Error('F1 25 has no drivers’ moves for this season'); } drvAt = { f, b, E: readErp(b) }; } const { b, E } = drvAt;
  const clip = (end) => { const r = E.res.find(x => x.type === 'AnimClip' && x.id.endsWith(end)); return r ? { d: fragOf(b, E, r.frags[0]), D: fragOf(b, E, r.frags[1]) } : null; };
  const { pack, done } = packer();
  const take = (c, fps) => {
    const n = Math.max(1, Math.round(clipTime(c.d) * fps) + 1), S = Array.from({ length: n }, (_, k) => stance(c.d, c.D, k * 30 / fps || 0.001)), keys = Object.keys(S[0].Q), q = new Int16Array(n * keys.length * 4);
    S.forEach((s, k) => keys.forEach((x, j) => { const v = s.Q[x] || S[0].Q[x], l = Math.hypot(...v) || 1; for (let c4 = 0; c4 < 4; c4++) q[(k * keys.length + j) * 4 + c4] = Math.round(v[c4] / l * 32767); }));
    return { n, fps, b: keys, q: pack(q), S };
  };
  const J = { moves: {} };
  if (team === '*') { for (const k of DRV_SHOWS) { const c = clip('clip=driver_' + k); if (c) { const { S, ...o } = take(c, 15); void S; J.moves[k] = o; } } J.bin = done(); return J; }
  const sets = [...new Set(E.res.filter(x => x.type === 'AnimClip' && x.id.includes('/driver_steering_anims/')).map(x => (x.id.match(/driver_in_car_(\w+?)\.idf/) || [])[1]).filter(Boolean))];
  const yy = String(year >= 2026 ? 2026 : year === 2025 ? 2025 : 2024).slice(2), want = String(NUM_TEAMS[team] || '').replace(/_/g, '');
  const set = (want && sets.find(s => s.replace(/^\d{4}_/, '').replace(/_/g, '') === want)) || sets.find(s => s === 'fom_' + yy) || 'generic'; J.set = set;
  const pre = `driver_in_car_${set}.idf?context=animation&clip=`, st = clip(pre + 'driver_steer'), wh = clip(pre + 'steering_steer'); if (!st || !wh) throw new Error('F1 25 has no steering for this car');
  const T = take(st, 30), root = new Float32Array(T.n * 3), wheel = new Float32Array(T.n); let was = null;
  T.S.forEach((s, k) => { const p = s.P.Bip01 || T.S[0].P.Bip01 || [0, 0, 0]; root.set(p, k * 3); const w = stance(wh.d, wh.D, k || 0.001).Q.steering_wheel || [0, 0, 0, 1]; let a = 2 * Math.atan2(w[3] < 0 ? -w[2] : w[2], Math.abs(w[3])); if (was != null) a = was + ((a - was + Math.PI * 3) % (Math.PI * 2) - Math.PI); wheel[k] = was = a; });
  { const mid = Math.round(wheel[T.n >> 1] / (Math.PI * 2)) * Math.PI * 2; for (let k = 0; k < T.n; k++) wheel[k] -= mid; } // (unwound, from one lock to the other, straight ahead near 0)
  const { S, ...steer } = T; void S; J.steer = { ...steer, root: pack(root), wheel: Array.from(wheel) };
  for (const k of DRV_BUTTONS) { const c = clip(pre + 'driver_' + k); if (c) { const { S: S2, ...o } = take(c, 15); void S2; J.moves[k] = o; } }
  J.bin = done(); return J;
}

module.exports = function createTrackModels({ dataDir, findGame }) {
  let worker = null, n = 0; const wait = new Map(); let kept = null; // the last track read, for going back to it
  function ask(m) {
    if (!worker) {
      const w = worker = new Worker(__filename); w.unref(); let idle = null;
      const gone = (e) => { if (worker === w) worker = null; for (const [, q] of wait) q.no(new Error(e?.message || 'The reader stopped')); wait.clear(); };
      w.on('message', (r) => { const q = wait.get(r.n); wait.delete(r.n); if (q) r.error ? q.no(new Error(r.error)) : q.ok(r.r); clearTimeout(idle); if (!wait.size) idle = setTimeout(() => { if (!wait.size && worker === w) { worker = null; w.terminate(); } }, 30000); });
      w.on('error', gone); w.on('exit', () => { if (worker === w) gone(); });
    }
    return new Promise((ok, no) => { m.n = ++n; wait.set(m.n, { ok, no }); worker.postMessage(m); });
  }
  const safe = (fn) => async (...a) => { const game = findGame(); if (!game) return { ok: false, needGame: true, error: 'F1 25 wasn’t found on this PC.' }; try { return await fn(game, ...a); } catch (e) { return { ok: false, error: String(e.message || e) }; } };
  const okTeam = (t) => t && /^\w+$/.test(t) ? t : null;
  return {
    track: safe(async (game, id, name, full) => {
      const f = trackFile(game, String(id), name); if (!f) return { ok: false, none: true, error: 'F1 25 has no 3D track for this circuit.' }; const key = `${f.want}:${f.stamp}${full ? ':full' : ''}`; if (kept?.key === key) return kept.r;
      const r = { ok: true, ...await ask({ kind: 'track', game, id: String(id), name: String(name || ''), full: !!full }) }; kept = { key, r }; return r;
    }),
    engine: safe(async (game, name) => ({ ok: true, ...await ask({ kind: 'engine', game, name }) })),
    crew: safe(async (game, year) => ({ ok: true, ...await ask({ kind: 'crew', game, year: +year || 2026 }) })),
    safetyCar: safe(async (game) => ({ ok: true, ...await ask({ kind: 'safetyCar', game, dir: dataDir() }) })),
    driver: safe(async (game) => ({ ok: true, ...await ask({ kind: 'driver', game }) })),
    driverKit: safe(async (game, suit) => ({ ok: true, ...await ask({ kind: 'driverKit', game, dir: dataDir(), suit: typeof suit === 'string' && /^[a-z0-9]+-[\w-]{1,60}$/.test(suit) ? suit : null }) })),
    driverClips: safe(async (game, year, team) => ({ ok: true, ...await ask({ kind: 'driverClips', game, year: +year || 2026, team: team === '*' ? '*' : okTeam(team) }) })),
    crewKit: safe(async (game, year, team) => ({ ok: true, ...await ask({ kind: 'crewKit', game, dir: dataDir(), year: +year || 2026, team: okTeam(team) }) })),
    crewClip: safe(async (game, year, name) => ({ ok: true, ...await ask({ kind: 'crewClip', game, year: +year || 2026, name: String(name) }) })),
    parcScene: safe(async (game, nn) => ({ ok: true, ...await ask({ kind: 'parcScene', game, nn: /^\d\d$/.test(nn) ? nn : '01' }) })),
    parcKit: safe(async (game, year, team) => ({ ok: true, ...await ask({ kind: 'parcKit', game, year: +year || 2026, team: okTeam(team) }) })),
    car: safe(async (_game, team, year) => ({ ok: true, ...await ask({ kind: 'car', dir: dataDir(), team: okTeam(team), year: team && +year >= 2010 && +year < 2025 ? +year : +year >= 2026 ? 2026 : 2025 }) })), // (an older season's car: from an add-on, by its team slot)
    number: safe(async (_game, team, n, year) => ({ ok: true, ...await ask({ kind: 'number', dir: dataDir(), team: okTeam(team), num: +n, year: +year >= 2026 ? 2026 : 2025 }) })),
    helmet: safe(async (game, who, team, year, kit) => ({ ok: true, ...await ask({ kind: 'helmet', game, dir: dataDir(), who: who && /^[\w-]{1,60}$/.test(who) ? who : null, team: okTeam(team), year: +year || 2026, kit: typeof kit === 'string' && /^[\w-]{1,80}$/.test(kit) ? kit : null }) })),
  };
};
module.exports._build = build; module.exports._open = opener; module.exports._layer = layer; module.exports._helmet = helmet; module.exports._car = car; module.exports._crew = crew; module.exports._crewClip = crewClip; module.exports._crewKit = crewKit; module.exports._safetyCar = safetyCar; module.exports._driver = driver; module.exports._driverKit = driverKit; module.exports._driverClips = driverClips;

if (!isMainThread && parentPort) parentPort.on('message', (m) => { try { const r = m.kind === 'car' ? car(m.dir, m.team, m.year) : m.kind === 'number' ? number(m.dir, m.team, m.num, m.year) : m.kind === 'helmet' ? helmet(m.game, m.dir, m.who, m.team, m.year, m.kit) : m.kind === 'engine' ? engine(m.game, m.name) : m.kind === 'crew' ? crew(m.game, m.year) : m.kind === 'crewKit' ? crewKit(m.game, m.dir, m.year, m.team) : m.kind === 'crewClip' ? crewClip(m.game, m.year, m.name) : m.kind === 'parcScene' ? require('./parc-ferme').parcScene(m.game, m.nn) : m.kind === 'parcKit' ? require('./parc-ferme').parcKit(m.game, m.year, m.team) : m.kind === 'safetyCar' ? safetyCar(m.game, m.dir) : m.kind === 'driver' ? driver(m.game) : m.kind === 'driverKit' ? driverKit(m.game, m.dir, m.suit) : m.kind === 'driverClips' ? driverClips(m.game, m.year, m.team) : build(m.game, m.id, m.name, m.full); parentPort.postMessage({ n: m.n, r }, [r.bin.buffer]); } catch (e) { parentPort.postMessage({ n: m.n, error: String(e.message || e) }); } });
