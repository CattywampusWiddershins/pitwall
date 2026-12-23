/* The face shape model for "your face": every male head in the game, put on the player's game head's mesh through the texture
   layout they share, and the main ways they differ (principal components). Read from the game, never shipped.
   node model.js <out.bin> [--ref male_ls766] [--leave a,b,c]   (heads to leave out, for testing) */
const fs = require('fs'), path = require('path'), H = require('./head.js'), G = require('./geo.js');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = process.argv[2], REF = arg('--ref', 'male_ls766'), LEAVE = new Set((arg('--leave', '') || '').split(',').filter(Boolean));
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const get = (who) => { const A = H.readHead(who), hc = A.calls.find(c => c.lod === 0 && c.name === 'head_cutscene') || A.calls.find(c => c.lod === 0 && c.name === 'head'); const eyes = A.calls.find(c => c.lod === 0 && c.name === 'eyes');
  return { who, P: A.pos(hc.vbs[0]), U: A.halves(hc.vbs[3], 2), T: hc.tri, E: eyes && A.pos(eyes.vbs[0]) }; };
/* where a place in the texture layout is on a head: the triangle holding it (or the nearest), and where in it */
function uvLocator(B, N = 256) {
  const cells = Array.from({ length: N * N }, () => []);
  for (let t = 0; t < B.T.length; t += 3) { const us = [0, 1, 2].map(k => B.U[B.T[t + k] * 2]), vs = [0, 1, 2].map(k => B.U[B.T[t + k] * 2 + 1]); const x0 = Math.max(0, Math.floor(Math.min(...us) * N)), x1 = Math.min(N - 1, Math.floor(Math.max(...us) * N)), y0 = Math.max(0, Math.floor(Math.min(...vs) * N)), y1 = Math.min(N - 1, Math.floor(Math.max(...vs) * N)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * N + x].push(t); }
  return (u, v) => { const c = cells[Math.min(N - 1, Math.max(0, Math.floor(v * N))) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N)))], hits = []; let best = null, bd = 1e9;
    for (const t of c) { const a = B.T[t], b = B.T[t + 1], d = B.T[t + 2], ax = B.U[a * 2], ay = B.U[a * 2 + 1], bx = B.U[b * 2] - ax, by = B.U[b * 2 + 1] - ay, cx = B.U[d * 2] - ax, cy = B.U[d * 2 + 1] - ay, px = u - ax, py = v - ay, den = bx * cy - by * cx; if (Math.abs(den) < 1e-14) continue;
      const l1 = (px * cy - py * cx) / den, l2 = (bx * py - by * px) / den, l0 = 1 - l1 - l2, out = Math.max(0, -l0, -l1, -l2); const L = [Math.max(0, l0), Math.max(0, l1), Math.max(0, l2)], s = L[0] + L[1] + L[2]; const h = [a, b, d, L[0] / s, L[1] / s, L[2] / s];
      if (out < 1e-6) hits.push(h); if (out < bd) { bd = out; best = h; } }
    return hits.length ? hits : bd < 0.02 ? [best] : []; };
}
const at = (B, h) => [0, 1, 2].map(k => B.P[h[0] * 3 + k] * h[3] + B.P[h[1] * 3 + k] * h[4] + B.P[h[2] * 3 + k] * h[5]);
/* the two eyeballs: centre and size of each (left and right by x) */
const eyeballs = (E) => { const L = [], R = []; for (let i = 0; i < E.length; i += 3) (E[i] > 0 ? L : R).push([E[i], E[i + 1], E[i + 2]]); const a = G.sphereFit(L), b = G.sphereFit(R); return [...a.c, ...b.c]; };

const ref = get(REF), nV = ref.P.length / 3, weld = G.normals(ref.P, ref.T).id, groups = new Map();
for (let i = 0; i < nV; i++) { if (!groups.has(weld[i])) groups.set(weld[i], []); groups.get(weld[i]).push(i); }
const names = fs.readdirSync(path.join(H.GAME, H.HEADS)).map(f => f.replace(/\.erp$/, '')).filter(n => !/^female_|^mannequin|_malerig$|^callie_mayer/.test(n) && !LEAVE.has(n));
const D = nV * 3 + 6, rows = [], used = [], err = [];
for (const who of names) {
  let B; try { B = get(who); } catch (e) { log('skip', who, e.message.slice(0, 60)); continue; } if (!B.E) { log('skip', who, 'no eyes'); continue; }
  const loc = uvLocator(B), X = new Float32Array(D), cand = new Array(nV);
  for (let i = 0; i < nV; i++) cand[i] = loc(ref.U[i * 2], ref.U[i * 2 + 1]).map(h => at(B, h));
  /* a place on a seam has two or more places in the layout: the one the others agree with best (the same in each) */
  let bad = 0;
  for (const g of groups.values()) { const all = g.flatMap(i => cand[i]); if (!all.length) { bad++; continue; } let pick = all[0], bs = 1e9; for (const p of all) { let s = 0; for (const q of all) s += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (s < bs) { bs = s; pick = p; } } for (const i of g) X.set(pick, i * 3); }
  if (bad) { log('skip', who, bad, 'places not found'); continue; }
  X.set(eyeballs(B.E), nV * 3);
  let d = 0; for (let i = 0; i < nV; i++) d += Math.hypot(X[i * 3] - ref.P[i * 3], X[i * 3 + 1] - ref.P[i * 3 + 1], X[i * 3 + 2] - ref.P[i * 3 + 2]); err.push([who, d / nV * 1000]);
  rows.push(X); used.push(who);
}
log(rows.length, 'heads'); err.sort((a, b) => b[1] - a[1]); log('furthest from', REF, err.slice(0, 6).map(([w, d]) => w + ' ' + d.toFixed(1) + 'mm').join(', '));
/* principal components through the heads' own N x N products */
const N = rows.length, mean = new Float64Array(D); for (const X of rows) for (let j = 0; j < D; j++) mean[j] += X[j] / N;
const C = rows.map(X => { const c = new Float64Array(D); for (let j = 0; j < D; j++) c[j] = X[j] - mean[j]; return c; });
const Gm = Array.from({ length: N }, () => new Float64Array(N)); for (let a = 0; a < N; a++) for (let b = a; b < N; b++) { let s = 0; const x = C[a], y = C[b]; for (let j = 0; j < D; j++) s += x[j] * y[j]; Gm[a][b] = Gm[b][a] = s; }
function jacobi(A) { const n = A.length, V = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
  for (let sweep = 0; sweep < 60; sweep++) { let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2; if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(A[p][q]) < 1e-30) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; } for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; } } }
  return { val: A.map((r, i) => r[i]), V }; }
const { val, V } = jacobi(Gm.map(r => Float64Array.from(r))), order = val.map((v, i) => i).sort((a, b) => val[b] - val[a]);
const K = Math.min(N - 1, +arg('--k', 60)), comps = [], sig = [];
let tot = 0; for (const i of order) tot += Math.max(0, val[i]); let acc = 0; const share = [];
for (let k = 0; k < K; k++) { const i = order[k], l = Math.max(1e-12, val[i]), s = Math.sqrt(l / (N - 1)); const u = new Float32Array(D); for (let a = 0; a < N; a++) { const w = V[a][i] / Math.sqrt(l); if (!w) continue; const x = C[a]; for (let j = 0; j < D; j++) u[j] += w * x[j]; } /* unit length */
  for (let j = 0; j < D; j++) u[j] *= s; /* one unit = one standard deviation */ comps.push(u); sig.push(s); acc += l; share.push((acc / tot * 100).toFixed(0)); }
log('components', K, 'sd (mm, rms per place):', sig.slice(0, 8).map(s => (s * 1000 / Math.sqrt(nV)).toFixed(2)).join(' '), 'share', [1, 5, 10, 20, 40, K].map(k => k + ':' + share[k - 1] + '%').join(' '));
/* written: header json, then the mean and the components as float32 */
const head = Buffer.from(JSON.stringify({ ref: REF, nV, D, K, heads: used })); const hb = Buffer.alloc(4); hb.writeUInt32LE(head.length);
const body = Buffer.alloc((1 + K) * D * 4); const f = new Float32Array(body.buffer, body.byteOffset, (1 + K) * D); f.set(Float32Array.from(mean), 0); comps.forEach((u, k) => f.set(u, (k + 1) * D));
fs.writeFileSync(OUT, Buffer.concat([hb, head, body])); log('wrote', OUT, (body.length / 1e6).toFixed(1) + ' MB');
