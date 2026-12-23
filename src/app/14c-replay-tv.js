/* Pitwall — the 3D replay's broadcast graphics. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ the 3D replay as a broadcast */
/*
  Over the 3D replay, what a broadcast shows: the timing tower (with the flags over it, and what it shows changed with
  its arrows), the speeds of two cars fighting, the championship as it stands, the onboard view's display on the halo,
  and miniboxes: another driver's onboard picture in the tower, around the moments the race was about. Each can be
  turned off with its button.
*/
const R3_TOWER = [['int', 'Interval'], ['gap', 'Gap to leader'], ['last', 'Last lap'], ['best', 'Fastest lap'], ['age', 'Tyre age'], ['stops', 'Pit stops']];
const TV = { mode: 0, at: 0, rows: new Map(), was: {}, T: 0, mini: null, moves: null, hud: null, champAt: null };
const r3TvOn = () => typeof tbOk === 'function' && tbOk() ? tbTvOn() : R3.clip ? { tower: R3.el.clientHeight >= (R3.clip.tower ? 400 : 560), speed: false, champ: false, mini: false, times: false } : ui.r3tv ||= { tower: true, speed: false, champ: false, mini: true, times: true };
const r3TvHtml = () => `<div class="r3-grp r3-tvb">${[['tower', 'Tower', 'The timing tower'], ['speed', 'Speeds', 'The speeds of the driver in view and the one closest to them'], ['times', 'Lap times', 'Both laps’ clocks, with each sector against the other’s as it ends'], ['champ', 'Standings', 'The championship as it stands'], ['mini', 'Miniboxes', 'Other drivers’ big moments, onboard, in the tower']].map(([k, l, t]) => `<button class="r3-b" data-r3="tv" data-v="${k}" title="${t}">${l}</button>`).join('')}</div>
  <div class="tv"><div class="tv-head"></div><div class="tv-body"><div class="tv-in"><div class="tv-mode"><button data-tv="-1" title="Before">‹</button><span></span><button data-tv="1" title="Next">›</button></div><div class="tv-rows"></div></div><i class="tv-bars"></i></div></div>
  <div class="tv-low"><div class="tv-champ"></div><div class="tv-speed"></div></div><div class="tv-times"></div><div class="r3-frames"></div><div class="r3-scp"></div>`;
/** Another race: the tower starts again. */
function r3TvReset() { TV.rows.forEach(e => e.remove()); TV.rows.clear(); TV.was = {}; TV.mini = null; TV.moves = null; TV.champAt = null; TV.motion = null; TV.at = 0; TV.best = {}; }
const r3Up = (id) => lastName(dName(RP.s, id)).toUpperCase();

/* ---- the tower ---- */
/** Everything over the picture, brought up to date (ten times a second at most; now: straight away). */
function r3Tv(now = false) {
  const el = R3.el, S = R3.src; if (!el || !S) return; const t = performance.now(); if (!now && t - TV.at < 100) return; TV.at = t; if (TB.on) try { tbTick(); } catch (e) { console.warn('broadcast', e); } const on = r3TvOn(); on.times ??= true; r3ScaleCss(); const race = !S.laps && !!RP, q = (x) => el.querySelector(x);
  el.querySelectorAll('[data-r3="tv"]').forEach(b => { b.classList.toggle('on', !!on[b.dataset.v]); b.hidden = race ? b.dataset.v === 'times' : b.dataset.v !== 'speed' && b.dataset.v !== 'times'; });
  const tw = q('.tv'); tw.style.display = race && on.tower && R3.world ? '' : 'none'; el.classList.toggle('has-tv', tw.style.display === ''); if (tw.style.display) TV.gone = true; /* (hidden: Broadcast mode opens it again as it comes back) */
  if (!tw.dataset.up) { tw.dataset.up = 1; tw.addEventListener('click', (e) => { const b = e.target.closest('[data-tv]'); if (b) { TV.mode = (TV.mode + +b.dataset.tv + R3_TOWER.length) % R3_TOWER.length; r3Tv(true); return; } const r = e.target.closest('.tv-row'); if (r) r3Focus(+r.dataset.i); }); tw.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = e.target.closest('.tv-row'); if (r) r3Hide(+r.dataset.i); }); }
  if (race && on.tower) try { r3Tower(S, tw); } catch (e) { console.warn('tower', e); }
  r3Speeds(S, q('.tv-speed'), on.speed && !!R3.world); r3Champ(q('.tv-champ'), race && on.champ && !!R3.world); r3Times(S, q('.tv-times'), !!S.laps && on.times && !!R3.world);
  // two laps: the speeds between the two clocks, or above them where there's no room
  const ks = r3Scale('speed'), kc = r3Scale('times'), up = S.laps && on.times && on.speed && el.clientWidth - 600 * kc - 40 < 770 * ks; const low = 60 + (up ? q('.tv-times').offsetHeight + 8 : 0); q('.tv-low').style.bottom = S.laps ? low + 'px' : ''; TV.gapAt = S.laps ? on.speed ? low + 58 * ks + 8 : 58 : 0;
}
/** The flag out now: ['sc' | 'vsc' | 'red' | 'yellow', its words]. A yellow is the game's own where it was recorded, else the twenty seconds after a car stops. */
function r3Flag(smp) {
  if (smp.y === 2) return ['red', 'Red flag']; if (smp.sc === 1) return ['sc', 'Safety car']; if (smp.sc === 2) return ['vsc', 'Virtual safety car'];
  return smp.y === 1 || smp.y == null && !smp.x && !RP.data.meta.lapByLap && replayMoments().some(e => e.kind === 'dnf' && RP.T >= e.t && RP.T < e.t + 20) ? ['yellow', 'Yellow flag'] : null;
}
/** A car's best lap so far: the quickest valid one it has finished. */
function r3Best(x) { const n = x.nLaps, k = `${x.i}:${n}`; TV.best ||= {}; if (TV.best[k] !== undefined) return TV.best[k]; const L = (RP.data.laps[x.i] || []).slice(0, n).filter(l => l?.[0] > 0 && (l[1] & 1)).map(l => l[0]); return (TV.best[k] = L.length ? Math.min(...L) : null); }
/**
 * Whether a car in the order (x) has taken the chequered flag by T (s): over the line once the winner has. A recording
 * marks every car finished as the winner takes the flag, so each one's own crossing is gone by; where there's no telling, its word.
 */
function r3Home(x, T = RP?.T ?? 0) { if (x?.st !== 3) return false; const H = RP && (RP.homes ??= (typeof tbHome === 'function' && tbHome(RP)) || false); if (!H) return true; const t = H.home.get(x.i); return t != null && t <= T + 0.05; }
function r3Tower(S, tw) {
  const D1 = RP.data, smp = D1.samples[replayIdx(RP.T)], c = career(), s = RP.s, field = (RP.L.field || []).filter(x => x.pos > 0); if (!field.length) return;
  // Broadcast mode (live, or a video of it playing): shut to its head from the start until the leader's into the last third of lap 1, then opened as the globe's boards come in; opened again whenever it comes back (after a replay)
  { const tb = (typeof tbOk === 'function' && tbOk()) || !!R3.clip?.tb, shut = tb && tbTowerShut(), back = !!TV.gone; TV.gone = false; tw.classList.toggle('shut', shut);
    const fu = tb ? tbTowerFold() : null; tw.classList.toggle('closing', fu != null && fu < TBX.foldBody); tw.classList.toggle('folding', fu != null && fu >= TBX.foldBody); /* (a cool-down lap: folded away, the rows first, then the head) */
    if (tb && !shut && fu == null && (TV.shut || back)) { tw.classList.remove('opening'); void tw.offsetWidth; tw.classList.add('opening'); TV.openTo = performance.now() + 1150; clearTimeout(TV.openT); TV.openT = setTimeout(() => tw.classList.remove('opening'), 1150); } TV.shut = shut; }
  const out = (x) => x.st !== 2 && x.st !== 3; const order = field.slice().sort((a, b) => out(a) - out(b) || a.pos - b.pos); const G = raceGaps(field), mode = R3_TOWER[TV.mode][0], n = D1.meta.totalLaps || 0, lead = order[0];
  const flag = r3Flag(smp), lap = Math.max(1, Math.min(n || 99, lead?.lap || 1)); const end = lead?.st === 3;
  const head = `${gfxLogoUrl() ? '<span class="lb-mark" role="img" aria-label="F1"></span>' : '<span class="lb-f1">F1</span>'}<small>FIA Formula 1 World Championship</small><div class="tv-lap">${end ? '<b>FINISH</b>' : `LAP <b>${lap}</b> / ${n || '?'}`}</div>${!flag ? '' : flag[0] === 'yellow' ? '<div class="tv-flag yellow">YELLOW FLAG</div><div class="tv-hazard">TRACK HAZARD</div>' : `<div class="tv-flag ${flag[0]}"><span class="lb-fia">FIA</span>${flag[1].toUpperCase()}</div>`}`;
  const hd = tw.querySelector('.tv-head'); if (hd.dataset.h !== head) { hd.dataset.h = head; hd.innerHTML = head; } const lb = tw.querySelector('.tv-mode span'); if (lb.textContent !== R3_TOWER[TV.mode][1]) lb.textContent = R3_TOWER[TV.mode][1];
  // places just won or lost (only as it plays: after a jump, nobody has "just" done anything)
  const jump = Math.abs(RP.T - TV.T) > Math.max(4, RP.speed); TV.T = RP.T; for (const x of field) { const w = TV.was[x.i]; if (!w || jump) TV.was[x.i] = { pos: x.pos, t: -99, d: 0 }; else if (w.pos !== x.pos) TV.was[x.i] = { pos: x.pos, t: RP.T, d: w.pos - x.pos }; }
  const bests = field.map(x => [x.i, r3Best(x)]).filter(x => x[1]); const fl = bests.length ? bests.reduce((a, b) => b[1] < a[1] ? b : a)[0] : null; const shown = RP.flt && RP.flt.mode !== 'all' ? replayShown(field) : null; const focus = R3.f?.i ?? R3.focus;
  const M = r3MiniNow();
  const value = (x, k) => {
    if (out(x)) return 'Out'; if (x.pit) return 'IN PIT'; const g = G[x.i], p = G[order[k - 1]?.i]; const sec = (ms) => `+${(ms / 1000).toFixed(1)}`;
    if (mode === 'gap') return !k ? 'Leader' : g?.down ? `+${g.down} LAP${g.down > 1 ? 'S' : ''}` : sec(g?.g || 0);
    if (mode === 'int') { if (!k) return 'Interval'; const d = (g?.down || 0) - (p?.down || 0); return d > 0 && !(x.gapF > 0) ? `+${d} LAP${d > 1 ? 'S' : ''}` : sec(x.gapF || Math.max(0, (g?.g || 0) - (p?.g || 0))); }
    if (mode === 'last') return x.last ? fmtLap(x.last) : '–'; if (mode === 'best') { const b = r3Best(x); return b ? fmtLap(b) : '–'; }
    return mode === 'age' ? x.age == null ? '–' : `${x.age} ${x.age === 1 ? 'lap' : 'laps'}` : String(x.stops || 0);
  };
  const kt = r3Scale('tower'), H = R3.el.clientHeight; tw.style.width = `${Math.round(Math.max(R3.el.clientWidth < 1000 ? 178 : 208, Math.min(270, H * 0.29)))}px`; const box = tw.querySelector('.tv-rows'), room = (H - 124) / kt - hd.offsetHeight - 26, w = tw.clientWidth, km = r3Scale('mini'), camMax = Math.max(84, room - (km > 1 ? 13 : 15) * order.length), mw0 = Math.max(w * 1.5, Math.min(H * 0.36, R3.el.clientWidth * 0.16)), camH = M ? Math.round(Math.max(km < 1 ? 50 : 84, Math.min(mw0 * km * 0.5625, camMax))) : 0, mw = Math.round(M ? Math.min(mw0 * km, Math.max(w, camH / 0.42)) : mw0 * km); TV.miniMax = Math.max(1, camMax / 0.5 / mw0); TV.miniW = mw0;  tw.style.setProperty('--mw', mw + 'px'); const rh = Math.max(13, Math.floor((room - camH) / order.length)); tw.style.setProperty('--rh', rh + 'px'); tw.style.setProperty('--cam', camH + 'px');
  let y = 0; const had = new Set();
  order.forEach((x, k) => {
    const id = RP.idOf(x.i), car = S.cars.find(q => q.i === x.i), o = out(x), w1 = TV.was[x.i], mv = w1 && !o && RP.T - w1.t < 5 ? w1.d : 0, cp = COMPOUNDS[x.c], mini = M?.i === x.i; had.add(x.i);
    let row = TV.rows.get(x.i); if (!row) { row = document.createElement('div'); row.className = 'tv-row'; row.dataset.i = x.i; row.title = 'Click: go to this car. Right click: hide it or show it'; box.appendChild(row); TV.rows.set(x.i, row); }
    const html = `<div class="tv-line"><span class="tv-p ${!k && !o ? 'lead' : ''} ${mv > 0 ? 'up' : mv < 0 ? 'dn' : ''}">${o ? '' : mv > 0 ? '▲' : mv < 0 ? '▼' : k + 1}</span><span class="tv-logo">${car?.tm ? teamLogo(c, car.tm, Math.round(Math.max(Math.min(18, rh - 3), Math.min(21, rh * 0.6)))) : ''}</span><b class="tv-n">${esc(mini && id ? r3Up(id) : car?.abbr || '?')}</b><span class="tv-v ${x.pit && !o ? 'pit' : ''}">${value(x, k)}</span><span class="tv-t" style="color:${o || !cp ? 'transparent' : R3_TYRE[x.c] || cp[2]}">${cp?.[0] || '–'}</span></div>${mini ? '<div class="tv-cam"></div>' : ''}${r3Home(x) ? '<i class="tv-chq" title="Finished"></i>' : ''}${!o && tbPenMark(x.i) ? `<i class="tv-no ${tbPenMark(x.i)}" title="${tbPenMark(x.i) === 'inv' ? 'Under investigation' : 'A penalty to serve'}">!</i>` : x.i === fl && !o ? '<i class="tv-fl" title="The fastest lap"><svg viewBox="0 0 16 16"><circle cx="8" cy="9.2" r="4.9"/><path d="M8 9.2V6.4M6.6 1.8h2.8M8 1.8v2.3"/></svg></i>' : ''}`;
    if (row._h !== html) { row._h = html; row.innerHTML = html; } row.className = `tv-row${o ? ' out' : ''}${x.i === focus ? ' on' : ''}${mini ? ' mini' : ''}${shown && !shown.has(x.i) ? ' off' : ''}`; row.style.setProperty('--c', car?.col || '#888'); row.style.setProperty('--ink', contrastInk(car?.col || '#888888')); const to = `translateY(${y}px)`; if (row.style.transform !== to) { row.style.transform = to; TV.sliding = performance.now() + 500; R3.dirty = true; } // (a minibox's picture goes along with its row)
     y += rh + (mini ? camH : 0);
  });
  for (const [i, e] of TV.rows) if (!had.has(i)) { e.remove(); TV.rows.delete(i); } box.style.height = y + 'px';
}

/* ---- what a driver is doing ---- */
/** A car's controls at a moment as they were recorded: { spd (km/h), gear, rpm, thr, brk (%), steer (-1 left to 1 right), drs, allowed, ers (%), mode, flow (the battery: % a second, + filling) } or null. */
function r3Drive(smp, i, T) {
  const k = smpIdx(smp, T), A = smp[k], B = smp[k + 1] || A, a = A.x?.[i], b = B.x?.[i] || a; if (!a) return null; const u = B === A ? 0 : Math.max(0, Math.min(1, (T - A.t) / (B.t - A.t))), m = (j) => a[j] + (b[j] - a[j]) * u;
  return { ...(r3Fast(smp, k, i, u) || { spd: m(0), gear: a[1], rpm: m(2) * 100, thr: m(3), brk: m(4), steer: m(5) / 100, drs: !!a[6], aero: (u < 0.5 ? a : b)[10] ?? null, ot: a[11] ?? null, mode: a[9] }), allowed: !!a[7], ers: a[8] < 0 ? null : m(8), flow: a[8] < 0 ? null : b[8] - a[8] };
}
/** The controls at a moment from what's kept five times a second (telemetry.js, packQuick): r3Drive's fields over the second-by-second ones, or null. */
const r3Quick = (q, f, i, j) => { const c = q.v[f].charCodeAt(i * q.k.length + j); return (c > 92 ? c - 1 : c) - 35; };
function r3Fast(smp, k, i, u) {
  const A = smp[k], B = smp[k + 1]; if (!B?.q && !A.q || A.mk == null) return null; const K = B && B.mk > A.mk ? A.mk + (B.mk - A.mk) * u : A.mk; let a = null, b = null;
  for (const S of [A, B, smp[k + 2]]) if (S?.q) for (let j = 0; j < S.q.k.length; j++) { const at = S.q.k[j]; if (at <= K && (!a || at > a.at)) a = { q: S.q, j, at }; if (at > K && (!b || at < b.at)) b = { q: S.q, j, at }; }
  if (!a || K - a.at > 1500) a = b && b.at - K < 1500 ? b : null; if (!a) return null; if (!b || b.at - a.at > 1500) b = a; const w = b.at > a.at ? (K - a.at) / (b.at - a.at) : 0, v = (f) => r3Quick(a.q, f, i, a.j), m = (f) => v(f) + (r3Quick(b.q, f, i, b.j) - v(f)) * w; const c = w < 0.5 ? a : b, near = (f) => r3Quick(c.q, f, i, c.j), aero = near(6), ot = near(7); // (what's on or off: as it was at the nearest moment)
  return { spd: m(0), gear: near(1) - 1, rpm: m(2) * 100, thr: m(3), brk: m(4), steer: (m(5) - 100) / 100, aero: aero === 3 ? null : aero, drs: aero === 1, ot: ot === 3 ? null : ot, mode: near(8) - 1, shift: [v(1) - 1, r3Quick(b.q, 1, i, b.j) - 1, w] }; // (shift: the gears at the moments either side, and how far it is from one to the other)
}
/** Everything one car's recording says of its gears: [gear, revs, speed, throttle] at each moment, in order. */
function r3Moments(smp, i) { const out = []; for (const S of smp) if (S.q) for (let j = 0; j < S.q.k.length; j++) { const v = (f) => r3Quick(S.q, f, i, j); if (v(2) > 0) out.push([v(1) - 1, v(2) * 100, v(0), v(3)]); } return out; }
/**
 * What a driver is doing now: what was recorded, and only that. An older race has nothing but each car's distance, once a
 * second: its speed over the second or two around now, and null for the rest (the display shows a dash).
 */
function r3Doing(i) {
  const S = R3.src, W = R3.world, t = S.time(); const own = S.drive?.(i, t); if (own && own.gear != null) return own;
  const none = { gear: null, rpm: null, ers: null, flow: null, aero: null, drs: null, ot: null }; if (own?.spd != null) return { ...none, ...own, gear: null };
  const H = 1.25; let M = TV.motion; if (!M || M.t !== t || M.key !== S.key) { const at = (x) => S.poses(W, Math.max(0, Math.min(S.end ?? S.dur, x))); M = TV.motion = { t, key: S.key, L: [-2, -1, 0, 1, 2].map(q => at(t + q * H / 2)) }; }
  const P = M.L.map(x => x.get(i)).filter(Boolean); if (P.length < 2) return null; let d = 0; for (let q = 1; q < P.length; q++) d += Math.hypot(P[q].x - P[q - 1].x, P[q].z - P[q - 1].z);
  return { ...none, spd: Math.min(370, d / (H / 2 * (P.length - 1)) * 3.6), thr: null, brk: null };
}

/**
 * Which of a car's wings are open: { front, rear, known }. A 2026 car's straight mode, full or partial (the front alone); DRS
 * on an older one. As the game said where that was recorded, else worked out (r3WingGuess).
 */
function r3Aero(i) {
  const S = R3.src, t = S.time(), d = S.drive?.(i, t), new26 = S.cars.find(c => c.i === i)?.year >= 2026; if (new26 ? d?.aero == null || d.ot == null : d?.aero == null && d?.drs == null) {
    const on = (q) => S.drive?.(i, Math.max(0, t + q))?.thr > 90; return r3WingGuess(S.when?.(i, t), d?.thr <= 90 && on(-0.4) && on(0.4) ? { ...d, thr: 100 } : d, new26); // (a lift for a gear change doesn’t close them)
  }
  return d.aero != null ? { front: new26 && d.aero > 0, rear: d.aero === 1, known: true } : { front: false, rear: !!d.drs, known: true };
}
/**
 * The wings where they weren't recorded: open with over 90% throttle in one of the track's zones (from the game's own files).
 * In the rain a 2026 car has partial straight mode, in fewer zones, and nobody has DRS. In a race DRS also takes being within
 * a second of the car ahead at the zone's detection point, from lap 2 on. A recording without the pedals: at racing speed and no
 * safety car (its distances, once a second, are too rough to see the braking, and the zones end about there). w: the moment, as a recording's { smp, i, T }, or { u (how far round the lap), free (DRS for all) }.
 */
function r3WingGuess(w, d, new26) {
  const no = { front: false, rear: false, known: false }, shut = { ...no, known: true }, Z = R3.world?.wings; if (!w || !Z || !(Z.x.length + Z.drs.length)) return no; let { u } = w, thr = d?.thr, wet = false, me = null, k = 0;
  if (w.smp) {
    const { smp, i } = w, len = R3.world.length; k = smpIdx(smp, w.T); const at = (j) => smp[j]?.f.find(x => x[0] === i), A = at(k), B = at(k + 1); if (!A) return no; if (A[6] || A[7] !== 2) return shut; const gone = (a, b) => b[3] - a[3] + (b[2] - a[2]) * len, p = B ? Math.max(0, Math.min(1, (w.T - smp[k].t) / (smp[k + 1].t - smp[k].t || 1))) : 0;
    me = A; u = (A[3] + (B ? gone(A, B) * p : 0)) / len; wet = r3Rain(smp, k);
    if (thr == null) { const a = at(Math.max(0, k - 1)), j = [k + 2, k + 1, k].find(q => at(q)), v = a && j > k - 1 ? gone(a, at(j)) / (smp[j].t - smp[Math.max(0, k - 1)].t || 1) : 0; thr = v > 33 && !smp[k].sc ? 100 : 0; }
  }
  if (!isFinite(u)) return no; u = (u % 1 + 1) % 1; const inside = (L) => L.find(([a, b]) => a <= b ? u >= a && u <= b : u >= a || u <= b);
  if (me && me[2] <= 1 && r3OffGrid(w.smp, w.i, new26 ? (wet ? Z.xp : Z.x) : Z.drs, u, R3.world.length, me[3])) return shut;
  if (new26) { const on = thr > 90 && !!inside(wet ? Z.xp : Z.x); return { front: on, rear: on && !wet, known: true }; }
  const z = inside(Z.drs); if (!me && !w.free) return no; if (!z || !(thr > 90) || wet) return shut; if (w.free) return { ...shut, rear: true };
  return { ...shut, rear: r3Close(w.smp, k, w.i, r3Det(Z, z[0]), 2) };
}
/** Whether a car on lap 1 is still in the straight mode zone it started in: its grid box is in it, or just behind it (no wings open off the grid). */
function r3OffGrid(smp, i, L, u, len, d) {
  const f = smp[0]?.f.find(x => x[0] === i); if (!f || f[2] > 1 || smp[0].t > 30 || d - f[3] > len / 2) return false; const g = ((f[3] / len) % 1 + 1) % 1;
  const z = L.find(([a, b]) => a <= b ? u >= a && u <= b : u >= a || u <= b); if (!z) return false; const [a, b] = z;
  return (a <= b ? g >= a && g <= b : g >= a || g <= b) || (a - g + 1) % 1 < 0.06;
}
/** The last DRS detection point before a place on the lap. */
const r3Det = (Z, u) => Z.det.reduce((m, d) => m == null || (u - d + 1) % 1 < (u - m + 1) % 1 ? d : m, null);
/** Whether it was raining at a moment of a recording (the weather is kept when it changes). */
function r3Rain(smp, k) { let R = r3Rain.by?.smp === smp ? r3Rain.by : null; if (!R) { R = r3Rain.by = { smp, L: [] }; smp.forEach((S, j) => { if ('w' in S) R.L.push([j, S.w?.now >= 3]); }); } let on = false; for (const [j, r] of R.L) { if (j > k) break; on = r; } return on; }
/** Whether a car was within a second of the one ahead where it last passed a point of the lap (D, its share of it), on this lap or the one before it, no earlier than lap `from`. */
function r3Close(smp, k, i, D, from = 0) {
  if (D == null) return false; const M = r3Close.m?.smp === smp ? r3Close.m : (r3Close.m = { smp, by: new Map() }), id = `${i}:${D}`, was = M.by.get(id); if (was?.k === k) return was.on; const at = (j) => smp[j].f.find(x => x[0] === i), D1 = R3.world.length * D; let on = false;
  for (let j = k; j > 0 && j > k - 240; j--) { const b = at(j), a = at(j - 1); if (!a || !b) break; if (a[3] < D1 && (b[3] >= D1 || b[2] > a[2])) { on = a[2] >= from && b[5] > 0 && b[5] < 1000 && b[1] > 1 && !b[6] && !smp[j].sc; break; } }
  M.by.set(id, { k, on }); return on;
}
/** Whether a car has Overtake (or DRS) to use: decided where it last passed the detection point. The game's own answer where it was recorded. */
function r3Detected(i, new26) {
  const smp = RP.data.samples, k = replayIdx(RP.T), own = smp[k].x?.[i]; if (own?.[7] || own?.[11] > 0) return true; if (own?.[11] === 0) return false; const Z = R3.world?.wings, me = smp[k].f.find(x => x[0] === i); if (!R3.world || !me) return false;
  return new26 ? r3Close(smp, k, i, Z?.ot ?? 0.95) : !r3Rain(smp, k) && r3Close(smp, k, i, Z?.det.length ? r3Det(Z, me[3] / R3.world.length) : 0.95, 2);
}

/* ---- two cars' speeds ---- */
/** Who to compare the driver in view with: the car ahead when both neighbours are within a second, else the closer one. */
function r3Rival(S, i) {
  if (S.laps) return i === 0 ? 1 : 0; const run = (RP.L.field || []).filter(x => x.pos > 0 && x.st === 2).sort((a, b) => a.pos - b.pos), k = run.findIndex(x => x.i === i); if (k < 0) return null; const G = raceGaps(RP.L.field), g = (x) => G[x.i]?.g ?? 0; const a = run[k - 1], b = run[k + 1]; if (!a || !b) return (a || b)?.i ?? null;
  const da = g(run[k]) - g(a), db = g(b) - g(run[k]); return da < 1000 && db < 1000 || da <= db ? a.i : b.i;
}
function r3Speeds(S, el, on) {
  const me = on ? R3.f?.i ?? null : null, o = me == null ? null : r3Rival(S, me); if (o == null) { if (el.innerHTML) el.innerHTML = ''; el._k = ''; return; }
  const pos = (i) => S.laps ? i + 1 : (RP.L.field || []).find(x => x.i === i)?.pos || 0; const L = [me, o].sort((a, b) => pos(a) - pos(b)); const key = S.key + L.map(i => `${i}:${pos(i)}`).join('|');
  if (el._k !== key) {
    el._k = key; const c = career(); const side = (i, r) => { const q = S.cars.find(x => x.i === i), [f, l] = q.id ? [dName(S.laps ? R3.want.s : RP.s, q.id).split(' ').slice(0, -1).join(' '), lastName(dName(S.laps ? R3.want.s : RP.s, q.id))] : ['', q.name]; return `<div class="ts-side ${r ? 'r' : ''}" style="--c:${r3Bright(q.col)}"><b class="ts-p">${pos(i) || ''}</b><span class="ts-n"><small>${esc(f)}</small><b>${esc(l.toUpperCase())}</b><small>${esc((q.tm?.name || '').toUpperCase())}</small></span><span class="ts-logo">${q.tm ? teamLogo(c, q.tm, 30) : ''}</span><span class="ts-v" data-v="${i}"><b></b><small></small></span></div>`; };
    el.innerHTML = side(L[0], false) + side(L[1], true);
  }
  for (const i of L) { const v = r3Doing(i)?.spd, e = el.querySelector(`[data-v="${i}"]`); if (!e) continue; e.firstChild.textContent = v == null ? '–' : Math.round(v) + ' KM/H'; e.lastChild.textContent = v == null ? '' : Math.round(v * 0.62137) + ' MPH'; }
}
/** A team's colour, light enough to read on black. */
const r3Bright = (c) => { const q = new THREE.Color(c), h = { h: 0, s: 0, l: 0 }; q.getHSL(h); return h.l < 0.5 ? '#' + q.setHSL(h.h, h.s, 0.55).getHexString() : c; };

/* ---- two laps' clocks ---- */
/**
 * What the clocks need of both laps: [{ ms, sec, est, cum, col, pos, tyre }]. The sector times are the game's own. A lap
 * whose sectors weren't kept (an earlier part of qualifying) has them worked out from where the sectors end on the other
 * laps of the weekend (est: within a few hundredths). col: purple the quickest of anyone's this weekend, green quicker
 * than the other's, yellow slower.
 */
function r3LapTimes(s, r, ids) {
  const w = s.weekends[r.id], T = w.traces; const own = (d) => { const t = T[d]; if (t.sec?.length === 3) return t.sec; const L = w.sessions?.[t.key]?.game?.laps?.[d] || []; return [L[t.lap - 1], ...L].find(l => l && l[0] === t.ms && l[2] > 0 && l[3] > 0 && l[4] > 0)?.slice(2, 5) || null; };
  const len = Math.max(0, ...Object.values(T).map(t => t?.spd?.length || 0)), all = Object.keys(T).filter(d => flWhole(T[d], len)).sort((a, b) => T[a].ms - T[b].ms); const cum = (d) => [0, ...flTimes(T[d])];
  let cut = null; const cuts = () => { if (cut) return cut; const at = [[], []]; for (const d of all) { const x = own(d); if (!x) continue; const C = cum(d); [x[0], x[0] + x[1]].forEach((ms, j) => { let k = 0; while (k < C.length - 2 && C[k + 1] < ms / 1000) k++; at[j].push(k + (ms / 1000 - C[k]) / (C[k + 1] - C[k] || 1)); }); } return cut = at.map(v => v.length ? v.sort((a, b) => a - b)[v.length >> 1] : null); };
  const out = ids.map(d => {
    let sec = own(d), est = false; if (!sec && cuts()[0] != null) { const C = cum(d), tm = (x) => { const k = Math.min(C.length - 2, Math.floor(x)); return (C[k] + (C[k + 1] - C[k]) * (x - k)) * 1000; }; const a = tm(cut[0]), b = tm(cut[1]); sec = [a, b - a, T[d].ms - b]; est = true; }
    const sd = w.sessions?.[T[d].key], st = own(d) && sd?.game?.stints ? stintsOf(sd, d).find(x => T[d].lap <= x.to) : null; return { d, ms: T[d].ms, sec, est, pos: all.indexOf(d) + 1, tyre: st?.c ?? null };
  });
  const best = [0, 1, 2].map(j => Math.min(...out.map(x => x.sec?.[j] ?? Infinity), ...Object.values(w.sessions || {}).flatMap(q => Object.values(q?.game?.laps || {}).flat().filter(l => l?.[2 + j] > 0 && (l[5] == null || l[5] & SECTOR_OK[j])).map(l => l[2 + j]))));
  out.forEach((x, i) => { const o = out[1 - i]; x.col = x.sec && o.sec ? x.sec.map((v, j) => v <= best[j] ? 'p' : v <= o.sec[j] ? 'g' : 'y') : null; }); return out;
}
const r3Run = (ms, n = 1) => { const p = 10 ** n, v = Math.floor(ms / 1000 * p + 1e-6) / p, m = Math.floor(v / 60); return m ? `${m}:${(v - m * 60).toFixed(n).padStart(n + 3, '0')}` : v.toFixed(n); };
/** Each lap's clock. As a sector ends it shows that sector and how it compares with the other driver's, for two seconds, and runs on. */
function r3Times(S, el, on) {
  if (!on) { if (el.innerHTML) el.innerHTML = ''; el._k = ''; return; } const X = S.times(), t = S.raw() * 1000, hold = 2000 * S.speed(), s = R3.want.s;
  if (el._k !== S.key) {
    el._k = S.key; const c = career(); const last = (d) => esc(lastName(dName(s, d)).toUpperCase());
    el.innerHTML = X.map((x, i) => `<div class="tt" style="--c:${r3Bright(S.cars[i].col)}"><div class="tt-h"><b>${x.pos || ''}</b><span>${S.cars[i].tm ? teamLogo(c, S.cars[i].tm, 24) : ''}</span><b class="tt-n">${last(x.d)}</b><b style="color:${R3_TYRE[x.tyre] || 'transparent'}">${COMPOUNDS[x.tyre]?.[0] || ''}</b></div><div class="tt-b"><b class="tt-t"></b><div class="tt-r"><b></b><small></small></div></div>${x.sec ? '<div class="tt-s"><span>S1</span><span>S2</span><span>S3</span></div>' : ''}</div>`).join('');
  }
  const put = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  X.forEach((x, i) => {
    const o = X[1 - i], e = el.children[i], ends = x.sec ? [x.sec[0], x.sec[0] + x.sec[1], x.ms] : [Infinity, Infinity, x.ms], n = ends.filter(v => t >= v).length; const j = n - 1, held = x.col && n > 0 && t < ends[j] + hold, done = n === 3; const name = lastName(dName(s, o.d)).toUpperCase();
    const gap = (d, est) => `${est ? '≈' : ''}${d < 0 ? '−' : '+'}${(Math.abs(d) / 1000).toFixed(est ? 2 : 3)}`; const est = x.est || o.est;
    put(e.querySelector('.tt-t'), held ? (x.est ? '≈' : '') + r3Run(x.sec[j], x.est ? 2 : 3) : done ? r3Run(x.ms, 3) : r3Run(t)); const R = e.querySelector('.tt-r'); put(R.firstChild, held ? gap(x.sec[j] - o.sec[j], est) : done ? gap(x.ms - o.ms) : r3Run(o.ms, 3)); put(R.lastChild, held ? `SECTOR ${n}` : name);
    R.className = `tt-r ${held ? x.sec[j] <= o.sec[j] ? 'g' : 'y' : done ? x.ms <= o.ms ? 'g' : 'y' : ''}`; e.classList.toggle('held', !!held);
    if (x.sec) [...e.querySelector('.tt-s').children].forEach((b, k) => { b.className = `${k < n ? x.col?.[k] || '' : ''}${held && k === j ? ' now' : ''}`; });
  });
}

/* ---- scaling the graphics ---- */
/** Each graphic's size, as the user set it (1: as designed), kept on this PC: one set for full screen, one for the window. A set not made yet follows the other one. */
const R3_SCALES = [['tower', 'Tower'], ['mini', 'Minibox'], ['champ', 'Standings'], ['speed', 'Speeds'], ['times', 'Lap times'], ['names', 'Names']];
const r3ScaleSets = () => { if (!R3.scales) { try { R3.scales = JSON.parse(localStorage.getItem('pitwall.r3scale')) || {}; } catch { R3.scales = {}; } } return R3.scales; };
const r3ScaleSet = () => document.fullscreenElement ? 'full' : 'win';
/** The most a graphic can grow in the view as it is now. */
function r3ScaleMax(k) {
  const W = R3.el.clientWidth, H = R3.el.clientHeight, low = k === 'champ' || k === 'speed' ? W - (R3.el.classList.contains('has-tv') ? r3Low() || 350 : 10) - 20 : 0; // (the tower: with room for every row and a minibox)
  return Math.max(1, Math.min(3, k === 'tower' ? Math.min((H - 124) / (r3TvOn().mini ? 500 : 415), W * 0.4 / 270) : k === 'mini' ? Math.min(TV.miniMax || 3, W * 0.45 / ((TV.miniW || 400) * r3Scale('tower'))) : k === 'champ' ? Math.min(low / 665, H * 0.5 / 132) : k === 'speed' ? Math.min(low / 770, H * 0.3 / 58) : k === 'times' ? Math.min((W / 2 - 20) / 300, H * 0.5 / 112) : 3));
}
/** Where the low graphics begin, clear of a tower or minibox that's been made larger (0: where they usually do). */
function r3Low() { const kt = r3Scale('tower'), km = r3TvOn().mini ? r3Scale('mini') : 0; if (kt <= 1 && km <= 1) return 0; return Math.round(Math.max(R3.el.querySelector('.tv').offsetWidth, km ? (TV.miniW || 400) * km : 0) * kt + 30); }
function r3Scale(k) { if (R3.clip && !document.fullscreenElement) return 1; const A = r3ScaleSets(), m = r3ScaleSet(), v = A[m]?.[k] ?? A[m === 'full' ? 'win' : 'full']?.[k] ?? 1; return Math.max(0.5, Math.min(v, r3ScaleMax(k))); }
function r3SetScale(k, v) { const A = r3ScaleSets(), m = r3ScaleSet(); (A[m] ||= {})[k] = Math.round(Math.max(0.5, Math.min(v, r3ScaleMax(k))) * 100) / 100; try { localStorage.setItem('pitwall.r3scale', JSON.stringify(A)); } catch { /* not kept */ } R3.dirty = true; r3Tv(true); r3ScalePanel(); }
function r3ScaleReset() { for (const [k] of R3_SCALES) (r3ScaleSets()[r3ScaleSet()] ||= {})[k] = 1; r3SetScale('tower', 1); }
function r3ScaleCss() { const st = R3.el.style; for (const [k] of R3_SCALES) if (k !== 'mini') { const v = String(r3Scale(k)); if (st.getPropertyValue(`--k-${k}`) !== v) st.setProperty(`--k-${k}`, v); } st.setProperty('--low', r3Low() + 'px'); }
/** Scaling on or off. The replay stands still meanwhile, and goes on after if it was playing. */
function r3Scaling(on, go = true) {
  if (!!R3.scaling === on) return; R3.scaling = on; const S = R3.src; if (on) { R3.scWas = !!S?.playing(); if (R3.scWas) S.play(); } else if (go && R3.scWas && S && !S.playing()) S.play();
  if (!on) R3.el.querySelector('.r3-frames').innerHTML = ''; R3.el.classList.toggle('scaling', on); R3.dirty = true; r3ScalePanel(); r3Tv(true); r3Ui();
}
/** What's on the screen to scale: each with a slider (and a corner to drag: r3Frames). */
function r3ScaleOn() { const o = r3TvOn(), laps = R3.src?.laps; return R3_SCALES.filter(([k]) => k === 'names' ? R3.names : k === 'times' ? laps && o.times : k === 'mini' ? !laps && o.mini && o.tower : k === 'speed' ? o.speed : !laps && o[k]); }
function r3ScalePanel() {
  const p = R3.el.querySelector('.r3-scp'); if (!R3.scaling) { p.innerHTML = ''; p._k = ''; return; } const L = r3ScaleOn(), key = L.map(x => x[0]).join();
  if (p._k !== key) { p._k = key; p.innerHTML = `<b>Scale graphics</b><small>Drag a corner or a slider. ${document.fullscreenElement ? 'Full screen' : 'The window'} keeps its own sizes.</small>${L.map(([k, n]) => `<label><span>${n}</span><input type="range" min="50" data-sc="${k}"><em></em></label>`).join('')}<div><button class="r3-b" data-r3="reset">Reset</button><button class="r3-b on" data-r3="scale">Done</button></div>`; }
  for (const [k] of L) { const e = p.querySelector(`[data-sc="${k}"]`), v = Math.round(r3Scale(k) * 100); e.max = Math.max(51, Math.floor(r3ScaleMax(k) * 100)); if (+e.value !== v) e.value = v; e.nextElementSibling.textContent = v + '%'; }
}
/** A frame round each graphic, with the corner to drag: away from where the graphic is held, it grows. */
function r3Frames() {
  const el = R3.el, box = el.querySelector('.r3-frames'), a = el.getBoundingClientRect(), on = new Set(r3ScaleOn().map(x => x[0])), F = []; const add = (id, k, e, hx, hy, ax) => { const b = on.has(k) && e?.getBoundingClientRect(); if (b?.width > 5 && b.height > 5) F.push({ id, k, x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height, hx, hy, ax }); };
  const q = (x) => el.querySelector(x); add('tower', 'tower', q('.tv'), 1, 1, 0); add('mini', 'mini', q('.tv-cam'), 1, 1, 0); add('champ', 'champ', q('.tv-champ'), 1, 0, 0.5); add('speed', 'speed', q('.tv-speed'), 1, 0, 0.5); add('t0', 'times', q('.tv-times')?.children[0], 1, 0, 0); add('t1', 'times', q('.tv-times')?.children[1], 0, 0, 1);
  for (const f of F) {
    let e = box.querySelector(`[data-f="${f.id}"]`); if (!e) {
      e = document.createElement('div'); e.dataset.f = f.id; e.innerHTML = '<i></i>'; box.appendChild(e); const h = e.firstChild; let d0 = null; const far = (v, g) => Math.max(20, Math.hypot(v.clientX - g.x, e._f.k === 'tower' ? 0 : v.clientY - g.y)); // (the tower's always the full height: only its width counts)
      h.addEventListener('pointerdown', (v) => { const o = e._f, r = el.getBoundingClientRect(); const at = { x: r.left + o.x + o.w * o.ax, y: r.top + o.y + (o.hy ? 0 : o.h) }; d0 = { at, d: far(v, at), k: r3Scale(o.k) }; h.setPointerCapture(v.pointerId); v.preventDefault(); });
      h.addEventListener('pointermove', (v) => { if (d0) r3SetScale(e._f.k, d0.k * far(v, d0.at) / d0.d); }); h.addEventListener('pointerup', () => { d0 = null; }); h.addEventListener('pointercancel', () => { d0 = null; });
    }
    e._f = f; e.style.cssText = `left:${f.x}px;top:${f.y}px;width:${f.w}px;height:${f.h}px`; e.className = `${f.hx ? 'r' : 'l'} ${f.hy ? 'b' : 't'}`;
  }
  for (const e of [...box.children]) if (!F.some(f => f.id === e.dataset.f)) e.remove();
}

/* ---- the championship as it stands ---- */
/** Four drivers around the one in view, with the points they're gaining now (the live race's own standings). */
function r3Champ(el, on) {
  const sub = on && typeof TB !== 'undefined' && TB.on ? RP.tbPlan?.champ.find(([a, b]) => RP.T >= a && RP.T < b)?.[2] : null; if (sub?.team) return r3ChampTeam(el, sub); /* (Broadcast mode: whoever it's about, not the car on screen) */
  const f = on ? (sub?.i != null ? { i: sub.i } : R3.f) : null, id = f && RP.idOf(f.i); if (!id) { if (el.innerHTML) el.innerHTML = ''; TV.champAt = null; el._mode = null; return; } if (el._mode !== 'driver') { el.innerHTML = ''; el._mode = 'driver'; } const key = `${replayIdx(RP.T)}:${id}`; if (TV.champAt === key || TV.champAt && RP.playing && RP.speed > 2 && performance.now() - (TV.champMs || 0) < 500) return; TV.champAt = key; TV.champMs = performance.now();
  const c = career(), s = RP.s; if (c.single) { if (el.innerHTML) el.innerHTML = ''; return; } /* (a single weekend has no championship) */ let S = null; try { S = liveStandings(c, s, RP.r, { ...RP.L, key: RP.k === 'SPR' ? 'SPR' : 'R' }, RP.idOf); } catch { /* no standings for this one */ } if (!S?.rows.length) { el.innerHTML = ''; return; }
  const was = Object.fromEntries(S.before.map(x => [x.id, x.pos])), at = S.rows.findIndex(x => x.id === id), from = Math.max(0, Math.min(S.rows.length - 4, at - 2)); const done = (RP.L.field || []).some(x => x.pos === 1 && x.st === 3), say = r3ChampSay(S, s, id, done), who = say.who, t = teamOf(s, who);
  if (!el.querySelector('.tc-rows')) { el.innerHTML = '<div class="tc-tbl"><div class="tc-h">LIVE DRIVERS’ CHAMPIONSHIP <span>| POINTS</span></div><div class="tc-rows"></div></div><div class="tc-face"></div><div class="tc-say"></div>'; el._rows = new Map(); el._at = null; }
  // each driver keeps their row, so it slides to its new place; who comes into the four or leaves them does so over the edge
  const box = el.querySelector('.tc-rows'), H = 25, edge = (k) => Math.max(-1, Math.min(4, k)) * H, put = (e, y) => { const to = `translateY(${y}px)`; if (e.style.transform !== to) e.style.transform = to; }, old = el._at, now = new Map(S.rows.map((x, k) => [x.id, k]));
  S.rows.slice(from, from + 4).forEach((x, k) => {
    let e = el._rows.get(x.id); if (!e) { e = document.createElement('div'); e.className = 'tc-row'; e.innerHTML = '<span class="tc-p"></span><span class="tc-l"></span><b></b><i></i><span class="tc-d"></span><span class="tc-t"></span>'; el._rows.set(x.id, e); box.appendChild(e); if (old) { const o = old.at.has(x.id) ? old.at.get(x.id) - old.from : 4; put(e, edge(o < 0 ? -1 : 4)); e.offsetHeight; } }
    clearTimeout(e._bye); e._bye = 0; const tm = teamOf(s, x.id), mv = was[x.id] ? was[x.id] - x.pos : 0; const cells = [x.pos, tm ? teamLogo(c, tm, 18) : '', esc(r3Up(x.id)), mv > 0 ? '▲' : mv < 0 ? '▼' : '', x.now ? '+' + x.now : '', fmtPts(x.pts)].map(String);
    cells.forEach((h, n) => { if (e.children[n]._h !== h) { e.children[n]._h = h; e.children[n].innerHTML = h; } }); e.children[3].className = mv > 0 ? 'up' : mv < 0 ? 'dn' : ''; e.classList.toggle('me', x.id === id); put(e, k * H);
  });
  for (const [k, e] of el._rows) { const n = now.has(k) ? now.get(k) - from : 4; if (n >= 0 && n < 4) continue; put(e, edge(n)); e.classList.remove('me'); e._bye ||= setTimeout(() => { e.remove(); if (el._rows.get(k) === e) el._rows.delete(k); }, 500); } el._at = { from, at: now };
  const fade = (q, html, col) => { const b = el.querySelector(q); if (b._h === html) return; const first = b._h === undefined; b._h = html; b.innerHTML = html; if (col) b.style.setProperty('--c', col); if (!first) { b.classList.remove('in'); b.offsetHeight; b.classList.add('in'); } };
  fade('.tc-face', `<span>${esc(String(s.drivers[who]?.number ?? ''))}</span>${faceImg(c, s, who)}`, r3Bright(t?.color || '#888888')); fade('.tc-say', `<small>${done ? 'CHAMPIONSHIP' : 'AS IT STANDS'}</small><b>${esc(say.text)}</b>`);
}

/** The constructors' version, in Broadcast mode when a pass moves the top three teams: the four round the team it's about. */
function r3ChampTeam(el, sub) {
  const c = career(), s = RP.s, key = `T${replayIdx(RP.T)}:${sub.team}`; if (TV.champAt === key) return; TV.champAt = key;
  let S = null; try { S = liveStandings(c, s, RP.r, { ...RP.L, key: RP.k === 'SPR' ? 'SPR' : 'R' }, RP.idOf, 'team'); } catch { /* none */ } if (!S?.rows.length) { el.innerHTML = ''; el._mode = null; return; }
  if (el._mode !== 'team') { el.innerHTML = '<div class="tc-tbl"><div class="tc-h">LIVE CONSTRUCTORS’ CHAMPIONSHIP <span>| POINTS</span></div><div class="tc-rows"></div></div><div class="tc-face tc-team"></div><div class="tc-say"></div>'; el._mode = 'team'; el._rows = new Map(); }
  const was = Object.fromEntries((S.before || []).map(x => [x.id, x.pos])), at = Math.max(0, S.rows.findIndex(x => x.id === sub.team)), from = Math.max(0, Math.min(S.rows.length - 4, at - 2)), T = (id) => s.teams.find(t => t.id === id), nm = (t) => (t?.short || t?.name || '?').toUpperCase();
  el.querySelector('.tc-rows').innerHTML = S.rows.slice(from, from + 4).map((x, k) => { const t = T(x.id), mv = was[x.id] ? was[x.id] - x.pos : 0; return `<div class="tc-row${x.id === sub.team ? ' me' : ''}" style="transform:translateY(${k * 25}px)"><span class="tc-p">${x.pos}</span><span class="tc-l">${t ? teamLogo(c, t, 18) : ''}</span><b>${esc(nm(t))}</b><i class="${mv > 0 ? 'up' : mv < 0 ? 'dn' : ''}">${mv > 0 ? '▲' : mv < 0 ? '▼' : ''}</i><span class="tc-d">${x.now ? '+' + x.now : ''}</span><span class="tc-t">${fmtPts(x.pts)}</span></div>`; }).join('');
  const t = T(sub.team), L0 = S.rows[0], L1 = S.rows[1], face = el.querySelector('.tc-face'); face.innerHTML = t ? teamLogo(c, t, 64) : ''; face.style.setProperty('--c', r3Bright(t?.color || '#888888'));
  el.querySelector('.tc-say').innerHTML = `<small>AS IT STANDS</small><b>${esc(`${nm(T(L0.id))} ${L1 ? `LEAD BY ${fmtPts(L0.pts - L1.pts)}` : 'LEAD'}`)}</b>`;
}
/**
 * The headline beside the standings: { text, who (whose picture goes with it) }. The title comes first: while the driver in
 * view is still in the fight (or is the champion), whoever would win it here, or that it goes on to the next race. Then
 * their own place: settled for the season, gained, lost or kept.
 */
function r3ChampSay(S, s, id, done) {
  const me = S.rows.find(x => x.id === id), was = S.before.find(x => x.id === id), lead = S.rows[0], nm = r3Up(id); if (!me) return { text: '', who: id }; const out = (text, who = id) => ({ text: text.toUpperCase(), who });
  if (S.decided) { if (S.before[0].id === id) return out(`${nm} is world champion`); }
  else if (S.decidedNow && (was?.alive || lead.id === id)) return out(`${r3Up(lead.id)} ${done ? 'is' : 'will be'} world champion`, lead.id);
  else if (S.canDecide && was?.alive) { const R = activeRounds(s), k = R.findIndex(x => x.id === RP.r.id), next = RP.k === 'SPR' ? 'the Grand Prix' : R[k + 1]?.name; if (next) return out(`The championship goes on to ${next}`); }
  const p = me.pos, up = S.rows[p - 2], dn = S.rows[p], place = `${ordinal(p)} in the championship`;
  if ((!up || up.pts - me.pts > S.after || !S.after) && (!dn || me.pts - dn.pts > S.after || !S.after)) return out(`${nm} ${done ? 'finishes' : 'will finish'} ${place}`);
  if (!was || !S.before[0].pts) return out(`${nm} is ${place}`); // (the first race: nobody had a place yet)
  if (p === was.pos) return out(p === 1 ? `${nm} keeps the championship lead` : `${nm} stays in ${ordinal(p)}`);
  return out(p === 1 ? `${nm} takes the championship lead` : `${nm} ${p < was.pos ? 'moves' : 'drops'} to ${place}`);
}

/* ---- miniboxes ---- */
const R3_MINI = { before: 15, after: 10, rest: 30 }; // seconds: shown before and after the moment, and nothing for a while after that
/**
 * Every moment a minibox could show: { t, i (whose onboard), ids (everyone in it), pos, big, why, note (who gets the "!" in
 * the tower) }. big: rivals (the rivalry system's title rivals and archrivals) passing, fighting or touching, a pass that
 * changes who'd be champion, contact with damage, or a penalty; those come before any place.
 */
function r3Moves() {
  if (TV.moves) return TV.moves; const D1 = RP.data, out = []; if (D1.meta.lapByLap) return (TV.moves = out); const c = career(), s = RP.s, smp = D1.samples, ri = activeRounds(s).findIndex(x => x.id === RP.r.id);
  const iOf = {}; for (const x of smp[0]?.f || []) { const d = RP.idOf(x[0]); if (d) iOf[d] = x[0]; } const posAt = (i, t) => smp[replayIdx(Math.max(0, t))].f.find(x => x[0] === i)?.[1] || 99;
  let pairs = new Set(); try { const R = rivalsAt(c, s, ri - 1); pairs = new Set(R.active.filter(p => p.kind === 'driver').map(p => pairKey(p.a, p.b))); for (const [d, a] of Object.entries(R.arch.driver || {})) pairs.add(pairKey(d, a.rival)); } catch { /* no rivals */ }
  const foes = (a, b) => { const p = RP.idOf(a), q = RP.idOf(b); return !!p && !!q && pairs.has(pairKey(p, q)); };
  // who'd be champion (or, with the title still open after this race, who'd lead it) with the order at a moment
  let pic = null; if (!c.single) try {
    const B = liveStandings(c, s, RP.r, { key: RP.k === 'SPR' ? 'SPR' : 'R', field: [] }, RP.idOf); const P = RP.k === 'SPR' ? D.SPRINT_POINTS : D.RACE_POINTS, base = Object.fromEntries(B.rows.map(x => [x.id, x.pts]));
    if (B.canDecide) pic = (k) => { const pts = { ...base }; for (const x of smp[k].f) { const d = RP.idOf(x[0]); if (d && (x[7] === 2 || x[7] === 3)) pts[d] = (pts[d] || 0) + (P[x[1] - 1] || 0); } const r = Object.entries(pts).sort((a, b) => b[1] - a[1]); return r[0][0] + (r[0][1] - r[1][1] > B.after ? '!' : ''); };
  } catch { /* no standings for this one */ }
  for (const e of replayMoments()) {
    if (e.kind === 'pass') { const k = replayIdx(e.t), pos = posAt(e.ids[0], e.t), foe = foes(...e.ids), title = !!pic && pos <= 10 && pic(k) !== pic(Math.max(0, k - 1)); out.push({ t: e.t, i: e.ids[0], ids: e.ids, pos, big: foe || title, why: foe ? 'rivals' : title ? 'title' : 'pass' }); }
    if (e.kind === 'dnf') out.push({ t: e.t, i: e.ids[0], ids: e.ids, pos: posAt(e.ids[0], e.t - 3), big: false, why: 'out', last: true });
  }
  // rivals within a second of each other for ten seconds or more: the fight, at its closest (again after three minutes)
  for (const p of pairs) {
    const [a, b] = p.split('|').map(x => iOf[x]); if (a == null || b == null) continue; let run = [], had = -999; const close = () => { if (run.length >= 2 && run[run.length - 1].t - run[0].t >= 10) { const m = run.reduce((x, y) => y.g < x.g ? y : x); if (m.t - had > 180) { had = m.t; out.push({ t: m.t, i: m.i, ids: [a, b], pos: m.pos, big: true, why: 'fight' }); } } run = []; };
    for (const S of smp) { const x = S.f.find(y => y[0] === a), z = S.f.find(y => y[0] === b); const h = x && z && x[1] && z[1] && x[7] === 2 && z[7] === 2 && !x[6] && !z[6] && !S.sc && x[2] > 1 && Math.abs(x[1] - z[1]) === 1 ? (x[1] > z[1] ? x : z) : null; if (h && h[5] > 0 && h[5] < 1000) run.push({ t: S.t, g: h[5], i: h[0], pos: h[1] - 1 }); else close(); } close();
  }
  // contact and penalties, from the race's own record: at the session's clock, or where the two were closest on that lap
  const game = s.weekends[RP.r.id]?.sessions?.[RP.k]?.game || {}; const when = (k) => clipAt(smp, k), near = (a, b, lap) => clipNear(smp, a, b, lap);
  for (const q of game.incidents || []) { const a = iOf[q.a], b = iOf[q.b]; if (a == null || b == null) continue; const t = (q.t != null ? when(q.t) : null) ?? near(a, b, q.lap); if (t == null) continue; const judged = !!q.pen && q.pen !== 'a warning', hurt = !!q.out || !!q.major && !!q.dmg?.length || judged, foe = foes(a, b); out.push({ t, i: posAt(a, t - 1) > posAt(b, t - 1) ? a : b, ids: [a, b], pos: Math.min(posAt(a, t - 1), posAt(b, t - 1)), big: foe || hurt, skip: !foe && !hurt, why: foe ? 'rivals touch' : 'contact', note: [...new Set([...(q.dmg || []), q.out, judged && q.a].filter(Boolean).map(d => iOf[d]))] }); // (marked in the tower: only a car it cost something. The game counts every light touch, dozens a race)
    }
  for (const q of game.penalties || []) { const i = iOf[q.d]; if (i == null || !PENALTY_NAMES[q.type] || q.t == null) continue; const t = when(q.t); if (t != null) out.push({ t, i, ids: [i], pos: posAt(i, t), big: true, why: 'penalty', note: [i] }); }
  return (TV.moves = out.sort((a, b) => a.t - b.t));
}
/**
 * The miniboxes this race gets while following car `me`. The best moments come first (the big ones, then the highest
 * place, then the earliest), and each keeps 55 seconds to itself: its own 25 and the 30 after it. Whatever the driver
 * being followed is in needs no box: it's on screen already.
 */
function r3MiniPlan(me) {
  const M = r3Moves(); if (TV.plan?.M === M && TV.plan.me === me) return TV.plan.list; const all = R3_MINI.before + R3_MINI.after + R3_MINI.rest, list = [];
  for (const e of M.filter(x => !x.skip && !x.ids.includes(me)).sort((a, b) => b.big - a.big || a.pos - b.pos || a.t - b.t)) if (list.every(x => Math.abs(x.t - e.t) >= all)) list.push(e);
  TV.plan = { M, me, list: list.sort((a, b) => a.t - b.t) }; return TV.plan.list;
}
/** The minibox on now, or null (faster than five times the speed they'd only flash by). */
function r3MiniNow() { const o = r3TvOn(); if (R3.scaling && o.mini && o.tower && RP && !R3.src?.laps) { const L = R3.src.order().filter(i => i !== R3.focus); const i = L[Math.min(L.length - 1, 9)]; return i == null ? null : R3.scMini?.i === i ? R3.scMini : (R3.scMini = { i, t: RP.T }); } // (one to see while they're being scaled)
  if (!o.mini || !o.tower || R3.src?.laps || !RP || RP.speed > 5 || R3.cam.view === 'track' && false) return null; if (typeof tbTowerShut === 'function' && (tbTowerShut() || tbTowerFold() != null || TV.openTo > performance.now())) return null; /* (Broadcast mode's tower shut, or opening) */ const fm = typeof TB !== 'undefined' && TB.on && RP.tbPlan?.finMini; if (fm && RP.T >= fm.t - 5 && RP.T < fm.t + 3 && (R3.f?.i ?? R3.focus) !== fm.i) return fm; /* (Broadcast mode: the winner over the line while someone else's pass has the picture) */ return r3MiniPlan(R3.f?.i ?? R3.focus).find(e => RP.T >= e.t - R3_MINI.before && RP.T < e.t + R3_MINI.after) || null; }
/** The minibox a video being made shows while following car focus (Broadcast mode's, as it plans them: its winner over the line while someone else's pass has the picture, else the moments the race was about), or null. */
function r3MiniAt(focus) { if (!RP || R3.src?.laps || typeof tbTowerShut === 'function' && (tbTowerShut() || tbTowerFold() != null)) return null; const fm = RP.tbPlan?.finMini; if (fm && RP.T >= fm.t - 5 && RP.T < fm.t + 3 && focus !== fm.i) return fm; return r3MiniPlan(focus).find(e => RP.T >= e.t - R3_MINI.before && RP.T < e.t + R3_MINI.after) || null; }
/** The minibox's picture: that car's onboard, drawn in the hole its row leaves. A car that has stopped keeps its last view. (A video being made draws its own, in its tower: reelTowerDraw.) */
function r3Mini(W, S, t) {
  if (R3.clip?.saving) return; const e = S.laps ? null : r3MiniNow(), box = e && R3.el.querySelector('.tv-cam'); if (!box) { TV.mini = null; return; } const a = R3.el.getBoundingClientRect(), b = box.getBoundingClientRect(); if (b.width < 20 || b.height < 20) return;
  r3MiniRender(W, S, t, e, b.left - a.left, a.bottom - b.bottom, b.width, b.height);
}
/** Car e.i's onboard, rendered into the 3D view's canvas at (x, y: from its bottom left), w by h. false: that car isn't there. */
function r3MiniRender(W, S, t, e, x, y, w, h) {
  const R = R3.R, c = R3.drawn.find(q => q.i === e.i); if (!c) return false; const cam = R3.miniCam ||= new THREE.PerspectiveCamera(50, 2, 0.12, 2500); if (TV.mini?.e !== e) TV.mini = { e, seen: false };
  if (c.p) { r3Onboard(cam, c, 0, 0.1); TV.mini.seen = true; } else if (!TV.mini.seen) { const p = r3Last(S, W, e.i, t); if (!p) return; const y = r3Ground(W, p, 0, 0) + 1; cam.up.set(0, 1, 0); cam.position.set(p.x, y, p.z); cam.lookAt(p.x + p.dx * 10, y - 1, p.z + p.dz * 10); TV.mini.seen = true; }
  cam.aspect = w / h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const vis = c.g.visible; if (c.p) c.g.visible = true;
  const fog = [W.S.fog.near, W.S.fog.far]; W.S.fog.near = 350; W.S.fog.far = 1300; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const was = W.groups.map(g => g.x.visible); for (const g of W.groups) g.x.visible = fr.intersectsSphere(g.b) && g.b.center.distanceTo(cam.position) - g.b.radius < 700; if (W.scn) scnDraw(W, cam, fr, 5, 60, h);
  const sun = [W.sun.position.clone(), W.sun.target.position.clone()]; const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); r3Light(W, cam.position.clone().addScaledVector(fwd, (W.sh || 60) * 0.75), W.sh || 60); const hud = TV.hud?.mesh, hv = hud?.visible; if (hud) hud.visible = false;
  const vp = R.getViewport(new THREE.Vector4()); R.setScissorTest(true); R.setScissor(x, y, w, h); R.setViewport(x, y, w, h); R.render(W.S, cam); R.setScissorTest(false); R.setViewport(vp);
  W.groups.forEach((g, k) => { g.x.visible = was[k]; }); c.g.visible = vis; [W.S.fog.near, W.S.fog.far] = fog; W.sun.position.copy(sun[0]); W.sun.target.position.copy(sun[1]); W.sun.target.updateMatrixWorld(); if (hud) hud.visible = hv; return true;
}
/** Where a car was last seen before t. */
function r3Last(S, W, i, t) { for (let k = 0; k < 30; k++) { const p = S.poses(W, Math.max(0, t - k * 0.5)).get(i); if (p) return p; } return null; }
/** The cameras on a car. A camera where the one by the driver's head is: on the car's shoulder, a little to the left of the middle (the car's left is +x). */
function r3Onboard(cam, c, yaw, pitch, back = false) {
  const q = c.g.quaternion; if (back) { const e = new THREE.Vector3(-0.13, 1.17, -0.42).applyQuaternion(q).add(c.g.position); cam.position.copy(e); cam.up.set(0, 1, 0).applyQuaternion(q); cam.lookAt(e.add(new THREE.Vector3(-Math.sin(yaw), -pitch, -Math.cos(yaw)).applyQuaternion(q))); return; } // (back: from the top of the airbox, a little to the left as you look back, like the front one, over the engine cover and the rear wing)
  const e = new THREE.Vector3(0.13, 1.1, -0.14).applyQuaternion(q).add(c.g.position); cam.position.copy(e); cam.up.set(0, 1, 0).applyQuaternion(q); cam.lookAt(e.add(new THREE.Vector3(Math.sin(yaw - 0.09), -pitch, Math.cos(yaw - 0.09)).applyQuaternion(q))); }

/* ---- the display on the halo ---- */
const R3_HUD = { w: 2048, h: 440 };
/** The onboard view's display, bent round the front of the halo of the car in view; looking back (no halo in view), the same display flat along the bottom of the picture. */
function r3Hud(S, f, onb, t, back = false) {
  let H = TV.hud; if (!onb || !f || R3.clip?.reel === 'mt') { if (H) H.mesh.visible = H.flat.visible = false; return; } // (a montage is the pictures alone)
  if (!H) {
    const cv = document.createElement('canvas'); cv.width = R3_HUD.w; cv.height = R3_HUD.h; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const N = 48, P = [], U = [], I = []; for (let k = 0; k <= N; k++) { const a = (k / N - 0.5) * 2.5, r = 0.355; for (const v of [0, 1]) { P.push(-(r + v * 0.03) * Math.sin(a), 0.815 + v * 0.15 - 0.035 * a * a, 0.25 + (r + v * 0.03) * Math.cos(a)); U.push(k / N, v); } if (k < N) I.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }), fh = 0.17;
    H = TV.hud = { cv, tex, g2: cv.getContext('2d'), mesh: new THREE.Mesh(g, mat), flat: new THREE.Mesh(new THREE.PlaneGeometry(fh * R3_HUD.w / R3_HUD.h, fh), mat), fh }; H.mesh.renderOrder = H.flat.renderOrder = 50; H.flat.frustumCulled = false;
  }
  const cam = R3.camera, sc = R3.world?.S; if (back && cam && sc) { /* (a metre in front of the lens, its foot a little above the bottom of the picture) */
    H.mesh.visible = false; if (H.flat.parent !== sc) sc.add(H.flat); const half = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1);
    H.flat.position.set(0, -half + H.fh / 2 + 0.05, -1).applyQuaternion(cam.quaternion).add(cam.position); H.flat.quaternion.copy(cam.quaternion); H.flat.visible = true;
  } else { H.flat.visible = false; if (H.mesh.parent !== f.g) f.g.add(H.mesh); H.mesh.visible = true; } const key = `${t}:${f.i}:${S.more?.() || ''}:${(f.wf || 0).toFixed(3)}:${(f.wr || 0).toFixed(3)}`; if (H.key === key) return; H.key = key; r3HudDraw(H.g2, S, f); H.tex.needsUpdate = true;
}
function r3HudDraw(g, S, f) {
  const { w, h } = R3_HUD, d = r3Doing(f.i); g.shadowColor = 'transparent'; g.clearRect(0, 0, w, h); if (!d) return; const c = f.c, new26 = c.year >= 2026; const FONT = getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif', cx = w / 2, cy = h / 2;
  const txt = (s, x, y, size, col = '#fff', al = 'center', wt = 700) => { g.font = `${wt} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); }; const round = (x, y, a, b, r) => { g.beginPath(); g.roundRect(x, y, a, b, r); }; const arc = (r, a, b, wd, col) => { g.beginPath(); g.arc(cx, cy, r, a, b, b < a); g.lineWidth = wd; g.strokeStyle = col; g.stroke(); };
  const field = S.laps ? [] : RP.L.field || [], me = field.find(x => x.i === f.i); const sc = S.laps ? 0 : RP.data.samples[replayIdx(RP.T)].sc;
  const allowed = !!me && !sc && !me.pit && me.st === 2 && r3Detected(f.i, new26); const aero = r3Aero(f.i), open = aero.front || aero.rear; const boost = d.mode === 3;
  // the band it's all on, along the halo
  round(20, cy - 172, w - 40, 344, 60); g.fillStyle = 'rgba(8,9,12,.8)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.16)'; g.stroke();
  // the dial
  g.beginPath(); g.arc(cx, cy, 208, 0, 7); g.fillStyle = 'rgb(10,11,14)'; g.fill(); g.shadowColor = '#000'; g.shadowBlur = 12; // (the words outside the dial stay readable over kerbs and white lines)
  arc(200, 0, Math.PI * 2, 3, 'rgba(255,255,255,.35)');
  const a0 = Math.PI * 0.78, span = Math.PI * 0.44; // (the pedals up both sides: the left ones fill upwards clockwise, the right ones the other way)
  const bar = (r, left, v, col) => { const b = left ? a0 : Math.PI * 0.22, e = left ? a0 + span : Math.PI * 0.22 - span; arc(r, b, e, 13, 'rgba(255,255,255,.14)'); if (v > 0.5) arc(r, b, b + (e - b) * Math.min(1, v / 100), 13, col); };
  bar(184, true, d.brk, '#FF2B2B'); bar(184, false, d.thr, '#22E06B'); if (d.flow != null) { bar(164, true, Math.max(0, d.flow) * 12, '#37C8FF'); bar(164, false, Math.max(0, -d.flow) * 12, '#FFD21F'); }
  txt('KM/H', cx, cy - 128, 26, '#d5d9e2'); txt(String(Math.round(d.spd)), cx, cy - 66, 112, '#fff', 'center', 800); txt(`${Math.round(d.spd * 0.62137)} MPH`, cx, cy + 128, 28, '#d5d9e2');
  // Boost is the driver's to use at any time there's charge (lit while it's on); Overtake has to be earned at the detection point
  const pill = (s, y, lit, can, col) => { round(cx - 118, y, 236, 46, 10); g.fillStyle = lit ? col : 'rgba(255,255,255,.08)'; g.fill(); g.lineWidth = 3; g.strokeStyle = lit ? col : can ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.2)'; g.stroke(); txt(s, cx, y + 25, 31, lit ? '#06130b' : can ? '#fff' : 'rgba(255,255,255,.45)', 'center', 800); };
  pill('BOOST', cy + 2, boost, d.ers == null || d.ers > 1, '#FFD21F'); pill(new26 ? 'OVERTAKE' : 'DRS', cy + 56, new26 ? d.ot === 2 : aero.rear, d.ot != null ? d.ot > 0 : allowed, '#1FE06A'); // (outlined when it's there to use, lit while it's used)
  // the battery under the pedals' names
  const bx = cx - 400, lab = (s, x, y, al) => txt(s, x, y, 27, '#eef0f5', al, 700); lab(d.brk == null ? 'BRAKE –' : 'BRAKE', cx - 222, cy + 96, 'right'); lab(d.thr == null ? 'THROTTLE –' : 'THROTTLE', cx + 222, cy + 96, 'left'); // (a dash: this recording didn't keep it)
  if (d.flow != null) { lab('RECHARGE', cx - 226, cy + 30, 'right'); lab('DEPLOY', cx + 226, cy + 30, 'left'); }
  const has = d.ers != null; lab('BATTERY', bx + 68, cy - 118, 'center'); g.lineWidth = 5; g.strokeStyle = has ? '#fff' : 'rgba(255,255,255,.5)'; round(bx, cy - 96, 136, 66, 10); g.stroke(); g.fillStyle = g.strokeStyle; g.fillRect(bx + 139, cy - 76, 9, 26); if (has) { g.fillStyle = d.ers > 25 ? '#16A94F' : '#D9480F'; g.fillRect(bx + 8, cy - 88, 120 * Math.min(1, d.ers / 100), 50); } txt(has ? `${Math.round(d.ers)}%` : '–', bx + 68, cy - 61, 38, '#fff', 'center', 800); // (–: this recording didn't keep it)
  // the aero: two flaps, flat on the straights and up in the corners; or the DRS
  const ax = cx + 262; round(ax, cy - 122, 168, 104, 12); g.lineWidth = 4; g.strokeStyle = open ? '#1FE06A' : 'rgba(255,255,255,.4)'; g.stroke();
  if (!aero.known) { txt(new26 ? 'ACTIVE AERO' : 'DRS', ax + 84, cy - 100, 22, '#d5d9e2'); txt('–', ax + 84, cy - 52, 50, '#fff', 'center', 800); } else if (new26) { txt('ACTIVE AERO', ax + 84, cy - 100, 22, '#d5d9e2'); g.lineWidth = 11; g.lineCap = 'round'; for (const k of [0, 1]) { const v = (k ? f.wr : f.wf) || 0, e = v * v * (3 - 2 * v), a = (1 - e) * 0.72, x = ax + 53 + k * 62, y = cy - 52, X = Math.cos(a) * 24, Y = Math.sin(a) * 24, q = (p, r) => Math.round(p + (r - p) * e); g.strokeStyle = `rgb(${q(255, 31)},${q(255, 224)},${q(255, 106)})`; g.beginPath(); g.moveTo(x - X, y + Y); g.lineTo(x + X, y - Y); g.stroke(); } /* (the front wing, then the rear, turning with the car's own: slanted in corner mode, flat in straight mode; only the front one in partial) */ g.lineCap = 'butt'; } else { txt('DRS', ax + 84, cy - 68, 60, open ? '#1FE06A' : allowed ? '#fff' : 'rgba(255,255,255,.35)', 'center', 800); }
  // the gears along an arc, and the revs under them
  const gx = (k) => ax + 225 + k * 57, gy = (k) => cy - 92 + k * k * 1.3; for (let k = 0; k <= 8; k++) { const on = d.gear != null && (d.gear === k || d.gear < 0 && k === 0); txt(d.gear != null && d.gear < 0 && !k ? 'R' : k ? String(k) : 'N', gx(k), gy(k), on ? 74 : 38, on ? '#fff' : 'rgba(255,255,255,.72)', 'center', 800); }
  txt('GEAR', gx(0), cy - 148, 24, '#b9bfca'); const ry = (k) => gy(k) + 74, full = Math.max(0, Math.min(8, (d.rpm || 0) / 12500 * 8)); g.lineWidth = 12; const line = (to, col) => { g.beginPath(); g.moveTo(gx(0), ry(0)); for (let k = 0.25; k <= to; k += 0.25) g.lineTo(gx(k), ry(k)); g.strokeStyle = col; g.stroke(); }; line(8, 'rgba(255,255,255,.16)'); if (full) line(full, d.rpm > 11600 ? '#FF2B2B' : '#E6E9F0'); txt('RPM x1000', gx(0) - 10, ry(0) + 40, 23, '#b9bfca', 'left'); txt(d.rpm == null ? '–' : (d.rpm / 1000).toFixed(1), gx(3.2), ry(3.2) + 38, 36, '#fff', 'left', 800);
  // who's driving, between the driver ahead and the one behind (the leader: the two behind; the last one running: the two ahead)
  const nm = (q) => (q.id ? lastName(dName(S.laps ? R3.want.s : RP.s, q.id)) : q.name).toUpperCase(), bw = 440, nx = cx - 910; const run = field.filter(x => x.pos > 0 && x.st === 2).sort((a, b) => a.pos - b.pos), at = run.findIndex(x => x.i === f.i), from = Math.max(0, Math.min(run.length - 3, at - 1)), three = at < 0 ? [] : run.slice(from, from + 3), row = at < 0 ? 1 : at - from, ry0 = (k) => cy + (k - 1) * 88 + (k - row) * 4;
  const my = ry0(row); round(nx, my - 42, bw, 84, 12); g.fillStyle = 'rgba(10,11,14,.94)'; g.fill(); g.lineWidth = 6; g.strokeStyle = r3Bright(c.col); g.stroke(); const p = me?.pos; if (p) txt(String(p), nx + 26, my + 2, 56, '#fff', 'left', 800);
  let size = 50; g.font = `800 ${size}px ${FONT}`; while (size > 24 && g.measureText(nm(c)).width > bw - (p ? 120 : 50)) g.font = `800 ${size -= 2}px ${FONT}`; txt(nm(c), nx + (p ? 100 : 26), my + 2, size, '#fff', 'left', 800);
  three.forEach((x, k) => {
    const q = k !== row && S.cars.find(c1 => c1.i === x.i); if (!q) return; const y = ry0(k); let gap = 0; for (let n = Math.min(k, row) + 1; n <= Math.max(k, row); n++) gap += three[n].gapF || 0; // (from me to them, car by car)
    let z = 36; const name = nm(q); g.font = `700 ${z}px ${FONT}`; while (z > 22 && g.measureText(name).width > bw - 200) g.font = `700 ${z -= 2}px ${FONT}`; txt(String(x.pos), nx + 30, y, 36, 'rgba(255,255,255,.85)', 'left'); txt(name, nx + 88, y, z, 'rgba(255,255,255,.85)', 'left');
    const near = gap > 0 && gap < 1000 && Math.abs(k - row) === 1; txt(x.pit ? 'PIT' : `${k < row ? '+' : '−'}${(gap / 1000).toFixed(1)}`, nx + bw - 16, y, 36, !near || x.pit ? 'rgba(255,255,255,.85)' : k < row ? '#1FE06A' : '#FFB01F', 'right', 800); // (within a second: green ahead, amber behind)
  });
}

/* ---- the steering wheel's screen ----
   Every team's screen is the same shape of picture: the whole width, the middle of the height (top at about 0.2). The car
   being followed shows its own: speed, gear, the rev lights, its place and lap, the battery; a dash for what the
   recording didn't keep. Every other car's shows the same screen without its numbers. */
const R3_SCR = { idle: null, live: null, g: null, tex: null, car: null, key: '' };
function r3ScreenMats() {
  const S = R3_SCR; if (S.idle) return S;
  const make = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; return { cv, tex, g: cv.getContext('2d'), m: new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d8d8 }) }; };
  const a = make(), b = make(); r3ScreenDraw(a.g, null, null, 0); a.tex.needsUpdate = true; S.idle = a.m; S.live = b.m; S.g = b.g; S.tex = b.tex; return S;
}
function r3ScreenDraw(g, d, me, laps) {
  const FONT = getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif', on = !!d;
  const txt = (s, x, y, size, col = '#fff', wt = 800) => { g.font = `${wt} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  g.fillStyle = '#020304'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#07090c'; g.fillRect(8, 112, 496, 288);
  // the rev lights: green, red, blue, as the revs climb to the limiter
  const lit = d?.rpm != null ? Math.round(Math.max(0, Math.min(1, (d.rpm - 9500) / 3300)) * 15) : 0;
  for (let k = 0; k < 15; k++) { g.beginPath(); g.arc(39 + k * 31, 138, 10, 0, 7); g.fillStyle = k < lit ? (k < 5 ? '#19d65c' : k < 10 ? '#ff2b2b' : '#2f7dff') : 'rgba(255,255,255,.08)'; g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(150, 172, 2, 176); g.fillRect(360, 172, 2, 176); g.fillRect(24, 352, 464, 2);
  const dim = '#8e97a6', none = on ? '–' : '';
  txt(d?.gear == null ? none : d.gear < 0 ? 'R' : d.gear ? String(d.gear) : 'N', 256, 262, 168);
  txt(on ? String(Math.round(d.spd)) : '', 80, 238, 62); txt('KM/H', 80, 290, 24, dim, 700);
  txt(me ? 'P' + me.pos : none, 432, 238, 62); txt(me ? `LAP ${Math.max(1, me.lap)}${laps ? '/' + laps : ''}` : 'LAP', 432, 290, 24, dim, 700);
  // the battery along the bottom
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.4)'; g.strokeRect(96, 366, 380, 22); txt('ERS', 58, 378, 22, dim, 700);
  if (d?.ers != null) { g.fillStyle = d.ers > 25 ? '#ffd21f' : '#d9480f'; g.fillRect(100, 370, 372 * Math.max(0, Math.min(1, d.ers / 100)), 14); } else if (on) txt('–', 286, 377, 26, dim);
}
/** Each picture: the screen of the car being followed (f) is its own; the one before goes back to the plain one. */
function r3Screen(S, f) {
  const L = r3ScreenMats(); if (L.car !== f) { for (const m of L.car?.b?.screens || []) m.material = L.idle; L.car = f; L.key = ''; for (const m of f?.b?.screens || []) m.material = L.live; }
  if (!f?.b?.screens?.length) return; const d = r3Doing(f.i), me = S.laps ? null : (RP.L.field || []).find(x => x.i === f.i);
  const key = d ? [Math.round(d.spd), d.gear, d.rpm == null ? '' : Math.round(d.rpm / 150), d.ers == null ? '' : Math.round(d.ers), me?.pos, me?.lap].join() : 'x'; if (key === L.key) return; L.key = key; r3ScreenDraw(L.g, d, me, S.laps ? 0 : RP.L.totalLaps); L.tex.needsUpdate = true;
}
