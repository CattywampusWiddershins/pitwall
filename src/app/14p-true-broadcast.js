/* Pitwall — True Broadcast Mode. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  A race replay played the way television shows it. The viewer can only play, pause, go back and turn it off; the rest
  is the director's:
  - the pictures: the leading pack through the first half of lap 1, then the action (passes, battles, contact,
    undercuts, retirements, as the highlights find them, the biggest first); in between, a car catching the one ahead
    from seconds back (tbChases: now and then, the most telling first; one for a high place over a lesser moment), else
    the leader or the closest fight. A car once picked is followed for 20 s at least (the user's rule): only a pass for
    the lead cuts in sooner; the winner's finish starts where the shot before it began, if that one was shorter. A big
    pass the pictures missed comes again later, as a REPLAY (with the wipe
    either side): never within 30 s of it, in a quiet spell found with hindsight (about 3 in 10 may run over other action,
    the further down the order the better), and the race goes on meanwhile, as on television.
  - the tower: the whole field as always, cycling its modes by itself (mostly the interval, sometimes the gap to the
    leader, now and then the last lap, the fastest lap, tyres or stops), the minibox in it.
  - the graphics, at the top centre one at a time: Race Control (DRS or overtake mode enabled; incidents NOTED, then
    UNDER INVESTIGATION and the decision, see tbPens), the fastest lap and retirements. Along the bottom: a battle to
    come (BATTLE IN n laps: a car catching from seconds back, never two already within a second, as we can see they're
    fighting), an undercut, a pit stop. The championship when the title picture moves (in a decider, now and then and on the last lap).
  Everything but the replays is worked out from the race once, so going back plays it the same way again.
*/
const TB = { on: false, plan: null, rp: null, rpl: null, done: new Set(), mode: null, wipeAt: 0 };
const TBX = { champCool: 15, foldBody: 1.1, fold: 1.7, minShot: 20, pre: 8, rcLen: 5.5, flLen: 5, outLen: 5, lowLen: 6.5, lapLen: 8, champLen: 10, invAfter: 30, endAfter: 6, rplWait: 30, rplLook: 240, rplGap: 15, rplOver: 0.3 };
const tbUp = (i) => { const id = RP.idOf(i); return id ? r3Up(id) : '?'; };
const tbFirst = (i) => { const n = dName(RP.s, RP.idOf(i)) || ''; return n.split(' ').slice(0, -1).join(' ') || n; };
const tbCol = (i) => R3.src?.cars?.find(c => c.i === i)?.col || teamColor(RP.s, RP.idOf(i));
const tbOk = () => TB.on && RP && !RP.pred && !R3.clip && R3.src && !R3.src.laps && !RP.data.meta.lapByLap;

/**
 * The penalty story of a race, with hindsight: [{ i, other, t (the game's ruling), inv (under investigation, or null for a
 * warning), dec (the decision), served, words (what for), says (the decision in words) }]. Collision warnings and every
 * penalty are told; track limits warnings are too many to. A penalty is always announced before it's served.
 */
function tbPens(rp = RP) {
  if (rp.tbPens) return rp.tbPens; const out = []; rp.tbPens = out; const D1 = rp.data, smp = D1.samples, game = rp.s.weekends[rp.r.id]?.sessions?.[rp.k]?.game; if (!game?.penalties?.length || D1.meta.lapByLap) return out;
  const iOf = {}; for (const x of smp[0]?.f || []) { const d = rp.idOf(x[0]); if (d) iOf[d] = x[0]; }
  const lapLen = rp.dur / Math.max(1, D1.meta.totalLaps || 50), at = (t) => smp[smpIdx(smp, Math.max(0, t))];
  for (const q of game.penalties) {
    const i = iOf[q.d]; if (i == null || q.t == null) continue; const t = clipAt(smp, q.t); if (t == null) continue; const warn = q.type === WARNING; if (warn && !COLLISION_INFR.includes(q.infr)) continue;
    // served: a drive-through or a stop-go at the next time in the pits; a time penalty at the next stop, else at the end
    let served = null; for (let k = smpIdx(smp, t + 1); k < smp.length && !warn; k++) { const x = smp[k].f.find(y => y[0] === i); if (!x || x[7] !== 2) break; if (x[6] && !(smp[k - 1]?.f.find(y => y[0] === i)?.[6])) { served = smp[k].t; break; } }
    let dec = t + Math.min(2 * lapLen, 240), inv = warn ? null : t + TBX.invAfter; if (served != null) { dec = Math.min(dec, served - 8); if (inv != null) inv = Math.min(inv, dec - 7); }
    dec = Math.max(dec, t + 9); if (inv != null) inv = Math.max(t + 4.5, Math.min(inv, dec - 4.5));
    const words = (INFRINGEMENTS[q.infr] || 'an incident').replace(/^an? /, '').toUpperCase(), says = warn ? 'NO FURTHER ACTION' : q.type === 4 ? `${q.time || 5} SECOND TIME PENALTY` : q.type === 0 ? 'DRIVE THROUGH PENALTY' : q.type === 1 ? `${q.time ? q.time + ' SECOND ' : ''}STOP AND GO PENALTY` : q.type === 6 ? 'DISQUALIFIED' : 'PENALTY';
    const x0 = at(t).f.find(y => y[0] === i); out.push({ i, other: iOf[q.other] ?? null, t, inv, dec, served: served ?? (warn ? dec : rp.dur), warn, words, says, lap: q.lap || x0?.[2] || 1 });
  }
  return out.sort((a, b) => a.t - b.t);
}
/** A car's mark in the tower now: 'inv' (under investigation: the yellow "!"), 'pen' (a penalty still to serve: the red one) or null. */
function tbPenMark(i, T = RP.T) {
  let m = null; for (const p of tbPens()) { if (p.i !== i || T < p.t) continue; if (p.inv != null && T >= p.inv && T < p.dec) m = 'inv'; else if (!p.warn && T >= p.dec && T < p.served) m = 'pen'; } return m;
}

/* ---- the plan: worked out once a race ---- */
function tbPlan(rp0 = RP) { if (!rp0.tbPlan) reelWith(rp0, () => tbPlanOf(rp0)); return rp0.tbPlan; }
function tbPlanOf(rp0) {
  const rp = rp0, smp = rp.data.samples, dur = rp.dur, M = reelMoments(rp), P = { rp, shots: [], top: [], low: [], champ: [], replays: [], tower: [] }; rp.tbPlan = P;
  const lapAt = (t) => Math.max(1, ...smp[smpIdx(smp, Math.max(0, t))].f.map(x => x[1] === 1 ? x[2] : 0)), n = rp.data.meta.totalLaps || lapAt(dur), lapLen = dur / Math.max(1, n);
  const lapStart = (L) => smp.find(S => S.f.some(x => x[1] === 1 && x[2] >= L))?.t;
  // the pictures: second by second, the best moment on (a shot keeps four seconds at least); between them the leader, or the closest fight
  const start = M.start || 0, half1 = (lapStart(2) ?? start + lapLen) * 0.5 + start * 0.5; let cur = null;
  const fight = (t) => { const S = smp[smpIdx(smp, t)]; if (S.sc) return null; const by = S.f.filter(x => x[1] > 0 && x[7] === 2 && !x[6]).sort((a, b) => a[1] - b[1]); for (let j = 1; j < Math.min(by.length, 12); j++) if (by[j][5] > 0 && by[j][5] < 1000 && by[j][1] === by[j - 1][1] + 1) return by[j][0]; return null; };
  const lead = (t, k = 1) => smp[smpIdx(smp, t)].f.find(x => x[1] === k)?.[0];
  // a car catching the one ahead: a shot of it now and then (the most telling first: high up, fast, and one that gets there)
  const chases = []; { const runs = []; for (const c of tbChases(rp)) { const R = runs.find(z => z.a === c.a && z.b === c.b && c.L - z.list[z.list.length - 1].L <= 2); if (R) R.list.push(c); else runs.push({ a: c.a, b: c.b, list: [c] }); }
    const cand = []; for (const R of runs) R.list.forEach((c, j) => { if (j % 4 === 0 || (c.laps <= 3 && j === R.list.length - 1)) cand.push({ ...c, score: 100 - c.pos * 4 + Math.min(1.5, c.rate) * 12 + (c.caught != null ? 20 : 0) + (c.laps <= 4 ? 10 : 0) }); });
    for (const c of cand.sort((x, y) => y.score - x.score)) { const from = c.t + 3, to = from + TBX.minShot; if (from < half1 + 60 || c.pos > 15 || chases.some(z => Math.abs(z.from - from) < 75 || (z.a === c.a && z.b === c.b && Math.abs(z.from - from) < (c.laps <= 3 ? 60 : 150)))) continue; chases.push({ ...c, from, to }); } }
  for (let t = 0; t < dur; t += 1) {
    let m = M.list.filter(x => t >= x.from - 1 && t < x.to).sort((a, b) => b.score - a.score)[0], want; const ch = chases.find(c => t >= c.from && t < c.to); if (m && ch && ch.score > m.score) m = null;
    if (t < half1) want = { i: lead(t, 2) ?? lead(t), why: 'start' }; else if (m) { const sq = m.seq?.find(q => t >= q.from && t < q.to); want = { i: sq ? sq.i : m.i, why: m.kind, m }; } else if (ch) want = { i: ch.b, why: 'chase', ch }; else { const f = cur && cur.why === 'fight' && t - cur.from < 30 ? cur.i : fight(t); want = f != null ? { i: f, why: 'fight' } : { i: lead(t), why: 'lead' }; }
    if (want.i == null) continue; if (cur && cur.i === want.i) { cur.to = t + 1; if (want.m) cur.m ||= want.m; continue; }
    if (cur && t - cur.from < TBX.minShot && !(want.m?.kind === 'pass' && want.m.pos === 1)) { cur.to = t + 1; continue; } /* (20 s on a car once picked: only a pass for the lead cuts in sooner) */
    cur = { from: t, to: t + 1, i: want.i, why: want.why, m: want.m || null, ch: want.ch || null }; P.shots.push(cur);
  }
  // the finish: the winner over the line, unless someone else is passing just then (the winner in the minibox meanwhile); the results after
  const fw = (M.finish || []).find(f => f.pos === 1); if (fw) { P.fin = fw; const a = fw.t - 8, b = fw.t + 5, pass = M.list.find(m => m.kind === 'pass' && m.i !== fw.i && m.t >= a && m.t <= fw.t + 1);
    if (pass) P.finMini = { i: fw.i, t: fw.t, big: 1 }; else { const c0 = P.shots.find(s => s.from < a && s.to > a), a2 = c0 && (c0.i === fw.i || a - c0.from < TBX.minShot) ? c0.from : a, b2 = Math.max(b, a2 + TBX.minShot); P.finTo = b2; /* (a shot the finish would cut short: the winner from where it began; the winner on screen 20 s at least) */
      const S = []; for (const s of P.shots) { if (s.to <= a2 || s.from >= b2) { S.push(s); continue; } if (s.from < a2) S.push({ ...s, to: a2 }); if (s.to > b2) S.push({ ...s, from: b2 }); } S.push({ from: a2, to: b2, i: fw.i, why: 'finish', m: null }); P.shots = S.sort((x, y) => x.from - y.from); }
    (rp.tbEnd ||= reelEndPrep(rp.s, rp.r.id, rp.k || 'R').catch(() => null)).then(e => { P.end = e; }); }
  // REPLAYs: a big pass the pictures didn't have, shown later with hindsight: 30 s after it at the soonest, where nothing
  // much is happening; if no such spell, over the least action, the further down the order the better (3 in 10 at most)
  { const act = M.list.map(m => ({ a: m.from, b: m.to, w: 1.05 - Math.min(20, m.pos || 20) / 20 })); act.push({ a: 0, b: half1 + 20, w: 9 }); /* (the start: never) */
    const end = (lapStart(n) ?? dur - lapLen) - 5; let over = 0; /* (the last lap: none) */
    const want = M.list.filter(m => (m.kind === 'pass' || m.kind === 'contact') && m.score >= 70 && !P.shots.some(s => s.i === m.i && s.from <= m.t && s.to >= m.t - 1)).sort((a, b) => a.t - b.t);
    for (const m of want) {
      const from = m.t - 7, to = m.t + 3, len = to - from; let best = null;
      for (let s = Math.ceil(m.t + TBX.rplWait); s <= m.t + TBX.rplWait + TBX.rplLook && s + len < end; s++) {
        if (P.replays.some(r => s < r.at + (r.to - r.from) + TBX.rplGap && s + len + TBX.rplGap > r.at)) continue;
        let c = 0; for (const x of act) if (x.a < s + len && x.b > s) c += x.w; const cost = c * 10 + (s - m.t) * 0.01; if (!best || cost < best.cost) best = { s, c, cost };
      }
      if (!best || best.c >= 9) continue; if (best.c > 0) { if (over + 1 > Math.max(1, (P.replays.length + 1) * TBX.rplOver)) continue; over++; }
      P.replays.push({ at: best.s, from, to, i: m.i, key: `r${Math.round(m.t)}` });
    } P.replays.sort((a, b) => a.at - b.at); }
  // the top centre: Race Control, the fastest lap, retirements (one at a time: whoever's later waits)
  const top = []; const rc = (t, l1, l2, st, cls = '', pri = 2) => top.push({ t, len: TBX.rcLen, kind: 'rc', l1, l2, st, cls, pri });
  const new26 = rp.s.year >= 2026, drs = new26 ? 'OVERTAKE MODE ENABLED' : 'DRS ENABLED';
  const l3 = lapStart(3); if (l3 != null) rc(l3 + 1, 'RACE CONTROL', drs, '', '', 3);
  for (const e of replayMoments()) if (e.kind === 'sc' && /in|ends/i.test(e.label)) { const L = lapAt(e.t), t = lapStart(L + 2); if (t != null && t < dur - 5) rc(t + 1, 'RACE CONTROL', drs, '', '', 3); }
  // (one incident, however many the game rules on: both drivers in a collision are told once, each decision on its own)
  const inc = []; for (const p of tbPens()) { const pair = [p.i, p.other].filter(x => x != null).sort().join('|'); let I = inc.find(x => x.pair === pair && x.words === p.words && Math.abs(x.t - p.t) < 60); if (!I) inc.push(I = { pair, words: p.words, t: p.t, lap: p.lap, inv: null, ps: [], who: p.other != null ? `${tbUp(p.i)} / ${tbUp(p.other)}` : tbUp(p.i) }); I.ps.push(p); if (p.inv != null) I.inv = I.inv == null ? p.inv : Math.min(I.inv, p.inv); }
  for (const I of inc) { const l1 = `RACE CONTROL: ${I.who} INCIDENT`, l2 = `LAP ${I.lap} - ${I.words}`; rc(I.t + 0.5, l1, l2, 'NOTED', '', 1); if (I.inv != null) { rc(I.inv, l1, l2, 'UNDER INVESTIGATION', 'inv', 1); top[top.length - 1].ps = I.ps; } for (const p of I.ps) { rc(p.dec, I.ps.length > 1 ? `RACE CONTROL: ${tbUp(p.i)} INCIDENT` : l1, l2, p.says, p.warn ? '' : 'pen', 1); top[top.length - 1].p = p; } }
  // new fastest laps, from lap 3 (one in a minute and a half at most)
  const fin = []; for (const [i0, laps] of Object.entries(rp.data.laps || {})) { const i = +i0; let L = 1; for (const S of smp) { const x = S.f.find(y => y[0] === i); if (!x) continue; while (x[2] > L) { const l = laps?.[L - 1]; if (l?.[0] > 0 && (l[1] & 1) && L >= 2) fin.push({ i, t: S.t, ms: l[0], lap: L, c: x[9] }); L++; } } }
  let best = Infinity, lastFl = -999; for (const f of fin.sort((a, b) => a.t - b.t)) if (f.ms < best) { best = f.ms; if (lapAt(f.t) >= 3 && f.t - lastFl > 90) { lastFl = f.t; top.push({ t: f.t + 1, len: TBX.flLen, kind: 'fl', ...f, pri: 2 }); } }
  for (const e of replayMoments()) if (e.kind === 'dnf') top.push({ t: e.t + 1.5, len: TBX.outLen, kind: 'out', i: e.ids[0], lap: e.lap, pri: 2 });
  top.sort((a, b) => a.t - b.t || a.pri - b.pri); let free = 0; for (const g of top) { g.t = Math.max(g.t, free); free = g.t + g.len + 0.4; } P.top = top.filter(g => g.t < dur);
  for (const g of P.top) if (g.p) g.p.dec = Math.max(g.p.dec, g.t); /* (the tower's marks follow the messages, wherever the queue put them) */
  for (const g of P.top) for (const p of g.ps || []) if (p.inv != null) p.inv = Math.min(Math.max(p.inv, g.t), p.dec - 1);
  // along the bottom: a battle to come, an undercut as it plays out (in place of the pit stop of the car that answered it), the pit stop of the car in view
  const low = [];
  for (const s of P.shots) if (s.why === 'chase' && s.ch && s.to - s.from >= 8) low.push({ t: s.from + 2, len: TBX.lowLen, kind: 'chase', a: s.ch.a, b: s.ch.b, gap: s.ch.gap, rate: s.ch.rate, laps: s.ch.laps });
  for (const m of M.list) if (m.kind === 'undercut' && m.seq?.[1]) low.push({ t: m.seq[1].to - 2, len: TBX.lowLen, kind: 'uc', a: m.ids[0], b: m.ids[1], made: /undercuts/.test(m.label) });
  const pitOut = {}; for (let k = 1; k < smp.length; k++) for (const x of smp[k].f) { const p = smp[k - 1].f.find(y => y[0] === x[0]); if (!p) continue; if (x[6] && !p[6]) pitOut[x[0]] = smp[k].t; if (!x[6] && p[6] && pitOut[x[0]] != null && x[7] === 2 && !low.some(g => g.kind === 'uc' && g.b === x[0] && Math.abs(g.t - smp[k].t) < 15)) { const s = P.shots.find(q => q.i === x[0] && q.from <= smp[k].t && q.to > smp[k].t); if (s) low.push({ t: smp[k].t + 1, len: TBX.lowLen, kind: 'pit', i: x[0], lane: smp[k].t - pitOut[x[0]], c: x[9], pos: x[1] }); } }
  // LAST 4 LAPS / LAST LAP (the user's rules): a car catching the one ahead at a strong pace, as it crosses the line with either of them on screen; LAST LAP, by sector, when it took 0.4 s or more out of it in a lap (or, having been catching, lost that much), never within three laps of the last one (LAST 4 LAPS then)
  { const LP = rp.data.laps || {}, ok = (i, L, sec) => { const l = LP[i]?.[L - 1]; return !!l && l[0] > 0 && !!(l[1] & 1) && (!sec || l[2] > 0 && l[3] > 0 && l[4] > 0); };
    const cross = new Map(); for (let k = 1; k < smp.length; k++) { const pv = new Map(smp[k - 1].f.map(y => [y[0], y])); for (const x of smp[k].f) { const p = pv.get(x[0]); if (p && x[2] > p[2]) { if (!cross.has(x[0])) cross.set(x[0], []); cross.get(x[0]).push({ L: x[2], t: smp[k].t, k, pos: x[1], gap: x[5] || 0 }); } } }
    const runs = []; for (const c of tbChases(rp)) { const R = runs.find(z => z.a === c.a && z.b === c.b && c.L - z.to <= 2); if (R) R.to = c.L; else runs.push({ a: c.a, b: c.b, from: c.L, to: c.L }); }
    const seen = (i, t) => P.shots.some(s => s.i === i && s.from <= t && s.to >= t + 7);
    for (const R of runs) { let l1 = -99, last = -99;
      for (const c of cross.get(R.b) || []) { if (c.L < R.from || c.L > R.to + 2) continue; const ah = smp[c.k].f.find(y => y[1] === c.pos - 1); if (ah?.[0] !== R.a || c.gap < 1000 || smp[c.k].sc) break; /* (passed, together, or a safety car: over) */ const L = c.L - 1;
        if (!ok(R.a, L) || !ok(R.b, L)) continue; const d = LP[R.b][L - 1][0] - LP[R.a][L - 1][0], big = (d <= -400 || d >= 400 && c.L > R.from) && ok(R.a, L, 1) && ok(R.b, L, 1), four = [1, 2, 3].every(j => ok(R.a, L - j) && ok(R.b, L - j));
        const kind = big && L - l1 > 3 ? 'l1' : four && (c.L <= R.to || big) ? 'l4' : null; if (!kind || L - last < 2 || !(seen(R.a, c.t + 1) || seen(R.b, c.t + 1))) continue;
        low.push({ t: c.t + 1, len: TBX.lapLen, kind, a: R.a, b: R.b, L }); last = L; if (kind === 'l1') l1 = L; } } }
  low.sort((a, b) => a.t - b.t); free = 0; const pairAt = {}; for (const g of low) { const pk = g.kind === 'chase' ? [g.a, g.b].sort().join('|') : null; if (g.t < free || pk && g.t - (pairAt[pk] ?? -999) < 150) g.skip = true; else { free = g.t + g.len + (g.kind === 'chase' ? 30 : 6); if (pk) pairAt[pk] = g.t; } } /* (a battle to come at most every 37 s, the same two every two and a half minutes) */ P.low = low.filter(g => !g.skip);
  P.radio = tbRadioPlan(rp, P); /* (the team radio) */
  // the championship: when a pass changes the title picture (in a decider, every eight laps or so and on the last lap too)
  let dec = false; try { dec = !!liveStandings(career(), rp.s, rp.r, { key: rp.k === 'SPR' ? 'SPR' : 'R', field: [] }, rp.idOf).canDecide; } catch { /* none */ }
  // each one about someone: the title rival who passed, the leader in a decider, or the team whose pass moved the constructors' top three
  const PTS = rp.k === 'SPR' ? D.SPRINT_POINTS : D.RACE_POINTS, base = (kind) => { try { return Object.fromEntries(liveStandings(career(), rp.s, rp.r, { key: rp.k === 'SPR' ? 'SPR' : 'R', field: [] }, rp.idOf, kind).rows.map(x => [x.id, x.pts])); } catch { return null; } }, bD = base('driver'), bT = career().single ? null : base('team');
  const order = (t, B, team) => { const pts = { ...B }; for (const x of smp[smpIdx(smp, Math.max(0, t))].f) { const d = rp.idOf(x[0]); if (!d || x[1] < 1 || !(x[7] === 2 || x[7] === 3)) continue; const id = team ? teamOf(rp.s, d)?.id : d; if (id) pts[id] = (pts[id] || 0) + (PTS[x[1] - 1] || 0); } return Object.entries(pts).sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  const iOf = (d) => smp[0]?.f.find(x => rp.idOf(x[0]) === d)?.[0];
  const ch = []; for (const e of r3Moves()) if (e.why === 'title') ch.push([e.t + 3, { i: e.i }]);
  if (dec && bD) { const at = (t) => ch.push([t, { i: iOf(order(t, bD)[0]) }]); for (let L = 8; L < n; L += 8) { const t = lapStart(L); if (t != null) at(t + 20); } const t = lapStart(n); if (t != null) at(t + 15); }
  if (bT) for (const m of M.list) if (m.kind === 'pass' && m.pos <= 10) { const a = order(m.t - 2, bT, 1).slice(0, 3), b = order(m.t + 2, bT, 1).slice(0, 3); if (a.join() !== b.join()) { const d = rp.idOf(m.i), tm = d && teamOf(rp.s, d)?.id; ch.push([m.t + 3, { team: b.includes(tm) ? tm : b[0] }]); } }
  for (const [t, sub] of ch.sort((a, b) => a[0] - b[0])) if (!P.champ.some(([a]) => Math.abs(a - t) < 40)) P.champ.push([t, t + TBX.champLen, sub]);
  // the tower's modes: always the interval first (the user's rule); then mostly the interval, the gap to the leader for a while, now and then something else
  // the tower shut to its head from the start until the leader's into the last third of lap 1 (the user's rule; from a recording that starts at the start)
  { const L = recLapLen(smp); P.shutTo = 0; if (L > 1000 && smp[0]?.t < 30 && smp[0].f.length && smp[0].f.every(x => x[2] <= 1)) { const j = smp.findIndex(S => S.f.some(x => x[2] > 1 || x[2] === 1 && x[3] >= L * 2 / 3)); P.shutTo = j > 0 ? smp[j].t : 0; } }
  const R = seeded(`tb${rp.data.meta.key}`), other = ['last', 'best', 'age', 'stops']; for (let t = 0; t < dur;) { const u = t === 0 ? 0 : R(), mode = u < 0.56 ? 'int' : u < 0.8 ? 'gap' : other[Math.floor(R() * other.length)], len = mode === 'int' ? 40 + R() * 40 : mode === 'gap' ? 25 + R() * 25 : 12 + R() * 6; P.tower.push([t, mode]); t += len; }
  // after the flag: only what's still a fight shown (two cars within a second, anywhere on the lap), each from the end of
  // the one before; after the last of them the winner's cool-down lap, never cut away from; once every car is home, the parc fermé
  const W = fw ? tbTitleOf(rp.s, rp.r, rp.k, rp.data, rp.idOf) : null; P.title = W?.home != null ? W : null;
  if (fw) { const H = tbHome(rp), b0 = P.finTo ?? fw.t + 5; let pfAt = Math.min(dur, fw.t + 8);
    if (P.title) { /* (the title decided here, the user's rule: the champion over the line and round the cool-down lap till the parc fermé, 15 s of it at least; no one else after the flag) */
      const C = P.title, S2 = []; for (const s of P.shots) if (s.from < b0) S2.push(s.to > b0 ? { ...s, to: b0 } : s); let t0 = b0;
      if (C.i !== fw.i && C.home + 1 > b0) { S2.push({ from: b0, to: C.home + 1, i: C.i, why: 'after', m: null }); t0 = C.home + 1; }
      S2.push({ from: t0, to: dur, i: C.i, why: 'cool', m: null }); P.shots = S2; const seen = C.i === fw.i ? C.home : Math.max(C.home, b0);
      P.ccard = { t: Math.max(C.home + 1.5, fw.t + TBG.boxLen + 1.3), len: TBG.card, i: C.i, d: C.d }; /* (the world champion's card on the cool-down lap: after the winner's box; the parc fermé waits for it) */
      pfAt = Math.min(dur, Math.max(seen + TBX.champCool, H ? H.last + 2 : 0, t0 + 4, P.ccard.t + P.ccard.len + 0.4)); }
    else if (H && H.last > b0) { const act = [];
      for (let k = Math.max(1, smpIdx(smp, b0)); k < smp.length && smp[k].t <= H.last; k++) { const T = smp[k].t, pv = smp[k - 1], at = (x) => x[2] * H.L + x[3];
        const on = smp[k].f.filter(x => H.run.has(x[0]) && !(H.home.get(x[0]) <= T)).map(x => { const p = pv.f.find(y => y[0] === x[0]); return { i: x[0], D: at(x), v: Math.max(20, p ? (at(x) - at(p)) / Math.max(0.05, T - pv.t) : 60) }; }).sort((a, b) => b.D - a.D);
        for (let j = 1; j < on.length; j++) if ((on[j - 1].D - on[j].D) / on[j].v < 1) { act.push([T, on[j].i]); break; } }
      const segs = []; for (const [T, i] of act) { const z = segs[segs.length - 1]; if (z && T - z.b <= 3) z.b = T; else segs.push({ a: T, b: T, i }); }
      const S2 = []; for (const s of P.shots) if (s.from < b0) S2.push(s.to > b0 ? { ...s, to: b0 } : s); let t0 = b0;
      for (const g of segs) { if (g.b + 1.5 <= t0) continue; /* (over while the one before was on) */ const to = Math.max(g.b + 1.5, t0 + TBX.minShot); S2.push({ from: t0, to, i: g.i, why: 'after', m: null }); t0 = to; }
      S2.push({ from: t0, to: dur, i: fw.i, why: 'cool', m: null }); P.shots = S2; pfAt = Math.min(dur, Math.max(t0 + TBX.minShot, H.last + 2)); }
    P.pf = { at: pfAt, dur: PFX.dur }; P.replays = P.replays.filter(r => r.at + (r.to - r.from) < b0); P.top = P.top.filter(g => g.t + g.len <= pfAt); P.low = P.low.filter(g => g.t + g.len <= pfAt); P.radio = P.radio.filter(g => g.t + g.len <= pfAt); P.champ = P.champ.filter(([a]) => a < pfAt - 4); }
  P.box = tbBoxPlan(rp, P); /* (the driver's box) */
  P.coolAt = P.fin ? P.shots.find(s => s.why === 'cool')?.from ?? (P.finTo != null && P.finTo < (P.pf?.at ?? 0) ? P.finTo : null) : null; /* (the cut to a cool-down lap: the tower folds away, the user's rule) */
  return P;
}
/**
 * Who's catching whom, with hindsight: a car several seconds behind the one ahead, taking time out of it lap after lap
 * (two seconds or more behind, 0.3 s a lap or more over the last three, none of them lost by much), on course to be on its tail within ten laps and before the flag; no
 * stops, safety cars or the first laps in it. One a lap, as the chaser crosses the line: [{ a, b (the cars), pos (the
 * place they fight for), L (the lap), t, gap (s), rate (s a lap), laps (till they're within a second), caught (when they
 * were, or null) }].
 */
function tbChases(rp) {
  const smp = rp.data.samples, n = rp.data.meta.totalLaps || 0, by = new Map(), pits = new Map(), sc = new Float64Array(smp.length + 1); let prev = new Map();
  for (let k = 0; k < smp.length; k++) {
    const S = smp[k], cur = new Map(); sc[k + 1] = sc[k] + (S.sc ? 1 : 0);
    for (const x of S.f) { cur.set(x[0], x); const p = prev.get(x[0]); if (!p) continue;
      if (x[6] && !p[6]) { if (!pits.has(x[0])) pits.set(x[0], []); pits.get(x[0]).push([S.t, Infinity]); } else if (!x[6] && p[6]) { const z = pits.get(x[0]); if (z?.length) z[z.length - 1][1] = S.t; }
      if (x[2] > p[2] && x[1] > 1) { const ah = S.f.find(y => y[1] === x[1] - 1); if (!by.has(x[0])) by.set(x[0], []); by.get(x[0]).push({ L: x[2], t: S.t, k, pos: x[1], gap: (x[5] || 0) / 1000, ah: ah?.[0], ok: x[7] === 2 && !x[6] && !!ah && ah[7] === 2 && !ah[6] }); } }
    prev = cur;
  }
  const inPit = (i, a, b) => (pits.get(i) || []).some(([p, q]) => p < b + 5 && q > a - 5), out = [];
  for (const [b, E] of by) for (let j = 3; j < E.length; j++) {
    const e = E[j], e0 = E[j - 3], a = e.ah; if (e.L < 5 || e.L - e0.L !== 3 || a == null || e.gap < 2 || e.gap > 15) continue;
    if (!E.slice(j - 3, j + 1).every(q => q.ah === a && q.ok && q.gap > 0)) continue;
    let fair = true; for (let s = j - 2; s <= j; s++) if (E[s - 1].gap - E[s].gap < -0.15) fair = false; const rate = (e0.gap - e.gap) / 3; if (!fair || rate < 0.3) continue;
    if (sc[e.k + 1] - sc[e0.k] > 0 || inPit(a, e0.t, e.t) || inPit(b, e0.t, e.t)) continue;
    const laps = Math.max(1, Math.ceil((e.gap - 0.9) / rate)); if (laps > 10 || (n && e.L + laps > n)) continue; /* (ten laps off at most, and before the flag) */
    let caught = null; for (let m = j + 1; m < E.length && E[m].ah === a; m++) if (E[m].gap > 0 && E[m].gap < 1) { caught = E[m].t; break; }
    out.push({ a, b, pos: e.pos - 1, L: e.L, t: e.t, gap: e.gap, rate, laps, caught });
  }
  return out.sort((x, y) => x.t - y.t);
}
/** After the winner's flag, from the recording: { L (the lap's length), run (the cars still running then), home (when each crossed the line), last (when the last of them did) }, or null. */
/**
 * The drivers' title, when this race decides it: { d (the champion), i (the car), home (when it took the flag; null: it
 * didn't), flag (when the winner did) }, from the recording D as it ends, with the championship as it was before the race.
 */
function tbTitleOf(s, r, k, D, idOf) {
  if (!(k === 'R' || k === 'SPR') || !D?.samples?.length) return null; const S = D.samples, last = S[S.length - 1], L = recLapLen(S), F = L > 1000 ? recFlag(S, L) : null; if (!F) return null;
  let T; try { T = liveStandings(career(), s, r, { key: k === 'SPR' ? 'SPR' : 'R', field: last.f.map(x => ({ i: x[0], pos: x[1], st: x[7] })) }, idOf); } catch { return null; }
  if (!T?.decidedNow || T.decided) return null; const d = T.rows[0]?.id, i = last.f.find(x => idOf(x[0]) === d)?.[0]; if (i == null) return null;
  let home = null; const was = new Map(S[F.j - 1].f.map(x => [x[0], x[3]])); for (let j = F.j; j < S.length && home == null; j++) { const x = S[j].f.find(y => y[0] === i); if (!x) continue; const p = was.get(i); if (p != null && x[3] < p - L / 2) home = S[j].t; was.set(i, x[3]); }
  return { d, i, home, flag: F.t };
}
function tbHome(rp) {
  const S = rp.data.samples, L = recLapLen(S), F = L > 1000 ? recFlag(S, L) : null; if (!F) return null;
  const was = new Map(S[F.j - 1].f.map(x => [x[0], x[3]])), run = new Set(S[F.j - 1].f.filter(x => x[1] > 0 && x[7] === 2).map(x => x[0])), home = new Map();
  for (let i = F.j; i < S.length; i++) for (const x of S[i].f) { const p = was.get(x[0]); if (p != null && x[3] < p - L / 2 && !home.has(x[0])) home.set(x[0], S[i].t); was.set(x[0], x[3]); }
  let last = 0; for (const i of run) if (home.has(i)) last = Math.max(last, home.get(i)); return { L, run, home, last };
}
/** The results pages over the race, after the finish, on the broadcast's timeline (where the race's recording stops first, they run on past its end: see tbOver). */
function tbEndDraw(el) {
  tbEndSong();
  let cv = el.querySelector('.tb-end'); const E = TB.end, u = E ? tbEndU(E) : 0, res = !!E && u >= 0 && u <= E.E.dur, P = RP.tbPlan, now = RP.T + (TB.tail || 0);
  const Z = P?.pf && pfCan() ? { at: P.pf.at, dur: P.pf.dur, end: P.end ? tbEndAt(P) : null } : null, ov = !!Z && now >= Z.at - PFX.bars && now < (Z.end ?? Z.at + Z.dur) + PFX.bars; /* (the parc fermé: the bars into it and out, the winner's card) */
  if (!res && !ov) { cv?.remove(); R3.covered = false; const E2 = P?.end; if (E2 && P.fin) { if (now >= tbEndAt(P) - 4 && now < tbEndAt(P)) { const r = Math.min(2, devicePixelRatio || 1); reelEndReady(E2, Math.round(el.clientWidth * r), Math.round(el.clientHeight * r)); } else if (E2.lay) E2.lay = null; } return false; } /* (the pages made a few seconds before they're needed, let go once they're done with) */
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'tb-end'; el.querySelector('.r3-tags').after(cv); } const r = Math.min(2, devicePixelRatio || 1), W = Math.round(el.clientWidth * r), H = Math.round(el.clientHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); if (res) reelEndDraw(g, W, H, E.E, u); if (ov && PF.film && now >= Z.at && now < Z.at + Z.dur) preDraw(g, W, H, PF.film.frames, (now - Z.at) * PF.film.fps); if (ov) pfOver(g, W, H, Z, now); R3.dirty = true;
  R3.covered = res && !ov && u >= HL_END.fade; tbEndKick(); return true; /* (the results cover it all: the 3D under them isn't drawn meanwhile) */
}
/** The results drawn every frame while they're up (the rest of Broadcast mode's graphics are drawn ten times a second). */
function tbEndKick() { if (TB.endRaf) return; TB.endRaf = requestAnimationFrame(() => { TB.endRaf = 0; if (!R3.el?.isConnected || !tbOk() || TB.open || R3.clip) { R3.covered = false; return; } tbEndDraw(R3.el); }); }
const tbAt = (L, T) => L.find(g => T >= g.t && T < g.t + g.len) || null;

/* ---- each frame (from the tower's tick) ---- */
function tbTick() {
  const el = R3.el; if (!el) return; el.classList.toggle('tb-on', tbOk()); if (typeof cmTick === 'function') cmTick(tbOk() && !TB.open && !R3.clip); /* (the commentators, dev mode) */ if (!tbOk() || TB.open) { if (!R3.clip) { PF.f = null; PF.film = null; } R3.covered = false; el.querySelector('.tb')?.replaceChildren(); el.querySelector('.tb-end')?.remove(); el.querySelector('.tb-gfx')?.remove(); return; } /* (the opening: its own pictures) */
  tbTailTick(); const P = tbPlan(), T = RP.T; if (TB.plan !== P) { TB.plan = P; TB.done = new Set(); } if (R3.cam.view !== 'cast') { R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; }
  // a REPLAY due: back to its start, the race held where it was
  if (!TB.rpl && RP.playing) { const r = P.replays.find(x => T >= x.at && T < x.at + 3 && !TB.done.has(x.key)); if (r) { TB.done.add(r.key); TB.rpl = { ...r, back: T, live: false }; tbJump(r.from, () => { if (TB.rpl) TB.rpl.live = true; }); return; } }
  if (TB.rpl?.live && (T >= TB.rpl.to || T < TB.rpl.from - 2)) { const b = Math.min(RP.dur, TB.rpl.back + (TB.rpl.to - TB.rpl.from)), on = T >= TB.rpl.from - 2; /* (the race went on meanwhile) */ TB.rpl.live = false; tbJump(on ? b : null, () => { TB.rpl = null; }); return; }
  if (!TB.rpl) for (const r of P.replays) if (T < r.at - 2) TB.done.delete(r.key); // (gone back before it: it comes again)
  const i = TB.rpl ? TB.rpl.i : (P.shots.find(s => T >= s.from && T < s.to) || P.shots[P.shots.length - 1])?.i; if (i != null && R3.focus !== i) { R3.focus = i; R3.headSet = false; R3.dirty = true; }
  if (P.pf) { const u = T + (TB.tail || 0) - P.pf.at, film = tbPre()?.B?.pf || null; PF.film = film; if (u > -120) { pfCardFor(RP); if (!film && R3.world?.parc) pfPrep(RP); } /* (filmed with the opening; else made now, a couple of minutes before) */ PF.f = u >= 0 && u < P.pf.dur ? u * PFX.fps : null; } else PF.f = null; /* (the parc fermé, after every car's home: ready a couple of minutes before) */
  if (P.fin) { const at = tbEndAt(P); if (T + (TB.tail || 0) < at) TB.end = null; else if (!TB.end && P.end && !TB.rpl) TB.end = { at, E: P.end }; } tbEndDraw(el); /* (the results, once the winner's over the line) */
  let md = 'int'; for (const [t, m] of P.tower) if (t <= T) md = m; else break; const k = R3_TOWER.findIndex(x => x[0] === md); if (k >= 0 && TV.mode !== k) TV.mode = k;
  tbDraw(el, P, T); tbGfxLive(el, P, T);
}
/** The wipe across, and the jump made while it covers the picture. */
function tbJump(t, then) { tbWipe(); setTimeout(() => { if (t != null && RP) { RP.T = t; R3.src?.seek(t); } then?.(); }, 380); }
function tbWipe() { const el = R3.el?.querySelector('.tb-wipe'); if (!el) return; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); TB.wipeAt = performance.now(); }
/** What the TV overlay shows: { tower, speed, champ, mini, times } (replaces the viewer's own picks while it's on). */
function tbTvOn() { if (TB.open || pfOn()) return { tower: false, speed: false, champ: false, mini: false, times: false }; const P = RP?.tbPlan, T = RP?.T ?? 0; return { tower: !TB.rpl && !(tbTowerFold() >= TBX.fold), speed: false, champ: !TB.rpl && !!P?.champ.some(([a, b]) => T >= a && T < b), mini: !TB.rpl, times: false }; }

function tbDraw(el, P, T) {
  let box = el.querySelector('.tb'); if (!box) { box = document.createElement('div'); box.className = 'tb'; el.querySelector('.r3-gap')?.before(box); }
  if (!box.firstChild) box.innerHTML = '<div class="tb-top"></div><div class="tb-low"></div><div class="tb-rpl">REPLAY</div><div class="tb-wipe"><i></i><span class="lb-mark"></span></div>';
  box.querySelector('.tb-rpl').classList.toggle('on', !!TB.rpl);
  const put = (slot, g, html) => { const e = box.querySelector(slot), key = g ? g.kind + g.t : ''; if (e.dataset.k === key) return; e.dataset.k = key; e.classList.remove('on'); if (!g) return; e.innerHTML = html; void e.offsetWidth; e.classList.add('on'); };
  const g = TB.rpl ? null : tbAt(P.top, T); put('.tb-top', g, g && tbTopHtml(g)); tbRadioDom(box, TB.rpl ? null : tbAt(P.radio || [], T), T);
  const b = TB.rpl ? null : tbAt(P.low, T); put('.tb-low', b, b && tbLowHtml(b, T));
}
function tbTopHtml(g) {
  if (g.kind === 'rc') return `<div class="tb-rc"><div class="rc-badge lb-fia">FIA</div><div><b>${esc(g.l1)}</b><span>${esc(g.l2)}${g.st ? ` - <em class="${g.cls}">${esc(g.st)}</em>` : ''}</span></div></div>`;
  const cp = COMPOUNDS[g.c], name = `<div class="tb-nm"><em>${esc(tbFirst(g.i))}</em>${esc(tbUp(g.i))}</div>`;
  if (g.kind === 'fl') return `<div class="tb-fl"><i style="background:#A32BE0"></i><div class="tb-bd"><div><div class="tb-k">FASTEST LAP</div>${name}</div><div class="tb-big" style="color:#d38bff">${fmtLap(g.ms)}</div><div class="tb-sub">LAP ${g.lap}${cp ? `<br>${cp[1].toUpperCase()}` : ''}</div></div></div>`;
  return `<div class="tb-fl"><i style="background:${tbCol(g.i)}"></i><div class="tb-bd"><div><div class="tb-k">RETIRED · LAP ${g.lap}</div>${name}</div><div class="tb-big" style="color:#ff5a4f">OUT</div></div></div>`;
}
function tbLowHtml(g, T) {
  const smp = RP.data.samples, row = (i, t = T) => smp[smpIdx(smp, Math.max(0, t))].f.find(y => y[0] === i), side = (i, r, sub) => `<div class="tb-side${r ? ' r' : ''}">${r ? '' : `<i style="background:${tbCol(i)}"></i>`}<div><b>${esc(tbUp(i))}</b><small>${sub}</small></div>${r ? `<i style="background:${tbCol(i)}"></i>` : ''}</div>`;
  const tyre = (x) => { const cp = COMPOUNDS[x?.[9]]; return cp ? `${cp[1].toUpperCase()} ${x[10] >= 0 ? x[10] : '?'} LAPS` : ''; };
  if (g.kind === 'chase') { // (as the chaser crossed the line: the gap, how much a lap it's coming down, when they'll be together)
    const a = row(g.a), b = row(g.b); if (!a || !b) return '';
    return `<div class="tb-bf"><div class="tb-hd">BATTLE FOR P${a[1]}</div>${side(g.a, false, `P${a[1]} · ${tyre(a)}`)}<div class="tb-mid"><small>BATTLE IN</small><b>${g.laps} LAP${g.laps === 1 ? '' : 'S'}</b><small>${g.gap.toFixed(1)}s · −${g.rate.toFixed(1)}s A LAP</small></div>${side(g.b, true, `P${b[1]} · ${tyre(b)}`)}</div>`;
  }
  if (g.kind === 'l4' || g.kind === 'l1') { const T2 = tbLapTable(g); if (!T2) return ''; const cell = (v, q, j) => { const d = `style="--d:${(0.5 + q * 0.12 + j * 0.25).toFixed(2)}s"`; return typeof v === 'number' ? `<span class="tl-d ${v < 0 ? 'up' : 'dn'}" ${d}>${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}</span>` : `<span class="tl-t${q === 3 && T2.lastBold ? ' b' : ''}" ${d}>${v}</span>`; };
    return `<div class="tb-tl"><div class="tl-hd"><b>${T2.title}</b>${T2.heads.map(h => `<span>${h}</span>`).join('')}</div>${T2.rows.map((r, j) => `<div class="tl-row"><i class="tl-p">${r.pos}</i><i style="background:${tbCol(r.i)}"></i><b class="tl-n">${esc(tbUp(r.i))}</b>${r.cells.map((v, q) => cell(v, q, j)).join('')}</div>`).join('')}</div>`; }
  if (g.kind === 'uc') { const a = row(g.a), b = row(g.b); if (!a || !b) return ''; const ahead = a[1] < b[1] ? a : b, gap = Math.abs((ahead === a ? b : a)[5] || 0) / 1000; return `<div class="tb-bf tb-uc"><div class="tb-hd">UNDERCUT</div>${side(g.a, false, `P${a[1]} · STOPPED FIRST`)}<div class="tb-mid"><small>${g.made ? 'MADE' : 'COVERED'}</small><b>${esc(tbUp(ahead[0]))} AHEAD</b><small>BY ${gap.toFixed(1)}s</small></div>${side(g.b, true, `P${b[1]} · ${tyre(b)}`)}</div>`; }
  const cp = COMPOUNDS[g.c]; return `<div class="tb-bf tb-pit"><div class="tb-hd">PIT STOP</div>${side(g.i, false, `REJOINS P${g.pos}`)}<div class="tb-mid"><small>PIT LANE</small><b>${g.lane.toFixed(1)}s</b><small>${cp ? `${cp[1].toUpperCase()} FITTED` : ''}</small></div></div>`;
}
/* ---- the driver's box (bottom middle) and the world champion's card (bottom right): drawn, live and in videos ---- */
const TBG = { boxLen: 6, boxGap: 70, boxSame: 360, card: 12.6 };
/**
 * When the driver's box shows (as the broadcast's own): the winner as they take the flag (red, P1), and the car in view on
 * a long shot on one car (the leader in a quiet spell, a car in a fight, catching the one ahead) with nothing else along the bottom:
 * [{ t, len, i, pos }]. Not on the first lap, not near the finish, one a minute or so, the same driver every six minutes at most.
 */
function tbBoxPlan(rp, P) {
  const smp = rp.data.samples, out = [], pos = (i, t) => smp[smpIdx(smp, Math.max(0, t))].f.find(x => x[0] === i)?.[1] || 0, fw = P.fin, L = TBG.boxLen;
  const busy = (a, b) => P.low.some(g => g.t < b + 1 && g.t + g.len > a - 1) || P.replays.some(r => r.at < b + 1 && r.at + (r.to - r.from) > a - 1) || P.champ.some(([x, y]) => x < b + 1 && y > a - 1);
  const from = Math.max(P.shutTo || 0, (smp.find(S => S.f.some(x => x[1] === 1 && x[2] >= 2))?.t ?? 0) + 20), to = fw ? fw.t - 25 : rp.dur - 30; let last = -1e9; const seen = {};
  for (const s of P.shots) { if (!/^(lead|fight|chase|battle|undercut)$/.test(s.why) || s.to - s.from < 24) continue;
    for (let t = Math.max(s.from + 3, from); t + L <= Math.min(s.to - 1, to); t += 1) { if (busy(t, t + L)) continue; const due = Math.max(last + TBG.boxGap, (seen[s.i] ?? -1e9) + TBG.boxSame); if (t < due) { t = Math.ceil(due) - 1; continue; } const p = pos(s.i, t + 1); if (p < 1) break; out.push({ t, len: L, i: s.i, pos: p }); last = t; seen[s.i] = t; } } /* (a long shot can have more than one, the spacing kept) */
  if (fw) out.push({ t: fw.t - 1.2, len: L + 1, i: fw.i, pos: 1 }); /* (the winner over the line, always) */
  return out;
}
const tbHex = (c) => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : /^#[0-9a-f]{3}$/i.test(String(c || '')) ? '#' + [...String(c).slice(1)].map(x => x + x).join('') : '#888888';
function tbMix(a, b, t) { const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(tbHex(a)), B = p(tbHex(b)); return '#' + A.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i] - v) * t))).toString(16).padStart(2, '0')).join(''); }
const tbBright = (c, f) => '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(tbHex(c).slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');
/** What the driver's box shows of car i: names, team, its badge, number, colour (kept with the race). */
function tbBoxData(i) {
  const B = RP.boxData ||= {}; if (B[i]) return B[i]; const s = RP.s, d = RP.idOf(i), nm = dName(s, d) || '', ri = activeRounds(s).findIndex(x => x.id === RP.r?.id), tm = (ri >= 0 && teamAt(s, d, ri)) || teamOf(s, d);
  const num = R3.drawn?.find(q => q.c.id === d)?.c.num ?? s.drivers?.[d]?.number, logo = tm ? teamLogoUrl(career(), tm.id, s.year) : null; if (logo) reelImg(logo);
  return (B[i] = { first: nm.split(' ').slice(0, -1).join(' '), last: lastName(nm) || nm, team: tm?.name || '', logo, num: num != null ? String(num) : '', col: tbHex(tbCol(i)) });
}
/** The driver's box, u s into it: the position box (red for the leader), the panel wiping out of it, the names and team, the number in the team's colour. */
function tbBoxDraw(g, W, H, b, u) {
  const len = b.len; if (u < 0 || u > len) return; const d = tbBoxData(b.i), F = tbFont(), FB = getComputedStyle(document.body).getPropertyValue('--font-body').trim() || F, E = pfE, cl = pfL;
  const K0 = H / 1080, k = K0 * 1.08, tin = cl(u / 0.22), pin = E((u - 0.12) / 0.4), txt = E((u - 0.3) / 0.35), nin = E((u - 0.42) / 0.35), o = cl((len - u) / 0.35), wo = E(o);
  const h = 98 * k, bw = 80 * k, nw = (d.num.length > 1 ? 122 : 100) * k, pad = 20 * k, tc = tbBright(d.col, 1.08), im = d.logo ? reelImg(d.logo) : null;
  g.font = `400 ${29 * k}px ${FB}`; const w1 = g.measureText(d.first).width; g.font = `700 ${37 * k}px ${F}`; const w2 = g.measureText(d.last.toUpperCase()).width; g.font = `400 ${20 * k}px ${FB}`; const w3 = g.measureText(d.team.toUpperCase()).width + (im ? 50 * k : 0);
  const tw = Math.max(w1, w2, w3), pw = pad + tw + 46 * k, w = bw + 2 * k + pw + nw, x = W / 2 - w / 2, y = H - 64 * K0 - h;
  g.save(); g.globalAlpha = Math.min(1, o * 1.5);
  const px = x + bw + 2 * k, full = (pw + nw) * pin * wo; if (full > 0) { g.save(); g.beginPath(); g.rect(px, y, full, h); g.clip();
    const gr = g.createLinearGradient(px, y, px + pw + nw, y); gr.addColorStop(0, '#191a24'); gr.addColorStop(1, '#232539'); g.fillStyle = gr; g.fillRect(px, y, pw + nw, h);
    g.fillStyle = 'rgba(255,255,255,0.035)'; for (const [a0, a1] of [[0.06, 0.1], [0.3, 0.05], [0.55, 0.12], [0.8, 0.04]]) g.fillRect(px + pw * a0, y, pw * a1, h); /* (faint bands, straight up and down) */
    const nx = px + pw, ng = g.createLinearGradient(nx, y, nx, y + h); ng.addColorStop(0, tbMix(d.col, '#10121c', 0.72)); ng.addColorStop(1, tbMix(d.col, '#0b0c14', 0.8)); g.fillStyle = ng; g.fillRect(nx + (1 - nin) * nw, y, nw, h);
    if (d.num) { g.save(); g.beginPath(); g.rect(nx, y, nw, h); g.clip(); g.translate((1 - nin) * nw * 0.6, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
      const fz = (z, m) => { g.font = `700 ${z}px ${F}`; while (z > 8 && g.measureText(d.num).width > m) { z -= 2; g.font = `700 ${z}px ${F}`; } return z; }; fz(150 * k, nw * 1.25); g.lineWidth = 2.2 * k; g.strokeStyle = tbMix(d.col, '#ffffff', 0.15) + '66'; g.strokeText(d.num, nx + nw / 2, y + h / 2 + 6 * k);
      fz(78 * k, nw * 0.8); const fg = g.createLinearGradient(0, y + 14 * k, 0, y + h - 14 * k); fg.addColorStop(0, tbMix(d.col, '#ffffff', 0.35)); fg.addColorStop(1, tbMix(d.col, '#000000', 0.1)); g.lineWidth = 3 * k; g.strokeStyle = 'rgba(8,10,20,.55)'; g.strokeText(d.num, nx + nw / 2, y + h / 2 + 4 * k); g.fillStyle = fg; g.fillText(d.num, nx + nw / 2, y + h / 2 + 4 * k); g.restore(); }
    g.globalAlpha *= txt; const ty = (1 - txt) * 10 * k, tx = px + pad; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `400 ${29 * k}px ${FB}`; g.fillStyle = '#f2f3f7'; g.fillText(d.first, tx, y + 31 * k + ty);
    g.font = `700 ${37 * k}px ${F}`; g.fillStyle = tc; g.fillText(d.last.toUpperCase(), tx, y + 66 * k + ty);
    g.font = `400 ${20 * k}px ${FB}`; g.fillStyle = '#f2f3f7'; const tn = d.team.toUpperCase(); g.fillText(tn, tx, y + 89 * k + ty);
    if (im) { const s0 = 40 * k, r = Math.min(s0 / im.width, s0 / im.height), cx = tx + g.measureText(tn).width + 10 * k + 17 * k, cy = y + 82 * k + ty; g.drawImage(im, cx - im.width * r / 2, cy - im.height * r / 2, im.width * r, im.height * r); }
    g.restore(); }
  const bwn = bw * tin * wo; if (bwn > 0) { g.fillStyle = b.pos === 1 ? '#C8140A' : '#0a0a0e'; g.fillRect(x + bw - bwn, y, bwn, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + bw, y, 2 * k, h);
    g.globalAlpha *= cl((u - 0.12) / 0.2) * wo; g.fillStyle = '#ececee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${46 * k}px ${F}`; g.fillText(String(b.pos), x + bw / 2, y + h / 2 + 3 * k); }
  g.restore();
}
/** The world champion's picture and words, made once a race: a promise of { P (as the winner's card's), yr, title }. */
function tbChampPrep(rp) {
  const P = rp.tbPlan, C = P?.ccard; if (!C) return null; if (rp.ccard) return rp.ccard.p; const me = rp.ccard = { P: null };
  me.p = (async () => { const s = rp.s, ri = activeRounds(s).findIndex(x => x.id === rp.r.id), X = await pfCardPrep(career(), s, C.d, ri); if (!X) return null;
    let n = 1; try { n = titleTimeline(career(), s).filter(x => x.key === C.d).length + 1; } catch { /* first */ } const nth = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH'][n - 1] || `${n}TH`;
    me.P = { ...X, yr: s.year, title: `${nth} TITLE` }; return me.P; })().catch(e => { console.warn('champion card', e); return null; });
  return me.p;
}
/**
 * The world champion's card, u s in: the race winner's in gold, bigger (the user's rules: no confetti, every line straight
 * up and down or across, the branding's bars with their 45 degree ends). In with a halftone wipe; WORLD CHAMPION between
 * the bars; the driver dropping in over their own number in a glow; the names; a header, head and shoulders; gleams and glints.
 */
function tbChampDraw(g, Wp, Hp, P, u) {
  if (!P || u < 0 || u > TBG.card) return; const k = Math.min(Wp / 1280, Hp / 720), w = Math.round(206 * k), h = Math.round(340 * k), x0 = Math.round(Wp - 58 * k - w), y0 = Math.round(Hp - 30 * k - h);
  const CV = TBG.cv ||= { L: document.createElement('canvas'), M: document.createElement('canvas') }; CV.L.width = w; CV.L.height = h; const L = CV.L.getContext('2d');
  const F = tbFont(), FF = tbFirstFont(), E = pfE, cl = pfL, fit = (t, size, weight, max, fam) => { let z = size; L.font = `${weight} ${z}px ${fam || F}`; while (z > 6 && L.measureText(t).width > max) { z -= 1; L.font = `${weight} ${z}px ${fam || F}`; } return z; };
  // the gold: deep at first, then bright, its sheen straight across, faint upright bands
  const lit = E((u - 0.1) / 0.7), gg = L.createLinearGradient(0, 0, w, 0); gg.addColorStop(0, tbMix('#4a3008', '#8c6215', lit)); gg.addColorStop(0.38, tbMix('#6b4a10', '#d8ac48', lit)); gg.addColorStop(0.52, tbMix('#7a5614', '#f7e19a', lit)); gg.addColorStop(0.68, tbMix('#5a3d0c', '#c4922e', lit)); gg.addColorStop(1, tbMix('#2e1f05', '#6d4810', lit)); L.fillStyle = gg; L.fillRect(0, 0, w, h);
  L.fillStyle = 'rgba(255,255,255,0.05)'; for (const [bx, bw0] of [[0.08, 0.1], [0.3, 0.05], [0.62, 0.14], [0.86, 0.06]]) L.fillRect(w * bx, 0, w * bw0, h);
  // a glow behind the driver, breathing
  const ry = E((u - 1.5) / 1); if (ry > 0) { const pu = 0.8 + 0.2 * Math.sin(u * 1.6), rg = L.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, h * 0.55); rg.addColorStop(0, `rgba(255,250,225,${0.42 * ry * pu})`); rg.addColorStop(1, 'rgba(255,250,225,0)'); L.fillStyle = rg; L.fillRect(0, 0, w, h); }
  // the driver's own number, darker gold, dropping in with them
  const dr = E((u - 1.45) / 0.35); if (dr > 0 && P.num) { L.save(); L.globalAlpha = 0.5; L.fillStyle = '#6a4608'; L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit(P.num, Math.round(h * 0.7), 900, w * 0.95); L.font = `900 ${z}px ${F}`; L.fillText(P.num, w * 0.5, h * 0.48 - (1 - dr) * h); L.restore(); }
  // the branding's bars in dark gold (upright, their inner ends cut at 45 degrees), WORLD CHAMPION between them
  const sl = 1 - E((u - 1.75) / 0.5); if (sl > 0) { const sh = E((u - 1.2) / 0.3), q = w * 0.042; L.save(); L.globalAlpha = sl; L.fillStyle = '#3a2604';
    const bar = (ya, yb) => { const ca = ya > 0, cb = yb < h, X0 = w / 2 - 1.8 * q, X1 = w / 2 + 1.8 * q, ta = (xx) => ca ? ya + (xx - X0) : ya, tb = (xx) => cb ? yb - (X1 - xx) : yb; for (const xa of [X0, w / 2 + 0.5 * q]) { const xb = xa + 1.3 * q; if (tb(xa) <= ta(xa)) continue; L.beginPath(); L.moveTo(xa, ta(xa)); L.lineTo(xb, ta(xb)); L.lineTo(xb, tb(xb)); L.lineTo(xa, tb(xa)); L.closePath(); L.fill(); } };
    bar(0, h * (0.3 + 0.12 * sh)); bar(h * (0.67 + 0.1 * sh), h); L.restore(); }
  // the driver: full body, then head and shoulders
  const sw = E((u - 5.25) / 0.3), B = P.box;
  if (dr > 0 && sw < 1) { const fh = h * 0.84, s2 = fh / B.h, fw = B.w * s2, fx = w * 0.5 - (P.headX - B.x) * s2, fy = h * 0.06 - (1 - dr) * h * 1.05; L.save(); L.globalAlpha = 1 - sw; L.drawImage(P.im, B.x, B.y, B.w, B.h, fx, fy, fw, fh); L.restore(); }
  if (sw > 0) { const ih = B.h * 0.3, iw = ih * (w / (h * 0.62)), ix = P.headX - iw / 2, iy = B.y - B.h * 0.015; L.save(); L.globalAlpha = sw; L.drawImage(P.im, ix, iy, iw, ih, 0, h * 0.2, w, h * 0.62); L.restore(); }
  // the foot, dark bronze under the name
  if (dr > 0) { const gr = L.createLinearGradient(0, h * 0.64, 0, h); gr.addColorStop(0, 'rgba(34,22,3,0)'); gr.addColorStop(0.55, 'rgba(34,22,3,.86)'); gr.addColorStop(1, 'rgba(26,17,2,.96)'); L.fillStyle = gr; L.fillRect(0, h * 0.64, w, h * 0.36); }
  // WORLD CHAMPION of the opening: shrinks, then drops away
  if (sl > 0) { const sh = E((u - 1.2) / 0.3), out = E((u - 1.45) / 0.22), ty = h * (0.47 + 0.08 * sh) + out * h * 0.6, ts = 1 - 0.28 * sh;
    if (out < 1) { L.save(); L.translate(w / 2, ty); L.scale(ts, ts); L.fillStyle = '#21160a'; L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit('CHAMPION', Math.round(w * 0.2), 900, w * 0.8); L.font = `900 ${z}px ${F}`; L.fillText('WORLD', 0, -z * 0.5); L.fillText('CHAMPION', 0, z * 0.5); L.restore(); } }
  // the name: surname rising in pale gold, first name written on (level)
  const nu = E((u - 2.5) / 0.35); if (nu > 0) { L.save(); L.beginPath(); L.rect(0, 0, w, h); L.clip(); const zs = fit(P.last, Math.round(w * 0.17), 900, w * 0.74); L.font = `900 ${zs}px ${F}`; const tg = L.createLinearGradient(0, h * 0.88, 0, h * 0.95); tg.addColorStop(0, '#fff6d6'); tg.addColorStop(1, '#e6bf5c'); L.fillStyle = tg; L.textAlign = 'center'; L.fillText(P.last, w * 0.55, h * 0.945 + (1 - nu) * h * 0.12); L.restore();
    const wr = cl((u - 2.65) / 0.45); if (wr > 0 && P.first) { L.save(); L.beginPath(); L.rect(0, 0, w * 0.1 + w * 0.9 * wr, h); L.clip(); L.translate(w * 0.17, h * 0.878); const zf = fit(P.first, Math.round(w * 0.16), 400, w * 0.6, FF); L.font = `400 ${zf}px ${FF}`; L.fillStyle = '#fff'; L.shadowColor = 'rgba(0,0,0,.6)'; L.shadowBlur = 4 * k; L.fillText(P.first, 0, 0); L.restore(); } }
  // the header, dropping in: WORLD CHAMPION in gold on black, the year and which title under it
  const hd = E((u - 5.3) / 0.25); if (hd > 0) { const hh = h * 0.18, hy = -hh + hd * hh; L.save(); L.beginPath(); L.rect(0, 0, w, h); L.clip(); L.fillStyle = '#120d04'; L.fillRect(0, hy, w, hh); L.fillStyle = '#e9c25e'; L.fillRect(0, hy + hh - 2 * k, w, 2 * k);
    L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit('WORLD CHAMPION', Math.round(hh * 0.34), 900, w * 0.86); L.font = `900 ${z}px ${F}`; const hg = L.createLinearGradient(0, hy + hh * 0.2, 0, hy + hh * 0.55); hg.addColorStop(0, '#fff3c4'); hg.addColorStop(1, '#d9a93e'); L.fillStyle = hg; L.fillText('WORLD CHAMPION', w / 2, hy + hh * 0.4);
    L.font = `600 ${Math.round(hh * 0.2)}px ${F}`; L.fillStyle = '#d8c89c'; L.fillText(`${P.yr} · ${P.title}`, w / 2, hy + hh * 0.74); L.restore(); }
  // a gleam across it now and then (straight up and down), and small glints
  for (const s0 of [0.45, 3.4, 6.6, 9.8]) { const v = (u - s0) / 0.9; if (v <= 0 || v >= 1) continue; const cx = -w * 0.6 + v * w * 2.2; L.save(); const gl = L.createLinearGradient(cx - w * 0.25, 0, cx + w * 0.25, 0); gl.addColorStop(0, 'rgba(255,250,225,0)'); gl.addColorStop(0.5, 'rgba(255,250,225,.34)'); gl.addColorStop(1, 'rgba(255,250,225,0)'); L.globalCompositeOperation = 'lighter'; L.fillStyle = gl; L.fillRect(0, 0, w, h); L.restore(); }
  { let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; L.save(); L.fillStyle = '#fffbe6'; for (let i = 0; i < 16; i++) { const gx = rnd() * w, gy = rnd() * h * 0.85, ph = rnd() * 6, sp = 0.7 + rnd() * 0.8, a = Math.max(0, Math.sin(u * 2.2 * sp + ph)) ** 6 * cl((u - 1) / 0.6), r0 = rnd(); if (a < 0.02) continue; const r = (2.5 + r0 * 3.5) * k * a; L.globalAlpha = a; L.beginPath(); L.moveTo(gx, gy - r * 2.2); L.quadraticCurveTo(gx, gy, gx + r * 2.2, gy); L.quadraticCurveTo(gx, gy, gx, gy + r * 2.2); L.quadraticCurveTo(gx, gy, gx - r * 2.2, gy); L.quadraticCurveTo(gx, gy, gx, gy - r * 2.2); L.fill(); } L.restore(); }
  // a bright gold edge
  L.strokeStyle = `rgba(250,226,150,${0.85 * lit})`; L.lineWidth = 2 * k; L.strokeRect(k, k, w - 2 * k, h - 2 * k);
  // in: the halftone wipe
  if (u < 0.32) { CV.M.width = w; CV.M.height = h; const M = CV.M.getContext('2d'), sp = 5 * k, f = u / 0.27 * 1.35; M.fillStyle = '#000';
    for (let yy = sp / 2; yy < h + sp; yy += sp) for (let xx = sp / 2; xx < w + sp; xx += sp) { const d = (xx / w + (1 - yy / h)) / 2, a = (f - d) / 0.35; if (a <= 0) continue; if (a >= 1) { M.fillRect(xx - sp / 2, yy - sp / 2, sp + 0.5, sp + 0.5); continue; } M.beginPath(); M.arc(xx, yy, sp * 0.72 * a, 0, Math.PI * 2); M.fill(); }
    L.globalCompositeOperation = 'destination-in'; L.drawImage(CV.M, 0, 0); L.globalCompositeOperation = 'source-over'; }
  g.save(); g.globalAlpha = 1 - cl((u - 12.4) / 0.2); g.shadowColor = 'rgba(255,200,80,.35)'; g.shadowBlur = 22 * k; g.drawImage(CV.L, x0, y0); g.restore();
}
/** Both drawn at T (the race's clock) into g. */
function tbGfxDraw(g, W, H, P, T) {
  const b = tbAt(P.box || [], T); if (b) tbBoxDraw(g, W, H, b, T - b.t);
  const C = P.ccard, X = RP.ccard?.P; if (C && X && T >= C.t && T < C.t + C.len) tbChampDraw(g, W, H, X, T - C.t);
}
/** Live: over the view, on a canvas of their own, while either's on (the champion's picture made a minute before). */
function tbGfxLive(el, P, T) {
  if (P.ccard && T > P.ccard.t - 60) tbChampPrep(RP); const C = P.ccard, on = !TB.rpl && (tbAt(P.box || [], T) || C && RP.ccard?.P && T >= C.t && T < C.t + C.len);
  let cv = el.querySelector('.tb-gfx'); if (!on) { cv?.remove(); return; }
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'tb-gfx'; el.querySelector('.r3-tags')?.after(cv); } const r = Math.min(2, devicePixelRatio || 1), W = Math.round(el.clientWidth * r), H = Math.round(el.clientHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); tbGfxDraw(g, W, H, P, T);
}
/* ---- the team radio: text only (the user's rules) ---- */
const TBR = { cps: 17, gap: 0.6, lead: 0.5, hold: 3 };
/**
 * The race's team radios, with hindsight: [{ t, len, i (the driver), kind ('box' | 'chase'), lines: [{ me (the driver: else the
 * engineer), text, at (s in) }] }]. A car not in the picture may be heard. In a lap, three box calls at most and two others
 * (three in all). Box calls come in the last third of the lap before the stop; a car catching the one ahead asks whether it
 * will get there (or the one ahead whether it'll be caught), answered from when it was (within a second), give or take a lap.
 */
function tbRadioPlan(rp, P) {
  const smp = rp.data.samples, n = rp.data.meta.totalLaps || 0, Ln = recLapLen(smp), R = seeded(`tbr${rp.data.meta.key}`), pick = (A) => A[Math.floor(R() * A.length)], all = [];
  const sn = (i) => { const d = rp.idOf(i); return d ? lastName(dName(rp.s, d)) : 'them'; }, fn = (i) => { const d = rp.idOf(i), nm = d ? dName(rp.s, d) || '' : ''; return nm.split(' ').slice(0, -1).join(' ') || nm; };
  const lapAt = (t) => Math.max(1, ...smp[smpIdx(smp, Math.max(0, t))].f.map(x => x[1] === 1 ? x[2] : 0)), onAt = (i, t) => P.shots.some(s => s.i === i && s.from <= t && s.to > t), end = P.fin?.t ?? Infinity;
  const say = (t, i, kind, parts, score, by = Infinity) => { let at = TBR.lead; const lines = parts.map(([me, text]) => { const x = { me, text, at }; at += text.length / TBR.cps + TBR.gap; return x; }); all.push({ t, i, kind, lines, len: at - TBR.gap + TBR.hold, score, by }); };
  // box calls: each stop, called in the last third of the lap it comes in on (a car that doesn't come out again retired: none)
  for (let k = 1; k < smp.length; k++) for (const x of smp[k].f) {
    if (!x[6] || x[7] !== 2 || smp[k].t >= end) continue; const p = smp[k - 1].f.find(y => y[0] === x[0]); if (!p || p[6]) continue; const i = x[0], tp = smp[k].t;
    let out = null; for (let j = k; j < smp.length && smp[j].t < tp + 120; j++) { const y = smp[j].f.find(q => q[0] === i); if (y && !y[6]) { out = y; break; } } if (!out || out[7] !== 2) continue;
    let t0 = null; for (let j = k - 1; j >= 0 && smp[j].t > tp - 90; j--) { const y = smp[j].f.find(q => q[0] === i); if (!y || y[2] !== x[2] && y[2] !== x[2] - 1) break; if (y[3] <= Ln * 0.67 && y[2] === x[2]) { t0 = smp[j].t; break; } } if (t0 == null) t0 = tp - 18;
    const t = t0 + R() * Math.max(0, (tp - t0) * 0.35 - 3), ty = engTyres(out[9]), sc = !!smp[k].sc;
    const parts = sc ? pick([[[0, 'Safety car, safety car. Box this lap, box box.'], [1, 'Copy.']], [[0, `Box box, box box. ${ty[0].toUpperCase() + ty.slice(1)} going on, use the safety car.`], [1, 'Understood, boxing.']]])
      : R() < 0.62 ? pick([[[0, 'Box, box. Box this lap.'], [1, 'Copy.']], [[0, `Box this lap, box this lap. ${ty[0].toUpperCase() + ty.slice(1)}.`], [1, 'Understood.']], [[0, `${fn(i)}, box this lap for ${ty}.`], [1, 'Copy, boxing.']], [[0, 'Okay, box box, box box.'], [1, 'Box, copy.']]])
      : pick([[[1, 'These tyres are gone. Can we box?'], [0, 'Yes, box this lap. Box, box.']], [[1, 'Box this lap?'], [0, `Affirm, box box. ${ty[0].toUpperCase() + ty.slice(1)}.`]], [[1, 'I’m losing too much. I want to come in.'], [0, 'Copy. Box this lap.']]]);
    say(t, i, 'box', parts, 40 - x[1] + (onAt(i, t) ? 25 : 0) + (rp.idOf(i) === PLAYER ? 15 : 0), tp - 1);
  }
  // a car catching the one ahead: one of them asks, the engineer answers with the lap it'll be within a second (as it was, give or take one), never past the last
  const runs = []; for (const c of tbChases(rp)) { const z = runs.find(q => q.a === c.a && q.b === c.b && c.L - q.list[q.list.length - 1].L <= 2); if (z) z.list.push(c); else runs.push({ a: c.a, b: c.b, list: [c] }); }
  for (const Z of runs) { const c = Z.list[Math.min(1, Z.list.length - 1)], t = c.t + 6 + R() * 8; if (c.pos > 15 || t >= end) continue;
    const at = c.caught != null ? smp[smpIdx(smp, c.caught)].f.find(y => y[0] === Z.b)?.[2] : null, L = at != null ? Math.max(c.L + 1, Math.min(n || 99, at + pick([-1, 0, 0, 1]))) : null, last = L != null && n && L >= n;
    const A = sn(Z.a), B = sn(Z.b), rate = c.rate.toFixed(1), gap = c.gap.toFixed(1), me = R() < 0.6, near = n && n - c.L <= 10; /* (the flag talked of only in the last ten laps) */
    const Q = me ? [ /* (the chaser asks: each question with its own answers, [caught by lap L, on the last lap, not caught]) */
      [`Am I catching ${A}?`, [`Yes. You’ll be on ${A} by lap ${L}.`, `Affirm, gaining ${rate} a lap. With ${A} by lap ${L}.`], [`Yes. It’ll be the last lap. Keep pushing.`], near ? [`Negative, not before the flag. Keep pushing.`, `Gaining ${rate} a lap, but it won’t be enough. Bring it home.`] : [`Gaining ${rate} a lap, but not enough for now. Keep pushing.`]],
      [`What’s the gap to ${A}? Am I closing?`, [`${gap}, closing ${rate} a lap. With ${A} by lap ${L}.`], [`${gap}, closing ${rate} a lap. It’ll be the last lap.`], [`${gap}. Closing ${rate} a lap, but it won’t last. Keep pushing.`]],
      [`Can I get ${A}?`, [`Yes. You’ll be on ${A} by lap ${L}.`, `Yes, ${gap} seconds and closing. Lap ${L}.`], [`${gap} seconds, gaining ${rate}. You’ll be on ${A} on the last lap.`], near ? [`Negative, not before the flag. Keep pushing.`] : [`Not yet. Keep the pace up, we’ll see.`]]]
      : [ /* (the car ahead asks) */
      [`Is ${B} catching me?`, [`Yes, ${rate} a lap. ${B} will be with you by lap ${L}.`], [`Yes. ${B} is coming, ${rate} a lap. It’ll be close on the last lap.`], near ? [`${B} is gaining, but you have enough. Bring it home.`] : [`A little. You’re managing it, keep it up.`]],
      [`How fast is ${B} coming?`, [`${rate} a lap. ${B} will be with you by lap ${L}.`, `${B} is quicker, ${gap} back. On you by lap ${L}.`], [`${rate} a lap. It’ll be close on the last lap.`], near ? [`${rate} a lap, but you have enough to the flag.`] : [`${rate} a lap. You’re managing it.`]],
      [`What’s the gap behind?`, [`${gap}, ${B} gaining ${rate} a lap. With you by lap ${L}.`], [`${gap}, ${B} gaining ${rate}. It’ll be close on the last lap.`], near ? [`Gap is ${gap}. You’re fine to the flag.`] : [`Gap is ${gap}. ${B} is quicker for now, it’s under control.`]]];
    const q = pick(Q), parts = [[1, q[0]], [0, pick(L == null ? q[3] : last ? q[2] : q[1])]];
    say(t, me ? Z.b : Z.a, 'chase', parts, 30 - c.pos + (onAt(Z.a, t) || onAt(Z.b, t) ? 20 : 0));
  }
  // the best first, where they fit: none at once, three box calls a lap and two others at most (three in all), never on the first lap
  const used = [], per = {}; for (const g of all.sort((a, b) => b.score - a.score)) { const lap = lapAt(g.t), q = per[lap] ||= { box: 0, other: 0 }; if (lap < 2 || g.t + g.lines[0].at + 1 > g.by || (g.kind === 'box' ? q.box >= 3 : q.other >= 2) || q.box + q.other >= 3) continue;
    if (used.some(u => g.t < u.t + u.len + 1 && g.t + g.len + 1 > u.t)) continue; used.push(g); q[g.kind === 'box' ? 'box' : 'other']++; }
  return used.sort((a, b) => a.t - b.t);
}
/** The radio over the broadcast (bottom right), as the engineer's: the lines written on as they're said, on the race's own clock. */
function tbRadioDom(box, rd, T) {
  let el = box.querySelector('.tb-radio'); if (!el) { el = document.createElement('div'); el.className = 'eng-radio tb-radio'; box.appendChild(el); }
  const key = rd ? `${rd.i}:${rd.t}` : ''; if (el.dataset.k !== key) { el.dataset.k = key; el.classList.remove('on', 'talking'); if (!rd) return; const M = engRadioMarkup({ who: RP.idOf(rd.i), season: RP.s }); el.style.setProperty('--tc', M.tc); el.innerHTML = M.html + rd.lines.map(l => `<div class="${l.me ? 'er-me' : 'er-eng'}"></div>`).join(''); void el.offsetWidth; el.classList.add('on'); }
  if (!rd) return; const u = T - rd.t; let talk = false; el.querySelectorAll('.er-me, .er-eng').forEach((e, j) => { const l = rd.lines[j], full = '“' + l.text.toUpperCase() + '”', nch = Math.max(0, Math.min(full.length, Math.floor((u - l.at) * TBR.cps))); if (nch > 0 && nch < full.length) talk = true; const s = full.slice(0, nch); if (e.textContent !== s) e.textContent = s; }); el.classList.toggle('talking', talk); el.classList.toggle('on', u < rd.len - 0.25);
}
/** The radio drawn into a picture of a video, u s in. */
function tbCanvasRadio(g, W, H, k, rd, u) {
  const a = Math.max(0, Math.min(1, u / 0.25, (rd.len - u) / 0.25)); if (a <= 0) return; const F = tbFont(), d = RP.idOf(rd.i), col = tbCol(rd.i), tm = teamOf(RP.s, d), bw = 340 * k, pad = 18 * k, x = W - 26 * k - bw + (1 - a) * 30 * k;
  const br = (f) => { const n2 = parseInt(String(col).slice(1), 16); return `rgb(${Math.min(255, ((n2 >> 16) & 255) * f) | 0},${Math.min(255, ((n2 >> 8) & 255) * f) | 0},${Math.min(255, (n2 & 255) * f) | 0})`; };
  const wrap = (txt, size) => { g.font = `italic 800 ${size}px ${F}`; const L = []; let cur = ''; for (const w0 of txt.split(' ')) { const t2 = cur ? cur + ' ' + w0 : w0; if (g.measureText(t2).width > bw - 2 * pad - 4 * k && cur) { L.push(cur); cur = w0; } else cur = t2; } if (cur) L.push(cur); return L; };
  const ls = 20 * k, lh = ls * 1.12, L = rd.lines.map(l => ({ ...l, full: '“' + l.text.toUpperCase() + '”', w: wrap('“' + l.text.toUpperCase() + '”', ls) })), h = 14 * k + 31 * k + 27 * k + 8 * k + 58 * k + 10 * k + L.reduce((s, l) => s + l.w.length * lh, 0) + (L.length - 1) * 10 * k + 16 * k, y = H - 64 * k - h;
  g.save(); g.globalAlpha = a; const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(14,22,52,.97)'); gr.addColorStop(1, 'rgba(6,10,28,.97)'); g.fillStyle = gr; g.fillRect(x, y, bw, h); g.fillStyle = col; g.fillRect(x, y, 4 * k, h);
  g.textBaseline = 'alphabetic'; g.textAlign = 'right'; let ty = y + 14 * k + 27 * k; g.font = `italic 800 ${31 * k}px ${F}`; g.fillStyle = br(1.25); g.fillText(tbUp(rd.i), x + bw - pad, ty); ty += 27 * k; g.font = `italic 800 ${27 * k}px ${F}`; g.fillStyle = '#fff'; g.fillText('RADIO', x + bw - pad, ty);
  const my = ty + 8 * k + 29 * k, num = String(RP.s?.drivers?.[d]?.number ?? ''); g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `italic 800 ${58 * k}px ${F}`; g.fillStyle = br(1.25); g.fillText(num, x + pad, my + 3 * k); const nw = g.measureText(num).width;
  const talk = L.some(l => { const c = (u - l.at) * TBR.cps; return c > 0 && c < l.full.length; }), bx0 = x + pad + nw + 12 * k, bx1 = x + bw - pad - 38 * k - 12 * k, nb = 24, bwid = (bx1 - bx0) / nb; for (let j = 0; j < nb; j++) { const hg = talk ? 0.18 + 0.82 * Math.abs(Math.sin(u * (6 + (j * 53 % 40) / 7) + j * 1.7)) : 0.12; g.fillStyle = br(1.3); g.globalAlpha = a * 0.9; g.fillRect(bx0 + j * bwid + k, my - 22 * k * hg, bwid - 2 * k, 44 * k * hg); } g.globalAlpha = a;
  const im = tm && typeof reelImg === 'function' ? reelImg(teamLogoOf(career(), tm)) : null; if (im) { const s = 34 * k, r = Math.min(s / im.width, s / im.height); g.drawImage(im, x + bw - pad - 19 * k - im.width * r / 2, my - im.height * r / 2, im.width * r, im.height * r); }
  let ly = my + 29 * k + 10 * k + ls; g.textBaseline = 'alphabetic';
  for (const l of L) { const nch = Math.max(0, Math.floor((u - l.at) * TBR.cps)); let used = 0; g.font = `italic 800 ${ls}px ${F}`; g.textAlign = l.me ? 'right' : 'left'; if (l.me) { const n2 = parseInt(String(col).slice(1), 16); g.fillStyle = `rgb(${(((n2 >> 16) & 255) * 0.55 + 255 * 0.45) | 0},${(((n2 >> 8) & 255) * 0.55 + 255 * 0.45) | 0},${((n2 & 255) * 0.55 + 255 * 0.45) | 0})`; } else g.fillStyle = '#fff';
    for (const row of l.w) { const take = Math.max(0, Math.min(row.length, nch - used)); used += row.length + 1; if (take > 0) g.fillText(row.slice(0, take), l.me ? x + bw - pad : x + pad, ly); ly += lh; } ly += 10 * k; }
  g.restore();
}
/** LAST 4 LAPS / LAST LAP's figures, for a car (b) catching the one ahead (a) as it finished lap g.L: { title, heads, rows: [{ i, pos, cells }] }: the car ahead's times, the chaser's differences in s (less than nothing: gaining). */
function tbLapTable(g) {
  const LP = RP.data.laps || {}, lt = (i, L) => LP[i]?.[L - 1], smp = RP.data.samples, S = smp[smpIdx(smp, g.t)], pos = (i) => S.f.find(y => y[0] === i)?.[1] || '', tm = (ms) => ms >= 60000 ? fmtLap(ms) : (ms / 1000).toFixed(3);
  if (g.kind === 'l1') { const A = lt(g.a, g.L), B = lt(g.b, g.L); if (!A || !B) return null; return { title: 'LAST LAP', lastBold: true, heads: ['SECTOR 1', 'SECTOR 2', 'SECTOR 3', `LAP ${g.L}`], rows: [{ i: g.a, pos: pos(g.a), cells: [A[2], A[3], A[4], A[0]].map(tm) }, { i: g.b, pos: pos(g.b), cells: [2, 3, 4, 0].map(j => (B[j] - A[j]) / 1000) }] }; }
  const Ls = [g.L - 3, g.L - 2, g.L - 1, g.L]; if (!Ls.every(L => lt(g.a, L)?.[0] > 0 && lt(g.b, L)?.[0] > 0)) return null;
  return { title: 'LAST 4 LAPS', heads: Ls.map(L => `LAP ${L}`), rows: [{ i: g.a, pos: pos(g.a), cells: Ls.map(L => tm(lt(g.a, L)[0])) }, { i: g.b, pos: pos(g.b), cells: Ls.map(L => (lt(g.b, L)[0] - lt(g.a, L)[0]) / 1000) }] };
}
/** The results' music: the grid's part of the theme (as in the videos), with the results on the timeline: it plays while they do, from where they are, and stops when they pause or go (or Broadcast mode, or the replay). */
function tbEndSong() {
  const E = TB.end, S = TB.endSong, u = E ? tbEndU(E) : 0, go = !!(E && TB.on && R3.el?.isConnected && (RP?.playing || TB.tailGo) && u >= 0 && u < E.E.dur - 0.05);
  if (S && (S.E !== E || !go || (S.src && Math.abs(S.ctx.currentTime - S.c0 - u) > 0.4))) { clearInterval(S.iv); try { S.src?.stop(); S.ctx?.close(); } catch { } TB.endSong = null; } if (!go || TB.endSong) return; /* (gone back or on: from there) */
  const me = TB.endSong = { E }; me.iv = setInterval(() => { if (TB.endSong === me) tbEndSong(); else clearInterval(me.iv); }, 250);
  (async () => { const buf = await tbEndBuf(E.E); if (!buf || TB.endSong !== me) return; const ctx = new AudioContext(), src = ctx.createBufferSource(), gn = ctx.createGain(); src.buffer = buf; gn.gain.value = sndSongGain(buf) * thVol(); src.connect(gn).connect(ctx.destination);
    const v = Math.max(0, tbEndU(E)), at = ctx.currentTime + 0.05; src.start(at, v); Object.assign(me, { ctx, src, c0: at - v, gn, g0: gn.gain.value }); })().catch(e => console.warn('results music', e));
}
/** The results' music, made once for them. */
async function tbEndBuf(E) {
  if (TB.endBuf?.E === E) return TB.endBuf.buf; const T0 = await thLoad('race').catch(() => null), T1 = RP?.k === 'SPR' ? await thLoad(thFor(true)).catch(() => null) : T0, I = T1?.sec?.intro ? T1 : T0; if (!I?.sec?.grid) return null;
  const buf = thRender([['grid', I, 0, E.dur]], E.dur).buf; TB.endBuf = { E, buf }; return buf;
}
/** The button: on, the replay goes to the broadcast camera and its own graphics; off, back to the viewer's picks. */
function tbToggle() {
  TB.on = !TB.on; TB.rpl = null; TB.end = null; TB.tail = null; TB.tailGo = false; tbEndSong();
  if (TB.on) { TB.was = { cam: R3.cam, focus: R3.focus, mode: TV.mode, cast: R3.cast }; R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; if (RP && RP.T < 2 && !RP.pred) tbOpenStart(); }
  else { tbOpenEnd(false); { const O = tbPre(); try { O?.src?.stop(); } catch { } if (O) O.src = null; } const w = TB.was; TB.was = null; if (w) { R3.cam = w.cam; R3.focus = w.focus; TV.mode = w.mode; R3.cast = w.cast; R3.headSet = false; } } /* (off: the viewer's own view and controls back as they were; the opening made for the race kept, for Broadcast back on or a video: let go of once the replay's closed or another's opened) */
  R3.el?.classList.toggle('tb-on', TB.on && tbOk()); R3.el?.querySelector('.tb')?.replaceChildren(); r3Tv(true); R3.dirty = true;
}

/** A decider's title showdown (the gantry, the title fight with every race the contenders won, the gantry again as they race away), filmed out of sight into pictures for the opening: { fps, w, h, frames, dur }, or null. Kept on this PC. */
async function tbShowdown(s, B, w, h, say) {
  const tail = `${s.index}:${B.ri}:${w}x${h}:${activeRounds(s).filter(r => s.weekends[r.id]?.sessions?.R?.results?.length).length}`, key = `tbsd:5:${tail}`; for (const v of [3, 4]) { mtDel(`tbsd:${v}:${tail}`).catch(() => { }); OP3.mem.delete(`tbsd:${v}:${tail}`); } /* (the ones before: with the permutations, and ending in the dark for the 3D logo; not kept) */
  return op3Keep(key, async () => {
    const SDp = await sdParts(s, 0, (t) => say?.(t), { race: true }).catch(e => { console.warn('showdown', e); return null; }); if (!SDp?.parts?.length) return null;
    const host = document.createElement('div'); host.className = 'r3 clip'; host.dataset.r3mode = 'clip'; host.style.cssText = `position:fixed;left:${-w - 200}px;top:0;width:${w}px;height:${h}px;pointer-events:none;`;
    document.body.appendChild(host); clipEnd(); R3.host = host; const frames = [];
    try {
      const C = R3.clip = { tf: SDp.D, sd: SDp.V, id: 'sd:' + s.index, reel: 'sd', si: s.index, parts: SDp.parts, dur: SDp.dur, tower: false, view: ui.view, at: 0, playing: false, part: -1, idx: -1, poster: '', pairs: [], moves: null, was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus, mode: TV.mode } };
      TV.mode = 0; R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; R3.names = false; C.want = SDp.parts.findIndex(p => p.key); if (C.want < 0) C.want = null; await clipSwap(); r3Mount();
      const out = await clipRecord(C, { grab: frames, size: [w, h], progress: (f) => say?.(`Getting the title showdown ready… ${Math.round(f * 100)}%`) });
      return out && frames.length && frames.every(Boolean) ? { fps: CLIP_REC.fps, w, h, frames, dur: SDp.dur, lg: tfGateLogo(SDp.D, w, h) } : null;
    } catch (e) { console.warn('showdown', e); return null; }
    finally { clipEnd(); R3.host = null; host.remove(); }
  });
}
/* ---- the opening: turned on at the start of a race, the broadcast opens as the extended highlights do ---- */
/*
  The title sequence (the drivers, and between them the race's racing in black, white and red), the logo, the race intro
  (its card, the globe, the track, the tyres, then high over the grid), and the grid, with the theme song under it.
  Once it's made it waits at its start, paused, until Play (it may have been made while no one was watching). It's on the
  race's timeline, ahead of the race, so it pauses, goes back and on like the race; Skip, or the end of the grid, starts the race.
*/
async function tbOpenStart() {
  if (TB.open || !RP?.s || !RP.r) return; const K = tbPre(); if (K?.B) { TB.open = K; K.paused = 0; K.wait = true; K.seg = null; K.t = 0; K.gone = null; RP.playing = false; try { tbPlan(RP); } catch (e) { console.warn('broadcast', e); } tbOpenUi(); tbOpenLoop(K); replayBar(); return; } /* (made already for this race: Broadcast turned off and on again) */
  const rp = RP, O = TB.open = { loading: true, segs: [], t: 0, rp };
  try {
    const T0 = await thLoad('race').catch(() => null), T1 = rp.k === 'SPR' ? await thLoad(thFor(true)).catch(() => null) : T0; if (TB.open !== O) return;
    const B = await bcPrep(rp.s, rp.r.id, rp.k || 'R'); if (!B || TB.open !== O || RP !== rp) { if (TB.open === O) TB.open = null; return; }
    B.lens = bcLens(B, T0); const dl = Math.max(8, B.lens.title - BC.logo); let head = dl + BC.logo; B.head = head; B.dl = dl;
    // made beforehand, so it plays without a hitch: the season's racing shots (filmed once a season, see noir.js) and the intro's circuit
    const box = R3.el?.parentElement, note = document.createElement('div'); note.className = 'tb-prep'; note.innerHTML = '<b>Pre-rendering the opening</b><i></i><small>Getting ready…</small>'; box?.appendChild(note); const say = (x) => { note.lastChild.textContent = x; }; /* (dims the screen: the pictures are made in the 3D under it) */
    try {
      try { B.noirReel = await noirReel(rp.s, ...preReelWH(), say); } catch (e) { console.warn('noir', e); B.noirReel = null; } if (TB.open !== O) return;
      if (B.decider) { try { B.sd = await tbShowdown(rp.s, B, 1920, 1080, say); } catch (e) { console.warn('showdown', e); B.sd = null; } if (TB.open !== O) return; if (B.sd) { head = dl + B.sd.dur; B.head = head; B.lgFrom = B.sd.lg ? { w: B.sd.w, h: B.sd.h, r: B.sd.lg } : null; } } /* (a decider: the title showdown after the title sequence, its gantry fading to the intro all but its logo, as the extended highlights have it) */
      if (!R3.el?.isConnected || !R3.src) r3Mount(); /* (filming them took the 3D away: this race's back) */ const t0 = performance.now();
      while (TB.open === O && !(R3.ready && R3.src && R3.world?.tid === trackOf(rp.r)) && performance.now() - t0 < 120e3) { say('Reading the track…'); await r3Settle(); } if (TB.open !== O || RP !== rp) return;
      const [pw, ph] = preScreenWH(), [sw, sh] = preShared(pw, ph); /* (the full-screen size; the tyres and the globe at a video's too, where it's the same shape: shared) */
      try { O.gt = await gtPrep(B, pw, ph, say); } catch (e) { console.warn('circuit', e); O.gt = null; } if (TB.open !== O) return;
      try { RP.T = 0; R3.src?.seek(0); B.ty = await tyPrep(B, sw, sh, say, rp.data.samples[0]?.f.find(x => x[1] === 1)?.[0] ?? 0); } catch (e) { console.warn('tyres', e); B.ty = null; } if (TB.open !== O) return;
      try { B.lg = await op3Logo(...preReelWH(), (f) => say(`Making the logo… ${Math.round(f * 100)}%`)); } catch (e) { console.warn('logo', e); B.lg = null; } if (TB.open !== O) return; /* (kept on this PC for each logo and size) */
      try { B.globe = await op3Globe(B, sw, sh, (f) => say(`Making the globe… ${Math.round(f * 100)}%`)); } catch (e) { console.warn('globe', e); B.globe = null; } if (TB.open !== O) return;
      try { B.pf = await pfFilm(rp, pw, ph, say); } catch (e) { console.warn('parc fermé', e); B.pf = null; } /* (the parc fermé after the race, filmed now: it plays without a hitch) */
      if (B.lg) await Promise.all(B.lg.frames.slice(0, 8).map(preBitmap)); /* (its first pictures read: it opens the opening) */
    } finally { note.remove(); } if (TB.open !== O || RP !== rp) return;
    B.noir = B.noirReel ? B.noirReel.shots.map((x, j) => ({ j, cam: x.cam })) : null; B.titlePlan = bcTitlePlan(B, dl);
    const S = O.segs; for (const sh of B.titlePlan) S.push(sh.noir ? { at: sh.t0, to: sh.t1, gfx: 'bc-noir', shot: sh.noir.j, from: 0 } : { at: sh.t0, to: sh.t1, gfx: 'bc-title', from: sh.t0 });
    const room = S.length ? S[S.length - 1].to : 0; if (room < dl - 0.01) S.push({ at: room, to: dl, gfx: 'bc-title', from: room });
    const pole = rp.data.samples[0]?.f.find(x => x[1] === 1)?.[0] ?? 0, g0 = head + B.lens.intro;
    S.push(...(B.sd ? [{ at: dl, to: head, sd: true, from: 0 }] : [{ at: head - BC.logo, to: head, gfx: 'bc-logo', from: 0 }]), { at: head, to: head + BCI.air, gfx: 'bc-intro', from: 0 }, { at: head + BCI.air, to: g0, air: true, i: pole, from: 0 }, { at: g0, to: g0 + B.lens.grid, gfx: 'bc-grid', from: 0 });
    O.B = B; O.dur = g0 + B.lens.grid; O.pole = pole; if (typeof cmOpenPrep === 'function') cmOpenPrep(O).catch(e => console.warn('commentary', e)); /* (their opening lines said ahead) */
    const TS = B.sd ? await thSdSong() : null; if (TB.open !== O || RP !== rp) return;
    const song = (T0 || T1 || TS) ? bcSong(T0, T1, { ...B.lens, head, dl, sdT: TS }, { dur: O.dur, end: null }) : null;
    if (song) { const ctx = O.ctx = new AudioContext(), gn = O.gn = ctx.createGain(); gn.gain.value = sndSongGain(song) * thVol(); gn.connect(ctx.destination); O.song = song; }
    O.paused = 0; O.wait = true; if (TB.pre && TB.pre !== O) tbPreDrop(); TB.pre = O; /* (ready, paused at its start) */
    try { tbPlan(rp); } catch (e) { console.warn('broadcast', e); } /* (the race's plan, and with it the results: the timeline knows how long they run on) */
    O.loading = false; RP.playing = false; tbOpenUi(); tbOpenLoop(O); replayBar();
  } catch (e) { console.error(e); if (TB.open === O) tbOpenEnd(false); }
}
/** The opening's own overlay: its picture, a Skip button, and Ready (with Play) while it waits to start. */
function tbOpenUi() {
  const el = R3.el; if (!el) return; let w = el.querySelector('.tb-open'); if (!w) { w = document.createElement('div'); w.className = 'tb-open'; w.innerHTML = '<canvas></canvas>'; el.querySelector('.r3-tags').after(w); }
  if (!w.querySelector('.tb-skip')) w.insertAdjacentHTML('beforeend', '<button class="r3-b tb-skip" data-r3="tb-skip">Skip intro ›</button>');
  if (!w.querySelector('.tb-ready')) w.insertAdjacentHTML('beforeend', '<button class="tb-ready" data-r3="tb-go"><b>▶ Ready</b><span>Play starts the broadcast</span></button>');
}
const tbOpenClock = (O) => O.paused != null ? O.paused : O.src ? O.ctx.currentTime - O.c0 : (performance.now() - O.p0) / 1000;
function tbOpenFrame() {
  const O = TB.open; if (!O || O.loading) return false; if (!R3.el || !RP || !TB.on) { tbOpenEnd(false); return false; } if (!R3.el.isConnected) { O.gone ??= performance.now(); if (performance.now() - O.gone > 1500) { tbOpenEnd(false); return false; } } else O.gone = null; /* (the replay left: the opening and its song stop) */
  const t = O.t = Math.max(0, tbOpenClock(O)); if (t >= O.dur) { tbOpenEnd(true); return false; } if (typeof cmOpenTick === 'function') cmOpenTick(O, t); /* (the commentators, dev mode) */
  const k = O.segs.findIndex(s => t >= s.at && t < s.to), s = O.segs[k < 0 ? O.segs.length - 1 : k];
  if (O.seg !== s) { O.seg = s; R3.el.classList.toggle('tb-air', !!s.air); /* (the fly-over: no names over the cars) */ // a new shot: the race where it's filmed from
    { if (RP.playing) RP.playing = false; if (s.air) { RP.T = 0; R3.src?.seek(0); R3.focus = s.i; R3.headSet = false; } }
    R3.dirty = true; }
  const w = R3.el.querySelector('.tb-open'), cv = w?.querySelector('canvas'); if (cv) { const r = Math.min(2, devicePixelRatio || 1), W = Math.round(R3.el.clientWidth * r), H = Math.round(R3.el.clientHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    if (s.gfx || s.sd) { const u = t - s.at + (s.from || 0), R = O.B.noirReel; // the pictures made beforehand: the season's racing, the intro's circuit (the lines drawn over it as it plays)
      if (s.gfx === 'bc-noir' || s.sd) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (s.sd) { preDraw(g, W, H, O.B.sd.frames, u * O.B.sd.fps); } else { const sh = R?.shots[s.shot]; if (sh) preDraw(g, W, H, sh.frames, u * R.fps); } }
      else { if (s.gfx === 'bc-intro' && O.gt && u >= BCI.track && u < BCI.tyres) { g.fillStyle = '#15171c'; g.fillRect(0, 0, W, H); preDraw(g, W, H, O.gt.frames, (u - BCI.track) * O.gt.fps); } bcDraw(g, W, H, O.B, s.gfx, u); } }
    else if (s.air) { bcLogo(g, W, H, O.B, ...bcCornerAt(O.B, W, H)); if (t > s.to - BC.cover) bcBars(g, W, H, (t - (s.to - BC.cover)) / BC.cover, '#e10600', '#e10600'); } /* (the intro's logo still in its corner; red bars close over the Turn 1 shot, they open on the grid) */
    { const nx = O.segs.find(x => x.at > t && x.at < t + 1.2), R = O.B.noirReel; if (nx?.gfx === 'bc-noir' && R?.shots[nx.shot]) for (const b of R.shots[nx.shot].frames.slice(0, 8)) preBitmap(b); if (nx?.sd && O.B.sd) for (const b of O.B.sd.frames.slice(0, 8)) preBitmap(b); /* (the next shot's first pictures read ahead) */
      if (s.gfx === 'bc-intro') { const u = t - s.at + (s.from || 0); for (const [S, at] of [[O.B.globe, BCI.globe], [O.gt, BCI.track], [O.B.ty, BCI.tyres]]) if (S && u > at - 1.2 && u < at) for (const b of S.frames.slice(0, 8)) preBitmap(b); } } } /* (the next set's first pictures read ahead) */
  w?.querySelector('.tb-ready')?.classList.toggle('on', !!O.wait); R3.dirty = true; replayBar();
}
/** Play/pause during the opening. */
function tbOpenPause() { const O = TB.open; if (!O || O.loading) return; tbOpenGo(O, tbOpenClock(O), O.paused != null); replayBar(); }
/** The opening's pictures, every frame the screen draws while it's on (playing or paused). */
function tbOpenLoop(O) { const run = O.run = {}, step = () => { if (TB.open !== O || O.run !== run) return; if (tbOpenFrame() !== false) requestAnimationFrame(step); }; requestAnimationFrame(step); }
/** The opening at t (s), playing from there or paused at it, its song with it. */
function tbOpenGo(O, t, play) {
  t = Math.max(0, Math.min(O.dur - 0.01, t)); O.t = t; O.seg = null; try { O.src?.stop(); } catch { } O.src = null; if (RP) RP.playing = false;
  if (!play) { O.paused = t; return; } O.paused = null; O.wait = false;
  if (O.song && O.ctx) { const src = O.ctx.createBufferSource(), at = O.ctx.currentTime + 0.05; src.buffer = O.song; src.connect(O.gn); src.start(at, t); O.src = src; O.c0 = at - t; O.ctx.resume().catch(() => { }); }
  else O.p0 = performance.now() - t * 1000;
}
/** Out of the opening, the timeline gone on past it: kept, to go back to. */
function tbOpenLeave(O) { if (TB.open !== O) return; TB.open = null; try { O.src?.stop(); } catch { } O.src = null; O.paused = O.t; O.wait = false; R3.el?.querySelector('.tb-open')?.remove(); R3.el?.classList.remove('tb-air'); R3.dirty = true; }
/** Lets go of the opening made for a race (its song's player with it). */
function tbPreDrop() { const O = TB.pre; TB.pre = null; if (typeof TY !== 'undefined' && TY.mem?.race !== RP?.data?.meta?.key) TY.mem = null; /* (the tyres: another race, or none) */ if (!O || TB.open === O) return; try { O.src?.stop(); O.ctx?.close(); } catch { } }
/** The opening's over (go: the race starts). */
function tbOpenEnd(go) {
  const O = TB.open; if (!O) return; TB.open = null; try { O.src?.stop(); } catch { } O.src = null; O.paused = 0; O.wait = false;
  if (O.loading) { if (TB.pre === O) TB.pre = null; try { O.ctx?.close(); } catch { } } else if (!go) O.ctx?.suspend().catch(() => { }); /* (made, it's kept, played through, skipped or turned off: the timeline can go back to it, Broadcast on again opens with it) */
  if (go && !O.loading) tbOpenTail(); else R3.el?.querySelector('.tb-open')?.remove(); R3.el?.classList.remove('tb-air'); R3.dirty = true;
  if (RP && !O.loading) { RP.T = 0; R3.src?.seek(0); if (go) { RP.playing = true; replayLoop(); } else RP.playing = false; replayShow?.(); }
}
/** After the grid: the red bars open on the race as it starts. */
function tbOpenTail() { const w = R3.el?.querySelector('.tb-open'), cv = w?.querySelector('canvas'); if (!cv) { w?.remove(); return; } w.querySelector('.tb-skip')?.remove(); w.querySelector('.tb-ready')?.remove(); const t0 = performance.now(), step = () => { const c = (performance.now() - t0) / 1000 / BC.mosaic; if (c >= 1 || !cv.isConnected || TB.open) { if (!TB.open) w.remove(); return; } const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); bcBarsBack(g, cv.width, cv.height, c, '#e10600', '#e10600'); requestAnimationFrame(step); }; step(); }
/*
  ---- The broadcast's timeline: the opening, then the race, then the results where they run on past the race's end (the
  recording stops before they're over). The slider, the clock and Play/pause go by it, so all of it pauses and can be
  gone back over. Without an opening (Broadcast mode turned on later in the race) it's the race and the results.
*/
const tbPre = () => { const O = TB.pre; return O && O.rp === RP && !O.loading ? O : null; };
const tbLineOn = () => !!(tbOk() && R3.el?.isConnected);
const tbEndAt = (P) => P.pf ? P.pf.at + (pfCan() ? P.pf.dur : 0) : Math.min(P.fin.t + TBX.endAfter, RP.dur - 0.5); /* (after the parc fermé, where there's one) */
const tbEndU = (E) => RP.T - E.at + (TB.tail || 0);
/** How long the results run on after the race's recording ends (s). */
function tbOver() { const P = RP?.tbPlan; return P?.fin && P.end ? Math.max(0, tbEndAt(P) + P.end.dur - RP.dur) : 0; }
const tbTotal = () => (tbPre()?.dur || 0) + RP.dur + tbOver();
function tbNow() { const O = tbPre(); return O && TB.open === O ? tbOpenClock(O) : (O?.dur || 0) + RP.T + (TB.tail || 0); }
function tbPlaying() { const O = TB.open; return O ? !O.loading && O.paused == null : !!(RP?.playing || TB.tailGo); }
/** Goes to x (s) on the timeline, playing from there or paused, as it was. */
function tbSeek(x, play = tbPlaying()) {
  if (!tbLineOn() || TB.open?.loading) return; const O = tbPre(), H = O ? O.dur : 0, over = tbOver(); x = Math.max(0, Math.min(H + RP.dur + over, x)); TB.tailGo = false;
  if (O && x < H) { // back in the opening: the race waits at its start meanwhile
    if (TB.open !== O) { RP.playing = false; TB.rpl = null; TB.end = null; TB.tail = null; RP.T = 0; replayShow(true); TB.open = O; O.gone = null; tbOpenUi(); tbOpenLoop(O); }
    tbOpenGo(O, x, play); R3.dirty = true; replayBar(); return;
  }
  if (TB.open) tbOpenLeave(TB.open);
  const T = x - H; TB.tail = T > RP.dur ? T - RP.dur : null; RP.T = Math.min(RP.dur, T); replayShow(true);
  if (TB.tail != null) { RP.playing = false; tbTailGo(play && TB.tail < over - 0.05); } else { RP.playing = play; if (play) replayLoop(); }
  R3.dirty = true; replayBar();
}
/** Play/pause by the timeline: true if it's been seen to here (else it's the race's own). */
function tbPlay() {
  if (TB.open) { tbOpenPause(); return true; } if (!tbLineOn()) return false; const over = tbOver(), end = RP.T >= RP.dur - 0.01;
  if (TB.tailGo) { TB.tailGo = false; return true; }
  if (!RP.playing && end && over > 0.05 && (TB.tail ?? 0) < over - 0.05) { TB.tail ??= 0; tbTailGo(true); return true; }
  if (!RP.playing && end && tbPre()) { tbSeek(0, true); return true; } // (at the very end: from the top, the opening again)
  return false;
}
/** The race's recording has played to its end: the results go on, if they've more to show. */
function tbRaceEnd() { if (!tbLineOn() || TB.tail != null || TB.open) return; if (tbOver() > 0.05) { TB.tail = 0; tbTailGo(true); } }
/** The results' run past the race's end: a clock of its own, every frame the screen draws while it plays (the race's picture has stopped). */
function tbTailGo(on) {
  TB.tailGo = !!on; TB.tailAt = performance.now(); if (!on) return; const run = TB.tailRun = {};
  const step = () => { if (TB.tailRun !== run || !TB.tailGo) return; const now = performance.now(), over = tbOver(); TB.tail = (TB.tail || 0) + Math.min(0.25, Math.max(0, now - TB.tailAt) / 1000); TB.tailAt = now; if (TB.tail >= over) { TB.tail = over; TB.tailGo = false; } R3.dirty = true; replayBar(); if (TB.tailGo) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/** Each tick: the results' run let go of once the race's gone back to, and the opening once it's another race's. */
function tbTailTick() {
  if (TB.pre && TB.pre.rp !== RP) tbPreDrop(); if (typeof TY !== 'undefined' && TY.mem && TY.mem.race !== RP?.data?.meta?.key) TY.mem = null;
  if (TB.tail != null && RP.T < RP.dur - 0.01) { TB.tail = null; TB.tailGo = false; }
}
/** The intro's last shot: from Turn 1, looking back at the grid (as the highlights'). */
function tbOpenFly(W, f) {
  const O = TB.open, s = O?.seg; if (!s?.air || !W?.lap) return null; const u = Math.max(0, O.t - s.at);
  if (s.s0 == null) { if (!f?.p) return null; s.s0 = f.p.s; } return bcT1(W, s.s0, u); /* (from Turn 1, looking back at the grid) */
}

/** The whole race as Broadcast mode shows it, for a video: [{ i, from, to, rpl }] in order; a replay takes the race's place (it goes on meanwhile). Run with rp as RP (reelWith). */
function tbRaceParts(rp) {
  const P = tbPlan(rp), out = [], live = (a, b) => { for (const s of P.shots) { const f = Math.max(a, s.from), t = Math.min(b, s.to); if (t - f > 0.05) out.push({ i: s.i, from: f, to: t }); } }; let T = 0;
  for (const r of P.replays.slice().sort((a, b) => a.at - b.at)) { if (r.at < T) continue; live(T, r.at); out.push({ i: r.i, from: r.from, to: r.to, rpl: true }); T = r.at + (r.to - r.from); }
  live(T, P.pf ? P.pf.at : rp.dur); return out; /* (up to the parc fermé: see pfAddPart) */
}
/* ---- in the highlights videos: the same graphics, drawn into the picture ---- */
/*
  Highlights are shown the way True Broadcast shows a race: Race Control, the fastest lap and retirements at the top centre
  when the race's own timeline has them during a shot; along the bottom, the graphic the shot is about (the battle, the
  undercut, the pit stop); the tower's "!" for penalties and its modes changing by themselves.
*/
const tbFont = () => getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif';
const tbFirstFont = () => getComputedStyle(document.body).getPropertyValue('--font-first').trim() || tbFont();
/** How long since Broadcast mode (live, or in its videos) went to a cool-down lap, at race time T: s, or null before it. The tower folds away then: its rows as it opened, backwards (TBX.foldBody s), then its head (gone at TBX.fold). */
function tbTowerFold(T = RP?.T) { if (!RP || !(tbOk() || R3.clip?.tb) || RP.pred || RP.data.meta.lapByLap) return null; const c = tbPlan(RP).coolAt; return c == null || T < c ? null : T - c; }
/** Is the tower shut now (its head only)? Broadcast mode's, live or in its videos: from the start until the leader's into the last third of lap 1. */
function tbTowerShut(T = RP?.T) { if (!RP || !(tbOk() || R3.clip?.tb) || RP.pred || RP.data.meta.lapByLap) return false; return T < (tbPlan(RP).shutTo || 0); }
/** The tower's mode in a video at race time T ('int', 'gap', ...). */
function tbTowerMode(rp, T) { let md = 'int'; for (const [t, m] of tbPlan(rp).tower) if (t <= T) md = m; else break; return md; }
/** What the bottom graphic of a shot is: { kind, from, len, ... } in the shot's own seconds, or null. */
function tbClipLow(gp) {
  if (gp.tbLow !== undefined) return gp.tbLow; const len = gp.to - gp.from, smp = RP.data.samples; gp.tbLow = null;
  if (gp.kind === 'undercut' && gp.ids?.length > 1 && gp.last !== false && len >= 5) gp.tbLow = { kind: 'uc', from: Math.max(0, len - 6.5), len: 6.5, ids: gp.ids.slice(0, 2), made: /undercuts/.test(gp.label || '') };
  else if (gp.kind === 'pit' && gp.i != null) { let pin = null; for (let k = smpIdx(smp, gp.from - 40); k < smp.length && smp[k].t <= gp.to; k++) { const x = smp[k].f.find(y => y[0] === gp.i), p = smp[k - 1]?.f.find(y => y[0] === gp.i); if (!x || !p) continue; if (x[6] && !p[6]) pin = smp[k].t; if (!x[6] && p[6] && pin != null && smp[k].t >= gp.from) { const at = smp[k].t + 1 - gp.from; if (at < len - 2) gp.tbLow = { kind: 'pit', from: at, len: Math.min(6.5, len - at), i: gp.i, lane: smp[k].t - pin, c: x[9], pos: x[1] }; break; } } }
  if (!gp.tbLow && gp.i != null) { const g2 = tbPlan(RP).low.find(x => (x.kind === 'l4' || x.kind === 'l1') && (x.a === gp.i || x.b === gp.i) && x.t >= gp.from && x.t + 6 <= gp.to); if (g2) gp.tbLow = { ...g2, from: g2.t - gp.from, len: Math.min(g2.len, gp.to - g2.t) }; } /* (LAST 4 LAPS / LAST LAP: where Broadcast mode shows one, on a shot of either car) */
  return gp.tbLow;
}
/** Draws them over a picture of the race (W × H), for the shot gp now (RP.T). */
function tbClipDraw(g, W, H, C, gp) {
  if (!RP || RP.pred || RP.data.meta.lapByLap) return; const P = tbPlan(RP), T = RP.T, k = H / 1080; g.save();
  try {
    if (gp.rpl) { const z = k * 1.6; g.font = `900 ${Math.round(15 * z)}px ${getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif'}`; const tx = 'R E P L A Y', w = g.measureText(tx).width + 24 * z, h = 30 * z; g.fillStyle = '#E10600'; g.fillRect(W - 22 * z - w, 18 * z, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tx, W - 22 * z - w / 2, 18 * z + h / 2); return; } /* (a replay: its badge, nothing else) */
    const top = tbAt(P.top, T); if (top) { const u = T - top.t, a = Math.min(1, u / 0.3, (top.len - u) / 0.3); if (a > 0) tbCanvasTop(g, W, k, top, a); }
    { const rd = tbAt(P.radio || [], T); if (rd) tbCanvasRadio(g, W, H, k, rd, T - rd.t); } /* (the team radio, bottom right) */
    if (P.ccard) tbChampPrep(RP); tbGfxDraw(g, W, H, P, T); /* (the driver's box, the world champion's card) */
    const lw = tbClipLow(gp), u = (C.at ?? 0) - gp.at; if (lw) { const v = u - lw.from, a = Math.min(1, v / 0.3, (lw.len - v) / 0.3); if (a > 0) tbCanvasLow(g, W, H, k, lw, a, T, v); }
  } finally { g.restore(); }
}
function tbCanvasTop(g, W, k, it, a) {
  const F = tbFont(), y0 = 16 * k + (1 - a) * -12 * k; g.globalAlpha = a; g.textBaseline = 'middle';
  if (it.kind === 'rc') {
    g.font = `800 ${20 * k}px ${F}`; const w1 = g.measureText(it.l1).width; g.font = `400 ${17 * k}px ${F}`; const tail = it.st ? ` - ${it.st}` : '', w2 = g.measureText(it.l2 + tail).width; const w = Math.max(640 * k, 9 * k + 44 * k + 14 * k + Math.max(w1, w2) + 22 * k), h = 62 * k, x = W / 2 - w / 2;
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#1d2d5c'); gr.addColorStop(1, '#16244a'); g.fillStyle = gr; g.fillRect(x, y0, w, h); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = k; g.strokeRect(x + 0.5, y0 + 0.5, w - 1, h - 1);
    const cx = x + 9 * k + 22 * k, cy = y0 + h / 2, im = fiaLogoUrl() && reelImg(fiaLogoUrl()); if (im) g.drawImage(im, cx - 22 * k, cy - 22 * k, 44 * k, 44 * k); else { g.beginPath(); g.arc(cx, cy, 20.5 * k, 0, Math.PI * 2); g.strokeStyle = '#fff'; g.lineWidth = 3 * k; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 ${11 * k}px ${F}`; g.fillText('FIA', cx, cy); }
    const tx = cx + 22 * k + 14 * k; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `800 ${20 * k}px ${F}`; g.fillText(it.l1, tx, y0 + 20 * k); g.font = `400 ${17 * k}px ${F}`; g.fillStyle = '#e8ecf8'; g.fillText(it.l2, tx, y0 + 43 * k);
    if (it.st) { const w0 = g.measureText(it.l2 + ' - ').width; g.fillStyle = it.cls === 'inv' ? '#F5C518' : it.cls === 'pen' ? '#ff6b62' : '#e8ecf8'; g.fillText(it.st, tx + w0, y0 + 43 * k); g.fillStyle = '#e8ecf8'; g.fillText(' - ', tx + g.measureText(it.l2).width, y0 + 43 * k); }
    g.globalAlpha = 1; return;
  }
  const fl = it.kind === 'fl', cp = COMPOUNDS[it.c], first = tbFirst(it.i), last = tbUp(it.i), big = fl ? fmtLap(it.ms) : 'OUT', lab = fl ? 'FASTEST LAP' : `RETIRED · LAP ${it.lap}`, sub = fl ? [`LAP ${it.lap}`, cp ? cp[1].toUpperCase() : ''] : [];
  g.font = `400 ${18 * k}px ${tbFirstFont()}`; const wf = g.measureText(first).width; g.font = `italic 900 ${25 * k}px ${F}`; const wl = g.measureText(last).width; g.font = `900 ${29 * k}px ${F}`; const wb = g.measureText(big).width; g.font = `400 ${11 * k}px ${F}`; const ws = Math.max(0, ...sub.map(x => g.measureText(x).width));
  const w = 8 * k + 18 * k + Math.max(wf + 6 * k + wl, 120 * k) + 18 * k + wb + (ws ? 18 * k + ws : 0) + 18 * k, h = 64 * k, x = W / 2 - w / 2; g.fillStyle = 'rgba(15,16,22,.95)'; g.fillRect(x, y0, w, h); g.fillStyle = fl ? '#A32BE0' : tbCol(it.i); g.fillRect(x, y0, 8 * k, h);
  let tx = x + 26 * k; g.textAlign = 'left'; g.font = `400 ${11 * k}px ${F}`; g.fillStyle = '#c8cede'; g.fillText(lab.split('').join(String.fromCharCode(8202)), tx, y0 + 18 * k);
  g.font = `400 ${18 * k}px ${tbFirstFont()}`; g.fillStyle = '#cfd6ff'; g.fillText(first, tx, y0 + 43 * k); g.font = `italic 900 ${25 * k}px ${F}`; g.fillStyle = '#fff'; g.fillText(last, tx + wf + 6 * k, y0 + 42 * k);
  tx += Math.max(wf + 6 * k + wl, 120 * k) + 18 * k; g.font = `900 ${29 * k}px ${F}`; g.fillStyle = fl ? '#d38bff' : '#ff5a4f'; g.fillText(big, tx, y0 + h / 2); tx += wb + 18 * k;
  g.font = `400 ${11 * k}px ${F}`; g.fillStyle = '#aab'; sub.forEach((x2, j) => g.fillText(x2, tx, y0 + h / 2 + (j - (sub.length - 1) / 2) * 15 * k)); g.globalAlpha = 1;
}
function tbCanvasLow(g, W, H, k, lw, a, T, u = 9) {
  if (lw.kind === 'l4' || lw.kind === 'l1') { tbCanvasTable(g, W, H, k, lw, a, u); return; }
  const smp = RP.data.samples, row = (i, t = T) => smp[smpIdx(smp, Math.max(0, t))].f.find(y => y[0] === i), F = tbFont(), tyre = (x) => { const cp = COMPOUNDS[x?.[9]]; return cp ? `${cp[1].toUpperCase()} ${x[10] >= 0 ? x[10] : '?'} LAPS` : ''; };
  let head, L, R = null, mid; // L, R: [car, small line]; mid: [small, big, small, colour, ink]
  if (lw.kind === 'chase') { const A = row(lw.a), Bq = row(lw.b); if (!A || !Bq) return;
    head = `BATTLE FOR P${A[1]}`; L = [A[0], `P${A[1]} · ${tyre(A)}`]; R = [Bq[0], `P${Bq[1]} · ${tyre(Bq)}`]; mid = ['BATTLE IN', `${lw.laps} LAP${lw.laps === 1 ? '' : 'S'}`, `${lw.gap.toFixed(1)}s · −${lw.rate.toFixed(1)}s A LAP`, '#1F9D55', '#fff']; }
  else if (lw.kind === 'uc') { const A = row(lw.ids[0]), Bq = row(lw.ids[1]); if (!A || !Bq) return; const ah = A[1] < Bq[1] ? A : Bq; head = 'UNDERCUT'; L = [A[0], `P${A[1]} · STOPPED FIRST`]; R = [Bq[0], `P${Bq[1]} · ${tyre(Bq)}`]; mid = [lw.made ? 'MADE' : 'COVERED', `${tbUp(ah[0])} AHEAD`, `BY ${(Math.abs((ah === A ? Bq : A)[5] || 0) / 1000).toFixed(1)}s`, 'rgba(232,0,45,.78)', '#fff']; }
  else { const cp = COMPOUNDS[lw.c]; head = 'PIT STOP'; L = [lw.i, `REJOINS P${lw.pos}`]; mid = ['PIT LANE', `${lw.lane.toFixed(1)}s`, cp ? `${cp[1].toUpperCase()} FITTED` : '', '#2f7cf6', '#fff']; }
  g.font = `900 ${24 * k}px ${F}`; const mw = Math.max(130 * k, g.measureText(mid[1]).width + 40 * k), sw = 200 * k, w = sw + mw + (R ? sw : 0), hh = 18 * k, h = hh + 58 * k, x = W / 2 - w / 2, y = H - 64 * k - h + (1 - a) * 14 * k;
  g.globalAlpha = a; g.fillStyle = 'rgba(12,13,17,.94)'; g.fillRect(x, y, w, h); g.fillStyle = '#15161c'; g.fillRect(x, y, w, hh); g.fillStyle = '#c8cede'; g.font = `400 ${11 * k}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(head.split('').join(String.fromCharCode(8202)), x + w / 2, y + hh / 2);
  const side = ([i, sub], x0, r) => { g.fillStyle = tbCol(i); g.fillRect(r ? x0 + sw - 13 * k - 6 * k : x0 + 13 * k, y + hh + 8 * k, 6 * k, 42 * k); g.textAlign = r ? 'right' : 'left'; const tx = r ? x0 + sw - 28 * k : x0 + 28 * k; g.fillStyle = '#fff'; g.font = `italic 900 ${22 * k}px ${F}`; g.fillText(tbUp(i), tx, y + hh + 23 * k); g.fillStyle = '#aab'; g.font = `400 ${10.5 * k}px ${F}`; g.fillText(sub, tx, y + hh + 44 * k); };
  side(L, x, false); g.fillStyle = mid[3]; g.fillRect(x + sw, y + hh, mw, h - hh); g.fillStyle = mid[4]; g.textAlign = 'center'; const mx = x + sw + mw / 2; g.font = `400 ${10 * k}px ${F}`; g.fillText(mid[0], mx, y + hh + 11 * k); g.font = `900 ${24 * k}px ${F}`; g.fillText(mid[1], mx, y + hh + 30 * k); g.font = `400 ${10 * k}px ${F}`; g.fillText(mid[2], mx, y + hh + 49 * k);
  if (R) side(R, x + sw + mw, true); g.globalAlpha = 1;
}
/** LAST 4 LAPS / LAST LAP drawn into a picture, u s in: it wipes across, then the figures come in one by one. */
function tbCanvasTable(g, W, H, k, lw, a, u) {
  const T2 = tbLapTable(lw); if (!T2) return; const F = tbFont(), cl = (v) => Math.max(0, Math.min(1, v)), sp = (s) => s.split('').join(String.fromCharCode(8202)), hh = 26 * k, rh = 40 * k, posW = 44 * k, nameW = 170 * k, colW = 118 * k, n = T2.heads.length, w = posW + 7 * k + nameW + n * colW, h = hh + 2 * rh, x = W / 2 - w / 2, y = H - 64 * k - h + (1 - a) * 14 * k, wipe = 1 - (1 - cl(u / 0.45)) ** 3;
  g.save(); g.globalAlpha = a; g.beginPath(); g.rect(x, y - 2, w * wipe, h + 4); g.clip(); g.textBaseline = 'middle';
  g.fillStyle = 'rgba(12,13,17,.95)'; g.fillRect(x, y, w, h); g.fillStyle = '#15161c'; g.fillRect(x, y, w, hh);
  g.font = `600 ${13 * k}px ${F}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(sp(T2.title), x + 14 * k, y + hh / 2 + k);
  g.fillStyle = '#c8cede'; g.textAlign = 'center'; g.font = `500 ${12.5 * k}px ${F}`; T2.heads.forEach((s, j) => g.fillText(sp(s), x + posW + 7 * k + nameW + (j + 0.5) * colW, y + hh / 2 + k));
  T2.rows.forEach((r, j) => { const ry = y + hh + j * rh; if (j) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, ry, w, Math.max(1, k)); }
    g.fillStyle = '#050507'; g.fillRect(x, ry, posW, rh); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 ${21 * k}px ${F}`; g.fillText(String(r.pos), x + posW / 2, ry + rh / 2 + k);
    g.fillStyle = tbCol(r.i); g.fillRect(x + posW, ry, 7 * k, rh); g.textAlign = 'left'; g.font = `italic 900 ${22 * k}px ${F}`; g.fillStyle = '#fff'; g.fillText(tbUp(r.i), x + posW + 23 * k, ry + rh / 2 + k);
    r.cells.forEach((v, q) => { const cx = x + posW + 7 * k + nameW + q * colW, show = cl((u - 0.5 - q * 0.12 - j * 0.25) / 0.25); if (show <= 0) return; g.globalAlpha = a * show;
      if (typeof v === 'number') { g.fillStyle = v < 0 ? '#1F9D55' : '#F5C518'; g.fillRect(cx + 4 * k, ry + 5 * k, colW - 8 * k, rh - 10 * k); g.fillStyle = v < 0 ? '#fff' : '#111'; g.font = `800 ${19 * k}px ${F}`; g.textAlign = 'center'; g.fillText(`${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(3)}`, cx + colW / 2, ry + rh / 2 + k); }
      else { const b = q === n - 1 && T2.lastBold; g.fillStyle = b ? '#fff' : '#e8ecf8'; g.font = `${b ? 800 : 600} ${19 * k}px ${F}`; g.textAlign = 'center'; g.fillText(v, cx + colW / 2, ry + rh / 2 + k); }
      g.globalAlpha = a; }); });
  g.restore();
}
