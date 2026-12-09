/* Pitwall — Race strategy from practice, pit stops and tyre sets. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* Optimal race strategy from practice. Long runs on each compound give a base pace, how much slower each lap gets as
   the tyre ages (fall-off) and how fast it wears (which sets how long it lasts). Every one- and two-stop plan (three if
   the tyres can't last) is timed: laps × pace + fall-off as the tyres age + the time lost in the pits. Fuel burn is left
   out: it affects every plan the same. Two plans are worked out: one from the whole grid's practice, one from yours. */
const PIT_LOSS = 22000; // ms lost to a stop, pit lane included
const PRACTICE_KEYS = ['FP1', 'FP2', 'FP3', 'FP'];
// the sessions each forecast learns from: long runs from practice and the sprint; ideal laps from practice and the
// sprint shootout
const RUN_KEYS = [...PRACTICE_KEYS, 'SPR'], IDEAL_KEYS = [...PRACTICE_KEYS, 'SQ'];
const DRY = [16, 17, 18];
/** One driver's clean consecutive laps on each dry compound in this weekend's practice:
 *  { compound: { laps, base, deg, wear, life, ref } } (ref: their quickest practice lap, to compare drivers). */
/**
 * The sessions the strategy learns from. A session whose tyre wear doesn't match a later one's (any compound you ran in
 * both more than 1.5 points a lap apart: say FP1 was run on a different tyre-wear setting) is left out, along with
 * everything before it, for you and the AI alike: the latest data wins. { keys, dropped: [{ k, c, a, b, j }] }
 */
const _skCache = new Map();
function strategyKeys(s, round) {
  const ck = `${s.index}:${round.id}:${Object.keys(s.weekends[round.id]?.sessions || {}).join()}`; const hit = _skCache.get(ck); // (the sessions too: the Friday story looks at Friday alone) if (hit?.gen === renderGen) return hit.v;
  const w = s.weekends[round.id];
  const have = RUN_KEYS.filter(k => { const sd = w?.sessions?.[k]; return sd?.game?.laps?.[PLAYER] && !sd.estimated; });
  const per = Object.fromEntries(have.map(k => [k, practiceRuns(s, round, PLAYER, [k])]));
  const keep = []; let cut = null;
  for (let i = have.length - 1; i >= 0 && !cut; i--) {
    const k = have[i];
    for (const j of keep) for (const c of DRY) { const a = per[k][c]?.wear, b = per[j][c]?.wear; if (!cut && a != null && b != null && Math.abs(a - b) > 1.5) cut = { k, c, a, b, j }; }
    keep.push(k);
  }
  const at = cut ? RUN_KEYS.indexOf(cut.k) : -1;
  const v = { keys: RUN_KEYS.filter((k, i) => i > at), dropped: cut ? RUN_KEYS.filter((k, i) => i <= at && w?.sessions?.[k]?.game).map(k => ({ ...cut, k })) : [] };
  _skCache.set(ck, { gen: renderGen, v }); return v;
}
/*
  Normalising lap times. Laps run on different fuel loads and with different amounts of boost don't compare as they
  stand, so every lap used for pace is put on the same footing first: as if the tank were empty (FUEL_MS a kg, from
  the fuel the game reports at the end of each lap plus half a lap's burn), and as if the driver had deployed their
  usual energy that weekend (ERS_MS a kJ either side of it: one reference for every session of the weekend, so a run
  in FP2 and one in FP3 are on the same footing). Both need F1 25 data from 3.4 on; older sessions are used as they
  are. A plan then adds the fuel back lap by lap where it matters (Live Race), but between plans it cancels out.
  ERS_MS was measured again in 3.34.7 on every practice run since 3.4 (26 runs, 155 laps): within a run, with the
  tyre age and the fuel held, each extra kJ deployed took 0.55 ms (±0.10) off the player's lap. It fits the races a
  little better than the 0.35 ms used from 3.14.2: practice fall-off came out 0.099 s a lap off the race's, against
  0.104. (The grid's AI laps show only 0.06 ms a kJ, and race laps 0.23, where deployment follows the traffic.)
*/
const FUEL_MS = 35; // ms a lap per kg of fuel
const ERS_MS = 0.55; // ms a lap per kJ of ERS deployment, against the driver's usual: yours
const ERS_MS_AI = 0.06; // the AI's, measured the same way on 220 runs: its deployment barely moves its lap
/** A driver's usual ERS deployment a lap (kJ) across these sessions: the reference the laps are put on. */
function ersRef(sds, d) {
  const all = sds.flatMap(sd => (sd?.game?.ersDep?.[d] || []).filter(x => x > 0));
  return all.length >= 3 ? median(all) : null;
}
/** One driver's laps in a session, normalised: [ms] by lap (null where there's no time). Also the fuel burn a lap. */
function normLaps(sd, d, ref = ersRef([sd], d)) {
  const laps = sd.game.laps?.[d] || []; const fuel = sd.game.fuel?.[d] || []; const dep = sd.game.ersDep?.[d] || [];
  const drops = fuel.map((v, k) => k && fuel[k - 1] != null && v != null ? fuel[k - 1] - v : null).filter(x => x != null && x > 0.2 && x < 5);
  const burn = median(drops) || 0;
  return { burn, laps: laps.map((l, k) => { if (!l?.[0]) return null; let ms = l[0];
    if (fuel[k] != null) ms -= (fuel[k] + burn / 2) * FUEL_MS;
    if (ref != null && dep[k] > 0) ms += (dep[k] - ref) * (d === PLAYER ? ERS_MS : ERS_MS_AI);
    return ms; }) };
}
/**
 * A practice session's stints, with the wear deciding where one set ends: the game can log the change a lap early, so a
 * lap whose wear carries on from the set before (and drops on the next lap) belongs to that set. In Australia the softs'
 * fifth lap (13.1% worn, then 15.9%) was logged as the mediums' first, which start at 3.5%.
 */
function practiceStints(sd, d) {
  const st = stintsOf(sd, d).map(x => ({ ...x })); const wr = sd?.game?.wear?.[d] || [];
  for (let j = 1; j < st.length; j++) {
    const A = st[j - 1], B = st[j];
    while (B.to > B.from && wr[B.from - 2] != null && wr[B.from - 1] != null && wr[B.from] != null && wr[B.from - 1] >= wr[B.from - 2] && wr[B.from] < wr[B.from - 1] - 2) { A.to++; B.from++; }
  }
  return st;
}
function practiceRuns(s, round, d, keys = strategyKeys(s, round).keys) {
  const w = s.weekends[round.id]; const out = {}; let ref = Infinity;
  const eRef = ersRef(keys.map(k => w?.sessions?.[k]).filter(sd => sd?.game && !sd.estimated), d); // one boost reference for the weekend
  for (const k of keys) {
    const sd = w?.sessions?.[k]; if (!sd?.game || sd.estimated) continue;
    const laps = sd.game.laps?.[d]; if (!laps) continue; const wear = sd.game.wear?.[d] || [];
    const N = normLaps(sd, d, eRef).laps; // fuel- and ERS-normalised times
    laps.forEach((l, k) => { if (l[0] && l[1] && N[k]) ref = Math.min(ref, N[k]); });
    for (const x of practiceStints(sd, d)) {
      if (!DRY.includes(x.c)) continue; // intermediates and wets depend too much on the conditions
      const run = [];
      // every lap of the stint: an out-lap is far off the run's pace and drops out below, and a stint started on a flying
      // lap (no out-lap driven) keeps its first lap
      for (let lap = x.from; lap <= x.to; lap++) { const ms = N[lap - 1]; if (ms) run.push({ age: lap - x.from + 1, ms, wear: wear[lap - 1] }); }
      if (run.length < 3) continue;
      // the run's laps, by two yardsticks. Within 2.5% of its best: the laps the fall-off is fitted on (one or two slower
      // laps, traffic or a mistake or a stuck Straight Mode, are skipped and the run goes on; three in a row end it), less
      // a first lap well off the next while the tyres come in. Within 5%: the laps the run counts, so a Race Pace
      // programme's five are five even when the soft's last lap or a warm-up lap sits outside the fit. A wider window
      // for the fit itself was tried against the 2026 races and was no more accurate (Singapore's hard came out flatter).
      const best = Math.min(...run.map(r => r.ms));
      const stretch = (lim) => { let cur = [], longest = [], miss = 0;
        for (const r of run) { if (r.ms <= best * lim) { cur.push(r); miss = 0; } else if (cur.length && ++miss <= 2) { /* skipped */ } else { if (cur.length > longest.length) longest = cur; cur = []; miss = 0; } }
        return cur.length > longest.length ? cur : longest; };
      let fitL = stretch(1.025);
      while (fitL.length >= 4 && fitL[0].ms > fitL[1].ms + 150) fitL = fitL.slice(1);
      if (fitL.length < 3) continue;
      const longest = stretch(1.05).length >= fitL.length ? stretch(1.05) : fitL;
      const pace = fitLine(fitL.map(r => [r.age, r.ms])); const wr = fitLine(fitL.filter(r => r.wear != null).map(r => [r.age, r.wear]));
      const deg = Math.max(0, pace?.b || 0);
      // a set that was already worn when the run began: its wear says how many laps old it really was, so the pace and
      // the life are what a new set would give
      const a0 = wr && wr.b > 0.05 && wr.a > wr.b * 1.5 ? wr.a / wr.b : 0;
      const life = wr && wr.b > 0.05 ? Math.floor((WEAR_LIMIT - (a0 ? 0 : wr.a)) / wr.b) : null;
      // the pace on a new set: the run's lap at age 1 along the fall-off. A run that got quicker (the tyres coming in,
      // a lap with traffic early on) has no fall-off to follow, so it's the run's average: following the downhill line
      // back to age 1 would make it slower than any lap that was driven
      const atOne = deg > 0 && pace ? pace.a + deg : avg(fitL.map(r => r.ms));
      const prev = out[x.c];
      if (!prev || fitL.length > prev.fit) out[x.c] = { laps: longest.length, fit: fitL.length, base: atOne - deg * a0, deg, wear: wr?.b ?? null, life, session: k, ...(a0 ? { usedSet: Math.round(a0) } : {}) };
    }
  }
  for (const c in out) out[c].ref = isFinite(ref) ? ref : Math.min(...Object.values(out).map(x => x.base));
  return out;
}
/** The whole grid's practice runs, combined per compound: the typical fall-off, wear and life, and the pace as a gap
 *  to each driver's own quickest lap (so a fast car on softs and a slow car on hards don't skew the compounds). */
function gridRuns(s, round) {
  const w = s.weekends[round.id]; const drivers = new Set();
  for (const k of strategyKeys(s, round).keys) { const g = w?.sessions?.[k]?.game; if (g?.laps && !w.sessions[k].estimated) Object.keys(g.laps).forEach(d => drivers.add(d)); }
  const per = [...drivers].map(d => practiceRuns(s, round, d)).filter(x => Object.keys(x).length);
  const med = (xs) => { const v = xs.filter(x => x != null && isFinite(x)).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const ref = med(per.map(x => Object.values(x)[0].ref));
  const out = {};
  for (const c of DRY) {
    const rs = per.map(x => x[c]).filter(Boolean); if (!rs.length) continue;
    out[c] = { laps: rs.reduce((a, r) => a + r.laps, 0), drivers: rs.length, base: ref + med(rs.map(r => r.base - r.ref)), deg: med(rs.map(r => r.deg)), wear: med(rs.map(r => r.wear)), life: med(rs.map(r => r.life)) };
  }
  return out;
}
/**
 * The grid's and your runs, with the fall-off made to agree. Short or broken runs (a session you retired from, say)
 * often measure no fall-off at all, so: a compound showing +0.000 s a lap on one side takes the other side's figure.
 * And where both have one but the grid's is more than 50% off yours, the grid's is pulled to within a tenth of yours
 * (yours is 1 s a lap, the grid's 0.3 s: the grid's becomes 0.9 s). Each changed figure says where it came from.
 */
const DEG_ZERO = 0.5, DEG_NEAR = 100; // ms a lap
function strategyRuns(s, round) {
  const copy = (o) => JSON.parse(JSON.stringify(o)); const grid = copy(gridRuns(s, round)); const mine = copy(practiceRuns(s, round, PLAYER));
  for (const c of DRY) {
    const a = grid[c], p = mine[c]; if (!a || !p) continue;
    if (p.deg < DEG_ZERO && a.deg >= DEG_ZERO) { p.deg = a.deg; p.degNote = 'from the grid’s runs'; }
    else if (a.deg < DEG_ZERO && p.deg >= DEG_ZERO) { a.deg = p.deg; a.degNote = 'from your runs'; }
    else if (a.deg >= DEG_ZERO && p.deg >= DEG_ZERO && Math.abs(a.deg - p.deg) > p.deg * 0.5) {
      const was = a.deg; a.deg = Math.max(p.deg - DEG_NEAR, Math.min(p.deg + DEG_NEAR, a.deg));
      a.degNote = `near yours; the grid measured +${(was / 1000).toFixed(3)} s`;
    }
    // your fall-off from a short run is noisy: the grid's (many drivers' runs) counts as five laps of yours. At Monza
    // your 5-lap medium run said 141 ms a lap, the grid's 59; your mediums lost about 95 in the race
    if (a.deg >= DEG_ZERO && p.deg >= DEG_ZERO && p.laps < 12) { const was = p.deg; const n = p.fit ?? p.laps; p.deg = (p.deg * n + a.deg * 5) / (n + 5); if (Math.abs(p.deg - was) > 10) p.degNote = `your ${p.laps}-lap run said +${(was / 1000).toFixed(3)} s; weighed with the grid’s`; }
  }
  // the paces in order first (the grid's, then yours, which can lean on the grid's), then everything that builds on them
  orderPace(grid, mine, 'your'); orderPace(mine, grid, 'the grid’s');
  for (const runs of [grid, mine]) { orderTyres(runs); degFromWear(runs); }
  fillTyres(grid, mine);
  return { grid, mine };
}
/**
 * A soft no quicker than the medium (or a hard no slower) can't be right either: a spoiled run, traffic, a set that
 * overheated. At Las Vegas 2026 your soft came out 0.30 s slower than your medium, so the plan fitted a medium for the
 * last stint where the soft was quicker. It's put back by the gap between the tyres that were in order: the other
 * side's soft-to-medium gap (the grid's many runs), else the hard-to-medium gap (yours, then the other side's), else
 * 0.4 s; a hard is put by the soft-to-medium gap the same way. The measured pace stays in the note.
 */
const PACE_GAP = 400; // ms: the step between compounds when nothing measured says
function orderPace(runs, other, otherWho) {
  const real = (x) => x && !x.src && !x.paceNote; // measured, not filled in or put back
  const sm = (R) => real(R?.[16]) && real(R?.[17]) && R[16].base < R[17].base ? R[17].base - R[16].base : null;
  const hm = (R) => real(R?.[17]) && real(R?.[18]) && R[18].base > R[17].base ? R[18].base - R[17].base : null;
  const S = runs[16], M = runs[17], H = runs[18]; if (!real(M)) return;
  const note = (x, was, gap, why, slow) => { x.paceNote = `measured ${fmtLap(Math.round(was))}, ${slow ? 'slower than the medium' : 'quicker than the medium'}: ${(gap / 1000).toFixed(3)} s ${slow ? 'quicker' : 'slower'} than the medium, ${why}`; };
  if (real(S) && S.base >= M.base) {
    const pick = [[sm(other), `${otherWho} soft-to-medium gap`], [hm(runs), 'the hard-to-medium gap'], [hm(other), `${otherWho} hard-to-medium gap`], [PACE_GAP, 'a typical gap']].find(([g]) => g != null);
    const was = S.base; S.base = M.base - pick[0]; note(S, was, pick[0], pick[1], true);
  }
  if (real(H) && H.base <= M.base) {
    const pick = [[sm(runs), 'the soft-to-medium gap'], [sm(other), `${otherWho} soft-to-medium gap`], [hm(other), `${otherWho} hard-to-medium gap`], [PACE_GAP, 'a typical gap']].find(([g]) => g != null);
    const was = H.base; H.base = M.base + pick[0]; note(H, was, pick[0], pick[1], false);
  }
}
/**
 * A tyre whose run measured no fall-off at all (a short run, or one that got quicker as the tyres came in) still falls
 * off: it takes the next compound's fall-off, scaled by how much slower it wears. At Monza the hard came out at zero
 * from three laps, so 24 laps on a used hard looked as good as new mediums.
 */
function degFromWear(runs) {
  const near = { 18: [17, 16], 17: [16, 18], 16: [17, 18] };
  for (const c of DRY) {
    const x = runs[c]; if (!x || x.deg >= DEG_ZERO || !x.wear) continue;
    const o = near[c].map(k => runs[k]).find(y => y && y.deg >= DEG_ZERO && y.wear);
    if (o) { x.deg = o.deg * Math.min(1.5, x.wear / o.wear); x.degNote = `none measured: from the ${COMPOUNDS[near[c].find(k => runs[k] === o)][1].toLowerCase()}’s, scaled by the wear`; }
  }
}
/**
 * A harder tyre measured as dropping off (or wearing) faster than a softer one can't be right: the run was probably
 * spoiled (traffic, a mistake, a different fuel load). Its measurement is kept, but the fall-off or wear the plans use is
 * rebuilt from the other two compounds, as for a tyre nobody ran. Needs all three measured.
 */
function orderTyres(runs) {
  const S = runs[16], M = runs[17], H = runs[18]; if (!S || !M || !H || S.src || M.src || H.src) return;
  for (const k of ['deg', 'wear']) {
    if ([S, M, H].some(x => x[k] == null)) continue;
    const note = k + 'Note'; const fmt = (v) => k === 'deg' ? `+${(v / 1000).toFixed(3)} s` : `${v.toFixed(1)}%`;
    if (H[k] > M[k] || H[k] > S[k]) {
      const was = H[k]; H[k] = Math.min(M[k] * 0.85, Math.max(M[k] * 0.4, M[k] - Math.max(0, S[k] - M[k])));
      H[note] = `measured ${fmt(was)}, worse than a softer tyre: estimated from the soft and medium`;
      if (k === 'wear' && H.life && was > 0) H.life = Math.round(H.life * was / H[k]);
    } else if (M[k] > S[k]) {
      const was = M[k]; M[k] = (S[k] + H[k]) / 2;
      M[note] = `measured ${fmt(was)}, worse than the soft: estimated halfway between the soft and hard`;
      if (k === 'wear' && M.life && was > 0) M.life = Math.round(M.life * was / M[k]);
    }
  }
}
/**
 * Tyres with no runs. One side ran a compound the other didn't: it takes that side's fall-off, wear and life, and its
 * pace moved by the usual gap between the two sides on the tyres both ran. Your own tyres come first, though: with two or more of
 * your own compounds, a missing one is worked out from them rather than taken from the grid. Nobody ran it: it's worked out from the two
 * that were run. A missing hard is the medium plus the soft-to-medium step (slower, but dropping off and wearing
 * slower); a missing soft is the medium minus the medium-to-hard step (quicker, dropping off and wearing faster); a
 * missing medium sits halfway between the soft and the hard. Each filled-in tyre says where it came from.
 */
function fillTyres(grid, mine) {
  const shared = DRY.filter(c => grid[c]?.measured !== false && mine[c] && grid[c] && !grid[c].src && !mine[c].src);
  const off = shared.length ? median(shared.map(c => mine[c].base - grid[c].base)) : 0;
  const pick = (x) => ({ base: x.base, deg: x.deg, wear: x.wear, life: x.life });
  const own = DRY.filter(c => mine[c] && !mine[c].src).length;
  for (const c of DRY) {
    if (grid[c] && !mine[c] && own < 2) mine[c] = { ...pick(grid[c]), base: grid[c].base + off, laps: 0, src: 'from the grid’s runs' };
    else if (mine[c] && !grid[c]) grid[c] = { ...pick(mine[c]), base: mine[c].base - off, laps: 0, drivers: 0, src: 'from your runs' };
  }
  for (const runs of [grid, mine]) {
    const S = runs[16], M = runs[17], H = runs[18];
    const step = (a, b, k, f) => { const x = a[k], y = b[k]; return x == null || y == null ? null : f(x, y); };
    const est = (o, src) => ({ ...o, laps: 0, drivers: 0, src });
    if (S && M && !H) runs[18] = est({
      base: M.base + Math.max(200, M.base - S.base),
      deg: Math.min(M.deg * 0.85, Math.max(M.deg * 0.4, M.deg - Math.max(0, S.deg - M.deg))),
      wear: step(S, M, 'wear', (s, m) => Math.min(m * 0.85, Math.max(m * 0.4, m - Math.max(0, s - m)))),
      life: step(S, M, 'life', (s, m) => Math.max(m + 1, m + (m - s))) }, 'estimated: the medium plus the soft-to-medium step');
    else if (M && H && !S) runs[16] = est({
      base: M.base - Math.max(200, H.base - M.base),
      deg: Math.max(M.deg * 1.15, M.deg + Math.max(0, M.deg - H.deg)),
      wear: step(M, H, 'wear', (m, h) => Math.max(m * 1.15, m + Math.max(0, m - h))),
      life: step(M, H, 'life', (m, h) => Math.max(3, Math.min(m - 1, m - (h - m)))) }, 'estimated: the medium minus the medium-to-hard step');
    else if (S && H && !M) runs[17] = est({
      base: (S.base + H.base) / 2, deg: (S.deg + H.deg) / 2,
      wear: step(S, H, 'wear', (s, h) => (s + h) / 2), life: step(S, H, 'life', (s, h) => Math.round((s + h) / 2)) }, 'estimated: halfway between the soft and the hard');
  }
  // a compound whose wear came out at zero or less (a run on a used set, or noise) would last for ever: it takes half the
  // wear of the next softer compound instead, which may itself be such an estimate, so the hard can be half of the
  // medium's half of the soft's
  for (const runs of [grid, mine]) {
    let prev = null;
    for (const c of DRY) {
      const x = runs[c]; if (!x) continue;
      if (!(x.wear > 0.05) && prev?.wear > 0.05) { x.wear = prev.wear / 2; x.life = Math.max(1, Math.floor(WEAR_LIMIT / x.wear)); x.src = `${x.src ? x.src + '; ' : ''}wear estimated: half the softer compound’s`; }
      prev = x;
    }
  }
}
/*
  Pit stops and tyre sets. A stop costs what the pit lane costs at that track (green flag), and less under a virtual
  safety car or a safety car, when the field is slow anyway. The defaults are typical figures per track; you can set
  your own. Tyre sets: a weekend has a fixed number of dry sets for its format, and the preset (softer, balanced,
  harder; sprint weekends have their own) puts each one in a session. The sets in practice go back after the last
  practice session, and the plans can only use sets you still have. The
  game's own tyre-set data (each set's wear, and whether it's still yours) wins whenever a session sent it; before
  that, the preset stands in.
*/
// seconds lost to a green-flag stop, pit lane in and out
const PIT_GREEN = { aus: 19, chn: 23, jpn: 22, bhr: 23, sau: 20, mia: 20, emi: 27, mon: 20, esp: 22, can: 18, aut: 20, gbr: 20, bel: 20, hun: 21, ned: 21, ita: 24, aze: 20, sgp: 28, usa: 21, mex: 23, bra: 21, lvg: 20, qat: 25, abu: 22, mad: 22, fra: 22, ger: 21, rus: 26, por: 22, tur: 22, mal: 21, kor: 22, ind: 21, eur: 22 };
const PIT_VSC = 0.62, PIT_SC = 0.48; // share of the green-flag loss under a virtual safety car and a safety car
/** A track's pit loss in ms: { green, vsc, sc, own, learned } (own: set by you or saved from your last race there, learned: { stops, at } when saved). */
function pitLoss(c, track) {
  const o = c?.pitLoss?.[track]; const g = (o?.green ?? PIT_GREEN[track] ?? 22) * 1000;
  return { green: g, vsc: (o?.vsc ?? g / 1000 * PIT_VSC) * 1000, sc: (o?.sc ?? g / 1000 * PIT_SC) * 1000, own: !!o, learned: o?.learned || null };
}
const TYRE_PRESETS = ['softer', 'balanced', 'harder'];
const PRESET_NAME = { softer: 'Softer', balanced: 'Balanced', harder: 'Harder' };
// dry sets per compound for each kind of weekend (the same for every preset), and where each preset puts them: the
// sessions of the game's Tyre Allocation screen, each with its sets. A best guess at F1 25's: correct them in the app
const TYRE_COUNTS = { normal: { 16: 8, 17: 3, 18: 2 }, sprint: { 16: 6, 17: 4, 18: 2 } };
// the sessions of the game's Tyre Allocation screen; practice is one column (the most-used sets of each session go
// back, the rest carry over to the next practice session)
const TYRE_COLS = { normal: ['Practice', 'Q1', 'Q2', 'Q3', 'R'], sprint: ['Practice', 'SQ1', 'SQ2', 'SQ3', 'SPR', 'Q1', 'Q2', 'Q3', 'R'] };
// the sets that go back to Pirelli, and the session after which they go: on a normal weekend practice and the Q3 set;
// on a sprint weekend everything but the race sets and the Q1 and Q2 sets
const TYRE_RETURNED = { normal: { Practice: 'practice', Q3: 'Q' }, sprint: { Practice: 'practice', SQ1: 'SQ', SQ2: 'SQ', SQ3: 'SQ', SPR: 'SPR', Q3: 'Q' } };
const TYRE_PRACTICE = ['Practice'];
const S_ = 16, M_ = 17, H_ = 18;
const TYRE_PLAN = {
  normal: {
    softer: { Practice: [S_, S_, M_, M_, H_, H_], Q1: [S_], Q2: [S_], Q3: [S_], R: [S_, S_, S_, M_] },
    balanced: { Practice: [S_, S_, S_, S_, M_, H_], Q1: [S_], Q2: [S_], Q3: [S_], R: [S_, M_, M_, H_] },
    harder: { Practice: [S_, S_, S_, S_, S_, M_], Q1: [S_], Q2: [S_], Q3: [S_], R: [M_, M_, H_, H_] },
  },
  sprint: {
    softer: { Practice: [M_, H_], SQ1: [S_], SQ2: [S_], SQ3: [S_], SPR: [M_], Q1: [S_], Q2: [S_], Q3: [S_], R: [M_, M_, H_] },
    balanced: { Practice: [S_, M_], SQ1: [S_], SQ2: [S_], SQ3: [S_], SPR: [M_], Q1: [S_], Q2: [S_], Q3: [M_], R: [M_, H_, H_] },
    harder: { Practice: [S_, S_], SQ1: [S_], SQ2: [S_], SQ3: [S_], SPR: [M_], Q1: [S_], Q2: [M_], Q3: [M_], R: [M_, H_, H_] },
  },
};
const countsOf = (c, fmt) => ({ ...TYRE_COUNTS[fmt], ...(c?.tyreCounts?.[fmt] || {}) });
/** A preset's sets per session: yours where you've changed it (older saves had practice as FP1–FP3: they're put together). */
function planOf(c, fmt, p) {
  const own = c?.tyrePlans?.[fmt]?.[p] || {}; const merged = { ...own };
  if (!merged.Practice && (own.FP1 || own.FP2 || own.FP3)) merged.Practice = [...(own.FP1 || []), ...(own.FP2 || []), ...(own.FP3 || [])];
  return Object.fromEntries(TYRE_COLS[fmt].map(k => [k, [...(merged[k] ?? TYRE_PLAN[fmt][p][k] ?? [])]]));
}
/** A weekend's tyre preset: its own, else the latest one set before it (earlier seasons too), else balanced. */
function tyrePreset(s, roundId) {
  const c = career(), rounds = activeRounds(s);
  for (let k = rounds.findIndex(r => r.id === roundId); k >= 0; k--) { const v = s.weekends[rounds[k].id]?.tyrePreset; if (v) return v; }
  for (let i = s.index - 1; i >= 0; i--) { const p = c?.seasons[i]; if (!p) continue; const rs = activeRounds(p); for (let k = rs.length - 1; k >= 0; k--) { const v = p.weekends[rs[k].id]?.tyrePreset; if (v) return v; } }
  return 'balanced';
}
// the allocation columns each logged session uses
const SESSION_COLS = { FP1: ['Practice'], FP2: ['Practice'], FP3: ['Practice'], FP: ['Practice'], SQ: ['SQ1', 'SQ2', 'SQ3'], SPR: ['SPR'], Q: ['Q1', 'Q2', 'Q3'], R: ['R'] };
/**
 * Your tyre sets this weekend, laid out by the preset: every set has its session. Each stint you ran used a set of
 * that compound from the session's own sets first (else the next one not yet used), worn as much as the laps wore it.
 * Where a session sent the game's tyre-set data, its wear figures replace those (most worn to most used); its
 * "available" flag only means usable in the session running, so it isn't used. Sets go back by the weekend's rules
 * once their session is logged; any set can be marked returned (or brought back) by hand.
 * { source, fmt, cols: [{ k, sets }], left, all }; a set: { id, c, n, of, col, wear, avail, hand, used }
 */
function tyreSetsFor(c, s, round) {
  const w = s.weekends[round.id]; const fmt = round.sprint ? 'sprint' : 'normal'; const hand = w?.tyreHand || {};
  const keys = sessionsFor(s, round); const logged = keys.filter(k => w?.sessions?.[k]?.game);
  const plan = planOf(c, fmt, tyrePreset(s, round.id));
  const seen = {}; const sets = TYRE_COLS[fmt].flatMap(k => plan[k].map(cp => ({ c: cp, col: k, wear: 0, avail: true, used: false })));
  for (const x of sets) x.n = (seen[x.c] = (seen[x.c] || 0) + 1); for (const x of sets) { x.of = seen[x.c]; x.id = `${x.c}-${x.n}`; }
  for (const k of logged) {
    const sd = w.sessions[k]; const cols = SESSION_COLS[k] || [];
    for (const st of stintsOf(sd, PLAYER)) {
      if (!DRY.includes(st.c)) continue;
      const set = sets.find(x => x.c === st.c && !x.used && cols.includes(x.col)) || sets.find(x => x.c === st.c && !x.used);
      if (!set) continue;
      set.used = true; const wr = sd.game.wear?.[PLAYER]?.[st.to - 1]; set.wear = Math.max(1, Math.round(wr ?? (st.to - st.from + 1) * 2));
    }
  }
  // the game's own wear figures, where a session sent them: matched compound by compound, most worn first
  const G = logged.filter(k => w.sessions[k].game.tyreSets?.sets).pop();
  if (G) for (const cp of DRY) {
    const real = w.sessions[G].game.tyreSets.sets.filter(x => x.c === cp && x.wear > 0).map(x => x.wear).sort((a, b) => b - a);
    const mine = sets.filter(x => x.c === cp && x.used).sort((a, b) => b.wear - a.wear);
    mine.forEach((x, k) => { if (real[k] != null) x.wear = real[k]; });
  }
  // sets going back, once their session is over
  const doneKind = (kind) => kind === 'practice' ? (() => { const P = keys.filter(k => PRACTICE_KEYS.includes(k)); return P.length && P.every(k => w?.sessions?.[k]?.done); })() : !!w?.sessions?.[kind]?.done;
  for (const x of sets) { const kind = TYRE_RETURNED[fmt][x.col]; if (kind && doneKind(kind)) x.avail = false; }
  for (const x of sets) if (hand[x.id] != null) { x.avail = !hand[x.id]; x.hand = true; }
  return { source: G ? 'game' : 'preset', fmt, cols: TYRE_COLS[fmt].map(k => ({ k, sets: sets.filter(x => x.col === k) })), left: sets.filter(x => x.avail), all: sets };
}
/** The sets a race plan can use: per compound, the wear of each set left, freshest first (sets that go back never count). */
function setsLeft(c, s, round) {
  const T = tyreSetsFor(c, s, round); const out = {};
  for (const x of T.left) if (x.hand || !TYRE_RETURNED[T.fmt][x.col]) (out[x.c] ||= []).push(x.wear || 0);
  for (const k in out) out[k].sort((a, b) => a - b);
  return { sets: out, source: T.source };
}
/** One set in the tracker: its compound ring, which of the compound's sets it is, its wear. Tap to mark it returned. */
function tyreSetHtml(x, act = '') {
  const col = COMPOUNDS[x.c]?.[2] || '#888';
  return `<${act ? 'button' : 'div'} class="tset ${x.avail ? '' : 'gone'}" style="--tc:${col}" ${act} title="${esc(COMPOUNDS[x.c]?.[1] || 'Tyre')} ${x.n}/${x.of}${x.wear ? `, ${x.wear}% worn` : ', new'}${x.avail ? '' : ', returned'}${act ? (x.avail ? ' · tap to mark returned' : ' · tap to bring back') : ''}"><b>${x.avail ? '' : '↺ '}${x.n}/${x.of}</b><small>${x.wear ? `${x.wear}%` : 'new'}</small></${act ? 'button' : 'div'}>`;
}
/** Current Weekend: the tyre allocation, like the game's own screen: the preset, then each session's sets. */
function tyreAllocPanel(c, s, r) {
  const p = tyrePreset(s, r.id); const T = tyreSetsFor(c, s, r); const A = countsOf(c, T.fmt);
  const i = TYRE_PRESETS.indexOf(p);
  const counts = DRY.map(cp => `<span class="ta-count"><i class="ta-dot" style="--tc:${COMPOUNDS[cp][2]}">${COMPOUNDS[cp][0]}</i>×${A[cp] || 0}</span>`).join('');
  const act = (x) => `data-act="tyre-hand" data-round="${r.id}" data-id="${x.id}" data-v="${x.avail ? 1 : 0}"`;
  const cols = T.cols.map(x => `<div class="ta-col"><span class="ta-h">${esc(x.k)}</span><div class="ta-sets">${x.sets.map(y => tyreSetHtml(y, act(y))).join('') || '<div class="tset empty"></div>'}</div></div>`).join('');
  return `<div class="panel"><div class="panel-h"><h2>Tyre allocation</h2><div class="row" style="gap:6px"><span class="muted" style="font-size:12px">${T.source === 'game' ? 'Sets from F1 25' : `The ${PRESET_NAME[p].toLowerCase()} preset, until a session sends the game’s tyre data`}</span><button class="btn sm ghost" data-act="tyre-presets" data-fmt="${T.fmt}" data-p="${p}">Edit presets</button></div></div>
    <div class="panel-b"><div class="ta-head"><span class="ta-name">${PRESET_NAME[p]}</span><span>Tyre allocation</span>
      <button class="icon-btn sm" data-act="tyre-preset" data-round="${r.id}" data-v="${TYRE_PRESETS[(i + 2) % 3]}" title="Previous preset">${ICON.left}</button><button class="icon-btn sm" data-act="tyre-preset" data-round="${r.id}" data-v="${TYRE_PRESETS[(i + 1) % 3]}" title="Next preset">${ICON.right}</button>
      ${counts}<span class="muted" style="font-size:12px">${T.fmt === 'sprint' ? 'sprint weekend' : 'normal weekend'}</span></div>
      <div class="ta-cols">${cols}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">↺ returned. ${T.fmt === 'sprint' ? 'Everything but the race, Q1 and Q2 sets goes back, each once its session is over' : 'The practice sets go back after the last practice session, and the Q3 set after qualifying'}. Tap a set to mark it returned, or to bring it back, if the game handled it differently. The race strategy only uses sets you still have, and a used set starts its stint already worn.</p></div></div>`;
}
/** The presets editor: the sets for each kind of weekend, and where each preset puts them. */
function tyrePresetsModal() {
  const c = career(); const fmt = ui.tpFmt || 'normal'; const p = ui.tpPreset || 'balanced';
  const A = countsOf(c, fmt); const plan = planOf(c, fmt, p);
  const placed = {}; for (const k of TYRE_COLS[fmt]) for (const cp of plan[k]) placed[cp] = (placed[cp] || 0) + 1;
  const off = DRY.filter(cp => (placed[cp] || 0) !== (A[cp] || 0));
  const chip = (cp, k, j) => `<button class="tset" style="--tc:${COMPOUNDS[cp][2]}" data-act="tyre-cycle" data-fmt="${fmt}" data-p="${p}" data-k="${k}" data-j="${j}" title="Tap to change the compound (after hard, the set is removed)"><b>${COMPOUNDS[cp][0]}</b></button>`;
  modal(`<div class="modal-h"><h2>Tyre allocation presets</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div>
    <div class="modal-b stack">
      <div class="row" style="gap:8px"><div class="seg">${[['normal', 'Normal weekend'], ['sprint', 'Sprint weekend']].map(([v, l]) => `<button data-act="tp-fmt" data-v="${v}" class="${fmt === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div><span class="label">Sets for a ${fmt} weekend (every preset)</span><div class="row" style="gap:12px">${DRY.map(cp => `<label class="row" style="gap:6px">${tyreChip(cp)} <input type="number" min="0" max="13" value="${A[cp]}" data-ch="tyre-count" data-fmt="${fmt}" data-c="${cp}" style="width:60px"></label>`).join('')}</div></div>
      <div class="row" style="gap:8px"><div class="seg">${TYRE_PRESETS.map(v => `<button data-act="tp-preset" data-v="${v}" class="${p === v ? 'on' : ''}">${PRESET_NAME[v]}</button>`).join('')}</div></div>
      <div class="ta-cols">${TYRE_COLS[fmt].map(k => `<div class="ta-col"><span class="ta-h">${k}</span><div class="ta-sets">${plan[k].map((cp, j) => chip(cp, k, j)).join('')}</div><button class="btn sm ghost" data-act="tyre-add" data-fmt="${fmt}" data-p="${p}" data-k="${k}" title="Add a set to ${k}">+</button></div>`).join('')}</div>
      ${off.length ? `<div class="callout">This preset places ${DRY.map(cp => `${placed[cp] || 0} ${COMPOUNDS[cp][1].toLowerCase()}`).join(', ')}, but a ${fmt} weekend has ${DRY.map(cp => `${A[cp]} ${COMPOUNDS[cp][1].toLowerCase()}`).join(', ')}.</div>` : ''}
      <p class="muted" style="font-size:12px;margin:0">Match these to the game’s Tyre Allocation screen once and every weekend with this preset follows them. Tap a set to change its compound (after hard it’s removed); + adds a soft. On a normal weekend the practice and Q3 sets go back; on a sprint weekend everything but the race, Q1 and Q2 sets.</p>
      <div class="row"><button class="btn sm ghost" data-act="tyre-presets-reset" data-fmt="${fmt}" data-p="${p}">Back to the defaults for this preset</button></div></div>`);
}
/**
 * The quickest plans for a race of n laps, given the runs. loss: ms a stop costs. sets: the sets you have left, per
 * compound (their wear, freshest first): a plan can't use more sets of a compound than you have, and a used set starts
 * its stint as old as its wear makes it (so it is slower and has less life left).
 */
function optimalStrategies(runs, n, { loss = PIT_LOSS, sets = null, all = false } = {}) {
  const comps = Object.keys(runs).map(Number); const res = [];
  const life = (c) => Math.max(3, Math.min(n, runs[c].life ?? Math.round(n * 0.7)));
  const perLap = (c) => runs[c].wear ?? (runs[c].life ? WEAR_LIMIT / runs[c].life : null); // % wear a lap
  const age0 = (c, wr) => wr && perLap(c) ? wr / perLap(c) : 0; // laps a set's wear is worth
  const stint = (c, L, a = 0) => L * runs[c].base + runs[c].deg * (L * a + L * (L - 1) / 2);
  const seqs = (len) => len === 1 ? comps.map(c => [c]) : seqs(len - 1).flatMap(q => comps.map(c => [...q, c]));
  for (let stops = 1; stops <= 3; stops++) {
    if (stops === 3 && res.length) break;
    for (const seq of seqs(stops + 1)) {
      if (new Set(seq).size < 2) continue; // two different dry compounds, as the rules require
      // each stint's set: the next freshest of its compound, in order of use
      const occ = seq.map((c, i) => seq.slice(0, i).filter(x => x === c).length);
      if (sets && seq.some((c, i) => occ[i] >= (sets[c]?.length || 0))) continue; // not enough sets of it left
      const wears = seq.map((c, i) => sets?.[c]?.[occ[i]] ?? 0); const a0 = seq.map((c, i) => age0(c, wears[i]));
      const lifeAt = (i) => Math.max(1, Math.floor(life(seq[i]) - a0[i]));
      let best = null;
      const step = stops === 3 ? 2 : 1;
      const tryLens = (lens) => { if (lens.some((L, i) => L < 1 || L > lifeAt(i))) return; const tt = lens.reduce((a, L, i) => a + stint(seq[i], L, a0[i]), 0) + stops * loss; if (!best || tt < best.t) best = { t: tt, lens: [...lens] }; };
      if (stops === 1) for (let a = 1; a < n; a++) tryLens([a, n - a]);
      else if (stops === 2) for (let a = 1; a < n - 1; a++) for (let b = 1; a + b < n; b++) tryLens([a, b, n - a - b]);
      else for (let a = 1; a < n - 2; a += step) for (let b = 1; a + b < n - 1; b += step) for (let c = 1; a + b + c < n; c += step) tryLens([a, b, c, n - a - b - c]);
      if (best) {
        best.windows = best.lens.slice(0, -1).map((_, j) => {
          const at = best.lens.slice(0, j + 1).reduce((a, b) => a + b, 0); let lo = at, hi = at;
          for (let d = -20; d <= 20; d++) {
            const L2 = [...best.lens]; L2[j] += d; L2[j + 1] -= d;
            if (L2.some((L, i) => L < 1 || L > lifeAt(i))) continue;
            const tt = L2.reduce((a, L, i) => a + stint(seq[i], L, a0[i]), 0) + stops * loss;
            if (tt - best.t <= 2500) { lo = Math.min(lo, at + d); hi = Math.max(hi, at + d); }
          }
          return [lo, hi];
        });
        res.push({ stops, seq, ...best, wears });
      }
    }
  }
  // the same stints in another order time the same (fuel is left out): keep one of them
  const seen = new Set();
  return res.sort((a, b) => a.t - b.t).filter(p => { const k = p.seq.map((c, i) => c + ':' + p.lens[i]).sort().join(); return !seen.has(k) && seen.add(k); }).slice(0, all ? Infinity : 3);
}
/*
  Race day: the plan that finishes highest, not the one quickest on paper. Where passing is hard (Monaco), an extra
  stop that's quicker on paper drops you behind cars you then can't get past, so it plays out slower. Each of your
  candidate plans (the three quickest, and the quickest with each number of stops) is raced 300 times with the live
  race's model (13-live-race.js, simRace): the grid from qualifying, or before it in the order of everyone's quickest
  practice lap; each car at its own pace (its quickest practice lap against the field's) on the grid's quickest plan,
  its stop a lap or two either way; passing as hard as the track's overtaking difficulty. The plans are ranked by the
  average finishing place, the race time breaking near ties. Each keeps its odds: { mean, mode, pMode, best, worst, from }.
*/
const START_GAP = 300; // ms between cars after the first lap, in grid order
const _raceDay = new Map();
function raceDayField(s, r) {
  const w = s.weekends[r.id]; const Q = w?.sessions?.Q; const drivers = new Set([PLAYER]);
  for (const k of strategyKeys(s, r).keys) { const g = w?.sessions?.[k]?.game; if (g?.laps && !w.sessions[k].estimated) Object.keys(g.laps).forEach(d => drivers.add(d)); }
  const ref = {}; for (const d of drivers) { const x = Object.values(practiceRuns(s, r, d))[0]; if (x?.ref && isFinite(x.ref)) ref[d] = x.ref; }
  if (ref[PLAYER] == null) return null;
  const med = median(Object.values(ref));
  let order, from;
  if (Q?.done && Q.results?.some(x => x.d === PLAYER)) { order = Q.results.filter(x => !OUT.includes(x.st)).map(x => x.d); from = 'qualifying'; }
  else { order = [...drivers].filter(d => ref[d] != null).sort((a, b) => ref[a] - ref[b]); from = 'practice'; }
  if (!order.includes(PLAYER) || order.length < 2) return null;
  return { order, from, off: (d) => ref[d] != null ? Math.max(-2500, Math.min(2500, ref[d] - med)) : 0 };
}
/** A plan as planLaps takes it: the first stint, then the rest. */
function planAsLive(runs, p) {
  const perLap = runs[p.seq[0]]?.wear ?? (runs[p.seq[0]]?.life ? WEAR_LIMIT / runs[p.seq[0]].life : null);
  const age = p.wears?.[0] && perLap ? p.wears[0] / perLap : 0;
  return { cur: p.seq[0], age, p: { k: p.lens[0], stints: p.seq.slice(1).map((c, i) => ({ c, L: p.lens[i + 1], wear: p.wears?.[i + 1] || 0 })) } };
}
/** Your plans for the race, best predicted finish first (with .odds), or the quickest on paper when there's no field to race. */
function racePlans(c, s, r, runs, n, opts = {}) {
  const quick = optimalStrategies(runs, n, opts); if (!quick.length) return quick;
  let F = null, grid = null; try { F = raceDayField(s, r); grid = strategyRuns(s, r).grid; } catch { F = null; }
  const gp = F && Object.keys(grid).length >= 2 ? optimalStrategies(grid, n, { loss: opts.loss })[0] : null;
  if (!F || !gp) return quick;
  const every = optimalStrategies(runs, n, { ...opts, all: true });
  const cands = [...quick]; for (const p of every) if (!cands.some(q => q.stops === p.stops)) cands.push(p);
  const pass = overtakeOf(c, trackOf(r)).p; const loss = opts.loss ?? PIT_LOSS;
  const sig = (p) => p.seq.map((x, i) => x + ':' + p.lens[i] + ':' + (p.wears?.[i] || 0)).join(',');
  const key = `${s.index}:${r.id}:${F.from}:${F.order.join()}:${pass}:${loss}:${n}:${sig(gp)}:${cands.map(sig).join('|')}:${Object.values(runs).map(x => Math.round(x.base) + '/' + Math.round(x.deg)).join()}`;
  let odds = _raceDay.get(key);
  if (!odds) {
    // the others: the grid's quickest plan at their own pace, the stop a lap or two either way
    const L0 = planAsLive(grid, gp); const me = F.order.indexOf(PLAYER);
    const ok = (dk) => dk === 0 || (L0.p.k + dk >= 1 && L0.p.k + dk < n && L0.p.stints[0].L - dk >= 1);
    const rivalV = RIVAL_JITTER.filter(([dk]) => ok(dk)).map(([dk, w]) => ({ w, ...planLaps(grid, L0.cur, 0, { k: L0.p.k + dk, stints: L0.p.stints.map((y, k) => k === 0 ? { ...y, L: y.L - dk } : y) }, n, loss) }));
    const cars = F.order.map((d, i) => i === me ? null : { g: i * START_GAP, V: rivalV.map(v => ({ w: v.w, laps: v.laps.map(ms => ms + F.off(d)), pits: v.pits })) }).filter(Boolean);
    cars.forEach(x => { const tot = x.V.reduce((a, v) => a + v.w, 0); let acc = 0; x.V.forEach(v => { acc += v.w / tot; v.cum = acc; }); });
    odds = cands.map(p => {
      const P = planAsLive(runs, p); const mine = { g: me * START_GAP, ...planLaps(runs, P.cur, P.age, P.p, n, loss) };
      const dist = Array(cars.length + 2).fill(0);
      for (let run = 0; run < SIM_RUNS; run++) {
        const rnd = mulberry(`raceday-${run}`);
        const all = [mine, ...cars.map(x => { const u = rnd(); const v = x.V.find(v => u <= v.cum) || x.V[x.V.length - 1]; return { g: x.g, laps: v.laps, pits: v.pits }; })];
        dist[simRace(all, n, pass, rnd).indexOf(0) + 1]++;
      }
      const D = dist.map(v => v / SIM_RUNS); const seen = D.map((v, k) => v >= 0.01 ? k : null).filter(v => v); const mode = D.indexOf(Math.max(...D));
      return { mean: D.reduce((a, v, k) => a + v * k, 0), mode, pMode: D[mode], best: Math.min(...seen), worst: Math.max(...seen), from: F.from, start: me + 1 };
    });
    _raceDay.set(key, odds); if (_raceDay.size > 20) _raceDay.delete(_raceDay.keys().next().value);
  }
  return cands.map((p, i) => ({ ...p, odds: odds[i] })).sort((a, b) => Math.abs(a.odds.mean - b.odds.mean) < 0.05 ? a.t - b.t : a.odds.mean - b.odds.mean).slice(0, 3);
}
/** One strategy block: the quickest plans and the numbers behind them. */
function strategyBlock(title, runs, n, note, opts = {}) {
  const plans = opts.plans || optimalStrategies(runs, n, opts); const minT = Math.min(...plans.map(p => p.t)); const O = plans[0]?.odds;
  const fmtGap = (ms) => ms < 50 ? (O ? 'Quickest on paper' : 'Fastest') : `+${(ms / 1000).toFixed(1)} s${O ? ' on paper' : ''}`;
  const oddsTxt = (o) => o ? ` · likely P${o.mode} (${Math.round(o.pMode * 100)}%), P${o.mean.toFixed(1)} on average` : '';
  return `<div class="panel-b stack" style="gap:8px;border-top:1px solid var(--line)"><div class="row" style="justify-content:space-between"><span class="label" style="margin:0">${esc(title)}</span><span class="muted" style="font-size:12px">${esc(note)}</span></div>
    ${plans.length ? `<div class="strat-bars">${plans.map((p, i) => { let lap = 0; const st = p.seq.map((cp, k) => { const from = lap + 1; lap += p.lens[k]; return { c: cp, from, to: lap }; }); const word = ['', 'one', 'two', 'three'][p.stops] + '-stopper'; const name = O && i === 0 ? `<b>Best finish</b> ${word}` : O && p.t === minT ? `<b>Quickest on paper</b> ${word}` : i === 0 ? `<b>The quickest</b> ${word}` : p.t - plans[0].t < 3000 ? `<b>Very close</b> ${word}` : p.stops > plans[0].stops ? `<b>Aggressive</b> ${word}` : p.stops < plans[0].stops ? `<b>Conservative</b> ${word}` : `<b>Alternative</b> ${word}`; const used = opts.sets && p.wears.some(x => x > 0) ? `<small class="muted strat-sets">${p.seq.map((cp, k) => `${p.wears[k] ? `used ${COMPOUNDS[cp][1].toLowerCase()} (${p.wears[k]}%)` : `new ${COMPOUNDS[cp][1].toLowerCase()}`}`).join(' → ')}</small>` : ''; return `<div class="strat-row">${stintBar(st, n, { windows: p.windows })}<div class="strat-name"><span>${name}</span><small class="muted">${fmtGap(p.t - minT)}${oddsTxt(p.odds)}</small></div>${used}</div>`; }).join('')}</div>` : '<div class="muted" style="font-size:13px">No plan fits: on these runs the tyres would not last the distance.</div>'}
    ${O ? `<p class="muted" style="font-size:12px;margin:0">Ranked by where each plan is likely to finish, not its time on paper: the race run ${SIM_RUNS} times from P${O.start}${O.from === 'qualifying' ? ' on the grid' : ', your place on a grid ordered by everyone’s quickest practice lap (qualifying will replace it)'}, the others on the grid’s quickest plan, and passing as hard as it is here (${100 - Math.round(overtakeOf(career(), opts.tid).p * 100)}% overtaking difficulty). An extra stop that’s quicker on paper can finish lower when it drops you behind cars you can’t get past.</p>` : ''}
    <div class="table-wrap"><table><thead><tr><th>Tyre</th><th class="num">Pace</th><th class="num">Fall-off / lap</th><th class="num">Wear / lap</th><th class="num">Life</th></tr></thead><tbody>
      ${DRY.filter(cp => runs[cp]).map(cp => { const x = runs[cp]; return `<tr><td>${tyreChip(cp)} ${COMPOUNDS[cp][1]}${x.src ? `<div class="muted" style="font-size:11px">${esc(x.src)}</div>` : ''}</td><td class="num mono">${fmtLap(x.base)}${x.paceNote ? `<div class="muted" style="font-size:11px;font-family:var(--font-body)">${esc(x.paceNote)}</div>` : ''}</td><td class="num">+${(x.deg / 1000).toFixed(3)} s${x.degNote ? `<div class="muted" style="font-size:11px">${esc(x.degNote)}</div>` : ''}</td><td class="num">${x.wear != null ? x.wear.toFixed(1) + '%' : '–'}${x.wearNote ? `<div class="muted" style="font-size:11px">${esc(x.wearNote)}</div>` : ''}</td><td class="num">${x.life ? plural(x.life, 'lap') : '–'}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}
/** Dashboard: the best strategy for the next race, from this weekend's practice (the grid's, then yours). Each needs
 *  at least two dry compounds with three or more consecutive clean laps. */
/*
  Fuel to carry. Each session logged from F1 25 keeps the fuel in every car's tank at the end of each lap, so a lap's
  burn is the drop from one lap to the next. Only proper laps count (a time within 7% of the driver's typical lap in
  that session: out-laps, in-laps and slow laps burn less), from this weekend's practice and the sprint, and the burn
  is their average (any more than a quarter off the middle one left out). The fuel to carry is that times the laps,
  plus half a lap to spare.
*/
const FUEL_SPARE_LAPS = 0.5;
/** A driver's fuel burn a lap from this weekend: { kg, laps, from: [session keys] } or null. */
function fuelBurn(s, r, id) {
  const w = s.weekends[r.id]; const drops = []; const from = [];
  for (const k of RUN_KEYS) {
    const sd = w?.sessions?.[k]; const g = sd?.game; if (!g || sd.estimated) continue;
    const F = g.fuel?.[id] || [], L = g.laps?.[id] || []; const mid = median(L.map(l => l?.[0]).filter(Boolean)); if (!mid) continue;
    let n = 0;
    for (let i = 1; i < F.length; i++) {
      const d = F[i - 1] != null && F[i] != null ? F[i - 1] - F[i] : null; const ms = L[i]?.[0];
      if (d != null && d > 0.2 && d < 5 && ms && ms < mid * 1.07) { drops.push(d); n++; }
    }
    if (n) from.push(k);
  }
  if (drops.length < 3) return null;
  const m = median(drops); const ok = drops.filter(d => Math.abs(d - m) <= m * 0.25);
  return { kg: avg(ok), laps: ok.length, from };
}
/** The sprint's laps: as the game ran it, else a third of the race (as F1 25's sprints are). */
const sprintLaps = (s, r) => s.weekends[r.id]?.sessions?.SPR?.game?.totalLaps || Math.round(raceLaps(s, r.id) / 3);
/** Fuel to carry for the race (and the sprint, when it's still to come), for each of your drivers. */
function fuelPanel(c, s, r, ids) {
  const w = s.weekends[r.id] || {}; const races = [['Race', raceLaps(s, r.id)]];
  if (r.sprint && !w.sessions?.SPR?.done) races.unshift(['Sprint', sprintLaps(s, r)]);
  const rows = ids.map(id => ({ id, B: fuelBurn(s, r, id) }));
  const kg = (v) => `${v.toFixed(1)} kg`;
  const head = `<div class="panel-h"><h2>Fuel to carry</h2><span class="muted" style="font-size:12px">${esc(r.name)} · from practice${r.sprint ? ' and the sprint' : ''}</span></div>`;
  if (!rows.some(x => x.B)) return `<div class="panel">${head}<div class="panel-b muted" style="font-size:13px">No fuel figures yet: they come from your laps in practice logged from F1 25 (three proper laps or more).</div></div>`;
  return `<div class="panel">${head}<div class="panel-b stack" style="gap:10px">
    ${rows.map(({ id, B }) => `<div class="fuel-row">${ids.length > 1 ? `<b class="fuel-who">${esc(dName(s, id))}</b>` : ''}
      ${B ? `<div class="fuel-burn"><span class="label">Burn</span><b>${B.kg.toFixed(2)} kg</b><span class="muted">a lap, from ${plural(B.laps, 'lap')} in ${esc(listJoin(B.from.map(k => SESSION_SHORT[k] || k)))}</span></div>
        ${races.map(([label, n]) => `<div class="fuel-need"><span class="label">${label} · ${plural(n, 'lap')}</span><b>${kg(B.kg * (n + FUEL_SPARE_LAPS))}</b><span class="muted">${kg(B.kg * n)} for the distance + ${kg(B.kg * FUEL_SPARE_LAPS)} spare</span></div>`).join('')}`
        : '<span class="muted" style="font-size:13px">No practice laps with fuel figures yet.</span>'}</div>`).join('')}
    <p class="muted" style="font-size:12px;margin:0">Your burn a lap times the laps, plus half a lap to spare. Driving the formation lap uses fuel too: about another lap’s worth.</p></div></div>`;
}
function strategyAdvicePanel(c, s) {
  const r = nextRound(s); if (!r || isHist(s)) return '';
  const anyPractice = RUN_KEYS.some(k => s.weekends[r.id]?.sessions?.[k]?.game && !s.weekends[r.id].sessions[k].estimated);
  const head = `<div class="panel-h"><h2>Race strategy</h2><span class="muted" style="font-size:12px">${esc(r.name)} · from practice${r.sprint ? " and the sprint" : ""}</span></div>`;
  if (!anyPractice) return `<div class="panel">${head}<div class="panel-b muted" style="font-size:13px">No practice logged from F1 25 for ${esc(r.name)} yet. Run practice with telemetry on and the best strategy appears here: it needs at least three consecutive laps on two dry compounds.</div><div class="panel-b" style="font-size:13px">${overtakeRow(c, trackOf(r))}</div></div>`;
  const n = raceLaps(s, r.id); const tid = trackOf(r); const PL = pitLoss(c, tid); const SL = setsLeft(c, s, r);
  const { grid, mine } = strategyRuns(s, r); const SK = strategyKeys(s, r);
  const names = (runs) => listJoin(DRY.filter(cp => runs[cp]).map(cp => COMPOUNDS[cp][1].toLowerCase()));
  const short = (title, runs, who) => `<div class="panel-b muted" style="font-size:13px;border-top:1px solid var(--line)"><span class="label">${title}</span>Not enough ${who} yet: it needs at least three consecutive laps on two dry compounds.${Object.keys(runs).length ? ` So far: ${names(runs)}.` : ''}</div>`;
  // a plan needs two tyres someone actually ran (a filled-in tyre can complete the set, not start it)
  const enough = (runs) => Object.values(runs).filter(x => !x.src || x.src.startsWith('from')).length >= 2 && Object.keys(runs).length >= 2;
  return `<div class="panel">${head}
    ${SK.dropped.length ? `<div class="panel-b"><div class="callout">${esc(listJoin(SK.dropped.map(x => SESSION_SHORT[x.k] || x.k)))} left out: your ${COMPOUNDS[SK.dropped[0].c][1].toLowerCase()}s wore ${SK.dropped[0].a.toFixed(1)}% a lap there against ${SK.dropped[0].b.toFixed(1)}% in ${SESSION_SHORT[SK.dropped[0].j] || SK.dropped[0].j}, so the tyre-wear setting probably changed. Only the later sessions count, for you and the grid.</div></div>` : ''}
    ${enough(grid) ? strategyBlock('From the whole grid', grid, n, `long runs from ${plural(Math.max(0, ...Object.values(grid).map(x => x.drivers || 0)), 'driver')}`, { loss: PL.green }) : short('From the whole grid', grid, 'long runs from the grid')}
    ${enough(mine) ? strategyBlock('From your runs', mine, n, 'your car, your driving, the sets you have left', { loss: PL.green, sets: SL.sets, tid, plans: racePlans(c, s, r, mine, n, { loss: PL.green, sets: SL.sets }) }) : short('From your runs', mine, 'of your own running')}
    <div class="panel-b muted" style="font-size:12px;border-top:1px solid var(--line)">${plural(n, 'lap')} at your race distance. A tyre is done at ${WEAR_LIMIT}% wear. Pace is on an empty tank and without extra boost (sessions logged from 3.4 on), so runs on different fuel loads compare fairly; a run on a set that was already worn counts as the new set it was. Fuel burn is the same for every plan, so it is left out of the totals.
      <div class="row pit-loss" style="gap:8px;margin-top:6px;flex-wrap:wrap"><span>Pit loss at ${esc(D.TRACKS[tid]?.circuit || r.name)}${PL.learned ? ` (from your last race here, ${plural(PL.learned.stops, 'stop')})` : PL.own ? ' (yours)' : ''}:</span>${[['green', 'green flag'], ['vsc', 'VSC'], ['sc', 'safety car']].map(([k, l]) => `<label class="row" style="gap:4px"><input type="number" step="0.5" min="0" max="60" value="${(PL[k] / 1000).toFixed(1)}" data-ch="pit-loss" data-track="${tid}" data-k="${k}" style="width:64px"> s ${l}</label>`).join('')}${PL.own ? `<button class="btn sm ghost" data-act="pit-loss-reset" data-track="${tid}">Default</button>` : ''}</div>
      ${overtakeRow(c, tid)}</div></div>`;
}

/* ---------------------------------------------------------------- wet weather */
/*
  When to change between slicks, intermediates and wets. The game's rain figure (the forecast for now, in %) climbs
  ahead of the track: the track takes a few laps to get wet, and longer to dry. So the call is made on the lap times:
  how much slower than dry each group of cars is running. Slicks give way to inters once they're about as slow as
  inters would be (the crossover), and inters give way back to slicks the other way round. Each track learns its own
  crossovers from every race recorded there (São Paulo 2026: inters at slicks ~9% off and 60% rain; slicks back at
  inters ~13% off, rain falling through ~60%); a track without data uses those as the default.
*/
const WET_DEFAULT = { toInter: { slow: 9, rain: 60 }, toSlick: { slow: 13, rain: 58 }, wets: { rain: 92, slow: 18 } };
const isSlick = (cp) => DRY.includes(cp);
/** A track's crossovers: what it has learned, else the default. { toInter, toSlick, wets, n, own } */
function wetModel(c, tid) {
  const m = c?.wetModel?.[tid];
  return m?.n ? { ...WET_DEFAULT, ...m, own: true } : { ...WET_DEFAULT, n: 0, own: false };
}
/**
 * What a recorded race says about the crossovers: per lap the rain and how far off dry the cars on each tyre were (a
 * car's dry pace: its best clean laps on slicks before any rain). The slick-to-inter crossover is the slowdown the
 * first inters ran at, with the rain when slicks first got that slow; the way back, the slowdown the first slicks ran
 * at, with the rain when inters got that slow. D: a recording (samples, laps). { toInter?, toSlick? } or null.
 */
function learnWet(D) {
  const S = D?.samples || []; if (!S.length) return null;
  const tyre = {}, rainAt = {}; let w = null;
  for (const s of S) {
    if (s.w) w = s.w; const lead = Math.max(0, ...s.f.map(x => x[2] || 0));
    const f0 = w?.forecast?.find(f => f.session === D.meta.sessionType && f.at === 0); if (lead && f0) rainAt[lead] = f0.rain;
    for (const x of s.f) if (x[2] > 0 && x[9] >= 0) (tyre[x[0]] ||= {})[x[2]] = x[9];
  }
  if (!Object.values(rainAt).some(v => v >= 40)) return null; // never properly wet
  const med = (a) => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[Math.floor(b.length / 2)] : null; };
  const dry = {};
  for (const [i, laps] of Object.entries(D.laps || {})) {
    const v = laps.map((l, k) => l && l[0] && (l[1] & 1) && isSlick(tyre[i]?.[k + 1]) && (rainAt[k + 1] ?? 100) < 30 ? l[0] : null).filter(Boolean).sort((a, b) => a - b).slice(0, 5);
    if (v.length >= 2) dry[i] = med(v);
  }
  const n = D.meta.totalLaps || Math.max(...Object.keys(rainAt).map(Number)); const per = [];
  for (let lap = 2; lap <= n; lap++) {
    const g = { slick: [], inter: [] };
    for (const [i, laps] of Object.entries(D.laps || {})) {
      const l = laps[lap - 1], cp = tyre[i]?.[lap]; if (!l?.[0] || !dry[i] || cp == null || tyre[i]?.[lap - 1] !== cp) continue; // no stop laps
      const r = l[0] / dry[i]; if (r > 1.4) continue; // a safety car or an incident
      if (isSlick(cp)) g.slick.push(r); else if (cp === 7) g.inter.push(r);
    }
    per[lap] = { rain: rainAt[lap], slick: g.slick.length ? (med(g.slick) - 1) * 100 : null, inter: g.inter.length ? (med(g.inter) - 1) * 100 : null };
  }
  const out = {};
  const firstInter = per.findIndex(p => p && p.inter != null);
  if (firstInter > 0) {
    const X = per[firstInter].inter; const at = per.findIndex((p, k) => k <= firstInter && p?.slick != null && p.slick >= X);
    if (at > 0) out.toInter = { slow: Math.round(X * 10) / 10, rain: per[at].rain ?? WET_DEFAULT.toInter.rain };
    const back = per.findIndex((p, k) => k > firstInter && p?.slick != null && p.slick < 30);
    if (back > 0) { const Y = per[back].slick; let k = back - 1; while (k > firstInter && !(per[k]?.inter != null && per[k].inter >= Y)) k--; if (per[k]?.inter != null) out.toSlick = { slow: Math.round(Y * 10) / 10, rain: per[k].rain ?? WET_DEFAULT.toSlick.rain }; }
  }
  return Object.keys(out).length ? out : null;
}
/** Folds what a race taught into the track's crossovers (an average over every race learned from). */
function addWet(c, tid, got) {
  if (!got) return false; const M = ((c.wetModel ||= {})[tid] ||= { n: 0 }); const n = M.n;
  const mix = (a, b) => a ? { slow: Math.round((a.slow * n + b.slow) / (n + 1) * 10) / 10, rain: Math.round((a.rain * n + b.rain) / (n + 1)) } : b;
  if (got.toInter) M.toInter = mix(M.toInter, got.toInter); if (got.toSlick) M.toSlick = mix(M.toSlick, got.toSlick);
  M.n = n + 1; return true;
}
/** Learns from every recording of this career not learned from yet (a race is loaded, read and let go, one at a time). */
async function learnWetFromReplays() {
  const c = career(); if (!c || !window.api?.replays || learnWetFromReplays.busy) return; learnWetFromReplays.busy = true;
  try {
    const list = await window.api.replays.list(); const seen = new Set(c.wetSeen || []); let changed = false;
    for (const x of list || []) {
      if (seen.has(x.key) || x.sessionType < 15 || !x.done) continue;
      const tid = gameTrack(x.track); if (!tid) continue;
      const D = await window.api.replays.load(x.key); seen.add(x.key);
      if (D && addWet(c, tid, learnWet(D))) changed = true;
    }
    c.wetSeen = [...seen]; store.save(); if (changed) render();
  } catch (e) { console.warn(e); } finally { learnWetFromReplays.busy = false; }
}
/**
 * The compound a car was on for lap n, or null for a lap in or out of the pits or one not known yet. The set on the car
 * counts from its age (a stop shows on the car before it's logged: at São Paulo the new inters were put on the last
 * laps of the slicks they replaced); earlier laps go by the stops logged.
 */
function tyreOnLap(L, x, n) {
  const start = (x.lap || 0) - (x.age || 0); // the set's first lap: its out-lap
  if (n > start) return x.c; if (n >= start - 1) return null;
  const pl = L.pitLaps?.[x.i] || [], used = L.used?.[x.i] || []; const k = pl.findIndex(q => n <= q);
  return k < 0 ? null : (used[k] ?? null);
}
/**
 * How far off dry each group of cars ran on each of the last few laps (median %, by tyre: slick, inter, wet). Laps in
 * and out of the pits, behind a safety car or VSC, or far off (an incident) are left out: the first inter laps at
 * São Paulo were out-laps 15% off, which made inters look slower than the slicks they were about to beat.
 */
function wetPace(L, laps = 4) {
  // only laps most of the field has finished: a lap only the leaders have done reads off their few cars
  const done = L.field.filter(x => x.st === 2).map(x => (x.lap || 0) - 1).sort((a, b) => a - b); const top = (done[Math.floor(done.length / 2)] ?? 0) + 1; const out = [];
  const med = (a) => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[Math.floor(b.length / 2)] : null; };
  for (let n = Math.max(2, top - laps); n < top; n++) {
    const g = { slick: [], inter: [], wet: [] };
    for (const x of L.field) {
      const ref = L.dryRef?.[x.i]; if (!ref || x.st !== 2) continue;
      const l = liveLaps(x).find(q => q.n === n); if (!l?.valid) continue;
      const pl = L.pitLaps?.[x.i] || []; if (pl.includes(n) || pl.includes(n - 1) || (L.scLaps?.[x.i] || []).includes(n)) continue;
      const v = (l.ms / ref - 1) * 100; if (v > 40) continue;
      const cp = tyreOnLap(L, x, n); (isSlick(cp) ? g.slick : cp === 7 ? g.inter : cp === 8 ? g.wet : []).push(v);
    }
    // one car on its own is too little to go on
    out.push({ n, slick: g.slick.length >= 2 ? med(g.slick) : null, inter: g.inter.length >= 2 ? med(g.inter) : null, wet: g.wet.length >= 2 ? med(g.wet) : null });
  }
  return out;
}
/**
 * How far off dry the cars on slicks ran on every lap of the race so far (lap → median %), kept between updates. A
 * lap the whole field ran slow on was the track, not the tyres: at São Paulo the slicks lost 10% as the rain came,
 * which the dry plan read as wear and had you stopping early for mediums.
 */
function slickSlowByLap(L) {
  const mem = L.mem || liveErs || {}; const top = Math.max(0, ...L.field.map(x => x.lap || 0));
  const K = mem.slickSlow; if (K && K.uid === L.uid && K.top === top) return K.by;
  const by = {}; for (const p of wetPace(L, top)) if (p.slick != null) by[p.n] = p.slick;
  mem.slickSlow = { uid: L.uid, top, by }; return by;
}
const WET_LAP = 2.5; // % off dry across the slick runners: past this, a lap says more about the track than the tyres
/** A group's latest figure and its trend (% a lap, over the last three laps it ran). */
function wetTrend(P, k) {
  const pts = P.filter(p => p[k] != null).map(p => [p.n, p[k]]); if (!pts.length) return { v: null, d: 0 };
  const t = pts.slice(-3); let d = 0;
  if (t.length >= 2) { const mx = t.reduce((a, p) => a + p[0], 0) / t.length, my = t.reduce((a, p) => a + p[1], 0) / t.length; const sxx = t.reduce((a, p) => a + (p[0] - mx) ** 2, 0); d = sxx ? t.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx : 0; }
  return { v: pts[pts.length - 1][1], d };
}
/**
 * The weather call in a live race: the rain now and ahead, how far off dry the slick and inter runners are, and what to
 * do on the tyre you're on. A change is called for the lap when the tyre you're on would be slower next time round
 * than the other (the trend counts: slicks losing 2% a lap as the rain builds), and only if it wins back the stop over
 * the laps that follow; with no one on the other tyre yet, the track's crossover stands in for it. A red flag is a free
 * tyre change. { rain, ahead: [{ at, rain }], slick, inter, text, cls, tyre }
 */
function wetCall(c, s, r, L, me, loss) {
  const W = L.weather; if (!W) return null;
  const fc = (W.forecast || []).filter(x => x.session === L.sessionType);
  const rain = fc.find(x => x.at === 0)?.rain ?? null; const ahead = fc.filter(x => x.at > 0 && x.at <= 30);
  const M = wetModel(c, trackOf(r));
  const P = wetPace(L); const S = wetTrend(P, 'slick'), I = wetTrend(P, 'inter');
  // the rain building: the forecast ahead wetter than now
  const rising = rain != null && ahead.some(x => x.rain > rain + 2);
  // just after your own stop, going straight back needs a clear case (the other tyre 3% a lap quicker): the set you
  // came off is still warm on the cars that stayed out, yours isn't
  const fresh = (me.age ?? 9) < 3 && (me.stops || 0) > 0; const need = fresh ? 3 : 0;
  const slick = S.v, inter = I.v;
  const onSlick = isSlick(me.c), onInter = me.c === 7;
  const ref = L.dryRef?.[me.i] || 90000; const left = Math.max(0, (L.totalLaps || 50) - me.lap);
  const span = Math.min(left, 10);
  // the time a change wins back over the laps ahead (each lap's gap from the trends), against what the stop costs
  const won = (gap0, d) => { let t = 0; for (let j = 1; j <= span; j++) t += Math.max(-10, Math.min(30, gap0 + d * j)); return t / 100 * ref; };
  const soon = (thr, rising) => { const f = ahead.find(x => rising ? x.rain >= thr : x.rain <= thr); return f ? f.at : null; };
  const secs = (pct) => (pct / 100 * ref / 1000).toFixed(1);
  let text = '', cls = '', tyre = null;
  // with no one on inters yet, slow slicks are only the track getting wet if rain is falling: with none, a slow lap
  // was something else (a safety car Pitwall didn't see, as when a race resumed under one at Shanghai)
  if (onSlick && slick != null && (inter != null || (W.now ?? 0) >= 3)) {
    // inters run about the crossover in these conditions until someone shows otherwise
    const iv = inter ?? M.toInter.slow; const dS = Math.max(0, S.d), dI = inter != null ? I.d : 0;
    const next = (slick + dS) - (iv + dI); // what inters would gain on the coming lap
    if (next > need + 0.5 && won(next, dS - dI) > (L.red ? 0 : loss)) { text = inter != null ? `Box for inters: they’re ${secs(next)} s a lap quicker` : `Box for inters: slicks are ${slick.toFixed(1)}% off dry${dS > 0.3 ? ` and losing ${dS.toFixed(1)}% a lap` : ''}`; cls = 'call'; tyre = 7; }
    else if (dS > 0.3 && iv > slick) { const k = Math.max(1, Math.ceil((iv - slick) / dS)); text = `Slicks losing ${dS.toFixed(1)}% a lap: inters in about ${k === 1 ? 'a lap' : `${k} laps`}`; cls = 'watch'; }
    else if (rising && rain >= M.toInter.rain - 10) { const m = soon(M.toInter.rain, true); text = m != null ? `Rain building: inters likely in about ${m} min` : `Rain ${rain}%: stay out on slicks for now`; cls = 'watch'; }
  } else if (onSlick && rising && rain >= M.toInter.rain - 10) { const m = soon(M.toInter.rain, true); text = m != null ? `Rain building: inters likely in about ${m} min` : `Rain ${rain}%: stay out on slicks for now`; cls = 'watch'; }
  else if (onInter) {
    const dI = Math.max(0, I.d);
    // no one on slicks yet: the crossover stands in for them once the rain is near it and easing past it (now, or in the next ten minutes)
    const drying = rain != null && rain <= M.toSlick.rain + 10 && (rain <= M.toSlick.rain || fc.some(x => x.at > 0 && x.at <= 10 && x.rain <= M.toSlick.rain));
    // (and, with no one on them yet, slicks come good about 1% a lap as a line dries: at São Paulo the first ran 13% off
    // and 11% two laps later, so the first to go gains, and the call can come with the next lap still about even)
    const sv = slick ?? (drying ? M.toSlick.slow : null); const dS = slick != null ? Math.min(0, S.d) : drying ? -1 : 0;
    const next = inter != null && sv != null ? (inter + dI) - (sv + dS) : null; // what slicks would gain on the coming lap
    if (next != null && next > need - (slick == null ? 1 : 0) && won(next, dI - dS) > (L.red ? 0 : loss)) { text = slick != null ? `Box for slicks: they’re ${secs(next)} s a lap quicker` : 'Box for slicks: the track is drying'; cls = 'call'; tyre = 17; }
    else if (rain != null && rain >= M.wets.rain && inter != null && inter >= M.wets.slow) { text = 'Standing water: full wets would be quicker'; cls = 'call'; tyre = 8; }
    else if (rain != null && rain <= M.toSlick.rain + 15) { const m = soon(M.toSlick.rain, false); text = m != null ? `Drying: slicks likely in about ${m} min` : 'Stay on inters'; cls = 'watch'; }
  }
  return { rain, ahead, slick, inter, text, cls, tyre, own: M.own, n: M.n };
}
/**
 * When the forecast brings the rain to where inters are needed (the track's crossover), in this session: minutes from
 * now, laps from now at your pace, and the lap it comes on. Null when it isn't coming, or is already here (raining, or
 * the forecast already past the crossover). The forecast's steps are minutes from now, with straight lines between.
 * { min, laps, lap, lapMs }
 */
function rainAhead(c, r, L, me) {
  const W = L?.weather; if (!W || !me || (W.now ?? 0) >= 3) return null;
  const fc = (W.forecast || []).filter(x => x.session === L.sessionType).sort((p, q) => p.at - q.at); if (fc.length < 2) return null;
  const thr = wetModel(c, trackOf(r)).toInter.rain; if (fc[0].rain >= thr) return null;
  let min = null;
  for (let k = 1; k < fc.length; k++) { const A = fc[k - 1], B = fc[k]; if (B.rain >= thr) { min = A.at + (B.at - A.at) * (thr - A.rain) / ((B.rain - A.rain) || 1); break; } }
  if (min == null) return null;
  // the race: your last few laps; practice and qualifying: your best (their other laps are out laps and cool-downs)
  const recent = median(liveLaps(me).filter(l => l.valid && l.ms > 30000).slice(-3).map(l => l.ms));
  const lapMs = (LIVE_KIND(L.sessionType) === 'race' ? recent || me.best : me.best || recent) || L.dryRef?.[me.i] || 90000;
  const frac = Math.min(0.99, Math.max(0, (me.dist || 0) / (L.lapLen || 5000))); const laps = min * 60000 / lapMs;
  return { min, laps, lap: me.lap + Math.floor(frac + laps), lapMs };
}
/**
 * The weather strategy: speculative, from the forecast. The rain at each lap to come (minutes turned into laps at the
 * car's pace, straight lines between the forecast's steps) and the track's crossovers say when inters go on and when
 * slicks come back, each with a window (the laps the rain takes to pass from 5 points under the crossover to 5 over).
 * Inters that won't last their stint get a second set. Null when no rain is expected and none is falling.
 * plan: the dry plan's stints to come ([{ c, L }]), kept up to the first change. { stints (to come), changes: [{ lap, to, from, until }] }
 */
function weatherPlan(c, r, L, me, plan) {
  const W = L.weather; if (!W) return null;
  const fc = (W.forecast || []).filter(x => x.session === L.sessionType).sort((p, q) => p.at - q.at); if (!fc.length) return null;
  const M = wetModel(c, trackOf(r)); const n = L.totalLaps || 50; const left = Math.max(0, n - me.lap + 1);
  const wetNow = !isSlick(me.c);
  if (!wetNow && Math.max(...fc.map(x => x.rain)) < M.toInter.rain - 10 && (W.now ?? 0) < 3) return null;
  const lapMs = median(liveLaps(me).slice(-3).map(l => l.ms)) || L.dryRef?.[me.i] || 90000;
  const rainAt = (j) => { const m = j * lapMs / 60000; const k = fc.findIndex(x => x.at >= m); if (k < 0) return fc[fc.length - 1].rain; if (k === 0) return fc[0].rain; const A = fc[k - 1], B = fc[k]; return A.rain + (B.rain - A.rain) * (m - A.at) / ((B.at - A.at) || 1); };
  const changes = []; let wet = wetNow;
  for (let j = 1; j < left; j++) {
    const v = rainAt(j);
    if (!wet && v >= M.toInter.rain) { wet = true; changes.push({ j, to: 7 }); }
    else if (wet && v <= M.toSlick.rain) { wet = false; changes.push({ j, to: 'dry' }); }
  }
  for (const ch of changes) { // the window: where the rain is within 5 points of the crossover
    const thr = ch.to === 7 ? M.toInter.rain : M.toSlick.rain; let a = ch.j, b = ch.j;
    while (a > 1 && Math.abs(rainAt(a - 1) - thr) <= 5) a--; while (b < left - 1 && Math.abs(rainAt(b + 1) - thr) <= 5) b++;
    ch.from = me.lap + a - 1; ch.until = me.lap + b - 1; ch.lap = me.lap + ch.j - 1;
  }
  if (!changes.length && !wetNow) return { stints: null, changes, quiet: true };
  // the stints to come: the dry plan up to the first change, then the weather's
  const out = []; let at = 0; // laps from now
  const first = changes[0]?.j ?? left;
  if (!wetNow) { let k0 = plan?.stints?.length && !(changes.length && plan.life != null && plan.life >= first) ? plan.k : left; const cur = Math.min(k0, first); out.push({ c: me.c, L: cur, now: true }); at = cur; for (const x of plan?.stints || []) { if (at >= first) break; const l = Math.min(x.L, first - at); out.push({ c: x.c, L: l }); at += l; } }
  else { out.push({ c: me.c, L: first, now: true }); at = first; }
  const interLife = me.c === 7 && me.age >= 2 && me.wear > 0 ? Math.floor(WEAR_LIMIT / (me.wear / me.age)) : 45;
  changes.forEach((ch, k) => {
    const end = changes[k + 1]?.j ?? left; const len = end - ch.j; if (len <= 0) return;
    if (ch.to === 7) { let rem = len; while (rem > 0) { const l = Math.min(rem, interLife); out.push({ c: 7, L: l }); rem -= l; } }
    else { const dry = plan?.stints?.length ? plan.stints[plan.stints.length - 1].c : DRY.includes(me.c) ? me.c : 17; out.push({ c: dry, L: len }); }
  });
  return { stints: out, changes };
}
/** On inters or wets: how long the set lasts at the wear so far, and whether a second set is needed to reach the flag. */
function wetStint(me, left) {
  const rate = me.age >= 2 && me.wear > 0 ? me.wear / me.age : null;
  const life = rate ? Math.max(0, Math.floor((WEAR_LIMIT - me.wear) / rate)) : null;
  return { c: me.c, rate, life, second: life != null && life < left - 1 ? life : null };
}
