/* Pitwall — race highlights and montages. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ highlights */
/*
  After every race with a recording, the F1 account posts its highlights: the race's best moments, one after the other,
  played from the recording by the 3D replay like a story's video (14d), with the broadcast cameras and the tower. It's
  eight minutes for a full race distance (less for a shorter race, in proportion): lights out and the first corners,
  the moments in race order, and the winner over the line. Title rivals come first, then passes (a higher place counts
  more), battles, contact, undercuts and restarts.
  Montages (further down) are made from several races to a song, cut on its beats, and kept with the career as a video.
*/
/** How much of a full race's highlights a race gets: its length (25, 35, 50 or 100% of a Grand Prix), a Sprint a third of that. */
const hlShare = (s, rid, k) => (raceLength(s, rid) || 100) / 100 * (k === 'SPR' ? 1 / 3 : 1);
const HL = { imgs: new Map(), min: 480, fin: 16, plans: new Map(), cache: [], prepping: false };
/** The recording of a race's session, if Pitwall has it: its key, or null. */
const reelKey = (s, r, k = 'R', recon = false) => { const key = r && s.weekends[r.id]?.sessions?.[k]?.game?.key; if (key && replayList?.some(y => y.key === key)) return key; return recon ? reelRecKey(s, r, k) : null; };
/** A race with no recording, reconstructed: its key, where its result can be steered to. */
const reelRecKey = (s, r, k = 'R') => { if (!r || typeof recRace !== 'function') return null; const sd = s.weekends[r.id]?.sessions?.[k]; return sd?.done && (sd.results || []).filter(x => x.st === 'FIN').length >= 2 ? `rec:${s.index}:${r.id}:${k}` : null; };
/** A race's recording as a replay (the last three asked for are kept). */
function reelRace(s, r, k = 'R') {
  const key = reelKey(s, r, k, true); if (!key) return Promise.resolve(null); let e = HL.cache.find(x => x.key === key);
  if (!e) { e = { key, p: (key.startsWith('rec:') ? recRace(s, r, k) : replayState({ x: { key }, s, r, k })).catch(() => null) }; } /* (a reconstructed race: worked out, labelled as such where it's shown) */ HL.cache = [e, ...HL.cache.filter(x => x !== e)].slice(0, 3); return e.p;
}
/** Runs fn with rp as the replay open (what finds a race's moments reads that), then puts things back. */
function reelWith(rp, fn) { const was = RP, mv = TV.moves; RP = rp; TV.moves = null; try { return fn(); } finally { RP = was; TV.moves = mv; } }

/** Everything worth showing in a race: { start, finish: [{ t, i, pos }], list: [{ t, kind, i, ids, pos, lap, score, from, to, label, seq? }] }. */
function reelMoments(rp) {
  if (rp.reelM) return rp.reelM;
  return rp.reelM = reelWith(rp, () => {
    const smp = rp.data.samples, s = rp.s, list = [], nm = (i) => lastName(dName(s, rp.idOf(i)) || '?');
    const row = (i, t) => smp[replayIdx(Math.max(0, t))].f.find(x => x[0] === i), posAt = (i, t) => row(i, t)?.[1] || 99, lapAt = (t) => Math.max(1, ...smp[replayIdx(Math.max(0, t))].f.map(x => x[1] === 1 ? x[2] : 0));
    // who can still win the title (the top three, while they can), and the player
    const ri = activeRounds(s).findIndex(x => x.id === rp.r.id); let foes = new Set();
    try { const st = driverStandings(s, seasonStats(s, Math.max(0, ri))), left = activeRounds(s).length - ri; foes = new Set(st.filter(x => x.pts >= (st[0]?.pts || 0) - left * 26).slice(0, 3).map(x => x.id)); } catch { /* no standings */ }
    const winner = (s.weekends[rp.r.id]?.sessions?.R?.results || [])[0]?.d; // (moves for the lead count for most: the winner's most of all)
    const W = { pass: 40, battle: 28, contact: 50, out: 38, undercut: 45, restart: 24 }, WIN = { pass: [8, 4], battle: [10, 6], contact: [6, 6], out: [6, 5], restart: [3, 12] };
    const add = (m) => { const ids = m.ids.map(i => rp.idOf(i)); m.lap ??= lapAt(m.t); m.score = (W[m.kind] || 20) + Math.max(0, 21 - (m.pos || 20)) * 2 + (m.big ? 50 : 0) + (ids.some(d => foes.has(d)) ? 30 : 0) + (ids.filter(d => foes.has(d)).length > 1 ? 30 : 0) + (ids.includes(PLAYER) ? 12 : 0) + (m.kind === 'battle' ? Math.min(20, (m.len || 0) / 6) : 0) + (m.pos === 1 && m.kind !== 'restart' ? 90 + (rp.idOf(m.i) === winner ? 60 : 0) : 0); m.lead = m.pos === 1 && (m.kind === 'pass' || m.kind === 'undercut' || m.kind === 'contact');
      if (!m.seq) { const [b, a] = WIN[m.kind] || [6, 6]; m.from = Math.max(0, m.t - b); m.to = Math.min(rp.dur, m.t + a); } else { m.from = m.seq[0].from; m.to = m.seq[m.seq.length - 1].to; } m.dIds = ids; list.push(m); };
    // passes, contact, rivals' fights and retirements, as the tower's miniboxes find them
    let mv = []; try { mv = r3Moves(); } catch (e) { console.warn('moves', e); }
    // a pass happens on track a little before the game's order flips: the moment the one behind gets ahead, from how far round the lap each is
    const lapLen = Math.max(1000, ...smp.map(S => Math.max(0, ...S.f.map(x => x[3] || 0)))), prog = (S, i) => { const x = S.f.find(y => y[0] === i); return x && x[2] > 0 ? x[2] * lapLen + (x[3] || 0) : null; };
    const swap = (a, b, t) => { let k = replayIdx(Math.max(0, t)); const k0 = replayIdx(Math.max(0, t - 12)); for (; k > k0; k--) { const p = prog(smp[k - 1], a), q = prog(smp[k - 1], b); if (p == null || q == null || p < q) break; } const A = smp[k - 1], B = smp[k]; if (!A || !B) return t; const d0 = prog(A, a) - prog(A, b), d1 = prog(B, a) - prog(B, b); return isFinite(d0) && isFinite(d1) && d1 !== d0 ? A.t + (B.t - A.t) * Math.max(0, Math.min(1, -d0 / (d1 - d0))) : B.t; };
    for (const e of mv) {
      if (e.skip || e.why === 'penalty') continue; const [a, b] = e.ids;
      if (e.why === 'out') add({ t: e.t, kind: 'out', i: a, ids: [a], pos: e.pos, label: `${nm(a)} is out` });
      else if (/touch|contact/.test(e.why)) add({ t: e.t, kind: 'contact', i: e.i, ids: e.ids, pos: e.pos, big: e.big, label: `${nm(a)} and ${nm(b)} touch` });
      else if (e.why === 'fight') add({ t: e.t, kind: 'battle', i: e.i, ids: e.ids, pos: e.pos, big: true, len: 30, label: `${nm(e.i)} v ${nm(e.i === a ? b : a)} for P${e.pos}` });
      else add({ t: swap(a, b, e.t), kind: 'pass', i: a, ids: e.ids, pos: e.pos, big: e.big, label: `${nm(a)} passes ${nm(b)} for P${e.pos}` });
    }
    // battles: a car within a second of the one ahead for fifteen seconds or more (in the top fifteen, racing, not behind the safety car)
    const runs = new Map(), close = (R) => { if (R.to - R.from >= 15 && !list.some(m => m.kind === 'battle' && m.ids.includes(R.a) && m.ids.includes(R.b) && Math.abs(m.t - R.best.t) < 60)) add({ t: R.best.t, kind: 'battle', i: R.a, ids: [R.a, R.b], pos: R.best.pos, len: R.to - R.from, label: `${nm(R.a)} v ${nm(R.b)} for P${R.best.pos}` }); };
    for (const S of smp) {
      const seen = new Set(); if (!S.sc) { const by = S.f.filter(x => x[1] > 0 && x[7] === 2 && !x[6] && x[2] > 1).sort((p, q) => p[1] - q[1]);
        for (let j = 1; j < by.length; j++) { const x = by[j], y = by[j - 1]; if (x[1] !== y[1] + 1 || !(x[5] > 0 && x[5] < 1000) || x[1] > 15) continue; const k = y[0] + '>' + x[0]; seen.add(k); let R = runs.get(k); if (!R) runs.set(k, R = { a: x[0], b: y[0], from: S.t, best: null }); if (!R.best || x[5] < R.best.g) R.best = { t: S.t, g: x[5], pos: y[1] }; R.to = S.t; } }
      for (const [k, R] of runs) if (!seen.has(k)) { close(R); runs.delete(k); }
    }
    for (const R of runs.values()) close(R);
    // undercuts: a car within three seconds of the one ahead stops first, the other a lap or three later, and comes out behind (made) or just ahead (covered)
    const pits = {}; for (let k = 1; k < smp.length; k++) { const A = smp[k - 1], B = smp[k]; for (const x of B.f) { const p = A.f.find(y => y[0] === x[0]); if (!p) continue; if (x[6] && !p[6]) (pits[x[0]] ||= []).push({ a: B.t, lap: x[2] }); if (!x[6] && p[6]) { const L = pits[x[0]]; if (L?.length && L[L.length - 1].b == null) L[L.length - 1].b = B.t; } } }
    for (const [xi, L] of Object.entries(pits)) for (const sx of L) {
      const X = +xi; if (sx.b == null || sx.lap < 3) continue; const bx = row(X, sx.a - 3); if (!bx || bx[1] < 2 || !(bx[5] > 0 && bx[5] < 3000)) continue; const by = smp[replayIdx(sx.a - 3)].f.find(y => y[1] === bx[1] - 1); if (!by) continue; const Y = by[0];
      const sy = (pits[Y] || []).find(q => q.a > sx.a && q.lap <= sx.lap + 3 && q.b != null); if (!sy) continue; const after = sy.b + 8, px = posAt(X, after), py = posAt(Y, after); const made = px < py; if (!made && !(py === px - 1 && (row(X, after)?.[5] || 9e9) < 2000)) continue;
      const mid = (sx.a + sx.b) / 2; add({ t: sy.b, kind: 'undercut', i: X, ids: [X, Y], pos: Math.min(px, py), label: made ? `${nm(X)} undercuts ${nm(Y)}` : `${nm(Y)} covers ${nm(X)}’s undercut`, seq: [{ i: X, from: Math.max(0, mid - 9), to: Math.min(sx.b, mid + 5) }, { i: Y, from: Math.max(0, sy.a - 4), to: Math.min(rp.dur, sy.b + 7) }] });
    }
    // restarts, and the finish
    const RM = replayMoments(); const lead = (t) => smp[replayIdx(t)].f.find(x => x[1] === 1)?.[0];
    for (const e of RM) if (e.kind === 'sc' && /in|ends/i.test(e.label)) { const i = lead(e.t + 2); if (i != null) add({ t: e.t, kind: 'restart', i, ids: [i], pos: 1, label: 'Back to racing' }); }
    const finish = RM.filter(e => e.kind === 'finish' && e.lap > 0).map(e => ({ t: e.t, i: e.ids[0], pos: smp[replayIdx(e.t)].f.find(x => x[0] === e.ids[0])?.[1] || 99 })).sort((a, b) => a.pos - b.pos).slice(0, 3);
    // lights out: when the leader first moves
    let start = 0; for (let k = 1; k < smp.length; k++) { const a = smp[k - 1].f.find(x => x[1] === 1), b = a && smp[k].f.find(x => x[0] === a[0]); if (b && Math.abs(b[3] - a[3]) > 3) { start = smp[k - 1].t; break; } }
    return { start, finish, list: list.filter(m => m.t > start + 5) };
  });
}
/** A race's highlights: { parts, dur, chapters: [{ at, label }] }, the parts in race order as a video plays them (14d). */
function reelPlan(rp) { return reelWith(rp, () => reelPlanOf(rp)); }
function reelPlanOf(rp, o = {}) {
  const s = rp.s, r = rp.r, M = reelMoments(rp), smp = rp.data.samples, ext = !!o.len, L = o.len || Math.max(90, HL.min * hlShare(s, r.id, rp.k)), nm = (i) => lastName(dName(s, rp.idOf(i)) || '?');
  const row = (i, t) => smp[replayIdx(Math.max(0, t))].f.find(x => x[0] === i);
  // lights out: the leader away, then whoever gained most on the first lap
  const t0 = M.start, len0 = Math.max(20, L * 0.1), pole = smp[replayIdx(t0)].f.find(x => x[1] === 1)?.[0] ?? rp.data.meta.player; const l1 = smp.find(S => S.f.some(x => x[1] === 1 && x[2] >= 2))?.t ?? t0 + 90;
  const gain = smp[replayIdx(l1)].f.filter(x => x[1] <= 10 && x[0] !== pole).map(x => ({ i: x[0], d: (row(x[0], t0)?.[1] || 20) - x[1] })).sort((a, b) => b.d - a.d)[0];
  const head = [{ i: pole, from: Math.max(0, t0 - 4), to: t0 + len0 * 0.55, t: t0 + 3, label: 'Lights out', ch: 'Lights out' }]; if (gain) head.push({ i: gain.i, from: head[0].to, to: t0 + len0, t: t0 + len0 * 0.7, label: gain.d > 0 ? `${nm(gain.i)} up ${gain.d} on the first lap` : 'The first lap' });
  const w = M.finish.find(x => x.pos === 1), TT = w && typeof tbPlan === 'function' && !rp.data.meta.lapByLap && o.tb !== false ? tbPlan(rp) : null, W = TT?.title && TT.pf ? TT.title : null; /* (a race that decides the title: the champion's cool-down lap always in, to the parc fermé, the user's rule) */
  const tail = w ? [{ i: w.i, from: Math.max(0, w.t - HL.fin + 3), to: Math.min(rp.dur, W?.i === w.i ? TT.pf.at : w.t + 3), t: w.t, label: W?.i === w.i ? `${nm(w.i)} wins the ${gpTitle(r)} and the title` : `${nm(w.i)} wins the ${gpTitle(r)}`, ch: 'The finish' }] : [];
  if (W && W.i !== w.i && TT.pf.at > w.t + 5) tail.push({ i: W.i, from: w.t + 3, to: Math.min(rp.dur, TT.pf.at), t: W.home, label: `${nm(W.i)} is the World Champion`, ch: 'The champion' });
  const used = [...head, ...tail].map(p => [p.from, p.to]), budget = L - used.reduce((a, [f, t]) => a + t - f, 0);
  const free = (f, t) => used.every(([a, b]) => t + 2 <= a || f - 2 >= b);
  // the best moments, spread over the race: each counts for less with others close to it
  let pool = M.list.slice(); const pick = []; let total = 0;
  if (ext) { // the extended kind: longer before and after each, and a fight between two shown whole (passes and back within a minute of each other)
    pool = pool.map(m => m.seq ? m : { ...m, from: Math.max(0, m.from - 6), to: Math.min(rp.dur, m.to + 5) }); const key = (m) => m.ids.length > 1 ? m.ids.slice(0, 2).sort().join('|') : null, by = new Map();
    for (const m of pool.slice().sort((a, b) => a.t - b.t)) { const k = key(m); if (!k || m.seq || !/pass|battle|contact/.test(m.kind)) continue; const L0 = by.get(k) || by.set(k, []).get(k), run = L0[L0.length - 1]; if (run && m.t - run[run.length - 1].t <= 60) run.push(m); else L0.push([m]); }
    for (const runs of by.values()) for (const run of runs) { if (run.length < 2) continue; const f = Math.min(...run.map(m => m.from)), t = Math.max(...run.map(m => m.to)), b = run.reduce((x, y) => y.score > x.score ? y : x);
      pool = pool.filter(m => !run.includes(m)); pool.push({ ...b, from: f, to: t, score: run.reduce((a, m) => a + m.score, 0), label: `${nm(run[0].ids[0])} v ${nm(run[0].ids[1])}: the whole fight` }); }
  }
  // every move for the lead first (the eventual winner's before any other), whatever else there is
  for (const m of pool.filter(x => x.lead).sort((a, b) => b.score - a.score)) { if (total >= budget || !free(m.from, m.to)) continue; pool.splice(pool.indexOf(m), 1); pick.push(m); used.push([m.from, m.to]); total += m.to - m.from; }
  while (total < budget && pool.length) {
    let best = null, bv = -1; for (const m of pool) { const near = pick.filter(p => Math.abs(p.t - m.t) < 90).length; const v = m.score / (1 + near * 0.8); if (v > bv) { bv = v; best = m; } }
    pool.splice(pool.indexOf(best), 1); const same = pick.some(p => p.ids.length > 1 && best.ids.length > 1 && p.ids.every(i => best.ids.includes(i)) && Math.abs(p.t - best.t) < 60);
    if (same || !free(best.from, best.to)) continue; pick.push(best); used.push([best.from, best.to]); total += best.to - best.from;
  }
  // too few: each a little longer (the run-up to it, and after)
  for (let k = 0; k < 6 && total < budget && pick.length; k++) for (const m of pick) { if (total >= budget || m.seq) continue; const u = used.find(x => x[0] === m.from && x[1] === m.to); const f = Math.max(0, m.from - 2), t = Math.min(rp.dur, m.to + 2); u[0] = -1e9; u[1] = -1e9; if (free(f, t)) { total += (m.from - f) + (t - m.to); m.from = f; m.to = t; } u[0] = m.from; u[1] = m.to; }
  // the extended kind, still short: the whole fastest lap, then pit stops (the front of the field first)
  if (ext) { const RM = replayMoments(), fl = RM.find(e => e.kind === 'fl');
    if (fl && total < budget) { const i = fl.ids[0], lt = (rp.data.laps?.[i]?.[fl.lap - 1]?.[0] || 90000) / 1000, f = Math.max(0, fl.t - lt - 2), t = Math.min(rp.dur, fl.t + 3); if (free(f, t)) { pick.push({ t: fl.t, i, ids: [i], from: f, to: t, score: 0, label: `${nm(i)}: the fastest lap of the race` }); used.push([f, t]); total += t - f; } }
    for (const e of RM.filter(e => e.kind === 'pit').map(e => ({ e, p: smp[replayIdx(e.t)].f.find(x => x[0] === e.ids[0])?.[1] || 99 })).sort((a, b) => a.p - b.p)) { if (total >= budget) break; const f = Math.max(0, e.e.t - 8), t = Math.min(rp.dur, e.e.t + 22); if (!free(f, t)) continue; pick.push({ t: e.e.t, i: e.e.ids[0], ids: e.e.ids, from: f, to: t, score: 0, label: `${nm(e.e.ids[0])} pits`, kind: 'pit' }); used.push([f, t]); total += t - f; }
  }
  // still too few: the closest fights on track in what's left of the race
  for (let T = t0 + 60; total < budget && T < rp.dur - 30; T += 45) {
    const S = smp[replayIdx(T)]; if (S.sc) continue; const c = S.f.filter(x => x[1] > 1 && x[1] <= 12 && x[7] === 2 && !x[6] && x[5] > 0).sort((a, b) => a[5] - b[5])[0]; if (!c || !free(T - 7, T + 7)) continue;
    const o = S.f.find(x => x[1] === c[1] - 1); pick.push({ t: T, i: c[0], ids: [c[0], o?.[0]].filter(v => v != null), from: T - 7, to: T + 7, score: 0, label: o ? `${nm(c[0])} v ${nm(o[0])} for P${c[1] - 1}` : `${nm(c[0])}`, lap: c[2] }); used.push([T - 7, T + 7]); total += 14;
  }
  // and at most half a minute over: the least of them go
  for (const m of pick.slice().sort((a, b) => a.score - b.score)) if (total - (m.to - m.from) >= budget && total > budget + 30) { pick.splice(pick.indexOf(m), 1); total -= m.to - m.from; }
  const parts = [...head]; for (const m of pick.sort((a, b) => a.t - b.t)) { const P = m.seq ? m.seq.map((q, k) => ({ ...q, t: m.t, label: m.label, lap: m.lap, ch: k ? null : m.label, kind: m.kind, ids: m.ids, last: k === m.seq.length - 1 })) : [{ i: m.i, from: m.from, to: m.to, t: m.t, label: m.label, lap: m.lap, ch: m.label, kind: m.kind, ids: m.ids }]; /* (kind and ids: what True Broadcast's graphics in the video go by) */ parts.push(...P); }
  parts.push(...tail); const out = [];
  for (const p of parts) { const was = out[out.length - 1]; if (was && p.from < was.to) p.from = was.to; if (p.to - p.from >= 2.5) out.push(p); }
  // as Broadcast mode directs it: each moment's stretch on its shots (a moment its pictures missed comes as a REPLAY)
  const TP = typeof tbPlan === 'function' && !rp.data.meta.lapByLap && o.tb !== false ? tbPlan(rp) : null;
  if (TP) { const split = out.splice(0).flatMap(p => { const S = TP.shots.filter(s => s.to > p.from && s.from < p.to), t = p.t ?? (p.from + p.to) / 2; if (!S.length || p.kind == null) return [p];
      if (!S.some(s => s.from <= t && s.to > t && (s.i === p.i || p.ids?.includes(s.i)))) return [{ ...p, rpl: true }];
      return S.map((s, k) => ({ ...p, i: s.i, from: Math.max(p.from, s.from), to: Math.min(p.to, s.to), ch: k ? null : p.ch })); });
    for (const p of split) { const was = out[out.length - 1]; if (was && p.to - p.from < 1.2 && was.to === p.from && !was.rpl && !p.rpl) { was.to = p.to; continue; } out.push(p); } } /* (a sliver of a shot goes to the one before) */
  let at = 0; for (const p of out) { p.at = at; p.lap ??= Math.max(1, ...smp[replayIdx(p.t ?? p.from)].f.map(x => x[1] === 1 ? x[2] : 0)); at += p.to - p.from; }
  return { parts: out, dur: at, chapters: out.filter(p => p.ch).map(p => ({ at: p.at, label: p.ch })) };
}
/** What a highlights video is about (as clipOf is for a story's): { id, si, rid, k, key, reel } or null. */
function reelOf(s, rid, k = 'R') { const r = s.calendar.find(y => y.id === rid), key = r && r3Can() && R3.game !== false ? reelKey(s, r, k, true) : null; /* (a race with no recording: reconstructed) */ return key ? { id: 'hl:' + key, si: s.index, rid, k, key, pairs: [], moves: null, reel: 'hl' } : null; }

/* ---- in the feed ---- */
const reelClk = (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
/** A highlights post's video: its picture (the podium) with a play button, its length and its chapters. */
function reelPostHtml(c, s, p) {
  const v = reelOf(s, p.reel.rid, p.reel.k); if (!v) return ''; const r = s.calendar.find(y => y.id === v.rid), plan = HL.plans.get(v.key), t = D.TRACKS[trackOf(r)], spr = v.k === 'SPR';
  const pod = (s.weekends[r.id]?.sessions?.[v.k]?.results || []).filter(x => !OUT.includes(x.st)).slice(0, 3).map(x => x.d).filter(Boolean); const faces = (pod.length ? pod : [p.winner].filter(Boolean)).map(d => `<i style="--c:${teamColor(s, d) || '#888'}">${avatar(c, wearing(s, p.i), d, 84)}</i>`).join('');
  const len = plan ? reelClk(plan.dur) : '≈ ' + reelClk(Math.max(90, HL.min * hlShare(s, r.id, v.k)));
  const box = R3.clip?.id === v.id ? clipBox() : `<button class="clip-p hl-p" data-act="clip-open" data-reel="hl" data-k="${v.k}" data-rid="${esc(r.id)}" data-si="${s.index}"><span class="clip-f" style="grid-template-columns:repeat(${Math.max(1, faces.split('<i').length - 1)},1fr)">${faces}</span><span class="clip-go"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg></span><span class="hl-len">${len}</span><span class="clip-t"><small class="hl-k">${spr ? 'SPRINT' : 'RACE'} HIGHLIGHTS</small><b>${esc(s.year + ' ' + gpTitle(r))}</b><small>${esc(t?.circuit || r.venue || '')}</small></span></button>`;
  const ch = plan ? plan.chapters.map(x => `<button data-act="hl-at" data-k="${v.k}" data-rid="${esc(r.id)}" data-si="${s.index}" data-at="${x.at}"><em>${reelClk(x.at)}</em>${esc(x.label)}</button>`).join('') : '';
  return `${box}<div class="hl-chap" data-hl="${esc(v.key)}" data-k="${v.k}" data-si="${s.index}" data-rid="${esc(r.id)}">${ch}</div>`;
}
/** After a redraw: the chapters of the highlights on the page, worked out one race at a time; montages' videos from where they're kept. */
async function reelAfter() {
  sdAfter();
  document.querySelectorAll('video[data-mt]:not([src])').forEach(v => mtGet(v.dataset.mt).then(b => { if (b && !v.src) v.src = URL.createObjectURL(b); else if (!b) v.closest('.mt-v')?.classList.add('gone'); }).catch(() => v.closest('.mt-v')?.classList.add('gone')));
  if (HL.prepping) return; HL.prepping = true;
  try {
    for (;;) {
      const el = [...document.querySelectorAll('.hl-chap[data-hl]')].find(e => !HL.plans.has(e.dataset.hl) && !e.dataset.hl.startsWith('rec:')); if (!el) break; /* (a reconstructed race's worked out only when it's played: working one out holds everything up a moment) */ const key = el.dataset.hl, s = career().seasons[+el.dataset.si], r = s?.calendar.find(y => y.id === el.dataset.rid);
      let plan = { parts: [], dur: 0, chapters: [] }; try { const rp = await reelRace(s, r, el.dataset.k || 'R'); if (rp) plan = reelPlan(rp); } catch (e) { console.warn('highlights', e); } HL.plans.set(key, plan);
      const p = { reel: { rid: r.id, k: el.dataset.k || 'R' }, i: activeRounds(s).findIndex(x => x.id === r.id) };
      document.querySelectorAll(`.hl-chap[data-hl="${CSS.escape(key)}"]`).forEach(e => { const t = document.createElement('template'); t.innerHTML = reelPostHtml(career(), s, p); const [box, chap] = t.content.children; const old = e.closest('.sp-post')?.querySelector('.hl-p'); if (old && box?.classList.contains('hl-p')) old.replaceWith(box); if (chap) e.replaceWith(chap); });
      await new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); });
    }
  } finally { HL.prepping = false; }
}
/** A chapter: its video opened there (or, open already, gone to). */
function reelChapter(el) {
  const at = +el.dataset.at, s = career().seasons[+el.dataset.si], v = s && reelOf(s, el.dataset.rid, el.dataset.k || 'R'); if (!v) return;
  if (R3.clip?.id === v.id && R3.clip.parts?.length) { clipTo(at); R3.clip.playing = true; return; }
  const p = el.closest('.sp-post')?.querySelector('.hl-p'); if (!p) return; p.dataset.at = at; clipOpen(p);
}

/* ---- the end: the race's result and the championships, as the broadcast shows them ---- */
const HL_END = { page: 3.6, scroll: 0.9, fade: 0.5, rows: 10 }; // s a page shows, s to scroll to the next, s to fade in a table; rows a page
/** The pages at the end of a race's highlights: { at (set by the video), dur, secs: [{ title, side, cols, rows, pic, n, t0, t1 }] }, the pictures loaded. */
async function reelEndPrep(s, rid, k = 'R') {
  const c = career(), rounds = activeRounds(s), ri = rounds.findIndex(r => r.id === rid), r = rounds[ri]; if (!r) return null;
  const res = s.weekends[rid]?.sessions?.[k]?.results || []; if (!res.length) return null;
  const nat = (d) => natCode(d === PLAYER_ID ? c.profile?.nationality : s.drivers[d]?.nat || gfxNat(c, d)), first = (d) => { const n = dName(s, d), l = lastName(n); return n.slice(0, Math.max(0, n.length - l.length)).trim(); };
  const team = (d) => teamOf(s, d), up = (t) => (t || '').toUpperCase(), img = async (u) => u ? await loadImg(u) : null, flags = {};
  const flagImg = async (k) => k && A.flags[k] ? flags[k] ||= await img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(A.flags[k])) : null;
  const pic = async (d) => { let u = null; try { u = (await modelPicReady(c, d, s))?.url; } catch { } u ||= bodyOf(c, d)?.url || bodyFor(c, d, s)?.url || driverPhoto(c, d); return u ? img(u) : null; };
  await oldLogosLoad(s.year); const logos = {}, logo = async (t) => t ? logos[t.id] ??= await img(teamLogoUrl(c, t.id, s.year)) : null; // (the team's badge: a dot in its colour where it has none)
  const drv = async (d) => ({ flag: await flagImg(nat(d)), first: first(d), last: up(lastName(dName(s, d))), team: up(team(d)?.name), tc: teamColor(s, d), logo: await logo(team(d)) });
  // the race
  const race = []; for (let i = 0; i < res.length; i++) { const x = res[i], out = OUT.includes(x.st), p = pointsFor(k === 'SPR' ? 'SPR' : 'R', i + 1, x.st, x.pts); race.push({ ...(await drv(x.d)), p: out ? '' : String(i + 1), v: out ? x.st : i === 0 ? x.gap || '' : +x.laps > 0 ? `+${x.laps} LAP${+x.laps > 1 ? 'S' : ''}` : x.gap ? (String(x.gap).startsWith('+') ? x.gap : '+' + x.gap) : '', pt: p ? '+' + p : '', cls: i ? '' : 'lead' }); }
  const win = res[0].d, wT = team(win);
  // the championships after it
  const st = seasonStats(s, ri + 1), dm = titleMath(s, 'driver', ri + 1), tm = titleMath(s, 'team', ri + 1), D1 = driverStandings(s, st), T1 = constructorStandings(s, st);
  const drivers = []; for (const x of D1) drivers.push({ ...(await drv(x.id)), p: x.pos === 1 && dm.decided ? 'C' : String(x.pos), v: String(x.pts), cls: x.pos === 1 ? dm.decided ? 'champ' : 'lead' : x.pos <= 3 ? 'top' : '' });
  const teams = []; for (const x of T1) teams.push({ logo: await logo(x.team), team: up(x.team.name), tc: x.team.color || '#5E6A82', p: x.pos === 1 && tm.decided ? 'C' : String(x.pos), v: String(x.pts), cls: x.pos === 1 ? tm.decided ? 'champ' : 'lead' : x.pos <= 3 ? 'top' : '' });
  const lead = D1[0]?.id, lT = T1[0]?.team, year = s.year || '';
  const secs = [
    { title: 'Race', side: 'Winner', kind: 'race', rows: race, pic: { imgs: [await pic(win)], num: s.drivers[win]?.number ?? '', name: up(lastName(dName(s, win))), team: up(wT?.name), tc: teamColor(s, win) } },
    { title: 'Drivers’ Championship', kind: 'drv', rows: drivers, pic: lead && { imgs: [await pic(lead)], num: s.drivers[lead]?.number ?? '', name: up(lastName(dName(s, lead))), team: up(teamOf(s, lead)?.name), tc: teamColor(s, lead), em: dm.decided ? ['World', 'Champion'] : ['Championship', 'Leader'] } },
    { title: 'Constructors’ Championship', kind: 'cons', rows: teams, pic: lT && { imgs: await Promise.all(lT.drivers.slice(0, 2).map(pic)), badge: await logo(lT), num: '', name: '', team: up(lT.name), tc: lT.color || '#5E6A82', em: tm.decided ? [`${year} Champions`.trim(), ''] : ['Leaders', ''] } },
  ];
  if (k === 'SPR') secs[0].title = 'Sprint'; if (career().single || k === 'SPR') secs.length = 1; /* (a Sprint: its result only, the championships come after the race) */ /* (a single weekend: the race result only, no championship) */
  let t = 0; for (const x of secs) { x.n = Math.max(1, Math.ceil(x.rows.length / HL_END.rows)); x.t0 = t; t += x.n * HL_END.page + (x.n - 1) * HL_END.scroll; x.t1 = t; }
  await reelImgsReady(s); return { at: 0, dur: t, secs, mark: await img(gfxLogoUrl()), head: `FORMULA 1 ${up(r.name)}${k === 'SPR' ? ' SPRINT' : ''} ${year}`.trim() };
}
/** Draws the end page at t s into the end (in a picture of the video, or over the view as it plays). */
function reelEndDraw(g, W, H, E, t) {
  if (Math.abs(W / H - 16 / 9) > 0.01) { g.fillStyle = '#0d0e14'; g.fillRect(0, 0, W, H); const w2 = Math.min(W, H * 16 / 9), h2 = w2 * 9 / 16; g.save(); g.translate((W - w2) / 2, (H - h2) / 2); g.beginPath(); g.rect(-(W - w2) / 2, 0, W, h2); g.clip(); reelEndDraw(g, w2, h2, E, t); g.restore(); return; } // (another shape of picture: the pages at 16:9 in its middle)
  let j = E.secs.findIndex(y => t < y.t1); if (j < 0) j = E.secs.length - 1; const x = E.secs[j], u = t - x.t0, q = W / 100;
  const step = HL_END.page + HL_END.scroll, k = Math.floor(u / step), into = u - k * step, ease = (v) => v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2, off = Math.min(x.n - 1, k + ease(Math.max(0, Math.min(1, (into - HL_END.page) / HL_END.scroll)))), a = Math.max(0, Math.min(1, u / HL_END.fade));
  /* drawn from its layers, each made once (reelEndLay): the background, then the section's heading, its table moved up to the page, its picture */
  const L = reelEndLay(E, W, H, j), S = L.sec[j], X0 = 3.6 * q, TW = 68.5 * q, rh = 3.5 * q, top = 14.6 * q;
  g.drawImage(L.bg, 0, 0, W, H); g.save(); g.globalAlpha = a; g.drawImage(S.top, 0, 0, W, H);
  g.save(); g.beginPath(); g.rect(X0, top, TW, rh * HL_END.rows); g.clip(); g.drawImage(S.rows, X0, top - off * rh * HL_END.rows, S.rows.width / S.k, S.rows.height / S.k); g.restore();
  if (x.n > 1) for (let i = 0; i < x.n; i++) { g.fillStyle = i === Math.round(off) ? '#E10600' : 'rgba(255,255,255,.19)'; g.fillRect(X0 + i * 2.6 * q, 51 * q, 2.2 * q, 0.3 * q); } // (which page of how many)
  g.drawImage(S.pic, 0, 0, W, H); g.restore();
  if (E.secs[j + 1] && u > x.t1 - x.t0 - 1.5) reelEndLay(E, W, H, j + 1); /* (the next section's made a moment before it's needed) */
}
/** The end pages' first layers made for a picture W × H, ahead of time. */
function reelEndReady(E, W, H) { if (!E || !W || !H) return; if (Math.abs(W / H - 16 / 9) > 0.01) { const w2 = Math.min(W, H * 16 / 9); reelEndLay(E, w2, w2 * 9 / 16, 0); } else reelEndLay(E, W, H, 0); }
/**
 * The end pages' layers for a size (W × H at 16:9), made once and kept on E (E.lay): { bg, sec: [{ top, rows, pic, k }] }, each
 * a canvas: the background with the heading; a section's title, columns and picture; its table, every row top to bottom.
 * Section j's are made when asked for; only it and the one before are kept.
 */
function reelEndLay(E, W, H, j) {
  let C = E.lay; if (!C || C.W !== W || C.H !== H) C = E.lay = { W, H, sec: [] };
  const q = W / 100, font = C.font ??= getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif', body = C.body ??= getComputedStyle(document.body).getPropertyValue('--font').trim() || 'sans-serif';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d'); g.textBaseline = 'middle'; return [c, g]; };
  const txt = (g, s, X, Y, c, sz, wt = 700, al = 'left', f = font) => { g.font = `${wt} ${sz}px ${f}`; g.fillStyle = c; g.textAlign = al; g.fillText(s, X, Y); return g.measureText(s).width; };
  if (!C.bg) { const [c, g] = mk(W, H); C.bg = c;
    const bg = g.createRadialGradient(W * 0.3, H * 0.2, 0, W * 0.3, H * 0.2, W * 0.9); bg.addColorStop(0, '#1d1f2b'); bg.addColorStop(0.7, '#0d0e14'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.018)'; for (let s0 = -H; s0 < W + H; s0 += 18 * q) { g.beginPath(); g.moveTo(s0, H); g.lineTo(s0 + 9 * q, H); g.lineTo(s0 + 9 * q + H * 0.47, 0); g.lineTo(s0 + H * 0.47, 0); g.fill(); }
    // the heading
    if (E.mark) { const M = E.mark, k = Math.min(3.6 * q / M.width, 2.2 * q / M.height), w = M.width * k, h = M.height * k; g.drawImage(M, 7 * q + (3.6 * q - w) / 2, 3.6 * q + (2.2 * q - h) / 2, w, h); } else { g.fillStyle = '#E10600'; g.fillRect(7 * q, 3.6 * q, 3.6 * q, 2.2 * q); txt(g, 'F1', 8.8 * q, 4.75 * q, '#fff', 1.6 * q, 900, 'center'); } /* (your own logo, where you've given one) */ txt(g, 'FIA Formula 1', 11.6 * q, 4.3 * q, '#cfd2dc', 0.75 * q, 500, 'left', body); txt(g, 'World Championship', 11.6 * q, 5.2 * q, '#cfd2dc', 0.75 * q, 500, 'left', body); txt(g, E.head, 19 * q, 4.75 * q, '#ECECF2', 1.7 * q, 800);
    g.fillStyle = '#E10600'; g.fillRect(3.6 * q, 11.9 * q, W - 7.2 * q, 0.28 * q); }
  if (j == null || C.sec[j]) return C;
  C.sec.forEach((_, i) => { if (i !== j && i !== j - 1) C.sec[i] = null; });
  const x = E.secs[j], X0 = 3.6 * q, TW = 68.5 * q, rh = 3.5 * q, top = 14.6 * q, cols = x.kind === 'race' ? [['Position', 0], ['Driver', 10], ['Team', 30], ['Time', 64, 'right']] : x.kind === 'drv' ? [['Position', 0], ['Driver', 10], ['Points', 39, 'center'], ['Team', 44]] : [['Position', 0], ['Team', 12], ['Points', 54, 'right']];
  // the title and the columns
  const [tc, tg] = mk(W, H); txt(tg, x.title.toUpperCase(), 5.2 * q, 9.9 * q, '#ECECF2', 3.4 * q, 900); if (x.side) txt(tg, x.side.toUpperCase(), W - 8.5 * q, 9.9 * q, '#ECECF2', 3.4 * q, 900, 'right');
  for (const [c, cx, al] of cols) txt(tg, c.toUpperCase(), X0 + (cx + (cx ? 0 : 0.6)) * q, 13.5 * q, '#cfd2dc', 0.8 * q, 600, al || 'left', body);
  // the table: every row, top to bottom (shown ten at a time)
  const RK = Math.min(1, 8000 / Math.max(1, x.rows.length * rh)), [rc, g] = mk(TW * RK, x.rows.length * rh * RK); g.scale(RK, RK); g.translate(-X0, -top); /* (a very long table made a little smaller: a canvas can only be so tall) */
  x.rows.forEach((r, i) => {
    const y = top + i * rh, light = r.cls === 'lead' || r.cls === 'champ', fg = light ? '#111' : '#ECECF2', m = y + rh / 2;
    if (r.cls) { g.fillStyle = r.cls === 'lead' ? '#e7e7ec' : r.cls === 'champ' ? '#C9A227' : i === 1 ? '#3a3c48' : '#2d2f3a'; g.fillRect(X0, y, TW, rh); }
    txt(g, r.p, X0 + 2.5 * q, m, fg, 1.6 * q, 900, 'center');
    const dot = (cx) => { const L = r.logo; if (L) { const b = 1.9 * q, k = Math.min(b / L.width, b / L.height), w = L.width * k, h = L.height * k; g.drawImage(L, cx - w / 2, m - h / 2, w, h); return; } g.fillStyle = r.tc; g.beginPath(); g.arc(cx, m, 0.8 * q, 0, Math.PI * 2); g.fill(); };
    const name = (t, X, c, wt) => { g.font = `${wt} ${1.38 * q}px ${font}`; g.fillStyle = c; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, X, m + 0.5 * q); const w = g.measureText(t).width; g.textBaseline = 'middle'; return w; }; // (first and last names on one line, whatever their weights)
    if (x.kind === 'cons') { dot(X0 + 9.5 * q); txt(g, r.team, X0 + 12 * q, m, fg, 1.38 * q, 800); txt(g, r.v, X0 + 54 * q, m, fg, 1.38 * q, 600, 'right'); return; }
    if (r.flag) g.drawImage(r.flag, X0 + 7 * q, m - 0.62 * q, 1.66 * q, 1.25 * q);
    const fw = r.first ? name(r.first + ' ', X0 + 10 * q, fg, 500) : 0; name(r.last, X0 + 10 * q + fw, fg, 800);
    const tx = X0 + (x.kind === 'race' ? 30 : 44) * q, tw = (x.kind === 'race' ? 24 : 23) * q; dot(tx + 1 * q); g.save(); g.beginPath(); g.rect(tx + 2.2 * q, y, tw - 2.2 * q, rh); g.clip(); txt(g, r.team, tx + 2.4 * q, m, fg, 1.15 * q, 800); g.restore();
    if (x.kind === 'race') { txt(g, r.v, X0 + 64 * q, m, fg, 1.38 * q, 600, 'right'); txt(g, r.pt, X0 + 68 * q, m, fg, 1.38 * q, 600, 'right'); } else txt(g, r.v, X0 + 39 * q, m, fg, 1.38 * q, 600, 'center');
  });
  // the winner, the leader or the champion
  const [pc, pg] = mk(W, H), Pp = x.pic; if (Pp) { const g = pg;
    const R0 = W - 3 * q; if (Pp.num !== '' && Pp.num != null) { g.font = `900 ${15 * q}px ${font}`; g.textAlign = 'right'; g.textBaseline = 'top'; g.lineWidth = 0.5 * q; g.strokeStyle = Pp.tc; g.globalAlpha = 0.9; g.strokeText(String(Pp.num), R0, 13.5 * q); g.globalAlpha = 1; g.textBaseline = 'middle'; }
    if (Pp.badge) { const B = Pp.badge, bw = 22 * q, k = Math.min(bw / B.width, bw / B.height), w = B.width * k, h = B.height * k; g.globalAlpha = 0.95; g.drawImage(B, R0 - 12 * q - w / 2, 14 * q, w, h); g.globalAlpha = 1; } // (the team's badge, behind its two drivers)
    const ims = (Pp.imgs || []).filter(Boolean), ph = 44 * q; ims.forEach((im, i) => { const w = im.width * ph / im.height, cx = ims.length > 1 ? R0 - 1 * q - (ims.length - i) * w * 0.62 : R0 - 1 * q - w; g.drawImage(im, cx, H - ph, w, ph); });
    let y = H - 2.5 * q; const sh = (fn) => { g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = q; fn(); g.shadowBlur = 0; };
    if (Pp.em) { const [e1, e2] = Pp.em; if (e2) { sh(() => txt(g, e2.toUpperCase(), R0 - q, y, '#C9A227', 2.8 * q, 900, 'right')); y -= 2.8 * q; } sh(() => txt(g, e1.toUpperCase(), R0 - q, y, '#C9A227', 2.8 * q, 900, 'right')); y -= 2.6 * q; }
    if (Pp.team) { sh(() => txt(g, Pp.team.split(' ').slice(0, 2).join(' '), R0 - q, y, '#ECECF2', 1.3 * q, 700, 'right')); y -= 2.6 * q; }
    if (Pp.name) sh(() => txt(g, Pp.name, R0 - q, y, Pp.tc, 3.6 * q, 900, 'right'));
  }
  C.sec[j] = { top: tc, rows: rc, pic: pc, k: RK }; return C;
}
/** The end pages over the view while a highlights video plays them. */
function reelEndLive() {
  const C = R3.clip, card = R3.el && reelCardAt(C, C?.at ?? 0), on = !!(C?.end && C.at >= C.end.at && R3.el), gp = C?.parts?.[C.part], tb = !!(C?.tb && !on && R3.el && gp && !gp.gfx && !gp.end && !gp.pf && RP && !RP.data.meta.lapByLap), Z = R3.el && typeof pfZone === 'function' ? pfZone(C) : null, pz = !!Z && C.at >= Z.at - PFX.bars && C.at < (Z.end ?? Z.at + Z.dur) + PFX.bars; let cv = R3.el?.querySelector('.hl-end'); if (tb) { const k2 = R3_TOWER.findIndex(m => m[0] === tbTowerMode(RP, RP.T)); if (k2 >= 0 && TV.mode !== k2) TV.mode = k2; } if (!on && !card && !tb && !pz) { if (cv) cv.style.display = 'none'; return; }
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'hl-end'; R3.el.appendChild(cv); } cv.style.display = ''; const r = window.devicePixelRatio || 1, w = Math.round(R3.el.clientWidth * r), h = Math.round(R3.el.clientHeight * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d'); if (on) reelEndDraw(g, w, h, C.end, C.at - C.end.at); else { g.clearRect(0, 0, w, h); if (tb) tbClipDraw(g, w, h, C, gp); if (card) lapCardDraw(g, w, h, card[0].lap, card[1]); } if (pz) pfOver(g, w, h, Z, C.at); // (a lap card: over the race, which goes on under it; True Broadcast's graphics)
}

/* ---- the lap card: between two shots on different laps ---- */
const LAPC = { len: 2.1, cut: 1.0 }; // s the card takes; s into it the cut falls (under it)
/** The lap cards of a highlights video: [{ b (when the cut is), lap }]: a cut to another lap, not to the finish or the end pages. */
function reelCards(C) { if (C.cards) return C.cards; const P = C.parts || []; return (C.cards = P.map((p, k) => k && !p.end && p.ch !== 'The finish' && p.lap != null && P[k - 1].lap != null && p.lap !== P[k - 1].lap ? { b: p.at, lap: p.lap } : null).filter(Boolean)); }
/** The card showing at a moment of the video: [card, s into it] or null. */
function reelCardAt(C, at) { if (C?.reel !== 'hl') return null; for (const x of reelCards(C)) { const t = at - (x.b - LAPC.cut); if (t >= 0 && t <= LAPC.len) return [x, t]; } return null; }
/** Draws the lap card t s in: panels sweep in from the right, the lap shows, the panels sweep out to the left. */
function lapCardDraw(g, W, H, lap, t) {
  const q = Math.min(W, H * 16 / 9) / 100, f = t / LAPC.len, font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif', e3 = (v) => v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
  const pos = (f0) => { const v = f - f0; return v < 0.22 ? 1.1 - 1.22 * e3(Math.max(0, v / 0.22)) : v < 0.78 ? -0.12 : -0.12 - 1.28 * e3(Math.min(1, (v - 0.78) / 0.22)); }; // (as a share of the panel's width: in from the right, held, out to the left)
  const pw = W * 1.4, sk = Math.tan(18 * Math.PI / 180) * H, panel = (x0, fill, lines) => { const x = -W * 0.2 + pw * x0; g.save(); g.beginPath(); g.moveTo(x + sk / 2, 0); g.lineTo(x + pw + sk / 2, 0); g.lineTo(x + pw - sk / 2, H); g.lineTo(x - sk / 2, H); g.closePath(); g.fillStyle = fill; g.fill(); if (lines) { g.clip(); lines(x); } g.restore(); };
  panel(pos(0), '#2a0508');
  const gr = g.createLinearGradient(0, 0, W, H * 0.4); gr.addColorStop(0, '#1a0d12'); gr.addColorStop(0.45, '#5a0710'); gr.addColorStop(0.8, '#b3000f'); gr.addColorStop(1, '#6e0710');
  panel(pos(0.03), gr, (x) => { const sh = (f - 0.5) * 6 * q; for (let k = 0; k < 26; k++) { const y = (8 + k * 2.6) / 100 * H; g.beginPath(); g.moveTo(x + W * 0.1 + sh, y + 0.3 * H); g.bezierCurveTo(x + W * 0.3 + sh, y + 0.22 * H, x + W * 0.38 + sh, y - 0.04 * H, x + W * 0.6 + sh, y - 0.06 * H); g.bezierCurveTo(x + W * 0.9, y - 0.08 * H, x + W * 1.1, y - 0.08 * H, x + W * 1.4, y - 0.08 * H); g.strokeStyle = k % 3 ? '#ff2a2a' : '#ff6a4a'; g.globalAlpha = 0.25 + (k % 4) * 0.12; g.lineWidth = (0.18 + (k % 2) * 0.12) * q; g.stroke(); } g.globalAlpha = 1; });
  // the words: in once the panels are across, out just before they go
  const a = f < 0.16 ? 0 : f < 0.28 ? (f - 0.16) / 0.12 : f < 0.74 ? 1 : f < 0.84 ? 1 - (f - 0.74) / 0.1 : 0; if (a <= 0) return; const sc = f < 0.28 ? 1.12 - 0.12 * a : 1 - (f - 0.28) * 0.03, dx = f > 0.74 ? -4 * q * (1 - a) : 0;
  g.save(); g.globalAlpha = a; g.translate(W / 2 + dx, H / 2); g.scale(sc, sc); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const word = (txt, y, sz, fill) => { g.font = `900 ${sz}px ${font}`; g.lineWidth = 0.12 * q; g.strokeStyle = 'rgba(255,255,255,.4)'; g.strokeText(txt, 0.5 * q, y + 0.5 * q); g.fillStyle = 'rgba(0,0,0,.33)'; g.fillText(txt, 0.35 * q, y + 0.35 * q); g.fillStyle = fill; g.fillText(txt, 0, y); g.strokeStyle = 'rgba(255,255,255,.8)'; g.strokeText(txt, 0, y); };
  word('LAP', -9 * q, 7.5 * q, '#fff'); const ng = g.createLinearGradient(-10 * q, -8 * q, 10 * q, 16 * q); ng.addColorStop(0, '#ffd5dd'); ng.addColorStop(0.35, '#fff'); ng.addColorStop(0.7, '#e8e8ec'); ng.addColorStop(1, '#f7c6cf'); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 1.2 * q; g.shadowOffsetY = 0.6 * q; word(String(lap), 15 * q, 26 * q, ng);
  g.restore();
}

/* ---- the tower, drawn into a saved video ---- */
/** A picture for the graphics drawn into a video: the image once it has loaded (null until then; it's asked for the first time). */
function reelImg(url) { if (!url) return null; let e = HL.imgs.get(url); if (!e) { e = { im: null }; HL.imgs.set(url, e); e.p = loadImg(url).then(im => (e.im = im)); } return e.im; }
/** Everything the tower in a video shows, loaded first (the logo, and each team's badge). */
async function reelImgsReady(s) { const c = career(); await oldLogosLoad(s.year); await Promise.all([gfxLogoUrl(), ...s.teams.map(t => teamLogoUrl(c, t.id, s.year))].filter(Boolean).map(u => { reelImg(u); return HL.imgs.get(u).p; })); }
/** The timing tower as the app shows it over the view (14c), on Interval, drawn into a picture of the video; in a video Broadcast mode directs, with its minibox (that car's onboard under its row) when it has one. */
function reelTowerDraw(g, W, H) {
  const field = (RP?.L?.field || []).filter(x => x.pos > 0); if (!field.length) return; const out = (x) => x.st !== 2 && x.st !== 3, order = field.slice().sort((a, b) => out(a) - out(b) || a.pos - b.pos), G = raceGaps(field), S = R3.src, n = RP.data.meta.totalLaps || 0, lead = order[0], c = career(), s = RP.s;
  const C = R3.clip, tw = C?.tb ? (C.tw ||= {}) : null, shut = !!tw && typeof tbTowerShut === 'function' && tbTowerShut(); let op = 1; if (tw) { const at = C.at ?? 0, back = !(at >= (tw.at ?? -9) && at - tw.at < 0.2); if (shut) tw.from = null; else if (tw.shut || back) tw.from = at; tw.shut = shut; tw.at = at; if (tw.from != null) op = (at - tw.from) / 1.1; } const fu = tw && typeof tbTowerFold === 'function' ? tbTowerFold() : null; if (fu != null && fu >= TBX.fold) return; if (fu != null) op = Math.min(op, Math.max(0, 1 - fu / TBX.foldBody)); /* (a cool-down lap: folded away, its rows as it opened, backwards, then its head) */ /* (Broadcast's videos: the tower shut on lap 1 until the last third, then opened; opened again after a replay) */
  const focus = R3.f?.i ?? R3.focus, mi0 = R3.clip?.saving && R3.clip.tb && typeof r3MiniAt === 'function' ? r3MiniAt(focus) : null, mi = op >= 1 && mi0 && order.some(x => x.i === mi0.i && !out(x)) ? mi0 : null; /* (the minibox: as Broadcast mode shows it, a 16:9 onboard half as wide again as the tower) */
  const k = H / 1080, x0 = Math.round(24 * k), w = Math.round(270 * k), mw = Math.round(405 * k), camH = mi ? Math.round(228 * k) : 0, rh = Math.round(Math.min(40, (820 - camH / k) / order.length) * k), fs = Math.round(Math.min(17, rh / k * 0.5) * k), font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif'; let y = Math.round(24 * k);
  const box = (x, yy, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, yy, ww, hh); }, txt = (t, x, yy, col, wt = 700, al = 'left', sz = fs) => { g.font = `${wt} ${sz}px ${font}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, yy); return g.measureText(t).width; };
  const fit = (im, cx, cy, bw, bh) => { if (!im) return false; const q = Math.min(bw / im.width, bh / im.height), iw = im.width * q, ih = im.height * q; g.drawImage(im, cx - iw / 2, cy - ih / 2, iw, ih); return true; };
  // the head: the logo, the championship, the lap and what the tower shows
  const fl = r3Flag(RP.data.samples[replayIdx(RP.T)]), hp = fu != null && fu >= TBX.foldBody ? 1 - (fu - TBX.foldBody) / (TBX.fold - TBX.foldBody) : 1, hH = Math.round(46 * k) + Math.round(30 * k) + (fl ? Math.round(28 * k) : 0), y0 = y, ez0 = (v) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3, hFrame = () => { const gr = ez0(hp / 0.28); g.translate(x0, y0); g.scale(1, Math.max(1e-3, gr)); /* (straight up at its full width, to nothing) */ g.beginPath(); g.rect(0, 0, w, hH); g.clip(); };
  if (hp < 1) { g.save(); hFrame(); g.translate(-x0, -y0 - (1 - ez0((hp - 0.34) / 0.52)) * hH); }
  const hh = Math.round(46 * k); box(x0, y, w, hh, '#15161c'); if (!fit(reelImg(gfxLogoUrl()), x0 + w / 2, y + 17 * k, 70 * k, 24 * k)) { box(x0 + w / 2 - 22 * k, y + 6 * k, 44 * k, 22 * k, '#E10600'); txt('F1', x0 + w / 2, y + 17 * k, '#fff', 900, 'center', Math.round(17 * k)); }
  txt('FIA Formula 1 World Championship', x0 + w / 2, y + 37 * k, '#c8cede', 500, 'center', Math.round(9 * k)); y += hh;
  const lh = Math.round(30 * k); box(x0, y, w, lh, '#0c0d11'); if (lead?.st === 3) txt('FINISH', x0 + w / 2, y + lh / 2, '#fff', 700, 'center', Math.round(18 * k)); else { const L = String(Math.max(1, Math.min(n || 99, lead?.lap || 1))), A = 'LAP ', B = ` / ${n || '?'}`; g.font = `700 ${Math.round(14 * k)}px ${font}`; const wa = g.measureText(A).width, wc = g.measureText(B).width; g.font = `700 ${Math.round(18 * k)}px ${font}`; const wb = g.measureText(L).width; let xx = x0 + w / 2 - (wa + wb + wc) / 2; xx += txt(A, xx, y + lh / 2, '#fff', 700, 'left', Math.round(14 * k)); xx += txt(L, xx, y + lh / 2, '#fff', 700, 'left', Math.round(18 * k)); txt(B, xx, y + lh / 2, '#fff', 700, 'left', Math.round(14 * k)); } y += lh;
  if (fl) { const col = { sc: '#F5C400', vsc: '#F5C400', red: '#E10600', yellow: '#F5C400' }[fl[0]]; box(x0, y, w, Math.round(28 * k), col); txt(fl[1].toUpperCase(), x0 + w / 2, y + Math.round(14 * k), fl[0] === 'red' ? '#fff' : '#111', 800, 'center'); y += Math.round(28 * k); }
  if (hp < 1) { g.restore(); g.save(); hFrame(); const bk = ez0((hp - 0.34) / 0.44); if (bk < 1 && typeof bcBrandBars === 'function') bcBrandBars(g, w / 2, 7 * k, [[hH * bk, hH]]); g.restore(); }
  if (shut || fu != null && fu >= TBX.foldBody) { g.textAlign = 'left'; return; }
  const mh = Math.round(24 * k), yB = y, hB = mh + order.length * rh + camH, ani = op < 1, ez = (v) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3, gr = ez(op / 0.28), sl = ez((op - 0.34) / 0.52), bk = ez((op - 0.34) / 0.44), frame = () => { g.translate(x0, yB); if (fu != null) g.scale(1, Math.max(1e-3, gr)); else g.scale(0.1 + 0.9 * gr, 0.25 + 0.75 * gr); /* (folding away: straight up, full width) */ g.beginPath(); g.rect(0, 0, w, hB); g.clip(); };
  if (ani) { g.save(); frame(); g.fillStyle = `rgba(17,18,23,${0.9 * Math.min(1, (1 - op) / 0.14)})`; g.fillRect(0, 0, w, hB); g.translate(-x0, -yB - (1 - sl) * hB); } /* (opening, as the globe's boards come in: a sliver grows, the red bars sink away as the rows slide down into it) */
  box(x0, y, w, mh, '#0c0d11'); box(x0, y, w, Math.max(1, Math.round(k)), '#262932'); const md = R3.clip?.tb ? tbTowerMode(RP, RP.T) : 'int'; txt((R3_TOWER.find(m => m[0] === md) || R3_TOWER[0])[1].toUpperCase(), x0 + w / 2, y + mh / 2, '#fff', 700, 'center', Math.round(11.5 * k)); y += mh; /* (with True Broadcast's graphics: its modes change by themselves) */
  order.forEach((x, j) => {
    const id = RP.idOf(x.i), car = S?.cars?.find(q => q.i === x.i), on = x.i === focus, o = out(x), tc = car?.col || teamColor(s, id), ink = o ? '#7d828e' : '#fff';
    box(x0, y, w, rh, on ? '#3a3e4a' : 'rgba(17,18,23,.9)'); if (on) box(x0, y, Math.max(2, Math.round(3 * k)), rh, tc);
    if (!j && !o) box(x0, y, Math.round(26 * k), rh, '#E10600'); txt(o ? '' : String(j + 1), x0 + Math.round(13 * k), y + rh / 2, ink, 700, 'center');
    const T = teamOf(s, id); g.globalAlpha = o ? 0.5 : 1; if (!fit(reelImg(T && teamLogoOf(c, T)), x0 + Math.round(38 * k), y + rh / 2, 20 * k, rh * 0.6)) box(x0 + Math.round(36 * k), y + rh * 0.2, Math.max(2, Math.round(4 * k)), rh * 0.6, tc); g.globalAlpha = 1;
    txt(mi?.i === x.i && id ? r3Up(id) : car?.abbr || '?', x0 + Math.round(52 * k), y + rh / 2, ink, 700);
    let v = ''; const gg0 = G[x.i], sec = (ms) => `+${(ms / 1000).toFixed(1)}`; if (o) v = 'Out'; else if (x.pit) v = 'IN PIT'; else if (md === 'gap') v = !j ? 'Leader' : gg0?.down ? `+${gg0.down} LAP${gg0.down > 1 ? 'S' : ''}` : sec(gg0?.g || 0); else if (md === 'last') v = x.last ? fmtLap(x.last) : '–'; else if (md === 'best') { const b = r3Best(x); v = b ? fmtLap(b) : '–'; } else if (md === 'age') v = x.age == null ? '–' : `${x.age} ${x.age === 1 ? 'lap' : 'laps'}`; else if (md === 'stops') v = String(x.stops || 0); else if (!j) v = 'Interval'; else { const gg = G[x.i], p = G[order[j - 1].i], d = (gg?.down || 0) - (p?.down || 0); v = d > 0 && !(x.gapF > 0) ? `+${d} LAP${d > 1 ? 'S' : ''}` : `+${((x.gapF || Math.max(0, (gg?.g || 0) - (p?.g || 0))) / 1000).toFixed(1)}`; }
    txt(v, x0 + w - Math.round(27 * k), y + rh / 2, ink, 700, 'right'); const cp = COMPOUNDS[x.c]; if (cp && !o) txt(cp[0], x0 + w - Math.round(12 * k), y + rh / 2, cp[2], 900, 'center'); const pm = R3.clip?.tb && !o && tbPenMark(x.i, RP.T), b = Math.round(rh * 0.78); let bx = x0 + w + Math.round(4 * k); if (r3Home(x)) { /* (over the line at the end: the chequered flag) */ const n = 4, s = b / n; box(bx - 1, y + (rh - b) / 2 - 1, b + 2, b + 2, '#111'); box(bx, y + (rh - b) / 2, b, b, '#fff'); for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if ((r + q) % 2) box(bx + q * s, y + (rh - b) / 2 + r * s, Math.ceil(s), Math.ceil(s), '#111'); bx += b + Math.round(3 * k); } if (pm) { box(bx, y + (rh - b) / 2, b, b, pm === 'inv' ? '#F5C518' : '#E10600'); txt('!', bx + b / 2, y + rh / 2, pm === 'inv' ? '#111' : '#fff', 900, 'center'); } y += rh;
    if (mi?.i === x.i) { /* (the minibox: the onboard rendered into a corner of the 3D view's canvas, its picture already taken, then put here) */ const R = R3.R, p = R.getPixelRatio(), ch = R.domElement.height; box(x0, y, mw, camH, '#000'); if (r3MiniRender(R3.world, S, S.time(), mi, 0, 0, mw, camH)) g.drawImage(R.domElement, 0, ch - camH * p, mw * p, camH * p, x0, y, mw, camH); const lw = Math.max(1, Math.round(2 * k)); g.strokeStyle = '#fff'; g.lineWidth = lw; g.strokeRect(x0 + lw / 2, y + lw / 2, mw - lw, camH - lw); y += camH; }
  });
  if (ani) { g.restore(); g.save(); frame(); if (bk < 1 && typeof bcBrandBars === 'function') bcBrandBars(g, w / 2, 7 * k, [[hB * bk, hB]]); g.restore(); }
  g.textAlign = 'left';
}

/* ------------------------------------------------------------ montages */
/*
  Made from the Social page (Create Montage): a song of the user's, the races, the drivers and a kind. The song's beats
  are found here (it's never sent anywhere), and the shots change on them; each shot is a moment from one of the races,
  as the broadcast shows it. It's played through once and kept as a video file with the career (in this PC's own store,
  not in the career file), and posted: by the F1 account for a Season Montage, by the user for their own.
*/
const MT_KINDS = [['title', 'Title fight', 'Battles between the drivers you picked, each of their wins, their passes on anyone, and the decider.'], ['overtakes', 'Overtakes', 'The best passes, higher places first.'], ['battles', 'Battles', 'Long fights for a place, wheel to wheel.'], ['drama', 'Contact and drama', 'Contact, retirements and restarts.'], ['wins', 'Race wins', 'Each win: the winning move, then over the line.'], ['driver', 'One driver’s season', 'Everything about the first driver picked.']];
const MT = { song: null, busy: false };
const mtYield = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); });

/* ---- the song ---- */
/** A song's beats, from its sound: { dur, bpm, peaks: [{ t, v (how strong: 1 is a usual beat) }], wave (its loudness, 600 steps) }. */
function mtBeats(buf) {
  const sr = buf.sampleRate, n = buf.length, ch = buf.numberOfChannels, hop = Math.round(sr * 0.01), F = Math.floor(n / hop), lo = new Float32Array(F), hi = new Float32Array(F), a = Math.exp(-2 * Math.PI * 150 / sr), D0 = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let lp = 0; for (let f = 0; f < F; f++) { let s1 = 0, s2 = 0; for (let i = f * hop, e = i + hop; i < e; i++) { let x = 0; for (let c = 0; c < ch; c++) x += D0[c][i]; x /= ch; lp = a * lp + (1 - a) * x; s1 += lp * lp; s2 += x * x; } lo[f] = Math.log1p(s1 * 1e4 / hop); hi[f] = Math.log1p(s2 * 1e4 / hop); }
  // how suddenly it gets louder (the bass most): a beat is where that's highest for a tenth of a second round it, and well over what's usual there
  const on = new Float32Array(F); for (let f = 1; f < F; f++) on[f] = Math.max(0, lo[f] - lo[f - 1]) * 0.65 + Math.max(0, hi[f] - hi[f - 1]) * 0.35;
  const P = new Float64Array(F + 1); for (let f = 0; f < F; f++) P[f + 1] = P[f] + on[f]; const mean = (f) => { const x = Math.max(0, f - 60), y = Math.min(F, f + 60); return (P[y] - P[x]) / (y - x); };
  const raw = []; for (let f = 10; f < F - 10; f++) { const v = on[f]; if (v <= 0 || v < mean(f) * 1.5) continue; let top = true; for (let k = f - 10; k <= f + 10 && top; k++) if (on[k] > v || on[k] === v && k < f) top = false; if (top) raw.push({ t: f / 100, v }); }
  const med = raw.map(p => p.v).sort((x, y) => x - y)[raw.length >> 1] || 1; const peaks = raw.map(p => ({ t: p.t, v: p.v / med }));
  let bpm = 0, bc = -1; for (let L = 33; L <= 100; L++) { let c = 0; for (let f = 0; f + L < F; f += 2) c += on[f] * on[f + L]; if (c > bc) { bc = c; bpm = 6000 / L; } }
  const wave = Array.from({ length: 600 }, (_, k) => { let m = 0; const x = Math.floor(k * F / 600), y = Math.floor((k + 1) * F / 600); for (let f = x; f < y; f++) m = Math.max(m, hi[f]); return m; }), wm = Math.max(...wave) || 1;
  return { dur: buf.duration, bpm: Math.round(bpm), peaks, wave: wave.map(v => v / wm) };
}
/** Where the shots change: [0, …, len]. sens 0 (strong beats only) to 1 (every beat) sets how many (a shot every MT_PACE s on average): the hardest hits first, wherever they are (no closer than MT_GAP: never two cuts on one hit), never further apart than 8 s (4.5 s at the top), on the strongest beat there. Without a song, every 3.5 s. */
const MT_GAP = 0.6, MT_PACE = (sens) => 3.2 - 2 * sens;
function mtCuts(B, sens, len) {
  if (!B) { const n = Math.max(1, Math.round(len / 3.5)); return Array.from({ length: n + 1 }, (_, k) => k * len / n); }
  const gap = MT_GAP, far = 8 - 3.5 * sens, P = B.peaks.filter(p => p.t > 1 && p.t < len - 1.5), byV = P.slice().sort((a, b) => b.v - a.v), want = Math.round(len / MT_PACE(sens)) - 1, cut = [];
  for (const p of byV) { if (cut.length >= want) break; if (cut.every(t => Math.abs(t - p.t) >= gap)) cut.push(p.t); }
  for (let more = true; more;) { more = false; const C = [0, ...cut.sort((a, b) => a - b), len]; for (let k = 1; k < C.length; k++) if (C[k] - C[k - 1] > far) { const q = byV.find(p => p.t > C[k - 1] + gap && p.t < C[k] - gap); const t = q ? q.t : (C[k - 1] + C[k]) / 2; cut.push(t); more = true; break; } }
  return [0, ...cut.sort((a, b) => a - b), len];
}

/* ---- a Season Montage's sections, each with its own piece of the song ---- */
/*
  As the theme songs in Settings: each section (the opening, the season, the winners and podiums, the title fight, the
  champion) has a piece of the song, anywhere in it, played as many times as picked (or not at all); the montage is
  their lengths, one after another, and its shots change on the beats inside each. Each join is a cut unless another is
  picked. Kept per song on this PC.
*/
const MT_SECS = { open: ['Opening', '#e10600', 'Three of the season’s circuits, then the words'], season: ['The season', '#2f7cf6', 'Moments from every race'], podium: ['Winners and podiums', '#f5c518', 'Each winner and podium finisher, with their count'], title: ['The title fight', '#00d26a', 'The contenders’ races in order, the standings after each'], champ: ['The champion', '#c9a227', 'The champion’s screen'] };
const MT_SECK = Object.keys(MT_SECS);
const mtSecKey = (S) => `${S.name}|${S.B.dur.toFixed(1)}`;
/** A song's sections: { sec: { p: [start, end] in the song }, loops: { p: 0-4 }, tr: { joins } }; first time, guessed: the opening on its first hits, the champion on its last. */
function mtSecCfg(S) {
  const k = mtSecKey(S); if (MT.cfg?.k === k) return MT.cfg.m; let all = {}; try { all = JSON.parse(localStorage.getItem('pw.mt.secs') || '{}'); } catch { }
  let m = all[k]; if (!m) {
    const D = S.B.dur, w = S.B.wave, n = w.length, f2 = (v) => +v.toFixed(2), first = Math.max(0, w.findIndex(v => v > 0.15)) * D / n, li = n - 1 - w.slice().reverse().findIndex(v => v > 0.15), end = Math.min(D, (li + 1) * D / n);
    const want = { open: 9, season: 30, podium: 20, title: 60 }, room = Math.max(8, end - 7 - first), f = Math.min(1, room / 119), sec = {}; let t = first;
    for (const p of ['open', 'season', 'podium', 'title']) { const L = Math.max(2, want[p] * f); sec[p] = [f2(Math.min(t, Math.max(0, D - L))), f2(Math.min(D, t + L))]; t = sec[p][1]; }
    sec.champ = [f2(Math.max(0, end - 7)), f2(end)]; m = { sec, loops: { open: 1, season: 1, podium: 1, title: 1, champ: 1 }, tr: {} };
  }
  MT.cfg = { k, m }; return m;
}
function mtSecSave(S, m) { let all = {}; try { all = JSON.parse(localStorage.getItem('pw.mt.secs') || '{}'); } catch { } all[mtSecKey(S)] = m; localStorage.setItem('pw.mt.secs', JSON.stringify(all)); MT.cfg = { k: mtSecKey(S), m }; }
/** The montage the sections make: { secs: { p: [from, to] in the montage }, pieces (for thMix), beats: [{ t, v }] in the montage, dur }. */
function mtSongPlan(S, m) {
  const secs = {}, pieces = [], beats = [], T = { buf: S.buf, tr: m.tr || {} }; let t = 0;
  for (const p of MT_SECK) { const n = p === 'season' ? Math.max(1, m.loops?.[p] ?? 1) : m.loops?.[p] ?? 1, r = m.sec?.[p]; if (!n || !r || r[1] - r[0] < 0.5) continue; const len = r[1] - r[0], t0 = t;
    for (let j = 0; j < n; j++) { pieces.push({ T, p, slot: 'n', a: r[0], at: t, len, seam: j > 0 }); for (const b of S.B.peaks) if (b.t >= r[0] && b.t < r[1]) beats.push({ t: t + b.t - r[0], v: b.v }); t += len; }
    secs[p] = [t0, t]; }
  return { secs, pieces, beats, dur: t, T };
}
/** Where the shots change inside a section from t0 to t1: [t0, …, t1], on its beats as mtCuts (gap: the shortest shot it may have). */
function mtSecCuts(P, t0, t1, sens, gap = MT_GAP) {
  const far = 8 - 3.5 * sens, L = P.filter(p => p.t > t0 + gap && p.t < t1 - gap), byV = L.slice().sort((a, b) => b.v - a.v), want = Math.round((t1 - t0) / MT_PACE(sens)) - 1, cut = [];
  for (const p of byV) { if (cut.length >= want) break; if (cut.every(t => Math.abs(t - p.t) >= gap)) cut.push(p.t); }
  for (let more = true; more;) { more = false; const C = [t0, ...cut.sort((a, b) => a - b), t1]; for (let k = 1; k < C.length; k++) if (C[k] - C[k - 1] > far && C[k] - C[k - 1] > 2 * gap) { const q = byV.find(p => p.t > C[k - 1] + gap && p.t < C[k] - gap); cut.push(q ? q.t : (C[k - 1] + C[k]) / 2); more = true; break; } }
  return [t0, ...cut.sort((a, b) => a - b), t1];
}
/** A section's sections joined where they have nothing of their own: X changed. wc: the champion's screen is made; open: long enough for its opening. */
function mtSecMerge(X, o) {
  const order = MT_SECK.filter(p => X[p]), merge = (p) => { const i = order.indexOf(p); if (i < 0) return; const q = order[i - 1] ?? order[i + 1]; if (q) X[q] = [Math.min(X[q][0], X[p][0]), Math.max(X[q][1], X[p][1])]; delete X[p]; order.splice(i, 1); };
  if (!o.wc) merge('champ'); if (X.open && X.open[1] - X.open[0] < 3.5) merge('open'); return X;
}
/** A moment as a shot from at, d s long: where in it the moment falls (a pass most of the way in, the finish nearly at the end). */
const MT_AT = { pass: 0.62, battle: 0.5, contact: 0.45, out: 0.4, restart: 0.25, finish: 0.7 };
function mtShot(m, at, d) { const from = Math.max(0, Math.min(m.dur - d, m.t - d * (MT_AT[m.kind] ?? 0.5))); return { key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, from, to: from + d, t: m.t, i: m.i, at, label: '' }; }
/** A Season Montage's shots by its sections (o.sec: { p: [from, to] }, the champion's screen not among them): the opening and the season its best moments, the winners and podiums each one's finish, the title fight its races (o.ts) or its fights and the champion over the line. [part] */
function mtShotsSec(pool, o) {
  const s = o.s, X = o.sec, lastRi = Math.max(...pool.map(m => m.ri)), champs = mtContenders(s, lastRi), C = new Set(champs), rounds = activeRounds(s).length, place = (m) => Math.max(0, 21 - (m.pos || 20));
  const lastFin = pool.filter(m => m.kind === 'finish' && m.ri === lastRi), end = (o.end === 'champ' && lastFin.find(m => m.dIds[0] === champs[0])) || lastFin.find(m => m.pos === 1) || null;
  const rest = pool.filter(m => m !== end), out = [], used = new Set(), cutsOf = (p, gap) => mtSecCuts(o.beats, X[p][0], X[p][1], o.sens, gap);
  const thin = (cu, n) => { cu = cu.slice(); while (cu.length - 1 > Math.max(1, n)) { let k = 1, best = 1e9; for (let j = 1; j < cu.length - 1; j++) { const d = cu[j + 1] - cu[j - 1]; if (d < best) { best = d; k = j; } } cu.splice(k, 1); } return cu; };
  const lay = (cu, L) => { if (!L.length) L = mtOrder(mtChoose(pool.filter(m => !used.has(m)), cu.length - 1, m => m.score || 1, 0.7)); if (!L.length) L = pool.slice(0, 1); cu = thin(cu, L.length); L.slice(0, cu.length - 1).forEach((m, k) => { used.add(m); out.push(mtShot(m, cu[k], cu[k + 1] - cu[k])); }); };
  let close = false; try { const st = driverStandings(s, seasonStats(s, Math.max(0, rounds - 2))); close = lastRi >= rounds - 1 && st[1] && st[0].pts - st[1].pts <= 50; } catch { }
  // the opening (its shots become the fly-overs) and the season: the season's best moments
  const cS = [...(X.open ? cutsOf('open').slice(0, -1) : []), ...cutsOf('season')]; lay(cS, mtOrder(mtChoose(rest, cS.length - 1, m => m.kind === 'finish' ? 0 : m.score, 0.7)));
  // the winners and podiums: each winner once (their latest win), then each other podium finisher once (their best place, the latest time); long enough for a banner each
  if (X.podium) { const best = {}; for (const m of rest) if (m.kind === 'finish' && m.pos <= 3) { const d = m.dIds[0], b = best[d]; if (!b || m.pos < b.pos || m.pos === b.pos && m.ri > b.ri) best[d] = m; }
    const cP = cutsOf('podium', MO.minShot + 0.4); lay(cP, mtOrder(Object.values(best).sort((a, b) => a.pos - b.pos || b.ri - a.ri).slice(0, cP.length - 1))); }
  // the title fight: the contenders' races with the standings after each, else their fights and the champion (or the leader) over the line
  if (X.title) { const cT = cutsOf('title'), T = o.ts ? tsPlan(o.ts, cT, 0) : [];
    if (T.length) out.push(...T); else { const Cm = mtOrder(mtChoose(rest.filter(m => !used.has(m)), Math.max(0, cT.length - 1 - (end ? 1 : 0)), m => { const k = m.dIds.filter(d => C.has(d)).length; const v = !k || m.kind === 'finish' ? 0 : k > 1 ? 100 + place(m) : 50 + place(m); return v * (close && m.ri >= rounds - 2 ? 2.5 : 1); }, 0.8)); if (end) Cm.push(end); lay(cT, Cm); } }
  return out.sort((a, b) => a.at - b.at);
}

/* ---- what goes in it ---- */
/** Every moment of the races picked, with drivers by id: [{ key, si, rid, k, ri, t, kind, i, ids, dIds, pos, score, label }], finishes as kind 'finish'. */
async function mtPool(s, races, say) {
  replayList ??= await replayApi().list().catch(() => []); const out = []; let n = 0;
  for (const r of races) {
    say(`Reading ${r.name}… (${++n} of ${races.length})`, n / races.length); const rp = await reelRace(s, r); if (!rp) continue; let M; try { M = reelMoments(rp); } catch (e) { console.warn(e); continue; } const base = { key: reelKey(s, r, 'R', true), si: s.index, rid: r.id, k: 'R', ri: activeRounds(s).findIndex(x => x.id === r.id), dur: rp.dur };
    for (const m of M.list) if (!m.seq) out.push({ ...base, t: m.t, kind: m.kind, i: m.i, ids: m.ids, dIds: m.dIds, pos: m.pos, score: m.score, big: m.big, label: m.label });
    for (const f of M.finish) out.push({ ...base, t: f.t, kind: 'finish', i: f.i, ids: [f.i], dIds: [rp.idOf(f.i)], pos: f.pos, score: 60 - f.pos * 10, label: f.pos === 1 ? `${lastName(dName(s, rp.idOf(f.i)))} wins` : `P${f.pos}` });
    await mtYield();
  }
  return out;
}
/** Who can still win the title (at the end of the races picked): the leader and those within reach, at most three. */
function mtContenders(s, upTo) { const st = driverStandings(s, seasonStats(s, upTo + 1)), left = activeRounds(s).length - upTo - 1; return st.filter((x, k) => k < 2 || x.pts >= st[0].pts - Math.max(left, 1) * 26).slice(0, 3).map(x => x.id); }
/** n moments for a kind, best first and spread over the races: [moment]. */
function mtChoose(pool, n, val, spread = 0.85) {
  const L = pool.map(m => ({ m, v: val(m) })).filter(x => x.v > 0), out = [], per = {}, pair = {};
  while (out.length < n && L.length) {
    let bi = -1, bv = -1; L.forEach((x, k) => { const p = x.m.dIds.slice().sort().join('|'); const v = x.v * spread ** (per[x.m.key] || 0) * 0.6 ** (pair[p] || 0); if (v > bv) { bv = v; bi = k; } });
    const { m } = L.splice(bi, 1)[0]; if (out.some(o => o.key === m.key && Math.abs(o.t - m.t) < 10)) continue; out.push(m); per[m.key] = (per[m.key] || 0) + 1; const p = m.dIds.slice().sort().join('|'); pair[p] = (pair[p] || 0) + 1;
  }
  return out;
}
const mtOrder = (L) => L.sort((a, b) => a.ri - b.ri || a.t - b.t);
/** The shots of a montage, one between each two cuts: [{ key, si, rid, k, from, to, t, i, at }]. o: { s, kind, drivers, races, cuts, end ('champ' | 'last') }. */
function mtShots(pool, o) {
  const s = o.s, F = new Set(o.drivers), has = (m) => !F.size || m.dIds.some(d => F.has(d)), both = (m) => m.dIds.filter(d => F.has(d)).length >= 2, place = (m) => Math.max(0, 21 - (m.pos || 20)), lead = (m) => F.has(m.dIds[0]);
  const N0 = o.cuts.length - 1, lastRi = Math.max(...pool.map(m => m.ri)), champs = mtContenders(s, lastRi);
  // the last shot: the champion (or the leader) over the line in the last race, or that race's winner
  const lastFin = pool.filter(m => m.kind === 'finish' && m.ri === lastRi); const end = (o.end === 'champ' && lastFin.find(m => m.dIds[0] === champs[0])) || lastFin.find(m => m.pos === 1) || null;
  if (o.ts && o.kind === 'season') { const cu = o.cuts, T = cu[cu.length - 1], want = Math.min(T * 0.65, Math.max(Math.min(60, T * 0.4), o.ts.races.length * TS.min + 3)); /* (the title section: long enough for its races, two-thirds of it at most) */ let n = 1; for (let k = 1; k < cu.length - 1; k++) if (Math.abs(T - cu[k] - want) < Math.abs(T - cu[n] - want)) n = k; o.tfAt = n; }
  const rest = pool.filter(m => m !== end || o.tfAt != null), N = o.tfAt != null ? o.tfAt : end ? N0 - 1 : N0; let L;
  if (o.kind === 'season') {
    // about half the season's moments, a tenth its winners and podiums, the rest the title fight (the last two races count for more if it went that far)
    const nA = o.tfAt != null ? Math.max(1, Math.round(N * 5 / 6)) : Math.round(N * 0.5), nB = o.tfAt != null ? Math.max(0, N - Math.max(1, Math.round(N * 5 / 6))) : Math.max(1, Math.round(N * 0.1)), C = new Set(champs), rounds = activeRounds(s).length, done = lastRi >= rounds - 1;
    let close = false; try { const st = driverStandings(s, seasonStats(s, Math.max(0, rounds - 2))); close = done && st[1] && st[0].pts - st[1].pts <= 50; } catch { }
    const A = mtChoose(rest, nA, m => m.kind === 'finish' ? 0 : m.score, 0.7), used = new Set(A);
    // each winner once (their latest win), then each other podium finisher once (their best place, the latest time)
    const best = {}; for (const m of rest) if (m.kind === 'finish' && m.pos <= 3) { const d = m.dIds[0], o = best[d]; if (!o || m.pos < o.pos || m.pos === o.pos && m.ri > o.ri) best[d] = m; }
    const B = Object.values(best).filter(m => m !== end).sort((a, b) => a.pos - b.pos || b.ri - a.ri).slice(0, o.tfAt != null ? nB : Math.max(nB, Math.min(Object.keys(best).length, Math.round(N * 0.2)))); B.forEach(m => used.add(m));
    const Cm = mtChoose(rest.filter(m => !used.has(m)), Math.max(0, N - A.length - B.length), m => { const k = m.dIds.filter(d => C.has(d)).length; const v = !k || m.kind === 'finish' ? 0 : k > 1 ? 100 + place(m) : 50 + place(m); return v * (close && m.ri >= rounds - 2 ? 2.5 : 1); }, 0.8);
    L = [...mtOrder(A), ...mtOrder(B), ...mtOrder(Cm)]; if (o.tfAt != null) { L = [...mtOrder(A), ...mtOrder(B)].slice(0, o.tfAt); while (L.length < o.tfAt && rest.length) { const m = rest.find(x => !L.includes(x)); if (!m) break; L.push(m); } mtOrder(L); o.tfFrom = L.length; } /* (the title section: the fight's graph and screens instead, below) */
  } else {
    const val = {
      title: (m) => F.size < 2 ? 0 : m.kind === 'finish' ? (m.pos === 1 && lead(m) ? 90 : 0) : both(m) && m.kind !== 'out' ? 100 + place(m) : m.kind === 'pass' && lead(m) ? 60 + place(m) : m.kind === 'contact' && has(m) && F.size ? 45 : 0,
      overtakes: (m) => m.kind === 'pass' && (!F.size || lead(m)) ? 40 + place(m) * 3 + (m.big ? 30 : 0) : 0,
      battles: (m) => m.kind === 'battle' && has(m) ? 30 + place(m) * 2 : m.kind === 'pass' && has(m) ? 15 + place(m) : 0,
      drama: (m) => !has(m) ? 0 : m.kind === 'contact' ? 60 + place(m) : m.kind === 'out' ? 45 + place(m) : m.kind === 'restart' ? 25 : 0,
      wins: (m) => m.kind === 'finish' ? (m.pos === 1 && (!F.size || lead(m)) ? 100 : 0) : m.kind === 'pass' && m.pos === 1 && (!F.size || lead(m)) ? 70 : 0,
      driver: (m) => !F.size || !m.dIds.includes(o.drivers[0]) ? 0 : m.kind === 'finish' ? (m.pos <= 3 ? 70 - m.pos * 10 : 0) : m.score,
    }[o.kind] || ((m) => m.score);
    L = mtOrder(mtChoose(rest, N, val));
  }
  if (end && o.tfFrom == null) L.push(end); if (!L.length && o.tfFrom == null) return [];
  // fewer moments than shots: the cuts thin out, the weakest beats going first (here: the shortest shots joined to the next)
  let cuts = o.cuts.slice(); while (cuts.length - 1 > L.length) { let k = 1, best = 1e9; for (let j = 1; j < cuts.length - 1; j++) { const d = cuts[j + 1] - cuts[j - 1]; if (d < best) { best = d; k = j; } } cuts.splice(k, 1); }
  // where in its shot the moment falls: a pass most of the way in, the finish nearly at the end
  const AT = { pass: 0.62, battle: 0.5, contact: 0.45, out: 0.4, restart: 0.25, finish: 0.7 };
  const shot = (m, at, d) => { const from = Math.max(0, Math.min(m.dur - d, m.t - d * (AT[m.kind] ?? 0.5))); return { key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, from, to: from + d, t: m.t, i: m.i, at, label: '' }; };
  if (o.tfFrom != null) { const n = o.tfFrom, cu = o.cuts, A = L.slice(0, n).map((m, k) => shot(m, cu[k], cu[k + 1] - cu[k])), t0 = n ? cu[n] : 0; return [...A, ...tsPlan(o.ts, cu, n)]; } /* (the season's shots, then the title scene to the end: the decider's finish in it, once) */ // (the shots, then the title fight, then the last shot)
  return L.map((m, k) => shot(m, cuts[k], cuts[k + 1] - cuts[k]));
}

/* ---- the title fight: what the title showdown's title scene shows (drawn in 14o: tfShotPlan, tfSceneDraw) ---- */
/*
  The contenders (everyone still in the fight going into the second-to-last race; a line goes grey after the race its
  driver dropped out), their points race by race, and their wins: on each, the contenders coming to blows, battling or
  passing each other, else the winner passing someone, else the winner over the line; a race with no recording shows
  the winner's picture.
*/
/** What the title fight shows, the pictures loaded: { ids, nm, col, pts: { id: [pts after each race] }, out: { id: race after which they were out }, last, R, screens, mark } or null (no fight). */
async function tfPrep(s, last, pool, o = {}) {
  const c = career(), rounds = activeRounds(s), R = rounds.length, ref = Math.max(1, Math.min(last, R - 2)); if (last < 1) return null;
  let ids = []; try { ids = titleMath(s, 'driver', ref).rows.filter(x => x.alive).map(x => x.id); } catch { } if (last < R - 2) ids = mtContenders(s, last); /* (before the last two races, nearly everyone can still win it: the leader and those in reach) */ if (ids.length < 2) return null; ids = ids.slice(0, 5);
  const st = []; for (let j = 0; j <= last; j++) st.push(seasonStats(s, j + 1)); const pts = {}, out = {};
  for (const id of ids) { pts[id] = st.map(x => x[id]?.pts || 0); for (let j = ref; j <= last; j++) { const m = titleMath(s, 'driver', j + 1).rows.find(x => x.id === id); if (m && !m.alive && j < R - 1) { out[id] = j; break; } } }
  const img = (u) => u ? loadImg(u) : null, face = async (id, pose) => { let u = null; try { u = (await modelPicReady(c, id, s, pose))?.url; } catch { } return img(u || bodyOf(c, id)?.url || bodyFor(c, id, s)?.url || driverPhoto(c, id)); };
  const screens = [];
  for (let j = 0; j <= last; j++) {
    const r = rounds[j], w = (s.weekends[r.id]?.sessions?.R?.results || [])[0]?.d, dec = j === o.dec; if (!w || !ids.includes(w) && !dec) continue; const P = pool.filter(m => m.ri === j), best = (L) => L.sort((a, b) => b.score - a.score)[0];
    const m = best(P.filter(m => m.kind !== 'finish' && m.kind !== 'out' && m.kind !== 'restart' && m.dIds.filter(d => ids.includes(d)).length >= 2)) || best(P.filter(m => m.kind === 'pass' && m.dIds[0] === w)) || P.find(m => m.kind === 'finish' && m.pos === 1) || null;
    const pose = typeof dmPosed === 'function' ? dmPosed('win', `${s.index}-${r.id}`) : null;
    // the moments it can show full screen: the contenders' fights, the winner's passes, the contenders' other moves, in that order; the winner over the line last (in the decider: the champion)
    const val = (q) => q.kind === 'finish' || q.kind === 'out' || q.kind === 'restart' ? 0 : q.dIds.filter(d => ids.includes(d)).length >= 2 ? 300 + q.score : q.kind === 'pass' && q.dIds[0] === w ? 200 + q.score : q.dIds.some(d => ids.includes(d)) ? 100 + q.score : dec ? q.score : 0;
    const ms = P.filter(q => val(q) > 0).sort((a, b) => val(b) - val(a)).slice(0, dec ? 8 : 4), fin = dec && o.champ ? P.find(q => q.kind === 'finish' && q.dIds[0] === o.champ) : P.find(q => q.kind === 'finish' && q.pos === 1);
    screens.push({ j, w, m, ms, fin, dec, rank: m ? (m.kind === 'finish' ? 1 : m.dIds.filter(d => ids.includes(d)).length >= 2 ? 3 : 2) : 0.5, name: `${j + 1}. ${(r.name || '').toUpperCase()}`, face: await face(w, null), pic: await face(w, pose), col: teamColor(s, w) });
  }
  const D = { blank: !!o.blank, year: s.year, si: s.index, ids, nm: Object.fromEntries(ids.map(d => [d, dName(s, d)])), col: Object.fromEntries(ids.map(d => [d, teamColor(s, d)])), pts, out, last, R, screens, mark: await img(gfxLogoUrl()) };
  D.lc = tfLineCols(D); D.col2 = Object.fromEntries(ids.map(d => { let x = null; try { x = teamColor2(c, teamOf(s, d)?.id); } catch { } return [d, x]; })); await tfCars(D).catch(e => console.warn('title cars', e)); return D;
}
/* ---- the title fight as one scene: one camera, no cuts ---- */
const TFS = { inTitle: 1.9 }; // s THE FIGHT FOR THE TITLE is on
/** The title scene from at (s): its parts, its shots in D.plan (len: no longer used; the shots decide it). [part] */
function tfPlan(D, at) { return tfShotPlan(D, at); }
/** THE FIGHT FOR THE TITLE: red and white stripes across the middle and the words slammed in, u s from when they start. */
function tfEntryDraw(g, W, H, D, u, q, ox, font) {
  const L = TFS.inTitle + 0.3; if (u < 0 || u > L) return; const e = (v) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3, cy = H / 2, hb = 1.6 * q * 1.0;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  [[-13.4, '#e10600', 0], [-11.2, '#fff', 0.08], [8.9, '#e10600', 0.16]].forEach(([dy, col, d]) => { const a = e((u - d) / 0.45), b = e((u - L + 0.55 + d) / 0.45); if (a <= b) return; g.fillStyle = col; g.fillRect(W * (1 - a) , cy + dy * q - hb / 2, W * (a - b), hb); });
  const k = Math.max(0, Math.min(1, (u - 0.25) / 0.3)), out = Math.max(0, Math.min(1, (L - 0.35 - u) / 0.3)); if (k > 0) { const sc = 1.2 - 0.2 * (1 - (1 - k) ** 3); g.globalAlpha = Math.min(k, out); g.translate(W / 2, cy); g.scale(sc, sc); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 2 * q; g.fillStyle = '#e10600'; g.font = `800 ${2 * q}px ${font}`; g.fillText(String(D.year || career().seasons[D.si]?.year || '').split('').join(' '), 0, -9.2 * q);
    g.fillStyle = '#fff'; g.font = `italic 900 ${7 * q}px ${font}`; g.fillText('THE FIGHT', 0, -3.4 * q); g.fillText('FOR THE TITLE', 0, 3.6 * q); }
  g.restore();
}
const TF_BLANK = { m: null, env: null }; /* (the light cars' plain gloss black: black under a clear coat, the studio's lights in it, not its sky; colour 0, as r128 takes colours as they are and its lights are bright) */
/** The contenders' cars, from the replay viewer: the game's car for each one's team (your own livery on yours). Needs the 3D view started. */
async function tfCars(D) {
  if (D.cars || typeof r3Start !== 'function' || !r3Start()) return; D.cars = {}; const c = career(), s = c.seasons[D.si];
  for (const id of D.ids) { const w = r3Who(c, s, id); let p = null; try { p = await r3Car(w.team, w.year, w.col, w.design); } catch { try { p = await r3Car(null, w.year, w.col); } catch (e) { console.warn('title car', e); } } if (p) D.cars[id] = r3Build(p).lod; }
}
/** A contender's car drawn into the picture where it is, with the shot's own camera (P from tfCam: where it is, what it looks at, its focal length): the game's car in 3D, so it has the shot's perspective, at (c.x, c.z) heading down the road; refl: its reflection in the wet road, upside down under it. (tfCam's world has x the other way to three.js's.) Needs the 3D view started. */
function tfCarLive(g, P, D, c, a = 1, refl = false) {
  const car = D.cars?.[c.id]; if (!car || typeof dmRenderer !== 'function') return false; if (!D.carScene) tfCarPic(D, c.id, 32, 20); /* (the studio it's lit in) */
  const R = dmRenderer(), S0 = D.carScene, W = P.W, H = P.H, cam = D.pcam ||= new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900), v = R.getSize(new THREE.Vector2());
  cam.fov = 2 * Math.atan(H / 2 / P.FL) * 180 / Math.PI; cam.aspect = W / H; cam.position.set(-P.cp[0], P.cp[1], P.cp[2]); cam.up.set(0, 1, 0); cam.lookAt(-P.ct[0], P.ct[1], P.ct[2]); cam.updateProjectionMatrix();
  const was = [], envWas = S0.environment; if (D.blank) { S0.environment = TF_BLANK.env; const bm = TF_BLANK.m ||= new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }); car.traverse(o => { if (o.isMesh && !o.material?.transparent) { was.push([o, o.material]); o.material = bm; } }); }
  car.position.set(-c.x, 0, c.z); car.scale.set(1, refl ? -1 : 1, 1); car.updateMatrixWorld(true); S0.add(car); if (v.x !== W || v.y !== H) R.setSize(W, H, false); R.setClearColor(0x000000, 0); R.render(S0, cam);
  S0.remove(car); car.position.set(0, 0, 0); car.scale.set(1, 1, 1); car.updateMatrixWorld(true); for (const [o, m] of was) o.material = m; S0.environment = envWas;
  g.save(); g.globalAlpha = a; g.drawImage(R.domElement, 0, 0, W, H); g.restore(); return true;
}
/** A contender's car as a picture, seen from a direction (around it, in 64ths of a turn; up, in degrees): made once, kept. */
function tfCarPic(D, id, az, el, px = 448) {
  const key = `${id}:${az}:${el}:${px}`; D.carPics ||= new Map(); /* (D.blank: plain gloss black, the title sequence's look; glass and the like kept) */ if (D.carPics.has(key)) return D.carPics.get(key); const car = D.cars?.[id]; if (!car) return null;
  const R = dmRenderer(), S0 = D.carScene ||= (() => { const S1 = new THREE.Scene(); S1.environment = DM.env; S1.add(new THREE.HemisphereLight(0xc8d8ff, 0x101014, 1.1)); const L = new THREE.DirectionalLight(0xffffff, 2.2); L.position.set(3, 8, 4); S1.add(L); const L2 = new THREE.DirectionalLight(0x8fb0ff, 0.8); L2.position.set(-4, 3, -6); S1.add(L2); return S1; })();
  const cam = D.carCam ||= new THREE.OrthographicCamera(-3.6, 3.6, 1.8, -1.8, 0.1, 100), a = az / 64 * Math.PI * 2, e = el * Math.PI / 180; cam.position.set(Math.sin(a) * Math.cos(e) * 30, Math.sin(e) * 30 + 0.45, Math.cos(a) * Math.cos(e) * 30); cam.lookAt(0, 0.45, 0); cam.updateProjectionMatrix();
  const was = [], envWas = S0.environment; if (D.blank) { S0.environment = TF_BLANK.env; const bm = TF_BLANK.m ||= new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }); car.traverse(o => { if (o.isMesh && !o.material?.transparent) { was.push([o, o.material]); o.material = bm; } }); }
  S0.add(car); R.setSize(px, px / 2, false); R.setClearColor(0x000000, 0); R.render(S0, cam); S0.remove(car); for (const [o, m] of was) o.material = m; S0.environment = envWas;
  const cv = document.createElement('canvas'); cv.width = px; cv.height = px / 2; cv.getContext('2d').drawImage(R.domElement, 0, 0); D.carPics.set(key, cv); return cv;
}

/* ---- the World Champion: the end of a Season Montage once the title is won ---- */
const WC = { len: 6, f0: 50, f1: 100, step: 2 }; // s it shows; the frames of the game's trophy lift (sequence 5: trophy in front, then both arms aloft) it's drawn from
/** The champion's end screen, the pictures made: { id, first, last, col, stats, year, frames: [Image] } or null (no champion yet). */
async function wcPrep(s, say) {
  const c = career(); let m = null; try { m = titleMath(s, 'driver'); } catch { } const id = m?.decided && roundsDone(s) >= activeRounds(s).length ? m.champion?.id : null; if (!id) return null;
  const n = dName(s, id), l = lastName(n), st = seasonStats(s)[id] || {}, frames = [];
  for (let k = WC.f0; k <= WC.f1; k += WC.step) { say?.(`Posing the champion… ${Math.round((k - WC.f0) / (WC.f1 - WC.f0) * 100)}%`); let u = null; try { u = (await modelPicReady(c, id, s, `t05-${k}`, DM_CUP_TITLE))?.url; } catch { } if (!u) break; const im = await loadImg(u); if (im) frames.push(im); }
  if (!frames.length) { const u = bodyOf(c, id)?.url || bodyFor(c, id, s)?.url; const im = u && await loadImg(u); if (im) frames.push(im); } // (no pictures from the game: the driver's own, standing)
  return { id, first: n.slice(0, Math.max(0, n.length - l.length)).trim(), last: l, col: teamColor(s, id), year: s.year || '', frames, stats: `${st.wins || 0} ${st.wins === 1 ? 'WIN' : 'WINS'} · ${st.poles || 0} ${st.poles === 1 ? 'POLE' : 'POLES'} · ${st.pts || 0} POINTS` };
}
/** The champion's screen u s in: a flash, the gold, the champion rising in and lifting the trophy, then their name and season. */
function wcDraw(g, W, H, D, u) {
  const q = Math.min(W, H * 16 / 9) / 100, ox = (W - q * 100) / 2, font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif', cl = (v) => Math.max(0, Math.min(1, v)), out = (v) => 1 - (1 - cl(v)) ** 3;
  g.save(); const bg = g.createRadialGradient(W * 0.7, H * 0.4, 0, W * 0.7, H * 0.4, W * 0.75); bg.addColorStop(0, '#f3d877'); bg.addColorStop(0.45, '#C9A227'); bg.addColorStop(1, '#7a5d0e'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const ya = out((u - 0.5) / 1); if (ya > 0) { g.globalAlpha = ya; g.font = `900 ${20 * q}px ${font}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineWidth = 0.3 * q; g.strokeStyle = 'rgba(255,255,255,.4)'; g.strokeText(String(D.year), ox + 6 * q, 6 * q + (1 - ya) * 2 * q); g.globalAlpha = 1; }
  // the champion: in from below, then the lift, a frame of the game's animation at a time (each blended into the next)
  const F = D.frames; if (F.length) { const ra = out((u - 0.4) / 1.4), lift = F.length > 1 ? cl((u - 1.7) / 2) * (F.length - 1) : 0, i = Math.floor(lift), b = lift - i, fh = 58 * q, draw = (im, a) => { if (!im || a <= 0) return; const w = im.width * fh / im.height; g.globalAlpha = a * ra; g.drawImage(im, ox + 78 * q - w / 2, H - fh + (1 - ra) * 0.12 * fh, w, fh); };
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 2.5 * q; g.shadowOffsetY = q; draw(F[i], 1); if (b > 0 && F[i + 1]) draw(F[i + 1], b); g.shadowBlur = 0; g.shadowOffsetY = 0; g.globalAlpha = 1; }
  // the words
  const tx = ox + 6 * q, wd = (t0, dy) => { const a = out((u - t0) / 0.7); g.globalAlpha = a; return (1 - a) * dy; }; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#111';
  let d = wd(1.6, 2 * q); g.font = `600 ${2.4 * q}px ${font}`; g.fillText(D.first.toUpperCase(), tx, H - 25 * q + d);
  d = wd(1.8, 2 * q); g.font = `900 ${9 * q}px ${font}`; g.fillText(D.last.toUpperCase(), tx, H - 16.5 * q + d);
  const pa = cl((u - 2.4) / 0.6), ps = pa < 1 ? 0.6 + 0.4 * (1 - (1 - pa) ** 2) + Math.sin(pa * Math.PI) * 0.08 : 1; if (pa > 0) { g.globalAlpha = pa; g.font = `900 ${3 * q}px ${font}`; const tw = g.measureText('WORLD CHAMPION').width, bh = 4.4 * q; g.save(); g.translate(tx, H - 12.5 * q); g.scale(ps, ps); g.fillStyle = '#111'; g.fillRect(0, 0, tw + 2.8 * q, bh); g.fillStyle = '#C9A227'; g.textBaseline = 'middle'; g.fillText('WORLD CHAMPION', 1.4 * q, bh / 2 + 0.15 * q); g.restore(); }
  d = wd(2.8, 2 * q); g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; g.font = `700 ${1.6 * q}px ${font}`; if ('letterSpacing' in g) g.letterSpacing = `${0.4 * q}px`; g.fillText(D.stats, tx, H - 4.5 * q + d); if ('letterSpacing' in g) g.letterSpacing = '0px'; g.globalAlpha = 1;
  const fl = 1 - cl(u / 0.7); if (fl > 0) { g.fillStyle = `rgba(255,255,255,${0.9 * fl})`; g.fillRect(0, 0, W, H); }
  g.restore();
}

/* ---- the title showdown: F1's video before a final race that decides the title ---- */
const SD = { busy: false, failed: new Set(), graph: 18, tag: 3.6, gate: 3.4 }; // (s: the title scene at least, the hashtag at the end, the gantry at the start)
const SD_TAGS = ['#HistoryAwaits', '#OneRaceToGo', '#DestinyAwaits', '#ForTheCrown', '#AllOnTheLine', '#TheFinalShowdown'];
/** A season whose title goes to its final race: the picture before it, { m, P } (or null). */
function sdOn(s) {
  const R = activeRounds(s).length; if (R < 3 || roundsDone(s) < R - 1) return null; let m = null; try { m = titleMath(s, 'driver', R - 1); } catch { return null; }
  if (!m || m.decided) return null; const P = roundPerms(m); return P?.clinch?.length >= 2 ? { m, P } : null;
}
const sdId = (s) => `sd-${s.year}-${s.index}`;
/** F1's post, after the second-to-last race's own posts. */
function sdPost(c, s, x) {
  const on = sdOn(s); if (!on) return null; const L = on.P.clinch.map(o => lastName(dName(s, o.x.id))), fin = activeRounds(s)[activeRounds(s).length - 1];
  return { id: 'ts:' + s.index, seq: (x.seq ?? 0) + 0.06, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), weight: 2.2, showdown: { si: s.index, id: sdId(s) },
    text: `TITLE SHOWDOWN 🏆 It all comes down to the ${gpTitle(fin)}. ${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}: who will be crowned the ${s.year} World Champion? ${SD_TAGS[Math.floor(seeded(sdId(s))() * SD_TAGS.length)]} #F1` };
}
function sdPostHtml(v) {
  return `<div class="sp-media mt-v sd-v gen"><video controls preload="metadata" playsinline data-sd="${esc(v.id)}" data-si="${v.si}"></video><span class="sd-gen"><b>F1’s title showdown video</b><small>The title fight so far, with the contenders’ wins, and every way the title can be won. It’s made on this PC, with the 3D view: about a minute or two.</small><button class="btn sm" data-act="sd-make" data-si="${v.si}">Generate</button></span></div>
    <div class="mt-f"><button class="sp-link" data-act="mt-save" data-id="${esc(v.id)}">⤓ Save MP4</button><button class="sp-link sd-redo" data-act="sd-make" data-si="${v.si}">↻ Make again</button></div>`;
}
/** The showdown's videos on the page: played from where they're kept, else made (one at a time, in the background: drawn in 2D, the 3D view is never used). */
function sdAfter() {
  document.querySelectorAll('video[data-sd]:not([src])').forEach(v => mtGet(v.dataset.sd).then(b => { if (b && !v.src) { v.src = URL.createObjectURL(b); v.closest('.sd-v')?.classList.remove('gen'); } }).catch(() => { }));
}
/** The showdown's parts, from at0 (s) on: the gantry, the title scene, then the permutations and the hashtag (the post's), or the gantry again as the lights go out (o.race: before the race itself, in Broadcast mode and the extended highlights). { parts, V, D, dur } or null. */
async function sdParts(s, at0, say = () => { }, o = {}) {
  const c = career(), on = sdOn(s); if (!on) return null; const id = sdId(s), R = activeRounds(s).length;
    replayList ??= await replayApi().list().catch(() => []); const races = mtRaces(s).filter(r => reelKey(s, r, 'R', true) && activeRounds(s).indexOf(r) <= R - 2);
    const pool = races.length ? await mtPool(s, races, (t, f) => say(t, f * 0.15)) : []; if (MT.stop) return null; say('Posing the drivers…', 0.15);
    const D = await tfPrep(s, R - 2, pool, { blank: true }); if (!D) throw new Error('there’s no title fight to show'); if (MT.stop) return null; /* (the cars plain gloss black, as in the title sequence: light cars) */
    const fin = activeRounds(s)[R - 1], img = (u) => u ? loadImg(u) : null, cols = [];
    for (const o of on.P.clinch) { const x = o.x; let u = null; try { u = (await modelPicReady(c, x.id, s, null))?.url; } catch { } cols.push({ id: x.id, name: x.name, pts: x.pts, col: teamColor(s, x.id), face: await img(u || bodyOf(c, x.id)?.url || bodyFor(c, x.id, s)?.url || driverPhoto(c, x.id)), lines: sdLines(o) }); }
    cols.sort((a, b) => b.pts - a.pts); const pd = 4 + cols.length * 0.35 + Math.max(...cols.map(x => x.lines.length)) * 0.18 + 4;
    const tag = SD_TAGS[Math.floor(seeded(id)() * SD_TAGS.length)]; D.words = tfWords(tag); D.race = !!o.race; const parts = tfPlan(D, at0 + SD.gate), z = parts[parts.length - 1], g0 = z.at + z.to - z.from; parts.unshift({ gfx: 'gate', at: at0, from: 0, to: SD.gate, label: '' }); /* (the gantry first, F1's way: the hashtag across it) */
    if (!o.race) parts.push({ gfx: 'perm', at: g0, from: 0, to: pd, label: '' }, { gfx: 'tag', at: g0 + pd, from: 0, to: SD.tag, label: '' }); /* (the post's: the ways to the title, the hashtag) */
    const V = { D, cols, gp: (gpTitle(fin) || '').toUpperCase(), tag }, dur = (o.race ? g0 : g0 + pd + SD.tag) - at0;
  return { parts, V, D, dur };
}
async function sdMake(si) {
  const c = career(), s = c.seasons[si]; if (!s || SD.busy || MT.busy) return; const on = sdOn(s); if (!on) return; const id = sdId(s), R = activeRounds(s).length;
  SD.busy = MT.busy = true; MT.stop = false;
  modal(`<div class="modal-h"><h2>Making F1’s title showdown</h2><button class="btn sm ghost" data-act="mt-stop">Stop</button></div><div class="modal-b mt-making"><div class="r3 clip" data-r3mode="clip"></div><div class="mt-prog"><i></i></div><small class="muted mt-say">Finding the moments…</small></div>`, 'mt-modal');
  const say = (t, f) => { const e = document.querySelector('.mt-say'); if (e && t != null) e.textContent = t; const b = document.querySelector('.mt-prog i'); if (b && f != null) b.style.width = `${Math.round(f * 100)}%`; };
  let C = null, ok = false;
  try {
    const P0 = await sdParts(s, 0, say); if (!P0 || MT.stop) return; const { parts, V, D, dur } = P0; let blob = null;
    const TS = await thSdSong(), song = TS ? Object.assign(thRender([['showdown', TS, 0, dur]], dur).buf, { keepEnd: true }) : null; /* (the title showdown's music, ending as the video does) */
    if (parts.some(p => p.key)) { // (race footage on the screens: drawn in the 3D view, race by race)
      clipEnd(); C = R3.clip = { tf: D, sd: V, id: 'sd:' + id, reel: 'mt', si: s.index, k: 'R', pairs: [], moves: null, parts, dur, tower: false, view: ui.view, at: 0, playing: false, part: -1, idx: -1, poster: '', was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus } };
      R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; R3.names = false; R3.lines = false; C.want = parts.findIndex(p => p.key); say('Reading the first track…', 0.15); await clipSwap(); r3Mount();
      blob = await clipRecord(C, { song, progress: (f, t) => say(t || (C.want != null || !R3.ready ? `Reading ${s.calendar.find(y => y.id === C.parts[C.want ?? C.part]?.rid)?.name || 'the next track'}…` : `Making it… ${Math.round(f * 100)}%`), 0.15 + f * 0.85) });
    } else blob = await vid2d(dur, (g, W, H, t) => { let k = parts.length - 1; while (k && parts[k].at > t) k--; sdFrame(g, W, H, V, parts[k], t - parts[k].at); }, (f) => say(`Making it… ${Math.round(f * 100)}%`, 0.15 + f * 0.85));
    if (!blob || MT.stop) return; await mtPut(id, blob); (c.showdowns ||= {})[si] = { id, made: Date.now(), dur }; store.save(); ok = true;
  } catch (e) { console.error(e); toast('The video couldn’t be made: ' + e.message); }
  finally { SD.busy = MT.busy = false; if (C && R3.clip === C) clipEnd(); if (ui.modal == null || document.querySelector('.mt-making')) { ui.modal = null; closeModal(); } render(); if (ok) toast('F1’s title showdown video is ready'); }
}
/** A frame of the showdown, u s into part p. */
function sdFrame(g, W, H, V, p, u, src = null) { if (p.gfx === 'gate') sdGateDraw(g, W, H, V, u); else if (p.gfx === 'perm') sdPermDraw(g, W, H, V, u); else if (p.gfx === 'tag') sdTagDraw(g, W, H, V, u); else tfSceneDraw(g, W, H, V.D, p.at + u, src); }
/** One contender's ways to the title, as lines: [what they do, what the others must do]. */
function sdLines(o) {
  const x = o.x, L = [], ln = (y) => lastName(y.name).toUpperCase();
  if (o.table) { const { sure, rest } = sureSplit(o.table), last = o.table[o.table.length - 1]; if (sure) L.push([sure.p === 1 && !sure.fl ? 'WINS' : sureTxt(sure).replace(/^finishes /, '').toUpperCase(), 'champion, whatever the others do']);
    for (const r of rest) L.push([finTxt(r.p, r.fl).toUpperCase(), r.conds.filter(c => c.q).map(c => `${ln(c.y)} ${orLowerTxt(c)}`).join(' and ')]);
    if (L.length > 4) { const n = L.length - 4; L.splice(4, n, ['', `…and ${n} more ${n === 1 ? 'way' : 'ways'}, with the others further back`]); } if (last?.p < NO_PTS) L.push(['BELOW ' + posTxt(last.p).toUpperCase(), 'can’t be champion']);
  } else for (const y of o.rivals) L.push(['', marginTxt(lastName(x.name), lastName(y.y.name), y.need)]);
  return L;
}
/** Every contender's ways to the title on one screen: a column each, coming in one after another. */
function sdPermDraw(g, W, H, V, u) {
  const q = Math.min(W, H * 16 / 9) / 100, ox = (W - q * 100) / 2, font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif', cl = (v) => Math.max(0, Math.min(1, v)), out = (v) => 1 - (1 - cl(v)) ** 3;
  g.save(); const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#15161d'); bg.addColorStop(1, '#07080b'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; let a = out(u / 0.6); g.globalAlpha = a; g.fillStyle = '#e10600'; g.font = `800 ${1.6 * q}px ${font}`; g.fillText(V.gp, ox + 5 * q, 8 * q); g.fillStyle = '#fff'; g.font = `900 ${4.2 * q}px ${font}`; g.fillText('HOW THEY CAN BE CHAMPION', ox + 5 * q - (1 - a) * 3 * q, 13.5 * q);
  const n = V.cols.length, gap = 1.6 * q, cw = (90 * q - gap * (n - 1)) / n, top = 17 * q, FH = 9 * q;
  const wrap = (txt, w) => { const ws = txt.split(' '), L = []; let cur = ''; for (const w2 of ws) { const t = cur ? cur + ' ' + w2 : w2; if (g.measureText(t).width > w && cur) { L.push(cur); cur = w2; } else cur = t; } if (cur) L.push(cur); return L; };
  // the conditions' size: as big as fits under the shortest-fitting column
  const room = H - 3.5 * q - (top + FH + 9.6 * q), need = (z) => Math.max(...V.cols.map(x => x.lines.reduce((h, l) => { g.font = `500 ${1.2 * q * z}px ${font}`; return h + (l[0] ? 1.9 * q * z : 0) + wrap(l[1], cw - 2.4 * q).length * 1.6 * q * z + q * z; }, 0))); let z = 1.4; while (z > 0.55 && need(z) > room) z -= 0.05;
  V.cols.forEach((x, k) => {
    const t0 = 0.5 + k * 0.35, ca = out((u - t0) / 0.6); if (ca <= 0) return; const cx = ox + 5 * q + k * (cw + gap), dy = (1 - ca) * 4 * q; g.globalAlpha = ca;
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(cx, top + dy, cw, H - top - 2.5 * q); g.fillStyle = x.col; g.fillRect(cx, top + dy, cw, 0.5 * q);
    const fh = FH; if (x.face) { const im = x.face, sw = im.width, sh = im.height * 0.42, s2 = Math.min(cw / sw, fh / sh); g.save(); g.beginPath(); g.rect(cx, top + dy + 0.5 * q, cw, fh); g.clip(); g.drawImage(im, 0, 0, sw, sh, cx + (cw - sw * s2) / 2, top + dy + 0.5 * q + fh - sh * s2, sw * s2, sh * s2); g.restore(); }
    let y = top + dy + fh + 4.2 * q; g.fillStyle = '#fff'; g.font = `900 ${Math.min(3.2 * q, cw / 7)}px ${font}`; g.fillText(lastName(x.name).toUpperCase(), cx + 1.2 * q, y); y += 2.4 * q; g.fillStyle = x.col; g.font = `700 ${1.5 * q}px ${font}`; g.fillText(`${x.pts} POINTS`, cx + 1.2 * q, y); y += 3 * q;
    x.lines.forEach((l, i) => { const la = out((u - t0 - 0.5 - i * 0.18) / 0.4); if (la <= 0) return; g.globalAlpha = ca * la; if (l[0]) { g.fillStyle = '#fff'; g.font = `800 ${1.45 * q * z}px ${font}`; g.fillText(l[0], cx + 1.2 * q, y); y += 1.9 * q * z; } g.fillStyle = 'rgba(255,255,255,.62)'; g.font = `500 ${1.2 * q * z}px ${font}`; for (const w of wrap(l[1], cw - 2.4 * q)) { g.fillText(w, cx + 1.2 * q, y); y += 1.6 * q * z; } y += q * z; });
  });
  const fo = cl((u - (4 + n * 0.35 + 3.4)) / 0.6); if (fo > 0) { g.globalAlpha = fo; g.fillStyle = '#2b2d33'; g.fillRect(0, 0, W, H); } // (into the grey of the last screen)
  g.restore();
}
/** The last screen: the hashtag alone, on grey with bars drifting across. */
function sdTagDraw(g, W, H, V, u) {
  const q = Math.min(W, H * 16 / 9) / 100, font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif', a = Math.min(1, u / 0.5);
  g.save(); g.fillStyle = '#2b2d33'; g.fillRect(0, 0, W, H); g.globalAlpha = 0.07; g.fillStyle = '#fff';
  for (let k = 0; k < 9; k++) { const x = ((k * 23 + u * (6 + k % 3 * 3)) % 140 - 20) * W / 100, w = (2 + k % 4 * 2.5) * q; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 0.35 * H, H); g.lineTo(x - 0.35 * H, H); g.fill(); }
  g.globalAlpha = a; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${7 * q}px ${font}`; g.translate(W / 2, H / 2); const sc = 1.06 - 0.06 * (1 - (1 - a) ** 3) + u * 0.006; g.scale(sc, sc); g.fillText(V.tag, 0, 0);
  g.restore();
}
/** A video drawn in 2D only, no sound: draw(g, W, H, t) for each frame. A Blob (MP4). */
async function vid2d(dur, draw, progress) {
  if (!window.VideoEncoder) throw new Error('videos can’t be made on this computer'); const [W, H] = clipSize(), fps = CLIP_REC.fps, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const yieldNow = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); }); let desc = null, err = null; const chunks = [];
  const enc = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) desc = m.decoderConfig.description; const b = new Uint8Array(c.byteLength); c.copyTo(b); chunks.push([b, c.type === 'key']); }, error: (e) => { err = e; } });
  const px = W * H, cfg = { codec: px <= 1920 * 1088 ? 'avc1.640028' : px <= 2560 * 1600 ? 'avc1.640032' : 'avc1.640033', width: W, height: H, bitrate: Math.round(Math.min(80e6, CLIP_REC.bits * Math.max(0.5, px / (1920 * 1080)))), framerate: fps, bitrateMode: 'variable', avc: { format: 'avc' } };
  let ok = (await VideoEncoder.isConfigSupported(cfg)).supported; for (const c2 of ['avc1.640033', 'avc1.640034', 'avc1.4d0033']) { if (ok) break; cfg.codec = c2; ok = (await VideoEncoder.isConfigSupported(cfg)).supported; } if (!ok) throw new Error(`this computer can’t encode videos ${W} × ${H}`); enc.configure(cfg);
  try { const N = Math.round(dur * fps); for (let f = 0; f < N; f++) { if (err) throw err; draw(g, W, H, f / fps); const fr = new VideoFrame(cv, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(fr, { keyFrame: f % (fps * 2) === 0 }); fr.close(); while (enc.encodeQueueSize > 3 && !err) await encRoom(enc); if (!(f % 2)) { if (MT.stop) return null; progress?.(f / N); await yieldNow(); } }
    await enc.flush(); if (err) throw err; } finally { try { enc.state !== 'closed' && enc.close(); } catch { } }
  if (!desc) return null; const mp4 = mp4Writer({ w: W, h: H, fps, desc }, null); for (const [b, k] of chunks) mp4.video(b, k); return mp4.finish();
}

/* ---- kept with the career ---- */
const mtDb = () => mtDb.p ||= new Promise((res, rej) => { const q = indexedDB.open('pitwall-montages', 1); q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
async function mtStore(mode, id, blob) { const db = await mtDb(); return new Promise((res, rej) => { const tx = db.transaction('files', mode === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('files'); const q = mode === 'get' ? st.get(id) : mode === 'put' ? st.put(blob, id) : st.delete(id); tx.oncomplete = () => res(q.result); tx.onerror = () => rej(tx.error); }); }
const mtGet = (id) => mtStore('get', id), mtPut = (id, b) => mtStore('put', id, b), mtDel = (id) => mtStore('del', id);
/** A montage's post: its video (from this PC's store), the song it's cut to, and saving or deleting it. */
function mtPostHtml(m) {
  return `<div class="sp-media mt-v"><video controls preload="metadata" playsinline data-mt="${esc(m.id)}"></video><span class="mt-gone">This video is kept on the PC it was made on.</span></div>
    <div class="mt-f">${m.song ? `<span class="mt-music">♪ ${esc(m.song)} · cut on ${m.cuts} beats</span>` : ''}<span class="mt-len">${reelClk(m.dur)}</span><button class="sp-link" data-act="mt-save" data-id="${esc(m.id)}">⤓ Save MP4</button><button class="sp-link" data-act="mt-del" data-id="${esc(m.id)}">Delete</button></div>`;
}
/** The montages as posts in the feed of their season. */
function mtPosts(c, s) {
  const rounds = activeRounds(s); return (c.montages || []).filter(m => m.si === s.index).map(m => ({ id: 'mt:' + m.id, seq: m.seq, i: m.ri, r: rounds[m.ri] || null, acct: socAcct(c, s, m.by === 'f1' ? 'f1' : 'me'), text: m.text || '', weight: 2, kind: 'montage', montage: m }));
}

/* ---- Create Montage ---- */
function mtOpen(preset) {
  const c = career(), s = curSeason(); const m = ui.modal?.kind === 'montage' ? ui.modal : { kind: 'montage', si: s.index, races: null, drivers: [], type: 'title', len: 'song', end: 'champ', sens: 0.35, text: '' };
  if (preset === 'season') Object.assign(m, { races: null, drivers: [], type: 'season', end: 'champ' }); else if (!m.drivers.length && m.type === 'title') { const st = driverStandings(s); m.drivers = [...new Set([PLAYER, ...st.slice(0, 3).map(x => x.id)])].filter(d => s.drivers[d]).slice(0, 3); }
  if (!MT.song && !MT.noTheme && thMeta('race')) thLoad('race').then(t => { if (t && !MT.song && ui.modal === m) { MT.song = { name: t.name, buf: t.buf, B: mtBeats(t.buf), theme: true }; if (!MT.busy) mtDraw(); } }).catch(() => { });
  ui.modal = m; if (replayList == null) replayApi().list().then(l => { replayList = l || []; if (ui.modal === m && !MT.busy) mtDraw(); }).catch(() => { replayList = []; }); mtDraw();
}
/** The races of a season that can go in one: done, with a recording. */
const mtRaces = (s) => activeRounds(s).filter(r => s.weekends[r.id]?.sessions?.R?.done);
function mtDraw() {
  const m = ui.modal; if (m?.kind !== 'montage' || MT.busy) return; const c = career(), s = c.seasons[m.si], all = mtRaces(s), withRec = all.filter(r => reelKey(s, r, 'R', true)), recN = withRec.filter(r => !reelKey(s, r)).length, pick = m.races ? withRec.filter(r => m.races.includes(r.id)) : withRec;
  const S = MT.song, len = S ? (m.len === 'song' ? S.B.dur : Math.min(S.B.dur, +m.len)) : m.len === 'song' ? 120 : +m.len, cuts = mtCuts(S?.B, m.sens, len), done = roundsDone(s) >= activeRounds(s).length;
  const st = driverStandings(s), ids = [...new Set([...st.map(x => x.id)])].filter(d => s.drivers[d]);
  const chip = (on, act, v, label, col) => `<button class="${on ? 'on' : ''}${col ? ' drv' : ''}" data-act="${act}" data-v="${esc(v)}">${col ? `<i style="background:${col}"></i>` : ''}${esc(label)}</button>`;
  const wave = S ? `<svg viewBox="0 0 600 70" preserveAspectRatio="none">${S.B.wave.map((v, k) => k * S.B.dur / 600 > len ? '' : `<rect x="${k}" y="${35 - v * 30}" width="0.8" height="${Math.max(1, v * 60)}"/>`).join('')}${cuts.slice(1, -1).map(t => `<line x1="${t / S.B.dur * 600}" x2="${t / S.B.dur * 600}" y1="3" y2="67"/>`).join('')}</svg>` : '';
  const season = m.type === 'season', title = season ? (done ? `The ${s.year} season` : 'The season so far') : '';
  modal(`<div class="modal-h"><h2>Create Montage</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div>
    <div class="modal-b mt-b">
      <button class="mt-preset ${season ? 'on' : ''}" data-act="mt-season"><span>🏆</span><div><b>Season Montage${season ? ' · picked' : ''}</b><small>Every driver, every race so far, in sections: an opening over the circuits, moments from the season, the race winners and podiums, the title fight, and the ${done ? 'champion' : 'leader'}. Posted by F1 as “${done ? `The ${s.year} season` : 'The Season So Far'}”.</small></div></button>
      <div class="mt-fld"><label>Song</label>
        <div class="mt-song"><span class="mt-ic">♪</span><div><b>${S ? esc(S.name) : 'No song yet'}</b><small>${S ? `${reelClk(S.B.dur)} · about ${S.B.bpm} beats a minute · stays on this computer` : 'An MP3, WAV, OGG or M4A file from this PC. Without one the shots change every few seconds, with no sound.'}</small></div><label class="btn sm ghost">${S ? 'Change' : 'Add a song'}<input type="file" accept="audio/*" data-ch="mt-song" hidden></label>${S ? '<button class="btn sm ghost" data-act="mt-song-rm">Remove</button>' : ''}</div>
        ${S && season ? mtSecHtml(S, m) : S ? `<div class="mt-wave">${wave}</div><div class="mt-sens"><span>Strong beats only</span><input type="range" min="0" max="100" value="${Math.round(m.sens * 100)}" data-ch="mt-sens"><span>Every beat</span></div><small class="muted">The red lines are where the shots change: ${cuts.length - 2} cuts, on the song’s hardest hits first.</small>` : ''}
      </div>
      <div class="mt-two">
        <div class="mt-fld"><label>Season</label><div class="mt-chips">${c.seasons.filter(x => mtRaces(x).some(r => reelKey(x, r, 'R', true))).map(x => chip(x.index === m.si, 'mt-si', x.index, String(x.year))).join('') || chip(true, 'mt-si', s.index, String(s.year))}</div>
          <label>Races</label><div class="mt-chips">${chip(!m.races, 'mt-race', '*', 'Every race')}${withRec.map(r => chip(!!m.races?.includes(r.id), 'mt-race', r.id, `R${activeRounds(s).indexOf(r) + 1} ${r.name}`)).join('')}</div></div>
        <div class="mt-fld"><label>Drivers to focus on</label><div class="mt-chips">${chip(!m.drivers.length, 'mt-drv', '*', 'Everyone')}${ids.map(d => chip(m.drivers.includes(d), 'mt-drv', d, d === PLAYER ? 'You' : lastName(dName(s, d)), teamColor(s, d))).join('')}</div></div>
      </div>
      <div class="mt-fld"><label>Type</label><div class="mt-types">${MT_KINDS.map(([k, l, d]) => `<button class="${m.type === k ? 'on' : ''}" data-act="mt-type" data-v="${k}"><b>${l}</b><small>${d}</small></button>`).join('')}</div></div>
      <div class="mt-two">
        ${S && season ? '' : `<div class="mt-fld"><label>Length</label><div class="seg">${[['song', S ? 'The whole song' : '2 min'], ['60', '1 min'], ['120', '2 min'], ['180', '3 min']].filter((x, k) => k === 0 || !S || +x[0] < S.B.dur).filter((x, k) => S || x[0] !== '120').map(([v, l]) => `<button class="${String(m.len) === v ? 'on' : ''}" data-act="mt-len" data-v="${v}">${l}</button>`).join('')}</div></div>`}
        <div class="mt-fld"><label>Ending</label><div class="seg">${[['champ', done ? 'The champion' : 'The leader'], ['last', 'The last race’s winner']].map(([v, l]) => `<button class="${m.end === v ? 'on' : ''}" data-act="mt-end" data-v="${v}">${l}</button>`).join('')}</div></div>
      </div>
      ${season ? '' : `<div class="mt-fld"><label>Your post</label><input class="no-caps" data-ch="mt-text" maxlength="280" placeholder="Say something with it (or leave it empty)" value="${esc(m.text || '')}"></div>`}
    </div>
    <div class="modal-f mt-foot"><small class="muted">${replayList == null ? 'Looking for the races’ recordings…' : `Uses ${pick.length} race${pick.length === 1 ? '' : 's'} ${recN ? `(${recN} reconstructed: not recorded, simulated to end on the real result)` : 'with a recording'}${all.length > withRec.length ? ` (${all.length - withRec.length} without one ${all.length - withRec.length === 1 ? 'is' : 'are'} left out)` : ''}. It plays through once to be made: about ${reelClk(S && season ? mtSongPlan(S, mtSecCfg(S)).dur : len)}${pick.length > 1 ? ', plus reading each track' : ''}.`}${!r3Can() ? ' Montages are made on the PC with F1 25.' : ''}</small><button class="btn" data-act="mt-make" ${pick.length && r3Can() && (m.type === 'season' || m.type !== 'title' || m.drivers.length >= 2) ? '' : 'disabled'}>${m.type === 'title' && m.drivers.length < 2 ? 'Pick two drivers or more' : 'Make montage'}</button></div>`, 'mt-modal');
}
async function mtSong(file) {
  if (!file) return; try { const ac = new AudioContext(), buf = await ac.decodeAudioData(await file.arrayBuffer()); ac.close(); MT.song = { name: file.name, buf, B: mtBeats(buf) }; } catch (e) { toast('That song couldn’t be read: ' + e.message); } mtDraw();
}
/** Makes it: the moments found, the shots cut to the song, played through into a file, kept, and posted. */
async function mtMake() {
  const m = ui.modal; if (m?.kind !== 'montage' || MT.busy) return; const c = career(), s = c.seasons[m.si], races = mtRaces(s).filter(r => reelKey(s, r, 'R', true) && (!m.races || m.races.includes(r.id))); if (!races.length) return;
  const S = MT.song, season = m.type === 'season', plan = S && season ? mtSongPlan(S, mtSecCfg(S)) : null, len = plan ? plan.dur : S ? (m.len === 'song' ? S.B.dur : Math.min(S.B.dur, +m.len)) : m.len === 'song' ? 120 : +m.len, cuts = plan ? null : mtCuts(S?.B, m.sens, len), done = roundsDone(s) >= activeRounds(s).length;
  if (plan && !plan.secs.season) { toast('The season section needs a piece of the song'); return; } mtHearStop();
  MT.busy = true; MT.stop = false; const id = Date.now().toString(36);
  modal(`<div class="modal-h"><h2>Making your montage</h2><button class="btn sm ghost" data-act="mt-stop">Stop</button></div><div class="modal-b mt-making"><div class="r3 clip" data-r3mode="clip"></div><div class="mt-prog"><i></i></div><small class="muted mt-say">Finding the moments…</small></div>`, 'mt-modal');
  const say = (t, f) => { const e = document.querySelector('.mt-say'); if (e && t != null) e.textContent = t; const b = document.querySelector('.mt-prog i'); if (b && f != null) b.style.width = `${Math.round(f * 100)}%`; };
  let C = null;
  try {
    const pool = await mtPool(s, races, (t, f) => say(t, f * 0.15)); if (MT.stop) return; const wc = season && m.end === 'champ' ? await wcPrep(s, (t) => say(t, 0.15)).catch(e => { console.warn('champion', e); return null; }) : null; if (MT.stop) return;
    const lastRi = Math.max(...races.map(r => activeRounds(s).indexOf(r))), dA = wc ? fightHistory(s, 'driver').decidedAt?.i ?? lastRi : null, decAt = dA != null && races.includes(activeRounds(s)[dA]) ? dA : null; /* (the race that decided it, when it has a recording) */
    const ts = season ? await tsPrep(s, decAt ?? lastRi, pool, { dec: decAt, champ: wc?.id }).catch(e => { console.warn('title fight', e); return null; }) : null; /* (the title section: the contenders' races, the standings after each) */ if (MT.stop) return; let parts, X = null;
    if (plan) { X = mtSecMerge({ ...plan.secs }, { wc }); parts = mtShotsSec(pool, { s, sec: X, beats: plan.beats, sens: m.sens, end: m.end, ts }); if (wc && X.champ) parts.push({ gfx: 'wc', from: 0, to: X.champ[1] - X.champ[0], at: X.champ[0], label: '' }); } /* (by the sections: the champion's screen for the length of its piece) */
    else { const T0 = cuts[cuts.length - 1], cutsS = wc ? [...cuts.filter(t => t < T0 - WC.len - 1.5), T0 - WC.len] : cuts; parts = mtShots(pool, { s, kind: m.type, drivers: m.drivers, cuts: cutsS, end: m.end, ts }); if (wc && parts.length) parts.push({ gfx: 'wc', from: 0, to: WC.len, at: T0 - WC.len, label: '' }); } /* (the champion's screen: the last seconds, kept clear for it) */
    if (!parts.length) { toast('There’s nothing in those races for that montage'); return; }
    const mo = season ? await moPrep(s, pool, parts, plan ? (X.open ? { end: X.open[1], beats: plan.beats } : { none: true }) : null).catch(e => { console.warn('montage graphics', e); return null; }) : null; if (MT.stop) return; /* (the opening over the circuits, the driver banners) */
    const z = parts[parts.length - 1]; clipEnd(); C = R3.clip = { ts, wc, mo, id: 'mt:' + id, reel: 'mt', si: s.index, k: 'R', pairs: [], moves: null, parts, dur: z.at + z.to - z.from, tower: false, view: ui.view, at: 0, playing: false, part: -1, idx: -1, poster: '', was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus } };
    R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; R3.names = false; R3.lines = false; C.want = parts.findIndex(p => p.key); if (C.want < 0) C.want = null; say('Reading the first track…', 0.15); await clipSwap(); r3Mount();
    const song = plan ? Object.assign(thMix(plan.pieces, C.dur).buf, { keepEnd: true }) : S?.buf; /* (by the sections: the pieces one after another, joined as picked) */
    const blob = await clipRecord(C, { song, progress: (f, t) => say(t || (C.want != null || !R3.ready ? `Reading ${s.calendar.find(y => y.id === C.parts[C.want ?? C.part]?.rid)?.name || 'the next track'}…` : `Making it… ${Math.round(f * 100)}%`), 0.15 + f * 0.85) }); /* (drawn race by race: each track is read once) */
    if (!blob || MT.stop) return; await mtPut(id, blob);
    const top = socPosts(c, s)[0], seqTop = (top ? top.seq : 0) + 0.001, ri = Math.max(...races.map(r => activeRounds(s).indexOf(r)));
    (c.montages ||= []).push({ id, si: s.index, ri, seq: seqTop, by: season ? 'f1' : 'me', kind: m.type, dur: C.dur, song: S?.name || '', cuts: plan ? parts.length - 1 : cuts.length - 2, races: m.races, drivers: m.drivers, made: Date.now(),
      text: season ? `${done ? `THE ${s.year} SEASON` : 'THE SEASON SO FAR'} 🍿 ${done ? `${roundsDone(s)} rounds, one champion` : `${roundsDone(s)} rounds in`}: every pass, every scrap, every win, and the fight for the title 🏆 #F1` : (m.text || '').trim() });
    store.save(); ui.modal = null; closeModal(); ui.socProfile = null; render(); toast(season ? 'F1 has posted your season montage' : 'Your montage is posted');
  } catch (e) { console.error(e); toast('The montage couldn’t be made: ' + e.message); }
  finally { MT.busy = false; if (C && R3.clip === C) clipEnd(); if (ui.modal?.kind === 'montage') mtDraw(); }
}
const MT_ACTIONS = {
  'sd-make'(el) { sdMake(+el.dataset.si); },
  'mt-new'() { mtOpen(); }, 'mt-season'() { mtOpen('season'); },
  'mt-si'(el) { Object.assign(ui.modal, { si: +el.dataset.v, races: null, drivers: [] }); mtDraw(); },
  'mt-race'(el) { const m = ui.modal, v = el.dataset.v; if (v === '*') m.races = null; else { const L = new Set(m.races || []); L.has(v) ? L.delete(v) : L.add(v); m.races = L.size ? [...L] : null; } mtDraw(); },
  'mt-drv'(el) { const m = ui.modal, v = el.dataset.v; if (v === '*') m.drivers = []; else m.drivers = m.drivers.includes(v) ? m.drivers.filter(d => d !== v) : [...m.drivers, v]; if (m.type === 'season' && m.drivers.length) m.type = 'title'; mtDraw(); },
  'mt-type'(el) { ui.modal.type = el.dataset.v; mtDraw(); }, 'mt-len'(el) { ui.modal.len = el.dataset.v; mtDraw(); }, 'mt-end'(el) { ui.modal.end = el.dataset.v; mtDraw(); },
  'mt-song-rm'() { mtHearStop(); if (MT.song?.theme) MT.noTheme = true; MT.song = null; mtDraw(); }, 'mt-make'() { mtMake(); },
  'mt-sp-play'(el) { mtHear(el.dataset.p, el); }, 'mt-sp-hear'(el) { mtHear(null, el); },
  'mt-stop'() { MT.stop = true; if (R3.clip?.reel === 'mt') clipEnd(); },
  async 'mt-save'(el) { const b = await mtGet(el.dataset.id).catch(() => null); if (!b) { toast('This video is kept on the PC it was made on'); return; } const m = (career().montages || []).find(x => x.id === el.dataset.id), s = career().seasons[m?.si]; clipDownload(b, `pitwall-${s?.year || ''}-montage-${m?.kind || ''}-${el.dataset.id}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`); },
  'mt-del'(el) { const id = el.dataset.id; confirmBox('Delete this montage?', 'Its post and its video go. This can’t be undone.', 'Delete', () => { const c = career(); c.montages = (c.montages || []).filter(x => x.id !== id); mtDel(id).catch(() => { }); store.save(); render(); }); },
  'hl-at'(el) { reelChapter(el); },
};
const MT_CHANGES = {
  'vid-res'(el) { localStorage.setItem('pw.vidRes', el.value); },
  'mt-song'(el) { mtSong(el.files?.[0]); },
  'mt-sens'(el) { ui.modal.sens = +el.value / 100; mtDraw(); },
  'mt-sp-loops'(el) { const S = MT.song; if (!S) return; mtHearStop(); const m = mtSecCfg(S); m.loops = { ...m.loops, [el.dataset.p]: +el.value }; mtSecSave(S, m); mtDraw(); },
  'mt-sp-tr'(el) { const S = MT.song; if (!S) return; mtHearStop(); const m = mtSecCfg(S); m.tr = { ...(m.tr || {}), [el.dataset.j]: el.value }; mtSecSave(S, m); },
  'mt-text'(el) { ui.modal.text = el.value.slice(0, 280); },
};
/** The Season Montage's sections in Create Montage: the song's loudness, then each section's piece of it (a lane, its ends dragged), how many times it plays, and the joins; under them, the montage they make, its cuts marked. */
function mtSecHtml(S, mo) {
  const m = mtSecCfg(S), P = mtSongPlan(S, m), D = S.B.dur, pc = (t) => (t / D * 100).toFixed(2), head = '<i class="th-head mt-head" hidden></i>', used = MT_SECK.filter(p => P.secs[p]), jn = (j) => m.tr?.[j] || 'cut';
  const sel = (j, opts, label) => `<div class="th-join"><span>${label}</span><select data-ch="mt-sp-tr" data-j="${j}">${Object.entries(opts).map(([v, l]) => `<option value="${v}"${jn(j) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const rows = [sel('begin', TH_BEGIN, 'The song starts')];
  MT_SECK.forEach(p => {
    const [l, col, d] = MT_SECS[p], r = m.sec[p], n = p === 'season' ? Math.max(1, m.loops?.[p] ?? 1) : m.loops?.[p] ?? 1, on = n > 0, i = used.indexOf(p);
    if (on && i > 0) rows.push(sel(`${used[i - 1]}>${p}`, TH_JOIN, `Into ${l.toLowerCase()}`));
    rows.push(`<button class="th-play" data-act="mt-sp-play" data-p="${p}" title="Play this piece"${on ? '' : ' disabled'}>▶</button><span class="mt-sec-n"><b style="color:${col}">${l}</b><small>${d}</small></span>
      <div class="th-lane${on ? '' : ' off'}"><div class="th-zone" style="left:${pc(r[0])}%;width:${(pc(r[1]) - pc(r[0]))}%;background:${col}"></div>${on ? [0, 1].map(e => `<div class="th-mk mt-mk${e ? ' end' : ''}" data-p="${p}" data-e="${e}" style="left:${pc(r[e])}%;background:${col}"></div>`).join('') : ''}<span class="th-lab"><span class="th-t">${reelClk(r[0])}–${reelClk(r[1])}</span> <span class="th-max">(${(r[1] - r[0]).toFixed(1)} s)</span></span>${head}</div>
      <select class="mt-loops" data-ch="mt-sp-loops" data-p="${p}">${(p === 'season' ? [1, 2, 3, 4] : [0, 1, 2, 3, 4]).map(v => `<option value="${v}"${v === n ? ' selected' : ''}>${v ? `× ${v}` : 'Off'}</option>`).join('')}</select><span class="mt-sec-len">${on ? reelClk(Math.round((r[1] - r[0]) * n)) : ''}</span>`);
  });
  rows.push(sel('end', TH_END, 'The song ends'));
  // the montage the sections make: each its colour, the cuts in it
  const X = { ...P.secs }, cu = []; for (const p of used) cu.push(...mtSecCuts(P.beats, X[p][0], X[p][1], mo.sens, p === 'podium' ? MO.minShot + 0.4 : MT_GAP).slice(1, -1));
  const tl = `<div class="mt-tl">${used.map(p => `<i style="left:${(X[p][0] / P.dur * 100).toFixed(2)}%;width:${((X[p][1] - X[p][0]) / P.dur * 100).toFixed(2)}%;background:${MT_SECS[p][1]}"></i>`).join('')}${cu.map(t => `<b style="left:${(t / P.dur * 100).toFixed(2)}%"></b>`).join('')}<i class="th-head mt-thead" hidden></i></div>`;
  return `<div class="mt-secs"><div class="mt-secs-h"><span class="muted">Each section plays its own piece of the song, as many times as picked: drag a piece's ends. The shots change on the beats in it.</span><button class="btn sm ghost" data-act="mt-sp-hear">▶ Hear the montage’s music</button></div>
    <div class="th-grid mt-grid"><span></span><span></span><div class="th-wave">${S.B.wave.map((v, i) => i % 2 ? '' : `<i style="left:${(i / 6).toFixed(2)}%;height:${Math.max(2, v * 100).toFixed(0)}%"></i>`).join('')}${head}</div><span></span><span></span>${rows.join('')}</div>
    <label class="mt-tl-l">The montage: ${reelClk(P.dur)}, ${cu.length} cuts</label>${tl}
    <div class="mt-sens"><span>Strong beats only</span><input type="range" min="0" max="100" value="${Math.round(mo.sens * 100)}" data-ch="mt-sens"><span>Every beat</span></div></div>`;
}
function mtHearStop() { const h = MT.hear; MT.hear = null; if (!h) return; try { h.src.stop(); h.ac.close(); } catch { } document.querySelectorAll('.mt-head, .mt-thead').forEach(e => e.hidden = true); document.querySelectorAll('[data-act="mt-sp-play"].on, [data-act="mt-sp-hear"].on').forEach(e => e.classList.remove('on')); }
/** Plays a section's piece once (p), or the montage's whole music (null); again: stops. The stripe shows where in the song it is (and in the montage). */
function mtHear(p, el) {
  const S = MT.song, was = MT.hear?.p === (p || '*'); mtHearStop(); if (!S || was) return;
  const m = mtSecCfg(S), P = mtSongPlan(S, m), r = p ? m.sec[p] : null, buf = p ? S.buf : thMix(P.pieces, P.dur).buf, ac = new AudioContext(), g = ac.createGain(), src = ac.createBufferSource(); g.gain.value = sndSongGain(buf) * thVol(); src.buffer = buf; src.connect(g).connect(ac.destination);
  const t0 = ac.currentTime + 0.05, len = p ? r[1] - r[0] : P.dur; if (p) src.start(t0, r[0], len); else src.start(t0); const h = MT.hear = { p: p || '*', ac, src }; el?.classList.add('on'); src.onended = () => { if (MT.hear === h) mtHearStop(); };
  const tick = () => { if (MT.hear !== h) return; if (ui.modal?.kind !== 'montage' || MT.busy) { mtHearStop(); return; } const u = Math.max(0, ac.currentTime - t0), q = p ? { s: r[0] + u } : thPos(P.pieces, u);
    for (const e of document.querySelectorAll('.mt-head')) { e.hidden = !q; if (q) e.style.left = (q.s / S.B.dur * 100).toFixed(3) + '%'; } for (const e of document.querySelectorAll('.mt-thead')) { e.hidden = !!p; e.style.left = (u / P.dur * 100).toFixed(3) + '%'; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
/* dragging a section's piece: along the song, a second long at least, onto a beat when one is near */
document.addEventListener('pointerdown', (e) => {
  const mk = e.target.closest?.('.mt-mk'), S = MT.song; if (!mk || !S) return; e.preventDefault(); mtHearStop();
  const m = mtSecCfg(S), p = mk.dataset.p, j = +mk.dataset.e, r = m.sec[p].slice(), D = S.B.dur, lane = mk.parentElement, R = lane.getBoundingClientRect(), z = lane.querySelector('.th-zone'), tt = lane.querySelector('.th-t'), mx = lane.querySelector('.th-max'); let t = r[j];
  const lo = j ? r[0] + 1 : 0, hi = j ? D : r[1] - 1, snap = (v) => { const b = S.B.peaks.reduce((x, y) => Math.abs(y.t - v) < Math.abs(x.t - v) ? y : x, { t: -1e9 }); return Math.abs(b.t - v) < 6 / R.width * D ? b.t : v; };
  const move = (ev) => { t = Math.max(lo, Math.min(hi, snap((ev.clientX - R.left) / R.width * D))); const q = j ? [r[0], t] : [t, r[1]], pc = (v) => v / D * 100; mk.style.left = pc(t).toFixed(2) + '%'; z.style.left = pc(q[0]).toFixed(2) + '%'; z.style.width = (pc(q[1]) - pc(q[0])).toFixed(2) + '%'; tt.textContent = `${reelClk(q[0])}–${reelClk(q[1])}`; if (mx) mx.textContent = `(${(q[1] - q[0]).toFixed(1)} s)`; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); r[j] = +t.toFixed(2); m.sec = { ...m.sec, [p]: r }; mtSecSave(S, m); mtDraw(); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
