/*
  Race Prediction, on the page: Current Weekend's fourth tab. The race plays in the 3D view like a replay (its tower,
  cameras, crews and miniboxes: the whole race is worked out ahead, so the miniboxes know what's coming, and worked out
  again after every change). Right-click a driver: the race stops and their menu opens; once something's picked it goes on.
  Under the view: the scenario and its saved versions, the odds, the grid, the weather and every driver's plan and pace.
*/
let PR = null; // { key, B, sc, seed, ver, sim, odds, pick, menu }
const prHere = () => ui.view === 'now' && ui.nowTab === 'predict';
const prKeyOf = (s, r) => `${s.index}:${r.id}`;
const prSaved = (c, s, r) => ((c.prSaved ||= {})[prKeyOf(s, r)] ||= []);
const prName = (s, d) => esc(lastName(dName(s, d)).toUpperCase());
const prTyre = (c) => `<span class="pr-ty pr-${PR_COMP[c] || 'M'}">${PR_COMP[c] || '?'}</span>`;

/** The prediction for the coming race: its state, made (or brought up to date with the weekend) here. */
function prState(c, s, r) {
  const B = prBase(c, s, r);
  if (!PR || PR.wk !== prKeyOf(s, r)) PR = { wk: prKeyOf(s, r), B, sc: prScenario(B), seed: 0, ver: 0, sim: null, odds: null, pick: 'typical', geo3d: false };
  else if (PR.B !== B) { PR.B = B; PR.sc.grid = PR.sc.grid.filter(d => B.drivers[d]); for (const d of B.grid) if (!PR.sc.grid.includes(d)) PR.sc.grid.push(d); PR.sim = null; PR.odds = null; }
  return PR;
}
/** Works the race out again (same run, same luck) and hands it to the replay, where it was. */
function prRace(c, keepT = true) {
  const P = PR, B = P.B; if (!P.seed) P.seed = P.odds?.typical || 1;
  P.sim = prRun(B, P.sc, P.seed); const geo = prGeo(c, B); P.geo3d = geo.from3d; P.geo = geo; P.ver++;
  const D = prRecording(B, P.sim, geo); D.meta.key += ':' + P.ver; const idOf = (i) => D.meta.ids[i];
  const T = keepT && RP?.pred ? Math.min(RP.T, D.samples[D.samples.length - 1].t) : 0, playing = keepT && RP?.pred ? RP.playing : false, speed = RP?.pred ? RP.speed : 1;
  RP = replayStateOf({ x: { key: D.meta.key }, s: B.s, r: B.r, k: 'R' }, D, idOf); Object.assign(RP, { pred: true, T, playing, speed });
  if (typeof r3TvReset === 'function') r3TvReset();
}
/** The odds for the scenario, worked out a few runs at a time so the page keeps moving. */
function prOddsLater() {
  const P = PR; if (!P || P.oddsRun) return; const want = JSON.stringify(P.sc) + P.B.key; if (P.oddsFor === want && P.odds) return;
  const fix = P.fixFrom > 1 ? { seed: P.seed, upto: P.fixFrom } : null; const run = P.oddsRun = { want }; const parts = [];
  const step = (k) => {
    if (PR !== P || P.oddsRun !== run) return; if (P.oddsFor === want && P.odds) { P.oddsRun = null; return; }
    parts.push(prOdds(P.B, P.sc, 50, 1 + k * 50, fix));
    if (k < SIM_RUNS / 50 - 1) { setTimeout(() => step(k + 1), 0); return; }
    // the six parts as one: every place's count, the mean, and the most typical run over all of them
    const ids = P.sc.grid, n = SIM_RUNS; const dist = Object.fromEntries(ids.map(d => [d, parts.reduce((a, o) => a.map((v, p) => v + (o.dist[d]?.[p] || 0)), new Array(ids.length + 1).fill(0))]));
    const mean = Object.fromEntries(ids.map(d => [d, dist[d].reduce((a, v, p) => a + v * p, 0) / n]));
    let typical = parts[0].typical, td = Infinity;
    for (const o of parts) { const e = prRun(P.B, P.sc, o.typical, fix).order.reduce((a, d, p) => a + Math.abs(p + 1 - mean[d]), 0); if (e < td) { td = e; typical = o.typical; } }
    const best = {}, worst = {}; for (const d of ids) { const b = parts.map(o => o.best[d]).filter(Boolean), w = parts.map(o => o.worst[d]).filter(Boolean); best[d] = b.sort((x, y) => x[0] - y[0])[0]?.[1]; worst[d] = w.sort((x, y) => y[0] - x[0])[0]?.[1]; }
    P.odds = { runs: n, dist, mean, typical, best, worst }; P.oddsFor = want; P.oddsRun = null; prKeep(P);
    if (!P.started && P.pick === 'typical' && P.seed !== typical) { P.seed = typical; prRace(career(), false); render(); return; }
    const el = document.getElementById('pr-odds'); if (el && prHere()) el.innerHTML = prOddsHtml(career(), P);
  };
  setTimeout(() => step(0), 30);
}
/** The forecast as it stood before the race (the odds with nothing changed), kept with the round: once the race is
 *  logged its debrief sets it beside what happened. Brought up to date each time it's worked out, so qualifying counts. */
function prKeep(P) {
  if (prChanges(P).length || P.fixFrom > 1 || !P.odds) return; const c = career(), O = P.odds, B = P.B; if (!c || B.s.weekends?.[B.r.id]?.sessions?.R?.done) return;
  const run = prRun(B, P.sc, O.typical), r2 = (v) => Math.round(v * 100) / 100;
  const K = { at: Date.now(), runs: O.runs, grid: B.gridFrom, mean: {}, win: {}, pod: {}, pts: {}, typical: run.order, stops: {} };
  for (const d of Object.keys(O.mean)) { const ds = O.dist[d]; K.mean[d] = r2(O.mean[d]); K.win[d] = r2((ds[1] || 0) / O.runs); K.pod[d] = r2(ds.slice(1, 4).reduce((a, v) => a + v, 0) / O.runs); K.pts[d] = r2(ds.slice(1, 11).reduce((a, v) => a + v, 0) / O.runs); }
  for (const [d, x] of Object.entries(run.cars)) K.stops[d] = [x.laps[0]?.c ?? null, ...x.stops.filter(q => !q.dtOnly).map(q => [q.lap, q.c])];
  const all = (c.prMade ||= {}), k = prKeyOf(B.s, B.r), was = all[k]; const same = was && JSON.stringify({ ...was, at: 0 }) === JSON.stringify({ ...K, at: 0 });
  if (!same) { all[k] = K; store.save(); }
}
/** Race Prediction beside the result, in the race debrief: where each driver was forecast against where they finished. */
function prVsHtml(c, s, r, sd) {
  const K = c.prMade?.[prKeyOf(s, r)]; if (!K || !sd?.results?.length) return '';
  const OUTS = ['DNF', 'DSQ', 'DNS', 'RET', 'NC']; const nm = (d) => esc(lastName(dName(s, d)).toUpperCase());
  const ids = Object.keys(K.mean).sort((a, b) => K.mean[a] - K.mean[b]); const pRank = Object.fromEntries(ids.map((d, k) => [d, k + 1]));
  const fin = sd.results.filter(x => K.mean[x.d] != null); const real = (d) => { const k = sd.results.findIndex(x => x.d === d); return k < 0 || OUTS.includes(sd.results[k].st) ? null : k + 1; };
  const fav = ids.slice().sort((a, b) => K.win[b] - K.win[a])[0], won = sd.results.find(x => !OUTS.includes(x.st))?.d;
  const done = fin.filter(x => real(x.d)); const miss = done.length ? done.reduce((a, x) => a + Math.abs(pRank[x.d] - real(x.d)), 0) / done.length : 0;
  const top10 = new Set(ids.slice(0, 10)), hit10 = done.filter(x => real(x.d) <= 10 && top10.has(x.d)).length;
  const podCall = ids.slice(0, 3), podReal = done.filter(x => real(x.d) <= 3).map(x => x.d), hitPod = podCall.filter(d => podReal.includes(d)).length;
  const mine = c.type === 'myteam' ? (s.teams.find(t => t.id === s.playerTeamId)?.drivers || []).filter(Boolean) : [PLAYER];
  const stopsOf = (d) => { const st = K.stops[d]; if (!st) return ''; return `<span class="tvb-stops">${tyreChip(st[0])}${st.slice(1).map(q => `<small>L${q[0]}</small>${tyreChip(q[1])}`).join('')}</span>`; };
  const realStops = (d) => { const st = stintsOf(sd, d); return st.length ? `<span class="tvb-stops">${st.map((x, k) => `${tyreChip(x.c)}${k < st.length - 1 ? `<small>L${x.to}</small>` : ''}`).join('')}</span>` : '–'; };
  const pct = (v) => v >= 0.995 ? '100%' : v > 0 && v < 0.01 ? '<1%' : Math.round(v * 100) + '%';
  const rows = fin.map(x => { const p = real(x.d), f = pRank[x.d], v = p ? f - p : null;
    return { me: mine.includes(x.d), act: 'open-driver', id: x.d, cells: [p || `<small>${esc(x.st)}</small>`, tvLogo(c, teamOf(s, x.d)), `<b>${nm(x.d)}</b>`, `P${f} <small>avg ${K.mean[x.d].toFixed(1)}</small>`, v == null ? '<small>–</small>' : v === 0 ? '<span class="muted">=</span>' : `<span class="${v > 0 ? 'pos' : 'neg'}">${v > 0 ? '▲' : '▼'} ${Math.abs(v)}</span>`, pct(K.win[x.d]), stopsOf(x.d), realStops(x.d)] }; });
  const facts = [
    [won === fav ? 'Called it' : nm(fav), won === fav ? `${nm(fav)} won, the favourite at ${pct(K.win[fav])}` : `was the favourite (${pct(K.win[fav])}); ${won ? `${nm(won)} won, given ${pct(K.win[won] || 0)}` : 'nobody finished'}`],
    [`${hitPod} of 3`, 'of the forecast podium on the podium'], [`${hit10} of 10`, 'of the forecast top ten in the points'], [`±${miss.toFixed(1)}`, 'places out, on average, for those who finished'],
    ...mine.filter(d => K.mean[d] != null).map(d => [real(d) ? `P${real(d)} <small class="muted">forecast P${pRank[d]}</small>` : 'Out', `${esc(lastName(dName(s, d)))}: ${pct(K.pod[d])} for a podium, ${pct(K.pts[d])} for points`])];
  const when = new Date(K.at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return `<div class="panel"><div class="panel-h"><h2>Race Prediction against the result</h2><span class="muted" style="font-size:12px">The forecast from ${K.grid === 'qualifying' ? 'practice and qualifying' : 'practice'}, raced ${K.runs} times (${esc(when)}) · stops from its most typical run</span></div>
    <div class="panel-b"><div class="ers-facts">${facts.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div></div></div>
    ${tvBoard('Forecast and finish', [{ h: '', w: '34px' }, { h: '', w: '26px' }, { h: 'Driver', w: 'minmax(110px, 1fr)' }, { h: 'Forecast', w: '108px' }, { h: 'Beat it by', w: '78px' }, { h: 'Win', w: '52px', num: true }, { h: 'Forecast stops', w: 'minmax(150px, 1.3fr)' }, { h: 'Real stops', w: 'minmax(150px, 1.3fr)' }], rows)}`;
}
/** A change to the scenario: the race worked out again from where it's at, and the odds after it. */
function prChange(fn, fromLap = 0) {
  const c = career(); if (!PR) return; fn(PR.sc); PR.fixFrom = fromLap; PR.started = true; prRace(c, true); PR.odds = null; PR.oddsFor = null; render(); prOddsLater();
}

function renderPredict() {
  const c = career(), s = latestSeason(), r = nextRound(s);
  const head = (sub) => `<div class="page-head"><div><h1>Current Weekend</h1><div class="sub">${sub}</div></div>${nowTabs()}</div>`;
  if (!prAvail(s, r)) return `<div class="page">${head('Race Prediction appears once a practice session of this weekend is logged, and goes once the race is.')}</div>`;
  const P = prState(c, s, r), B = P.B;
  if (B.fc === null) { prForecast(B).then(() => { if (PR?.B === B) { PR.sim = null; render(); } }); }
  if (!P.sim || !RP?.pred || RP.data.meta.key.split(':').slice(0, 3).join(':') !== `pred:${s.index}:${r.id}`) { prRace(c, !!P.sim); }
  if (!P.odds) prOddsLater();
  const sim = P.sim; const lapNow = prLeadLap();
  const flagBtn = (k, l, cls) => `<button class="btn sm pr-flag ${cls}" data-act="pr-flag" data-v="${k}">${l}</button>`;
  return `<div class="page pr-page">
    ${head(`Round ${activeRounds(s).indexOf(r) + 1} · ${esc(r.name)} · ${plural(B.n, 'lap')} · the race as it would go from this weekend’s practice${B.gridFrom === 'qualifying' ? ' and qualifying' : ''}, played in 3D. Right-click a driver to change something.`)}
    <div class="panel pr-bar"><div class="panel-b row" style="gap:8px;flex-wrap:wrap;align-items:center">
      <button class="btn sm primary" data-act="rp-play" id="pr-play">${RP?.playing ? 'Pause' : 'Play'}</button>
      <div class="seg">${[1, 2, 5, 20].map(v => `<button data-act="pr-speed" data-v="${v}" class="${RP?.speed === v ? 'on' : ''}">${v}x</button>`).join('')}</div>
      <label style="display:inline-flex;gap:6px;align-items:center;font-size:13px">Back to lap <select data-ch="pr-back" style="width:auto">${['', ...Array.from({ length: Math.max(1, lapNow) }, (_, k) => k + 1)].map(v => `<option value="${v}">${v || '–'}</option>`).join('')}</select></label>
      <button class="btn sm" data-act="pr-restart">Restart</button>
      <span class="muted" style="font-size:12px">Run <b class="num" style="color:var(--fg)">#${P.seed}</b></span>
      <select data-ch="pr-pick" title="Which of the runs the 3D plays" style="width:auto">${[['typical', 'Most typical run'], ['best', `Best for ${esc(lastName(dName(s, PLAYER)))}`], ['worst', `Worst for ${esc(lastName(dName(s, PLAYER)))}`], ['random', 'A random run']].map(([v, l]) => `<option value="${v}" ${P.pick === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span id="pr-lap" class="num" style="margin-left:6px;font-size:13px"></span>
      <span style="flex:1"></span>
      ${flagBtn('sc', 'Safety Car', 'y')}${flagBtn('vsc', 'VSC', 'y')}${flagBtn('red', 'Red flag', 'r')}
      <button class="btn sm ${P.sc.random ? '' : 'ghost'}" data-act="pr-random">Random events: <b class="${P.sc.random ? 'pos' : 'muted'}">${P.sc.random ? 'On' : 'Off'}</b></button>
      <button class="btn sm ${P.sc.dyn ? '' : 'ghost'}" data-act="pr-dyn" title="Off: every driver keeps to their plan. On: they only know each other's fastest plan, and react: undercuts, covering a stop, the overcut">Reactive strategy: <b class="${P.sc.dyn ? 'pos' : 'muted'}">${P.sc.dyn ? 'On' : 'Off'}</b></button>
    </div></div>
    ${r3Box('pred')}
    ${prResultHtml(c, P)}
    <div class="grid-2">
      <div class="panel"><div class="panel-h"><h2>Scenario</h2><span class="muted" style="font-size:12px">Run #${P.seed} · ${plural(prChanges(P).length, 'change')} from the forecast</span></div><div class="panel-b">${prScenarioHtml(c, P)}</div></div>
      <div class="panel"><div class="panel-h"><h2>Odds</h2><span class="muted" style="font-size:12px">This scenario raced ${SIM_RUNS} times${P.fixFrom > 1 ? `, from lap ${P.fixFrom}` : ''} · the chance of each finish</span></div><div class="panel-b tight" id="pr-odds">${prOddsHtml(c, P)}</div></div>
    </div>
    <div class="grid-2">
      <div class="panel"><div class="panel-h"><h2>Starting grid</h2><span class="muted" style="font-size:12px">${B.gridFrom === 'qualifying' ? 'From qualifying' : 'Predicted (qualifying not logged)'} · drag to change · <a href="#" data-act="pr-grid-reset">reset</a></span></div><div class="panel-b tight">${prGridHtml(c, P)}</div></div>
      <div class="panel"><div class="panel-h"><h2>Weather</h2><span class="muted" style="font-size:12px">${B.fc?.length ? 'The game’s forecast for the race, from practice' : 'No forecast for the race in this weekend’s recordings: dry'} · <a href="#" data-act="pr-wx-reset">reset</a></span></div><div class="panel-b">${prWeatherHtml(c, P)}</div></div>
    </div>
    <div class="panel"><div class="panel-h"><h2>Strategies and pace</h2><span class="muted" style="font-size:12px">Each driver’s best plan from practice unless you change it · every lap from their pace, fuel, tyre wear and drop-off, traffic and the weather · <a href="#" data-act="pr-plans-reset">reset all</a></span><span style="flex:1"></span><button class="btn sm ${P.sc.rndStart ? '' : 'ghost'}" data-act="pr-rnd-start" title="Off: everyone starts on the first tyre of their best plan. On: each driver starts on one of that plan's tyres, picked at random, and runs the plan from there">Random start tyres: <b class="${P.sc.rndStart ? 'pos' : 'muted'}">${P.sc.rndStart ? 'On' : 'Off'}</b></button></div><div class="panel-b tight table-wrap">${prPlansHtml(c, P)}</div></div>
    <p class="muted" style="font-size:12px">Pace from practice long runs (${Object.entries(B.G).map(([k, g]) => `${PR_COMP[k]} ${fmtLap(Math.round(g.base))}${g.guess ? ' est.' : ''}`).join(' · ')}), fuel ${B.fuelBurn.toFixed(2)} kg a lap, pit loss ${(B.PL.green / 1000).toFixed(1)} s, overtaking difficulty ${Math.round((1 - B.pass) * 100)}%, a safety car in ${Math.round(B.rates.sc * 100)}% of races here and a VSC in ${Math.round(B.rates.vsc * 100)}%${B.rates.races ? ` (from ${plural(B.rates.races, 'race')} logged here)` : ''}. Simulations don’t change your career.</p>
  </div>`;
}
/** The leader's lap at the moment shown. */
function prLeadLap() { if (!RP?.pred) return 1; const S = RP.data.samples[replayIdx(RP.T)]; return Math.max(1, ...S.f.filter(x => x[1] === 1).map(x => x[2])); }
/** Each frame of the race: the race state (the tower reads it), and the lap in the bar. */
function prShow(force = false) {
  if (!RP?.pred || !prHere()) return; if (!PR.geo3d && R3.world?.tid === PR.B.tid) { prRace(career(), true); render(); return; } // (the pit lane and boxes, now the track's read)
  const idx = replayIdx(RP.T); if (idx !== RP.i || force) { replayTo(idx); RP.i = idx; }
  const el = document.getElementById('pr-lap'), S = RP.data.samples[idx], lap = prLeadLap();
  if (el) el.textContent = `Lap ${Math.min(lap, PR.B.n)} / ${PR.B.n}${S.sc === 1 ? ' · SAFETY CAR' : S.sc === 2 ? ' · VSC' : ''}`;
  const b = document.getElementById('pr-play'); if (b) b.textContent = RP.playing ? 'Pause' : 'Play';
  if (RP.T >= RP.dur - 0.5 && !PR.shownEnd) { PR.shownEnd = true; render(); }
}
/** The 3D view's source: the replay's, plus the menu. */
function prSource(c) {
  const S = r3Race(c), sim = PR.sim, L = PR.geo?.L || 5000; let stops = null;
  // the stops as the race model has them (exact, where the samples a second apart would only show them to the second)
  const pits = () => stops ||= new Map(S.cars.map(c1 => [c1.i, (sim?.cars[RP.idOf(c1.i)]?.stops || []).filter(s => s.at && !s.dtOnly && s.at.Te > s.at.Ts).map(s => ({ i: c1.i, team: c1.team, ta: s.at.Ts, tb: s.at.Te, d: ((s.at.D % L) + L) % L, Ts: s.at.Ts, Te: s.at.Te, pen: (s.pen || 0) / 1000, old: s.from, nw: s.c, kind: CREW_KINDS[s.kind] ? s.kind : 'stop' }))]));
  return Object.assign(S, { key: `pred:${PR.wk}`, pred: true, pits });
}

/** What's been changed from the forecast, as chips: [{ label, act }] */
function prChanges(P) {
  const s = P.B.s, out = []; const nm = (d) => lastName(dName(s, d));
  if (P.sc.grid.join() !== P.B.grid.join()) out.push({ l: 'Grid changed', k: 'grid' });
  for (const d of Object.keys(P.sc.plan)) out.push({ l: `${nm(d)} plan`, k: `plan:${d}` });
  for (const [d, v] of Object.entries(P.sc.pace)) if (v) out.push({ l: `${nm(d)} ${v < 0 ? '−' : '+'}${Math.abs(v / 1000).toFixed(1)} s a lap`, k: `pace:${d}` });
  for (const [d, v] of Object.entries(P.sc.mode)) if (v) out.push({ l: `${nm(d)} ${v === 'push' ? 'pushing' : 'saving tyres'}`, k: `mode:${d}` });
  P.sc.weather.forEach((w, i) => out.push({ l: `${PR_WEATHER[w.w]}, laps ${w.from}–${w.to}`, k: `wx:${i}` }));
  P.sc.ev.forEach((e, i) => { const who = e.d ? nm(e.d) + ' ' : ''; out.push({ l: `${who}${{ pit: `pits (${PR_COMP[e.c] || 'next'})`, wing: 'front wing damage', pen: e.s === 'dt' ? 'drive-through' : `${e.s} s penalty`, retire: 'retires', sc: 'Safety car', vsc: 'VSC', red: 'Red flag', mode: e.v ? (e.v === 'push' ? 'pushes' : 'saves tyres') : 'normal pace', pace: `${e.v < 0 ? '−' : '+'}${Math.abs((e.v || 0) / 1000).toFixed(1)} s a lap` }[e.kind] || e.kind}, lap ${e.lap}`, k: `ev:${i}` }); });
  if (!P.sc.random) out.push({ l: 'Random events off', k: 'random' });
  if (P.sc.dyn) out.push({ l: 'Reactive strategy on', k: 'dyn' });
  if (P.sc.rndStart) out.push({ l: 'Random start tyres', k: 'rndStart' });
  return out;
}
function prScenarioHtml(c, P) {
  const ch = prChanges(P); const saved = prSaved(c, P.B.s, P.B.r);
  return `<div style="display:grid;gap:10px;font-size:13px">
    <div>${ch.length ? ch.map(x => `<span class="pr-chip">${esc(x.l)} <a href="#" data-act="pr-undo" data-k="${esc(x.k)}" title="Take this change out">×</a></span>`).join('') : '<span class="muted">As forecast. Change something with a right-click on a driver, or below.</span>'}</div>
    <div class="muted">Each run keeps its own luck: change one thing and play it again, and everything else goes the same way, so the difference is your change.</div>
    <div class="row" style="gap:8px"><button class="btn sm" data-act="pr-save">Save as…</button><button class="btn sm ghost" data-act="pr-reset">Back to the forecast</button></div>
    ${saved.length ? `<table class="pr-t"><tr><th>Saved</th><th>Winner</th><th>${esc(lastName(dName(P.B.s, PLAYER)))}</th><th></th></tr>${saved.map((x, i) => `<tr><td>${esc(x.name)}</td><td>${prName(P.B.s, x.win)}</td><td class="num">${x.me ? 'P' + x.me : '–'}</td><td style="text-align:right"><a href="#" data-act="pr-open" data-i="${i}">open</a> · <a href="#" data-act="pr-del" data-i="${i}">delete</a></td></tr>`).join('')}</table>` : ''}
  </div>`;
}
function prOddsHtml(c, P) {
  const O = P.odds; if (!O) return `<div class="muted" style="padding:14px 16px;font-size:13px">Racing it ${SIM_RUNS} times…</div>`;
  const s = P.B.s, ids = Object.keys(O.mean).sort((a, b) => O.mean[a] - O.mean[b]); const cols = Math.min(10, ids.length);
  const cell = (v) => { const p = v / O.runs; return `<td style="background:${p > 0.005 ? `rgba(180,76,235,${Math.min(0.9, 0.12 + p * 1.3)})` : 'transparent'}">${p >= 0.01 ? Math.round(p * 100) : ''}</td>`; };
  return `<table class="pr-heat"><tr><td></td>${Array.from({ length: cols }, (_, k) => `<td class="muted">P${k + 1}</td>`).join('')}<td class="muted">Pts</td><td class="muted">Avg</td></tr>
    ${ids.map(d => `<tr class="${d === PLAYER ? 'me' : ''}"><td class="nm">${prName(s, d)}</td>${O.dist[d].slice(1, cols + 1).map(cell).join('')}<td>${Math.round(O.dist[d].slice(1, 11).reduce((a, v) => a + v, 0) / O.runs * 100)}</td><td class="num">${O.mean[d].toFixed(1)}</td></tr>`).join('')}</table>
    <div class="muted" style="font-size:12px;padding:8px 12px">The 3D plays the most typical of the runs (closest to the average order) unless you pick another above. Worked out again after every change${P.fixFrom > 1 ? ', from the lap it was made on' : ''}.</div>`;
}
function prGridHtml(c, P) {
  const s = P.B.s; return `<table class="pr-t" id="pr-grid">${P.sc.grid.map((d, k) => { const was = P.B.grid.indexOf(d) + 1; return `<tr draggable="true" data-d="${d}" class="${d === PLAYER ? 'me' : ''}"><td class="pr-grab">⋮⋮</td><td class="num">${k + 1}</td><td><span class="pr-tc" style="background:${teamColor(s, d) || '#888'}"></span>${prName(s, d)}</td><td class="muted">${was !== k + 1 ? `<span class="pr-ed">from P${was}</span>` : B_from(P)}</td><td>${prTyre(prPlanOf(P.B, P.sc, d, P.seed).seq[0])}</td><td style="text-align:right"><a href="#" data-act="pr-grid-mv" data-d="${d}" data-v="-1">▲</a> <a href="#" data-act="pr-grid-mv" data-d="${d}" data-v="1">▼</a></td></tr>`; }).join('')}</table>`;
}
const B_from = (P) => P.B.gridFrom === 'qualifying' ? 'Qualifying' : 'Forecast';
function prWeatherHtml(c, P) {
  const B = P.B, wl = prWeatherLaps(B, P.sc), n = B.n, W = 520; const col = ['#2a3a55', '#2a3a55', '#34405a', '#1f73c9', '#1a5aa8', '#123f80'];
  let bars = '', l = 1; while (l <= n) { let e = l; while (e < n && wl[e + 1] === wl[l]) e++; const x = (l - 1) / n * W, w = (e - l + 1) / n * W; bars += `<rect x="${x}" y="16" width="${w}" height="22" fill="${col[wl[l]]}"/>${w > 54 ? `<text x="${x + 5}" y="31" fill="#E7ECF5" font-size="11">${PR_WEATHER[wl[l]]}</text>` : ''}`; l = e + 1; }
  const mine = P.sc.weather.map(w => `<rect x="${(w.from - 1) / n * W}" y="14" width="${(w.to - w.from + 1) / n * W}" height="26" fill="none" stroke="#F5C518" stroke-width="2"/>`).join('');
  return `<svg viewBox="0 0 ${W} 44" style="width:100%"><text x="0" y="10" fill="#8B97AF" font-size="10">Lap 1</text><text x="${W - 16}" y="10" fill="#8B97AF" font-size="10">${n}</text>${bars}${mine}</svg>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px;font-size:13px">From lap <input type="number" id="pr-wx-a" min="1" max="${n}" value="${Math.min(n, prLeadLap() + 5)}" style="width:60px"> to <input type="number" id="pr-wx-b" min="1" max="${n}" value="${Math.min(n, prLeadLap() + 15)}" style="width:60px">
      <select id="pr-wx-w">${PR_WEATHER.map((l, k) => `<option value="${k}" ${k === 3 ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn sm" data-act="pr-wx-add">Add</button></div>`;
}
function prPlansHtml(c, P) {
  const B = P.B, s = B.s, n = B.n; const bar = (p) => { let a = 0; return `<svg viewBox="0 0 400 16" style="width:100%;height:16px">${p.seq.map((k, i) => { const x = a / n * 400, w = p.lens[i] / n * 400 - 2; const t = `<rect x="${x}" width="${Math.max(1, w)}" height="16" rx="3" fill="${{ 16: '#E8002D', 17: '#FFD12E', 18: '#EDEDED', 7: '#43B02A', 8: '#0067AD' }[k] || '#888'}"/>${w > 50 ? `<text x="${x + 5}" y="12" font-size="10" fill="${k === 16 || k === 8 ? '#fff' : '#000'}">${PR_COMP[k]} · ${a + 1}–${a + p.lens[i]}</text>` : ''}`; a += p.lens[i]; return t; }).join('')}</svg>`; };
  const paceSel = (d) => `<select data-ch="pr-pace" data-d="${d}">${[-500, -400, -300, -200, -100, 0, 100, 200, 300, 400, 500].map(v => `<option value="${v}" ${(P.sc.pace[d] || 0) === v ? 'selected' : ''}>${v ? (v < 0 ? '−' : '+') + Math.abs(v / 1000).toFixed(1) + ' s' : 'as forecast'}</option>`).join('')}</select>`;
  const modeSel = (d) => `<select data-ch="pr-mode" data-d="${d}">${[['', 'Normal'], ['push', 'Push'], ['save', 'Save tyres']].map(([v, l]) => `<option value="${v}" ${(P.sc.mode[d] || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const edit = P.editPlan;
  return `<table class="pr-t"><tr><th>Driver</th><th style="width:44%">Plan (${n} laps)</th><th>Race pace</th><th>Change</th><th>Mode</th><th></th></tr>${P.sc.grid.map(d => {
    const p = prPlanOf(B, P.sc, d, P.seed), x = B.drivers[d]; const pace = Math.round((B.G[p.seq[0]]?.base ?? B.lapMs) + x.off + (P.sc.pace[d] || 0) + B.fuel0 / 2 * FUEL_MS);
    return `<tr class="${d === PLAYER ? 'me' : ''}"><td><span class="pr-tc" style="background:${teamColor(s, d) || '#888'}"></span>${prName(s, d)}${x.est ? ' <span class="muted" style="font-size:11px">est.</span>' : ''}</td><td>${bar(p)}</td><td class="num">${fmtLap(pace)}</td><td>${paceSel(d)}</td><td>${modeSel(d)}</td><td style="text-align:right">${P.sc.plan[d] ? '<span class="pr-ed">changed</span> ' : ''}<a href="#" data-act="pr-plan-edit" data-d="${d}">edit</a></td></tr>${edit === d && P.sed?.d === d ? `<tr><td colspan="6">${prPlanEditor()}</td></tr>` : ''}`;
  }).join('')}</table>`;
}
/*
  The plan editor: the strategy bar itself. Right-click a tyre for its compound; drag a stop's tyre along the bar for the lap
  it's made on; + stint splits the last stint in two, − stint drops it. The last stint always runs to the flag, so the laps
  always add up. Stops already made (before min, the lap the race has got to) stay where they are.
*/
const PR_TYRES = [16, 17, 18, 7, 8];
function prSedOpen(d, where) { const P = PR; const p = prPlanOf(P.B, P.sc, d, P.seed); P.sed = { d, seq: [...p.seq], lens: [...p.lens], min: RP?.pred ? Math.max(1, prLeadLap()) : 1, where }; }
function prSedHtml() {
  const E = PR?.sed; if (!E) return ''; const n = PR.B.n; let a = 0; const stints = E.seq.map((c, k) => { const x = { c, from: a + 1, to: a + E.lens[k] }; a += E.lens[k]; return x; });
  const bar = stintBar(stints, n).replace('<div class="sb-start">', '<div class="sb-start" data-sk="0" title="Right-click: the tyre">').replace(/<div class="sb-stop([^"]*)"/g, ((k) => (m, c) => `<div class="sb-stop${c}${stints[++k].from <= E.min ? ' fixed' : ''}" data-sk="${k}" title="Drag: the lap it pits · right-click: the tyre"`)(0));
  return `<div class="pr-sed" data-d="${E.d}">${bar}<div class="pr-sed-b"><button class="btn sm ghost" data-act="pr-st-add">Add stint</button><button class="btn sm ghost" data-act="pr-st-del" ${E.seq.length > 1 && stints[stints.length - 1].from > E.min ? '' : 'disabled'}>Remove stint</button><span style="flex:1"></span><a href="#" data-act="pr-plan-def" data-d="${E.d}">their best plan</a><button class="btn sm ghost" data-act="pr-plan-x">Cancel</button><button class="btn sm primary" data-act="pr-plan-save">Save</button></div></div>`;
}
function prSedDraw() { const el = document.querySelector('.pr-sed'); if (el) el.outerHTML = prSedHtml(); }
function prPlanEditor() { return prSedHtml(); }
/** The compound picker, over the tyre right-clicked. */
function prSedPick(k, e) {
  const E = PR?.sed; if (!E) return; let a = 0; for (let j = 0; j < k; j++) a += E.lens[j]; if (a + 1 < E.min && k < E.seq.length - 1) return toast('That stint is already run'); document.getElementById('pr-sed-pick')?.remove();
  const el = document.createElement('div'); el.id = 'pr-sed-pick'; el.className = 'pr-sed-pick'; el.innerHTML = PR_TYRES.map(c => `<button data-c="${c}" class="${E.seq[k] === c ? 'on' : ''}">${tyreIcon(c, 20)} ${{ 16: 'Soft', 17: 'Medium', 18: 'Hard', 7: 'Intermediate', 8: 'Wet' }[c]}</button>`).join('');
  (document.fullscreenElement || document.body).appendChild(el); el.style.left = Math.min(e.clientX, innerWidth - 170) + 'px'; el.style.top = Math.min(e.clientY, innerHeight - el.offsetHeight - 6) + 'px';
  el.addEventListener('mousedown', (ev) => ev.stopPropagation(), true); el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-c]'); if (!b) return; E.seq[k] = +b.dataset.c; el.remove(); prSedDraw(); });
  setTimeout(() => document.addEventListener('mousedown', function off(ev) { if (!ev.target.closest('#pr-sed-pick')) { el.remove(); document.removeEventListener('mousedown', off, true); } }, true), 0);
}
document.addEventListener('contextmenu', (e) => { const t = e.target.closest?.('.pr-sed [data-sk]'); if (!t) return; e.preventDefault(); e.stopPropagation(); prSedPick(+t.dataset.sk, e); }, true);
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest?.('.pr-sed .sb-stop[data-sk]'); if (!t || e.button !== 0 || t.classList.contains('fixed')) return; e.preventDefault(); const E = PR.sed, k = +t.dataset.sk, n = PR.B.n;
  const move = (ev) => {
    const bar = document.querySelector('.pr-sed .stint-bar'); if (!bar) return; const r = bar.getBoundingClientRect(); if (r.width < 10) return; let a = 0; /* (the bar as it is now: it's drawn again at every move) */ for (let j = 0; j < k - 1; j++) a += E.lens[j]; const end = a + E.lens[k - 1] + E.lens[k]; // (the laps the two stints either side of the stop share)
    const lap = Math.max(a + 1, E.min, Math.min(end - 1, Math.round((ev.clientX - r.left) / r.width * n))); if (lap <= a || lap >= end) return; if (a + E.lens[k - 1] === lap) return; E.lens[k - 1] = lap - a; E.lens[k] = end - lap; prSedDraw();
  };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.body.classList.remove('pr-sed-drag'); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.body.classList.add('pr-sed-drag');
}, true);
/** The result, once the race is run (or asked for): each driver opens their race, as the race debrief shows it. */
function prResultHtml(c, P) {
  if (!P.sim || !(P.shownEnd || P.showRes)) return `<div class="row" style="justify-content:flex-end;margin:-6px 0 6px"><a href="#" data-act="pr-show-res" class="muted" style="font-size:12px">Show the result now</a></div>`;
  const B = P.B, s = B.s, sim = P.sim; const F = (() => { try { return raceForecast(s, B.r); } catch { return null; } })(); const fPos = Object.fromEntries((F?.order || []).map((x, k) => [x.d, k + 1]));
  const pts = (p) => [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][p - 1] || 0; const win = sim.cars[sim.order[0]]; const wT = win.laps[win.laps.length - 1]?.t || 0;
  const rows = sim.order.map((d, k) => { const x = sim.cars[d], last = x.laps[x.laps.length - 1]; const down = win.laps.length - x.laps.length; const gap = x.out ? `Out, lap ${x.out}` : k === 0 ? fmtRaceTime(wT) : down > 0 ? `+${plural(down, 'lap')}` : '+' + ((last.t - wT) / 1000).toFixed(1); const v = fPos[d] ? fPos[d] - (k + 1) : 0;
    return `<tr class="${d === PLAYER ? 'me' : ''} ${P.deb === d ? 'on' : ''}"><td class="num">${x.out ? '–' : k + 1}</td><td><a href="#" data-act="pr-deb" data-d="${d}">${prName(s, d)}</a></td><td class="num">${gap}</td><td>${x.stops.filter(q => !q.dtOnly).length}</td><td>${x.out ? 0 : pts(k + 1)}</td><td class="${v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted'}">${v > 0 ? '▲ ' + v : v < 0 ? '▼ ' + -v : '='}</td></tr>`; }).join('');
  return `<div class="grid-2"><div class="panel"><div class="panel-h"><h2>Predicted result</h2><span class="muted" style="font-size:12px">Run #${P.seed} · click a driver for their race</span></div><div class="panel-b tight table-wrap"><table class="pr-t"><tr><th>Pos</th><th>Driver</th><th>Gap</th><th>Stops</th><th>Pts</th><th>Vs forecast</th></tr>${rows}</table></div>${prCallsHtml(P)}</div>
    <div>${P.deb ? prDebriefHtml(c, P, P.deb) : '<div class="panel"><div class="panel-b muted" style="font-size:13px">Click a driver for their race: lap times, stints and tyre wear, when to stop, the gaps and the pit-stop loss, as the race debrief shows it.</div></div>'}</div></div>`;
}
/** The strategy calls in the race, when reactive strategy is on. */
function prCallsHtml(P) {
  if (!P.sc.dyn) return ''; const s = P.B.s, nm = (d) => esc(lastName(dName(s, d))); const L = Object.values(P.sim.cars).flatMap(x => (x.calls || []).map(q => ({ ...q, d: x.d }))).sort((a, b) => a.lap - b.lap);
  const say = { undercut: (q) => `${nm(q.d)} stops to undercut ${nm(q.vs)}`, defend: (q) => `${nm(q.d)} stops first, so ${nm(q.vs)} can't undercut`, cover: (q) => `${nm(q.d)} covers ${nm(q.vs)}'s stop`, overcut: (q) => `${nm(q.d)} stays out to try the overcut on ${nm(q.vs)}` };
  return `<div class="panel-b" style="border-top:1px solid var(--line);font-size:13px"><div class="label" style="margin-bottom:6px">Strategy calls</div>${L.length ? L.map(q => `<div><span class="muted">L${q.lap}</span> ${say[q.kind](q)}</div>`).join('') : '<span class="muted">Nobody moved off their plan.</span>'}</div>`;
}
const fmtRaceTime = (ms) => { const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = (ms / 1000) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${sec.toFixed(1).padStart(4, '0')}`; };
/** The simulated race in the shape of a logged one, for the race debrief. */
function prAsLogged(P) {
  const sim = P.sim, g = { key: 'pred', sessionType: 15, totalLaps: P.B.n, laps: {}, stints: {}, wear: {}, fuel: {}, grid: {}, finished: {}, safety: { sc: 0, vsc: 0, red: 0, periods: sim.periods.map(p => ({ kind: p.kind === 'red' ? 'sc' : p.kind, from: p.from, to: p.to })) }, pits: {} };
  for (const [d, x] of Object.entries(sim.cars)) {
    g.laps[d] = x.laps.map(l => [l.ms, 1, 0, 0, 0, 0]); g.wear[d] = x.laps.map(l => l.wear); g.fuel[d] = x.laps.map(l => l.fuel); g.grid[d] = x.start + 1; g.finished[d] = x.laps.length;
    const st = x.stops.filter(q => !q.dtOnly); g.stints[d] = [...st.map(q => [q.from, q.lap]), [st.length ? st[st.length - 1].c : x.laps[0]?.c ?? 17, x.laps.length]];
  }
  const results = sim.order.map(d => ({ d, st: sim.cars[d].out ? 'DNF' : 'FIN' }));
  return { done: true, results, game: g };
}
function prDebriefHtml(c, P, d) {
  const sd = prAsLogged(P); let html = ''; try { html = strategyDebrief(c, P.B.s, P.B.r, sd, 'R', d, `${lastName(dName(P.B.s, d))} · the simulated race`); } catch (e) { console.warn('pr debrief', e); }
  return html || `<div class="panel"><div class="panel-b muted">No debrief for this driver.</div></div>`;
}

/* ---- the right-click menu ---- */
function prMenu(i, e) {
  const P = PR; if (!P || !RP?.pred) return; const d = RP.data.meta.ids[i]; if (!d) return; prMenuClose(false);
  P.menu = { d, i, was: RP.playing }; RP.playing = false;
  const x = RP.L.field?.find(q => q.i === i), s = P.B.s; const lap = Math.min(P.B.n, x?.lap || 1); const past = (x?.dist || 0) > (P.geo?.lane?.[0] ?? 1e9) - 60; const at = Math.min(P.B.n, lap + (past ? 1 : 0)); P.menu.lap = at;
  const plan = prPlanOf(P.B, P.sc, d, P.seed); const nextStop = (P.sim.cars[d].stops.find(q => q.lap >= lap && !q.dtOnly) || null);
  const el = document.createElement('div'); el.className = 'pr-menu'; el.id = 'pr-menu';
  const tyre = (k) => `<button data-pm="pit" data-c="${k}">${prTyre(k)} ${{ 16: 'Soft', 17: 'Medium', 18: 'Hard', 7: 'Intermediate', 8: 'Wet' }[k]}</button>`;
  el.innerHTML = `<div class="pm-h"><i style="background:${teamColor(s, d) || '#888'}"></i><div><b>${prName(s, d)} · P${x?.pos || '?'}</b><span>${PR_COMP[x?.c] ? `${{ S: 'Soft', M: 'Medium', H: 'Hard', I: 'Inter', W: 'Wet' }[PR_COMP[x.c]]}, ${plural(x.age || 0, 'lap')} old` : ''}${nextStop ? ` · stop planned on lap ${nextStop.lap}` : ' · no more stops planned'}</span></div></div>
    <div class="pm-it pm-sub">Pit ${at === lap ? 'this lap' : 'next lap'} <i>▸</i><div class="pm-subm">${[16, 17, 18, 7, 8].map(tyre).join('')}<div class="pm-prev" id="pm-prev">Working out where they’d rejoin…</div></div></div>
    <button class="pm-it" data-pm="plan">Change strategy…</button>
    <div class="pm-it">Pace <span class="pm-step"><button data-pm="pace" data-v="-100">−</button><b id="pm-pace">${prPaceLabel(P.sc.pace[d] || 0)}</b><button data-pm="pace" data-v="100">+</button><button data-pm="pace-set" class="pm-ok">Set</button></span></div>
    <div class="pm-it">Tyres <span class="pm-step">${[['push', 'Push'], ['', 'Normal'], ['save', 'Save']].map(([v, l]) => `<button data-pm="mode" data-v="${v}" class="${(P.sc.mode[d] || '') === v ? 'on' : ''}">${l}</button>`).join('')}</span></div>
    <hr><button class="pm-it" data-pm="wing">Front-wing damage <i>a new wing at the next stop</i></button>
    <div class="pm-it">Penalty <span class="pm-step"><button data-pm="pen" data-v="5">5 s</button><button data-pm="pen" data-v="10">10 s</button><button data-pm="pen" data-v="dt">Drive-through</button></span></div>
    <button class="pm-it" data-pm="retire">Retire the car</button>
    <hr><button class="pm-it" data-pm="hide">Hide or show in the view</button>
    <div class="pm-it muted" style="font-size:12px">Esc: carry on without a change</div>`;
  (document.fullscreenElement || document.body).appendChild(el); P.menu.pace = P.sc.pace[d] || 0;
  const W = innerWidth, H = innerHeight, mx = e?.clientX ?? W / 2, my = e?.clientY ?? H / 2; el.style.left = Math.min(mx, W - 300) + 'px'; el.style.top = Math.max(8, Math.min(my, H - el.offsetHeight - 8)) + 'px';
  el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-pm]'); if (b) prMenuPick(b.dataset.pm, b.dataset); });
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // where they'd come out: the race again with the stop, and their place a lap after it
  setTimeout(() => { if (P.menu?.d !== d) return; const sc = JSON.parse(JSON.stringify(P.sc)); sc.ev.push({ lap: at, kind: 'pit', d }); const sim = prRun(P.B, sc, P.seed); const L = sim.cars[d].laps; const before = P.sim.cars[d].laps[at - 1]?.pos; const after = L[Math.min(L.length - 1, at)]; const ahead = after && sim.order.length ? Object.values(sim.cars).find(o => o.laps[at]?.pos === after.pos - 1) : null;
    const el2 = document.getElementById('pm-prev'); if (el2) el2.innerHTML = after ? `Rejoins <b>P${after.pos}</b>${ahead ? `, behind <b>${prName(s, ahead.d)}</b> (${((after.t - ahead.laps[at].t) / 1000).toFixed(1)} s)` : ''}${before ? `, from P${before}` : ''}. Pit loss here ${(P.B.PL.green / 1000).toFixed(1)} s.` : ''; }, 20);
  setTimeout(() => { document.addEventListener('mousedown', prMenuOutside, true); document.addEventListener('keydown', prMenuKey, true); }, 0);
}
const prPaceLabel = (v) => v ? `${Math.abs(v / 1000).toFixed(1)} s / lap ${v < 0 ? 'quicker' : 'slower'}` : 'as forecast';
function prMenuOutside(ev) { if (!ev.target.closest('#pr-menu, #pr-sed-pick')) prMenuClose(true); }
function prMenuKey(ev) { if (ev.key === 'Escape') { ev.preventDefault(); prMenuClose(true); } }
function prMenuClose(resume) {
  document.getElementById('pr-menu')?.remove(); document.getElementById('pr-sed-pick')?.remove(); if (PR?.sed?.where === 'menu') PR.sed = null; document.removeEventListener('mousedown', prMenuOutside, true); document.removeEventListener('keydown', prMenuKey, true);
  const m = PR?.menu; if (!m) return; PR.menu = null; if (resume && m.was && RP?.pred) { RP.playing = true; replayLoop(); }
}
function prMenuPick(k, v) {
  const P = PR, m = P.menu; if (!m) return; const d = m.d, lap = m.lap;
  if (k === 'pace') { m.pace = Math.max(-1500, Math.min(1500, m.pace + +v.v)); document.getElementById('pm-pace').textContent = prPaceLabel(m.pace); return; }
  if (k === 'hide') { replayToggle(m.i); R3.dirty = true; r3Tv(true); prMenuClose(true); return; }
  if (k === 'plan') { prSedOpen(d, 'menu'); const el = document.getElementById('pr-menu'); el.classList.add('wide'); el.innerHTML = el.querySelector('.pm-h').outerHTML + '<div class="pm-sedw">' + prSedHtml() + '</div>'; el.style.left = Math.max(8, Math.min(parseFloat(el.style.left), innerWidth - el.offsetWidth - 8)) + 'px'; el.style.top = Math.max(8, Math.min(parseFloat(el.style.top), innerHeight - el.offsetHeight - 8)) + 'px'; return; }
  const was = m.was; prMenuClose(false);
  const evt = { pit: { kind: 'pit', c: +v.c }, 'pace-set': { kind: 'pace', v: m.pace }, mode: { kind: 'mode', v: v.v }, wing: { kind: 'wing' }, pen: { kind: 'pen', s: v.v === 'dt' ? 'dt' : +v.v }, retire: { kind: 'retire' } }[k]; if (!evt) return;
  prChange((sc) => sc.ev.push({ lap, d, ...evt }), prLeadLap());
  if (was) { RP.playing = true; replayLoop(); }
}

/* ---- actions ---- */
Object.assign(actions, {
  'pr-speed'(el) { if (!RP?.pred) return; RP.speed = +el.dataset.v; document.querySelectorAll('[data-act="pr-speed"]').forEach(b => b.classList.toggle('on', b === el)); },
  'pr-back'(el) { if (!RP?.pred || !el.value) return; const l = +el.value; const S = RP.data.samples; const k = S.findIndex(x => x.f.some(f => f[1] === 1 && f[2] >= l)); RP.T = k > 0 ? Math.max(0, S[k].t - 1) : 0; PR.shownEnd = false; replayShow(true); el.value = ''; },
  'pr-restart'() { if (!RP?.pred) return; RP.T = 0; PR.shownEnd = false; PR.showRes = false; replayShow(true); render(); },
  'pr-pick'(el) { const P = PR; if (!P) return; P.pick = el.value; const O = P.odds; P.seed = el.value === 'typical' ? (O?.typical || 1) : el.value === 'best' ? (O?.best[PLAYER] || P.seed) : el.value === 'worst' ? (O?.worst[PLAYER] || P.seed) : 1 + Math.floor(Math.random() * 100000); P.fixFrom = 0; P.shownEnd = false; prRace(career(), false); render(); },
  'pr-flag'(el) { if (!PR) return; const lap = Math.min(PR.B.n, prLeadLap() + 1); prChange((sc) => sc.ev.push({ lap, kind: el.dataset.v, len: el.dataset.v === 'sc' ? 4 : el.dataset.v === 'vsc' ? 2 : 1 }), lap); toast({ sc: 'Safety car', vsc: 'Virtual safety car', red: 'Red flag' }[el.dataset.v] + ` from lap ${lap}`); },
  'pr-random'() { prChange((sc) => { sc.random = !sc.random; }); },
  'pr-dyn'() { prChange((sc) => { sc.dyn = !sc.dyn; }); },
  'pr-rnd-start'() { prChange((sc) => { sc.rndStart = !sc.rndStart; }); },
  'pr-show-res'() { if (PR) { PR.showRes = true; render(); } },
  'pr-deb'(el) { if (PR) { PR.deb = PR.deb === el.dataset.d ? null : el.dataset.d; render(); } },
  'pr-undo'(el) {
    const k = el.dataset.k; prChange((sc) => {
      const [a, b] = k.split(':'); if (a === 'grid') sc.grid = [...PR.B.grid]; else if (a === 'plan') delete sc.plan[b]; else if (a === 'pace') delete sc.pace[b]; else if (a === 'mode') delete sc.mode[b]; else if (a === 'wx') sc.weather.splice(+b, 1); else if (a === 'ev') sc.ev.splice(+b, 1); else if (a === 'random') sc.random = true; else if (a === 'dyn') sc.dyn = false; else if (a === 'rndStart') sc.rndStart = false;
    });
  },
  'pr-reset'() { if (!PR) return; PR.sc = prScenario(PR.B); PR.seed = 0; PR.fixFrom = 0; PR.odds = null; PR.oddsFor = null; PR.started = false; PR.shownEnd = false; prRace(career(), false); render(); prOddsLater(); },
  'pr-save'() {
    const P = PR; if (!P) return; const name = prompt('A name for this scenario'); if (!name) return; const c = career();
    prSaved(c, P.B.s, P.B.r).push({ name: name.slice(0, 60), sc: JSON.parse(JSON.stringify(P.sc)), seed: P.seed, win: P.sim.order[0], me: P.sim.order.indexOf(PLAYER) + 1 || null }); store.save(); render(); toast('Scenario saved');
  },
  'pr-open'(el) { const P = PR, x = prSaved(career(), P.B.s, P.B.r)[+el.dataset.i]; if (!x) return; P.sc = JSON.parse(JSON.stringify(x.sc)); P.seed = x.seed; P.fixFrom = 0; P.odds = null; P.oddsFor = null; P.started = true; P.shownEnd = false; prRace(career(), false); render(); prOddsLater(); },
  'pr-del'(el) { const c = career(), L = prSaved(c, PR.B.s, PR.B.r); L.splice(+el.dataset.i, 1); store.save(); render(); },
  'pr-grid-mv'(el) { const d = el.dataset.d, v = +el.dataset.v; prChange((sc) => { const k = sc.grid.indexOf(d), j = k + v; if (j < 0 || j >= sc.grid.length) return; sc.grid.splice(k, 1); sc.grid.splice(j, 0, d); }); },
  'pr-grid-reset'() { prChange((sc) => { sc.grid = [...PR.B.grid]; }); },
  'pr-wx-add'() { const a = +document.getElementById('pr-wx-a').value, b = +document.getElementById('pr-wx-b').value, w = +document.getElementById('pr-wx-w').value; if (!(a >= 1) || !(b >= a)) return; prChange((sc) => sc.weather.push({ from: a, to: Math.min(PR.B.n, b), w }), Math.min(a, prLeadLap())); },
  'pr-wx-reset'() { prChange((sc) => { sc.weather = []; }); },
  'pr-pace'(el) { const d = el.dataset.d, v = +el.value; prChange((sc) => { if (v) sc.pace[d] = v; else delete sc.pace[d]; }); },
  'pr-mode'(el) { const d = el.dataset.d, v = el.value; prChange((sc) => { if (v) sc.mode[d] = v; else delete sc.mode[d]; }); },
  'pr-plans-reset'() { prChange((sc) => { sc.plan = {}; sc.pace = {}; sc.mode = {}; }); },
  'pr-plan-edit'(el) { const d = el.dataset.d; if (PR.editPlan === d) { PR.editPlan = null; PR.sed = null; } else { PR.editPlan = d; prSedOpen(d, 'page'); } render(); },
  'pr-st-add'() { const E = PR?.sed; if (!E) return; const k = E.lens.length - 1, L = E.lens[k]; let a = 0; for (let j = 0; j < k; j++) a += E.lens[j]; const from = Math.max(a + 1, E.min); const left = a + L - from + 1; if (left < 2) return toast('No laps left for another stint'); const cut = from - a - 1 + Math.ceil(left / 2); E.lens[k] = cut; E.lens.push(L - cut); E.seq.push(E.seq[k] === 18 ? 17 : 18); prSedDraw(); },
  'pr-st-del'() { const E = PR?.sed; if (!E || E.seq.length < 2) return; const L = E.lens.pop(); E.seq.pop(); E.lens[E.lens.length - 1] += L; prSedDraw(); },
  'pr-plan-x'() { const E = PR?.sed; if (!E) return; if (E.where === 'menu') return prMenuClose(true); PR.sed = null; PR.editPlan = null; render(); },
  'pr-plan-save'() { const E = PR?.sed; if (!E) return; const p = { seq: [...E.seq], lens: [...E.lens] }, d = E.d; p.lens[p.lens.length - 1] = Math.max(1, PR.B.n - p.lens.slice(0, -1).reduce((x, v) => x + v, 0)); const menu = E.where === 'menu', was = PR.menu?.was; PR.sed = null; PR.editPlan = null; if (menu) prMenuClose(false); prChange((sc) => { sc.plan[d] = p; }, prLeadLap()); if (menu && was) { RP.playing = true; replayLoop(); } },
  'pr-plan-def'(el) { const d = el.dataset.d, menu = PR.sed?.where === 'menu', was = PR.menu?.was; PR.editPlan = null; PR.sed = null; if (menu) prMenuClose(false); prChange((sc) => { delete sc.plan[d]; }); if (menu && was) { RP.playing = true; replayLoop(); } },
});
// dragging a driver on the grid
document.addEventListener('dragstart', (e) => { const tr = e.target.closest?.('#pr-grid tr[data-d]'); if (tr) { e.dataTransfer.setData('text/plain', tr.dataset.d); e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', (e) => { if (e.target.closest?.('#pr-grid tr[data-d]')) e.preventDefault(); });
document.addEventListener('drop', (e) => { const tr = e.target.closest?.('#pr-grid tr[data-d]'); if (!tr || !PR) return; e.preventDefault(); const d = e.dataTransfer.getData('text/plain'), to = tr.dataset.d; if (!d || d === to) return; prChange((sc) => { const k = sc.grid.indexOf(d); sc.grid.splice(k, 1); sc.grid.splice(sc.grid.indexOf(to) + (k <= sc.grid.indexOf(to) ? 1 : 0), 0, d); }); });
