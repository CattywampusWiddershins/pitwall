/* "Your face": helpers shared by the trial's scripts (model.js, points.js, fit.js) */
const fs = require('fs'), H = require('./head.js'), G = require('./geo.js');
/** a head as drawn: the skin mesh, its texture layout, the eyeballs */
const getHead = (who) => { const A = H.readHead(who), hc = A.calls.find(c => c.lod === 0 && c.name === 'head_cutscene') || A.calls.find(c => c.lod === 0 && c.name === 'head'), eyes = A.calls.find(c => c.lod === 0 && c.name === 'eyes');
  return { who, A, P: A.pos(hc.vbs[0]), U: A.halves(hc.vbs[3], 2), T: hc.tri, E: eyes && A.pos(eyes.vbs[0]), ET: eyes && eyes.tri, EU: eyes && A.halves(eyes.vbs[3], 2) }; };
/** where a place in the shared texture layout is on a mesh: [a, b, c, la, lb, lc] for each triangle holding it (or the nearest) */
function uvLocator(B, N = 256) {
  const cells = Array.from({ length: N * N }, () => []);
  for (let t = 0; t < B.T.length; t += 3) { const us = [0, 1, 2].map(k => B.U[B.T[t + k] * 2]), vs = [0, 1, 2].map(k => B.U[B.T[t + k] * 2 + 1]); const x0 = Math.max(0, Math.floor(Math.min(...us) * N)), x1 = Math.min(N - 1, Math.floor(Math.max(...us) * N)), y0 = Math.max(0, Math.floor(Math.min(...vs) * N)), y1 = Math.min(N - 1, Math.floor(Math.max(...vs) * N)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * N + x].push(t); }
  return (u, v) => { const c = cells[Math.min(N - 1, Math.max(0, Math.floor(v * N))) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N)))], hits = []; let best = null, bd = 1e9;
    for (const t of c) { const a = B.T[t], b = B.T[t + 1], d = B.T[t + 2], ax = B.U[a * 2], ay = B.U[a * 2 + 1], bx = B.U[b * 2] - ax, by = B.U[b * 2 + 1] - ay, cx = B.U[d * 2] - ax, cy = B.U[d * 2 + 1] - ay, px = u - ax, py = v - ay, den = bx * cy - by * cx; if (Math.abs(den) < 1e-14) continue;
      const l1 = (px * cy - py * cx) / den, l2 = (bx * py - by * px) / den, l0 = 1 - l1 - l2, out = Math.max(0, -l0, -l1, -l2), L = [Math.max(0, l0), Math.max(0, l1), Math.max(0, l2)], s = L[0] + L[1] + L[2], h = [a, b, d, L[0] / s, L[1] / s, L[2] / s];
      if (out < 1e-6) hits.push(h); if (out < bd) { bd = out; best = h; } }
    return hits.length ? hits : bd < 0.02 ? [best] : []; };
}
const atBary = (P, h) => [0, 1, 2].map(k => P[h[0] * 3 + k] * h[3] + P[h[1] * 3 + k] * h[4] + P[h[2] * 3 + k] * h[5]);
/** the shape model: { ref, nV, D, K, heads, mean Float32Array D, comp(k) Float32Array D (one standard deviation) } */
function loadModel(file) { const b = fs.readFileSync(file), n = b.readUInt32LE(0), M = JSON.parse(b.toString('utf8', 4, 4 + n)), f = new Float32Array(b.buffer.slice(b.byteOffset + 4 + n, b.byteOffset + b.length));
  M.mean = f.subarray(0, M.D); M.comp = (k) => f.subarray((k + 1) * M.D, (k + 2) * M.D); return M; }
/** a camera: turned by yaw (round the head) and pitch (from above), dist away from at, looking at it. OpenCV-style: x right, y down, z ahead */
function camera({ yaw = 0, pitch = 0, dist = 0.6, at = [0, 1.585, 0.01], fov = 24, w = 768, h = 960 } = {}) {
  const eye = [at[0] + Math.sin(yaw) * Math.cos(pitch) * dist, at[1] + Math.sin(pitch) * dist, at[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
  const F = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], fl = Math.hypot(...F); for (let i = 0; i < 3; i++) F[i] /= fl;
  const Rr = [-F[2], 0, F[0]], rl = Math.hypot(...Rr); for (let i = 0; i < 3; i++) Rr[i] /= rl; const Up = [Rr[1] * F[2] - Rr[2] * F[1], Rr[2] * F[0] - Rr[0] * F[2], Rr[0] * F[1] - Rr[1] * F[0]];
  /* world to camera: rows x = right, y = down, z = ahead */
  const R = [Rr[0], Rr[1], Rr[2], -Up[0], -Up[1], -Up[2], F[0], F[1], F[2]], t = [0, 1, 2].map(r => -(R[r * 3] * eye[0] + R[r * 3 + 1] * eye[1] + R[r * 3 + 2] * eye[2]));
  return { R, t, f: 1 / Math.tan(fov * Math.PI / 360) * h / 2, cx: w / 2, cy: h / 2, w, h, eye };
}
const project = (C, x, y, z) => { const X = C.R[0] * x + C.R[1] * y + C.R[2] * z + C.t[0], Y = C.R[3] * x + C.R[4] * y + C.R[5] * z + C.t[1], Z = C.R[6] * x + C.R[7] * y + C.R[8] * z + C.t[2]; return [C.cx + C.f * X / Z, C.cy + C.f * Y / Z, Z]; };
/** meshes drawn by a camera: parts [{ P, T, U, tex, col, VC (colour per place), N }]; returns the picture and, for each pixel, what it shows
    (part, triangle, where in it) */
function draw(parts, C, { bg = [128, 130, 134], light = [-0.4, 0.5, 0.75], amb = 0.38, ids = false } = {}) {
  const { w, h } = C, px = Buffer.alloc(w * h * 4), zb = new Float32Array(w * h).fill(Infinity), part = ids ? new Int8Array(w * h).fill(-1) : null, tri = ids ? new Int32Array(w * h).fill(-1) : null, b0 = ids ? new Float32Array(w * h) : null, b1 = ids ? new Float32Array(w * h) : null;
  for (let i = 0; i < w * h; i++) { px[i * 4] = bg[0]; px[i * 4 + 1] = bg[1]; px[i * 4 + 2] = bg[2]; px[i * 4 + 3] = 255; }
  const Lt = light.map(v => v / Math.hypot(...light));
  parts.forEach((M, pi) => {
    const n = M.P.length / 3, S = new Float32Array(n * 3), N = M.N || G.normals(M.P, M.T).N; for (let i = 0; i < n; i++) S.set(project(C, M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]), i * 3);
    for (let t = 0; t < M.T.length; t += 3) {
      const a0 = M.T[t], b0_ = M.T[t + 1], c0 = M.T[t + 2], A = a0 * 3, B = b0_ * 3, Cc = c0 * 3; if (!(S[A + 2] > 0.05 && S[B + 2] > 0.05 && S[Cc + 2] > 0.05)) continue;
      const x0 = S[A], y0 = S[A + 1], x1 = S[B], y1 = S[B + 1], x2 = S[Cc], y2 = S[Cc + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!M.both && ar >= 0) continue; if (ar === 0) continue; /* (facing away: y runs down the picture) */
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))), minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const qx = x + 0.5, qy = y + 0.5, l0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) / ar, l1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) / ar, l2 = 1 - l0 - l1; if (l0 < 0 || l1 < 0 || l2 < 0) continue;
        const iz = l0 / S[A + 2] + l1 / S[B + 2] + l2 / S[Cc + 2], z = 1 / iz, k = y * w + x; if (z >= zb[k]) continue; zb[k] = z;
        const p0 = l0 / S[A + 2] * z, p1 = l1 / S[B + 2] * z, p2 = l2 / S[Cc + 2] * z; /* (perspective-correct) */
        const nx = p0 * N[A] + p1 * N[B] + p2 * N[Cc], ny = p0 * N[A + 1] + p1 * N[B + 1] + p2 * N[Cc + 1], nz = p0 * N[A + 2] + p1 * N[B + 2] + p2 * N[Cc + 2], q = Math.hypot(nx, ny, nz) || 1, lam = amb + 0.72 * Math.max(0, (nx * Lt[0] + ny * Lt[1] + nz * Lt[2]) / q);
        let col = M.col || [200, 200, 200];
        if (M.VC) col = [0, 1, 2].map(c => p0 * M.VC[a0 * 3 + c] + p1 * M.VC[b0_ * 3 + c] + p2 * M.VC[c0 * 3 + c]);
        else if (M.tex) col = G.sample(M.tex, p0 * M.U[a0 * 2] + p1 * M.U[b0_ * 2] + p2 * M.U[c0 * 2], p0 * M.U[a0 * 2 + 1] + p1 * M.U[b0_ * 2 + 1] + p2 * M.U[c0 * 2 + 1]);
        px[k * 4] = Math.min(255, col[0] * lam); px[k * 4 + 1] = Math.min(255, col[1] * lam); px[k * 4 + 2] = Math.min(255, col[2] * lam);
        if (ids) { part[k] = pi; tri[k] = t / 3; b0[k] = p0; b1[k] = p1; }
      }
    }
  });
  return { w, h, px, zb, part, tri, b0, b1 };
}
/** eyeballs painted: white, an iris and a pupil looking ahead (+z), per place */
function eyeColours(E, iris = [92, 64, 40]) { const n = E.length / 3, VC = new Float32Array(n * 3), L = [], R = []; for (let i = 0; i < n; i++) (E[i * 3] > 0 ? L : R).push(i);
  for (const S of [L, R]) { const s = G.sphereFit(S.map(i => [E[i * 3], E[i * 3 + 1], E[i * 3 + 2]])); for (const i of S) { const d = [E[i * 3] - s.c[0], E[i * 3 + 1] - s.c[1], E[i * 3 + 2] - s.c[2]], a = Math.acos(Math.max(-1, Math.min(1, d[2] / (Math.hypot(...d) || 1)))); const col = a < 0.2 ? [12, 10, 10] : a < 0.5 ? iris : a < 0.58 ? iris.map(v => v * 0.6) : [232, 226, 220]; VC.set(col, i * 3); } }
  return VC; }
/** MediaPipe's face outline points (they follow the edge of the face as seen, so they mean a different place from each side) */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
module.exports = { getHead, uvLocator, atBary, loadModel, camera, project, draw, eyeColours, OVAL };
/** a head put on another's mesh (ref: { P, U, T }) through the shared layout: Float32Array of ref's places (seams agree) and its eyeball centres */
function resample(B, ref, weld) {
  const nV = ref.P.length / 3, loc = uvLocator(B), X = new Float32Array(nV * 3 + 6), cand = new Array(nV), groups = new Map();
  for (let i = 0; i < nV; i++) { cand[i] = loc(ref.U[i * 2], ref.U[i * 2 + 1]).map(h => atBary(B.P, h)); if (!groups.has(weld[i])) groups.set(weld[i], []); groups.get(weld[i]).push(i); }
  for (const g of groups.values()) { const all = g.flatMap(i => cand[i]); if (!all.length) return null; let pick = all[0], bs = 1e9; for (const p of all) { let s = 0; for (const q of all) s += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (s < bs) { bs = s; pick = p; } } for (const i of g) X.set(pick, i * 3); }
  if (B.E) { const Lf = [], Rt = []; for (let i = 0; i < B.E.length; i += 3) (B.E[i] > 0 ? Lf : Rt).push([B.E[i], B.E[i + 1], B.E[i + 2]]); X.set([...G.sphereFit(Lf).c, ...G.sphereFit(Rt).c], nV * 3); }
  return X;
}
/** where the face is in the shared layout (1 inside, fading out) */
const faceW = (u, v) => { const r = Math.hypot((u - 0.5) / 0.205, (v - 0.47) / 0.3); if (r <= 1) return 1; if (r >= 1.3) return 0; const x = 1 - (r - 1) / 0.3; return x * x * (3 - 2 * x); };
module.exports.resample = resample; module.exports.faceW = faceW;
