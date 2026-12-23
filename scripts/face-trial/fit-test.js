/* the fitter tried on heads the model never saw: drawn like a phone video (the same frame and size of face), points found by the app.
   node fit-test.js render <dir>        node fit-test.js fit <dir> <found.json> <model.bin> <embed.json> [K lambda] */
const fs = require('fs'), path = require('path'), F = require('./face-lib.js'), H = require('./head.js'), L = require('./lib.js'), G = require('./geo.js'), { fitFace } = require('./fit.js');
const [, , cmd, dir] = process.argv; const WHO = ['charles_leclerc', 'lando_norris'], YAWS = process.env.DENSE ? Array.from({ length: 27 }, (_, i) => -65 + i * 5) : [-60, -45, -30, -15, 0, 15, 30, 45, 60], CAM = { w: 624, h: 1112, dist: 0.8, fov: 60, pitch: -8 * Math.PI / 180 };
const views = []; for (const who of WHO) for (const yaw of YAWS) views.push({ who, yaw, file: `${who}_${yaw}.png` });
if (cmd === 'render') { fs.mkdirSync(dir, { recursive: true }); for (const who of WHO) { const B = F.getHead(who), tex = H.readTex(B.A, who + '_head_d'), parts = [{ P: B.P, T: B.T, U: B.U, tex }, { P: B.E, T: B.ET, VC: F.eyeColours(B.E) }];
  for (const v of views.filter(x => x.who === who)) { const im = F.draw(parts, F.camera({ ...CAM, yaw: v.yaw * Math.PI / 180 })); fs.writeFileSync(path.join(dir, v.file), L.pngEncode(im.px, im.w, im.h)); } } fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(views)); console.log(views.length); }
if (cmd === 'fit') {
  const found = JSON.parse(fs.readFileSync(process.argv[4], 'utf8')), M = F.loadModel(process.argv[5]), E = JSON.parse(fs.readFileSync(process.argv[6], 'utf8')), K = +(process.argv[7] || 40), lambda = +(process.argv[8] || 1);
  const ref = F.getHead(M.ref), weld = G.normals(ref.P, ref.T).id, nV = ref.P.length / 3, fw = new Float32Array(nV); for (let i = 0; i < nV; i++) fw[i] = F.faceW(ref.U[i * 2], ref.U[i * 2 + 1]);
  const score = (X, T) => { const A = [], B = []; for (let i = 0; i < nV; i++) if (fw[i] > 0.5) { A.push(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]); B.push(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); } const S = G.similarity(Float32Array.from(A), Float32Array.from(B)); let e = 0; for (let i = 0; i < A.length / 3; i++) { const p = G.apply(S, A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); e += Math.hypot(p[0] - B[i * 3], p[1] - B[i * 3 + 1], p[2] - B[i * 3 + 2]); } return { mm: e / (A.length / 3) * 1000, s: S.s }; };
  for (const who of WHO) {
    const truth = F.resample(F.getHead(who), ref, weld), frames = views.filter(v => v.who === who).map(v => { const f = found.find(x => x.file === v.file); return f?.pts && { pts: f.pts, W: CAM.w, H: CAM.h, yaw: v.yaw }; }).filter(Boolean);
    const t0 = Date.now(), R = fitFace({ M, E, ref, frames, K, lambda, f0: +(process.argv[9] || 900), fixF: !!process.argv[9], log: () => {} });
    const fTrue = CAM.h / 2 / Math.tan(CAM.fov * Math.PI / 360);
    console.log(who, frames.length, 'frames', ((Date.now() - t0) / 1000).toFixed(1) + 's', 'f', R.f.toFixed(0), 'true', fTrue.toFixed(0), 'yaws', R.poses.map(p => p.yaw.toFixed(0)).join(' '), 'true', frames.map(f => -f.yaw).join(' '));
    const m0 = score(M.mean, truth), m1 = score(R.shape, truth); console.log('   face error mm: mean head', m0.mm.toFixed(2), 'fitted', m1.mm.toFixed(2), 'scale', m1.s.toFixed(3), '| ls766 itself', score(ref.P, truth).mm.toFixed(2));
  }
}
