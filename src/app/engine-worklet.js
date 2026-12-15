/* Pitwall — the engine's voice for the 3D replay's sound (14g-replay-sound.js), run on the sound thread. Plays an engine at any revs out of recordings of it going through them. A piece of the recording plays on, sped
   up or slowed down to the revs wanted, for as long as it's near them; then it fades into another piece, started exactly
   where its waves fall on top of those already playing. No two pieces are the same length, so the joins make no beat. */
class PitwallEngine extends AudioWorkletProcessor {
  constructor(o) {
    super(); this.S = null; this.r = 9000; this.to = { rpm: 9000, g: [0, 0, 0, 0], dop: 1 }; this.g = [0, 0, 0, 0]; this.d = 1; this.L = [0, 1, 2, 3].map(() => ({ a: null, b: null, f: 0, hold: 0 })); this.q = 48000 / sampleRate; this.F = Math.round(sampleRate * 0.022);
    const P = o?.processorOptions; if (P?.set) { this.S = P.set.map((x) => this.prep(x)); this.tl = P.tl; this.ti = 0; } // (in a saved video: everything it's told, with when, given at the start: [t, rpm, dop, g × 4, …])
    this.port.onmessage = (e) => { const m = e.data; if (m.set) { this.S = m.set.map((x) => this.prep(x)); for (const l of this.L) l.a = l.b = null; } else if ([m.rpm, m.dop, ...m.g].every(Number.isFinite) && m.rpm > 0 && m.dop > 0) this.to = m; }; // (one wrong number kept would be heard for good)
  }
  prep({ pcm, rpm }) {
    if (rpm[0] < rpm[rpm.length - 1]) { let hi = 0; for (const x of rpm) hi = Math.max(hi, x); const e = rpm.findIndex((x) => x > hi * 0.975), n = Math.round(e * pcm.length / (rpm.length - 1)); if (n > 96000) { rpm = rpm.slice(0, e + 1); pcm = pcm.slice(0, n); } } // (at its top the engine is held on the limiter for a while: left out, as a driver changes up before it)
    const n = pcm.length, c = rpm.length, st = n / (c - 1); let lo = Infinity, hi = 0; for (const x of rpm) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    const at = new Float32Array(401); for (let q = 0; q <= 400; q++) { const w = lo + (hi - lo) * q / 400; let b = 0; for (let i = 1; i < c; i++) if (Math.abs(rpm[i] - w) < Math.abs(rpm[b] - w)) b = i; at[q] = b * st; }
    // how loud it is along the way, evened out halfway
    const lv = new Float32Array(c), W = 2400; let all = 0; for (let i = 0; i < n; i += 7) all += pcm[i] * pcm[i]; all = Math.sqrt(all / (n / 7)); for (let i = 0; i < c; i++) { const p = Math.round(i * st); let s = 0, m = 0; for (let k = Math.max(0, p - W); k < Math.min(n, p + W); k += 5) { s += pcm[k] * pcm[k]; m++; } lv[i] = 1 / Math.sqrt(Math.max(all * 0.35, Math.sqrt(s / m)) * all); }
    return { pcm, rpm, n, c, st, lo, hi, at, lv };
  }
  look(A, st, p) { const x = Math.max(0, Math.min(A.length - 1.001, p / st)), i = x | 0; return A[i] + (A[i + 1] - A[i]) * (x - i); }
  start(S, old, r) {
    const a = S.pcm, room = S.rpm[0] < S.rpm[S.c - 1] ? 15000 + Math.random() * 5000 : 24000; const q = Math.max(0, Math.min(400, Math.round((r - S.lo) / (S.hi - S.lo) * 400))); let p = Math.max(3000, Math.min(S.n - room, S.at[q] + (Math.random() - 0.5) * 9600)); if (old) {
      const R0 = this.look(S.rpm, S.st, old.p), R = this.look(S.rpm, S.st, p), cyc = 5760000 / R, k = R0 / R, M = 180, sp = cyc * 1.6 / M; // (both read at the speed they'll play at)
      const ref = new Float32Array(M); for (let i = 0; i < M; i++) ref[i] = a[Math.min(S.n - 1, (old.p + i * sp / k) | 0)] || 0; const fit = (o) => { let x = 0, y = 1; for (let i = 0; i < M; i++) { const v = a[(o + i * sp) | 0]; x += v * ref[i]; y += v * v; } return x / Math.sqrt(y); };
      let best = p, bv = -Infinity; for (let o = p - cyc / 2; o < p + cyc / 2; o += 3) { const v = fit(o); if (v > bv) { bv = v; best = o; } } const c0 = best; for (let o = c0 - 2; o <= c0 + 2; o += 0.5) { const v = fit(o); if (v > bv) { bv = v; best = o; } } p = best;
    } return { p, step: 1, n: 0 };
  }
  read(S, v, r) {
    if (!(v.n++ & 15)) { v.step = r / this.look(S.rpm, S.st, v.p) * this.q; v.lv = this.look(S.lv, S.st, v.p); } const x = v.p | 0; if (x < 1 || x > S.n - 3) return 0; const a = S.pcm, f = v.p - x, y0 = a[x - 1], y1 = a[x], y2 = a[x + 1], y3 = a[x + 2]; v.p += v.step;
    return v.lv * (y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0))));
  }
  process(_, outs) {
    const out = outs[0][0], S = this.S; if (!S) return true; const tl = this.tl; if (tl) while (this.ti < tl.length && tl[this.ti] <= currentTime) { const i = this.ti; if ([tl[i + 1], tl[i + 2]].every((x) => x > 0)) this.to = { rpm: tl[i + 1], dop: tl[i + 2], g: [tl[i + 3], tl[i + 4], tl[i + 5], tl[i + 6]] }; this.ti += 7; } const N = out.length, T = this.to, kr = 1 - Math.exp(-N / sampleRate / 0.016), kg = 1 - Math.exp(-N / sampleRate / 0.045); this.r += (T.rpm - this.r) * kr; this.d += (T.dop - this.d) * kr; const r = this.r * this.d; out.fill(0); let busy = false;
    for (let j = 0; j < 4; j++) {
      const l = this.L[j], g0 = this.g[j], g1 = this.g[j] = g0 + (T.g[j] - g0) * kg, s = S[j]; if (g1 < 0.0005 && T.g[j] < 0.0005) { l.a = l.b = null; continue; }
      if (!l.a) { l.a = this.start(s, null, r); l.hold = sampleRate * 0.1; }
      if (!l.b && !busy) { const off = l.a.step / this.q; if ((l.hold -= N) <= 0 || off > 1.05 || off < 0.95 || l.a.p > s.n - 9000) { l.b = this.start(s, l.a, r); l.f = 0; l.hold = sampleRate * (0.09 + Math.random() * 0.17); busy = true; } } else if (!l.b) l.hold -= N;
      for (let i = 0; i < N; i++) { const G = g0 + (g1 - g0) * i / N; let y = this.read(s, l.a, r); if (l.b) { const w = 0.5 - 0.5 * Math.cos(Math.PI * l.f / this.F); y = y * (1 - w) + this.read(s, l.b, r) * w; if (++l.f >= this.F) { l.a = l.b; l.b = null; } } out[i] += y * G; }
    }
    for (let i = 0; i < N; i++) if (!(out[i] > -4 && out[i] < 4)) { out.fill(0); this.r = 9000; this.d = 1; this.g = [0, 0, 0, 0]; for (const l of this.L) l.a = l.b = null; break; } return true;
  }
}
registerProcessor('pitwall-engine', PitwallEngine);
