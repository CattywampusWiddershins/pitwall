/* "Your face" from a video turning round: the shape and a camera for each frame. node fit-me.js <points.json> <model.bin> <embed.json> <out.json> [f] [--from s] [--to s] [--every n] [--free-lens]
   --free-lens lets the fit find the lens (f is then only where it starts). Only frames between --from and --to (seconds; default from 6.6) that are sharp enough are used, every second one (--every).
   Frames that fit badly (twice the usual) are dropped and the rest fitted again. */
const fs = require('fs'), F = require('./face-lib.js'), { fitFace } = require('./fit.js');
const FREE = process.argv.includes('--free-lens'), opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; }, T0 = opt('from', 6.6), T1 = opt('to', Infinity), EVERY = Math.max(1, opt('every', 2));
const [, , ptsF, modelF, embedF, outF, f0] = process.argv.filter((a, i, A) => !a.startsWith('--') && !['--from', '--to', '--every'].includes(A[i - 1])); const V = JSON.parse(fs.readFileSync(ptsF, 'utf8')), M = F.loadModel(modelF), E = JSON.parse(fs.readFileSync(embedF, 'utf8')), ref = F.getHead(M.ref);
let pick = V.frames.filter(fr => fr.t >= T0 && fr.t <= T1 && fr.pts && fr.sharp >= 25).filter((_, i) => i % EVERY === 0).map(fr => ({ t: fr.t, pts: Float32Array.from(fr.pts), W: V.W, H: V.H, box: fr.box }));
const f = +(f0 || 650); let R = fitFace({ M, E, ref, frames: pick, K: 40, lambda: 3, f0: f, fixF: !FREE });
const med = R.rms.slice().sort((a, b) => a - b)[R.rms.length >> 1], bad = pick.filter((_, i) => R.rms[i] > 2 * med); console.log('rms median', med.toFixed(2), 'dropped', bad.map(b => b.t).join(' ') || 'none');
if (bad.length) { pick = pick.filter((_, i) => R.rms[i] <= 2 * med); R = fitFace({ M, E, ref, frames: pick, K: 40, lambda: 3, f0: f, fixF: !FREE }); }
console.log('lens', R.f.toFixed(0), 'frames', pick.length, 'rms', R.rms.map(v => v.toFixed(1)).join(' '));
fs.writeFileSync(outF, JSON.stringify({ f: R.f, c: R.c, frames: pick.map((fr, i) => ({ t: fr.t, R: R.poses[i].R, t3: R.poses[i].t, yaw: R.poses[i].yaw, rms: R.rms[i], left: Array.from(R.left[i], v => Number.isFinite(v) ? Math.round(v * 100) / 100 : null) })), shape: Buffer.from(R.shape.buffer).toString('base64'), W: V.W, H: V.H }));
