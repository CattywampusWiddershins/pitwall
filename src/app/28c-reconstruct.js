/*
  Reconstructed races (dev mode): a race with no recording, played out by the race prediction's simulation, steered so it
  ends on what really happened: the real grid (qualifying), the real finishing order, the real retirements, and the real
  gaps where the result has them. What it invents (the passes on the way, the laps the retirements came on) is only
  ever labelled as reconstructed, never as a recording.

  How it's steered: run the race, compare where each driver finished (and by how much, where the real gaps are known)
  with the real result, nudge each driver's pace by the difference, run it again; the best of a few dozen runs is kept.
*/
const REC = { tries: 48, step: 70, seeds: [1, 2, 3], cache: new Map() };

/** A result's time or gap as ms ('42:36.886', '+1:00.680', '+49.669'), or null. */
function recMs(v) { const m = /^\+?(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(String(v || '').trim()); if (!m) return null; const [a, b, c] = [m[1], m[2], m[3]]; const h = b != null ? +a : 0, mi = b != null ? +b : a != null ? +a : 0; return Math.round(((h * 60 + mi) * 60 + +c) * 1000); }

/** The steered race: { B, sc, sim, err (places out, summed), real, dnf, gaps } or null (no result to steer to). */
function recSteer(c, s, r, k = 'R') {
  const R = s.weekends[r.id]?.sessions?.[k]; if (!R?.done || !R.results?.length) return null;
  const B = prBase(c, s, r); { const g17 = B.G?.[17]?.base; if (!g17 || g17 === 90000) { const ms = recLapGuess(c, B); if (ms) { const f = ms / (g17 || 90000); B.G = JSON.parse(JSON.stringify(B.G || {})); for (const q of Object.values(B.G)) if (q?.base) q.base = Math.round(q.base * f); for (const dr of Object.values(B.drivers)) for (const q of Object.values(dr.runs || {})) if (q?.base) q.base = Math.round(q.base * f); B.lapMs = ms; } } } /* (the strategy page's own figures copied, not changed) */ /* (no practice to go by, as in an old season: the track's own pace, not a guess for every track) */ const ids = new Set(B.ids), real = R.results.filter(x => x.st === 'FIN' && ids.has(x.d)).map(x => x.d), dnf = R.results.filter(x => x.st !== 'FIN' && ids.has(x.d)).map(x => x.d);
  if (real.length < 2) return null;
  // the real gaps to the winner, where the result has them (a lapped car's '+1 Lap' has none)
  const gaps = {}; R.results.forEach((x, p) => { if (x.st !== 'FIN') return; if (p === 0) gaps[x.d] = 0; else { const g = recMs(x.gap); if (g != null && g < 600000) gaps[x.d] = g; } }); const useGaps = Object.keys(gaps).length >= real.length * 0.6;
  const base = prScenario(B); Object.assign(base, { random: false, dyn: false, rndStart: false }); const inRace = new Set([...real, ...dnf]); base.grid = [...B.grid.filter(d => inRace.has(d)), ...[...inRace].filter(d => !B.grid.includes(d))]; base.hidden = B.ids.filter(d => !inRace.has(d)); /* (only those who raced: an old season's list has its reserves and mid-season swaps) */
  base.ev = dnf.map(d => ({ lap: Math.max(1, Math.min(B.n - 1, Math.round(B.n * (0.08 + 0.8 * prRand(11, 'rec-dnf', s.index, r.id, d))))), kind: 'retire', d, rec: true })); /* (the game doesn't say on which lap: spread over the race, the same each time) */
  const err = (sim) => { const o = sim.order.filter(d => !dnf.includes(d)); return { e: real.reduce((a, d, p) => a + Math.abs(o.indexOf(d) - p), 0), o }; };
  let best = null;
  for (const seed of REC.seeds) {
    const sc = JSON.parse(JSON.stringify(base));
    for (let it = 0; it < REC.tries; it++) {
      const sim = prRun(B, sc, seed), { e, o } = err(sim); if (!best || e < best.err) best = { err: e, sc: JSON.parse(JSON.stringify(sc)), seed };
      if (!e) break; const k0 = REC.step * (1 - it / REC.tries * 0.7), win = sim.cars[o[0]], end = (d) => { const L = sim.cars[d]?.laps; return L?.length ? L[L.length - 1].t : null; };
      real.forEach((d, p) => { const q = o.indexOf(d); if (q < 0) return; let v = (p - q) * k0; if (useGaps && gaps[d] != null && win && end(d) != null && sim.cars[d].laps.length === win.laps.length) v += Math.max(-150, Math.min(150, ((gaps[d] - (end(d) - end(o[0]))) / B.n) * 0.5)); sc.pace[d] = Math.round((sc.pace[d] || 0) + v); });
    }
    if (best?.err === 0) break;
  }
  const sim = prRun(B, best.sc, best.seed); return { B, sc: best.sc, seed: best.seed, sim, err: best.err, real, dnf, gaps: useGaps };
}

/** A reconstructed race as a replay (as a recording would be read): the race state, marked rec, or null. Kept for the last few. */
async function recRace(s, r, k = 'R') {
  const key = `rec:${s.index}:${r.id}:${k}`; let D = REC.cache.get(key)?.D;
  if (!D) { const c = career(); let st = null; try { st = recSteer(c, s, r, k); } catch (e) { console.warn('reconstruct', e); } if (!st) return null;
    const geo = prGeo(c, st.B); D = recBuild(st, geo, key); REC.cache.set(key, { D, st, geo3d: geo.from3d }); if (REC.cache.size > 3) REC.cache.delete(REC.cache.keys().next().value); } /* (st kept: the race is worked out again on the track once it's read, see recGeoFix) */
  const rp = replayStateOf({ x: { key, recon: true, rebuilt: true }, s, r, k }, D, (i) => D.meta.ids[i]); rp.rec = D.meta.rec; return rp; /* (a fresh state each time: the race is kept, not where it was left) */
}

/*
  The track's own length and pit lane: a race reconstructed before its track was read in 3D used a guess (traces, the
  circuit's length) for them. The 3D view needs them exactly (it follows each car round the lap by the lap's length:
  a lap a few metres off makes every car jump at the line), so once the track is read the race is worked out again on
  it, from the same simulation, before its cars are shown.
*/
function recGeoFix(tid) {
  const rp = RP; if (!rp?.x?.recon && !rp?.data?.meta?.key?.startsWith('rec:') || trackOf(rp.r) !== tid) return; const key = rp.data.meta.key, E = REC.cache.get(key); if (!E || E.geo3d) return;
  const c = career(), g = prGeo(c, E.st.B); if (!g.from3d) return; E.D = recBuild(E.st, g, key); E.geo3d = true;
  const keep = { T: rp.T, playing: rp.playing, speed: rp.speed }; delete rp.tbPlan; Object.assign(rp, replayStateOf({ x: rp.x, s: rp.s, r: rp.r, k: rp.k }, E.D, (i) => E.D.meta.ids[i]), keep); rp.rec = E.D.meta.rec; /* (the same race state, changed in place: a video or the highlights' list may hold it) */
  if (R3.src) R3.src = R3.clip ? clipSource(c) : r3Race(c); /* (the 3D reads the new one: same cars) */
}
function recBuild(st, geo, key) { const D = prRecording(st.B, st.sim, geo); D.meta.key = key; D.meta.rec = { err: st.err, seed: st.seed, gaps: st.gaps, geo3d: !!geo.from3d }; return D; }
/*
  A lap's pace where no lap of this track was ever recorded: worked out from the track's corners, as a car of today
  drives them. Each bend's tightness gives its speed (more grip the faster it goes, from the wings); it brakes as late as
  its brakes let it and accelerates out as hard as its power lets it; flat out on the straights. The same shape as a
  recorded lap's (a share of the lap's time to a share of its distance).
*/
function prPaceGuess(W) {
  if (W.paceGuess) return W.paceGuess; const L = W.length, n = Math.max(80, Math.round(L / 5)), P = [];
  for (let k = 0; k < n; k++) { const p = r3At(W, W.lap, W.dist ? r3Dist(W, k * L / n) : k * L / n, 0); P.push([p.x, p.z]); }
  const h = 4, kap = P.map((b, k) => { const a = P[(k - h + n) % n], c = P[(k + h) % n], t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]), th = Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1)), len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]); return Math.abs(th) / Math.max(1, len / 2); });
  const kp = kap.map((_, k) => { let s = 0; for (let j = -3; j <= 3; j++) s += kap[(k + j + n) % n]; return s / 7; });
  const g = 9.81, VMAX = 89, lat = (v) => g * Math.min(5.2, 1.4 + 3.8 * (v / 75) ** 2), acc = (v) => Math.max(0.4, Math.min(11, 560000 / (798 * Math.max(v, 1))) - 0.00085 * v * v), brk = (v) => g * Math.min(5.2, 1.6 + 3.6 * (v / 75) ** 2) + 0.00085 * v * v, ds = L / n;
  const v = kp.map(q => { if (q < 1e-4) return VMAX; let x = 40; for (let i = 0; i < 10; i++) x = Math.min(VMAX, Math.sqrt(lat(x) / q)); return Math.max(14, x); });
  for (let r = 0; r < 2; r++) { for (let k = 0; k < n; k++) { const p = v[(k - 1 + n) % n]; v[k] = Math.min(v[k], Math.sqrt(p * p + 2 * acc(p) * ds)); } for (let k = n - 1; k >= 0; k--) { const q = v[(k + 1) % n]; v[k] = Math.min(v[k], Math.sqrt(q * q + 2 * brk(q) * ds)); } } /* (round twice: the start of the lap follows its end) */
  const C = [0]; for (let k = 0; k < n; k++) C.push(C[k] + ds / ((v[k] + v[(k + 1) % n]) / 2)); const all = C[n];
  W.paceGuessLap = all; return (W.paceGuess = (u) => { const t = u * all; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (C[m] <= t) a = m; else b = m - 1; } return Math.min(1, (a + (t - C[a]) / (C[a + 1] - C[a] || 1)) / n); });
}
/** A race lap at this track, where the season has no practice to say: a recorded lap here from any season, else the lap record, each made a race lap (fuel, tyres kept). */
function recLapGuess(c, B) {
  let best = null; for (const q of c.seasons) for (const y of q.calendar || []) { if (trackOf(y) !== B.tid) continue; for (const t of Object.values(q.weekends?.[y.id]?.traces || {})) if (t?.ms > 30000 && (!best || t.ms < best)) best = t.ms; }
  if (best) return Math.round(best * 1.04); const rec = recMs(D.TRACKS[B.tid]?.record?.[0]); return rec && rec > 30000 ? Math.round(rec * 1.045) : null;
}
