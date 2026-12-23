/* Pitwall — Race times filled in: a race or sprint logged as an order only, estimated lap by lap. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  The user's ask (2026-12-23): races logged with only their order get a winner's time, gaps and lap times, made up from what's
  known; the order never changes. Each driver's race is run lap by lap: their pace from that weekend's qualifying, and how their
  race pace usually compares with it (from every race logged with times, the real seasons' too); the grid they started from
  (coming through the field costs time in traffic, quicker once in clean air); fuel, tyres and a stop or two; now and then a
  safety car bunching them up. How long the race takes comes from the races at that track with a time (every season's, the real
  ones' too). Then the totals are put in the order the race finished in, moved as little as can be. Marked estimated, as practice
  sessions filled in from qualifying are: what learns from F1 25's logs leaves it out, a race logged from the game replaces it,
  and it can be taken out again (the order as it was entered).
*/
// ms unless said: kappa, race pace per lap for each ms of qualifying gap (from the races with times, within these); rq, how much of a
// driver's usual race-against-qualifying pace counts (at most rqMax); pass, lost per place made up; pack, lost a lap behind slower cars;
// lap1, the standing start; slot, each grid place further back; fuel, each lap's fuel still on board; deg and off, each compound's
// wear a lap and pace (soft 16, medium 17, hard 18, as F1 25 numbers them); noise, a lap's spread; scP, a safety car's chance; rho, a
// race's average lap against pole where no race at the track has a time
const EST = { v: 1, kappa: [0.6, 1.2, 0.85], rq: 0.5, rqMax: 350, pass: 700, pack: 350, lap1: 2500, slot: 300, fuel: 50, deg: { 16: 80, 17: 50, 18: 35 }, off: { 16: -400, 17: 0, 18: 350 }, noise: 200, scP: 0.4, sprScP: 0.2, rho: 1.075 };
const estKeys = ['SPR', 'R'];
/** A session logged as an order only: done, with results, no laps from the game and no winner's time. */
function estNeeds(sd) { if (!sd?.done || !sd.results?.length || sd.game?.laps || sd.est) return false; const w = sd.results[0]; return w.st === 'FIN' && !(parseDur(w.gap) >= 300000); }
/** The races and sprints of the career's own seasons (not the real ones) to fill in: [{ s, r, key }]. */
function estTodo(c) { const out = []; for (const s of c?.seasons || []) { if (s.historic) continue; for (const r of activeRounds(s)) for (const key of estKeys) if (estNeeds(s.weekends[r.id]?.sessions?.[key])) out.push({ s, r, key }); } return out; }
/** The sessions filled in this way. */
function estDone(c) { return (c?.seasons || []).flatMap(s => activeRounds(s).flatMap(r => estKeys.map(k => s.weekends[r.id]?.sessions?.[k]).filter(sd => sd?.est))); }

/** Qualifying for a race (the sprint's own, where there's one): each driver's time (ms), the grid's order, pole. */
function estQuali(s, r, key) {
  const W = s.weekends[r.id]?.sessions || {}, sd = key === 'SPR' && W.SQ?.done ? W.SQ : W.Q; if (!sd?.done) return null;
  const t = {}, grid = []; for (const x of sd.results || []) { grid.push(x.d); const v = OUT.includes(x.st) ? null : parseLap(x.lap); if (v) t[x.d] = v; }
  const pole = Math.min(...Object.values(t)); return { t, grid, pole: isFinite(pole) ? pole : null };
}
/** Each driver's usual qualifying gap this season (ms): for a weekend they've no time in. */
function estUsualQ(s) {
  const g = {}; for (const r of activeRounds(s)) { const Q = estQuali(s, r, 'R'); if (!Q?.pole) continue; for (const [d, v] of Object.entries(Q.t)) if (v - Q.pole < 4000) (g[d] ||= []).push(v - Q.pole); }
  return Object.fromEntries(Object.entries(g).map(([d, v]) => [d, median(v)]));
}
/** What every race logged with times says: race pace for each ms of qualifying gap, and each driver's race pace against their qualifying. */
function estModel(c) {
  const races = [];
  for (const s of c.seasons || []) for (const r of activeRounds(s)) {
    const sd = s.weekends[r.id]?.sessions?.R; if (!sd?.done || sd.estimated || sd.est) continue; let R = null, Q = null; try { R = raceTimes(s, r); Q = qualiTimes(s, r); } catch { } if (!R || !Q) continue;
    const rp = {}, qt = {}; for (const [d, o] of Object.entries(R.drivers)) if (o.t != null) rp[d] = o.t / R.laps; for (const [d, o] of Object.entries(Q.drivers)) if (o.t != null) qt[d] = o.t;
    const b = Math.min(...Object.values(rp)), p = Math.min(...Object.values(qt)); if (!isFinite(b) || !isFinite(p)) continue;
    const row = []; for (const d in rp) if (qt[d] != null && qt[d] - p < 3000 && rp[d] - b < 4000) row.push([d, qt[d] - p, rp[d] - b]); if (row.length >= 6) races.push(row);
  }
  let sxy = 0, sxx = 0; for (const row of races) for (const [, x, y] of row) { sxy += x * y; sxx += x * x; }
  const kappa = sxx > 0 ? Math.max(EST.kappa[0], Math.min(EST.kappa[1], sxy / sxx)) : EST.kappa[2], per = {};
  for (const row of races) for (const [d, x, y] of row) (per[d] ||= []).push(y - kappa * x);
  const rq = {}; for (const [d, v] of Object.entries(per)) if (v.length >= 3) rq[d] = Math.max(-EST.rqMax, Math.min(EST.rqMax, median(v.slice(-30)) * EST.rq));
  return { kappa, rq, races: races.length, tracks: new Map(), usual: new Map() };
}
/** A track's races with a time: the average lap against pole (rho), and where its sectors split a lap. */
function estTrack(c, M, tid) {
  if (M.tracks.has(tid)) return M.tracks.get(tid); const rho = [], sec = [], poles = [], g10 = [];
  const add = (T, n, q, twice) => { const v = T / n / q; if (T > 600000 && n && q && v > 1 && v < 1.4) { rho.push(v); if (twice) rho.push(v); } };
  for (const s of c.seasons || []) for (const r of activeRounds(s)) {
    if (trackOf(r) !== tid) continue; const W = s.weekends[r.id]?.sessions || {}, R = W.R; if (R?.est) continue; const w = R?.done && R.results?.[0], T = w && w.st === 'FIN' ? parseDur(w.gap) : null, Q = estQuali(s, r, 'R');
    if (T) { add(T, R.game?.totalLaps || raceLaps(s, r.id), Q?.pole, !s.historic); const x = R.results[9], g = x?.st === 'FIN' && !+x.laps ? parseDur(x.gap) : null; if (g) g10.push(g / T); } /* (the career's own, from the game: counted twice) */ if (Q?.pole) poles.push([s.year, Q.pole]);
    for (const sd of Object.values(W)) { if (sd?.est || sec.length > 600) continue; for (const L of Object.values(sd?.game?.laps || {})) for (const l of L) if (l?.[0] > 0 && l[2] > 0 && l[3] > 0 && l[4] > 0) sec.push([l[2] / l[0], l[3] / l[0]]); }
  }
  const H = window.F1HIST; if (H) for (const [y, hs] of Object.entries(H.seasons || {})) { if ((c.seasons || []).some(s => s.historic && s.year === +y)) continue; for (const r of hs.rounds || []) if (trackOf(r) === tid && r.r?.[0] && r.q?.[0]) { add(parseDur(r.r[0][1]), r.laps, parseLap(r.q[0][1]), false); poles.push([+y, parseLap(r.q[0][1])]); const x = r.r[9], g = x?.[2] === 'FIN' && !x[3] ? parseDur(x[1]) : null; if (g) g10.push(g / parseDur(r.r[0][1])); } } /* (the real seasons the career hasn't: 2025's) */
  const q = rho.slice().sort((a, b) => a - b), dry = (y) => median(poles.filter(([py]) => py >= y - 3 && py <= y + 2).map(x => x[1]));
  const o = { rho: q.length ? q[Math.floor((q.length - 1) * 0.35)] : EST.rho, dry, g10: median(g10) || 0.009, n: rho.length, s1: median(sec.map(x => x[0])) || 0.33, s2: median(sec.map(x => x[1])) || 0.34 }; M.tracks.set(tid, o); return o;
}
/** Pool-adjacent-violators: the closest numbers to a that never go down. */
function estIso(a) { const b = []; for (const v of a) { b.push({ v, n: 1 }); while (b.length > 1 && b[b.length - 2].v > b[b.length - 1].v) { const y = b.pop(), x = b.pop(); b.push({ v: (x.v * x.n + y.v * y.n) / (x.n + y.n), n: x.n + y.n }); } } return b.flatMap(x => Array(x.n).fill(x.v)); }

/** One race (or sprint) filled in. false: it can't be (no qualifying time to go by, or a winner that didn't finish). */
function estRace(c, M, s, r, key) {
  const sd = s.weekends[r.id]?.sessions?.[key], res = sd?.results; if (!res?.length || res[0].st !== 'FIN') return false;
  const tid = trackOf(r), Tk = estTrack(c, M, tid), spr = key === 'SPR', L = spr ? sprintLaps(s, r) : raceLaps(s, r.id), Q = estQuali(s, r, key); if (!L || !Q?.pole) return false;
  const rnd = seeded(`est:${EST.v}:${s.year}:${r.id}:${key}`), gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // a wet qualifying (pole well off this track's usual, the seasons around): the race timed from a dry one, the gaps as much smaller
  if (!M.usual.has(s)) M.usual.set(s, estUsualQ(s)); const usual = M.usual.get(s), dryP = Tk.dry(s.year), wet = dryP && Q.pole > dryP * 1.05, pole = wet ? dryP : Q.pole, qs = wet ? dryP / Q.pole : 1, qg = (d) => Q.t[d] != null ? Math.min(4000, (Q.t[d] - Q.pole) * qs) : usual[d] ?? 1500;
  const grid = {}; Q.grid.forEach((d, k) => { grid[d] = k + 1; }); let gn = Q.grid.length; for (const x of res) if (!grid[x.d]) grid[x.d] = ++gn; /* (not in qualifying: from the back) */
  const base = pole * 1.03, pitL = spr ? 0 : pitLoss(c, tid).green, sc = rnd() < (spr ? EST.sprScP : EST.scP) ? { from: Math.max(2, Math.round(L * (0.15 + 0.6 * rnd()))), n: 3 + Math.floor(rnd() * 3) } : null; if (sc) sc.to = Math.min(L - 1, sc.from + sc.n - 1);
  // each driver's race, lap by lap: [{ ms, cmp, pit: 'in' | 'out' | '', sc }]
  const cars = res.map((x, k) => {
    const d = x.d, g = grid[d], f = k + 1; if (x.st === 'DNS') return { x, d, g, laps: [], seq: [], stops: [] };
    const pace = M.kappa * qg(d) + (M.rq[d] || 0), n = x.st === 'DNF' ? Math.max(1, Math.floor(L * (0.05 + 0.9 * rnd()))) : L;
    const two = !spr && rnd() < 0.3, stops = spr ? [] : two ? [Math.round(L * (0.24 + 0.14 * rnd())), Math.round(L * (0.58 + 0.14 * rnd()))] : [Math.round(L * (0.36 + 0.26 * rnd()))]; // (none in a sprint; one most of the time, else two)
    const seq = [spr ? (rnd() < 0.7 ? 16 : 17) : g <= 10 ? (rnd() < 0.55 ? 16 : 17) : (rnd() < 0.3 ? 18 : 17)]; for (let j = 0; j < stops.length; j++) { const p = seq[j]; seq.push(j === stops.length - 1 && !seq.includes(18) ? 18 : p === 16 ? 17 : p === 17 ? 18 : 17); } /* (two compounds at least: the hard at the end, where it's not been run) */
    const made = Math.max(0, g - f), pack = Math.min(L * 0.6, 2.5 * made), per = made ? EST.pass * made / Math.max(1, pack) : 0; // (coming through from further back: slower in the pack, quicker once in clean air)
    const laps = []; let st = 0, age = 0, out = false;
    for (let lap = 1; lap <= n; lap++) {
      age++; const cmp = seq[st]; let ms = base + pace + EST.off[cmp] + EST.deg[cmp] * age + EST.fuel * (L - lap) + gauss() * EST.noise, pit = '';
      if (lap === 1) ms += EST.lap1 + EST.slot * (g - 1); if (lap <= pack) ms += EST.pack + per; if (rnd() < 0.015) ms += 1000 + 3000 * rnd(); /* (a mistake) */
      if (out) { ms += pitL - 2000; pit = 'out'; out = false; } if (stops[st] === lap && lap < n) { ms += 2000; pit = 'in'; out = true; st++; age = 0; }
      laps.push({ ms, cmp, pit, sc: !!(sc && lap >= sc.from && lap <= sc.to) });
    }
    return { x, d, g, laps, seq, stops: stops.filter(v => v < n) };
  });
  // a safety car: everyone slow behind it, the field bunched up when it goes in
  if (sc) { const run = cars.filter(o => o.laps.length > sc.to), cum = (o, upto) => o.laps.slice(0, upto).reduce((a, l) => a + l.ms, 0), at = run.map(o => [o, cum(o, sc.from - 1)]).sort((a, b) => a[1] - b[1]), lead = at[0]?.[1] ?? 0;
    at.forEach(([o, c0], k) => { const end = lead + sc.n * base * 1.45 + k * 900; for (let j = sc.from - 1; j < sc.to; j++) o.laps[j].ms = Math.max(base * 1.2, (end - c0) / sc.n); });
    for (const o of cars) if (o.laps.length <= sc.to) for (let j = sc.from - 1; j < o.laps.length; j++) o.laps[j].ms = base * 1.45; }
  // the order it finished in: the totals as little moved as can be (closest never-going-down ones, any level ones spread a little), the difference spread over each one's racing laps
  const fin = cars.filter(o => o.x.st === 'FIN'), tot = fin.map(o => o.laps.reduce((a, l) => a + l.ms, 0)), iso = estIso(tot), want = iso.slice();
  for (let k = 0; k < want.length;) { let j = k; while (j + 1 < want.length && Math.abs(want[j + 1] - want[k]) < 1e-6) j++; const step = [0]; for (let q = k + 1; q <= j; q++) step.push(step.at(-1) + 250 + 1150 * rnd() ** 1.5); const mid = step.at(-1) / 2; for (let q = k; q <= j; q++) want[q] = iso[k] + step[q - k] - mid; k = j + 1; } /* (a train: each its own gap to the car ahead) */
  for (let k = 1; k < want.length; k++) want[k] = Math.max(want[k], want[k - 1] + 100 + 300 * rnd());
  { const ours = want.length > 9 ? want[9] - want[0] : 0, typ = Tk.g10 * want[0]; if (ours > 0) { const f = Math.max(0.8, Math.min(2.2, Math.sqrt(typ / ours))); for (let k = 1; k < want.length; k++) want[k] = want[0] + (want[k] - want[0]) * f; } } /* (spread out about as a race here usually is: tenth's gap to the winner, half way there) */
  const clean = (o) => o.laps.map((l, j) => j > 0 && !l.pit && !l.sc ? j : -1).filter(j => j >= 0);
  fin.forEach((o, k) => { const J = clean(o), dl = (want[k] - tot[k]) / Math.max(1, J.length); for (const j of J) o.laps[j].ms += dl; });
  // how long it takes: towards how long the races at this track usually do (a sprint, without its stop), a little at most: wet races and safety cars aren't every lap slower
  const W = L * pole * Tk.rho * (spr ? 0.985 : 1), k0 = Math.max(0.98, Math.min(1.025, W / want[0])); for (const o of cars) for (const l of o.laps) l.ms *= k0;
  // a driver's own fastest lap, where it was logged: kept, the rest of their race keeping its total
  for (const o of cars) { const e = parseLap(o.x.lap), J = clean(o); if (!e || J.length < 2) continue; const j = J.reduce((a, b) => o.laps[b].ms < o.laps[a].ms ? b : a), dl = e - o.laps[j].ms; o.laps[j].ms = e; for (const q of J) if (q !== j) o.laps[q].ms -= dl / (J.length - 1); }
  // lapped: the laps it hadn't finished when the winner took the flag
  const cumOf = (o) => { let a = 0; return o.laps.map(l => (a += l.ms)); }, Wt = cumOf(fin[0]).at(-1), out = res.map(x => ({ ...x }));
  fin.forEach((o, k) => { const C = cumOf(o), done = C.filter(t => t <= Wt + 1e-6).length, down = k ? Math.max(0, L - 1 - done) : 0; if (down) o.laps.length = L - down; const y = out[res.indexOf(o.x)];
    y.gap = k ? down ? '' : fmtDur(C.at(-1) - Wt, true) : fmtDur(Wt); y.laps = down || ''; });
  const best = (o) => { const J = clean(o); return J.length ? Math.min(...J.map(j => o.laps[j].ms)) : o.laps.length ? Math.min(...o.laps.map(l => l.ms)) : null; };
  for (const o of cars) { const y = out[res.indexOf(o.x)]; if (!parseLap(y.lap)) { const b = best(o); y.lap = b ? fmtLap(b) : ''; } }
  const flo = cars.filter(o => o.laps.length).sort((a, b) => parseLap(out[res.indexOf(a.x)].lap) - parseLap(out[res.indexOf(b.x)].lap))[0];
  // as F1 25 logs a race: lap times with their sectors, stints, stops, the grid, laps run, the safety car
  const sp = (ms) => { const a = Math.round(ms * Tk.s1), b = Math.round(ms * Tk.s2); return [a, b, Math.round(ms) - a - b]; }, G = { est: true, totalLaps: L, laps: {}, stints: {}, pits: {}, grid: {}, finished: {}, penalties: [], incidents: [], safety: { sc: sc ? 1 : 0, vsc: 0, red: 0, ...(sc ? { periods: [{ from: sc.from, to: sc.to, kind: 'sc' }] } : {}) } };
  for (const o of cars) { G.grid[o.d] = o.g; G.finished[o.d] = o.laps.length; if (!o.laps.length) continue; G.laps[o.d] = o.laps.map(l => [Math.round(l.ms), 1, ...sp(l.ms), 15]); G.pits[o.d] = o.stops.length; G.stints[o.d] = o.seq.slice(0, o.stops.length + 1).map((cmp, j) => [cmp, j < o.stops.length ? o.stops[j] : o.laps.length]); }
  sd.est = { v: EST.v, at: new Date().toISOString(), results: res.map(x => ({ ...x })), fl: sd.fl ?? null }; sd.results = out; sd.fl = sd.fl || flo?.d || null; sd.game = G; sd.estimated = true;
  return true;
}
/** Every race and sprint logged as an order only, filled in. { done, skipped }. */
function estFill(c) { const M = estModel(c); let done = 0, skipped = 0; for (const { s, r, key } of estTodo(c)) { let ok = false; try { ok = estRace(c, M, s, r, key); } catch (e) { console.warn('estimate', s.year, r.id, key, e); } if (ok) done++; else skipped++; } return { done, skipped, kappa: M.kappa, races: M.races }; }
/** The estimated times taken out again: each session back to its order as entered. */
function estUndo(c) { let n = 0; for (const s of c?.seasons || []) for (const r of activeRounds(s)) for (const key of estKeys) { const sd = s.weekends[r.id]?.sessions?.[key]; if (!sd?.est) continue; sd.results = sd.est.results; sd.fl = sd.est.fl; if (sd.game?.est) delete sd.game; delete sd.estimated; delete sd.est; n++; } return n; }
