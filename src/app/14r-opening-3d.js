'use strict';
/*
  The opening's 3D pictures, made beforehand so they play without a hitch (as the season's racing shots are, see noir.js):
  the title sequence's logo (the user's own, traced and made solid), the race intro's globe (the season's races, region by
  region) and its tyres (on the race's own main straight, with the wheels its cars use). Each is a set of pictures
  { fps, w, h, frames: [webp Blob] }. The logo and the globe have a little 3D scene of their own; the tyres are filmed in
  the replay's, as the intro's circuit is (TY.rec: set for one frame while they're filmed, or while a video is made).
*/
const OP3 = { v: 5, fps: 30, logo: 3, mem: new Map(), earth: null };
const op3Yield = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); });
/** n pictures w × h, each drawn by draw(g, f), kept as webp (say: how far along, 0–1). */
async function op3Film(n, w, h, draw, say) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), frames = new Array(n), wait = [];
  for (let f = 0; f < n; f++) {
    await draw(g, f); wait.push(new Promise(res => cv.toBlob(b => { frames[f] = b; res(); }, 'image/webp', 0.88)));
    if (wait.length > 6) await wait.shift(); if (!(f % 10)) { say?.(f / n); await op3Yield(); }
  }
  await Promise.all(wait); return frames.every(Boolean) ? frames : null;
}
/** A 3D renderer of its own, see-through where nothing's drawn; given back with op3Free. */
function op3Gl(w, h) { const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(w, h, false); R.outputEncoding = THREE.sRGBEncoding; R.setClearColor(0x000000, 0); return R; }
const op3Free = (R) => { try { R.dispose(); R.forceContextLoss(); } catch { } };
const op3Hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length; };
/** Kept between visits: from memory, else this PC, else made (and kept). */
async function op3Keep(key, make) {
  if (OP3.mem.has(key)) return OP3.mem.get(key); const kept = await mtGet(key).catch(() => null); if (kept?.frames?.length) { OP3.mem.set(key, kept); return kept; }
  const set = await make(); if (set?.frames?.length) { OP3.mem.set(key, set); mtPut(key, set).catch(e => console.warn('opening keep', e)); } return set;
}
/** The picture made beforehand that a moment of the opening needs (for a video, which waits for it), or null. */
function bcPreAt(B, part, u) {
  const at = (S, t) => S && t >= 0 && Math.floor(t * S.fps) < S.frames.length ? S.frames[Math.floor(t * S.fps)] : null;
  if (part === 'bc-title') return at(B.lg, u); if (part === 'bc-intro') { const v = u - BCI.tyres, d = v - (tyLen() - TY_DIVE), t1 = B.ty?.t1 && v >= 0 ? at({ fps: B.ty.fps, frames: B.ty.t1 }, Math.max(0, d)) : null; /* (shown in the hole from the start, still until the dive) */ return at(B.globe, u - BCI.globe) || (B.globe && u >= BCI.track && u < BCI.track + BCI.gx ? B.globe.frames[B.globe.frames.length - 1] : null) || (t1 ? [at(B.ty, v), t1].filter(Boolean) : at(B.ty, v)); } return null;
}

/* ---- the logo: traced and made solid; the camera flies into its gap, and the gap shows the first driver behind it ---- */
/** Outlines where a field (W2 × H2, 0–255) crosses its middle: a point on each pixel edge it crosses, where it crosses it (marching squares), so edges come out smooth, not stepped. */
function op3Loops(v, W2, H2) {
  const T = 127.5, pt = new Map(), adj = new Map(), V = (i, j) => v[j * W2 + i];
  const hp = (i, j) => { const id = (j * W2 + i) * 2; if (!pt.has(id)) { const a = V(i, j), b = V(i + 1, j); pt.set(id, [i + (T - a) / (b - a), j]); } return id; };
  const vp = (i, j) => { const id = (j * W2 + i) * 2 + 1; if (!pt.has(id)) { const a = V(i, j), b = V(i, j + 1); pt.set(id, [i, j + (T - a) / (b - a)]); } return id; };
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
  for (let j = 0; j < H2 - 1; j++) for (let i = 0; i < W2 - 1; i++) {
    const A = V(i, j) > T, B = V(i + 1, j) > T, C = V(i + 1, j + 1) > T, Dd = V(i, j + 1) > T; if (A === B && B === C && C === Dd) continue;
    const top = A !== B ? hp(i, j) : -1, right = B !== C ? vp(i + 1, j) : -1, bot = Dd !== C ? hp(i, j + 1) : -1, left = A !== Dd ? vp(i, j) : -1;
    if (A === C && B === Dd) { const mid = (V(i, j) + V(i + 1, j) + V(i + 1, j + 1) + V(i, j + 1)) / 4 > T; if (mid === A) { link(top, right); link(left, bot); } else { link(top, left); link(right, bot); } } /* (a saddle: the middle says which corners join) */
    else { const e = [top, right, bot, left].filter(z => z >= 0); link(e[0], e[1]); }
  }
  const seen = new Set(), loops = [];
  for (const s of adj.keys()) { if (seen.has(s)) continue; const L = []; let prev = -1, cur = s; for (let n = 0; n < 4e6; n++) { seen.add(cur); L.push(pt.get(cur)); const nb = adj.get(cur), nx = nb[0] !== prev ? nb[0] : nb[1]; if (nx == null || nx === s || seen.has(nx)) break; prev = cur; cur = nx; } if (L.length > 12) loops.push(L); }
  return loops;
}
const op3Area = (Q) => Q.reduce((s, p, i) => { const q = Q[(i + 1) % Q.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const op3In = (p, Q) => { let o = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > p[1]) !== (Q[j][1] > p[1]) && p[0] < (Q[j][0] - Q[i][0]) * (p[1] - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) o = !o; return o; };
/** Loops smoothed where they curve (a corner, turning more than 30° over 4 points either side, kept as it is), thinned to within eps, specks dropped; and how they sit inside each other. */
function op3Clean(loops, eps) {
  const smooth = (L) => { const n = L.length, at = (k) => L[((k % n) + n) % n], corner = L.map((p, k) => { const a = at(k - 4), b = at(k + 4), ux = p[0] - a[0], uy = p[1] - a[1], wx = b[0] - p[0], wy = b[1] - p[1]; return (ux * wx + uy * wy) / ((Math.hypot(ux, uy) * Math.hypot(wx, wy)) || 1) < 0.87; });
    let Q = L; for (let it = 0; it < 4; it++) Q = Q.map((p, k) => corner[k] ? p : [p[0] * 0.5 + (Q[(k + n - 1) % n][0] + Q[(k + 1) % n][0]) * 0.25, p[1] * 0.5 + (Q[(k + n - 1) % n][1] + Q[(k + 1) % n][1]) * 0.25]); return Q; };
  const dp = (Q) => { const keep = new Uint8Array(Q.length); keep[0] = keep[Q.length - 1] = 1; const st = [[0, Q.length - 1]];
    while (st.length) { const [i0, i1] = st.pop(), a = Q[i0], b = Q[i1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0, k = -1; for (let i = i0 + 1; i < i1; i++) { const p = Q[i], dd = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L; if (dd > m) { m = dd; k = i; } } if (m > eps) { keep[k] = 1; st.push([i0, k], [k, i1]); } }
    return Q.filter((_, i) => keep[i]); };
  const simp = (Q) => { let k = 0, far = 0; Q.forEach((p, i) => { const dd = Math.hypot(p[0] - Q[0][0], p[1] - Q[0][1]); if (dd > far) { far = dd; k = i; } }); return dp(Q.slice(0, k + 1)).slice(0, -1).concat(dp(Q.slice(k).concat([Q[0]])).slice(0, -1)); };
  let L = loops.map(smooth).map(simp).filter(Q => Q.length > 2); const tot = L.reduce((s, Q) => s + Math.abs(op3Area(Q)), 0); L = L.filter(Q => Math.abs(op3Area(Q)) > tot * 0.002); if (!L.length) return null;
  const A = L.map(Q => Math.abs(op3Area(Q))), par = L.map((Q, i) => { let best = -1; L.forEach((Z, j) => { if (j !== i && A[j] > A[i] && op3In(Q[0], Z) && (best < 0 || A[j] < A[best])) best = j; }); return best; }), dep = (i) => par[i] < 0 ? 0 : 1 + dep(par[i]);
  return { L, A, par, depth: L.map((_, i) => dep(i)) };
}
/** Loops (those kept) as THREE shapes, holes and all, through to(p). */
function op3Shapes(N, keep, to) {
  const shapes = new Map(); N.L.forEach((Q, i) => { if (keep[i] && N.depth[i] % 2 === 0) shapes.set(i, new THREE.Shape(Q.map(to))); });
  N.L.forEach((Q, i) => { if (keep[i] && N.depth[i] % 2 && shapes.has(N.par[i])) shapes.get(N.par[i]).holes.push(new THREE.Path(Q.map(to))); }); return [...shapes.values()];
}
/** Distance (in pixels, near enough) from each pixel to the nearest one set. */
function op3Dist(on, W, H) {
  const D = new Float32Array(W * H); for (let i = 0; i < D.length; i++) D[i] = on[i] ? 0 : 1e9; const r2 = Math.SQRT2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * W + i; let d = D[p]; if (i) d = Math.min(d, D[p - 1] + 1); if (j) { d = Math.min(d, D[p - W] + 1); if (i) d = Math.min(d, D[p - W - 1] + r2); if (i < W - 1) d = Math.min(d, D[p - W + 1] + r2); } D[p] = d; }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const p = j * W + i; let d = D[p]; if (i < W - 1) d = Math.min(d, D[p + 1] + 1); if (j < H - 1) { d = Math.min(d, D[p + W] + 1); if (i < W - 1) d = Math.min(d, D[p + W + 1] + r2); if (i) d = Math.min(d, D[p + W - 1] + r2); } D[p] = d; }
  return D;
}
/**
 * The gap to fly into: between the logo's two biggest pieces where they're closest (an F and its 1), its middle and
 * which way it runs; and the logo's gaps there (where it would be solid if its narrow gaps were filled in, but isn't),
 * which show what's behind. In pixels; null: no gap (one piece).
 */
function op3Gap(N, keep, W2, H2) {
  const outs = N.L.map((_, i) => i).filter(i => keep[i] && N.depth[i] % 2 === 0).sort((a, b) => N.A[b] - N.A[a]); if (outs.length < 2) return null;
  const dense = (Q) => { const o = []; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)); for (let s = 0; s < n; s++) o.push([p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n]); }); return o; };
  const a = dense(N.L[outs[0]]), b = dense(N.L[outs[1]]), near = a.map(p => { let m = Infinity, bq = null; for (const q of b) { const dd = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (dd < m) { m = dd; bq = q; } } return [Math.sqrt(m), p, bq]; });
  const dmin = Math.min(...near.map(z => z[0])), close = near.filter(z => z[0] <= dmin * 1.6 + 2); if (!(dmin > 1)) return null;
  let mx = 0, my = 0, nx = 0, ny = 0; for (const [d, p, q] of close) { mx += (p[0] + q[0]) / 2; my += (p[1] + q[1]) / 2; nx += (q[0] - p[0]) / d; ny += (q[1] - p[1]) / d; } mx /= close.length; my /= close.length;
  // the logo, its narrow gaps filled in (made bigger by R, then smaller by R), in a picture with room round it
  const R = Math.max(6, dmin * 1.25), Q = Math.ceil(R) + 4, W3 = W2 + Q * 2, H3 = H2 + Q * 2, c = document.createElement('canvas'); c.width = W3; c.height = H3; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.beginPath(); N.L.forEach((Z, i) => { if (!keep[i]) return; x.moveTo(Z[0][0] + Q, Z[0][1] + Q); for (const p of Z) x.lineTo(p[0] + Q, p[1] + Q); x.closePath(); }); x.fill('evenodd');
  const d = x.getImageData(0, 0, W3, H3).data, n = W3 * H3, logo = new Uint8Array(n); for (let i = 0; i < n; i++) logo[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  const D1 = op3Dist(logo, W3, H3), out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = D1[i] > R ? 1 : 0; const D2 = op3Dist(out, W3, H3), gap = new Uint8Array(n); for (let i = 0; i < n; i++) gap[i] = D2[i] > R && !logo[i] ? 1 : 0;
  // its middle, and the gap there
  let sx = Math.round(mx + Q), sy = Math.round(my + Q); if (!gap[sy * W3 + sx]) { let best = Infinity; for (const [, p, q] of close) { const cx = Math.round((p[0] + q[0]) / 2 + Q), cy = Math.round((p[1] + q[1]) / 2 + Q), dd = (cx - sx) ** 2 + (cy - sy) ** 2; if (gap[cy * W3 + cx] && dd < best) { best = dd; mx = cx - Q; my = cy - Q; } } if (!isFinite(best)) return null; sx = Math.round(mx + Q); sy = Math.round(my + Q); }
  const comp = new Uint8Array(n), st = [sy * W3 + sx]; comp[st[0]] = 1; while (st.length) { const p = st.pop(), i = p % W3; for (const q of [p - 1, p + 1, p - W3, p + W3]) if (q >= 0 && q < n && !comp[q] && gap[q] && Math.abs((q % W3) - i) <= 1) { comp[q] = 1; st.push(q); } }
  const D3 = op3Dist(comp, W3, H3), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = Math.max(0, Math.min(255, 127.5 + (6 - D3[i]) * 40)); /* (6 px bigger, under the logo's face: its own edge is the gap's) */ const G = op3Clean(op3Loops(f, W3, H3), 0.5); if (!G) return null;
  G.L = G.L.map(Z => Z.map(p => [p[0] - Q, p[1] - Q])); return { x: mx, y: my, ang: Math.atan2(nx, ny), N: G }; /* (ang: the way it runs, as the world has it, y up: the across-way, (nx, -ny), turned a quarter) */
}
/** The logo traced from its picture: { shapes, gap: { x, y, ang, shapes } | null }, about 4 wide, centred. */
function op3Trace(im) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (!iw || !ih) return null;
  const sc = Math.min(2400 / iw, 900 / ih), w = Math.max(8, Math.round(iw * sc)), h = Math.max(8, Math.round(ih * sc)), P = 3, W2 = w + P * 2, H2 = h + P * 2;
  const c = document.createElement('canvas'); c.width = W2; c.height = H2; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, P, P, w, h);
  const d = x.getImageData(0, 0, W2, H2).data, v = new Float32Array(W2 * H2), k0 = (P * W2 + P) * 4, flat = d[k0 + 3] > 200; /* (solid where it isn't see-through; a logo with no see-through parts: where it differs from its corner's colour) */
  for (let i = 0, n = W2 * H2; i < n; i++) { const a = d[i * 4 + 3]; v[i] = !flat ? a : Math.min(255, Math.hypot(d[i * 4] - d[k0], d[i * 4 + 1] - d[k0 + 1], d[i * 4 + 2] - d[k0 + 2]) * 2) * a / 255; }
  const N = op3Clean(op3Loops(v, W2, H2), 0.3); if (!N) return null;
  const big = Math.max(...N.A.filter((_, i) => N.depth[i] % 2 === 0)), keep = N.L.map(() => true); N.L.forEach((_, i) => { let r = i; while (N.par[r] >= 0) r = N.par[r]; keep[i] = N.A[r] >= big * 0.025; }); /* (marks too small to be the logo, a ™, left out) */
  const k = Math.min(4 / w, 2 / h), to = ([px, py]) => new THREE.Vector2((px - W2 / 2) * k, -(py - H2 / 2) * k), g = op3Gap(N, keep, W2, H2);
  let ang = g ? g.ang : 0; while (ang > Math.PI / 2) ang -= Math.PI; while (ang <= -Math.PI / 2) ang += Math.PI; /* (as the world has it, y up: within a quarter turn either way) */
  return { shapes: op3Shapes(N, keep, to), gap: g && { x: (g.x - W2 / 2) * k, y: -(g.y - H2 / 2) * k, ang, shapes: op3Shapes(g.N, g.N.L.map(() => true), to) } };
}
/** Smooth shading round curves, sharp where faces meet at more than deg (the front's edge, the corners). */
function op3Crease(geo, deg = 34) {
  const p = geo.attributes.position.array, n = p.length / 9, fn = new Float32Array(n * 3), cos = Math.cos(deg * Math.PI / 180), key = (i) => `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)}`, at = new Map(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let f = 0; f < n; f++) { A.fromArray(p, f * 9); B.fromArray(p, f * 9 + 3).sub(A); C.fromArray(p, f * 9 + 6).sub(A); B.cross(C); fn[f * 3] = B.x; fn[f * 3 + 1] = B.y; fn[f * 3 + 2] = B.z; for (let j = 0; j < 3; j++) { const kk = key(f * 9 + j * 3); if (!at.has(kk)) at.set(kk, []); at.get(kk).push(f); } } /* (each face's size counts: twice its area) */
  const out = new Float32Array(p.length), u = new THREE.Vector3(), s = new THREE.Vector3(), o = new THREE.Vector3();
  for (let f = 0; f < n; f++) { u.fromArray(fn, f * 3).normalize(); for (let j = 0; j < 3; j++) { s.set(0, 0, 0); for (const f2 of at.get(key(f * 9 + j * 3))) { o.fromArray(fn, f2 * 3); const l = o.length(); if (l && o.x * u.x + o.y * u.y + o.z * u.z >= cos * l) s.add(o); } if (!s.lengthSq()) s.copy(u); s.normalize(); out[f * 9 + j * 3] = s.x; out[f * 9 + j * 3 + 1] = s.y; out[f * 9 + j * 3 + 2] = s.z; } }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return geo;
}
/**
 * The title sequence's first 3 seconds, w × h (kept on this PC for each logo and size): the logo in 3D, the camera
 * pushing in, turning as it goes so the gap lies across the screen, and on into the gap. The gap is see-through in the
 * pictures (gap: true), and what's behind it is the first driver, drawn under them as it plays, so the gap fills the
 * screen with them. A logo without a gap: it grows, then fades to them.
 */
async function op3Logo(w, h, say) {
  const url = typeof gfxLogoUrl === 'function' ? gfxLogoUrl() || '' : '';
  return op3Keep(`op3:logo:${OP3.v}:${op3Hash(url || 'PITWALL')}:${w}x${h}`, async () => {
    let src; if (url) { src = new Image(); src.src = url; await src.decode(); } else { src = document.createElement('canvas'); src.width = 1600; src.height = 320; const x = src.getContext('2d'); x.font = `900 italic 250px ${bcFont()}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('PITWALL', 800, 165); } /* (no logo of their own: the name) */
    const T = op3Trace(src); if (!T?.shapes?.length) return null; const zf = 0.11 + 0.035; /* (its front face) */
    const geo = op3Crease(new THREE.ExtrudeGeometry(T.shapes, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.022, bevelSegments: 5, curveSegments: 6 })); geo.translate(0, 0, -0.11);
    const ss = 1.5, R = op3Gl(Math.round(w * ss), Math.round(h * ss)), own = [geo]; /* (drawn half as big again and made smaller: smooth edges) */
    try {
      R.setClearColor(0x070000, 1); R.toneMapping = THREE.NoToneMapping;
      const es = new THREE.Scene(); es.background = new THREE.Color(0x050000); const band = (col, y, hh) => { const g0 = new THREE.CylinderGeometry(50, 50, hh, 48, 1, true), m = new THREE.Mesh(g0, new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide })); own.push(g0, m.material); m.position.y = y; es.add(m); }; band(0xff2010, 4, 10); band(0x600000, -8, 10); band(0xffffff, 16, 2.5);
      const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(es, 0.03).texture; pm.dispose(); own.push(env);
      const S3 = new THREE.Scene(), glow = document.createElement('canvas'); glow.width = glow.height = 512; { const gg = glow.getContext('2d'), gr = gg.createRadialGradient(256, 256, 0, 256, 256, 256); gr.addColorStop(0, 'rgba(200,16,6,.95)'); gr.addColorStop(0.4, 'rgba(120,4,0,.45)'); gr.addColorStop(1, 'rgba(30,0,0,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 512, 512); }
      const gt = new THREE.CanvasTexture(glow), gpg = new THREE.PlaneGeometry(9, 6), gp = new THREE.Mesh(gpg, new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false })); gp.position.z = -1.6; S3.add(gp); own.push(gt, gpg, gp.material);
      const mat = new THREE.MeshPhysicalMaterial({ color: 0x8a0303, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 0.75 }); S3.add(new THREE.Mesh(geo, mat)); own.push(mat);
      if (T.gap) { const pg = new THREE.ShapeGeometry(T.gap.shapes, 6), pmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor }), pmesh = new THREE.Mesh(pg, pmat); pmesh.position.z = zf - 0.001; pmesh.renderOrder = 10; S3.add(pmesh); own.push(pg, pmat); } /* (the gap: cleared to see-through, just behind the logo's face, over the glow behind and the gap's own walls) */
      S3.add(new THREE.AmbientLight(0x300000, 0.6)); const key = new THREE.DirectionalLight(0xffe0dc, 0.55); key.position.set(-2, 3, 4); S3.add(key); const back = new THREE.PointLight(0xff1a08, 4, 12); back.position.set(0.4, 0.2, -1.2); S3.add(back); const low = new THREE.PointLight(0xff2010, 1.6, 10); low.position.set(0, -2.2, 1.5); S3.add(low);
      const cam = new THREE.PerspectiveCamera(35, w / h, 0.05, 60), fps = OP3.fps, G = T.gap, gx = G ? G.x : 0, gy = G ? G.y : 0, d0 = 8.6, d1 = G ? 0.05 : 1.1, look = new THREE.Vector3();
      const frames = await op3Film(Math.round(OP3.logo * fps), w, h, (g, f) => {
        const e = f / (OP3.logo * fps - 1), s0 = bcCl((e - 0.05) / 0.75), s = s0 * s0 * (3 - 2 * s0), r0 = bcCl((e - 0.2) / 0.75), rl = (G ? G.ang : 0) * r0 * r0 * (3 - 2 * r0), d = d0 * (d1 / d0) ** (e ** 2.6), yaw = -0.24 * (1 - s), pitch = 0.05 * (1 - s); /* (from the whole logo to its gap; closing in faster and faster) */
        look.set(gx * s, gy * s, zf * s); cam.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.up.set(-Math.sin(rl), Math.cos(rl), 0); cam.near = Math.max(0.002, Math.min(0.05, d * 0.2)); cam.updateProjectionMatrix(); cam.lookAt(look);
        R.render(S3, cam); g.clearRect(0, 0, w, h); g.drawImage(R.domElement, 0, 0, w, h);
      }, (f) => say?.(f));
      return frames && { fps, w, h, frames, gap: !!G };
    } finally { op3Free(R); for (const x of own) x.dispose?.(); }
  });
}
/** The logo's first seconds without the 3D: the picture, growing out of a red glow. */
function bcLogoZoom(g, W, H, B, u) {
  const e = bcCl(u / OP3.logo); g.fillStyle = '#070000'; g.fillRect(0, 0, W, H); const rg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.6); rg.addColorStop(0, 'rgba(200,16,6,.55)'); rg.addColorStop(1, 'rgba(7,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  const a = g.globalAlpha; g.globalAlpha = a * bcCl(u / 0.3); bcLogo(g, W, H, B, W / 2, H / 2, H * (0.12 + 0.6 * e * e)); g.globalAlpha = a;
}

/* ---- the globe: the season's races, region by region, turning west, then on to this race ---- */
const OP3_REG = ['ap', 'me', 'eu', 'am'];
/** A race's region: the Americas, Asia and Oceania, the Middle East and Africa, else Europe. */
const op3Reg = ([lon, lat]) => lon < -30 ? 'am' : lon > 65 ? 'ap' : lon > 35 || (lat < 30 && lon > -20) ? 'me' : 'eu';
/** The season's races where they are, each named as its board names it (a country with more than one race: by place). */
function op3Races(B) {
  const cal = activeRounds(B.s), circs = window.F1WORLD?.circuits || [], cnt = {}, T = (r) => D.TRACKS[trackOf(r)] || {};
  for (const r of cal) { const c = T(r).country || r.name; cnt[c] = (cnt[c] || 0) + 1; }
  return cal.map(r => { const tid = trackOf(r), t = T(r), c = circs.find(x => x.track === tid) || circs.find(x => x.cc && x.cc === A.country[t.country]); if (!c) return null; const at = [c.lon, c.lat], cn = t.country || r.name;
    return { r, at, reg: op3Reg(at), sprint: !!r.sprint, name: up2(cnt[cn] > 1 ? (r.venue || t.city || cn) : cn) }; }).filter(Boolean);
}
/** The Earth's picture: black sea, red land (one shape: no seams), its coasts glowing a little out over the sea, the borders fine and dark, a faint grid. Made once. */
function op3Earth() {
  if (OP3.earth) return OP3.earth; const F = typeof worldFeaturesLow === 'function' ? worldFeaturesLow() : null; if (!F || !window.d3) return null;
  const TW = 4096, TH = 2048, mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; }, tc = mk(), t = tc.getContext('2d'), pr = d3.geoEquirectangular().translate([TW / 2, TH / 2]).scale(TW / (2 * Math.PI));
  t.fillStyle = '#050506'; t.fillRect(0, 0, TW, TH); { const pa = d3.geoPath(pr, t); t.beginPath(); pa(d3.geoGraticule().step([15, 15])()); t.strokeStyle = 'rgba(255,255,255,.07)'; t.lineWidth = 2; t.stroke(); }
  const lc = mk(), l = lc.getContext('2d'), pl = d3.geoPath(pr, l); l.beginPath(); for (const f of F) pl(f); const gr = l.createLinearGradient(0, 0, 0, TH); gr.addColorStop(0, '#8c0709'); gr.addColorStop(0.3, '#c20b0e'); gr.addColorStop(0.5, '#cf0d10'); gr.addColorStop(0.7, '#c20b0e'); gr.addColorStop(1, '#8c0709'); l.fillStyle = gr; l.fill(); /* (a little darker towards the poles) */
  l.strokeStyle = 'rgba(45,0,0,.55)'; l.lineWidth = 1.6; for (const f of F) { l.beginPath(); pl(f); l.stroke(); }
  t.save(); t.shadowColor = 'rgba(255,45,25,.55)'; t.shadowBlur = 14; t.drawImage(lc, 0, 0); t.restore(); t.drawImage(lc, 0, 0); /* (the coasts' glow, then the land itself over it) */
  return (OP3.earth = tc);
}
/**
  The globe's 12 seconds for this race, w × h (made for each race, kept while Pitwall's open): it turns west at a steady
  speed, more than once round, then slows onto this race and tilts to it. Each region has its board, the names of its
  races, pinned to the middle of them (never moved to make room: boards may overlap). A board comes in, as the
  broadcast's do, the first time its region is round in front; once the globe has fully covered it, it's gone for
  good, so none is left at the end. How far the globe turns and how it tilts on the way are planned for each race, so
  that every board passes fully behind it once.
*/
async function op3Globe(B, w, h, say) {
  const L = op3Races(B), cur = L.find(x => x.r === B.r || x.r.id === B.r?.id); if (!cur) return null; const tex = op3Earth(); if (!tex) return null;
  const key = `globe:${OP3.v}:6:${B.s.year}:${B.s.index}:${B.r.id}:${B.sprint ? 'S' : 'R'}:${w}x${h}`; if (OP3.mem.has(key)) return OP3.mem.get(key);
  const R = op3Gl(w, h), own = [];
  try {
    const S3 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 50), map = new THREE.CanvasTexture(tex); map.encoding = THREE.sRGBEncoding; map.anisotropy = 8; own.push(map);
    const tilt = new THREE.Group(), spin = new THREE.Group(); tilt.add(spin); tilt.position.set(-0.32, 0, 0); S3.add(tilt); const geo = (g0) => (own.push(g0), g0), mat = (m) => (own.push(m), m);
    spin.add(new THREE.Mesh(geo(new THREE.SphereGeometry(1, 128, 96)), mat(new THREE.MeshPhongMaterial({ map, specular: 0x000000, shininess: 1 }))));
    tilt.add(new THREE.Mesh(geo(new THREE.SphereGeometry(1.004, 96, 64)), mat(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - max(0.0, dot(vN, vV)), 2.6); gl_FragColor = vec4(vec3(1.0,0.16,0.1) * f * 1.3, f); }' })))); /* (the red rim) */
    S3.add(new THREE.AmbientLight(0x9a9a9a, 0.42)); const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(-2.2, 1.6, 3); S3.add(sun);
    const v3 = ([lon, lat], r = 1.006) => { const ph = (lon + 180) * Math.PI / 180, th = (90 - lat) * Math.PI / 180; return new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(ph) * Math.sin(th) * r); };
    const dotG = geo(new THREE.SphereGeometry(0.012, 16, 12)), bigG = geo(new THREE.SphereGeometry(0.02, 16, 12)), ringG = geo(new THREE.RingGeometry(0.016, 0.022, 24)), wd = mat(new THREE.MeshBasicMaterial({ color: 0xffffff })), wht = mat(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    for (const x of L) { const m = new THREE.Mesh(x === cur ? bigG : dotG, wd); m.position.copy(v3(x.at)); spin.add(m); const o = new THREE.Mesh(ringG, wht); o.position.copy(v3(x.at, 1.007)); o.lookAt(v3(x.at, 2)); spin.add(o); x.v = v3(x.at); }
    // the regions, this race's first, then west; each a board pinned to the middle of its races: its frame (c) and its names (t)
    const regs = [0, 1, 2, 3].map(i => OP3_REG[(OP3_REG.indexOf(cur.reg) + i) % 4]).filter(rg => L.some(x => x.reg === rg));
    const q = bcQ(w, h), font = bcFont(), lh = q * 1.6, bw = Math.round(q * 17), boards = regs.map(rg => { const xs = L.filter(x => x.reg === rg), v = xs.reduce((a, x) => a.add(x.v), new THREE.Vector3()).normalize(), bh = Math.round(lh * xs.length + q * 2.4), c = document.createElement('canvas'), t = document.createElement('canvas'); c.width = t.width = bw; c.height = t.height = bh;
      const g = c.getContext('2d'); g.fillStyle = 'rgba(10,10,12,.93)'; g.fillRect(0, 0, bw, bh); g.fillStyle = '#e10600'; g.fillRect(bw - q * 0.18, 0, q * 0.18, bh); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, bw - 1, bh - 1);
      const x2 = t.getContext('2d'); x2.font = `700 ${q * 1.1}px "Consolas", "Lucida Console", monospace`; x2.letterSpacing = `${q * 0.06}px`; x2.textBaseline = 'middle'; x2.textAlign = 'left'; xs.forEach((x, k) => { x2.fillStyle = x === cur ? '#ff2a1a' : B.sprint && !x.sprint ? '#5d6370' : '#f2f2f2'; let nm = x.name; while (nm.length > 4 && x2.measureText(nm).width > bw - q * 2.2) nm = nm.slice(0, -1); x2.fillText(nm, q * 1.1, q * 1.1 + lh * (k + 0.5)); }); /* (a Sprint's: the races without a sprint grey) */
      return { rg, xs, v, bh, c, t, at: null, gone: false }; });
    // the turn: west at a steady speed, more than once round; then slowing onto this race (to a drift) as it tilts to it.
    // How far it turns (TH degrees) and how it tilts on the way are planned for this race, below.
    const RT = 8.4, D2 = 1.9, WE = 2, TILT = 16, fl = cur.at[0]; let om = 0, lon0 = 0, keys = [[0, TILT]];
    const turn = (TH) => { om = (TH - WE * D2 / 2) / (RT + D2 / 2); lon0 = fl + om * RT + (om + WE) / 2 * D2; };
    const face = (u) => u <= RT ? lon0 - om * u : u - RT < D2 ? lon0 - om * RT - (om * (u - RT) - (om - WE) * (u - RT) ** 2 / (2 * D2)) : fl - WE * (u - RT - D2);
    const cal = activeRounds(B.s), fps = OP3.fps, nF = Math.round((BCI.track - BCI.globe) * fps), words = `${B.country} · ${up2(B.city)} · `.repeat(3), sp = new THREE.Vector3(), cp = new THREE.Vector3(), wv = new THREE.Vector3(), tc = new THREE.Vector3();
    // where things are on the screen: a point, how far round to our side it is (1 facing us, -1 straight behind), the globe's disc, a board (to the right of its races' middle)
    const pose = (u, tl) => { const fin = bcCl((u - RT) / D2), fe = fin * fin * (3 - 2 * fin); spin.rotation.y = -(face(u) + 90) * Math.PI / 180; tilt.rotation.x = tl * Math.PI / 180; cam.position.set(0, 0.05, 4.6 - 0.35 * fe); cam.lookAt(0, 0.05, 0); S3.updateMatrixWorld(true); };
    const pj = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; }, see = (v) => { wv.copy(v); spin.localToWorld(wv); sp.copy(wv).sub(cp).normalize(); return sp.dot(tc.copy(cam.position).sub(wv).normalize()); };
    const disc = () => { tilt.getWorldPosition(cp); const c0 = pj(cp), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), e0 = pj(cp.clone().addScaledVector(up, 1)); return [c0[0], c0[1], Math.hypot(e0[0] - c0[0], e0[1] - c0[1])]; };
    const spot = (b) => { b.sv = see(b.v); b.p = pj(wv); b.bx = b.p[0] + q * 2.6; b.by = b.p[1] - b.bh * 0.5; };
    const covered = (b, D) => [[0, 0], [bw, 0], [0, b.bh], [bw, b.bh]].every(([x, y]) => Math.hypot(b.bx + x - D[0], b.by - 0.07 * x + y - D[1]) < D[2] * 0.96); /* (all of it inside the globe's disc, the globe in front of it) */
    const tiltBy = (u) => { if (u <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) { const [a, ta] = keys[i - 1], [b, tb] = keys[i], e = b > a ? (u - a) / (b - a) : 1; return ta + (tb - ta) * e * e * (3 - 2 * e); } return keys[keys.length - 1][1]; };
    const tiltAt = (u) => { const t0 = tiltBy(Math.min(u, RT)), fin = bcCl((u - RT) / D2), fe = fin * fin * (3 - 2 * fin); return t0 + (cur.at[1] - t0) * fe; };
    // a moment of the turn: where everything is, and the boards: one comes in the first time it's round in front (one at a
    // time, a third of a second apart, and only while the globe turns), and once the globe has fully covered it, it's gone
    // for good: none is left at the end
    let slot = 0.5; const reset = () => { slot = 0.5; for (const b of boards) { b.at = null; b.gone = false; b.back = null; } };
    const step = (u) => { pose(u, tiltAt(u)); const D = disc(); for (const b of boards) { spot(b); if (b.at == null && b.sv > 0.3 && u < RT) { b.at = Math.max(u, slot); slot = b.at + 0.35; }
      b.r = b.at == null ? 0 : u - b.at; if (b.r > 1 && !b.gone && b.sv < 0 && covered(b, D)) b.gone = true; if (b.r > 1 && u < RT && b.sv < (b.back ? b.back.sv : 0)) b.back = { u, sv: b.sv }; } return D; };
    const run = () => { reset(); for (let f = 0; f < nF; f++) step(f / fps); return boards.filter(b => b.at != null && b.gone).length; };
    // the plan: the shortest turn (from once round and a bit, up to half as much again) where the globe, tilted for each
    // board as it passes behind (as little as it takes, and never in a hurry), covers every board once
    const tls = []; for (let d = 0; d <= 76; d += 4) for (const sg of d ? [1, -1] : [1]) { const tl = TILT + sg * d; if (tl >= -60 && tl <= 75) tls.push(tl); }
    let best = null;
    for (const TH of [390, 420, 450, 480, 510, 540]) {
      turn(TH); keys = [[0, TILT]]; run(); const holds = [];
      for (const b of boards) { if (!b.back) continue; let hit = null; for (const tl of tls) { for (let u = Math.max(b.at + 1, b.back.u - 0.6); u <= Math.min(RT, b.back.u + 0.6) && !hit; u += 1 / 15) { pose(u, tl); const D = disc(); spot(b); if (b.sv < 0 && covered(b, D)) hit = { u, tl }; } if (hit) break; } if (hit) holds.push(hit); }
      keys = [[0, TILT]]; for (const hd of holds.sort((a, b) => a.u - b.u)) { const k0 = keys[keys.length - 1]; if (hd.tl === k0[1] && keys.length === 1) continue; const a = Math.max(hd.u - 0.25, k0[0] + Math.max(0.6, Math.abs(hd.tl - k0[1]) / 30)); if (a > hd.u) continue; /* (tilting no faster than 30 degrees a second) */ keys.push([a, hd.tl], [Math.max(a, hd.u + 0.25), hd.tl]); }
      const n = run(); if (!best || n > best.n) best = { n, TH, keys: keys.map(k => k.slice()) }; if (n === boards.length) break;
    }
    turn(best.TH); keys = best.keys; reset();
    const frames = await op3Film(Math.round((BCI.track - BCI.globe) * fps), w, h, (g, f) => {
      const u = f / fps, fin = bcCl((u - RT) / D2), fe = fin * fin * (3 - 2 * fin), D = step(u); R.render(S3, cam);
      const bg = g.createRadialGradient(w * 0.42, h * 0.5, h * 0.1, w * 0.42, h * 0.5, w * 0.62); bg.addColorStop(0, '#1c0607'); bg.addColorStop(1, '#030303'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // the floor: rings under the globe, the race's names going round in them
      g.save(); g.translate(w * 0.42, h * 0.9); g.scale(1, 0.22); g.strokeStyle = 'rgba(210,110,110,.13)'; for (const rr of [h * 0.62, h * 0.82, h * 1.05]) { g.lineWidth = q * 0.25; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(220,140,140,.09)'; g.font = `900 italic ${q * 5.2}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; let a = -2.3 + u * 0.03; for (const ch of words) { g.save(); g.rotate(a); g.translate(0, -h * 0.93); g.fillText(ch, 0, 0); g.restore(); a += 0.07; } g.restore();
      const scr = (x) => see(x.v) > 0.05 ? pj(wv) : null;
      // a board coming in, as the broadcast's: it grows out of a sliver with the red bars down it; the bars sink away as its names slide down into it, the last first
      const board = (b) => { const e = b.r; if (e <= 0 || b.gone) return; const gr = bcOut((e - 0.28) / 0.22); if (gr <= 0) return; const bh = b.bh;
        g.save(); g.setTransform(1, -0.07, 0, 1, b.bx, b.by); g.translate(0, bh / 2); g.scale(0.1 + 0.9 * gr, 0.5 + 0.5 * gr); g.translate(0, -bh / 2); g.drawImage(b.c, 0, 0);
        g.beginPath(); g.rect(0, 0, bw, bh); g.clip(); const tx = bcOut((e - 0.5) / 0.4); if (tx > 0) g.drawImage(b.t, 0, -(1 - tx) * bh);
        const bk = bcOut((e - 0.5) / 0.35); if (bk < 1) bcBrandBars(g, bw / 2, q * 0.8, [[bh * bk, bh, 1, 0]]); g.restore(); };
      // behind the globe first (it hides them), the globe, then those in front of it with their lines
      { const hg = g.createRadialGradient(D[0], D[1], D[2] * 0.96, D[0], D[1], D[2] * 1.62); hg.addColorStop(0, 'rgba(230,30,20,.46)'); hg.addColorStop(0.28, 'rgba(230,30,20,.2)'); hg.addColorStop(1, 'rgba(230,30,20,0)'); g.fillStyle = hg; g.fillRect(0, 0, w, h); } /* (the red glow round the globe, centred on it on the screen) */
      const ord = boards.slice().sort((x, y) => x.sv - y.sv); for (const b of ord) if (b.sv <= 0) board(b);
      g.drawImage(R.domElement, 0, 0, w, h);
      for (const b of ord) { if (b.sv <= 0 || b.r <= 0 || b.gone) continue; const ln = bcOut(b.r / 0.3), hub = b.p, ly = Math.max(b.by + q * 0.8, Math.min(b.by + b.bh - q * 0.8, hub[1])); g.save(); g.globalAlpha = bcCl(b.sv / 0.15); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = q * 0.09; g.beginPath();
        for (const x of b.xs) { const s2 = scr(x); if (!s2) continue; g.moveTo(s2[0], s2[1]); g.lineTo(s2[0] + (hub[0] - s2[0]) * ln, s2[1] + (hub[1] - s2[1]) * ln); } if (ln > 0.98) { const lt = bcOut((b.r - 0.3) / 0.12); g.moveTo(hub[0], hub[1]); g.lineTo(hub[0] + (b.bx - hub[0]) * lt, hub[1] + (ly - hub[1]) * lt); } g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(hub[0], hub[1], q * 0.22 * ln, 0, Math.PI * 2); g.fill(); g.restore(); board(b); }
      // on to this race: it pulses, and its round, country and place come in
      if (u > RT) { const s2 = scr(cur); if (s2) { const pu = (u * 1.5) % 1; g.beginPath(); g.arc(s2[0], s2[1], q * (0.6 + pu * 2.4), 0, Math.PI * 2); g.strokeStyle = `rgba(255,255,255,${(1 - pu) * fe})`; g.lineWidth = q * 0.2; g.stroke(); } }
      const ta = bcOut((u - RT - 1.2) / 0.5); if (ta > 0) { g.globalAlpha = ta; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e10600'; g.font = `600 ${1.5 * q}px ${font}`; g.fillText(`ROUND ${cal.indexOf(cur.r) + 1}`.split('').join(' '), w / 2, h * 0.74);
        g.fillStyle = '#fff'; g.font = `900 italic ${6 * q}px ${font}`; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = q; g.fillText(B.country, w / 2, h * 0.82); g.shadowBlur = 0; g.fillStyle = '#bbb'; g.font = `600 ${1.3 * q}px ${font}`; g.fillText(up2(B.city).split('').join(' '), w / 2, h * 0.89);
        if (B.sprint) { g.fillStyle = '#e10600'; g.font = `900 italic ${1.8 * q}px ${font}`; g.fillText('SPRINT', w / 2, h * 0.94); } g.globalAlpha = 1; }
    }, (f) => say?.(f));
    const set = frames && { fps, w, h, frames, plan: { turn: best.TH, keys, boards: boards.map(b => ({ rg: b.rg, came: b.at, gone: b.gone })) } }; if (set) { OP3.mem.set(key, set); for (const [k2] of OP3.mem) if (k2.startsWith('globe:') && k2 !== key) OP3.mem.delete(k2); } return set; /* (one race's kept at a time) */
  } finally { op3Free(R); for (const x of own) x.dispose?.(); }
}

/* ---- the tyres: on the main straight, one rolls past, the three roll in side by side, their graphics come in ---- */
const TY = { rec: null, cam: null, mem: null }; // (mem: the tyres made for the race open, kept while it is)
const TY_STOP = 3.6, TY_DIVE = 2.7, TY_HOLE = 0.038, TY_END = 0.02; /* (when the three have stopped; the last s: into the middle tyre's wheel nut and through it, its hole (m; every tyre has one) showing the Turn 1 shot behind; m off it at the end, when the hole is the whole picture) */
const tyLen = () => BCI.air - BCI.tyres;
/** A car's left rear wheel, as the replay draws it: the tyres are made from it. Always Ferrari's (the user's choice: in every season, never renamed), any car's only where there's none. */
function tyWheel(own = false) { const ok = (x) => x.b?.wheels?.length && x.b.wall, c = R3.drawn?.find(x => ok(x) && x.c?.root === 'ferrari') || (own ? null : R3.drawn?.find(ok)); return c ? { c, wh: c.b.wheels.find(w => !w.front && w.turn.position.x < 0) || c.b.wheels[0], fer: c.c?.root === 'ferrari' } : null; }
const tyOk = (B) => gtOk(B) && !!(R3.world?.ty || tyWheel());
/** Is the 3D under the tyres' graphics: made beforehand, or being filmed for a video. */
const tyLive = (B) => !!(B.ty || TY.rec);
/** The three tyres in the track's 3D (made once a track), and the straight they're on. */
function tySet(W) {
  if (W.ty && (W.ty.fer || !tyWheel(true))) return W.ty; if (W.ty) { for (const T of W.ty.tyres) W.S.remove(T.G); W.ty = null; } /* (made from another team's while Ferrari's car was still being read: made again) */ const src = tyWheel(); if (!src || !W.lap) return null; const { c, wh } = src, r = wh.r || 0.354, rim = new THREE.MeshStandardMaterial({ color: 0x0e0f11, metalness: 0.55, roughness: 0.42, envMap: R3.env, envMapIntensity: 0.6, side: THREE.DoubleSide }); /* (both sides, as the car's own: some wheels (2021's) are made of faces seen from either side) */
  const tyres = [16, 17, 18].map(k => { const g = wh.roll.clone(true), m = r3Wall(c.b.wall.map); m.userData.u.uCol.value.set(R3_TYRE[k]).convertSRGBToLinear(); g.traverse(o => { if (!o.isMesh) return; o.material = o.material === c.b.wall ? m : rim; o.castShadow = true; o.layers.enable(R3_SHADOW_LAYER); }); const G = new THREE.Group(); G.add(g); G.visible = false; W.S.add(G); return { G, g, m }; });
  const L = W.length || W.len, at = (d) => { const s = W.dist ? r3Dist(W, d) : d, p = r3At(W, W.lap, s, 0), q = r3At(W, W.lap, W.dist ? r3Dist(W, d + 2) : d + 2, 0), dx = q.x - p.x, dz = q.z - p.z, n = Math.hypot(dx, dz) || 1; return { x: p.x, y: p.y, z: p.z, dx: dx / n, dz: dz / n }; };
  const bb = new THREE.Box3().setFromObject(tyres[1].g), hub = { x: bb.min.x < 0 ? -bb.min.x : (bb.max.x - bb.min.x) / 2, y: (bb.min.y + bb.max.y) / 2, z: (bb.min.z + bb.max.z) / 2 }; /* (the outer face, towards the camera: the tyre's own -x side) */
  { /* the wheel nut is set in from the tyre's edge: its depth found by looking in, just outside it, all round */ const M = []; tyres[1].g.traverse(o => { if (o.isMesh) M.push(o); }); tyres[1].G.updateMatrixWorld(true); const ray = new THREE.Raycaster(), xs = [];
    for (let j = 0; j < 12; j++) { const a = j / 12 * Math.PI * 2; ray.set(new THREE.Vector3(bb.min.x - 0.3, hub.y + Math.cos(a) * (TY_HOLE + 0.008), hub.z + Math.sin(a) * (TY_HOLE + 0.008)), new THREE.Vector3(1, 0, 0)); const h = ray.intersectObjects(M, false)[0]; if (h && h.point.x < 0) xs.push(h.point.x); } /* (on the outer half: the axle is at x 0) */
    if (bb.min.x < 0 && xs.length >= 6) { xs.sort((a, b) => a - b); hub.x = -xs[Math.floor(xs.length / 2)]; } }
  const d0 = L - 55, P0 = at(d0); return (W.ty = { tyres, r, d0, at, hub, lat: new THREE.Vector3(-P0.dz, 0, P0.dx), on: false, fer: src.fer });
}
/** At t seconds: each tyre's [distance, turn, blur] (null: not in it), and the camera's place. */
function tyPose(Y, t) {
  const { d0, r } = Y, fin = (k) => d0 + (k - 1) * 1.05;
  if (t < 1.7) { const d = d0 - 3.6 + 3.2 * t; return { tyres: [[d, d / r, 3.2], null, null], cam: { d: d0 - 1.2, side: 1.25, up: 0.32, fwd: -2.2, fov: 46, at: d } }; } /* (a soft, rolling past close and low, the camera turning after it) */
  if (t < TY_STOP) { const tau = (t - 1.7) / (TY_STOP - 1.7), e = tau * tau * (3 - 2 * tau); /* (the three rolling in, in view from the cut, slowing to a stop together: never closer than 0.75 m, a tyre's 0.71) */
    return { tyres: [0, 1, 2].map(k => { const D = 2.65 + k * 0.3, d = fin(k) - D * (1 - tau) ** 2, v = 2 * D * (1 - tau) / (TY_STOP - 1.7); return [d, d / r, Math.min(3.5, v * 0.35)]; }), cam: { d: d0, side: 3.6 - 0.3 * e, up: 0.62 + 0.04 * e, fwd: 0.3 * e, look: 0.42 + 0.18 * e, fov: 38 + 2 * e } }; }
  const k = Math.min(1, (t - TY_STOP) / 9.4); return { tyres: [0, 1, 2].map(j => [fin(j), fin(j) / r, 0]), cam: { d: d0 - 0.15 * k, side: 3.3 - 0.25 * k, up: 0.66, fwd: 0.3 - 0.5 * k, look: 0.6, fov: 40 } }; /* (standing, the camera drifting) */
}
/** A tyre's wheel nut (the middle one standing, unless k and its distance d are given), on its outer face (world), and a ring of points round it (the hole). */
function tyHub(Y, k = 1, d = Y.d0 + (k - 1) * 1.05) { const p = Y.at(d), h = Y.hub, y = p.y + Y.r - 0.012 + h.y; const c = new THREE.Vector3(p.x + Y.lat.x * h.x + p.dx * h.z, y, p.z + Y.lat.z * h.x + p.dz * h.z);
  return { c, ring: Array.from({ length: 72 }, (_, j) => { const a = j / 72 * Math.PI * 2; return new THREE.Vector3(c.x + p.dx * Math.sin(a) * TY_HOLE + Y.lat.x * 0.004, c.y + Math.cos(a) * TY_HOLE, c.z + p.dz * Math.sin(a) * TY_HOLE + Y.lat.z * 0.004); }) }; }
function tyCam(W, t, f) {
  if (TY.rec?.t1 != null) return f?.p ? bcT1(W, f.p.s, TY.rec.t1) : null; /* (the Turn 1 shot behind the hole) */
  const Y = tySet(W); if (!Y) return null; const td = tyLen() - TY_DIVE;
  if (t > td) { const A = tyCam(W, td), H = tyHub(Y).c, k = Math.min(1, (t - td) / TY_DIVE), m = Math.min(1, k * 2.2), m2 = m * m * (3 - 2 * m), s1 = Math.min(1, k * 1.6), sw = s1 * s1 * (3 - 2 * s1); /* (in, faster and faster (each moment as much closer as the one before), the camera turning to the nut first and coming round onto its axis, and on through it) */
    const P0 = new THREE.Vector3(A.x, A.y, A.z), D0 = P0.distanceTo(H), dir = P0.clone().sub(H).normalize().lerp(Y.lat.clone().normalize(), sw).normalize(), D = D0 * (TY_END / D0) ** (k ** 1.25), P = H.clone().addScaledVector(dir, D);
    return { x: P.x, y: P.y, z: P.z, l: A.l.clone().lerp(H, m2), fov: A.fov, near: 3, clip: Math.min(0.12, D * 0.3) }; } const c = tyPose(Y, t).cam, p = Y.at(c.d), x = p.x + Y.lat.x * c.side + p.dx * c.fwd, z = p.z + Y.lat.z * c.side + p.dz * c.fwd;
  if (c.at != null) { const a = Y.at(c.at); return { x, y: p.y + c.up, z, l: new THREE.Vector3(a.x - Y.lat.x * 0.1, a.y + 0.36, a.z - Y.lat.z * 0.1), fov: c.fov, near: 3 }; }
  return { x, y: p.y + c.up, z, l: new THREE.Vector3(p.x, p.y + c.look, p.z), fov: c.fov, near: 3 };
}
/** Before each picture: the tyres placed and the cars out of sight while they're filmed; put away after. */
function tyFrame(W) {
  if (!TY.rec || TY.rec.t1 != null) { if (W.ty?.on) { for (const T of W.ty.tyres) T.G.visible = false; W.ty.on = false; } return; } /* (the Turn 1 shot: the cars on the grid, no tyres) */
  const Y = tySet(W); if (!Y) return; Y.on = true; for (const c of R3.drawn) { c.g.visible = false; if (c.trail) c.trail.visible = false; } if (typeof SC3 !== 'undefined' && SC3.on?.g) SC3.on.g.visible = false; op3NoPeople();
  tyPose(Y, TY.rec.t).tyres.forEach((x, k) => { const T = Y.tyres[k]; if (!x) { T.G.visible = false; return; } const p = Y.at(x[0]); T.G.position.set(p.x, p.y + Y.r - 0.012, p.z); T.G.rotation.set(0, Math.atan2(p.dx, p.dz), 0); T.g.rotation.x = x[1]; T.m.userData.u.uBlur.value = x[2]; T.G.visible = true; });
}
/** No people: the drivers (drawn apart from their cars) and the pit crews, for shots with the cars hidden. They come back by themselves next frame. */
function op3NoPeople() { if (typeof DRV !== 'undefined') for (const x of DRV.meshes.values()) x.mesh.visible = false; if (typeof CREW !== 'undefined') for (const rig of CREW.rigs) rig.g.visible = false; }
/** The Broadcast mode opening's tyres made beforehand, w × h, or null (no 3D of this track, or no car to take them from). */
async function tyPrep(B, w, h, say, pole) {
  if (!tyOk(B) || !R3.ready) return null; const mk = `${RP?.data?.meta?.key}:${R3.world?.tid}:${pole}:${w}x${h}`; if (TY.mem?.key === mk) return TY.mem.v; /* (made already for this race: the broadcast's for a video, or a video's for the broadcast) */ for (let i = 0; i < 60 && !tyWheel(true) && R3.src?.cars?.some(x => x.root === 'ferrari'); i++) await new Promise(r => setTimeout(r, 250)); /* (Ferrari's car read first: its wheels) */ const fps = OP3.fps, n = Math.ceil((BCI.air - BCI.tyres) * fps), ratio = R3.R.getPixelRatio(); R3.busy = true;
  try {
    R3.R.setPixelRatio(1); R3.R.setSize(w, h, false); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix(); if (!tySet(R3.world)) return null;
    const hole = [], Y = R3.world.ty, v = new THREE.Vector3();
    const frames = await op3Film(n, w, h, (g, f) => { const t = f / fps; TY.rec = { t }; r3Draw(f ? 1 / fps : 0); g.drawImage(R3.R.domElement, 0, 0, w, h);
      hole[f] = tyPose(Y, t).tyres.map((x, k) => { if (!x) return null; const L = tyHub(Y, k, x[0]).ring.map(q => { v.copy(q).project(R3.camera); return v.z < 1 ? [(v.x + 1) / 2, (1 - v.y) / 2] : null; }); return L.every(Boolean) ? L : null; }); } /* (every tyre's, where it is in the picture) */, (f) => say?.(`Getting the tyres ready… ${Math.round(f * 75)}%`));
    if (!frames) return null; let t1 = null; /* (then the Turn 1 shot the hole shows: the cars on the grid, as the next shot starts) */
    if (pole != null) { const was = R3.focus; R3.focus = pole; R3.headSet = false; try { t1 = await op3Film(Math.ceil(TY_DIVE * fps) + 1, w, h, (g, f) => { TY.rec = { t1: -TY_DIVE + f / fps }; r3Draw(f ? 1 / fps : 0); g.drawImage(R3.R.domElement, 0, 0, w, h); }, (f) => say?.(`Getting the tyres ready… ${75 + Math.round(f * 25)}%`)); } finally { R3.focus = was; } }
    const made = { fps, w, h, frames, hole, t1 }; TY.mem = { key: mk, race: RP?.data?.meta?.key, v: made }; return made;
  } finally { TY.rec = null; if (R3.world) tyFrame(R3.world); R3.busy = false; R3.R.setPixelRatio(ratio); r3Size(); R3.dirty = true; }
}
/** A video's frame of the tyres: the 3D drawn (true), or not (false: the flat graphics instead). */
function tyRec(B, u, first, fps) {
  if (B.ty) return false; /* (made beforehand) */ const t = u - BCI.tyres; if (t < 0 || t >= BCI.air - BCI.tyres || !tyOk(B) || !R3.ready) return false;
  TY.rec = { t }; r3Draw(first ? 0 : 1 / fps); return true;
}
/** The tyres made beforehand, v s in: each wheel nut a hole; the middle one's shows the Turn 1 shot behind (still, until the camera dives through it), the others dark. */
function tyDraw(g, W, H, B, v) {
  const T = B.ty, f = v * T.fps, td = tyLen() - TY_DIVE, hs = T.hole?.[Math.max(0, Math.min(T.frames.length - 1, Math.floor(f)))], hole = Array.isArray(hs?.[0]?.[0]) || hs?.[0] === null ? hs : hs && [null, hs, null], mid = hole?.[1] && T.t1?.length ? hole[1] : null;
  g.fillStyle = '#0b0c11'; g.fillRect(0, 0, W, H); if (!hole) { preDraw(g, W, H, T.frames, f); return; } if (mid) preDraw(g, W, H, T.t1, Math.max(0, v - td) * T.fps); /* (the next shot, behind the middle one's hole) */
  const c = TY.cv ||= document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#0b0c11'; x.fillRect(0, 0, W, H); preDraw(x, W, H, T.frames, f);
  const s = Math.max(W / T.w, H / T.h), ox = (W - T.w * s) / 2, oy = (H - T.h * s) / 2, path = (L) => { x.beginPath(); L.forEach(([px, py], j) => { const X = ox + px * T.w * s, Y = oy + py * T.h * s; if (j) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); }; /* (the holes, fitted as the picture is) */
  x.fillStyle = '#040405'; hole.forEach((L, k) => { if (L && !(k === 1 && mid)) { path(L); x.fill(); } }); if (mid) { x.globalCompositeOperation = 'destination-out'; path(mid); x.fill(); x.globalCompositeOperation = 'source-over'; }
  g.drawImage(c, 0, 0);
}
/** Where the tops of the three standing tyres are in a w × h picture at t (for the boxes over them), or null. */
function tyView(t, W0, H0, T = null) {
  const W = R3.world, Y = W?.ty; if (!Y) return null; const c = tyCam(W, Math.max(t, TY_STOP)), cam = TY.cam ||= new THREE.PerspectiveCamera(), w = T?.w || W0, h = T?.h || H0, fit = T && (T.w !== W0 || T.h !== H0) ? preFit(w, h, W0, H0) : (p) => p; /* (T: the pictures made beforehand, fitted to this one as they're drawn) */
  cam.fov = c.fov; cam.aspect = w / h; cam.near = 0.12; cam.far = 3000; cam.position.set(c.x, c.y, c.z); cam.up.set(0, 1, 0); cam.lookAt(c.l); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return [0, 1, 2].map(k => { const p = Y.at(Y.d0 + (k - 1) * 1.05), v = new THREE.Vector3(p.x, p.y + Y.r * 2, p.z).project(cam); return fit([(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]); });
}
/** The tyres' graphics over the 3D, t seconds in: the compounds on the scale from softest to hardest, then a box over each tyre. */
function tyOver(g, W, H, B, t) {
  const u = (t - TY_STOP + 0.1) / 2.4, fade = 1 - bcCl((t - (tyLen() - TY_DIVE - 0.5)) / 0.45); if (u <= 0 || fade <= 0) return;
  const q = bcQ(W, H), font = bcFont(), cl = bcCl, out = bcOut, COL = ['#e8002d', '#f5c518', '#eef0f3'], NAME = ['SOFT', 'MEDIUM', 'HARD'], TAG = [['FASTEST', '#2fb35a', '#fff'], ['BALANCED', '#f5c518', '#111'], ['LONG LASTING', '#d6d9de', '#111']], cs = B.tyres || [], pace = B.tyPace || [];
  const P = tyView(t, W, H, B.ty) || [[W * 0.3, H * 0.5], [W * 0.5, H * 0.5], [W * 0.7, H * 0.5]];
  g.save(); g.globalAlpha = fade; const v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(8,10,16,.35)'); v.addColorStop(0.35, 'rgba(8,10,16,0)'); g.fillStyle = v; g.fillRect(0, 0, W, H); /* (a little darker at the top, where the graphics are) */
  // the compounds chosen, on the scale from softest to hardest
  const a = out(u / 0.25), bw = Math.min(W * 0.52, q * 52), bx = (W - bw) / 2, by = H * 0.045 - (1 - a) * H * 0.2, th = q * 2.53, ph = q * 5.34; g.globalAlpha = fade * cl(u / 0.15);
  g.fillStyle = '#eceef2'; g.fillRect(bx, by, bw, th); g.fillStyle = '#0c0e14'; g.font = `900 ${1.55 * q}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SELECTED TYRE COMPOUNDS', W / 2, by + th / 2 + q * 0.05);
  const pg = g.createLinearGradient(bx, 0, bx + bw, 0); pg.addColorStop(0, '#5a0a10'); pg.addColorStop(0.12, '#161b2c'); pg.addColorStop(1, '#161b2c'); g.fillStyle = pg; g.fillRect(bx, by + th, bw, ph); g.fillStyle = '#e10600'; g.fillRect(bx, by + th, q * 0.25, ph);
  const cy = by + th + ph / 2, x0 = bx + bw * 0.2, x1 = bx + bw * 0.8; g.font = `800 ${1.15 * q}px ${font}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('SOFTEST', bx + q * 1.3, cy); g.textAlign = 'right'; g.fillText('HARDEST', bx + bw - q * 1.3, cy);
  const all = (cs.includes(6) || B.year >= 2025 ? [6, 5, 4, 3, 2, 1] : [5, 4, 3, 2, 1]).concat(cs.includes(0) ? [0] : []), dx = (x1 - x0) / (all.length - 1), lg = g.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, '#e10600'); lg.addColorStop(0.5, '#555a66'); lg.addColorStop(1, '#e8e8e8');
  g.fillStyle = lg; g.fillRect(x0 - q * 3.5, cy - q * 0.18, x1 - x0 + q * 7, q * 0.36);
  all.forEach((cn, k) => { const x = x0 + dx * k, j = cs.indexOf(cn), on = j >= 0, R = on ? q * 1.55 : q * 1.05, e = on ? out((u - 0.18 - j * 0.06) / 0.12) : 1; g.beginPath(); g.arc(x, cy, R, 0, Math.PI * 2); g.fillStyle = '#10131c'; g.fill();
    if (on) { g.lineWidth = q * 0.42 * e; g.strokeStyle = COL[j]; g.beginPath(); g.arc(x, cy, R - q * 0.21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e); g.stroke(); } else { g.lineWidth = q * 0.12; g.strokeStyle = '#3a3f4b'; g.stroke(); }
    g.fillStyle = on ? '#fff' : '#8a8f9a'; g.font = `800 ${(on ? 1.2 : 0.95) * q}px ${font}`; g.textAlign = 'center'; g.fillText(`C${cn}`, x, cy + q * 0.05); });
  // a box over each tyre: its name, what it's for, its race pace against the soft (from practice; none, none shown)
  P.forEach(([px, py], j) => { const e = out((u - 0.32 - j * 0.07) / 0.18); if (e <= 0) return; const w = q * 20, h = q * 7.03, x = px - w / 2, y = py - h - H * 0.05 + (1 - e) * q * 2; g.globalAlpha = fade * e;
    g.fillStyle = 'rgba(16,20,34,.94)'; g.fillRect(x, y, w, h); g.fillStyle = COL[j]; g.fillRect(x, y + h - q * 0.22, w, q * 0.22);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = COL[j]; g.font = `900 ${2.5 * q}px ${font}`; g.fillText(NAME[j], px, y + h * 0.24);
    const [tg, tc, tt] = TAG[j], tw = w * 0.78, tx = px - tw / 2, ty = y + h * 0.43, thh = h * 0.2; g.fillStyle = tc; g.beginPath(); g.roundRect ? g.roundRect(tx, ty, tw, thh, thh * 0.25) : g.rect(tx, ty, tw, thh); g.fill(); g.fillStyle = tt; g.font = `800 ${1.1 * q}px ${font}`; g.fillText(tg, px, ty + thh / 2 + q * 0.05);
    const pc = pace[j]; if (pc != null) { g.fillStyle = j === 0 ? '#2fe06a' : '#fff'; g.font = `800 ${1.45 * q}px ${font}`; const s1 = `+${pc.toFixed(pc < 0.995 && j ? 2 : 1)}`, s2 = 's', s3 = j === 0 ? ' RACE PACE' : ''; const w1 = g.measureText(s1).width; g.font = `700 ${0.95 * q}px ${font}`; const w2 = g.measureText(s2).width; g.font = `700 ${1.3 * q}px ${font}`; const w3 = g.measureText(s3).width, X = px - (w1 + w2 + w3) / 2, Y = y + h * 0.8;
      g.textAlign = 'left'; g.font = `800 ${1.45 * q}px ${font}`; g.fillText(s1, X, Y); g.font = `700 ${0.95 * q}px ${font}`; g.fillText(s2, X + w1, Y + q * 0.2); g.fillStyle = '#fff'; g.font = `700 ${1.3 * q}px ${font}`; g.fillText(s3, X + w1 + w2, Y); } });
  g.restore();
}
