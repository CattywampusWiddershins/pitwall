/*
  Reconstructed races: a race with no recording, played out by the race prediction's simulation, steered so it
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
  const best = recFit(B, base, real, dnf, gaps, useGaps, B.n);
  const sim = prRun(B, best.sc, best.seed); return { B, sc: best.sc, seed: best.seed, sim, err: best.err, real, dnf, gaps: useGaps };
}
/** The steering: each driver's pace nudged by how far from their real place (and gap) they finished, over laps simulated laps; the best of the runs. */
function recFit(B, base, real, dnf, gaps, useGaps, laps) {
  const err = (sim) => { const o = sim.order.filter(d => !dnf.includes(d)); return { e: real.reduce((a, d, p) => a + Math.abs(o.indexOf(d) - p), 0), o }; };
  const kL = Math.min(5, B.n / Math.max(1, laps)); let best = null; /* (fewer laps to make it up in: bigger nudges) */
  for (const seed of REC.seeds) {
    const sc = JSON.parse(JSON.stringify(base));
    for (let it = 0; it < REC.tries; it++) {
      const sim = prRun(B, sc, seed), { e, o } = err(sim); if (!best || e < best.err) best = { err: e, sc: JSON.parse(JSON.stringify(sc)), seed };
      if (!e) break; const k0 = REC.step * kL * (1 - it / REC.tries * 0.7), win = sim.cars[o[0]], end = (d) => { const L = sim.cars[d]?.laps; return L?.length ? L[L.length - 1].t : null; };
      real.forEach((d, p) => { const q = o.indexOf(d); if (q < 0) return; let v = (p - q) * k0; if (useGaps && gaps[d] != null && win && end(d) != null && sim.cars[d].laps.length === win.laps.length) v += Math.max(-150 * kL, Math.min(150 * kL, ((gaps[d] - (end(d) - end(o[0]))) / laps) * 0.5)); sc.pace[d] = Math.round((sc.pace[d] || 0) + v); });
    }
    if (best?.err === 0) break;
  }
  return best;
}

/*
  A recording that stops before the race did (the user retired and left the session, or the game was closed): the
  rest of the race reconstructed as above, carried on from where every car really was when the recording stops (its
  laps as they went, its tyres, their age and its fuel, and each car's own pace from its last laps), steered to end
  on the real result. Up to that moment it's the recording as it was; after it, marked as reconstructed.
*/
/** Whether a recording stops before anyone took the flag, where the session's result is known. */
function recRestNeeded(D, s, r, k) {
  const R = s?.weekends?.[r?.id]?.sessions?.[k]; if (!R?.done || !R.results?.length || D.meta.sim || D.meta.lapByLap || !(k === 'R' || k === 'SPR')) return false;
  const S = D.samples[D.samples.length - 1], n = D.meta.totalLaps; if (!S || !n || S.f.some(x => x[7] === 3)) return false;
  const run = S.f.filter(x => x[7] === 2 && x[1] > 0); return run.length >= 2 && Math.min(...run.map(x => x[2])) >= 2 && Math.max(...run.map(x => x[2])) <= n;
}
/** The rest of the race added to the recording D (in place): true when it was. Kept for the last few. */
function recRest(s, r, k, D, idOf) {
  const key = `rest:${D.meta.key}`; let E = REC.cache.get(key);
  if (!E) { let x = null; try { x = recRestMake(career(), s, r, k, D, idOf); } catch (e) { console.warn('reconstruct the rest', e); } if (!x) return false; E = x; REC.cache.set(key, E); if (REC.cache.size > 3) REC.cache.delete(REC.cache.keys().next().value); }
  D.samples = [...D.samples, ...E.tail]; for (const [i, A] of Object.entries(E.laps)) { const L = (D.laps[i] ||= []); for (const [j, v] of A) L[j] = v; } for (const [i, A] of Object.entries(E.fuel)) { const L = (D.fuel ||= {})[i] ||= []; for (const [j, v] of A) L[j] = v; }
  D.meta = { ...D.meta, rest: E.meta }; return true;
}
function recRestMake(c, s, r, k, D, idOf) {
  const R = s.weekends[r.id].sessions[k], S = D.samples, last = S[S.length - 1], n = D.meta.totalLaps, Tcut = last.t;
  const B0 = prBase(c, s, r), B = { ...B0, n, G: JSON.parse(JSON.stringify(B0.G || {})), drivers: JSON.parse(JSON.stringify(B0.drivers)), fuel0: B0.fuelBurn * n + 1.5 }; /* (its own copy: the strategy page's figures are left as they are) */
  let L = 0; for (const T of S) for (const x of T.f) if (x[3] > L && x[3] < 20000) L = x[3]; if (L < 1000) return null; /* (the lap's length, as the game measured it) */
  // each recorded car: who, the laps it finished (when it crossed the line, on what tyre), its stops, where it was at the end
  const Cs = {};
  for (const x of last.f) { const d = idOf(x[0]); if (d && B.drivers[d]) Cs[x[0]] = { i: x[0], d, ends: [], tyre: [], stops: [], row: x }; }
  const prev = {};
  for (const T of S) for (const x of T.f) { const q = Cs[x[0]]; if (!q) continue; const p = prev[x[0]];
    if (p && x[2] === p.lap + 1) { const a = Math.max(0, L - p.dist), b = Math.max(0, x[3]); q.ends[p.lap - 1] = p.t + (T.t - p.t) * (a + b > 0 ? a / (a + b) : 1); }
    if (p && x[8] > p.stops) q.stops.push({ lap: x[3] < L / 2 ? Math.max(1, x[2] - 1) : x[2], c: x[9] >= 0 ? x[9] : p.c });
    if (x[9] >= 0 && q.tyre[x[2] - 1] == null) q.tyre[x[2] - 1] = x[9];
    prev[x[0]] = { lap: x[2], dist: x[3], t: T.t, stops: x[8], c: x[9] };
  }
  const msOf = (q, j) => D.laps?.[q.i]?.[j]?.[0] || 0;
  const live = Object.values(Cs).filter(q => q.row[7] === 2), gone = Object.values(Cs).filter(q => q.row[7] !== 2); if (live.length < 2) return null;
  // when the lights went out, on the recording's clock (each car's first lap ends its first lap's time after it)
  const z0 = live.map(q => q.ends[0] != null && msOf(q, 0) > 30000 ? q.ends[0] - msOf(q, 0) / 1000 : null).filter(v => v != null).sort((a, b) => a - b); const Z = z0.length ? z0[z0.length >> 1] : Math.min(...live.map(q => q.ends[0] ?? Infinity)) - B.lapMs * 1.1 / 1000; if (!Number.isFinite(Z)) return null;
  const from = {}, ln = (d) => B.drivers[d].runs, lifeOf = (d, cc) => ln(d)[cc]?.life || 30;
  for (const q of Object.values(Cs)) {
    const done = Math.max(0, q.row[2] - 1), E = q.ends; if (q.row[7] === 2 && done < 1) return null;
    for (let j = 0; j < done; j++) if (E[j] == null) { let a = j - 1; while (a >= 0 && E[a] == null) a--; let b = j + 1; while (b < done && E[b] == null) b++; const ta = a >= 0 ? E[a] : Z, tb = b < done ? E[b] : null; E[j] = tb != null ? ta + (tb - ta) * (j - a) / (b - a) : ta + (j - a) * (msOf(q, j) || B.lapMs) / 1000; }
    const laps = []; let age = 0, cc = q.tyre[0] ?? q.row[9]; const stopAt = new Map(q.stops.map(x => [x.lap, x]));
    for (let j = 0; j < done; j++) { const t = Math.round((E[j] - Z) * 1000), ms = msOf(q, j) || Math.round(t - (laps[j - 1]?.t ?? 0)); const c0 = q.tyre[j] ?? cc; laps.push({ ms, t, c: c0, age, wear: 0, fuel: 0, pos: 0, flag: 0 }); const st = stopAt.get(j + 1); if (st) { cc = st.c; age = 0; } else { cc = c0; age++; } }
    const stops = q.stops.filter(x => x.lap <= done).map(x => ({ lap: x.lap, c: x.c, from: x.c, work: 2400, pen: 0, kind: 'stop', loss: B.PL.green }));
    const c0 = q.row[9] >= 0 ? q.row[9] : cc, age0 = q.row[10] >= 0 ? q.row[10] : age, fuel = q.row[12] >= 0 ? q.row[12] / 10 : Math.max(1, B.fuel0 - B.fuelBurn * done);
    // the rest of its race's stops: none if these tyres last to the flag (and it has run two compounds, in the dry), else onto the hardest that does
    const ends = []; if (q.row[7] === 2) { const used = new Set([...laps.map(x => x.c), c0]), dry = DRY.includes(c0), opts = [18, 17, 16].filter(x => ln(q.d)[x]); let at = done, a = age0, cu = c0;
      for (let g = 0; g < 3; g++) { const lf = lifeOf(q.d, cu) * 1.05, rest = n - at; if (a + rest <= lf && (!dry || used.size > 1 || rest < 4)) break; const l1 = Math.min(n - 2, Math.max(at + 1, at + Math.round(lf - a))); if (l1 <= at) break; const nx = opts.find(x => lifeOf(q.d, x) * 1.05 >= n - l1 && (used.size > 1 || x !== cu)) ?? opts.find(x => x !== cu) ?? cu; ends.push({ lap: l1, c: nx }); used.add(nx); at = l1; a = 0; cu = nx; } }
    from[q.d] = { laps, stops, c: c0, age: age0, fuel, ends, out: q.row[7] === 2 ? 0 : done + 1, outAt: Math.max(0.05, Math.min(0.95, q.row[3] / L)) };
  }
  const l0 = Math.min(...live.map(q => from[q.d].laps.length)); if (l0 < 1 || l0 >= n) return null;
  // the result to steer to: who finished where (and the gaps); the cars that retired after the recording stops, on a lap of the rest of the race
  const ids = new Set(Object.values(Cs).map(q => q.d)), goneIds = new Set(gone.map(q => q.d));
  const real = R.results.filter(x => x.st === 'FIN' && ids.has(x.d) && !goneIds.has(x.d)).map(x => x.d), dnf = [...goneIds, ...R.results.filter(x => x.st !== 'FIN' && ids.has(x.d) && !goneIds.has(x.d)).map(x => x.d)]; if (real.length < 2) return null;
  const gaps = {}; R.results.forEach((x, p) => { if (x.st !== 'FIN') return; if (p === 0) gaps[x.d] = 0; else { const g = recMs(x.gap); if (g != null && g < 600000) gaps[x.d] = g; } }); const useGaps = Object.keys(gaps).length >= real.length * 0.6;
  const base = prScenario(B); Object.assign(base, { random: false, dyn: false, rndStart: false });
  const g0 = [...S[0].f].filter(x => Cs[x[0]] && x[1] > 0).sort((a, b) => a[1] - b[1]).map(x => Cs[x[0]].d); base.grid = [...g0, ...[...ids].filter(d => !g0.includes(d))]; base.hidden = B.ids.filter(d => !ids.has(d));
  base.from = { l0, cars: from }; const wNow = [...S].reverse().find(T => T.w)?.w?.now; if (wNow != null) base.weather = [{ from: l0 + 1, to: n + 1, w: wNow }]; /* (the weather as it was when the recording stops) */
  base.ev = dnf.filter(d => !goneIds.has(d)).map(d => { const a = from[d].laps.length + 1; return { lap: Math.max(a, Math.min(n - 1, Math.round(a + (n - 1 - a) * (0.1 + 0.8 * prRand(11, 'rec-dnf', s.index, r.id, d))))), kind: 'retire', d, rec: true }; });
  // each car's own pace from its last few laps (against what the simulation would have it do on those tyres, with that fuel)
  for (const q of live) { const F0 = from[q.d], xs = F0.laps.slice(Math.max(1, F0.laps.length - 6)).filter((x, j, A) => !F0.stops.some(st => Math.abs(st.lap - (F0.laps.indexOf(x) + 1)) <= 1)).map(x => x.ms).filter(v => v > 30000).sort((a, b) => a - b); if (xs.length < 2) continue;
    const med = xs[xs.length >> 1], good = xs.filter(v => v < med * 1.04), rec0 = good[good.length >> 1] ?? med; const ru = ln(q.d)[F0.c] || ln(q.d)[17] || Object.values(ln(q.d))[0]; if (!ru) continue;
    const est = (ln(q.d)[F0.c] ? ru.base : ru.base + 9000) + (ru.deg ?? 40) * Math.max(0, F0.age - 2) + (F0.fuel + B.fuelBurn * 2) * FUEL_MS; base.pace[q.d] = Math.round(Math.max(-8000, Math.min(8000, rec0 - est))); }
  const best = recFit(B, base, real, dnf, gaps, useGaps, n - l0); if (!best) return null;
  const sim = prRun(B, best.sc, best.seed), geo = prGeo(c, B); if (!geo.from3d) Object.assign(geo, { L, lane: [L - 330, 260], box: (j) => (L - 140 + j * 16 + L) % L }); const shift = Z - PR_HOLD, cutMs = Math.round((Tcut - shift) * 1000); geo.extra = [cutMs];
  const P = prRecording(B, sim, geo), sid = P.meta.ids, byId = Object.fromEntries(Object.values(Cs).map(q => [q.d, q])), L2 = geo.L;
  // the join: each car eased over a few seconds from where the recording has it to where the reconstruction does
  const at0 = P.samples.find(T => Math.abs(T.t * 1000 - cutMs) < 1), dl = {};
  if (at0) for (const x of at0.f) { const q = byId[sid[x[0]]]; if (!q || q.row[7] !== 2) continue; const v = (q.row[2] - x[2]) * L2 + (q.row[3] - x[3]); if (Math.abs(v) < 400) dl[q.i] = v; }
  const EASE = 5, tail = [], lapsAdd = {}, fuelAdd = {};
  for (const T of P.samples) { const t = Math.round((T.t + shift) * 100) / 100; if (t <= Tcut + 0.05) continue; const u = Math.min(1, (t - Tcut) / EASE), e = 1 - u * u * (3 - 2 * u);
    const f = []; for (const x of T.f) { const q = byId[sid[x[0]]]; if (!q) continue; if (q.row[7] !== 2) { f.push([...q.row]); continue; } const y = [q.i, ...x.slice(1, 14)]; if (dl[q.i] && e > 0 && y[7] === 2) { const tot = (y[2] - 1) * L2 + y[3] + dl[q.i] * e; y[2] = Math.max(1, Math.floor(tot / L2) + 1); y[3] = Math.round((tot - (y[2] - 1) * L2) * 10) / 10; } f.push(y); }
    tail.push({ t, sc: T.sc, f }); }
  for (const q of live) { const x = sim.cars[q.d], a = from[q.d].laps.length; if (!x) continue; lapsAdd[q.i] = x.laps.slice(a).map((v, j) => [a + j, [v.ms, 1, 0, 0, 0, 0]]); fuelAdd[q.i] = x.laps.slice(a).map((v, j) => [a + j, Math.round(v.fuel * 10) / 10]); }
  const lead = live.reduce((m, q) => Math.max(m, q.row[2]), 0);
  return { tail, laps: lapsAdd, fuel: fuelAdd, meta: { at: Tcut, lap: lead, err: best.err, seed: best.seed } };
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
