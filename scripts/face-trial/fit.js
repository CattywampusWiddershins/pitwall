/* "Your face": one head shape (the model's mean and its components) and a camera for each picture, fitted to MediaPipe's points in the pictures.
   fitFace({ M (model), E (embed.json), ref ({ P, U, T } of the model's head), frames: [{ pts (478 x 3 px), W, H }], K, lambda, f0 })
   -> { c, f, poses: [{ R, t, yaw }], shape (Float32Array D), rms (px per frame) } */
const F = require('./face-lib.js');
function prep(M, E, ref) {
  /* each point at each turn: where it is on the model's head, as the mean and each component (3 numbers each) */
  const loc = F.uvLocator(ref), K = M.K, Y = E.yaws, P = [];
  for (const p of E.points.slice(0, 468)) { const by = Y.map((_, b) => { const a = p.by[b]; if (!a) return null; const h = loc(a[0], a[1])[0]; if (!h) return null; const at = (V) => [0, 1, 2].map(q => V[h[0] * 3 + q] * h[3] + V[h[1] * 3 + q] * h[4] + V[h[2] * 3 + q] * h[5]); const m = at(M.mean), Q = new Float32Array(K * 3); for (let k = 0; k < K; k++) Q.set(at(M.comp(k)), k * 3); return { m, Q }; }); P.push({ j: p.j, by, oval: p.oval, w: Math.min(1, (+(process.env.FACE_SD0 || 0.004)) / Math.max(1e-4, p.sd)) }); } /* (points that land in different places on different heads count for less) */
  return { P, Y, K };
}
const rod = (w) => { const th = Math.hypot(...w); if (th < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const k = w.map(v => v / th), c = Math.cos(th), s = Math.sin(th), v = 1 - c; return [c + k[0] * k[0] * v, k[0] * k[1] * v - k[2] * s, k[0] * k[2] * v + k[1] * s, k[1] * k[0] * v + k[2] * s, c + k[1] * k[1] * v, k[1] * k[2] * v - k[0] * s, k[2] * k[0] * v - k[1] * s, k[2] * k[1] * v + k[0] * s, c + k[2] * k[2] * v]; };
const mul3 = (A, B) => { const O = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) O[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return O; };
const yawOf = (R) => Math.atan2(-R[2], -R[8]) * 180 / Math.PI; /* the head's forward (+z) seen by the camera */
function solve(A, b, n) { /* A (n x n, symmetric positive) x = b, Cholesky */ const L = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; if (i === j) { if (s <= 0) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j]; }
  const y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; } const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; } return x; }
function fitFace({ M, E, ref, frames, K = 40, lambda = 1, f0 = null, iters = 40, log = () => {}, fixF = false }) {
  const S = prep(M, E, ref), Kk = Math.min(K, M.K), nF = frames.length, R0 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const c = new Float64Array(Kk); let f = f0 || frames[0].H * 0.75;
  /* a point of a frame at the head's current turn: between the two nearest turns learnt */
  const pointAt = (p, yaw) => { const Y = S.Y; let b = 0; while (b < Y.length - 2 && yaw > Y[b + 1]) b++; let w = (yaw - Y[b]) / (Y[b + 1] - Y[b]); w = Math.max(0, Math.min(1, w)); let A = p.by[b], B = p.by[b + 1]; if (!A && !B) return null; if (!A) { A = B; w = 1; } if (!B) { B = A; w = 0; }
    const m = [0, 1, 2].map(q => A.m[q] * (1 - w) + B.m[q] * w); const Q = (k, q) => A.Q[k * 3 + q] * (1 - w) + B.Q[k * 3 + q] * w; for (let k = 0; k < Kk; k++) for (let q = 0; q < 3; q++) m[q] += c[k] * Q(k, q); return { X: m, Q }; };
  /* starting cameras: the turn that fits the mean head best, from the face's size and middle */
  const poses = frames.map((fr) => { const bx = fr.box || (() => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let j = 0; j < 468; j++) { x0 = Math.min(x0, fr.pts[j * 3]); x1 = Math.max(x1, fr.pts[j * 3]); y0 = Math.min(y0, fr.pts[j * 3 + 1]); y1 = Math.max(y1, fr.pts[j * 3 + 1]); } return [x0, y0, x1, y1]; })();
    const z = f * 0.15 / Math.max(10, bx[2] - bx[0]), cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2; return { w: [0, 0, 0], t: [(cx - fr.W / 2) * z / f, (cy - fr.H / 2) * z / f - 0.0, z], scale: 100 / Math.max(10, bx[2] - bx[0]), R: null, yaw: 0 }; });
  const setR = (P) => { P.R = mul3(rod(P.w), R0); P.yaw = yawOf(P.R); };
  /* centre the head's own middle: the camera aims near 1.6 m up */
  for (const P of poses) { setR(P); const h = [0, 1.6, 0.02]; const q = [0, 1, 2].map(r => P.R[r * 3] * h[0] + P.R[r * 3 + 1] * h[1] + P.R[r * 3 + 2] * h[2]); P.t = [P.t[0] - q[0], P.t[1] - q[1], P.t[2] - q[2]]; }
  const cost = (onlyPose) => { let s = 0, n = 0; const per = []; frames.forEach((fr, i) => { const P = poses[i]; let e = 0, m = 0; for (const p of S.P) { const a = pointAt(p, P.yaw); if (!a) continue; const X = a.X, q = [0, 1, 2].map(r => P.R[r * 3] * X[0] + P.R[r * 3 + 1] * X[1] + P.R[r * 3 + 2] * X[2] + P.t[r]); const du = fr.W / 2 + f * q[0] / q[2] - fr.pts[p.j * 3], dv = fr.H / 2 + f * q[1] / q[2] - fr.pts[p.j * 3 + 1]; e += du * du + dv * dv; m++; const r = Math.hypot(du, dv) * P.scale * p.w; s += r <= 3 ? r * r : 6 * r - 9; /* (huber at 3% of the face) */ } per.push(Math.sqrt(e / Math.max(1, m))); n += m; }); let pr = 0; if (!onlyPose) for (let k = 0; k < Kk; k++) pr += c[k] * c[k]; return { s: s + lambda * pr, rms: per }; };
  /* Gauss-Newton with damping (Levenberg-Marquardt) over the shape, f and every camera; huber on each point */
  const run = (nK, its, withF) => {
    const nP = nK + (withF ? 1 : 0) + 6 * nF; let mu = 1e-3, cur = cost(false).s;
    for (let it = 0; it < its; it++) {
      const A = new Float64Array(nP * nP), g = new Float64Array(nP);
      frames.forEach((fr, i) => { const P = poses[i], o = nK + (withF ? 1 : 0) + 6 * i, idx = []; for (let k = 0; k < nK; k++) idx.push(k); if (withF) idx.push(nK); for (let q = 0; q < 6; q++) idx.push(o + q); const nI = idx.length, J = new Float64Array(2 * nI);
        for (const p of S.P) { const a = pointAt(p, P.yaw); if (!a) continue; const X = a.X, RX = [0, 1, 2].map(r => P.R[r * 3] * X[0] + P.R[r * 3 + 1] * X[1] + P.R[r * 3 + 2] * X[2]), q = [RX[0] + P.t[0], RX[1] + P.t[1], RX[2] + P.t[2]], iz = 1 / q[2];
          const sw = P.scale * p.w, ru = (fr.W / 2 + f * q[0] * iz - fr.pts[p.j * 3]) * sw, rv = (fr.H / 2 + f * q[1] * iz - fr.pts[p.j * 3 + 1]) * sw, rr = Math.hypot(ru, rv), hw = rr > 3 ? 3 / rr : 1; /* huber at 3% of the face */
          const du = [f * iz, 0, -f * q[0] * iz * iz], dv = [0, f * iz, -f * q[1] * iz * iz]; let col = 0;
          for (let k = 0; k < nK; k++) { const v = [0, 1, 2].map(r => P.R[r * 3] * a.Q(k, 0) + P.R[r * 3 + 1] * a.Q(k, 1) + P.R[r * 3 + 2] * a.Q(k, 2)); J[col * 2] = (du[0] * v[0] + du[2] * v[2]) * sw; J[col * 2 + 1] = (dv[1] * v[1] + dv[2] * v[2]) * sw; col++; }
          if (withF) { J[col * 2] = q[0] * iz * sw; J[col * 2 + 1] = q[1] * iz * sw; col++; }
          /* rotation (left, small): dq = -[RX]x d */ const sk = [[0, RX[2], -RX[1]], [-RX[2], 0, RX[0]], [RX[1], -RX[0], 0]];
          for (let d = 0; d < 3; d++) { const v = [sk[0][d], sk[1][d], sk[2][d]]; J[col * 2] = (du[0] * v[0] + du[2] * v[2]) * sw; J[col * 2 + 1] = (dv[1] * v[1] + dv[2] * v[2]) * sw; col++; }
          for (let d = 0; d < 3; d++) { J[col * 2] = (d === 0 ? du[0] : d === 2 ? du[2] : 0) * sw; J[col * 2 + 1] = (d === 1 ? dv[1] : d === 2 ? dv[2] : 0) * sw; col++; }
          for (let x = 0; x < nI; x++) { const jx = J[x * 2], jy = J[x * 2 + 1]; g[idx[x]] += hw * (jx * ru + jy * rv); for (let y = 0; y <= x; y++) A[idx[x] * nP + idx[y]] += hw * (jx * J[y * 2] + jy * J[y * 2 + 1]); } } });
      for (let x = 0; x < nP; x++) for (let y = 0; y < x; y++) A[y * nP + x] = A[x * nP + y];
      for (let k = 0; k < nK; k++) { A[k * nP + k] += lambda; g[k] += lambda * c[k]; }
      const keep = { c: Float64Array.from(c), f, poses: poses.map(P => ({ t: P.t.slice(), R: P.R, yaw: P.yaw })) }; let ok = false;
      for (let tries = 0; tries < 8 && !ok; tries++) { const B = Float64Array.from(A); for (let x = 0; x < nP; x++) B[x * nP + x] *= 1 + mu; const dx = solve(B, g.map(v => -v), nP); if (!dx) { mu *= 10; continue; }
        for (let k = 0; k < nK; k++) c[k] = keep.c[k] + dx[k]; if (withF) f = keep.f + dx[nK];
        poses.forEach((P, i) => { const o = nK + (withF ? 1 : 0) + 6 * i, d = [dx[o], dx[o + 1], dx[o + 2]]; P.R = mul3(rod(d), keep.poses[i].R); P.w = null; P.t = [keep.poses[i].t[0] + dx[o + 3], keep.poses[i].t[1] + dx[o + 4], keep.poses[i].t[2] + dx[o + 5]]; P.yaw = yawOf(P.R); });
        const nw = cost(false).s; if (nw < cur) { cur = nw; mu = Math.max(1e-6, mu / 3); ok = true; } else { mu *= 8; c.set(keep.c); f = keep.f; poses.forEach((P, i) => Object.assign(P, keep.poses[i])); } }
      if (!ok) { log("   stopped at", it, "mu", mu.toExponential(1)); break; }
    }
    return cur;
  };
  /* the cameras alone first (from several starting turns each), then the shape and the lens as well */
  for (const [i, P] of poses.entries()) { let best = null; for (const y0 of [-60, -30, 0, 30, 60]) { const t0 = P.t.slice(); P.w = [0, -y0 * Math.PI / 180, 0]; setR(P); const sub = { frames: [frames[i]] }; const one = fitFace.__pose(S, frames[i], P, f, pointAt); if (!best || one < best.e) best = { e: one, R: P.R, t: P.t.slice(), yaw: P.yaw }; P.t = t0; } Object.assign(P, best); }
  log('cameras', cost(true).rms.map(v => v.toFixed(1)).join(' '));
  run(0, 15, !fixF); log('lens', f.toFixed(0), 'rms', cost(true).rms.map(v => v.toFixed(1)).join(' '));
  run(Math.min(10, Kk), 15, !fixF); run(Kk, iters, !fixF); const C = cost(false);
  log('shape', 'f', f.toFixed(0), 'rms', C.rms.map(v => v.toFixed(1)).join(' '), '|c|', Math.hypot(...c).toFixed(2));
  const shape = Float32Array.from(M.mean); for (let k = 0; k < Kk; k++) { const u = M.comp(k); for (let j = 0; j < M.D; j++) shape[j] += c[k] * u[j]; }
  /* what is left at each point of each frame (found minus fitted, px): for lining the pictures up when painting */
  const left = frames.map((fr, i) => { const P = poses[i], o = new Float32Array(468 * 2).fill(NaN); for (const p of S.P) { const a = pointAt(p, P.yaw); if (!a) continue; const X = a.X, q = [0, 1, 2].map(r => P.R[r * 3] * X[0] + P.R[r * 3 + 1] * X[1] + P.R[r * 3 + 2] * X[2] + P.t[r]); o[p.j * 2] = fr.pts[p.j * 3] - (fr.W / 2 + f * q[0] / q[2]); o[p.j * 2 + 1] = fr.pts[p.j * 3 + 1] - (fr.H / 2 + f * q[1] / q[2]); } return o; });
  return { c: Array.from(c), f, poses: poses.map(P => ({ R: P.R, t: P.t, yaw: P.yaw })), shape, rms: C.rms, left };
}
/* one camera alone, from a start (a few damped Gauss-Newton steps with numeric slopes) */
fitFace.__pose = (S, fr, P, f, pointAt) => {
  const err = (R, t) => { let e = 0; const yaw = yawOf(R); for (const p of S.P) { const a = pointAt(p, yaw); if (!a) continue; const X = a.X, q = [0, 1, 2].map(r => R[r * 3] * X[0] + R[r * 3 + 1] * X[1] + R[r * 3 + 2] * X[2] + t[r]); const du = fr.W / 2 + f * q[0] / q[2] - fr.pts[p.j * 3], dv = fr.H / 2 + f * q[1] / q[2] - fr.pts[p.j * 3 + 1]; e += Math.min(du * du + dv * dv, 400); } return e; };
  let cur = err(P.R, P.t), step = [0.05, 0.05, 0.05, 0.01, 0.01, 0.03];
  for (let it = 0; it < 60; it++) { let moved = false; for (let d = 0; d < 6; d++) for (const s of [1, -1]) { const R = d < 3 ? mul3(rod([0, 1, 2].map(q => q === d ? s * step[d] : 0)), P.R) : P.R, t = P.t.slice(); if (d >= 3) t[d - 3] += s * step[d]; const e = err(R, t); if (e < cur) { cur = e; P.R = R; P.t = t; moved = true; } } if (!moved) step = step.map(v => v / 2); if (step[0] < 1e-4) break; }
  P.yaw = yawOf(P.R); return cur;
};
module.exports = { fitFace, prep };
