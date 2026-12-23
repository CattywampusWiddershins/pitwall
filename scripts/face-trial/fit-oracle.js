/* the fitter given perfect points: the true head's own points (by the learnt places), seen by the true cameras */
const fs = require('fs'), F = require('./face-lib.js'), G = require('./geo.js'), { fitFace } = require('./fit.js');
const [, , modelF, embedF, K = 40, lam = 1, noise = 0] = process.argv; const M = F.loadModel(modelF), E = JSON.parse(fs.readFileSync(embedF, 'utf8')), ref = F.getHead(M.ref), weld = G.normals(ref.P, ref.T).id, nV = ref.P.length / 3, loc = F.uvLocator(ref);
const CAM = { w: 624, h: 1112, dist: 0.8, fov: 60, pitch: -8 * Math.PI / 180 }, YAWS = Array.from({ length: 27 }, (_, i) => -65 + i * 5);
const fw = new Float32Array(nV); for (let i = 0; i < nV; i++) fw[i] = F.faceW(ref.U[i * 2], ref.U[i * 2 + 1]);
const score = (X, T) => { const A = [], B = []; for (let i = 0; i < nV; i++) if (fw[i] > 0.5) { A.push(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]); B.push(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); } const S = G.similarity(Float32Array.from(A), Float32Array.from(B)); let e = 0; for (let i = 0; i < A.length / 3; i++) { const p = G.apply(S, A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); e += Math.hypot(p[0] - B[i * 3], p[1] - B[i * 3 + 1], p[2] - B[i * 3 + 2]); } return e / (A.length / 3) * 1000; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
for (const who of ['charles_leclerc', 'lando_norris']) {
  const truth = F.resample(F.getHead(who), ref, weld);
  const frames = YAWS.map(yaw => { const C = F.camera({ ...CAM, yaw: yaw * Math.PI / 180 }), pts = new Float32Array(478 * 3); const Y = E.yaws; let b = 0; while (b < Y.length - 2 && yaw > Y[b + 1]) b++; const w = Math.max(0, Math.min(1, (yaw - Y[b]) / (Y[b + 1] - Y[b])));
    for (const p of E.points.slice(0, 468)) { const at = (a) => { if (!a) return null; const h = loc(a[0], a[1])[0]; return h && F.atBary(truth, h); }; const A = at(p.by[b]), B = at(p.by[b + 1]); const X = A && B ? A.map((v, q) => v * (1 - w) + B[q] * w) : A || B; if (!X) continue; const s = F.project(C, ...X); pts[p.j * 3] = s[0] + noise * gauss(); pts[p.j * 3 + 1] = s[1] + noise * gauss(); }
    return { pts, W: CAM.w, H: CAM.h }; });
  const R = fitFace({ M, E, ref, frames, K: +K, lambda: +lam, f0: 963, fixF: true });
  console.log(who, 'oracle noise', noise, 'px: mean head', score(M.mean, truth).toFixed(2), 'fitted', score(R.shape, truth).toFixed(2), 'rms', (R.rms.reduce((a, v) => a + v, 0) / R.rms.length).toFixed(2));
}
