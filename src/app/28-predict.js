/*
  Race Prediction: the coming race, simulated lap by lap and played in the 3D replay as if it had
  been recorded. Available once a practice session is logged, until the race is.

  The race model. Each car has its own pace on each dry compound (the grid's long runs from practice, its own where it
  ran them, and its gap to the field from the race forecast), and each lap is built from that:
    pace on the compound + fall-off with the tyre's age (+ a drop once it's past its life) + fuel (FUEL_MS a kg)
    + weather (slicks on a wet track, wet tyres on a dry one) + the push / save mode + the user's change + a little luck.
  Then the cars are put in order, and a car that's quicker than the one ahead has to get past it: as likely as the track's
  overtaking difficulty allows (as the strategy advice's race does), or it sits behind. Through the pits there's no fight.
  A stop adds the track's pit loss (less under a safety car or VSC), a slow stop or a wing change more. Under a safety
  car the field closes up and nobody passes; under a VSC everyone slows by the same share.

  Every random thing (a pass, a slow stop, a retirement, a random safety car) is drawn from the run's number and what it's
  about (which car, which lap), not from one stream: change one thing and run again, and everything that doesn't depend on
  it plays out the same.

  The scenario: what the user changed from the forecast. { grid: [ids], plan: { d: { seq, lens } }, pace: { d: ms },
  mode: { d: 'push'|'save' }, weather: [{ from, to, w }], ev: [{ lap, kind, d?, ... }], random } with ev kinds:
  pit (c), wing, pen (s: 5|10|'dt'), retire, sc (len), vsc (len), red, mode (v), pace (v).
*/
const PR_STEP = 1; // s between the samples of a simulated race
const PR_BRAKE = 15; // m a car takes to brake into its pit box (and to pull away from it)
const PR_HOLD = 4; // s on the grid before the lights go out
const PR_SC_SLOW = 1.42, PR_VSC_SLOW = 1.32; // a lap behind the safety car, and under a VSC, against a racing lap
const PR_NOISE = 140; // ms: a lap's spread
const PR_START = 1600, PR_SLOT = 170; // ms: the first lap from a standing start, and per grid place behind
const PR_SLOW_STOP = 0.06, PR_RETIRE = 0.0009; // the chance of a slow stop; of a car retiring on a lap (random events on)
const PR_WET = { 0: 0, 1: 0, 2: 0, 3: 0.45, 4: 0.8, 5: 1 }; // how wet the track gets in each weather
const PR_COMP = { 16: 'S', 17: 'M', 18: 'H', 7: 'I', 8: 'W' };
const PR_WEATHER = ['Clear', 'Light cloud', 'Overcast', 'Light rain', 'Heavy rain', 'Storm'];

/** A number from 0 to 1 that's always the same for the same run and the same things. */
function prRand(seed, ...k) {
  let a = 2166136261 ^ seed; for (const ch of k.join(':')) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  a = Math.imul(a ^ a >>> 15, 2246822507); a = Math.imul(a ^ a >>> 13, 3266489909); return ((a ^ a >>> 16) >>> 0) / 4294967296;
}
const prGauss = (seed, ...k) => { const u = Math.max(1e-9, prRand(seed, ...k, 'a')), v = prRand(seed, ...k, 'b'); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

/** Whether the prediction is there: a practice session logged, the race not yet. */
function prAvail(s, r) {
  if (!s || !r || isHist(s)) return false; const w = s.weekends?.[r.id]; if (!w || w.sessions?.R?.done) return false;
  return sessionsFor(s, r).some(k => /^FP/.test(k) && w.sessions?.[k]?.done);
}

/**
 * What doesn't change with the scenario: the laps, each driver's pace on each compound and their best plan, the grid,
 * fuel, pit loss, overtaking, the game's weather forecast. Cached per weekend (and what it's built from).
 */
const _prBase = new Map();
function prBase(c, s, r) {
  const w = s.weekends[r.id]; const key = `${s.index}:${r.id}:${Object.entries(w?.sessions || {}).map(([k, v]) => k + (v?.done ? 1 : 0)).join()}:${c.pitLoss?.[trackOf(r)]?.green || ''}`;
  if (_prBase.has(key)) return _prBase.get(key);
  const n = raceLaps(s, r.id), tid = trackOf(r); const ids = gridIds(s);
  let G = {}; try { G = strategyRuns(s, r).grid || {}; } catch { G = {}; }
  G = prFillComps(G, ids, s, r);
  const F = (() => { try { return raceForecast(s, r); } catch { return null; } })();
  const off = Object.fromEntries((F?.order || []).map(x => [x.d, Math.max(-3000, Math.min(3000, x.off))]));
  const PL = pitLoss(c, tid); const fb = (() => { try { return fuelBurn(s, r, PLAYER)?.kg; } catch { return null; } })() || 1.55;
  const q = w?.sessions?.Q; let grid, gridFrom;
  if (q?.done && q.results?.length) { grid = q.results.map(x => x.d).filter(d => ids.includes(d)); gridFrom = 'qualifying'; }
  else { try { grid = qualiForecast(c, s, r).map(x => x.d).filter(d => ids.includes(d)); } catch { grid = []; } gridFrom = 'forecast'; }
  for (const d of ids) if (!grid.includes(d)) grid.push(d);
  const drivers = {};
  for (const d of ids) {
    let own = {}; try { own = practiceRuns(s, r, d) || {}; } catch { own = {}; }
    const runs = {}; for (const k of Object.keys(G)) { const o = own[k], g = G[k]; const okDeg = o?.deg > DEG_ZERO && o.deg < g.deg * 2.5 && o.deg > g.deg * 0.4; runs[k] = { base: g.base + (off[d] ?? 0), deg: okDeg ? o.deg : g.deg, wear: (okDeg && o.wear) || g.wear, life: (okDeg && o.life) || g.life }; }
    let plan = null; try { plan = optimalStrategies(runs, n, { loss: PL.green })[0] || null; } catch { plan = null; }
    if (!plan) { const ks = Object.keys(runs).map(Number); plan = { seq: ks.length > 1 ? [ks[1], ks[0]] : [ks[0], ks[0]], lens: [Math.round(n / 2), n - Math.round(n / 2)] }; }
    drivers[d] = { runs, plan: { seq: plan.seq.map(Number), lens: [...plan.lens] }, off: off[d] ?? 0, est: !(d in off) };
  }
  const pass = overtakeOf(c, tid).p; const B = { key, s, r, n, tid, ids, grid, gridFrom, G, drivers, PL, fuelBurn: fb, fuel0: fb * n + 1.5, pass, lapMs: (G[17] || G[Object.keys(G)[0]])?.base || 90000, fc: null, rates: prRates(c, tid) };
  _prBase.set(key, B); if (_prBase.size > 6) _prBase.delete(_prBase.keys().next().value); return B;
}
/** Compounds nobody ran long on in practice, from the ones they did (a soft a little quicker and shorter-lived, a hard the other way). */
function prFillComps(G, ids, s, r) {
  const out = { ...G }; const have = Object.keys(out).map(Number);
  if (!have.length) { // no long runs at all: from the ideal laps, or a lap of 90 s
    let ideal = 90000; try { const v = Object.values(idealLaps(s, r)).map(o => o.ideal).filter(Boolean).sort((a, b) => a - b); if (v.length) ideal = v[Math.floor(v.length / 2)] + 2500; } catch { /* (none) */ }
    out[17] = { base: ideal, deg: 60, wear: 2.2, life: 30 };
  }
  const ref = out[17] || out[16] || out[18]; const k = out[17] ? 17 : out[16] ? 16 : 18;
  const like = { 16: { base: -550, deg: 1.7, life: 0.6 }, 17: { base: 0, deg: 1, life: 1 }, 18: { base: 450, deg: 0.6, life: 1.5 } };
  for (const c of DRY) if (!out[c]) { const a = like[c], b = like[k]; out[c] = { base: ref.base + a.base - b.base, deg: Math.max(10, ref.deg * a.deg / b.deg), wear: ref.wear ? ref.wear * a.deg / b.deg : null, life: Math.round((ref.life || 30) * a.life / b.life), guess: true }; }
  return out;
}
/** How often this track has had a safety car and a VSC in the races logged here (or an average track's). */
function prRates(c, tid) {
  let n = 0, sc = 0, vsc = 0;
  for (const s of c.seasons) for (const r of s.calendar || []) { if (trackOf(r) !== tid) continue; const g = s.weekends?.[r.id]?.sessions?.R?.game; if (!g?.safety) continue; n++; if (g.safety.sc) sc++; if (g.safety.vsc) vsc++; }
  const base = { mon: [0.55, 0.3], sgp: [0.75, 0.35], aze: [0.7, 0.4], jed: [0.65, 0.4], can: [0.6, 0.3], mel: [0.55, 0.35], aus: [0.55, 0.35] }[tid] || [0.4, 0.3];
  return { sc: (sc + base[0] * 3) / (n + 3), vsc: (vsc + base[1] * 3) / (n + 3), races: n };
}
/**
 * The game's weather forecast for the race, from the weekend's latest practice recording: [{ lap, w, rain, track }] (or null).
 * The forecast is in minutes from the start; a lap is about lapMs.
 */
async function prForecast(B) {
  if (B.fc !== null) return B.fc; B.fc = [];
  const w = B.s.weekends[B.r.id]; const keys = sessionsFor(B.s, B.r).filter(k => w?.sessions?.[k]?.game?.key).reverse();
  for (const k of keys) {
    let D = null; try { D = await replayApi().load(w.sessions[k].game.key); } catch { D = null; }
    const W = D?.samples?.map(x => x.w).filter(Boolean).pop(); if (!W?.forecast?.length) continue;
    const want = B.r.sprint ? 16 : 15; let fc = W.forecast.filter(f => f.session === want); if (!fc.length) fc = W.forecast.filter(f => f.session >= 10);
    if (!fc.length) continue; const lapMin = B.lapMs / 60000; B.fc = fc.sort((a, b) => a.at - b.at).map(f => ({ lap: Math.max(1, Math.round(f.at / lapMin) + 1), w: f.w, rain: f.rain, track: f.track, air: f.air })); break;
  }
  return B.fc;
}
/** The weather on each lap, 1..n: the forecast, with the user's changes over it. */
function prWeatherLaps(B, sc) {
  const out = new Array(B.n + 2).fill(0); const fc = B.fc || [];
  for (let l = 1; l <= B.n + 1; l++) { let v = fc.length ? fc[0].w : 0; for (const f of fc) if (f.lap <= l) v = f.w; out[l] = v; }
  for (const x of sc.weather || []) for (let l = Math.max(1, x.from); l <= Math.min(B.n + 1, x.to); l++) out[l] = x.w;
  return out;
}

/** A new scenario: as the forecast has it. */
const prScenario = (B) => ({ grid: [...B.grid], plan: {}, pace: {}, mode: {}, weather: [], ev: [], random: true, dyn: false, rndStart: false, hidden: [] });
/** A driver's plan in this scenario (theirs, or what the user set). */
/** A driver's plan: the one set for them, else their best. With random starting tyres (and a run's seed), the same best
 *  plan starting on one of its dry tyres picked at random for that run, so the plans table, the grid and the race agree. */
function prPlanOf(B, sc, d, seed = 0) {
  const P = sc.plan[d] || B.drivers[d].plan; if (!sc.rndStart || sc.plan[d] || !seed) return P;
  const opts = [...new Set(P.seq.filter(c => DRY.includes(c)))]; if (opts.length < 2) return P; const c0 = opts[Math.floor(prRand(seed, 'start', d) * opts.length)], j = P.seq.indexOf(c0);
  return j > 0 ? { ...P, seq: [P.seq[j], ...P.seq.filter((_, i) => i !== j)], lens: [P.lens[j], ...P.lens.filter((_, i) => i !== j)] } : P;
}

/**
 * One race: every car's laps. { laps: { d: [{ ms, t (crossed the line), c, age, wear, fuel, pos, pit?, stop? }] },
 * stops: { d: [{ lap, c, work, kind, pen }] }, out: { d: lap }, sc: [{ kind, from, to }], order: [d] (the finish), passes }
 */
function prRun(B, sc, seed, fix = null) {
  // (fix: { seed, upto }: the laps before upto as they went in that run, the rest with this run's luck)
  // (sc.from: { l0, cars: { d: { laps, stops, c, age, fuel, out, outAt, ends } } }: a race carried on from where a recording stops, each car's laps up to there as they really went; reconstruct.js)
  let cur = 0; const sd = () => fix && cur < fix.upto ? fix.seed : seed; const n = B.n, R = (...k) => prRand(sd(), ...k), N = (...k) => prGauss(sd(), ...k);
  const wl = prWeatherLaps(B, sc); const ev = [...(sc.ev || [])];
  // random safety cars and VSCs (and retirements) for this run, where they're on
  if (sc.random) {
    const pS = 1 - Math.pow(1 - B.rates.sc, 1 / n), pV = 1 - Math.pow(1 - B.rates.vsc, 1 / n); let busy = 0;
    for (let l = 2; l < n - 2; l++) { cur = l; if (l <= busy) continue; if (R('sc', l) < pS) { const len = 3 + Math.floor(R('scl', l) * 3); ev.push({ lap: l, kind: 'sc', len, rnd: true }); busy = l + len + 3; } else if (R('vsc', l) < pV) { const len = 1 + Math.floor(R('vscl', l) * 2); ev.push({ lap: l, kind: 'vsc', len, rnd: true }); busy = l + len + 2; } }
    for (const d of sc.grid) for (let l = 1; l <= n; l++) if ((cur = l) && R('dnf', d, l) < PR_RETIRE * (l === 1 ? 4 : 1)) { ev.push({ lap: l, kind: 'retire', d, rnd: true }); break; }
  }
  // safety car laps (a retirement on track brings one out about half the time, when random events are on)
  const flag = new Array(n + 2).fill(0); const periods = [];
  const putFlag = (from, len, k) => { for (let l = from; l < from + len && l <= n; l++) if (!flag[l] || k === 1) flag[l] = k; };
  for (const e of ev) { cur = e.lap; if (e.kind === 'sc') putFlag(e.lap, e.len || 4, 1); else if (e.kind === 'vsc') putFlag(e.lap, e.len || 2, 2); else if (e.kind === 'red') putFlag(e.lap, 1, 3); else if (e.kind === 'retire' && e.rnd && R('dnfsc', e.d) < 0.5) putFlag(e.lap + 1, R('dnfk', e.d) < 0.5 ? 2 : 3 + Math.floor(R('dnfl', e.d) * 2), R('dnfk', e.d) < 0.5 ? 2 : 1); }
  for (let l = 1; l <= n; l++) if (flag[l] && flag[l] !== flag[l - 1]) periods.push({ kind: ['', 'sc', 'vsc', 'red'][flag[l]], from: l, to: l }); else if (flag[l]) periods[periods.length - 1].to = l;
  const evAt = (l, d) => ev.filter(e => e.lap === l && (e.d == null || e.d === d));
  // each car's state
  const cars = sc.grid.filter(d => B.drivers[d]).map((d, k) => {
    const P = prPlanOf(B, sc, d, seed);
    const ends = []; let a = 0; for (let j = 0; j < P.lens.length - 1; j++) { a += P.lens[j]; ends.push({ lap: a, c: P.seq[j + 1] }); }
    // a plan the user hasn't set: each stop a lap or two either way, as teams spread out (the same for this driver in every run)
    if (!sc.plan[d]) { let prev = 0; for (const [j, e] of ends.entries()) { const u = prRand(7, 'jit', d, j); let w = 0, dk = 0; for (const [k, p] of RIVAL_JITTER) { w += p; if (u < w) { dk = k; break; } } e.lap = Math.max(prev + 2, Math.min(n - 2, e.lap + dk)); prev = e.lap; } }
    // kn: the stop laps the others know of (its fastest plan, then, once it's stopped, what it has left)
    const x = { d, k, runs: B.drivers[d].runs, c: P.seq[0], age: 0, fuel: B.fuel0, t: k * PR_SLOT, out: 0, laps: [], stops: [], ends, kn: ends.map(e => e.lap), calls: [], pace: sc.pace[d] || 0, mode: sc.mode[d] || '', fw: 0, pen: 0, failed: new Map() };
    const F0 = sc.from?.cars?.[d]; if (F0) { Object.assign(x, { c: F0.c, age: F0.age, fuel: F0.fuel, laps: F0.laps.map(q => ({ ...q })), stops: F0.stops.map(q => ({ ...q })), done: F0.laps.length, out: F0.out || 0, outAt: F0.outAt, ends: F0.ends.map(e => ({ ...e })) }); if (x.laps.length) x.t = x.laps[x.laps.length - 1].t; x.kn = x.ends.map(e => e.lap); } /* (its laps so far as they went; the race goes on from there) */
    return x;
  });
  let order = cars.map((_, k) => k); if (sc.from) { const l0 = sc.from.l0, tAt = (x) => x.laps[l0 - 1]?.t ?? Infinity; order.sort((a, b) => (cars[a].out ? 1 : 0) - (cars[b].out ? 1 : 0) || tAt(cars[a]) - tAt(cars[b])); } /* (as they ran when it was carried on) */ let wet = PR_WET[wl[1]] ?? 0; const passes = [];
  const lifeOf = (x, c) => x.runs[c]?.life || 30, wearOf = (x, c) => x.runs[c]?.wear ?? (WEAR_LIMIT / lifeOf(x, c));
  const baseOf = (x, c) => x.runs[c] ? x.runs[c].base : (x.runs[17] || Object.values(x.runs)[0]).base + (c === 7 ? 6000 : 9000);
  const degOf = (x, c) => x.runs[c]?.deg ?? 40;
  const tyreMs = (y, c, age) => { const past = Math.max(0, age - lifeOf(y, c)); return baseOf(y, c) + degOf(y, c) * age + past * past * 45 + degOf(y, c) * past * 3; }; // (a lap on these tyres, for the strategy calls)
  /*
    Reactive strategy (sc.dyn): nobody knows another's plan but its fastest one, until that car stops; from then on, its
    plan as it stands. Each lap, before the stop, a driver can: undercut the car ahead (stop now, when the fresher
    tyres make up the gap before that car's known stop, and it won't come out stuck in traffic); stop first to keep
    the car behind from undercutting them; and, when a car close behind stopped early last lap, cover it (stop now, if
    that keeps them ahead), try the overcut (stay out longer, when their tyres are still as quick), or let it go.
  */
  const dynCall = (x, k, T0, run, fl0) => {
    if (!sc.dyn || fl0 || flag[cur - 1] || cur < 3 || n - cur < 4 || !DRY.includes(x.c) || wet > 0.15 || x.forcePit !== undefined) return null;
    const l = cur, nx = x.ends[0]; if (!nx || nx.lap <= l || !DRY.includes(nx.c)) return null;
    const fits = ((x.ends[1]?.lap ?? n) - l) <= lifeOf(x, nx.c) * 1.12; // (the new tyres would last to the next stop)
    const j = run.indexOf(k), A = j > 0 ? cars[run[j - 1]] : null, Bk = j >= 0 && j < run.length - 1 ? cars[run[j + 1]] : null;
    const knNext = (y) => y.kn.find(v => v >= l);
    // a car close behind that stopped early last lap
    for (const y of cars) {
      const st = y.stops[y.stops.length - 1]; if (y === x || y.out || !st || st.lap !== l - 1 || st.dtOnly || !st.early) continue;
      const pre = T0[y.k] - st.loss - T0[x.k]; if (pre <= 0 || pre > 3500) continue;
      const d = tyreMs(x, x.c, x.age) - tyreMs(y, y.c, 0), margin = pre - d;
      if (fits && margin > -800 && R('cover', x.d, l) < (margin > 200 ? 0.9 : 0.6)) return { kind: 'cover', vs: y.d };
      if (d < 300 && x.age + 2 < lifeOf(x, x.c) && R('oc', x.d, l) < 0.7) { nx.lap = Math.min(n - 2, nx.lap + 2); x.calls.push({ lap: l, kind: 'overcut', vs: y.d }); return null; }
      return null;
    }
    if (!fits) return null;
    // undercut the car ahead
    if (A && !A.out) {
      const kA = knNext(A), gA = T0[x.k] - T0[A.k];
      if (kA && kA - l >= 1 && kA - l <= 3 && nx.lap - l <= 5) {
        let gain = 0; for (let i = 1; i <= kA - l; i++) gain += tyreMs(A, A.c, A.age + i) - tyreMs(x, nx.c, i - 1);
        const traffic = cars.some(z => z !== A && z !== x && !z.out && T0[z.k] - T0[x.k] > B.PL.green - 1500 && T0[z.k] - T0[x.k] < B.PL.green + 300 && (knNext(z) ?? n) > l + 2);
        if (gA + 300 < gain && (!traffic || B.pass > 0.3) && R('uc', x.d, l) < 0.75) return { kind: 'undercut', vs: A.d };
      }
    }
    // stop first, so the car behind can't undercut
    if (Bk && !Bk.out && nx.lap - l >= 1 && nx.lap - l <= 2) {
      const kB = knNext(Bk), gB = T0[Bk.k] - T0[x.k]; let gain = 0; for (let i = 1; i <= nx.lap - l; i++) gain += tyreMs(x, x.c, x.age + i) - tyreMs(Bk, nx.c, i - 1);
      if (kB && kB <= nx.lap + 2 && gB < gain && R('def', x.d, l) < 0.5) return { kind: 'defend', vs: Bk.d };
    }
    return null;
  };
  for (let l = sc.from ? sc.from.l0 + 1 : 1; l <= n; l++) {
    cur = l; const fl = flag[l]; const target = PR_WET[wl[l]] ?? 0; wet = target > wet ? wet + (target - wet) * 0.35 : Math.max(target, wet - 0.07);
    const leaderT = Math.min(...order.filter(k => !cars[k].out).map(k => cars[k].t)); const boxBusy = new Set(); // (teams with a car stopping this lap)
    const T0 = cars.map(y => y.t), run0 = order.filter(k => !cars[k].out); // (where everyone was at the start of the lap, for the strategy calls)
    for (const k of order) {
      const x = cars[k]; if (x.out) continue; if (l <= (x.done || 0)) { const q = x.laps[l - 1]; x.t = q.t; x.lapMs = q.ms; x.stop = null; x.fixed = true; continue; } x.fixed = false; /* (a lap it really drove: as it went) */
      for (const e of evAt(l, x.d)) { if (e.kind === 'mode') x.mode = e.v || ''; if (e.kind === 'pace') x.pace = e.v || 0; if (e.kind === 'retire') { x.out = l; x.outAt = R('dnfp', x.d); } if (e.kind === 'pen') x.pen += e.s === 'dt' ? 0 : (e.s || 5) * 1000; if (e.kind === 'pen' && e.s === 'dt') x.dt = true; if (e.kind === 'wing') x.fw = 1; if (e.kind === 'pit') x.forcePit = e.c || null; }
      if (x.out) continue;
      // the lap on its own
      const push = x.mode === 'push' ? -180 : x.mode === 'save' ? 220 : 0, wearK = x.mode === 'push' ? 1.3 : x.mode === 'save' ? 0.8 : 1;
      const life = lifeOf(x, x.c) / wearK, past = Math.max(0, x.age - life);
      let ms = baseOf(x, x.c) + degOf(x, x.c) * wearK * x.age + past * past * 45 + degOf(x, x.c) * past * 3 + x.fuel * FUEL_MS + push + x.pace + N('lap', x.d, l) * PR_NOISE;
      const dry = DRY.includes(x.c); ms += dry ? wet * wet * 26000 : x.c === 7 ? 900 + Math.abs(wet - 0.45) * 7000 : 2600 + Math.max(0, 0.85 - wet) * 9000;
      if (x.fw) ms += 1500; // (a broken front wing until it's changed)
      if (l === 1) ms += PR_START;
      if (fl === 1 || fl === 3) ms = Math.max(ms, B.lapMs * PR_SC_SLOW); else if (fl === 2) ms = Math.max(ms, (ms - (l === 1 ? PR_START : 0)) * PR_VSC_SLOW);
      // a stop at the end of this lap
      let stop = null; const plan = x.ends.find(e => e.lap === l);
      const bestWet = wet > 0.75 ? 8 : wet > 0.3 ? 7 : null, onWrong = bestWet ? (dry || (bestWet === 8 && x.c === 7 && wet > 0.9)) : !dry && wet < 0.2;
      const left = n - l; const scWin = (fl === 1 || fl === 2) && x.ends.some(e => e.lap > l && e.lap - l <= 12) && x.age >= lifeOf(x, x.c) * 0.35 && R('scpit', x.d, l) < 0.8;
      const wetCall = onWrong && left > 1 && R('wetcall', x.d, l) < 0.65;
      const call = !plan && !scWin && !wetCall ? dynCall(x, k, T0, run0, fl) : null;
      let want = x.forcePit !== undefined || plan || x.fw || scWin || wetCall || !!call;
      // one car a team a lap: the one ahead on the road stops first and the other comes in a lap later; a double stack
      // only for wet tyres, or sometimes behind a safety car (a stop the user called is always made)
      const team = teamOf(B.s, x.d)?.id || x.d;
      if (want && boxBusy.has(team) && x.forcePit === undefined && !wetCall && !((fl === 1 || fl === 3) && R('stack', x.d, l) < 0.5)) { if (plan && l < n - 1) plan.lap = l + 1; want = false; }
      if (!want && x.dt && left >= 1) { // a drive-through on its own: through the pit lane without stopping
        const loss = B.PL.green - 2400; stop = { lap: l, c: x.c, from: x.c, work: 0, pen: 0, kind: 'dt', dtOnly: true, loss }; ms += loss; x.dt = false; x.stops.push(stop);
      } else if (want) {
        let c2 = x.forcePit || plan?.c || x.ends.find(e => e.lap > l)?.c || x.c;
        if (bestWet && (wetCall || DRY.includes(c2))) c2 = bestWet; else if (!bestWet && !DRY.includes(c2)) c2 = left > lifeOf(x, 17) ? 18 : left > lifeOf(x, 16) ? 17 : 16; // (a drying track: back to slicks)
        if (left >= 1 || x.forcePit !== undefined) {
          const loss = fl === 1 || fl === 3 ? B.PL.sc : fl === 2 ? B.PL.vsc : B.PL.green; const slow = sc.random && R('slow', x.d, l) < PR_SLOW_STOP ? 2000 + R('slowk', x.d, l) * 4500 : 0;
          const work = 2300 + R('work', x.d, l) * 700 + slow + (x.fw ? 7000 : 0); const kind = x.fw ? 'wing' : slow > 1300 ? 'slow' : work > 2600 ? 'stop2' : 'stop';
          stop = { lap: l, c: c2, from: x.c, work: Math.round(work + x.pen), pen: x.pen, kind, loss: Math.round(loss + work - 2400 + x.pen) };
          const known = x.kn.find(v => v >= l); stop.early = known != null && l < known; if (call) { stop.call = call.kind; x.calls.push({ lap: l, ...call }); }
          ms += stop.loss; x.pen = 0; x.stops.push(stop); x.fw = 0; boxBusy.add(team);
          // the plan from here: the stops it had left after this one (a stop it made early, under a safety car or for rain, moves the next ones on)
          const nxt = x.ends.filter(e => e.lap > l); if (plan) x.ends = nxt; else if (scWin) x.ends = nxt.slice(1); else if (wetCall || !DRY.includes(c2)) x.ends = nxt.filter(e => DRY.includes(e.c) === DRY.includes(c2)); else x.ends = left <= lifeOf(x, c2) * 1.1 ? [] : nxt.slice(1); // (an early stop: the next one brought forward, or all of them if these tyres last to the flag)
        }
        x.forcePit = undefined; x.kn = x.ends.map(e => e.lap); // (the others see the plan it has left)
      }
      x.t += ms; x.lapMs = ms; x.stop = stop;
    }
    // the order at the line, and who gets past whom (none behind a safety car, a VSC, or through the pits)
    const run = order.filter(k => !cars[k].out); const outs = order.filter(k => cars[k].out);
    const before = new Map(run.map((k, j) => [k, j]));
    run.sort((a, b) => before.get(a) - before.get(b));
    for (let a = 1; a < run.length; a++) {
      let j = a;
      while (j > 0) {
        const X = cars[run[j]], Y = cars[run[j - 1]]; if (X.t >= Y.t) break;
        if (X.stop || Y.stop || X.fixed || Y.fixed) { [run[j], run[j - 1]] = [run[j - 1], run[j]]; j--; continue; }
        if (fl) { X.t = Y.t + 250; break; }
        const key = `${Y.d}:${X.stops.length}:${Y.stops.length}`, at = X.failed.get(key), go = at == null || l - at >= RETRY_LAPS;
        const pe = 1 - Math.pow(1 - B.pass, Math.max(0.4, Math.min(3, (Y.lapMs - X.lapMs) / 500)));
        if (go && R('pass', X.d, Y.d, l) < pe) { X.t += passCost(B.pass) * 0.5; [run[j], run[j - 1]] = [run[j - 1], run[j]]; Y.t = Math.max(Y.t, X.t + PASS_GAIN); passes.push({ lap: l, d: X.d, by: Y.d }); j--; }
        else { if (go) X.failed.set(key, l); X.t = Y.t + STUCK_GAP; break; }
      }
    }
    // behind the safety car: the field closes up over its first lap; at a red flag, new tyres for everyone and a standing restart
    if (fl === 1 && flag[l - 1] !== 1) for (let j = 1; j < run.length; j++) cars[run[j]].t = Math.max(cars[run[j - 1]].t + 600 + R('bunch', l, j) * 500, Math.min(cars[run[j]].t, cars[run[j - 1]].t + 600 + R('bunch', l, j) * 500));
    if (fl === 3) for (let j = 0; j < run.length; j++) { const x = cars[run[j]]; x.t = cars[run[0]].t + j * PR_SLOT; const nx = x.ends[0]?.c || x.c; if (DRY.includes(x.c) && DRY.includes(nx) && nx !== x.c) { x.ends.shift(); } x.c = DRY.includes(nx) || !DRY.includes(x.c) ? nx : x.c; x.age = -1; x.red = l; }
    order = [...run, ...outs];
    run.forEach((k, j) => { const x = cars[k]; if (x.fixed) { x.laps[l - 1].pos = j + 1; return; } x.laps.push({ ms: Math.round(x.lapMs), t: Math.round(x.t), c: x.stop ? x.stop.from : x.c, age: x.age, wear: Math.min(100, x.age * wearOf(x, x.c)), fuel: x.fuel, pos: j + 1, flag: fl });
      if (x.stop && !x.stop.dtOnly) { x.c = x.stop.c; x.age = 0; } else x.age++; x.fuel = Math.max(0, x.fuel - B.fuelBurn * (fl ? 0.55 : 1)); x.stop = null; });
    void leaderT;
  }
  // the finish: the leader takes the flag after its last lap; the others when they next cross the line
  const done = order.filter(k => !cars[k].out); const win = cars[done[0]]; const flagT = win ? win.laps[n - 1]?.t : 0;
  for (const k of done) { const x = cars[k]; let m = x.laps.length; while (m > 1 && x.laps[m - 2].t >= flagT) m--; x.laps.length = Math.min(x.laps.length, m); }
  const fin = done.slice().sort((a, b) => cars[b].laps.length - cars[a].laps.length || cars[a].laps[cars[a].laps.length - 1].t - cars[b].laps[cars[b].laps.length - 1].t);
  const outs = order.filter(k => cars[k].out).sort((a, b) => cars[b].out - cars[a].out);
  return { seed, n, periods, wet: wl, passes, order: [...fin, ...outs].map(k => cars[k].d), cars: Object.fromEntries(cars.map(x => [x.d, { d: x.d, laps: x.laps, stops: x.stops, out: x.out, outAt: x.outAt ?? 0.5, start: x.k, calls: x.calls }])), flagT };
}

/** Where each finishing place came from over many runs: { runs, dist: { d: [count per place] }, mean: { d }, typical (seed), best/worst (d → seed) }. */
function prOdds(B, sc, runs = SIM_RUNS, from = 1, fix = null) {
  const ids = sc.grid; const dist = Object.fromEntries(ids.map(d => [d, new Array(ids.length + 1).fill(0)])); const res = [];
  for (let k = 0; k < runs; k++) { const seed = from + k; const o = prRun(B, sc, seed, fix).order; res.push({ seed, o }); o.forEach((d, p) => { if (dist[d]) dist[d][p + 1]++; }); }
  const mean = Object.fromEntries(ids.map(d => [d, dist[d].reduce((a, v, p) => a + v * p, 0) / runs]));
  let typical = res[0]?.seed, td = Infinity; for (const x of res) { const e = x.o.reduce((a, d, p) => a + Math.abs(p + 1 - mean[d]), 0); if (e < td) { td = e; typical = x.seed; } }
  const best = {}, worst = {}; for (const d of ids) { let b = null, w = null; for (const x of res) { const p = x.o.indexOf(d); if (b == null || p < b[0]) b = [p, x.seed]; if (w == null || p > w[0]) w = [p, x.seed]; } best[d] = b; worst[d] = w; } // ([place, run])
  return { runs, dist, mean, typical, best, worst };
}

/*
  A simulated race as a recording, so the replay plays it: a sample a second, each car's distance round the lap worked
  out from its lap times (through the lap as the fastest lap traced here was driven, so it brakes for the corners), and
  through the pit lane at the pit lane's speed with the stop in its team's box. geo: { L (the lap's length, m), pace (a
  lap's share of time to its share of distance), lane: [into, out of] (m round the lap), box: (team index) → m round the lap }.
*/
function prRecording(B, sim, geo) {
  const { L, pace } = geo; const ids = B.s ? [...B.ids.filter(d => sim.cars[d]), ...Object.keys(sim.cars).filter(d => !B.ids.includes(d))] : []; /* (in a fixed order, not the grid's: the 3D keeps each car's model by its number, so a changed grid mustn't renumber them) */ const idx = Object.fromEntries(ids.map((d, i) => [d, i]));
  const inv = (f) => { let a = 0, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (pace(m) < f) a = m; else b = m; } return (a + b) / 2; }; // a share of the distance to the share of the lap's time
  const inT = new Float64Array(201); for (let k = 0; k <= 200; k++) inT[k] = inv(k / 200); const tOf = (f) => { const x = Math.max(0, Math.min(200, f * 200)), k = Math.min(199, Math.floor(x)); return inT[k] + (inT[k + 1] - inT[k]) * (x - k); };
  const [dIn, dOut] = geo.lane; const laneLen = (L - dIn) + dOut;
  const teams = [...new Set(ids.map(d => teamOf(B.s, d)?.id || d))];
  const hold = PR_HOLD * 1000;
  // each car's way round: knots [t (ms), D (m from the line at the start), kind (0 driving the lap, 1 at a steady speed, 2 still, 4 braking to a stop, 5 pulling away)]
  const way = {};
  for (const d of ids) {
    const x = sim.cars[d]; const K = []; const slot = 8 + 8 * x.start; K.push([0, -slot, 2], [hold, -slot, 1], [hold + Math.sqrt(2 * slot / 9) * 1000, 0, 0]); // (off the grid box to the line, then the lap)
    const lapT = (j) => j === 0 ? hold : hold + x.laps[j - 1].t; // the time lap j+1 started
    const stops = new Map(x.stops.map(s => [s.lap, s]));
    let skipTo = null; // the out-lap's knot, once the lane has taken the car over the line
    for (let j = 0; j < x.laps.length; j++) {
      const t0 = lapT(j), t1 = lapT(j + 1), D0 = j * L; const st = stops.get(j + 1);
      if (skipTo) { K.push(skipTo); skipTo = null; } else if (j === 0) { /* (from the grid: the first knot is the start) */ } else K.push([t0, D0, 0]);
      if (!st) continue;
      // in and out through the pit lane: driving the lap to the lane, along the lane steadily, still in the box, then out
      const next = x.laps[j + 1]; const lt = x.laps[j].ms - st.loss; const tIn = t0 + tOf(dIn / L) * lt;
      const t2 = next ? lapT(j + 1) + tOf(dOut / L) * next.ms : t1 + 15000; const box = geo.box(teams.indexOf(teamOf(B.s, d)?.id || d));
      const bD = box >= dIn ? D0 + box : D0 + L + box; const still = st.dtOnly ? 0 : st.work; const run = Math.max(1000, t2 - tIn - still);
      const a = (bD - (D0 + dIn)) / laneLen; const tB = tIn + run * a;
      // it brakes into its box over the last metres and pulls away from it, instead of arriving and leaving at the lane's speed
      const v = (bD - (D0 + dIn)) / Math.max(1, tB - tIn), br = Math.min(PR_BRAKE, (bD - (D0 + dIn)) * 0.45), go = Math.min(PR_BRAKE, (D0 + L + dOut - bD) * 0.45), tBr = 2 * br / v, tGo = 2 * go / v;
      K.push([tIn, D0 + dIn, 1], [tB - tBr, bD - br, 4], [tB, bD, 2], [tB + still, bD, 5], [tB + still + tGo, bD + go, 1]); st.at = { Ts: tB / 1000, Te: (tB + still) / 1000, D: bD }; /* (for the crew: when it stands in its box) */ skipTo = [t2, D0 + L + dOut, 0];
    }
    if (skipTo) K.push(skipTo);
    const end = x.laps.length; if (x.out) { const t = lapT(end), D = end * L + Math.max(0.05, x.outAt * 0.9) * L; K.push([t, end * L, 0], [t + (x.laps[end - 1]?.ms || B.lapMs) * Math.max(0.05, x.outAt * 0.9) * 1.1, D, 2]); x.stopD = D; } else K.push([lapT(end), end * L, 3]);
    way[d] = { K, lapMs: x.laps.map(l => l.ms) };
  }
  // where a car is at a moment: D (m from the start), with the pace through a lap for its driving parts
  const at = (d, T) => {
    const { K } = way[d]; let a = 0, b = K.length - 1; if (T <= K[0][0]) return K[0][1]; if (T >= K[b][0]) return K[b][1] + (K[b][2] === 3 ? (T - K[b][0]) / 1000 * 45 : 0);
    while (a < b) { const m = (a + b + 1) >> 1; if (K[m][0] <= T) a = m; else b = m - 1; } const p = K[a], q = K[a + 1]; const u = (T - p[0]) / Math.max(1, q[0] - p[0]);
    if (p[2] === 2) return p[1]; if (p[2] === 1) return p[1] + (q[1] - p[1]) * u; if (p[2] === 4) return p[1] + (q[1] - p[1]) * (1 - (1 - u) * (1 - u)); if (p[2] === 5) return p[1] + (q[1] - p[1]) * u * u;
    // driving: the part of the lap this stretch covers, at the lap's own pace
    const lapNo = Math.floor(p[1] / L + 1e-7), f0 = Math.max(0, Math.min(1, (p[1] - lapNo * L) / L)), f1 = q[1] - lapNo * L >= L - 0.01 ? 1 : (q[1] - lapNo * L) / L; const s0 = tOf(f0), s1 = tOf(f1); return lapNo * L + pace(s0 + (s1 - s0) * u) * L;
  };
  const inLane = (d, T) => { const { K } = way[d]; let a = 0; while (a < K.length - 1 && K[a + 1][0] <= T) a++; return a > 1 && (K[a][2] === 1 || K[a][2] >= 4 || K[a][2] === 2 && K[a - 1][2] === 4); }; /* (the first two knots are the grid box and the run off it to the line: not the pit lane) */
  // when a car (the leader, the car ahead) was at a distance: for the gaps
  const when = (d, D) => { let lo = 0, hi = (way[d].K[way[d].K.length - 1][0]) + 60000; if (at(d, hi) < D) return null; for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (at(d, m) < D) lo = m; else hi = m; } return hi; };
  const end = Math.max(...ids.map(d => way[d].K[way[d].K.length - 1][0])) + 20000; const samples = [];
  const flagAt = (lap) => { const p = sim.periods.find(q => lap >= q.from && lap <= q.to); return p ? (p.kind === 'vsc' ? 2 : 1) : 0; };
  let lastW = -1;
  // a sample a second, and more round the moments a car stops in its box and is let go (so it slows into it, stands there for just the stop, and pulls away)
  const times = [...new Set([...Array.from({ length: Math.floor(end / (PR_STEP * 1000)) + 1 }, (_, k) => k * PR_STEP * 1000), ...ids.flatMap(d => sim.cars[d].stops.filter(q => q.at).flatMap(q => [...[-2, -1.5, -1, -0.5, -0.25, 0].map(k => Math.round((q.at.Ts + k) * 1000)), ...[0, 0.25, 0.5, 1, 1.5, 2].map(k => Math.round((q.at.Te + k) * 1000))])), ...(geo.extra || [])])].filter(T => T >= 0 && T <= end).sort((x, y) => x - y);
  for (const T of times) {
    const P = ids.map(d => ({ d, D: at(d, T) }));
    P.sort((a, b) => b.D - a.D || sim.cars[a.d].start - sim.cars[b.d].start);
    const lead = P[0]; const leadLap = Math.max(1, Math.floor(lead.D / L) + 1);
    const f = P.map((o, k) => {
      const x = sim.cars[o.d]; const done = Math.max(0, Math.floor((o.D + 1e-6) / L)); const lap = Math.min(x.laps.length + 1, done + 1); const dist = Math.round((((o.D % L) + L) % L) * 10) / 10;
      const fin = done >= x.laps.length && !x.out; const out = x.out && o.D >= (x.stopD ?? Infinity) - 0.5; const stops = x.stops.filter(s => !s.dtOnly && s.lap <= done).length;
      const st = x.stops.filter(s => !s.dtOnly && s.lap <= done); const c = st.length ? st[st.length - 1].c : (x.laps[0]?.c ?? -1); const last = st.length ? st[st.length - 1].lap : 0;
      const L1 = x.laps[Math.max(0, Math.min(x.laps.length - 1, done))]; const age = Math.max(0, done - last);
      const gapL = k && !fin ? Math.max(0, T - (when(lead.d, o.D) ?? T)) : 0; const gapF = k && !fin ? Math.max(0, T - (when(P[k - 1].d, o.D) ?? T)) : 0;
      const fw = x.stops.some(s => s.kind === 'wing' && s.lap >= done && s.lap - done < 3) ? 100 : 0;
      return [idx[o.d], k + 1, Math.max(1, lap), dist, Math.round(gapL), Math.round(gapF), inLane(o.d, T) ? 1 : 0, out ? 4 : fin ? 3 : 2, stops, c, age, L1 ? Math.round(L1.wear * 10) : -1, L1 ? Math.round(L1.fuel * 10) : -1, fw];
    });
    const S = { t: T / 1000, sc: flagAt(leadLap), f }; const w = sim.wet[Math.min(B.n, leadLap)] ?? 0;
    if (w !== lastW) { S.w = { now: w, track: 30, air: 22, forecast: [] }; lastW = w; }
    samples.push(S);
  }
  const laps = Object.fromEntries(ids.map(d => [idx[d], sim.cars[d].laps.map(l => [l.ms, 1, 0, 0, 0, 0])])); const fuel = Object.fromEntries(ids.map(d => [idx[d], sim.cars[d].laps.map(l => l.fuel)]));
  return { meta: { key: `pred:${B.s.index}:${B.r.id}:${sim.seed}`, sim: true, totalLaps: B.n, ids, player: ids.indexOf(PLAYER), sessionType: 15 }, samples, laps, fuel };
}
/** The lap's length, the pace through it, the pit lane and the boxes: from the 3D track once it's read, or a guess before. */
function prGeo(c, B) {
  const W = R3.world?.tid === B.tid ? R3.world : null; let L = W?.length || 0;
  if (!L) { for (const q of [B.s, ...c.seasons]) { for (const y of q.calendar || []) { const X = trackOf(y) === B.tid && q.weekends?.[y.id]?.traces; const t = X && Object.values(X).sort((a, b) => (b.spd?.length || 0) - (a.spd?.length || 0))[0]; if (t?.spd?.length) { L = t.spd.length * (t.bin || 25); break; } } if (L) break; } } /* (a lap of this track, from any season) */
  if (!L) L = (+D.TRACKS[B.tid]?.km || 0) * 1000 || 4500; /* (else the circuit's length; a reconstruction is worked out again once the 3D track is read) */
  const pace = r3Pace(c, B.s, B.r) || (W && typeof prPaceGuess === 'function' ? prPaceGuess(W) : null) || ((u) => u); /* (no lap of this track ever recorded: its pace from its corners) */
  let lane = [L - 330, 260], box = (k) => (L - 140 + k * 16 + L) % L;
  if (W?.pits?.length) {
    const toD = (s) => { if (!W.dist) return ((s % L) + L) % L; let a = 0, b = L; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; const v = ((r3Dist(W, m) - s) % W.len + W.len * 1.5) % W.len - W.len / 2; if (v < 0) a = m; else b = m; } return (a + b) / 2; };
    const p = W.pits[0]; const s0 = p.at[0], s1 = p.at[p.n - 1]; lane = [toD(s0 + 15), toD(s1 - 15)];
    // (a box's place along the pit lane, as the lap's distance where the pit lane runs beside it)
    const lapS = (ps) => { let k = 0; while (k < p.n - 2 && p.P[(k + 1) * 5 + 4] < ps) k++; const a0 = p.P[k * 5 + 4], a1 = p.P[(k + 1) * 5 + 4], u = Math.max(0, Math.min(1, (ps - a0) / ((a1 - a0) || 1))); return p.at[k] + (p.at[k + 1] - p.at[k]) * u; };
    if (W.boxes?.length) { const along = W.boxes.map(b => { const n = r3Near(W, b[0], b[2], null, p); return toD(lapS(n.s)); }).sort((a, b) => ((a - lane[0] + L) % L) - ((b - lane[0] + L) % L)); box = (k) => along[k % along.length]; }
  }
  return { L, pace, lane, box, from3d: !!W };
}
