/* "Your face": the painted head beside the video, from the same cameras, and turned round on its own.
   node preview.js <fit.json> <frames dir> <head_d.png> <out.png> [t,t,...] */
const fs = require('fs'), path = require('path'), F = require('./face-lib.js'), L = require('./lib.js'), G = require('./geo.js');
const [, , fitF, frDir, texF, outF, tsA] = process.argv; const FIT = JSON.parse(fs.readFileSync(fitF, 'utf8')), shape = new Float32Array(Buffer.from(FIT.shape, 'base64').buffer.slice(0)), ref = F.getHead('male_ls766'), nV = ref.P.length / 3;
const P1 = shape.subarray(0, nV * 3), tex = L.pngDecode(fs.readFileSync(texF)); tex.w = tex.w; /* (G.sample reads w, h, px) */
/* the eyeballs moved with the fitted eye places */
const E1 = Float32Array.from(ref.E), c0 = (() => { const Lf = [], Rt = []; for (let i = 0; i < ref.E.length; i += 3) (ref.E[i] > 0 ? Lf : Rt).push([ref.E[i], ref.E[i + 1], ref.E[i + 2]]); return [G.sphereFit(Lf).c, G.sphereFit(Rt).c]; })(), c1 = [Array.from(shape.subarray(nV * 3, nV * 3 + 3)), Array.from(shape.subarray(nV * 3 + 3, nV * 3 + 6))];
for (let i = 0; i < E1.length; i += 3) { const s = E1[i] > 0 ? 0 : 1; for (let q = 0; q < 3; q++) E1[i + q] += c1[s][q] - c0[s][q]; }
const parts = [{ P: P1, T: ref.T, U: ref.U, tex }, { P: E1, T: ref.ET, VC: F.eyeColours(E1, [88, 70, 52]) }];
const want = tsA ? tsA.split(',').map(Number) : null; const pick = want ? want.map(t => FIT.frames.find(f => Math.abs(f.t - t) < 0.05)).filter(Boolean) : [-55, -30, 0, 30, 55].map(y => FIT.frames.reduce((a, f) => Math.abs(f.yaw - y) < Math.abs(a.yaw - y) ? f : a));
const cols = [];
for (const fr of pick) { const I = L.pngDecode(fs.readFileSync(path.join(frDir, fr.t.toFixed(1) + '.png'))), C = { R: fr.R, t: fr.t3, f: FIT.f, cx: FIT.W / 2, cy: FIT.H / 2, w: FIT.W, h: FIT.H }, D = F.draw(parts, C, { bg: [40, 42, 48], light: [-0.3, 0.6, 0.8], amb: 0.55 });
  /* crop both to the head */ const s = F.project(C, 0, 1.6, 0.03), cw = 300, ch = 380, x0 = Math.max(0, Math.min(FIT.W - cw, Math.round(s[0] - cw / 2))), y0 = Math.max(0, Math.min(FIT.H - ch, Math.round(s[1] - ch * 0.5)));
  const crop = (im) => { const px = Buffer.alloc(cw * ch * 4); for (let y = 0; y < ch; y++) im.px.copy(px, y * cw * 4, ((y0 + y) * im.w + x0) * 4, ((y0 + y) * im.w + x0 + cw) * 4); return { w: cw, h: ch, px }; };
  const a = crop(I), b = crop(D); const col = { w: cw, h: ch * 2 + 6, px: Buffer.alloc(cw * (ch * 2 + 6) * 4, 255) }; a.px.copy(col.px, 0); b.px.copy(col.px, (ch + 6) * cw * 4); cols.push(col); }
/* on its own: turned round, lit evenly */
const solo = [0, 35, 90].map(a => { const C = F.camera({ yaw: a * Math.PI / 180, pitch: 0.05, dist: 0.62, fov: 22, w: 300, h: 380, at: [0, 1.6, 0.02] }); return F.draw(parts, C, { bg: [40, 42, 48], light: [-0.3, 0.6, 0.8], amb: 0.55 }); });
const sheet = G.sideBySide([...cols, { w: 300, h: 766, px: (() => { const px = Buffer.alloc(300 * 766 * 4, 255); solo[0].px.copy(px, 0); solo[1].px.copy(px, 386 * 300 * 4); return px; })() }]);
fs.writeFileSync(outF, L.pngEncode(sheet.px, sheet.w, sheet.h)); console.log('frames', pick.map(f => f.t + '@' + f.yaw.toFixed(0)).join(' '));
