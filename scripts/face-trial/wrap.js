/*
  The face mod trial: a head made from photos (an OBJ and its PNG texture, e.g. from FaceBuilder) put on one of the game's
  heads. The game head keeps its own mesh (vertices, texture layout, bones), so its rig and expressions still work; its
  face is moved onto the imported head's shape, the imported texture is baked into its layout, and both are written
  back as a SWOFTY addon. Usage: node wrap.js <game head> <head.obj> <texture.png> <out folder> [--write] (F1_GAME: the game folder).
  A proof of concept, run by hand, never part of the app: what it writes holds game files, for the user's own game only.
  Test with a stand-in: node mkstand.js lewis_hamilton (a game head written out as stand.obj + stand.png), then
  node wrap.js male_ls766 stand.obj stand.png out --write, and node verify.js male_ls766 out/pack/files (draws verify.png).
*/
const fs = require('fs'), path = require('path'), L = require('./lib.js'), { readHead, readTex, HEADS } = require('./head.js'), G = require('./geo.js');
const [who = 'male_ls766', objFile = 'stand.obj', pngFile = 'stand.png', outDir = 'out'] = process.argv.slice(2), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

/* ---- the imported head */
function readObj(file) {
  const V = [], VT = [], P = [], U = [], T = [], key = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') V.push(+p[1], +p[2], +p[3]); else if (p[0] === 'vt') VT.push(+p[1], 1 - +p[2]);
    else if (p[0] === 'f') { const c = p.slice(1).map(s => { const [v, t] = s.split('/'); const vi = (+v < 0 ? V.length / 3 + +v : +v - 1), ti = t ? (+t < 0 ? VT.length / 2 + +t : +t - 1) : -1, k = vi + ':' + ti; let i = key.get(k); if (i == null) { i = P.length / 3; key.set(k, i); P.push(V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]); U.push(ti >= 0 ? VT[ti * 2] : 0, ti >= 0 ? VT[ti * 2 + 1] : 0); } return i; }); for (let k = 1; k + 1 < c.length; k++) T.push(c[0], c[k], c[k + 1]); }
  }
  return { P: new Float32Array(P), U: new Float32Array(U), T: new Uint32Array(T) };
}
const S = readObj(objFile), ST = L.pngDecode(fs.readFileSync(pngFile)); log('imported', S.P.length / 3, 'vertices', S.T.length / 3, 'triangles, texture', ST.w + 'x' + ST.h);

/* ---- the game head */
const A = readHead(who), call = (nm, lod = 0) => A.calls.filter(c => c.lod === lod && c.name === nm), hc = call('head_cutscene')[0] || call('head')[0];
const P0 = A.pos(hc.vbs[0]), U0 = A.halves(hc.vbs[3], 2), n0 = A.halves(hc.vbs[1], 4), nV = P0.length / 3, geo0 = G.normals(P0, hc.tri);
/* where the face is, in the head's texture layout (every game head shares it): full inside, nothing past 1.3 times as far out */
const faceW = (u, v) => { const r = Math.hypot((u - 0.5) / 0.205, (v - 0.47) / 0.3); if (r <= 1) return 1; if (r >= 1.3) return 0; const x = 1 - (r - 1) / 0.3; return x * x * (3 - 2 * x); };
const W = new Float32Array(nV); for (let i = 0; i < nV; i++) W[i] = faceW(U0[i * 2], U0[i * 2 + 1]);
log('game head', who, nV, 'vertices');

/* ---- lining the imported head up: a similarity from the game head's face to it, from the four turns about the vertical, kept best */
const Sg = G.grid(S.P, S.T);
const bbox = (P) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); } return { mn, mx, c: [0, 1, 2].map(c => (mn[c] + mx[c]) / 2), d: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) }; };
const bT = bbox(P0), bS = bbox(S.P), samp = []; for (let i = 0; i < nV; i += 4) samp.push(i);
let best = null;
for (let yi = 0; yi < 12; yi++) { const yaw = (yi - 6) * Math.PI / 6;
  const s = bS.d / bT.d, c = Math.cos(yaw), sn = Math.sin(yaw), R = [c, 0, sn, 0, 1, 0, -sn, 0, c], Xr = { s, R, t: [0, 0, 0] }, rc = G.apply(Xr, ...bT.c); let X = { s, R, t: [bS.c[0] - rc[0], bS.c[1] - rc[1], bS.c[2] - rc[2]] }, err = 0;
  for (let it = 0; it < 40; it++) {
    const A_ = [], B_ = [], D = [];
    for (const i of samp) { const y = G.apply(X, P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]), q = Sg.near(...y); if (!q) continue; D.push(q.d2); A_.push(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); B_.push(...q.p); }
    const med = D.slice().sort((a, b) => a - b)[D.length >> 1], keepA = [], keepB = []; for (let k = 0; k < D.length; k++) if (D[k] <= med * 4) { keepA.push(A_[k * 3], A_[k * 3 + 1], A_[k * 3 + 2]); keepB.push(B_[k * 3], B_[k * 3 + 1], B_[k * 3 + 2]); }
    X = G.similarity(keepA, keepB); err = Math.sqrt(med) / X.s;
  }
  if (yi % 3 === 0 || err * 1000 < 1) log('turn', (yaw * 180 / Math.PI).toFixed(0), 'fit', (err * 1000).toFixed(2), 'mm, scale', (1 / X.s).toFixed(4)); if (!best || err < best.err) best = { X, err, yaw };
}
const Xi = G.invert(best.X), SP = new Float32Array(S.P.length); for (let i = 0; i < S.P.length; i += 3) SP.set(G.apply(Xi, S.P[i], S.P[i + 1], S.P[i + 2]), i);
log('lined up: scale', (1 / best.X.s).toFixed(4), 'fit', (best.err * 1000).toFixed(2), 'mm');
const Gt = G.grid(SP, S.T);

/* ---- the face moved onto the imported shape: each place's way out along its normal, smoothed, faded out past the face */
const id = geo0.id, nG = geo0.groups, rep = new Int32Array(nG).fill(-1); for (let i = 0; i < nV; i++) if (rep[id[i]] < 0) rep[id[i]] = i;
const D = new Float32Array(nG * 3), nb = Array.from({ length: nG }, () => new Set());
for (let t = 0; t < hc.tri.length; t += 3) { const a = id[hc.tri[t]], b = id[hc.tri[t + 1]], c = id[hc.tri[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
const P1 = new Float32Array(P0), dV = new Float32Array(nV * 3);
for (let pass = 0; pass < 4; pass++) { /* (each pass: every place towards the imported surface along its normal, smoothed; the next pass starts from there) */
  const Nn = G.normals(P1, hc.tri).N, step = new Float32Array(nG * 3);
  for (let g = 0; g < nG; g++) { const i = rep[g]; if (W[i] <= 0) continue; const p = [P1[i * 3], P1[i * 3 + 1], P1[i * 3 + 2]], n = [Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]], q = Gt.nearFacing(...p, n, 0.04); if (!q) continue;
    let s = (q.p[0] - p[0]) * n[0] + (q.p[1] - p[1]) * n[1] + (q.p[2] - p[2]) * n[2]; s = Math.max(-0.02, Math.min(0.02, s)); for (let c = 0; c < 3; c++) step[g * 3 + c] = s * n[c]; }
  for (let it = 0; it < 4 - pass; it++) { const D2 = new Float32Array(step); for (let g = 0; g < nG; g++) { if (!nb[g].size) continue; const m = [0, 0, 0]; for (const h of nb[g]) for (let c = 0; c < 3; c++) m[c] += step[h * 3 + c] / nb[g].size; for (let c = 0; c < 3; c++) D2[g * 3 + c] = 0.5 * step[g * 3 + c] + 0.5 * m[c]; } step.set(D2); }
  for (let i = 0; i < nV; i++) for (let c = 0; c < 3; c++) { const d = step[id[i] * 3 + c] * W[i]; dV[i * 3 + c] += d; P1[i * 3 + c] += d; }
}
let most = 0; for (let i = 0; i < nV; i++) most = Math.max(most, Math.hypot(dV[i * 3], dV[i * 3 + 1], dV[i * 3 + 2])); log('face moved, at most', (most * 1000).toFixed(1), 'mm');

/* ---- the head's other pieces (its lower levels of detail, eyes, lashes, mouth, cap) moved with the surface they sit on; each eye as one */
const G0 = G.grid(P0, hc.tri), moveAt = (x, y, z) => { const q = G0.near(x, y, z, 0.06); if (!q) return [0, 0, 0]; const [a, b, c] = [hc.tri[q.t * 3], hc.tri[q.t * 3 + 1], hc.tri[q.t * 3 + 2]], fall = Math.exp(-Math.sqrt(q.d2) / 0.03); return [0, 1, 2].map(k => (q.b[0] * dV[a * 3 + k] + q.b[1] * dV[b * 3 + k] + q.b[2] * dV[c * 3 + k]) * fall); };
const newPos = { [hc.vbs[0]]: P1 }, vbsOf = new Map(); for (const c of A.calls) if (c.vbs[0] !== hc.vbs[0]) vbsOf.set(c.vbs[0], [...(vbsOf.get(c.vbs[0]) || []), c]);
for (const [k, calls] of vbsOf) {
  const P = A.pos(k), Q = new Float32Array(P), eyes = calls.some(c => /^(eye|lashes)/.test(c.name)), n = P.length / 3, d = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) d.set(moveAt(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), i * 3);
  if (eyes) for (const side of [-1, 1]) { const m = [0, 0, 0]; let cnt = 0; for (let i = 0; i < n; i++) if (Math.sign(P[i * 3]) === side) { for (let c = 0; c < 3; c++) m[c] += d[i * 3 + c]; cnt++; } for (let i = 0; i < n; i++) if (Math.sign(P[i * 3]) === side) for (let c = 0; c < 3; c++) d[i * 3 + c] = m[c] / (cnt || 1); }
  for (let i = 0; i < n * 3; i++) Q[i] += d[i]; newPos[k] = Q;
}
log('moved', Object.keys(newPos).length, 'vertex buffers:', Object.keys(newPos).join(' '));

/* ---- normals: the game's own, turned as the surface turned (so its smoothing stays) */
const newNor = {};
for (const [k, Q] of Object.entries(newPos)) {
  const calls = A.calls.filter(c => c.vbs[0] === +k), nk = calls[0].vbs[1], T = new Uint32Array(calls.reduce((a, c) => a + c.tri.length, 0)); let o = 0; for (const c of calls) { T.set(c.tri, o); o += c.tri.length; }
  const a = G.normals(A.pos(+k), T).N, b = G.normals(Q, T).N, N = A.halves(nk, 4), out = new Float32Array(N); let ch = 0;
  for (let i = 0; i < N.length / 4; i++) { const v = [0, 1, 2].map(c => N[i * 4 + c] + b[i * 3 + c] - a[i * 3 + c]), l = Math.hypot(...v) || 1; for (let c = 0; c < 3; c++) out[i * 4 + c] = v[c] / l; ch = Math.max(ch, Math.hypot(b[i * 3] - a[i * 3], b[i * 3 + 1] - a[i * 3 + 1], b[i * 3 + 2] - a[i * 3 + 2])); }
  newNor[nk] = out;
}

/* ---- the texture: the imported one baked into the game head's layout over the face, the rest kept (its skin brought to the new tone) */
const T0 = readTex(A, A.who + '_head_d'), TW = T0.w, TH = T0.h, bake = Buffer.from(T0.px), wt = new Float32Array(TW * TH), got = new Float32Array(TW * TH * 3);
const geo1 = G.normals(P1, hc.tri);
for (let t = 0; t < hc.tri.length; t += 3) {
  const v = [hc.tri[t], hc.tri[t + 1], hc.tri[t + 2]], X = v.map(i => U0[i * 2] * TW), Y = v.map(i => U0[i * 2 + 1] * TH), ar = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(ar) < 1e-9 || v.every(i => W[i] <= 0)) continue;
  const x0 = Math.max(0, Math.floor(Math.min(...X)) - 1), x1 = Math.min(TW - 1, Math.ceil(Math.max(...X)) + 1), y0 = Math.max(0, Math.floor(Math.min(...Y)) - 1), y1 = Math.min(TH - 1, Math.ceil(Math.max(...Y)) + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5, l0 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / ar, l1 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / ar, l2 = 1 - l0 - l1; if (l0 < -0.01 || l1 < -0.01 || l2 < -0.01) continue;
    const k = y * TW + x, w = l0 * W[v[0]] + l1 * W[v[1]] + l2 * W[v[2]]; if (w <= 0 || wt[k] > 0) continue;
    const p = [0, 1, 2].map(c => l0 * P1[v[0] * 3 + c] + l1 * P1[v[1] * 3 + c] + l2 * P1[v[2] * 3 + c]), nn = [0, 1, 2].map(c => l0 * geo1.N[v[0] * 3 + c] + l1 * geo1.N[v[1] * 3 + c] + l2 * geo1.N[v[2] * 3 + c]), q = Gt.nearFacing(...p, nn, 0.05); if (!q) continue;
    const [a, b, c] = [S.T[q.t * 3], S.T[q.t * 3 + 1], S.T[q.t * 3 + 2]], su = q.b[0] * S.U[a * 2] + q.b[1] * S.U[b * 2] + q.b[2] * S.U[c * 2], sv = q.b[0] * S.U[a * 2 + 1] + q.b[1] * S.U[b * 2 + 1] + q.b[2] * S.U[c * 2 + 1];
    const col = G.sample(ST, su, sv); wt[k] = Math.max(1e-4, w); got.set(col, k * 3);
  }
}
{ /* the new skin tone against the old, where the face is whole; the old skin elsewhere brought to it */
  const mN = [0, 0, 0], mO = [0, 0, 0]; let n = 0; for (let k = 0; k < TW * TH; k++) if (wt[k] > 0.95) { for (let c = 0; c < 3; c++) { mN[c] += got[k * 3 + c]; mO[c] += T0.px[k * 4 + c]; } n++; }
  for (let c = 0; c < 3; c++) { mN[c] /= n; mO[c] /= n; } const dl = mN.map((v, c) => v - mO[c]); log('skin tone', mO.map(Math.round), '->', mN.map(Math.round));
  for (let k = 0; k < TW * TH; k++) { const o = [0, 1, 2].map(c => T0.px[k * 4 + c]), like = Math.max(0, 1 - Math.hypot(o[0] - mO[0], o[1] - mO[1], o[2] - mO[2]) / 90), w = wt[k];
    for (let c = 0; c < 3; c++) { const kept = o[c] + dl[c] * like; bake[k * 4 + c] = Math.max(0, Math.min(255, Math.round(kept * (1 - w) + got[k * 3 + c] * w))); } }
}
log('texture baked', TW + 'x' + TH);
fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, 'baked.png'), L.pngEncode(bake, TW, TH));

/* ---- the preview: the game head as it was, as it is now, and the imported head (lined up) */
const pv = (P, tex, nP) => [{ P, T: hc.tri, U: U0, N: G.normals(P, hc.tri).N, tex }, ...A.calls.filter(c => c.lod === 0 && c.name === 'eyes').map(c => { const Q = (nP && nP[c.vbs[0]]) || A.pos(c.vbs[0]); return { P: Q, T: c.tri, U: A.halves(c.vbs[3], 2), N: G.normals(Q, c.tri).N, col: [235, 235, 230] }; })];
const before = pv(P0, T0, null), after = pv(P1, { w: TW, h: TH, px: bake }, newPos), src = [{ P: SP, T: S.T, U: S.U, N: G.normals(SP, S.T).N, tex: ST }];
const row = (a) => G.sideBySide([G.render(before, { a, w: 420, h: 520 }), G.render(after, { a, w: 420, h: 520 }), G.render(src, { a, w: 420, h: 520 })]);
const r1 = row(0), r2 = row(0.7), all = { w: r1.w, h: r1.h * 2 + 8, px: Buffer.concat([r1.px, Buffer.alloc(r1.w * 8 * 4, 255), r2.px]) };
fs.writeFileSync(path.join(outDir, 'preview.png'), L.pngEncode(all.px, all.w, all.h)); log('preview written');
module.exports = { A, hc, newPos, newNor, bake, TW, TH, T0 };
fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify({ who, fit_mm: best.err * 1000, scale: 1 / best.X.s, yaw: best.yaw }));
global.RESULT = { A, hc, newPos, newNor, bake, TW, TH, T0, outDir, who };
if (require.main === module && process.argv.includes('--write')) require('./write.js')(global.RESULT);
