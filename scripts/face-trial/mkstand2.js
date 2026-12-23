/*
  A harder stand-in for a head made from photos: a game head scanned again from the inside (rays from a point in the
  skull), so its mesh, its texture layout (wrapped round like a can's label) and its way up all differ from the game's,
  as a FaceBuilder or photo-scan head would. Optionally made a different shape (wider, a longer face) with --other.
  It also writes, for every vertex, where it came from in the game's own texture layout (stand2.truth.bin), so a fit
  can be scored: a face point that lands on the right part of the other face has the same place in both layouts.
  Usage: node mkstand2.js [game head] [--other]   (writes stand2.obj, stand2.png, stand2.truth.bin)
*/
const fs = require('fs'), L = require('./lib.js'), { readHead, readTex } = require('./head.js'), G = require('./geo.js');
const who = process.argv.slice(2).find(a => !a.startsWith('--')) || 'lewis_hamilton', other = process.argv.includes('--other'), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const A = readHead(who), tex = readTex(A, who + '_head_d');
/* the surface: the head (with its texture places) and the eyes (no texture place: drawn white) */
const parts = A.calls.filter(c => c.lod === 0 && (c.name === 'head_cutscene' || c.name === 'eyes'));
const P = [], U = [], T = [], eye = []; for (const c of parts) { const Q = A.pos(c.vbs[0]), UV = A.halves(c.vbs[3], 2), o = P.length / 3; for (let i = 0; i < Q.length; i++) P.push(Q[i]); for (let i = 0; i < Q.length / 3; i++) U.push(UV[i * 2], UV[i * 2 + 1]); for (let i = 0; i < c.tri.length; i++) T.push(c.tri[i] + o); for (let i = 0; i < c.tri.length / 3; i++) eye.push(c.name === 'eyes'); }
let ymax = -1e9; for (let i = 1; i < P.length; i += 3) ymax = Math.max(ymax, P[i]);
const top = [], C = [0, 0, 0]; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > ymax - 0.2) top.push(i); for (const i of top) for (let c = 0; c < 3; c++) C[c] += P[i + c] / top.length; C[1] -= 0.02;
log(who, P.length / 3, 'vertices; centre', C.map(v => v.toFixed(3)).join(' '));
/* triangles binned by direction from the centre */
const BT = 360, BP = 180, bins = Array.from({ length: BT * BP }, () => []), ang = (x, y, z) => { const dx = x - C[0], dy = y - C[1], dz = z - C[2]; return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))]; };
for (let t = 0; t < T.length / 3; t++) {
  const a = [0, 1, 2].map(k => ang(P[T[t * 3 + k] * 3], P[T[t * 3 + k] * 3 + 1], P[T[t * 3 + k] * 3 + 2])); let th = a.map(x => x[0]); if (Math.max(...th) - Math.min(...th) > Math.PI) th = th.map(x => x < 0 ? x + 2 * Math.PI : x);
  const ph = a.map(x => x[1]), i0 = Math.floor((Math.min(...th) + Math.PI) / (2 * Math.PI) * BT) - 1, i1 = Math.floor((Math.max(...th) + Math.PI) / (2 * Math.PI) * BT) + 1, j0 = Math.max(0, Math.floor((Math.min(...ph) + Math.PI / 2) / Math.PI * BP) - 1), j1 = Math.min(BP - 1, Math.floor((Math.max(...ph) + Math.PI / 2) / Math.PI * BP) + 1);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[(((i % BT) + BT) % BT) * BP + j].push(t);
}
/* the farthest place a ray from the centre meets the surface: { p, uv (game layout), eye } */
function cast(th, ph) {
  const d = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)], bi = Math.floor((th + Math.PI) / (2 * Math.PI) * BT) % BT, bj = Math.min(BP - 1, Math.floor((ph + Math.PI / 2) / Math.PI * BP)); let best = null;
  for (const t of bins[bi * BP + bj]) {
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [C[0] - P[a], C[1] - P[a + 1], C[2] - P[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (r <= 0 || (best && r <= best.r)) continue;
    const w = 1 - u - v, A_ = T[t * 3], B_ = T[t * 3 + 1], C_ = T[t * 3 + 2]; best = { r, t, p: [C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r], uv: [w * U[A_ * 2] + u * U[B_ * 2] + v * U[C_ * 2], w * U[A_ * 2 + 1] + u * U[B_ * 2 + 1] + v * U[C_ * 2 + 1]], eye: eye[t] };
  }
  return best;
}
/* the new mesh: a grid of directions, wrapped round, from under the chin to near the top; the seam at the back */
const NT = 288, NP = 170, PH0 = -1.4, PH1 = 1.45, idx = new Int32Array((NT + 1) * NP).fill(-1), V = [], VT = [], truth = [];
const dirOf = (i, j) => [i / NT * 2 * Math.PI - Math.PI, PH0 + (PH1 - PH0) * j / (NP - 1)];
for (let j = 0; j < NP; j++) for (let i = 0; i <= NT; i++) { const [th, ph] = dirOf(i, j), h = cast(th, ph); if (!h) continue; V.push(h.p); VT.push([i / NT, j / (NP - 1)]); truth.push(h.eye ? [-1, -1] : h.uv); idx[i * NP + j] = V.length - 1; } /* (the seam column twice: once each side, with its own texture place) */
const at = (i, j) => idx[i * NP + j], F = [];
for (let j = 0; j + 1 < NP; j++) for (let i = 0; i < NT; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if (a < 0 || b < 0 || c < 0 || d < 0) continue; const l = (p, q) => Math.hypot(V[p][0] - V[q][0], V[p][1] - V[q][1], V[p][2] - V[q][2]); if (Math.max(l(a, b), l(b, c), l(c, d), l(d, a)) > 0.03) continue; F.push([a, b, c], [a, c, d]); }
log('new mesh', V.length, 'vertices', F.length, 'triangles');
/* a different person: a wider head, a longer lower face, a bigger nose (moved smoothly, the truth goes with each point) */
if (other) for (const p of V) { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], low = 1 / (1 + Math.exp((y + 0.03) / 0.015)), nose = Math.exp(-((x / 0.025) ** 2 + ((y + 0.025) / 0.03) ** 2)) * Math.max(0, z / 0.1);
  p[0] = C[0] + x * 1.06; p[1] = C[1] + y - 0.008 * low; p[2] = C[2] + z + 0.006 * nose; }
/* its texture: a ray for every pixel, coloured from the game texture (or white for an eye) */
const TW = 2048, TH = 1024, px = Buffer.alloc(TW * TH * 4, 255);
for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const th = (x + 0.5) / TW * 2 * Math.PI - Math.PI, ph = PH0 + (PH1 - PH0) * (1 - (y + 0.5) / TH), h = cast(th, ph), k = (y * TW + x) * 4; if (!h) { px[k] = 40; px[k + 1] = 40; px[k + 2] = 40; continue; } const c = h.eye ? [225, 222, 215] : G.sample(tex, h.uv[0], h.uv[1]); px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; }
log('texture', TW + 'x' + TH);
/* written as a Blender export would be: Z up, the face looking down -Y, metres, turned 40 degrees and moved */
const yaw = 0.7, cs = Math.cos(yaw), sn = Math.sin(yaw), out = ['# stand-in head, scanned again from the inside', 'o head'];
for (const p of V) { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], bx = x, by = -z, bz = y; out.push(`v ${(bx * cs - by * sn + 0.21).toFixed(5)} ${(bx * sn + by * cs - 0.05).toFixed(5)} ${(bz + 0.9).toFixed(5)}`); }
for (const t of VT) out.push(`vt ${t[0].toFixed(5)} ${t[1].toFixed(5)}`);
for (const f of F) out.push('f ' + f.map(v => `${v + 1}/${v + 1}`).join(' '));
fs.writeFileSync('stand2.obj', out.join('\n')); fs.writeFileSync('stand2.png', L.pngEncode(px, TW, TH)); fs.writeFileSync('stand2.truth.bin', Buffer.from(new Float32Array(truth.flat()).buffer));
log('written stand2.obj, stand2.png, stand2.truth.bin');
