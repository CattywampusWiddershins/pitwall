/* Pitwall — True Broadcast Mode (dev mode). Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  A race replay played the way television shows it. The viewer can only play, pause, go back and turn it off; the rest
  is the director's:
  - the pictures: the leading pack through the first half of lap 1, then the action (passes, battles, contact,
    undercuts, retirements, as the highlights find them, the biggest first), never a shot shorter than four seconds, the
    leader or the closest fight in between. A big pass the pictures missed comes again straight after, as a REPLAY
    (with the wipe either side), and the race picks up where it was.
  - the tower: the whole field as always, cycling its modes by itself (mostly the interval, sometimes the gap to the
    leader, now and then the last lap, the fastest lap, tyres or stops), the minibox in it.
  - the graphics, at the top centre one at a time: Race Control (DRS or overtake mode enabled; incidents NOTED, then
    UNDER INVESTIGATION and the decision, see tbPens), the fastest lap and retirements. Along the bottom: a battle, an
    undercut, a pit stop. The championship when the title picture moves (in a decider, now and then and on the last lap).
  Everything but the replays is worked out from the race once, so going back plays it the same way again.
*/
const TB = { on: false, plan: null, rp: null, rpl: null, done: new Set(), mode: null, wipeAt: 0 };
const TBX = { minShot: 4, pre: 8, rcLen: 5.5, flLen: 5, outLen: 5, lowLen: 6.5, champLen: 10, invAfter: 30 };
const tbUp = (i) => { const id = RP.idOf(i); return id ? r3Up(id) : '?'; };
const tbFirst = (i) => { const n = dName(RP.s, RP.idOf(i)) || ''; return n.split(' ').slice(0, -1).join(' ') || n; };
const tbCol = (i) => R3.src?.cars?.find(c => c.i === i)?.col || teamColor(RP.s, RP.idOf(i));
const tbOk = () => TB.on && DEV_MODE && RP && !RP.pred && !R3.clip && R3.src && !R3.src.laps && !RP.data.meta.lapByLap;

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
function tbPlan() {
  if (TB.plan?.rp === RP) return TB.plan; const rp = RP, smp = rp.data.samples, dur = rp.dur, M = reelMoments(rp), P = { rp, shots: [], top: [], low: [], champ: [], replays: [], tower: [] }; TB.plan = P; TB.done = new Set();
  const lapAt = (t) => Math.max(1, ...smp[smpIdx(smp, Math.max(0, t))].f.map(x => x[1] === 1 ? x[2] : 0)), n = rp.data.meta.totalLaps || lapAt(dur), lapLen = dur / Math.max(1, n);
  const lapStart = (L) => smp.find(S => S.f.some(x => x[1] === 1 && x[2] >= L))?.t;
  // the pictures: second by second, the best moment on (a shot keeps four seconds at least); between them the leader, or the closest fight
  const start = M.start || 0, half1 = (lapStart(2) ?? start + lapLen) * 0.5 + start * 0.5; let cur = null;
  const fight = (t) => { const S = smp[smpIdx(smp, t)]; if (S.sc) return null; const by = S.f.filter(x => x[1] > 0 && x[7] === 2 && !x[6]).sort((a, b) => a[1] - b[1]); for (let j = 1; j < Math.min(by.length, 12); j++) if (by[j][5] > 0 && by[j][5] < 1000 && by[j][1] === by[j - 1][1] + 1) return by[j][0]; return null; };
  const lead = (t, k = 1) => smp[smpIdx(smp, t)].f.find(x => x[1] === k)?.[0];
  for (let t = 0; t < dur; t += 1) {
    const m = M.list.filter(x => t >= x.from - 1 && t < x.to).sort((a, b) => b.score - a.score)[0]; let want;
    if (t < half1) want = { i: lead(t, 2) ?? lead(t), why: 'start' }; else if (m) { const sq = m.seq?.find(q => t >= q.from && t < q.to); want = { i: sq ? sq.i : m.i, why: m.kind, m }; } else { const f = cur && cur.why === 'fight' && t - cur.from < 30 ? cur.i : fight(t); want = f != null ? { i: f, why: 'fight' } : { i: lead(t), why: 'lead' }; }
    if (want.i == null) continue; if (cur && cur.i === want.i) { cur.to = t + 1; if (want.m) cur.m ||= want.m; continue; }
    if (cur && t - cur.from < TBX.minShot && !(want.m && !cur.m && want.m.score > 60)) { cur.to = t + 1; continue; }
    cur = { from: t, to: t + 1, i: want.i, why: want.why, m: want.m || null }; P.shots.push(cur);
  }
  // REPLAYs: a big pass the pictures didn't have, again a few seconds after it
  for (const m of M.list) if ((m.kind === 'pass' || m.kind === 'contact') && m.score >= 70 && !P.shots.some(s => s.i === m.i && s.from <= m.t && s.to >= m.t - 1)) { const at = m.t + 5; if (!P.replays.some(r => Math.abs(r.at - at) < 40)) P.replays.push({ at, from: m.t - 7, to: m.t + 3, i: m.i, key: `r${Math.round(m.t)}` }); }
  // the top centre: Race Control, the fastest lap, retirements (one at a time: whoever's later waits)
  const top = []; const rc = (t, l1, l2, st, cls = '', pri = 2) => top.push({ t, len: TBX.rcLen, kind: 'rc', l1, l2, st, cls, pri });
  const new26 = (R3.src?.cars || []).some(c => c.year >= 2026), drs = new26 ? 'OVERTAKE MODE ENABLED' : 'DRS ENABLED';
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
  // along the bottom: the battle a shot is about, an undercut as it plays out, the pit stop of the car in view
  const low = [];
  for (const s of P.shots) if ((s.why === 'battle' || s.why === 'fight') && s.to - s.from >= 8) { const x = smp[smpIdx(smp, s.from + 2)].f.find(y => y[0] === s.i); const ah = x && smp[smpIdx(smp, s.from + 2)].f.find(y => y[1] === x[1] - 1); if (ah && x[5] > 0 && x[5] < 1500) low.push({ t: s.from + 2, len: TBX.lowLen, kind: 'bat', a: ah[0], b: s.i }); }
  for (const m of M.list) if (m.kind === 'undercut' && m.seq?.[1]) low.push({ t: m.seq[1].to - 2, len: TBX.lowLen, kind: 'uc', a: m.ids[0], b: m.ids[1], made: /undercuts/.test(m.label) });
  const pitOut = {}; for (let k = 1; k < smp.length; k++) for (const x of smp[k].f) { const p = smp[k - 1].f.find(y => y[0] === x[0]); if (!p) continue; if (x[6] && !p[6]) pitOut[x[0]] = smp[k].t; if (!x[6] && p[6] && pitOut[x[0]] != null && x[7] === 2) { const s = P.shots.find(q => q.i === x[0] && q.from <= smp[k].t && q.to > smp[k].t); if (s) low.push({ t: smp[k].t + 1, len: TBX.lowLen, kind: 'pit', i: x[0], lane: smp[k].t - pitOut[x[0]], c: x[9], pos: x[1] }); } }
  low.sort((a, b) => a.t - b.t); free = 0; const pairAt = {}; for (const g of low) { const pk = g.kind === 'bat' ? [g.a, g.b].sort().join('|') : null; if (g.t < free || pk && g.t - (pairAt[pk] ?? -999) < 240) g.skip = true; else { free = g.t + g.len + (g.kind === 'bat' ? 45 : 6); if (pk) pairAt[pk] = g.t; } } /* (a battle at most every 50 s, the same two every four minutes) */ P.low = low.filter(g => !g.skip);
  // the championship: when a pass changes the title picture (in a decider, every eight laps or so and on the last lap too)
  let dec = false; try { dec = !!liveStandings(career(), rp.s, rp.r, { key: rp.k === 'SPR' ? 'SPR' : 'R', field: [] }, rp.idOf).canDecide; } catch { /* none */ }
  const ch = []; for (const e of r3Moves()) if (e.why === 'title') ch.push(e.t + 3); if (dec) { for (let L = 8; L < n; L += 8) { const t = lapStart(L); if (t != null) ch.push(t + 20); } const t = lapStart(n); if (t != null) ch.push(t + 15); }
  for (const t of ch.sort((a, b) => a - b)) if (!P.champ.some(([a]) => Math.abs(a - t) < 40)) P.champ.push([t, t + TBX.champLen]);
  // the tower's modes: mostly the interval; the gap to the leader for a while; now and then something else
  const R = seeded(`tb${rp.data.meta.key}`), other = ['last', 'best', 'age', 'stops']; for (let t = 0; t < dur;) { const u = R(), mode = u < 0.56 ? 'int' : u < 0.8 ? 'gap' : other[Math.floor(R() * other.length)], len = mode === 'int' ? 40 + R() * 40 : mode === 'gap' ? 25 + R() * 25 : 12 + R() * 6; P.tower.push([t, mode]); t += len; }
  return P;
}
const tbAt = (L, T) => L.find(g => T >= g.t && T < g.t + g.len) || null;

/* ---- each frame (from the tower's tick) ---- */
function tbTick() {
  const el = R3.el; if (!el) return; el.classList.toggle('tb-on', tbOk()); if (!tbOk()) { el.querySelector('.tb')?.replaceChildren(); return; }
  const P = tbPlan(), T = RP.T; if (R3.cam.view !== 'cast') { R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; }
  // a REPLAY due: back to its start, the race held where it was
  if (!TB.rpl && RP.playing) { const r = P.replays.find(x => T >= x.at && T < x.at + 3 && !TB.done.has(x.key)); if (r) { TB.done.add(r.key); TB.rpl = { ...r, back: T, live: false }; tbJump(r.from, () => { if (TB.rpl) TB.rpl.live = true; }); return; } }
  if (TB.rpl?.live && (T >= TB.rpl.to || T < TB.rpl.from - 2)) { const b = TB.rpl.back, on = T >= TB.rpl.from - 2; TB.rpl.live = false; tbJump(on ? b : null, () => { TB.rpl = null; }); return; }
  if (!TB.rpl) for (const r of P.replays) if (T < r.at - 2) TB.done.delete(r.key); // (gone back before it: it comes again)
  const i = TB.rpl ? TB.rpl.i : (P.shots.find(s => T >= s.from && T < s.to) || P.shots[P.shots.length - 1])?.i; if (i != null && R3.focus !== i) { R3.focus = i; R3.headSet = false; R3.dirty = true; }
  let md = 'int'; for (const [t, m] of P.tower) if (t <= T) md = m; else break; const k = R3_TOWER.findIndex(x => x[0] === md); if (k >= 0 && TV.mode !== k) TV.mode = k;
  tbDraw(el, P, T);
}
/** The wipe across, and the jump made while it covers the picture. */
function tbJump(t, then) { tbWipe(); setTimeout(() => { if (t != null && RP) { RP.T = t; R3.src?.seek(t); } then?.(); }, 380); }
function tbWipe() { const el = R3.el?.querySelector('.tb-wipe'); if (!el) return; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); TB.wipeAt = performance.now(); }
/** What the TV overlay shows: { tower, speed, champ, mini, times } (replaces the viewer's own picks while it's on). */
function tbTvOn() { const P = TB.plan, T = RP?.T ?? 0; return { tower: !TB.rpl, speed: false, champ: !TB.rpl && !!P?.champ.some(([a, b]) => T >= a && T < b), mini: !TB.rpl, times: false }; }

function tbDraw(el, P, T) {
  let box = el.querySelector('.tb'); if (!box) { box = document.createElement('div'); box.className = 'tb'; el.querySelector('.r3-gap')?.before(box); }
  if (!box.firstChild) box.innerHTML = '<div class="tb-top"></div><div class="tb-low"></div><div class="tb-rpl">REPLAY</div><div class="tb-wipe"><i></i><span class="lb-mark"></span></div>';
  box.querySelector('.tb-rpl').classList.toggle('on', !!TB.rpl);
  const put = (slot, g, html) => { const e = box.querySelector(slot), key = g ? g.kind + g.t : ''; if (e.dataset.k === key) return; e.dataset.k = key; e.classList.remove('on'); if (!g) return; e.innerHTML = html; void e.offsetWidth; e.classList.add('on'); };
  const g = TB.rpl ? null : tbAt(P.top, T); put('.tb-top', g, g && tbTopHtml(g));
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
  if (g.kind === 'bat') {
    const a = row(g.a), b = row(g.b); if (!a || !b) return ''; const gap = (b[5] || 0) / 1000, lapLen = RP.dur / Math.max(1, RP.data.meta.totalLaps || 50), was = (row(g.b, T - lapLen)?.[5] || b[5]) / 1000, d = gap - was;
    const st = d < -0.05 ? '' : d > 0.05 ? ' grow' : ' even', say = gap < 1 ? d > 0.05 ? 'PULLING AWAY' : 'WITHIN A SECOND' : d < -0.05 ? 'STRIKING DISTANCE' : 'OUT OF REACH';
    return `<div class="tb-bf"><div class="tb-hd">BATTLE FOR P${a[1]}</div>${side(g.a, false, `P${a[1]} · ${tyre(a)}`)}<div class="tb-mid${st}"><small>${say}</small><b>${gap.toFixed(1)}s</b><small>${Math.abs(d) < 0.05 ? 'STEADY' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}s A LAP`}</small></div>${side(g.b, true, `P${b[1]} · ${tyre(b)}`)}</div>`;
  }
  if (g.kind === 'uc') { const a = row(g.a), b = row(g.b); if (!a || !b) return ''; const ahead = a[1] < b[1] ? a : b, gap = Math.abs((ahead === a ? b : a)[5] || 0) / 1000; return `<div class="tb-bf tb-uc"><div class="tb-hd">UNDERCUT</div>${side(g.a, false, `P${a[1]} · STOPPED FIRST`)}<div class="tb-mid"><small>${g.made ? 'MADE' : 'COVERED'}</small><b>${esc(tbUp(ahead[0]))} AHEAD</b><small>BY ${gap.toFixed(1)}s</small></div>${side(g.b, true, `P${b[1]} · ${tyre(b)}`)}</div>`; }
  const cp = COMPOUNDS[g.c]; return `<div class="tb-bf tb-pit"><div class="tb-hd">PIT STOP</div>${side(g.i, false, `REJOINS P${g.pos}`)}<div class="tb-mid"><small>PIT LANE</small><b>${g.lane.toFixed(1)}s</b><small>${cp ? `${cp[1].toUpperCase()} FITTED` : ''}</small></div></div>`;
}
/** The button: on, the replay goes to the broadcast camera and its own graphics; off, back to the viewer's picks. */
function tbToggle() { TB.on = !TB.on; TB.rpl = null; if (TB.on) { R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; } R3.el?.querySelector('.tb')?.replaceChildren(); r3Tv(true); R3.dirty = true; }
