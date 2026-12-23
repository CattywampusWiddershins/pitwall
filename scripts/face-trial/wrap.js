/*
  The face mod trial: a head made from photos (an OBJ and its PNG texture, e.g. from FaceBuilder) put on one of the game's
  heads. The game head keeps its own mesh (vertices, texture layout, bones), so its rig and expressions still work; its
  face is moved onto the imported head's shape, the imported texture is baked into its layout, and both are written
  back as a SWOFTY addon. Usage: node wrap.js <game head> <head.obj> <texture.png, or - to take it from the OBJ's material> <out folder>
  [--write] [--debug] [--no-features] [--even-light] [--truth file] (F1_GAME: the game folder). How to make a head from photos: README.md.
  A proof of concept, run by hand, never part of the app: what it writes holds game files, for the user's own game only.
  Test with a stand-in: node mkstand.js lewis_hamilton (a game head written out as stand.obj + stand.png), or node mkstand2.js
  lewis_hamilton --other (a harder one, with stand2.truth.bin for --truth), then node wrap.js male_ls766 stand2.obj stand2.png out
  --truth stand2.truth.bin --write, and node verify.js male_ls766 out/pack/files (draws verify.png).
*/
const fs = require('fs'), path = require('path'), L = require('./lib.js'), { readHead, readTex, HEADS } = require('./head.js'), G = require('./geo.js');
const [who = 'male_ls766', objFile = 'stand.obj', pngFile = 'stand.png', outDir = 'out'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--truth'), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

/* ---- the imported head */
function readObj(file) {
  const V = [], VT = [], P = [], U = [], T = [], O = [], key = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') V.push(+p[1], +p[2], +p[3]); else if (p[0] === 'vt') VT.push(+p[1], 1 - +p[2]);
    else if (p[0] === 'f') { const c = p.slice(1).map(s => { const [v, t] = s.split('/'); const vi = (+v < 0 ? V.length / 3 + +v : +v - 1), ti = t ? (+t < 0 ? VT.length / 2 + +t : +t - 1) : -1, k = vi + ':' + ti; let i = key.get(k); if (i == null) { i = P.length / 3; key.set(k, i); P.push(V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]); O.push(vi); U.push(ti >= 0 ? VT[ti * 2] : 0, ti >= 0 ? VT[ti * 2 + 1] : 0); } return i; }); for (let k = 1; k + 1 < c.length; k++) T.push(c[0], c[k], c[k + 1]); }
  }
  return { P: new Float32Array(P), U: new Float32Array(U), T: new Uint32Array(T), O: new Int32Array(O) /* (each vertex's number in the file) */ };
}
const S = readObj(objFile), ST = (() => {
  let file = pngFile; if (file === '-') { /* (the texture named by the OBJ's material file: its first map_Kd) */ const mtl = (fs.readFileSync(objFile, 'utf8').match(/^mtllib\s+(.+)$/m) || [])[1], mt = mtl && path.join(path.dirname(objFile), mtl.trim()), kd = mt && fs.existsSync(mt) && (fs.readFileSync(mt, 'utf8').match(/^\s*map_Kd\s+(?:-\S+\s+\S+\s+)*(.+)$/m) || [])[1];
    if (!kd) throw new Error('no texture named in ' + (mt || 'the OBJ (no mtllib line)') + ': give the PNG instead of -'); file = path.isAbsolute(kd.trim()) ? kd.trim() : path.join(path.dirname(mt), kd.trim()); }
  const b = fs.readFileSync(file); if (b[0] === 0xff && b[1] === 0xd8) throw new Error(file + ' is a JPEG: save the texture as a PNG (8-bit RGB) and give that'); return L.pngDecode(b); })();
/* its open edges (where a FaceBuilder head ends at the neck, or a scan has holes): the triangles touching them are not trusted */
const edgeTri = (() => { const E = new Map(), O = S.O, T = S.T, onEdge = new Set(), out = new Uint8Array(T.length / 3);
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = O[T[t + k]], b = O[T[t + (k + 1) % 3]], key = Math.min(a, b) + ',' + Math.max(a, b); E.set(key, (E.get(key) || 0) + 1); }
  for (const [key, n] of E) if (n === 1) for (const v of key.split(',')) onEdge.add(+v);
  for (let t = 0; t < T.length / 3; t++) if (onEdge.has(O[T[t * 3]]) || onEdge.has(O[T[t * 3 + 1]]) || onEdge.has(O[T[t * 3 + 2]])) out[t] = 1; return out; })(); log('imported', S.P.length / 3, 'vertices', S.T.length / 3, 'triangles, texture', ST.w + 'x' + ST.h);

/* ---- the game head */
const A = readHead(who), call = (nm, lod = 0) => A.calls.filter(c => c.lod === lod && c.name === nm), hc = call('head_cutscene')[0] || call('head')[0];
const P0 = A.pos(hc.vbs[0]), U0 = A.halves(hc.vbs[3], 2), n0 = A.halves(hc.vbs[1], 4), nV = P0.length / 3, geo0 = G.normals(P0, hc.tri);
/* where the face is, in the head's texture layout (every game head shares it): full inside, nothing past 1.3 times as far out */
const faceW = (u, v) => { const r = Math.hypot((u - 0.5) / 0.205, (v - 0.47) / 0.3); if (r <= 1) return 1; if (r >= 1.3) return 0; const x = 1 - (r - 1) / 0.3; return x * x * (3 - 2 * x); };
const W = new Float32Array(nV); for (let i = 0; i < nV; i++) W[i] = faceW(U0[i * 2], U0[i * 2 + 1]);
/* the hollows: places whose way out runs into the head or an eyeball again soon (inside the nostrils, the lids against the eyes,
   the inner lips). They are not pulled to the imported surface (they follow their neighbours) and keep the game's own colours */
const C = (() => { const eyes = A.calls.find(c => c.lod === 0 && c.name === 'eyes'), EP = A.pos(eyes.vbs[0]), MP = new Float32Array(P0.length + EP.length), MT = new Uint32Array(hc.tri.length + eyes.tri.length);
  MP.set(P0); MP.set(EP, P0.length); MT.set(hc.tri); for (let i = 0; i < eyes.tri.length; i++) MT[hc.tri.length + i] = eyes.tri[i] + nV;
  const g = G.grid(MP, MT), C0 = new Float32Array(nV);
  for (let i = 0; i < nV; i++) { const n = [geo0.N[i * 3], geo0.N[i * 3 + 1], geo0.N[i * 3 + 2]]; for (let t = 0.0015; t <= 0.0241; t += 0.0015) { const p = [0, 1, 2].map(c => P0[i * 3 + c] + n[c] * t), q = g.near(...p, t); if (!q) continue; /* (close to a wall early on, or gone through one: inside it) */ if ((t < 0.0091 && Math.sqrt(q.d2) < 0.3 * t) || (p[0] - q.p[0]) * g.FN[q.t * 3] + (p[1] - q.p[1]) * g.FN[q.t * 3 + 1] + (p[2] - q.p[2]) * g.FN[q.t * 3 + 2] < -0.0003) { C0[i] = 1; break; } } }
  return C0; })();
log('game head', who, nV, 'vertices,', C.reduce((a, v, i) => a + (v > 0 && W[i] > 0 ? 1 : 0), 0), 'of the face in hollows');

/* ---- lining the imported head up: a similarity from the game head to it (trimmed closest points), tried from every way up
   (a Blender export is Z up, a photo scan any way) and twelve turns about it; the best few of a quick try are fitted fully */
const Sg = G.grid(S.P, S.T);
const bbox = (P) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); } return { mn, mx, c: [0, 1, 2].map(c => (mn[c] + mx[c]) / 2), d: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) }; };
const bT = bbox(P0), bS = bbox(S.P), samp = []; for (let i = 0; i < nV; i += 4) samp.push(i);
let best = null;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], starts = [];
for (const up of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) { const f0 = Math.abs(up[2]) > 0.5 ? [0, 1, 0] : [0, 0, 1], g0 = cross(up, f0);
  for (let yi = 0; yi < 12; yi++) { const a = yi * Math.PI / 6, f = [0, 1, 2].map(c => Math.cos(a) * f0[c] + Math.sin(a) * g0[c]), x = cross(up, f); starts.push({ R: [x[0], up[0], f[0], x[1], up[1], f[1], x[2], up[2], f[2]], up, yaw: a }); } }
const Sk = (() => { const sub = []; for (let i = 0; i < S.P.length / 3; i += Math.max(1, Math.floor(S.P.length / 3 / 12000))) sub.push(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]); return G.kdtree(new Float32Array(sub)); })(); /* (the quick fits: to its nearest vertex, of about 12,000) */
const fit = (st, pts, iters, quickly) => {
  const s = bS.d / bT.d, Xr = { s, R: st.R, t: [0, 0, 0] }, rc = G.apply(Xr, ...bT.c); let X = st.X || { s, R: st.R, t: [bS.c[0] - rc[0], bS.c[1] - rc[1], bS.c[2] - rc[2]] }, err = 0;
  for (let it = 0; it < iters; it++) {
    const A_ = [], B_ = [], D = [];
    for (const i of pts) { const y = G.apply(X, P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]), q = quickly ? Sk.near(...y) : Sg.near(...y); if (!q) continue; D.push(q.d2); A_.push(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); B_.push(...q.p); }
    const med = D.slice().sort((a, b) => a - b)[D.length >> 1], keepA = [], keepB = []; for (let k = 0; k < D.length; k++) if (D[k] <= med * 4) { keepA.push(A_[k * 3], A_[k * 3 + 1], A_[k * 3 + 2]); keepB.push(B_[k * 3], B_[k * 3 + 1], B_[k * 3 + 2]); }
    X = G.similarity(keepA, keepB); err = Math.sqrt(med) / X.s;
  }
  return { ...st, X, err };
};
const quick = []; for (let i = 0; i < nV; i += 24) quick.push(i);
const tried = starts.map(st => fit(st, quick, 12, true)).sort((a, b) => a.err - b.err); log('quick fits from', starts.length, 'starts; best', tried.slice(0, 4).map(r => (r.err * 1000).toFixed(1) + ' mm (up ' + r.up.join(',') + ')').join(', '));
for (const st of tried.slice(0, 4)) { const r = fit(st, samp, 40); log('fitted: up', st.up.join(','), 'turn', (st.yaw * 180 / Math.PI).toFixed(0), 'fit', (r.err * 1000).toFixed(2), 'mm'); if (!best || r.err < best.err) best = r; }
const Xi = G.invert(best.X), SP = new Float32Array(S.P.length); for (let i = 0; i < S.P.length; i += 3) SP.set(G.apply(Xi, S.P[i], S.P[i + 1], S.P[i + 2]), i);
log('lined up: scale', (1 / best.X.s).toFixed(4), 'fit', (best.err * 1000).toFixed(2), 'mm');
const Gt = G.grid(SP, S.T), HS = G.curvature(SP, S.T);

/* ---- the face moved onto the imported shape: each place's way out along its normal, smoothed, faded out past the face */
const id = geo0.id, nG = geo0.groups, rep = new Int32Array(nG).fill(-1); for (let i = 0; i < nV; i++) if (rep[id[i]] < 0) rep[id[i]] = i;
const D = new Float32Array(nG * 3), nb = Array.from({ length: nG }, () => new Set());
for (let t = 0; t < hc.tri.length; t += 3) { const a = id[hc.tri[t]], b = id[hc.tri[t + 1]], c = id[hc.tri[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
const P1 = new Float32Array(P0), dV = new Float32Array(nV * 3);
/* places with no move of their own (the hollows) given their neighbours' (spread in from the edge, a ring at a time) */
const fillIn = (step, has) => { const got = Uint8Array.from(has); for (let it = 0; it < 40; it++) { let any = false; const nw = [];
  for (let g = 0; g < nG; g++) { if (got[g] || !nb[g].size) continue; const m = [0, 0, 0]; let c_ = 0; for (const h of nb[g]) if (got[h]) { for (let c = 0; c < 3; c++) m[c] += step[h * 3 + c]; c_++; } if (c_) nw.push([g, m.map(v => v / c_)]); }
  for (const [g, m] of nw) { step.set(m, g * 3); got[g] = 1; any = true; } if (!any) break; } };
for (let pass = 0; pass < 4; pass++) { /* (each pass: every place towards the imported surface along its normal, smoothed; the next pass starts from there) */
  const Nn = G.normals(P1, hc.tri).N, step = new Float32Array(nG * 3);
  const has = new Uint8Array(nG);
  for (let g = 0; g < nG; g++) { const i = rep[g]; if (W[i] <= 0 || C[i] > 0) continue; const p = [P1[i * 3], P1[i * 3 + 1], P1[i * 3 + 2]], n = [Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]], q = Gt.nearFacing(...p, n, 0.04); if (!q || edgeTri[q.t]) continue;
    let s = (q.p[0] - p[0]) * n[0] + (q.p[1] - p[1]) * n[1] + (q.p[2] - p[2]) * n[2]; s = Math.max(-0.02, Math.min(0.02, s)); for (let c = 0; c < 3; c++) step[g * 3 + c] = s * n[c]; has[g] = 1; }
  fillIn(step, has);
  for (let it = 0; it < 4 - pass; it++) { const D2 = new Float32Array(step); for (let g = 0; g < nG; g++) { if (!nb[g].size) continue; const m = [0, 0, 0]; for (const h of nb[g]) for (let c = 0; c < 3; c++) m[c] += step[h * 3 + c] / nb[g].size; for (let c = 0; c < 3; c++) D2[g * 3 + c] = 0.5 * step[g * 3 + c] + 0.5 * m[c]; } step.set(D2); }
  for (let i = 0; i < nV; i++) for (let c = 0; c < 3; c++) { const d = step[id[i] * 3 + c] * W[i]; dV[i * 3 + c] += d; P1[i * 3 + c] += d; }
}
let most = 0; for (let i = 0; i < nV; i++) most = Math.max(most, Math.hypot(dV[i * 3], dV[i * 3 + 1], dV[i * 3 + 2])); log('face moved, at most', (most * 1000).toFixed(1), 'mm');
/* ---- a score, for a stand-in that knows where each of its points came from (mkstand2.js, --truth file): how far each face point of
   the game head ends up from the same place on the other face (the same place in the texture layout every game head shares) */
const truthAt = process.argv.indexOf('--truth'), score = (() => {
  if (truthAt < 0) return null; const TR = new Float32Array(Uint8Array.from(fs.readFileSync(process.argv[truthAt + 1])).buffer), sc = new Float32Array(nV), cnt = new Float32Array(nV);
  for (let t = 0; t < hc.tri.length; t += 3) { const v = [hc.tri[t], hc.tri[t + 1], hc.tri[t + 2]], e = (a, b, P, k) => [0, 1, 2].slice(0, k).map(c => P[b * k + c] - P[a * k + c]);
    const p1 = e(v[0], v[1], P0, 3), p2 = e(v[0], v[2], P0, 3), u1 = e(v[0], v[1], U0, 2), u2 = e(v[0], v[2], U0, 2), a3 = Math.hypot(p1[1] * p2[2] - p1[2] * p2[1], p1[2] * p2[0] - p1[0] * p2[2], p1[0] * p2[1] - p1[1] * p2[0]), a2 = Math.abs(u1[0] * u2[1] - u1[1] * u2[0]);
    if (a2 > 1e-12) for (const i of v) { sc[i] += Math.sqrt(a3 / a2); cnt[i]++; } }
  const inE = (u, v, cu, cv, ru, rv) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1, part = (i) => { const u = U0[i * 2], v = U0[i * 2 + 1]; return inE(u, v, 0.419, 0.383, 0.05, 0.03) || inE(u, v, 0.577, 0.383, 0.05, 0.03) ? 'eyes' : inE(u, v, 0.5, 0.564, 0.08, 0.045) ? 'mouth' : inE(u, v, 0.5, 0.47, 0.06, 0.05) ? 'nose' : null; };
  return (P, label) => { const E = [], byPart = { eyes: [], mouth: [], nose: [] }; for (let i = 0; i < nV; i += 2) { if (W[i] < 0.999 || !cnt[i] || C[i] > 0) continue; const q = Gt.near(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0.03); if (!q) continue;
      const vs = [S.T[q.t * 3], S.T[q.t * 3 + 1], S.T[q.t * 3 + 2]].map(v => S.O[v]); if (vs.some(v => TR[v * 2] < 0)) continue;
      const tu = vs.reduce((a, v, k) => a + q.b[k] * TR[v * 2], 0), tv = vs.reduce((a, v, k) => a + q.b[k] * TR[v * 2 + 1], 0); const e = Math.hypot(tu - U0[i * 2], tv - U0[i * 2 + 1]) * sc[i] / cnt[i] * 1000; E.push(e); const pt = part(i); if (pt) byPart[pt].push(e); }
    const med = (a) => a.length ? a.sort((x, y) => x - y)[a.length >> 1].toFixed(1) : '-';
    E.sort((a, b) => a - b); log('score', label + ': face points off their place by', E[E.length >> 1].toFixed(1), 'mm (half of them), 90% within', E[Math.floor(E.length * 0.9)].toFixed(1), 'mm, worst', E[E.length - 1].toFixed(1), 'mm;', E.length, 'points; eyes', med(byPart.eyes), 'mouth', med(byPart.mouth), 'nose', med(byPart.nose), 'mm'); };
})();
if (score) { score(P0, 'lined up only'); score(P1, 'face moved'); }
/* ---- the imported head seen through the game head's texture layout: for each face pixel, the nearest imported surface point
   facing the same way (its colour, and where it is) */
const T0 = readTex(A, A.who + '_head_d'), TW = T0.w, TH = T0.h;
function bakeFrom(P1) {
  const wt = new Float32Array(TW * TH), wf = new Float32Array(TW * TH) /* (the face's share, hollows too) */, got = new Float32Array(TW * TH * 3), where = new Float32Array(TW * TH * 3), crv = new Float32Array(TW * TH), geo1 = G.normals(P1, hc.tri);
  for (let t = 0; t < hc.tri.length; t += 3) {
    const v = [hc.tri[t], hc.tri[t + 1], hc.tri[t + 2]], X = v.map(i => U0[i * 2] * TW), Y = v.map(i => U0[i * 2 + 1] * TH), ar = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(ar) < 1e-9 || v.every(i => W[i] <= 0)) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...X)) - 1), x1 = Math.min(TW - 1, Math.ceil(Math.max(...X)) + 1), y0 = Math.max(0, Math.floor(Math.min(...Y)) - 1), y1 = Math.min(TH - 1, Math.ceil(Math.max(...Y)) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, l0 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / ar, l1 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / ar, l2 = 1 - l0 - l1; if (l0 < -0.01 || l1 < -0.01 || l2 < -0.01) continue;
      const k = y * TW + x, f = l0 * W[v[0]] + l1 * W[v[1]] + l2 * W[v[2]], w = l0 * W[v[0]] * (1 - C[v[0]]) + l1 * W[v[1]] * (1 - C[v[1]]) + l2 * W[v[2]] * (1 - C[v[2]]); if (f <= 0 || wf[k] > 0) continue; wf[k] = f; if (w <= 0) continue;
      const p = [0, 1, 2].map(c => l0 * P1[v[0] * 3 + c] + l1 * P1[v[1] * 3 + c] + l2 * P1[v[2] * 3 + c]), nn = [0, 1, 2].map(c => l0 * geo1.N[v[0] * 3 + c] + l1 * geo1.N[v[1] * 3 + c] + l2 * geo1.N[v[2] * 3 + c]), q = Gt.nearFacing(...p, nn, 0.05); if (!q || edgeTri[q.t]) continue;
      const [a, b, c] = [S.T[q.t * 3], S.T[q.t * 3 + 1], S.T[q.t * 3 + 2]], su = q.b[0] * S.U[a * 2] + q.b[1] * S.U[b * 2] + q.b[2] * S.U[c * 2], sv = q.b[0] * S.U[a * 2 + 1] + q.b[1] * S.U[b * 2 + 1] + q.b[2] * S.U[c * 2 + 1];
      if (G.alphaAt(ST, su, sv) < 128) continue; /* (a see-through part of the texture: what the photos did not show) */
      const col = G.sample(ST, su, sv); wt[k] = Math.max(1e-4, w); got.set(col, k * 3); where.set(q.p, k * 3); /* (less of it where the imported surface is far away: a hole in it) */ wt[k] *= Math.max(0, Math.min(1, 1 - (Math.sqrt(q.d2) - 0.003) / 0.005)); if (!(wt[k] > 0)) { wt[k] = 0; continue; } crv[k] = q.b[0] * HS[a] + q.b[1] * HS[b] + q.b[2] * HS[c];
    }
  }
  return { wt, wf, got, where, crv };
}
/* ---- the features lined up: the eyes, brows, nostrils and lips of the imported head (seen through the game layout) against the
   game head's own, found by matching small patches of both textures (their fine detail, light and redness, at a quarter size);
   each face place is then slid to where its feature is on the imported head, and the texture seen again. Twice. */
const FS = 4, FW = TW / FS, FH = TH / FS;
function features(colAt, ok) { /* three channels (light, redness, the surface's curve), their fine detail only, scaled by its spread over the face */
  const n = FW * FH, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], m = new Float32Array(n);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { let r = 0, g = 0, b = 0, h = 0, c = 0; for (let j = 0; j < FS; j++) for (let i = 0; i < FS; i++) { const k = (y * FS + j) * TW + x * FS + i; if (!ok(k)) continue; const q = colAt(k); r += q[0]; g += q[1]; b += q[2]; h += q[3]; c++; }
    const k = y * FW + x; if (c < FS * FS) continue; m[k] = 1; ch[0][k] = (0.3 * r + 0.59 * g + 0.11 * b) / c; ch[1][k] = (r - g) / c; ch[2][k] = h / c; }
  const blur = (a, rad) => { const o = Float32Array.from(a); /* (box blurs three times over, of the places that have a colour only) */
    for (let pass = 0; pass < 3; pass++) for (const [W_, H_, sx, sy] of [[FW, FH, 1, FW], [FH, FW, FW, 1]]) { const o2 = new Float32Array(n), m2 = new Float32Array(n);
      for (let l = 0; l < H_; l++) { let s = 0, sm = 0; const at = (t) => l * sy + t * sx; for (let t = -rad - 1; t < W_ + rad; t++) { const add = t + rad, sub = t - rad - 1; if (add >= 0 && add < W_) { const q = at(add); s += o[q] * m[q]; sm += m[q]; } if (sub >= 0 && sub < W_) { const q = at(sub); s -= o[q] * m[q]; sm -= m[q]; } if (t >= 0 && t < W_) { o2[at(t)] = s; m2[at(t)] = sm; } } }
      for (let k = 0; k < n; k++) o[k] = m2[k] > 0 ? o2[k] / m2[k] : 0; } return o; };
  for (const c of ch) { for (let k = 0; k < n; k++) c[k] *= m[k]; const lo = blur(c, 4); let s = 0, cnt = 0; for (let k = 0; k < n; k++) if (m[k]) { c[k] -= lo[k]; s += c[k] * c[k]; cnt++; } else c[k] = 0; const sd = Math.sqrt(s / Math.max(1, cnt)) || 1; for (let k = 0; k < n; k++) c[k] /= sd; }
  return { ch, m };
}
function match(Fg, Fn, cx, cy, rad, x0, y0, S) { /* the offset (near x0, y0, within S) where a patch of the imported features best matches the game's at cx, cy */
  let best = -2, bx = 0, by = 0; const sc = new Map();
  for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) { const ox = x0 + dx, oy = y0 + dy; let ab = 0, aa = 0, bb = 0, sa = 0, sb = 0, n = 0, bad = false;
    for (let j = -rad; j <= rad && !bad; j++) for (let i = -rad; i <= rad; i++) { const ka = (cy + j) * FW + cx + i, kb = (cy + j + oy) * FW + cx + i + ox; if (cx + i + ox < 0 || cx + i + ox >= FW || cy + j + oy < 0 || cy + j + oy >= FH || !Fn.m[kb]) { bad = true; break; }
      for (let c = 0; c < 3; c++) { const a = Fg.ch[c][ka], b = Fn.ch[c][kb]; ab += a * b; aa += a * a; bb += b * b; sa += a; sb += b; n++; } }
    if (bad) continue; const v = (ab - sa * sb / n) / Math.sqrt(Math.max(1e-9, (aa - sa * sa / n) * (bb - sb * sb / n))); sc.set(ox + ',' + oy, v); if (v > best) { best = v; bx = ox; by = oy; } }
  if (best < -1) return null; const s = (x, y) => sc.get(x + ',' + y), sub = (m1, c0, p1) => m1 == null || p1 == null ? 0 : Math.max(-0.5, Math.min(0.5, (m1 - p1) / (2 * (m1 - 2 * c0 + p1) || 1)));
  let e = 0; for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const k = (cy + j) * FW + cx + i; e += Fg.ch[0][k] ** 2 + Fg.ch[1][k] ** 2 + Fg.ch[2][k] ** 2; }
  return { dx: bx + sub(s(bx - 1, by), best, s(bx + 1, by)), dy: by + sub(s(bx, by - 1), best, s(bx, by + 1)), v: best, e: e / (2 * rad + 1) ** 2 / 3 };
}
function smoothField(pts, sig) { /* the offsets of good patches spread smoothly over the face (a weighted average, a small pull to none) */
  const G_ = 64, F = new Float32Array(G_ * G_ * 2);
  for (let gy = 0; gy < G_; gy++) for (let gx = 0; gx < G_; gx++) { const x = (gx + 0.5) / G_ * FW, y = (gy + 0.5) / G_ * FH; let sx = 0, sy = 0, sw = 0.02;
    for (const p of pts) { const w = p.w * Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2) / (2 * sig * sig)); sx += w * p.dx; sy += w * p.dy; sw += w; } F[(gy * G_ + gx) * 2] = sx / sw; F[(gy * G_ + gx) * 2 + 1] = sy / sw; }
  return (x, y) => { const fx = Math.max(0, Math.min(G_ - 1.001, x / FW * G_ - 0.5)), fy = Math.max(0, Math.min(G_ - 1.001, y / FH * G_ - 0.5)), ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy, at = (i, j, c) => F[(j * G_ + i) * 2 + c];
    return [0, 1].map(c => at(ix, iy, c) * (1 - ax) * (1 - ay) + at(ix + 1, iy, c) * ax * (1 - ay) + at(ix, iy + 1, c) * (1 - ax) * ay + at(ix + 1, iy + 1, c) * ax * ay); };
}
if (process.argv.includes('--debug')) { /* (the hollows marked red on the game texture) */ const px = Buffer.from(T0.px); for (let i = 0; i < nV; i++) if (C[i] > 0) { const x = Math.round(U0[i * 2] * TW), y = Math.round(U0[i * 2 + 1] * TH); for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= TW || Y >= TH) continue; const q = (Y * TW + X) * 4; px[q] = 255; px[q + 1] = 0; px[q + 2] = 0; } }
  fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, 'hollows.png'), L.pngEncode(px, TW, TH)); }
const HG = G.curvature(P0, hc.tri), crvG = new Float32Array(TW * TH); /* (the game head's curve, laid out as its texture) */
for (let t = 0; t < hc.tri.length; t += 3) { const v = [hc.tri[t], hc.tri[t + 1], hc.tri[t + 2]], X = v.map(i => U0[i * 2] * TW), Y = v.map(i => U0[i * 2 + 1] * TH), ar = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(ar) < 1e-9 || v.every(i => W[i] <= 0)) continue;
  for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(TH - 1, Math.ceil(Math.max(...Y))); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(TW - 1, Math.ceil(Math.max(...X))); x++) { const px = x + 0.5, py = y + 0.5, l0 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / ar, l1 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / ar, l2 = 1 - l0 - l1; if (l0 < 0 || l1 < 0 || l2 < 0) continue; crvG[y * TW + x] = l0 * HG[v[0]] + l1 * HG[v[1]] + l2 * HG[v[2]]; } }
const Fg = features((k) => [T0.px[k * 4], T0.px[k * 4 + 1], T0.px[k * 4 + 2], crvG[k]], () => true);
/* (matched only in the middle of the face, from the brows to below the lips: the hairline and beard differ from person to person) */
const faceAt = (x, y) => { const u = (x + 0.5) / FW, v = (y + 0.5) / FH, r = Math.hypot((u - 0.5) / 0.15, (v - 0.46) / 0.175); return r <= 1 ? 1 : 0; };
for (let round = 0; round < (process.argv.includes('--no-features') ? 0 : 1); round++) {
  const B = bakeFrom(P1), Fn = features((k) => [B.got[k * 3], B.got[k * 3 + 1], B.got[k * 3 + 2], B.crv[k]], (k) => B.wt[k] > 0);
  let pts = [], fine = [], f;
  /* a coarse look (wide search), then a closer one around it */ for (let y = 16; y < FH - 16; y += 6) for (let x = 16; x < FW - 16; x += 6) { if (faceAt(x, y) < 0.7) continue; const r = match(Fg, Fn, x, y, 9, 0, 0, 14); if (r && r.v > 0.45) pts.push({ x, y, dx: r.dx, dy: r.dy, w: r.e * r.v * r.v }); }
  f = smoothField(pts, 14); pts = pts.filter(p => { const d = f(p.x, p.y); return Math.hypot(p.dx - d[0], p.dy - d[1]) < 4; }); f = smoothField(pts, 14);
  fine = []; for (let y = 16; y < FH - 16; y += 4) for (let x = 16; x < FW - 16; x += 4) { if (faceAt(x, y) < 0.7) continue; const d = f(x, y), r = match(Fg, Fn, x, y, 7, Math.round(d[0]), Math.round(d[1]), 3); if (r && r.v > 0.5) fine.push({ x, y, dx: r.dx, dy: r.dy, w: r.e * r.v * r.v }); }
  f = smoothField(fine.length > 20 ? fine : pts, 10);
  if (process.argv.includes('--debug')) { /* (the two feature pictures side by side, the matched offsets drawn on the game's: red coarse, green fine, blue the field) */
    const w2 = FW * 2 + 4, px = Buffer.alloc(w2 * FH * 3 * 4, 255); for (let ch = 0; ch < 3; ch++) for (const [F_, ox] of [[Fg, 0], [Fn, FW + 4]]) for (let k = 0; k < FW * FH; k++) { const v = Math.max(0, Math.min(255, 128 + F_.ch[ch][k] * 40)), q = (((k / FW | 0) + ch * FH) * w2 + ox + k % FW) * 4; px[q] = px[q + 1] = px[q + 2] = F_.m[k] ? v : 60; px[q + 3] = 255; }
    const line = (x0, y0, x1, y1, col) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1; for (let s = 0; s <= n; s++) { const x = Math.round(x0 + (x1 - x0) * s / n), y = Math.round(y0 + (y1 - y0) * s / n); if (x < 0 || y < 0 || x >= w2 || y >= FH) continue; const q = (y * w2 + x) * 4; px[q] = col[0]; px[q + 1] = col[1]; px[q + 2] = col[2]; } };
    for (let y = 8; y < FH; y += 12) for (let x = 8; x < FW; x += 12) { if (faceAt(x, y) < 0.3) continue; const d = f(x, y); line(x, y, x + d[0] * 2, y + d[1] * 2, [40, 80, 255]); }
    for (const p of fine) line(p.x, p.y, p.x + p.dx * 2, p.y + p.dy * 2, [0, 200, 0]);
    fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, 'features-' + (round + 1) + '.png'), L.pngEncode(px, w2, FH * 3)); }
  /* each face place slid to where its feature is on the imported head, smoothed, faded out past the face */
  const step = new Float32Array(nG * 3), has = new Uint8Array(nG); let sum = 0, cnt = 0;
  for (let g = 0; g < nG; g++) { const i = rep[g]; if (W[i] <= 0) continue; const x = U0[i * 2] * FW, y = U0[i * 2 + 1] * FH, d = f(x, y), X = Math.floor((U0[i * 2] + d[0] / FW) * TW), Y = Math.floor((U0[i * 2 + 1] + d[1] / FH) * TH); if (X < 0 || Y < 0 || X >= TW || Y >= TH) continue;
    const k = Y * TW + X; if (!(B.wt[k] > 0) || C[i] > 0) continue; for (let c = 0; c < 3; c++) step[g * 3 + c] = B.where[k * 3 + c] - P1[i * 3 + c]; { const l = Math.hypot(step[g * 3], step[g * 3 + 1], step[g * 3 + 2]); if (l > 0.012) for (let c = 0; c < 3; c++) step[g * 3 + c] *= 0.012 / l; } has[g] = 1; sum += Math.hypot(step[g * 3], step[g * 3 + 1], step[g * 3 + 2]); cnt++; }
  fillIn(step, has); has.fill(1);
  for (let it = 0; it < 3; it++) { const D2 = new Float32Array(step); for (let g = 0; g < nG; g++) { if (!nb[g].size) continue; const m = [0, 0, 0]; let c_ = 0; for (const h of nb[g]) if (has[h]) { for (let c = 0; c < 3; c++) m[c] += step[h * 3 + c]; c_++; } if (c_) for (let c = 0; c < 3; c++) D2[g * 3 + c] = 0.5 * step[g * 3 + c] + 0.5 * m[c] / c_; } step.set(D2); }
  for (let i = 0; i < nV; i++) for (let c = 0; c < 3; c++) { const d = step[id[i] * 3 + c] * W[i]; dV[i * 3 + c] += d; P1[i * 3 + c] += d; }
  log('features round', round + 1 + ':', pts.length, 'coarse and', fine.length, 'fine patches matched; face places slid by', (sum / Math.max(1, cnt) * 1000).toFixed(1), 'mm on average');
  if (score) score(P1, 'features lined up (' + (round + 1) + ')');
}

/* ---- the head's other pieces (its lower levels of detail, eyes, lashes, mouth, cap) moved with the surface they sit on; each eye as one */
const G0 = G.grid(P0, hc.tri), moveAt = (x, y, z) => { const q = G0.near(x, y, z, 0.06); if (!q) return [0, 0, 0]; const [a, b, c] = [hc.tri[q.t * 3], hc.tri[q.t * 3 + 1], hc.tri[q.t * 3 + 2]], fall = Math.exp(-Math.sqrt(q.d2) / 0.03); return [0, 1, 2].map(k => (q.b[0] * dV[a * 3 + k] + q.b[1] * dV[b * 3 + k] + q.b[2] * dV[c * 3 + k]) * fall); };
/* ---- the face's moves smoothed a little (over about 2.5 mm), so a rough patch of the imported surface cannot tear it */
{ const D = new Float32Array(nV * 3); for (let i = 0; i < nV * 3; i++) D[i] = P1[i] - P0[i]; const D2 = G.smoothNear(P0, D, 0.0025, (i) => W[i] > 0); for (let i = 0; i < nV * 3; i++) P1[i] = P0[i] + D2[i]; }
/* ---- the eyes: each eyeball (a sphere fitted to it) moved as the face round the eye moved (brow, upper cheek, side of the nose: not the
   lids, which an imported eyeball may have pulled in); any lid place that would now be inside it pushed back out (smoothly); the eye's
   other pieces (lashes, wetness) moved with it */
const eyeMove = [-1, 1].map(side => {
  const eyes = A.calls.find(c => c.lod === 0 && c.name === 'eyes'), EP = A.pos(eyes.vbs[0]), vs = [...new Set(eyes.tri)].filter(v => Math.sign(EP[v * 3]) === side), Sph = G.sphereFit(vs.map(v => [EP[v * 3], EP[v * 3 + 1], EP[v * 3 + 2]])), c = Sph.c, R = Sph.r;
  const dist0 = (i) => Math.hypot(P0[i * 3] - c[0], P0[i * 3 + 1] - c[1], P0[i * 3 + 2] - c[2]), ring = []; for (let i = 0; i < nV; i++) { const d0 = dist0(i); if (d0 > R + 0.003 && d0 < R + 0.01 && !(C[i] > 0) && W[i] > 0) ring.push(i); }
  const t = [0, 0, 0]; for (const i of ring) for (let k = 0; k < 3; k++) t[k] += (P1[i * 3 + k] - P0[i * 3 + k]) / Math.max(1, ring.length);
  const c1 = c.map((v, k) => v + t[k]), push = new Float32Array(nV * 3), near = (i) => dist0(i) < R + 0.01; let pushed = 0;
  for (let i = 0; i < nV; i++) { if (!near(i)) continue; const d0 = dist0(i), v = [0, 1, 2].map(k => P1[i * 3 + k] - c1[k]), l = Math.hypot(...v); if (l < d0) { for (let k = 0; k < 3; k++) push[i * 3 + k] = v[k] * (d0 / l - 1); pushed++; } }
  const ps = G.smoothNear(P0, push, 0.0015, near); for (let i = 0; i < nV; i++) if (near(i)) for (let k = 0; k < 3; k++) P1[i * 3 + k] += Math.abs(ps[i * 3 + k]) > Math.abs(push[i * 3 + k]) ? ps[i * 3 + k] : push[i * 3 + k] * 0.5 + ps[i * 3 + k] * 0.5;
  for (let i = 0; i < nV; i++) { if (!near(i)) continue; const d0 = dist0(i), v = [0, 1, 2].map(k => P1[i * 3 + k] - c1[k]), l = Math.hypot(...v); if (l < d0 - 0.0002) for (let k = 0; k < 3; k++) P1[i * 3 + k] = c1[k] + v[k] * (d0 - 0.0002) / l; } /* (none left inside) */
  log((side < 0 ? 'right' : 'left') + ' eye moved', t.map(v => (v * 1000).toFixed(1)).join(', '), 'mm (eyeball', (R * 1000).toFixed(1), 'mm across half; rim', ring.length, 'places;', pushed, 'lid places pushed out)'); return t; });
for (let i = 0; i < nV * 3; i++) dV[i] = P1[i] - P0[i];
if (score) score(P1, 'smoothed, eyes placed');
if (process.argv.includes('--debug')) { fs.writeFileSync(path.join(outDir, 'P1.bin'), Buffer.from(P1.buffer)); fs.writeFileSync(path.join(outDir, 'C.bin'), Buffer.from(C.buffer)); }
const newPos = { [hc.vbs[0]]: P1 }, vbsOf = new Map(); for (const c of A.calls) if (c.vbs[0] !== hc.vbs[0]) vbsOf.set(c.vbs[0], [...(vbsOf.get(c.vbs[0]) || []), c]);
for (const [k, calls] of vbsOf) {
  const P = A.pos(k), Q = new Float32Array(P), n = P.length / 3, d = new Float32Array(n * 3), rigid = new Uint8Array(n);
  for (const c of calls) if (/^(eye|lashes)/.test(c.name)) for (const v of c.tri) rigid[v] = 1;
  for (let i = 0; i < n; i++) if (rigid[i]) d.set(eyeMove[P[i * 3] < 0 ? 0 : 1], i * 3); else d.set(moveAt(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), i * 3);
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
const { wt, wf, got } = bakeFrom(P1), bake = Buffer.from(T0.px);
if (process.argv.includes('--even-light')) { /* one side of the face lit more than the other in the photos: the broad brightness of each side
  brought to the mean of the two (the layout is the same both sides, mirrored about u 0.498); the fine detail is kept */
  const E = 8, EW = TW / E, EH = TH / E, Y = new Float32Array(EW * EH), M = new Float32Array(EW * EH);
  for (let k = 0; k < TW * TH; k++) if (wt[k] > 0.9) { const q = ((k / TW | 0) >> 3) * EW + ((k % TW) >> 3); Y[q] += 0.3 * got[k * 3] + 0.59 * got[k * 3 + 1] + 0.11 * got[k * 3 + 2]; M[q]++; }
  for (let q = 0; q < EW * EH; q++) if (M[q]) { Y[q] /= M[q]; M[q] = 1; }
  const blur = (a, r) => { let o = Float32Array.from(a), m = Float32Array.from(M); for (const [sx, sy, n1, n2] of [[1, EW, EW, EH], [EW, 1, EH, EW]]) { const o2 = new Float32Array(o.length), m2 = new Float32Array(o.length); for (let l = 0; l < n2; l++) for (let t = 0; t < n1; t++) { let s = 0, sm = 0; for (let d = -r; d <= r; d++) { const u = t + d; if (u < 0 || u >= n1) continue; const q = l * sy + u * sx; s += o[q] * m[q]; sm += m[q]; } const q = l * sy + t * sx; o2[q] = sm ? s / sm : 0; m2[q] = sm ? 1 : 0; } o = o2; m = m2; } return o; };
  const Yl = blur(Y, 6), fac = new Float32Array(EW * EH).fill(1), ax = 0.498 * EW; let most = 1;
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) { const q = y * EW + x, xm = Math.round(2 * ax - x - 1); if (xm < 0 || xm >= EW || !M[q] || !M[y * EW + xm] || !(Yl[q] > 1) || !(Yl[y * EW + xm] > 1)) continue; const f = Math.max(0.6, Math.min(1.6, Math.sqrt(Yl[y * EW + xm] / Yl[q]))); fac[q] = f; most = Math.max(most, f, 1 / f); }
  const fs_ = blur(fac.map(v => v), 3); for (let k = 0; k < TW * TH; k++) { if (!(wt[k] > 0)) continue; const q = ((k / TW | 0) >> 3) * EW + ((k % TW) >> 3), f = fs_[q] || 1; for (let c = 0; c < 3; c++) got[k * 3 + c] = Math.min(255, got[k * 3 + c] * f); }
  log('light evened: one side brightened or darkened by up to', Math.round((most - 1) * 100) + '%'); }
{ /* the new skin tone against the old, where the face is whole; the old skin elsewhere brought to it */
  const mN = [0, 0, 0], mO = [0, 0, 0]; let n = 0; for (let k = 0; k < TW * TH; k++) if (wt[k] > 0.95) { for (let c = 0; c < 3; c++) { mN[c] += got[k * 3 + c]; mO[c] += T0.px[k * 4 + c]; } n++; }
  for (let c = 0; c < 3; c++) { mN[c] /= n; mO[c] /= n; } const dl = mN.map((v, c) => v - mO[c]); log('skin tone', mO.map(Math.round), '->', mN.map(Math.round));
  /* over the face, where the imported colours are not used (the hollows, holes), the old colours brought to the new ones nearby instead:
     the difference new less old, at a quarter size, spread out from where it is known */
  const QW = TW / 4, QH = TH / 4, dq = new Float32Array(QW * QH * 3), mq = new Float32Array(QW * QH);
  for (let k = 0; k < TW * TH; k++) if (wt[k] > 0.9) { const q = ((k / TW | 0) >> 2) * QW + ((k % TW) >> 2); for (let c = 0; c < 3; c++) dq[q * 3 + c] += got[k * 3 + c] - T0.px[k * 4 + c]; mq[q]++; }
  for (let q = 0; q < QW * QH; q++) if (mq[q]) { for (let c = 0; c < 3; c++) dq[q * 3 + c] /= mq[q]; mq[q] = 1; }
  const known = Uint8Array.from(mq);
  for (let it = 0; it < 60; it++) { const d2 = Float32Array.from(dq), m2 = Float32Array.from(mq); let open = 0; /* (each round: the unknown next to known ones given their mean; the known softened a little) */
    for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) { const q = y * QW + x; let s = [0, 0, 0], n = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= QW || Y >= QH || !mq[Y * QW + X]) continue; for (let c = 0; c < 3; c++) s[c] += dq[(Y * QW + X) * 3 + c]; n++; }
      if (!n) { if (!mq[q]) open++; continue; } if (!mq[q]) { for (let c = 0; c < 3; c++) d2[q * 3 + c] = s[c] / n; m2[q] = 1; } else if (it < 6) for (let c = 0; c < 3; c++) d2[q * 3 + c] = 0.5 * dq[q * 3 + c] + 0.5 * s[c] / n; }
    dq.set(d2); mq.set(m2); if (!open) break; }
  for (let it = 0; it < 200; it++) { /* (what was filled in, smoothed out like a stretched sheet between what is known, so no streaks) */ const d2 = Float32Array.from(dq);
    for (let y = 1; y < QH - 1; y++) for (let x = 1; x < QW - 1; x++) { const q = y * QW + x; if (known[q] || !mq[q]) continue; for (let c = 0; c < 3; c++) d2[q * 3 + c] = (dq[(q - 1) * 3 + c] + dq[(q + 1) * 3 + c] + dq[(q - QW) * 3 + c] + dq[(q + QW) * 3 + c]) / 4; }
    dq.set(d2); }
  const dAt = (k, c) => { const x = Math.min(QW - 1.001, Math.max(0, (k % TW) / 4 - 0.375)), y = Math.min(QH - 1.001, Math.max(0, (k / TW | 0) / 4 - 0.375)), ix = x | 0, iy = y | 0, ax = x - ix, ay = y - iy, at = (i, j) => dq[(j * QW + i) * 3 + c];
    return at(ix, iy) * (1 - ax) * (1 - ay) + at(ix + 1, iy) * ax * (1 - ay) + at(ix, iy + 1) * (1 - ax) * ay + at(ix + 1, iy + 1) * ax * ay; };
  for (let k = 0; k < TW * TH; k++) { const o = [0, 1, 2].map(c => T0.px[k * 4 + c]), like = Math.max(0, 1 - Math.hypot(o[0] - mO[0], o[1] - mO[1], o[2] - mO[2]) / 90), w = wt[k], f = wf[k];
    for (let c = 0; c < 3; c++) { const kept = (o[c] + dl[c] * like) * (1 - f) + (o[c] + (f > 0 ? dAt(k, c) : 0)) * f; bake[k * 4 + c] = Math.max(0, Math.min(255, Math.round(kept * (1 - w) + got[k * 3 + c] * w))); } }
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
