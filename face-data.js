// "Your face" (Editor → Drivers): the player's own face, made from a video of them turning round, kept in the data folder
// (face/): face.json { v, base (the game head it is made on), nV, made }, face.bin (float32: the base head's skin, every
// place moved to the new face, then the two eyeballs' new middles) and head_d.png (the skin's colours in the game head's
// texture layout). Only the player's PC has it; the driver models (driver-models.js) put it on the base head when asked.
const fs = require('fs'), path = require('path'), zlib = require('zlib');

/** A PNG read (8-bit RGB or RGBA, not interlaced): { w, h, data RGBA } */
function pngRead(b) {
  let o = 8, w = 0, h = 0, ct = 0, depth = 0; const idat = [];
  while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; } else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; o += 12 + n; }
  if (depth !== 8 || ![2, 6].includes(ct)) throw new Error('PNG must be 8-bit RGB or RGBA');
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * 4), row = Buffer.alloc(w * bpp), prev = Buffer.alloc(w * bpp);
  for (let y = 0, p = 0; y < h; y++) { const f = raw[p++]; for (let x = 0; x < w * bpp; x++) { const a = x >= bpp ? row[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0, v = raw[p++]; let r; if (f === 0) r = v; else if (f === 1) r = v + a; else if (f === 2) r = v + up; else if (f === 3) r = v + ((a + up) >> 1); else { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); } row[x] = r & 255; }
    for (let x = 0; x < w; x++) { const q = (y * w + x) * 4; px[q] = row[x * bpp]; px[q + 1] = row[x * bpp + 1]; px[q + 2] = row[x * bpp + 2]; px[q + 3] = bpp === 4 ? row[x * bpp + 3] : 255; } row.copy(prev); }
  return { w, h, data: px };
}

let cache = null;
/** The face in a folder, or null: { base, nV, P (Float32Array nV x 3), eyes [[x,y,z],[x,y,z]], tex () => { w, h, data } } */
function loadFace(dir) {
  try {
    const j = path.join(dir, 'face.json'), b = path.join(dir, 'face.bin'), t = path.join(dir, 'head_d.png'), dp = path.join(dir, 'detail.png'), dst = (() => { try { return fs.statSync(dp).mtimeMs; } catch { return 0; } })(); const st = fs.statSync(j).mtimeMs + ':' + fs.statSync(b).mtimeMs + ':' + fs.statSync(t).mtimeMs + ':' + dst;
    if (cache?.dir === dir && cache.st === st) return cache.face;
    const J = JSON.parse(fs.readFileSync(j, 'utf8')), B = fs.readFileSync(b), F = new Float32Array(B.buffer.slice(B.byteOffset, B.byteOffset + B.length)); if (!J.base || F.length !== J.nV * 3 + 6) return null;
    let tex = null, det, at = null, sc = null; const face = { base: J.base, hair: J.hair || null, hairColour: Array.isArray(J.hairColour) ? J.hairColour : null, eyeColour: Array.isArray(J.eyeColour) && J.eyeColour.length === 3 ? J.eyeColour : null, nV: J.nV, P: F.subarray(0, J.nV * 3), eyes: [Array.from(F.subarray(J.nV * 3, J.nV * 3 + 3)), Array.from(F.subarray(J.nV * 3 + 3))], tex: () => tex ||= pngRead(fs.readFileSync(t)),
      skinDetail: Number.isFinite(J.skinDetail) ? Math.max(0, Math.min(3, J.skinDetail)) : 1, skinTone: Number.isFinite(J.skinTone) ? Math.max(-1, Math.min(1, J.skinTone)) : 0, scalp: J.scalp === 'hair',
      /* the colours with the skin's fine detail (pores, freckles: detail.png, 128 = as it is, 1/400 a step) laid over them, s times as
         strongly as made (0: none), and the skin made lighter or darker (tone, -1 to 1: a quarter either way); with hair
         ({ of, get () => its head's colours, colour }), the hair that head has painted on its scalp, in the hair's colour. The last asked for is kept */
      skin(s, tone = 0, hair = null) { const T0 = face.tex(); if (det === undefined) det = dst ? pngRead(fs.readFileSync(dp)) : null; const ds = det && det.w === T0.w && det.h === T0.h && s > 0 ? s : 0, k = 1 + 0.25 * (Math.max(-1, Math.min(1, tone || 0))), hk = hair ? hair.of + JSON.stringify(hair.colour) : '';
        if (sc?.hk !== hk) { const ht = hair?.get(); sc = { hk, T: ht ? paintScalp(T0, ht, hair.colour) : T0 }; at = null; } const T = sc.T; if (!ds && k === 1) return T; if (at?.s === ds && at.k === k) return at.T;
        const d = Buffer.alloc(T.data.length), D = det?.data; for (let i = 0; i < d.length; i += 4) { for (let q = 0; q < 3; q++) d[i + q] = Math.max(0, Math.min(255, Math.round(T.data[i + q] * k * (ds ? 1 + ds * (D[i + q] - 128) / 400 : 1)))); d[i + 3] = T.data[i + 3]; }
        at = { s: ds, k, T: { w: T.w, h: T.h, data: d } }; return at.T; } };
    cache = { dir, st, face }; return face;
  } catch { return null; }
}

/** Paints the face's scalp with the short hair a head has painted on its own (its texture, in the layout every head shares): where
    it's darker or greyer than that head's cheeks, in the hair's colour (as the hair's material takes it, linear: drawn about 2.4 times
    darker) and as light or dark as that head paints it. The brows, eyes and cheeks stay the face's own. */
function paintScalp(T, ht, colour) {
  const N = T.w, out = Buffer.from(T.data), HC = colour ? colour.map(x => Math.round(255 * Math.min(1, (v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)(x / 2.4)))) : [60, 44, 34];
  const at = (u, v) => { const o = (Math.min(ht.h - 1, Math.floor(v * ht.h)) * ht.w + Math.min(ht.w - 1, Math.floor(u * ht.w))) * 4; return [ht.data[o], ht.data[o + 1], ht.data[o + 2]]; }, chroma = (c) => (c[0] - c[2]) / (c[0] + c[1] + c[2] + 1), lum = (c) => c[0] + c[1] + c[2];
  let sk = [0, 0, 0], n0 = 0; for (const [u0, v0] of [[0.37, 0.5], [0.63, 0.5]]) for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const c = at(u0 + i * 0.002, v0 + j * 0.002); sk = sk.map((x, q) => x + c[q]); n0++; } sk = sk.map(x => x / n0);
  const SL = lum(sk), SC = chroma(sk), keep = (u, v) => { if (v > 0.62) return 1; const r = Math.hypot((u - 0.5) / 0.19, (v - 0.47) / 0.2); return r <= 1 ? 1 : r >= 1.15 ? 0 : 1 - (r - 1) / 0.15; }; // (the face itself, an oval: brows, eyes, cheeks)
  const mask = new Float32Array(N * N); let sl = 0, sn = 0;
  for (let k = 0; k < N * N; k++) { const u = (k % N + 0.5) / N, v = (Math.floor(k / N) + 0.5) / N; const kw = keep(u, v); if (kw >= 1) continue; const c = at(u, v), m = Math.min(1, Math.max(0, (0.66 - lum(c) / SL) / 0.14, (SC - 0.035 - chroma(c)) / 0.03)) * (1 - kw); mask[k] = m; if (m > 0.9) { sl += lum(c); sn++; } }
  { const r = Math.max(1, Math.round(N / 1024)), M2 = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, c = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; s += mask[Y * N + X]; c++; } M2[y * N + x] = s / c; } mask.set(M2); } // (soft at the edges)
  const ml = sl / Math.max(1, sn); for (let k = 0; k < N * N; k++) { const m = mask[k]; if (m <= 0) continue; const c = at((k % N + 0.5) / N, (Math.floor(k / N) + 0.5) / N), t = Math.min(1.5, Math.max(0.5, (c[0] + c[1] + c[2]) / ml)); for (let q = 0; q < 3; q++) out[k * 4 + q] = Math.round(out[k * 4 + q] * (1 - m) + Math.min(255, HC[q] * t) * m); }
  return { w: T.w, h: T.h, data: out };
}

/** Where everything near the face goes as the skin moves: each place moved as the skin around it (gaussian, sigma) does.
    P0 the base head's skin, P1 the face's. With N0 (the skin's normals), what lay on the skin stays at least as far out from it as
    it was (hair against the forehead, where the skin moved more than round it). Returns (x, y, z) => [x, y, z]. */
function mover(P0, P1, sigma = 0.008, N0 = null) {
  const n = P0.length / 3, cs = sigma * 3, cell = new Map(), key = (x, y, z) => Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs);
  for (let i = 0; i < n; i++) { const k = key(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); let L = cell.get(k); if (!L) cell.set(k, L = []); L.push(i); }
  return (x, y, z) => { const cx = Math.floor(x / cs), cy = Math.floor(y / cs), cz = Math.floor(z / cs), s = [0, 0, 0]; let sw = 0, near = -1, nd = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = cell.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!L) continue; for (const i of L) { const d2 = (P0[i * 3] - x) ** 2 + (P0[i * 3 + 1] - y) ** 2 + (P0[i * 3 + 2] - z) ** 2; if (d2 < nd) { nd = d2; near = i; } const w = Math.exp(-d2 / (2 * sigma * sigma)); sw += w; for (let q = 0; q < 3; q++) s[q] += w * (P1[i * 3 + q] - P0[i * 3 + q]); } }
    if (near < 0) return [x, y, z]; const q = sw > 1e-6 ? [x + s[0] / sw, y + s[1] / sw, z + s[2] / sw] : [x + P1[near * 3] - P0[near * 3], y + P1[near * 3 + 1] - P0[near * 3 + 1], z + P1[near * 3 + 2] - P0[near * 3 + 2]];
    if (N0) { const i = near * 3, d0 = (x - P0[i]) * N0[i] + (y - P0[i + 1]) * N0[i + 1] + (z - P0[i + 2]) * N0[i + 2]; if (d0 > -0.003 && d0 < 0.03) { const d1 = (q[0] - P1[i]) * N0[i] + (q[1] - P1[i + 1]) * N0[i + 1] + (q[2] - P1[i + 2]) * N0[i + 2]; if (d1 < d0) for (let c = 0; c < 3; c++) q[c] += (d0 - d1) * N0[i + c]; } }
    return q; }; /* (far from the skin: as the nearest place) */
}

/** Smooth normals of a mesh (places at the same spot share one) */
function normals(P, T) {
  const n = P.length / 3, key = new Map(), id = new Int32Array(n); for (let i = 0; i < n; i++) { const k = Math.round(P[i * 3] * 1e5) + ',' + Math.round(P[i * 3 + 1] * 1e5) + ',' + Math.round(P[i * 3 + 2] * 1e5); let g = key.get(k); if (g == null) key.set(k, g = key.size); id[i] = g; }
  const G = new Float64Array(key.size * 3); for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const v of [T[t], T[t + 1], T[t + 2]]) for (let q = 0; q < 3; q++) G[id[v] * 3 + q] += N[q]; }
  const O = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const g = id[i] * 3, l = Math.hypot(G[g], G[g + 1], G[g + 2]) || 1; for (let q = 0; q < 3; q++) O[i * 3 + q] = G[g + q] / l; } return O;
}

/** Where a place in the skin's texture layout is: (u, v) => the triangles there, each [a, b, c, wa, wb, wc]
    (several where the layout overlaps; the nearest within 0.02 when none) */
function uvLocator(U, T, N = 256) {
  const cells = Array.from({ length: N * N }, () => []);
  for (let t = 0; t < T.length; t += 3) { const us = [0, 1, 2].map(k => U[T[t + k] * 2]), vs = [0, 1, 2].map(k => U[T[t + k] * 2 + 1]); const x0 = Math.max(0, Math.floor(Math.min(...us) * N)), x1 = Math.min(N - 1, Math.floor(Math.max(...us) * N)), y0 = Math.max(0, Math.floor(Math.min(...vs) * N)), y1 = Math.min(N - 1, Math.floor(Math.max(...vs) * N)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * N + x].push(t); }
  return (u, v) => { const c = cells[Math.min(N - 1, Math.max(0, Math.floor(v * N))) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N)))], hits = []; let best = null, bd = 1e9;
    for (const t of c) { const a = T[t], b = T[t + 1], d = T[t + 2], ax = U[a * 2], ay = U[a * 2 + 1], bx = U[b * 2] - ax, by = U[b * 2 + 1] - ay, cx = U[d * 2] - ax, cy = U[d * 2 + 1] - ay, px = u - ax, py = v - ay, den = bx * cy - by * cx; if (Math.abs(den) < 1e-14) continue;
      const l1 = (px * cy - py * cx) / den, l2 = (bx * py - by * px) / den, l0 = 1 - l1 - l2, out = Math.max(0, -l0, -l1, -l2), L = [Math.max(0, l0), Math.max(0, l1), Math.max(0, l2)], s = L[0] + L[1] + L[2], h = [a, b, d, L[0] / s, L[1] / s, L[2] / s];
      if (out < 1e-6) hits.push(h); if (out < bd) { bd = out; best = h; } }
    return hits.length ? hits : bd < 0.02 ? [best] : []; };
}
/** The two eyeballs' middles (left, x > 0, first) from the eyes' places (float32 x, y, z each) */
function eyeMiddles(buf) {
  const fit = (pts) => { const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], b = [0, 0, 0, 0]; for (const p of pts) { const r = [2 * p[0], 2 * p[1], 2 * p[2], 1], y = p[0] ** 2 + p[1] ** 2 + p[2] ** 2; for (let i = 0; i < 4; i++) { b[i] += r[i] * y; for (let j = 0; j < 4; j++) M[i][j] += r[i] * r[j]; } }
    for (let i = 0; i < 4; i++) { let p = i; for (let k = i + 1; k < 4; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let k = 0; k < 4; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; b[k] -= f * b[i]; } }
    return [b[0] / M[0][0], b[1] / M[1][1], b[2] / M[2][2]]; };
  const L = [], R = []; for (let i = 0; i + 12 <= buf.length; i += 12) { const p = [buf.readFloatLE(i), buf.readFloatLE(i + 4), buf.readFloatLE(i + 8)]; (p[0] > 0 ? L : R).push(p); } return [fit(L), fit(R)];
}
module.exports = { paintScalp, loadFace, mover, normals, pngRead, eyeMiddles, uvLocator, faceDir: (dataDir) => path.join(dataDir, 'face') };
