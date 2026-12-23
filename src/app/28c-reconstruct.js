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

/** The steered race: { B, sc, sim, err (places out, summed), real, dnf, gaps } or null (no result to steer to). X: the real race lap by lap, where there is one (recRealOf). */
function recSteer(c, s, r, k = 'R', X = null) {
  const R = s.weekends[r.id]?.sessions?.[k]; if (!R?.done || !R.results?.length) return null;
  if (X?.ok) { try { const o = recFromReal(c, s, r, X); if (o) return o; } catch (e) { console.warn('reconstruct from the real laps', e); } }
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
/*
  The race's end in F1 25's feed: when the winner takes the flag, every car still running is marked as finished at once
  (status 3), and the lap counts stop. Each car's own finish is the next time it crosses the line, and the feed stops a
  few seconds later, with most of the field still on its last lap. recFinish brings them home.
*/
/** The lap's length, as the game measured it (the furthest any car got round a lap). */
const recLapLen = (S) => { let L = 0; for (const T of S) for (const x of T.f) if (x[3] > L && x[3] < 20000) L = x[3]; return L; };
/** When the winner took the flag (the feed's index and time), and which cars have crossed the line since: { j, t, home: Set }. */
function recFlag(S, L) {
  let j = -1; for (let i = 1; i < S.length; i++) if (S[i].f.some(x => x[7] === 3) && !S[i - 1].f.some(x => x[7] === 3)) { j = i; break; } if (j < 0) return null;
  const home = new Set(), was = new Map(S[j - 1].f.map(x => [x[0], x[3]]));
  for (let i = j; i < S.length; i++) for (const x of S[i].f) { const p = was.get(x[0]); if (p != null && x[3] < p - L / 2) home.add(x[0]); was.set(x[0], x[3]); }
  return { j, t: S[j].t, home };
}
/** Whether the feed stops with cars still on their last lap after the winner's flag. */
function recFinishNeeded(D, s, r, k) {
  const R = s?.weekends?.[r?.id]?.sessions?.[k]; if (!R?.done || D.meta.sim || D.meta.lapByLap || D.meta.home || !(k === 'R' || k === 'SPR')) return false;
  const S = D.samples, L = recLapLen(S), F = L > 1000 && recFlag(S, L); if (!F) return false;
  return S[S.length - 1].f.some(x => x[7] === 3 && x[1] > 0 && !F.home.has(x[0]));
}
/**
 * Every car still on its last lap brought over the line: a car on the winner's lap crosses its gap in the result after
 * the winner, a lapped one when it gets there at its own speed (its gap to the leader on the road); then a slower lap
 * after the flag, like the cars already home. Samples a second apart, added to the recording D (in place).
 */
function recFinish(D, s, r, k, idOf) {
  const S = D.samples, last = S[S.length - 1], prev = S[Math.max(0, S.length - 4)], dt0 = Math.max(1, last.t - prev.t), L = recLapLen(S); if (L < 1000) return false;
  const F = recFlag(S, L); if (!F) return false;
  const was = new Map(prev.f.map(x => [x[0], x])), lapMs = (x) => { const A = D.laps?.[x[0]]; for (let j = x[2] - 1; j >= Math.max(0, x[2] - 4); j--) if (A?.[j]?.[0] > 30000) return A[j][0]; return 0; };
  const cars = last.f.map(x => { const p = was.get(x[0]); let v = p && x[3] > p[3] ? (x[3] - p[3]) / dt0 : 0; const ms = lapMs(x); if (!(v > 25 && v < 110)) v = ms ? L / (ms / 1000) : 60; const fin = x[7] === 3 && x[1] > 0; return { row: [...x], v, v0: v, run: fin && !F.home.has(x[0]), home: fin && F.home.has(x[0]) }; });
  const gap = {}; for (const [p, x] of (s?.weekends?.[r?.id]?.sessions?.[k]?.results || []).entries()) { if (x.st !== 'FIN') continue; const g = p === 0 ? 0 : recMs(x.gap); if (g != null && g < 600000) gap[x.d] = g / 1000; }
  for (const c of cars) { if (!c.run) continue; const g = gap[idOf?.(c.row[0])]; if (g == null) continue; const due = F.t + g - last.t, left = L - c.row[3]; if (due > 0.5) { const v = left / due; if (v > c.v * 0.6 && v < c.v * 1.4) c.v = v; } }
  const tail = []; let t = last.t, after = 0;
  for (let n = 0; n < 600 && after < 6; n++) {
    t += 1; const f = [];
    for (const c of cars) { const x = c.row;
      if (c.run) { x[3] += c.v; if (x[3] >= L) { x[3] -= L; c.run = false; c.home = true; } }
      else if (c.home) { c.v = Math.max(c.v0 * 0.4, c.v * 0.9); x[3] = (x[3] + c.v) % L; } /* (the cool-down lap after the flag: easing to about 40% of race pace) */
      f.push([...x]); }
    const T = { ...last, t, f }; delete T.m; tail.push(T); if (!cars.some(c => c.run)) after++;
  }
  D.samples = [...S, ...tail]; D.meta = { ...D.meta, home: true }; return true;
}
/**
 * The recording D carried on to `until` (s), a second apart: every car that has taken the flag easing on round its
 * cool-down lap, the rest where they stopped. For the champion's cool-down lap in Broadcast mode (15 s of it at least).
 */
function recCoolOn(D, until) {
  const S = D.samples, last = S[S.length - 1], L = recLapLen(S); if (!(until > last.t + 0.5) || L < 1000) return false;
  const prev = S[Math.max(0, S.length - 4)], dt0 = Math.max(0.5, last.t - prev.t), was = new Map(prev.f.map(x => [x[0], x]));
  const cars = last.f.map(x => { const p = was.get(x[0]); let v = 0; if (x[7] === 3) { if (p) { let d = x[3] - p[3]; if (d < -L / 2) d += L; v = d / dt0; } if (!(v > 8 && v < 110)) v = 30; } return { row: [...x], v }; });
  const tail = []; for (let t = last.t + 1; t < until + 1; t += 1) { const f = []; for (const c of cars) { const x = c.row; if (c.v > 0) { c.v = Math.max(22, c.v * 0.97); x[3] = (x[3] + c.v) % L; } f.push([...x]); } const T = { ...last, t, f }; delete T.m; tail.push(T); }
  D.samples = [...S, ...tail]; return true;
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
  if (!D) { const c = career(), X = await recRealOf(s, r, k); let st = null; try { st = recSteer(c, s, r, k, X); } catch (e) { console.warn('reconstruct', e); } if (!st) return null;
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
function recBuild(st, geo, key) { const D = prRecording(st.B, st.sim, geo); D.meta.key = key; D.meta.rec = { err: st.err, seed: st.seed, gaps: st.gaps, geo3d: !!geo.from3d, ...(st.realLaps ? { real: st.realLaps } : {}) }; return D; }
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

/*
  A real race from its real laps (real-laps.js: Jolpica's lap times and places for every driver, its pit stops, and from
  2023 OpenF1's tyres and race control). Nothing is simulated: each car does each lap in the time it really did, so it's
  where it really was at the end of every lap, and passes where it really passed. What the data doesn't say is worked
  out from the lap times:
    - safety cars and VSCs before 2023: laps where the whole field slowed; a safety car if the gaps closed up behind it,
      a VSC if they held. A red flag: a lap many minutes long for everyone (the cars wait in the pit lane);
    - pit stops before 2012: an in-lap and out-lap together a pit stop's time slower than the driver's pace;
    - tyres before 2023: a stint between stops; the long ones hards, the short ones softs, two compounds in a dry race;
      intermediates or wets where the whole field was far off its dry pace.
  Only for real races (a real season's, or the real history before a career): a career's own races are the user's.
*/
/** The real race lap by lap (fetched once, then kept), or null: only a real season's race. */
async function recRealOf(s, r, k) {
  if (k !== 'R' || !isHist(s) || s.historic === 'sim' || !window.api?.real?.race) return null;
  const round = (s.calendar || []).filter(x => !x.off).findIndex(x => x.id === r.id) + 1; if (round < 1) return null;
  try { const X = await window.api.real.race(s.year, round, r.date || null); return X?.ok ? X : null; } catch { return null; }
}
const REC_TYRE = { SOFT: 16, MEDIUM: 17, HARD: 18, INTERMEDIATE: 7, WET: 8, HYPERSOFT: 16, ULTRASOFT: 16, SUPERSOFT: 16 };
function recFromReal(c, s, r, X) {
  const B0 = prBase(c, s, r), n = X.laps || B0.n; if (n < 2) return null;
  const B = { ...B0, n, fuel0: B0.fuelBurn * n + 1.5 };
  // the real race's drivers as this season's (by their three letters)
  const idOf = {}; for (const d of B.ids) { const a = s.drivers?.[d]?.abbr || d; idOf[a] = d; idOf[d] ||= d; }
  const cars = Object.entries(X.times).map(([code, T]) => ({ code, d: idOf[code], T: [...T], P: X.pos[code] || [], info: X.drivers[code] || {} })).filter(q => q.d && B.drivers[q.d] && q.T.length);
  if (cars.length < 2) return null;
  const med = (a) => { const b = a.filter(v => v > 0).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  for (const q of cars) { const m = med(q.T); for (let j = 0; j < q.T.length; j++) if (!(q.T[j] > 0)) q.T[j] = m; } // (a lap the timing missed)
  // each driver's pace: their median lap, leaving out the first and the slow ones
  for (const q of cars) { const m = med(q.T.slice(1)); q.pace = med(q.T.slice(1).filter(v => v < m * 1.05)) || m; }
  // the field's pace on each lap, against their own: a slowed field is a safety car, a VSC or a red flag
  const ratio = []; for (let j = 0; j < n; j++) { const v = cars.filter(q => q.T[j] > 0 && j < q.T.length && q.P[j] > 0 && q.P[j] <= 8).map(q => q.T[j] / q.pace); ratio[j] = v.length >= 3 ? med(v) : 1; } /* (the cars near the front: a lapped car's lap of that number was driven a lap later) */
  const flag = new Array(n + 2).fill(0); // (by lap, 1..n: 1 safety car, 2 VSC, 3 red flag)
  const fromRc = !!X.rc?.some(x => /SAFETY CAR|RED/.test(x.msg) || x.flag === 'RED');
  if (fromRc) {
    let on = 0, at = 0; const put = (a, b, k) => { for (let l = Math.max(1, a); l <= Math.min(n, b); l++) if (!flag[l] || k === 3) flag[l] = k; };
    for (const x of X.rc) { const l = x.lap || 1, m = x.msg;
      if (x.flag === 'RED' || /RED FLAG/.test(m)) { put(l, l, 3); continue; }
      if (/VIRTUAL SAFETY CAR DEPLOYED/.test(m)) { if (!on) { on = 2; at = l; } }
      else if (/VIRTUAL SAFETY CAR ENDING/.test(m)) { if (on === 2) { put(at, l, 2); on = 0; } }
      else if (/SAFETY CAR DEPLOYED/.test(m)) { if (on === 2) put(at, l - 1, 2); on = 1; at = l; }
      else if (/SAFETY CAR IN THIS LAP/.test(m)) { if (on === 1) { put(at, l, 1); on = 0; } } }
    if (on) put(at, n, on);
  } else {
    // worked out: laps at least 12% off the field's pace, in a run with one at least 25% off (or a red flag's minutes)
    const slow = ratio.map(v => v >= 1.12);
    for (let j = 0; j < n; j++) { if (!slow[j]) continue; let e = j; while (e + 1 < n && slow[e + 1]) e++;
      const peak = Math.max(...ratio.slice(j, e + 1)); if (peak >= 1.25 && j > 0) {
        if (peak >= 3) { for (let l = j; l <= e; l++) if (ratio[l] >= 3) flag[l + 1] = 3; }
        else {
          // did the gaps close up? the 2nd to the 10th car behind the leader, before and after
          const spread = (l) => { const ts = cars.filter(q => q.T.length > l).map(q => q.T.slice(0, l + 1).reduce((a, v) => a + v, 0)).sort((a, b) => a - b); return ts.length > 3 ? ts[Math.min(ts.length - 1, 9)] - ts[0] : 0; };
          const k = spread(e) < spread(Math.max(0, j - 1)) * 0.6 || peak >= 1.45 ? 1 : 2; for (let l = j; l <= e; l++) flag[l + 1] = k;
        }
      }
      j = e; }
  }
  // the stops: the real ones, else worked out (an in-lap and out-lap a stop's time slower, not with the field)
  const PLg = B.PL?.green || 21000;
  for (const q of cars) {
    let st = (X.pits?.[q.code] || []).map(p => p.lap).filter(l => l >= 1 && l < q.T.length);
    if (!X.pits || !Object.keys(X.pits).length) { st = []; for (let j = 1; j + 1 < q.T.length; j++) { if (flag[j + 1] || flag[j + 2]) continue; const lost = q.T[j] + q.T[j + 1] - 2 * q.pace; if (lost > PLg * 0.6 && lost < PLg * 3 && !st.includes(j)) { st.push(j + 1); j++; } } }
    q.stopLaps = [...new Set(st)].sort((a, b) => a - b);
  }
  // the tyres: the real stints, else worked out
  const wetLap = []; { const dryRef = med(cars.map(q => q.pace)); const fast = med(cars.map(q => Math.min(...q.T.slice(1)))); for (let l = 1; l <= n; l++) { if (flag[l]) { wetLap[l] = wetLap[l - 1] || 0; continue; } const v = med(cars.filter(q => q.T.length >= l).map(q => q.T[l - 1])); wetLap[l] = v > fast * 1.3 ? 8 : v > fast * 1.14 ? 7 : 0; } void dryRef; }
  for (const q of cars) {
    const S = X.stints?.[q.code]; const c = new Array(q.T.length + 1).fill(17);
    if (S?.length) { for (const [a, b, k] of S) for (let l = a; l <= Math.min(b || q.T.length, q.T.length); l++) c[l] = REC_TYRE[k] || 17; for (let l = 1; l <= q.T.length; l++) if (!REC_TYRE[(S.find(x => l >= x[0] && l <= (x[1] || 1e9)) || [])[2]]) c[l] = c[l - 1] || 17; }
    else {
      const cut = [0, ...q.stopLaps, q.T.length]; const st = []; for (let i = 0; i + 1 < cut.length; i++) st.push([cut[i] + 1, cut[i + 1]]);
      const kind = st.map(([a, b]) => { const w = []; for (let l = a; l <= b; l++) w.push(wetLap[l] || 0); const m = med(w.map(v => v + 1)) - 1; return m > 0 ? m : null; });
      const dry = st.map((x, i) => kind[i] == null ? i : -1).filter(i => i >= 0);
      const life = (k) => B.drivers[q.d]?.runs?.[k]?.life || { 16: 18, 17: 30, 18: 45 }[k];
      for (const i of dry) { const len = st[i][1] - st[i][0] + 1; kind[i] = i === st.length - 1 && i > 0 && len <= n * 0.15 ? 16 : [16, 17, 18].find(k => life(k) * 0.8 >= len) || 18; } /* (the softest that lasts the stint, with a little to spare; a short last one on softs) */
      if (dry.length > 1 && new Set(dry.map(i => kind[i])).size < 2) { const i = dry.reduce((a, b) => (st[b][1] - st[b][0] > st[a][1] - st[a][0] ? b : a)); kind[i] = kind[i] === 18 ? 17 : 18; }
      st.forEach(([a, b], i) => { for (let l = a; l <= b; l++) c[l] = kind[i]; });
    }
    q.c = c;
  }
  // a red flag: every car waits in the pit lane through it (a stop of those minutes), on new tyres after
  // each car's laps and stops, as the simulation keeps them
  const grid = cars.slice().sort((a, b) => (a.info.grid || 99) - (b.info.grid || 99)); const start = new Map(grid.map((q, k) => [q.d, k]));
  const fin = (q) => q.info.pos > 0 && /Finished|Lap/i.test(q.info.status || '');
  const simCars = {};
  for (const q of cars) {
    const laps = [], stops = []; let t = 0, age = 0, fuel = B.fuel0;
    for (let j = 0; j < q.T.length; j++) { const l = j + 1, ms = q.T[j]; t += ms; const ck = q.c[l] || 17;
      laps.push({ ms, t, c: ck, age, wear: Math.min(100, age * 2.4), fuel, pos: q.P[j] || 0, flag: flag[l] || 0 });
      const red = flag[l] === 3, pit = q.stopLaps.includes(l);
      if ((pit || red) && l < q.T.length) { const nx = q.c[l + 1] || ck, loss = red ? Math.max(0, ms - q.pace * 1.4) : Math.max(3000, Math.min(ms - q.pace * 0.6, ms - q.pace + PLg * 0.45));
        stops.push({ lap: l, c: nx, from: ck, work: red ? Math.round(Math.max(2400, ms - q.pace * 1.6)) : 2400, pen: 0, kind: red ? 'red' : 'stop', loss: Math.round(loss) }); age = 0; }
      else age++;
      fuel = Math.max(0, fuel - B.fuelBurn * (flag[l] ? 0.55 : 1)); }
    simCars[q.d] = { d: q.d, laps, stops, out: fin(q) ? 0 : q.T.length + 1, outAt: 0.3 + 0.4 * prRand(5, 'out', s.year, r.id, q.d), start: start.get(q.d), calls: [] };
  }
  // the order at the flag: the real one
  const order = cars.slice().sort((a, b) => (fin(b) - fin(a)) || (a.info.pos || 99) - (b.info.pos || 99) || b.T.length - a.T.length).map(q => q.d);
  const periods = []; for (let l = 1; l <= n; l++) if (flag[l] && flag[l] !== flag[l - 1]) periods.push({ kind: ['', 'sc', 'vsc', 'red'][flag[l]], from: l, to: l }); else if (flag[l]) periods[periods.length - 1].to = l;
  const wet = new Array(n + 2).fill(0); for (let l = 1; l <= n; l++) wet[l] = wetLap[l] === 8 ? 4 : wetLap[l] === 7 ? 3 : 0; wet[n + 1] = wet[n];
  // the passes: each change of place at the line between two cars running
  const passes = []; for (let j = 1; j < n; j++) for (const a of cars) { if (a.P[j] && a.P[j - 1] && a.P[j] < a.P[j - 1]) for (const b of cars) if (b !== a && b.P[j] && b.P[j - 1] && b.P[j - 1] < a.P[j - 1] && b.P[j] > a.P[j] && !a.stopLaps.includes(j) && !b.stopLaps.includes(j + 1) && !b.stopLaps.includes(j)) passes.push({ lap: j + 1, d: a.d, by: b.d }); }
  const win = simCars[order[0]]; const sim = { seed: 0, n, periods, wet, passes, order, cars: simCars, flagT: win?.laps[win.laps.length - 1]?.t || 0, real: true };
  const sc = prScenario(B); sc.grid = grid.map(q => q.d); sc.hidden = B.ids.filter(d => !simCars[d]);
  return { B, sc, seed: 0, sim, err: 0, real: order.filter(d => !simCars[d].out), dnf: order.filter(d => simCars[d].out), gaps: true, realLaps: { from: X.stints ? 'openf1' : 'jolpica', sc: fromRc ? 'race control' : 'lap times', tyres: X.stints ? 'real' : 'worked out', pits: X.pits && Object.keys(X.pits).length ? 'real' : 'worked out', periods } };
}
