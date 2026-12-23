/* geometry for the face mod trial: closest points on a triangle mesh (a grid), a similarity fit, a small renderer */
function closestOnTri(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  /* (Ericson, Real-Time Collision Detection 5.1.5): [u, v, w] weights of a, b, c */
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [0, 1 - w, w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [1 - v - w, v, w];
}
/** A mesh to ask for its nearest point: P (xyz), T (triangles). near(x,y,z) gives { t, b: [u,v,w], d2, p } */
function grid(P, T) {
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); }
  const diag = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), cs = diag / Math.max(48, Math.round(Math.sqrt(T.length / 3) / 2)) /* (finer for a big mesh) */, nx = Math.ceil((mx[0] - mn[0]) / cs) + 1, ny = Math.ceil((mx[1] - mn[1]) / cs) + 1, nz = Math.ceil((mx[2] - mn[2]) / cs) + 1;
  const cell = new Map(), key = (i, j, k) => (i * ny + j) * nz + k, ci = (v, c) => Math.max(0, Math.min([nx, ny, nz][c] - 1, Math.floor((v - mn[c]) / cs)));
  for (let t = 0; t < T.length / 3; t++) { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3; const lo = [0, 1, 2].map(q => ci(Math.min(P[a + q], P[b + q], P[c + q]), q)), hi = [0, 1, 2].map(q => ci(Math.max(P[a + q], P[b + q], P[c + q]), q));
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const K = key(i, j, k); let L = cell.get(K); if (!L) cell.set(K, L = []); L.push(t); } }
  const mark = new Int32Array(T.length / 3).fill(-1); let qn = 0;
  function near(x, y, z, maxR = diag, ok = null) {
    qn++; const I = ci(x, 0), J = ci(y, 1), K = ci(z, 2); let best = null, bd = Infinity;
    for (let r = 0; r <= Math.ceil(maxR / cs) + 1; r++) {
      if (best && (r - 1) * cs > Math.sqrt(bd)) break;
      for (let i = Math.max(0, I - r); i <= Math.min(nx - 1, I + r); i++) for (let j = Math.max(0, J - r); j <= Math.min(ny - 1, J + r); j++) { const side = Math.abs(i - I) === r || Math.abs(j - J) === r; /* (only the cells of this ring's shell) */
        for (let k = K - r; k <= K + r; k += side || r === 0 ? 1 : 2 * r) {
        if (k < 0 || k >= nz) continue;
        const L = cell.get(key(i, j, k)); if (!L) continue;
        for (const t of L) { if (mark[t] === qn) continue; mark[t] = qn; if (ok && !ok(t)) continue; const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
          const w = closestOnTri(x, y, z, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
          const qx = w[0] * P[a] + w[1] * P[b] + w[2] * P[c], qy = w[0] * P[a + 1] + w[1] * P[b + 1] + w[2] * P[c + 1], qz = w[0] * P[a + 2] + w[1] * P[b + 2] + w[2] * P[c + 2], d = (qx - x) ** 2 + (qy - y) ** 2 + (qz - z) ** 2;
          if (d < bd) { bd = d; best = { t, b: w, d2: d, p: [qx, qy, qz] }; } }
      } }
    }
    return best;
  }
  const FN = new Float32Array(T.length); for (let t = 0; t < T.length / 3; t++) { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...N) || 1; FN[t * 3] = N[0] / l; FN[t * 3 + 1] = N[1] / l; FN[t * 3 + 2] = N[2] / l; }
  { /* (a mesh wound the other way round: its normals turned to face outwards) */ const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2; let out = 0; for (let t = 0; t < T.length / 3; t++) { const a = T[t * 3] * 3; out += FN[t * 3] * (P[a] - cx) + FN[t * 3 + 1] * (P[a + 1] - cy) + FN[t * 3 + 2] * (P[a + 2] - cz); } if (out < 0) for (let i = 0; i < FN.length; i++) FN[i] = -FN[i]; }
  /** the nearest point on a triangle facing within about 70 degrees of n */
  const nearFacing = (x, y, z, n, maxR) => near(x, y, z, maxR, (t) => FN[t * 3] * n[0] + FN[t * 3 + 1] * n[1] + FN[t * 3 + 2] * n[2] > 0.34);
  return { near, nearFacing, FN, diag, mn, mx };
}
/** Points to ask for the nearest one (a k-d tree): P (xyz). near(x, y, z) gives { i, d2 }; quick however far away the question is */
function kdtree(P) {
  const n = P.length / 3, ix = new Int32Array(n).map((_, i) => i), node = [];
  const build = (lo, hi, d) => { if (hi - lo <= 8) return { lo, hi }; const m = (lo + hi) >> 1, s = ix.subarray(lo, hi), sorted = Array.from(s).sort((a, b) => P[a * 3 + d] - P[b * 3 + d]); s.set(sorted); return { d, v: P[ix[m] * 3 + d], l: build(lo, m, (d + 1) % 3), r: build(m, hi, (d + 1) % 3) }; };
  const root = build(0, n, 0);
  function near(x, y, z) { const q = [x, y, z]; let bi = -1, bd = Infinity;
    const go = (N) => { if (N.lo != null) { for (let k = N.lo; k < N.hi; k++) { const i = ix[k], d = (P[i * 3] - x) ** 2 + (P[i * 3 + 1] - y) ** 2 + (P[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return; }
      const o = q[N.d] - N.v, a = o < 0 ? N.l : N.r, b = o < 0 ? N.r : N.l; go(a); if (o * o < bd) go(b); };
    go(root); return { i: bi, d2: bd, p: [P[bi * 3], P[bi * 3 + 1], P[bi * 3 + 2]] }; }
  return { near };
}
/** The similarity (scale, rotation, move) that best takes the points A onto B (Umeyama): { s, R (row major 3x3), t } */
function similarity(A, B) {
  const n = A.length / 3, ma = [0, 0, 0], mb = [0, 0, 0]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { ma[c] += A[i * 3 + c] / n; mb[c] += B[i * 3 + c] / n; }
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let va = 0;
  for (let i = 0; i < n; i++) { const a = [0, 1, 2].map(c => A[i * 3 + c] - ma[c]), b = [0, 1, 2].map(c => B[i * 3 + c] - mb[c]); va += a[0] ** 2 + a[1] ** 2 + a[2] ** 2; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r * 3 + c] += b[r] * a[c] / n; }
  va /= n;
  /* rotation from S by the quaternion method (Horn): the eigenvector of the 4x4 with the biggest eigenvalue, by power iteration */
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
  const N = [[xx + yy + zz, zy - yz, xz - zx, yx - xy], [zy - yz, xx - yy - zz, xy + yx, zx + xz], [xz - zx, xy + yx, -xx + yy - zz, yz + zy], [yx - xy, zx + xz, yz + zy, -xx - yy + zz]];
  const sh = 10 * (Math.abs(xx) + Math.abs(yy) + Math.abs(zz) + Math.abs(xy) + Math.abs(xz) + Math.abs(yx) + Math.abs(yz) + Math.abs(zx) + Math.abs(zy)) + 1e-12; for (let i = 0; i < 4; i++) N[i][i] += sh;
  let q = [1, 0, 0, 0]; for (let it = 0; it < 200; it++) { const r = N.map(row => row[0] * q[0] + row[1] * q[1] + row[2] * q[2] + row[3] * q[3]), l = Math.hypot(...r); q = r.map(v => v / l); }
  const [w, x, y, z] = q, R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  let tr = 0; for (let i = 0; i < n; i++) { const a = [0, 1, 2].map(c => A[i * 3 + c] - ma[c]), b = [0, 1, 2].map(c => B[i * 3 + c] - mb[c]); for (let r = 0; r < 3; r++) tr += b[r] * (R[r * 3] * a[0] + R[r * 3 + 1] * a[1] + R[r * 3 + 2] * a[2]); }
  const s = tr / n / va, t = [0, 1, 2].map(r => mb[r] - s * (R[r * 3] * ma[0] + R[r * 3 + 1] * ma[1] + R[r * 3 + 2] * ma[2]));
  return { s, R, t };
}
const apply = (X, x, y, z) => [X.s * (X.R[0] * x + X.R[1] * y + X.R[2] * z) + X.t[0], X.s * (X.R[3] * x + X.R[4] * y + X.R[5] * z) + X.t[1], X.s * (X.R[6] * x + X.R[7] * y + X.R[8] * z) + X.t[2]];
const invert = (X) => { const Rt = [X.R[0], X.R[3], X.R[6], X.R[1], X.R[4], X.R[7], X.R[2], X.R[5], X.R[8]], s = 1 / X.s, t = [0, 1, 2].map(r => -s * (Rt[r * 3] * X.t[0] + Rt[r * 3 + 1] * X.t[1] + Rt[r * 3 + 2] * X.t[2])); return { s, R: Rt, t }; };
const compose = (A, B) => { /* A after B */ const R = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R.push(A.R[r * 3] * B.R[c] + A.R[r * 3 + 1] * B.R[3 + c] + A.R[r * 3 + 2] * B.R[6 + c]); const t = apply(A, ...B.t); return { s: A.s * B.s, R, t }; };
/** A texture looked up (bilinear, wrapping): [r, g, b] */
function sample(T, u, v) {
  const x = u * T.w - 0.5, y = v * T.h - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, o = [0, 0, 0];
  for (const [dx, dy, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const X = ((x0 + dx) % T.w + T.w) % T.w, Y = Math.min(T.h - 1, Math.max(0, y0 + dy)), q = (Y * T.w + X) * 4; o[0] += T.px[q] * k; o[1] += T.px[q + 1] * k; o[2] += T.px[q + 2] * k; }
  return o;
}
/** How opaque a texture is at a place (nearest pixel, 0 to 255) */
const alphaAt = (T, u, v) => T.px[(Math.min(T.h - 1, Math.max(0, Math.floor(v * T.h))) * T.w + (((Math.floor(u * T.w) % T.w) + T.w) % T.w)) * 4 + 3];
/** Meshes drawn (perspective, z-buffer, textured, one light): parts [{ P, T, U, tex, col }] seen from angle a (radians round the head), to RGBA. */
function render(parts, { w = 480, h = 600, a = 0, at = [0, 1.585, 0], dist = 0.55, fov = 30, bg = [38, 40, 46] } = {}) {
  const px = Buffer.alloc(w * h * 4), zb = new Float32Array(w * h).fill(Infinity); for (let i = 0; i < w * h; i++) { px[i * 4] = bg[0]; px[i * 4 + 1] = bg[1]; px[i * 4 + 2] = bg[2]; px[i * 4 + 3] = 255; }
  const eye = [at[0] + Math.sin(a) * dist, at[1] + 0.02, at[2] + Math.cos(a) * dist], f = 1 / Math.tan(fov * Math.PI / 360) * h / 2;
  const fw = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], fl = Math.hypot(...fw), F = fw.map(v => v / fl), Rr = [-F[2], 0, F[0]].map(v => v / Math.hypot(F[2], F[0])), Up = [Rr[1] * F[2] - Rr[2] * F[1], Rr[2] * F[0] - Rr[0] * F[2], Rr[0] * F[1] - Rr[1] * F[0]];
  const Lt = [-0.45 + Math.sin(a) * 0.6, 0.55, 0.7 + Math.cos(a) * 0.3]; const ll = Math.hypot(...Lt); for (let i = 0; i < 3; i++) Lt[i] /= ll;
  for (const M of parts) {
    const n = M.P.length / 3, S = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const d = [M.P[i * 3] - eye[0], M.P[i * 3 + 1] - eye[1], M.P[i * 3 + 2] - eye[2]], x = d[0] * Rr[0] + d[1] * Rr[1] + d[2] * Rr[2], y = d[0] * Up[0] + d[1] * Up[1] + d[2] * Up[2], z = d[0] * F[0] + d[1] * F[1] + d[2] * F[2]; S[i * 3] = w / 2 + x / z * f; S[i * 3 + 1] = h / 2 - y / z * f; S[i * 3 + 2] = z; }
    for (let t = 0; t < M.T.length; t += 3) {
      const a0 = M.T[t], b0 = M.T[t + 1], c0 = M.T[t + 2], A = a0 * 3, B = b0 * 3, C = c0 * 3;
      const e1 = [M.P[B] - M.P[A], M.P[B + 1] - M.P[A + 1], M.P[B + 2] - M.P[A + 2]], e2 = [M.P[C] - M.P[A], M.P[C + 1] - M.P[A + 1], M.P[C + 2] - M.P[A + 2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...N) || 1;
      let lam = 0.32 + 0.75 * Math.max(0, (N[0] * Lt[0] + N[1] * Lt[1] + N[2] * Lt[2]) / nl);
      const x0 = S[A], y0 = S[A + 1], x1 = S[B], y1 = S[B + 1], x2 = S[C], y2 = S[C + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (ar >= 0 || !(S[A + 2] > 0.05)) continue; /* (facing away) */
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))), minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const px_ = x + 0.5, py_ = y + 0.5, l0 = ((x1 - px_) * (y2 - py_) - (x2 - px_) * (y1 - py_)) / ar, l1 = ((x2 - px_) * (y0 - py_) - (x0 - px_) * (y2 - py_)) / ar, l2 = 1 - l0 - l1; if (l0 < 0 || l1 < 0 || l2 < 0) continue;
        const iz = l0 / S[A + 2] + l1 / S[B + 2] + l2 / S[C + 2], z = 1 / iz, k = y * w + x; if (z >= zb[k]) continue; zb[k] = z;
        if (M.N) { const nx = l0 * M.N[a0 * 3] + l1 * M.N[b0 * 3] + l2 * M.N[c0 * 3], ny = l0 * M.N[a0 * 3 + 1] + l1 * M.N[b0 * 3 + 1] + l2 * M.N[c0 * 3 + 1], nz = l0 * M.N[a0 * 3 + 2] + l1 * M.N[b0 * 3 + 2] + l2 * M.N[c0 * 3 + 2], q = Math.hypot(nx, ny, nz) || 1; lam = 0.32 + 0.75 * Math.max(0, (nx * Lt[0] + ny * Lt[1] + nz * Lt[2]) / q); }
        let col = M.col || [200, 200, 200]; if (M.tex) { const u = (l0 * M.U[a0 * 2] / S[A + 2] + l1 * M.U[b0 * 2] / S[B + 2] + l2 * M.U[c0 * 2] / S[C + 2]) * z, v = (l0 * M.U[a0 * 2 + 1] / S[A + 2] + l1 * M.U[b0 * 2 + 1] / S[B + 2] + l2 * M.U[c0 * 2 + 1] / S[C + 2]) * z; col = sample(M.tex, u, v); }
        px[k * 4] = Math.min(255, col[0] * lam); px[k * 4 + 1] = Math.min(255, col[1] * lam); px[k * 4 + 2] = Math.min(255, col[2] * lam);
      }
    }
  }
  return { w, h, px };
}
/** Pictures side by side (same height), to one RGBA */
function sideBySide(L, gap = 8) { const h = L[0].h, w = L.reduce((a, x) => a + x.w, 0) + gap * (L.length - 1), px = Buffer.alloc(w * h * 4, 255); let ox = 0; for (const I of L) { for (let y = 0; y < h; y++) I.px.copy(px, (y * w + ox) * 4, y * I.w * 4, (y + 1) * I.w * 4); ox += I.w + gap; } return { w, h, px }; }
/** Vertex normals, welded where vertices share a place (so seams stay smooth) */
function normals(P, T) { const n = P.length / 3, key = new Map(), id = new Int32Array(n); for (let i = 0; i < n; i++) { const k = Math.round(P[i * 3] * 1e5) + "," + Math.round(P[i * 3 + 1] * 1e5) + "," + Math.round(P[i * 3 + 2] * 1e5); let g = key.get(k); if (g == null) key.set(k, g = key.size); id[i] = g; } const G = new Float64Array(key.size * 3); for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const v of [T[t], T[t + 1], T[t + 2]]) for (let q = 0; q < 3; q++) G[id[v] * 3 + q] += N[q]; } const O = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const g = id[i] * 3, l = Math.hypot(G[g], G[g + 1], G[g + 2]) || 1; for (let q = 0; q < 3; q++) O[i * 3 + q] = G[g + q] / l; } return { N: O, id, groups: key.size }; }
/** How curved the surface is at each vertex (the way the normal points: plus for a hollow, minus for a bump), from its neighbours */
function curvature(P, T) {
  const g = normals(P, T), id = g.id, nG = g.groups, sum = new Float64Array(nG * 3), d2 = new Float64Array(nG), cnt = new Float64Array(nG), rep = new Int32Array(nG).fill(-1); for (let i = 0; i < id.length; i++) if (rep[id[i]] < 0) rep[id[i]] = i;
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k], b = T[t + (k + 1) % 3]; for (const [x, y] of [[a, b], [b, a]]) { const gx = id[x]; for (let c = 0; c < 3; c++) sum[gx * 3 + c] += P[y * 3 + c]; d2[gx] += (P[y * 3] - P[x * 3]) ** 2 + (P[y * 3 + 1] - P[x * 3 + 1]) ** 2 + (P[y * 3 + 2] - P[x * 3 + 2]) ** 2; cnt[gx]++; } }
  const H = new Float32Array(id.length); let out = 0; const mid = [0, 1, 2].map(c => { let s = 0; for (let i = 0; i < P.length / 3; i++) s += P[i * 3 + c]; return s / (P.length / 3); });
  for (let i = 0; i < id.length; i++) { const q = id[i], n = cnt[q]; if (!n) continue; const L = [0, 1, 2].map(c => sum[q * 3 + c] / n - P[i * 3 + c]); H[i] = 2 * (L[0] * g.N[i * 3] + L[1] * g.N[i * 3 + 1] + L[2] * g.N[i * 3 + 2]) / (d2[q] / n); out += (P[i * 3] - mid[0]) * g.N[i * 3] + (P[i * 3 + 1] - mid[1]) * g.N[i * 3 + 1] + (P[i * 3 + 2] - mid[2]) * g.N[i * 3 + 2]; }
  if (out < 0) for (let i = 0; i < H.length; i++) H[i] = -H[i]; /* (a mesh wound the other way round) */
  return H;
}
/** The sphere best through some points (least squares): { c, r } */
function sphereFit(pts) {
  /* |p|^2 = 2 p.c + (r^2 - |c|^2): linear in c and k; the normal equations solved (4 x 4) */
  const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], b = [0, 0, 0, 0];
  for (const p of pts) { const row = [2 * p[0], 2 * p[1], 2 * p[2], 1], y = p[0] ** 2 + p[1] ** 2 + p[2] ** 2; for (let i = 0; i < 4; i++) { b[i] += row[i] * y; for (let j = 0; j < 4; j++) M[i][j] += row[i] * row[j]; } }
  for (let i = 0; i < 4; i++) { let p = i; for (let k = i + 1; k < 4; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let k = 0; k < 4; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; b[k] -= f * b[i]; } }
  const x = b.map((v, i) => v / M[i][i]), c = [x[0], x[1], x[2]]; return { c, r: Math.sqrt(Math.max(0, x[3] + c[0] ** 2 + c[1] ** 2 + c[2] ** 2)) };
}
/** A displacement (per place, xyz) smoothed over the surface: each the gaussian-weighted mean of those within 2.5 sigma of it */
function smoothNear(P, D, sigma, keep) {
  const n = P.length / 3, cs = sigma * 2.5, cell = new Map(), key = (x, y, z) => Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs), out = new Float32Array(D);
  for (let i = 0; i < n; i++) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let L = cell.get(k); if (!L) cell.set(k, L = []); L.push(i); }
  for (let i = 0; i < n; i++) { if (keep && !keep(i)) continue; const cx = Math.floor(P[i * 3] / cs), cy = Math.floor(P[i * 3 + 1] / cs), cz = Math.floor(P[i * 3 + 2] / cs), s = [0, 0, 0]; let sw = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = cell.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!L) continue; for (const j of L) { const d2 = (P[j * 3] - P[i * 3]) ** 2 + (P[j * 3 + 1] - P[i * 3 + 1]) ** 2 + (P[j * 3 + 2] - P[i * 3 + 2]) ** 2; if (d2 > cs * cs) continue; const w = Math.exp(-d2 / (2 * sigma * sigma)); for (let k = 0; k < 3; k++) s[k] += w * D[j * 3 + k]; sw += w; } }
    for (let k = 0; k < 3; k++) out[i * 3 + k] = s[k] / sw; }
  return out;
}
module.exports = { normals, curvature, sphereFit, smoothNear, alphaAt, closestOnTri, grid, kdtree, similarity, apply, invert, compose, sample, render, sideBySide };
