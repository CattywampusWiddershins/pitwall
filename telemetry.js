// F1 25 telemetry: listens for the game's UDP packets, straight from the game or forwarded by another app (a wheel
// base's software, say), and turns each finished session into a result Pitwall can log. Packet layouts follow EA's
// F1 25 UDP specification: packet format 2025 for the base game (22 cars), 2026 for the 2026 Season Pack (24 cars,
// wider driver/team ids). Only what Pitwall uses is read: session, lap data (grid slots and laps), participants,
// events (penalties, warnings, collisions, overtakes), car damage (tyre wear), session history (laps and sectors) and the final
// classification. In every session of the weekend it also follows your own car (motion, car telemetry and car status) to
// profile the ERS, and in a race it sends that profile on as you drive, so the plan can adapt lap by lap.
const dgram = require('dgram');

const PACKET = { MOTION: 0, SESSION: 1, LAP: 2, EVENT: 3, PARTICIPANTS: 4, SETUPS: 5, TELEMETRY: 6, STATUS: 7, FINAL: 8, DAMAGE: 10, HISTORY: 11, TYRE_SETS: 12, TELEMETRY2: 16 };
const ERS_BIN = 20; // metres: the ERS profile is kept in slices of the lap this long
// the sessions your ERS is profiled in: the whole weekend (practice, qualifying, the sprint and the race), not time trial
const ersSession = (info) => !!info && info.sessionType >= 1 && info.sessionType <= 17;
const raceType = (t) => t >= 15 && t <= 17;
const LIVE_MS = 1000; // a race sends your battery this often, and the whole profile each new lap
const HEADER = 29;
const layout = (format) => format >= 2026 ? { cars: 24, part: 60, wide: true } : { cars: 22, part: 57, wide: false };
const TRACE_BIN = 25; // metres (fine enough to tell corners apart in a chicane): each car's lap trace (speed, throttle, brake, place on track) is kept in slices this long
const SETTLE_MS = 2500; // after the final classification the game sends every car's lap history once more

function header(b) {
  return { format: b.readUInt16LE(0), year: b.readUInt8(2), type: b.readUInt8(6), uid: b.readBigUInt64LE(7).toString(), time: b.readFloatLE(15), player: b.readUInt8(27) };
}
const cstr = (b, from, len) => { const end = b.indexOf(0, from); return b.toString('utf8', from, end < 0 || end > from + len ? from + len : end).trim(); };

/** A car's best valid lap and its best sector times from its lap history ([ms, valid, s1, s2, s3, flags]). */
function bests(laps) {
  const ok = (laps || []).filter(l => l && l[0] > 0 && (l[1] & 1)); const min = (k) => { const v = ok.map(l => l[k]).filter(x => x > 0); return v.length ? Math.min(...v) : null; };
  return { best: min(0), bestS: [min(2), min(3), min(4)] };
}
// ---- setup advisor (src/app/13e-setup.js): your car's setup as the game sends it. Remove this block, the SETUPS
// packet above, its line in onPacket and "setup:" in the live message to take the advisor out.
function parseSetup(b, L, i) {
  const w = stride(b, L, 50, 4); const o = HEADER + i * w; if (o + 50 > b.length) return null;
  const f = (k) => Math.round(b.readFloatLE(o + k) * 100) / 100;
  const S = { fw: b[o], rw: b[o + 1], on: b[o + 2], off: b[o + 3], fCam: f(4), rCam: f(8), fToe: f(12), rToe: f(16), fSus: b[o + 20], rSus: b[o + 21], fArb: b[o + 22], rArb: b[o + 23],
    fRh: b[o + 24], rRh: b[o + 25], bp: b[o + 26], bb: b[o + 27], eb: b[o + 28], rP: Math.round((b.readFloatLE(o + 29) + b.readFloatLE(o + 33)) * 50) / 100, fP: Math.round((b.readFloatLE(o + 37) + b.readFloatLE(o + 41)) * 50) / 100, ballast: b[o + 45], fuel: f(46) };
  // all zeros: the game hides it (another player's car online, or not sent yet)
  return S.fw || S.rw || S.on || S.bb ? S : null;
}
// ---- end of setup advisor block
const zones = (b, o) => Array.from({ length: Math.min(8, b[o]) }, (_, k) => [b.readFloatLE(o + 1 + k * 8), b.readFloatLE(o + 5 + k * 8)]);
function parseSession(b) {
  if (b.length < 753) return null;
  return {
    totalLaps: b.readUInt8(32), trackLength: b.readUInt16LE(33), sessionType: b.readUInt8(35), track: b.readInt8(36), timeLeft: b.readUInt16LE(38), duration: b.readUInt16LE(40),
    safetyCarNow: b.readUInt8(153), // 0 none, 1 safety car, 2 virtual safety car, 3 formation lap
    // weather: 0 clear, 1 light cloud, 2 overcast, 3 light rain, 4 heavy rain, 5 storm; the forecast in steps of minutes
    weather: { now: b[29], track: b.readInt8(30), air: b.readInt8(31), forecast: Array.from({ length: Math.min(64, b[155]) }, (_, k) => { const o = 156 + k * 8; return { session: b[o], at: b[o + 1], w: b[o + 2], track: b.readInt8(o + 3), air: b.readInt8(o + 5), rain: b[o + 7] }; }) },
    gameMode: b.readUInt8(694), sessionLength: b.readUInt8(700),
    seasonLink: b.readUInt32LE(670), weekendLink: b.readUInt32LE(674), sessionLink: b.readUInt32LE(678),
    safetyCars: b.readUInt8(705), virtualSafetyCars: b.readUInt8(706), redFlags: b.readUInt8(707),
    weekend: [...b.subarray(733, 733 + b.readUInt8(732))],
    // (2026 format) active aero: whether the track is on partial straight mode, and the stretches it may be used on, full and partial, as fractions of the lap
    aero: b.length >= 926 ? { partial: b[753] === 1, full: zones(b, 754), part: zones(b, 819) } : null,
  };
}
// Every slot is read, not just the first numActiveCars: that count drops when a car retires, but the cars keep their
// indexes, so trusting it loses whichever car sits last in the list.
function parseParticipants(b, L) {
  const out = [];
  for (let i = 0; i < L.cars; i++) {
    const o = HEADER + 1 + i * L.part;
    if (o + L.part > b.length) break;
    out.push(L.wide
      ? { idx: i, ai: !!b[o], driver: b.readUInt16LE(o + 1), team: b.readUInt16LE(o + 5), myTeam: !!b[o + 7], number: b[o + 8], nationality: b[o + 9], name: cstr(b, o + 10, 32) }
      : { idx: i, ai: !!b[o], driver: b[o + 1], team: b[o + 3], myTeam: !!b[o + 4], number: b[o + 5], nationality: b[o + 6], name: cstr(b, o + 7, 32) });
  }
  return out.filter(p => p.name || p.number);
}
function parseFinal(b, L) {
  const n = b.readUInt8(HEADER); const out = [];
  for (let i = 0; i < Math.min(n, L.cars); i++) {
    const o = HEADER + 1 + i * 46;
    if (o + 46 > b.length) break;
    const stints = [];
    for (let k = 0; k < Math.min(b[o + 21], 8); k++) stints.push({ actual: b[o + 22 + k], visual: b[o + 30 + k], end: b[o + 38 + k] });
    out.push({ idx: i, position: b[o], laps: b[o + 1], grid: b[o + 2], points: b[o + 3], pits: b[o + 4], status: b[o + 5], reason: b[o + 6],
      best: b.readUInt32LE(o + 7), total: b.readDoubleLE(o + 11), penalty: b[o + 19], penalties: b[o + 20], stints });
  }
  return out;
}
/**
 * Each car's record size, worked out from the packet length. Formats add and drop fields: the 2026 format (24 cars)
 * has 54-byte motion records (60 before), 59-byte car telemetry (60: rearranged after the RPM, the engine temperature
 * down to one byte) and 59-byte car status (55: a field inserted after the harvest). The fields Pitwall reads come before any of the changes. 22 and 24 cars are both
 * tried, an exact fit to the known size first.
 */
const stride = (b, L, base, tail = 0) => {
  const fits = [...new Set([L.cars, 22, 24])].map(c => (b.length - HEADER - tail) / c).filter(n => Number.isInteger(n) && n >= base - 8 && n <= base + 64);
  return fits.includes(base) ? base : fits[0] || base;
};
/** Your car's position on the map (world x and z, in metres). */
function playerMotion(b, L, p) { const o = HEADER + p * stride(b, L, 60); return o + 12 > b.length ? null : { x: b.readFloatLE(o), z: b.readFloatLE(o + 8) }; }
/** Every car's place on the map (world x and z). */
function allMotion(b, L) {
  const w = stride(b, L, 60); const out = [];
  for (let i = 0; i < L.cars; i++) {
    const o = HEADER + i * w; if (o + 12 > b.length) break; const m = { x: b.readFloatLE(o), z: b.readFloatLE(o + 8) };
    // a spin: moving at speed more than 60° away from the way the car points (velocity at 12, forward direction at 24, normalised to 32767)
    if (o + 24 <= b.length) { m.vx = b.readFloatLE(o + 12); m.vz = b.readFloatLE(o + 20); }
    if (o + 30 <= b.length) { const vx = b.readFloatLE(o + 12), vz = b.readFloatLE(o + 20), fx = b.readInt16LE(o + 24) / 32767, fz = b.readInt16LE(o + 28) / 32767; const v = Math.hypot(vx, vz), f = Math.hypot(fx, fz); m.v = v; m.spin = v > 8 && f > 0.5 && (vx * fx + vz * fz) / (v * f) < 0.5; }
    out.push(m);
  }
  return out;
}
/** Every car's speed (km/h), throttle and brake (0 to 1). */
function allTelemetry(b, L) { const w = stride(b, L, 60, 3); const out = []; for (let i = 0; i < L.cars; i++) { const o = HEADER + i * w; if (o + 18 > b.length) break; out.push({ spd: b.readUInt16LE(o), thr: b.readFloatLE(o + 2), brk: b.readFloatLE(o + 10), str: b.readFloatLE(o + 6), gear: b.readInt8(o + 15), rpm: b.readUInt16LE(o + 16), drs: b.length > o + 18 && b[o + 18] === 1 ? 1 : 0 }); } return out; }
/** (2026 format) Every car's wings and Overtake: { straight (the wings are flat), ok, ot (2 in use, 1 there to use, 0 not) }; null for a car that isn't to the 2026 rules. */
function allTelemetry2(b, L) { const w = stride(b, L, 10); const out = []; for (let i = 0; i < L.cars; i++) { const o = HEADER + i * w; if (o + 10 > b.length) break; out.push(b[o + 8] ? { straight: b[o] === 1, ot: b[o + 5] ? 2 : b[o + 4] ? 1 : 0 } : null); } return out; }
/*
  What every driver is doing, five times a second, for the 3D replay: { k (session clock, ms, of each moment), v } with a
  string per thing (speed, gear + 1, revs in hundreds, throttle %, brake %, steering % + 100, wings, Overtake, ERS mode + 1:
  QUICK's order), a character per value: all of one car's moments, then the next car's. Wings: 0 closed, 1 open, 2 the front
  only, 3 not known. Overtake: 0 no, 1 there to use, 2 in use, 3 not known. Packed like this a race stays small.
*/
const QUICK_MS = 200;
const QUICK = [(q) => q.spd, (q) => q.gear + 1, (q) => q.rpm / 100, (q) => q.thr * 100, (q) => q.brk * 100, (q) => q.str * 100 + 100, (q) => q.aero, (q) => q.ot, (q) => q.mode + 1];
const LAP_MORE = ['gear + 1', 'revs in hundreds', 'battery % + 1', 'wings', 'Overtake', 'ERS mode + 1']; // a fastest lap's, a character for each slice at its end (a space: nothing recorded there)
const quickChar = (v) => { const c = Math.max(0, Math.min(999, Math.round(v) || 0)) + 35; return String.fromCharCode(c < 92 ? c : c + 1); }; // (from "#" on, leaving out the backslash)
function packQuick(L, n) { return { k: L.map(x => x.k), v: QUICK.map(f => { let s = ''; for (let i = 0; i < n; i++) for (const x of L) s += x.c[i] ? quickChar(f(x.c[i])) : '#'; return s; }) }; }
/** Notes that moment (only in a race: nothing else is recorded). A clock that went back is a flashback: what came after it never happened. */
function logQuick(s) {
  if (!(s.info?.sessionType >= 15 && s.info.sessionType <= 17)) return; const k = Math.round((s.clock || 0) * 1000), Q = s.quick ||= []; const last = s.quickAt ?? -1e9; if (k < last) Q.length = 0; else if (k - last < QUICK_MS - 10) return; s.quickAt = k;
  Q.push({ k, c: s.telAll.map((q, i) => ({ ...q, ...wingsOf(s, i, s.field?.[i]?.dist || 0), mode: s.tyres?.[i]?.mode ?? -1 })) }); if (Q.length > 25) Q.shift();
}
/** How far a car's wings are open: 0 not, 1 full straight mode (front and rear), 2 partial (the front only): on a track set to partial, or on a stretch that's partial only. */
/** The 2026 Season Pack's cars (their teams are 220 and up) in the 2025 format, which says nothing about their wings or Overtake. */
const oldFormat = (s) => s.format < 2026 && !!s.parts?.some(p => p.team >= 220 && p.team <= 240);
/** A car's wings and Overtake now, as QUICK has them (3: not known). */
function wingsOf(s, i, dist) { const w = s.tel2?.[i]; return { aero: w ? aeroOf(s.info, w, dist) : s.format >= 2026 && !s.tel2 || oldFormat(s) ? 3 : s.telAll[i]?.drs ? 1 : 0, ot: w ? w.ot : 3 }; }
function aeroOf(info, q, dist) {
  if (!q?.straight) return 0; const A = info?.aero; if (!A) return 1; if (A.partial) return 2; const u = info.trackLength ? dist / info.trackLength : null, M = 0.01, on = (L) => u != null && L.some(([a, b]) => a <= b ? u >= a - M && u <= b + M : u >= a - M || u <= b + M); return on(A.part) && !on(A.full) ? 2 : 1;
}
/** Your car's speed (km/h), throttle and brake (0 to 1), and whether DRS is open. */
function playerTelemetry(b, L, p) {
  const w = stride(b, L, 60, 3); const o = HEADER + p * w; if (o + 19 > b.length) return null;
  // the 2026 layout has no DRS where it used to be (and no DRS on the car): read it as closed
  return { spd: b.readUInt16LE(o), thr: b.readFloatLE(o + 2), brk: b.readFloatLE(o + 10), drs: w >= 60 && b[o + 18] > 0 };
}
/**
 * Your car's ERS: stored energy, deploy mode, harvested and deployed this lap (joules) and MGU-K power (watts). The
 * 2026 format (59-byte records) inserts a field after the harvest: the energy you may deploy this lap (6.4 MJ in the
 * garage, for one), which moves deployed-this-lap along by four bytes.
 */
function playerStatus(b, L, p) {
  const w = stride(b, L, 55); const o = HEADER + p * w; const wide = w >= 59; if (o + (wide ? 58 : 54) > b.length) return null;
  return { mguk: b.readFloatLE(o + 33), ers: b.readFloatLE(o + 37), mode: b[o + 41], harv: b.readFloatLE(o + 42) + b.readFloatLE(o + 46),
    dep: b.readFloatLE(o + (wide ? 54 : 50)), limit: wide ? b.readFloatLE(o + 50) : null };
}
/** Every car's status: tyre (visual compound, age in laps), fuel in the tank (kg) and ERS deployed this lap (J). */
function allTyres(b, L) {
  const out = []; const w = stride(b, L, 55); const wide = w >= 59;
  for (let i = 0; i < L.cars; i++) {
    const o = HEADER + i * w; if (o + (wide ? 58 : 54) > b.length) break;
    out.push({ c: b[o + 26], age: b[o + 27], fuel: b.readFloatLE(o + 5), dep: b.readFloatLE(o + (wide ? 54 : 50)), mode: b[o + 41], ers: b.readFloatLE(o + 37), drsOk: b[o + 22], flag: b.readInt8(o + 28) });
  }
  return out;
}
/** Lap data: each car's race position, current lap, grid slot, result status and whether it is in the pit lane. */
function parseLapData(b, L) {
  // a gap's milliseconds part is under a minute: just after a pass the game can send a small negative one, which reads as
  // 65 s (it wraps round); it's taken as level instead
  const gap = (ms, min) => ms >= 60000 ? 0 : ms + min * 60000;
  const out = [];
  for (let i = 0; i < L.cars; i++) {
    const o = HEADER + i * 57; if (o + 57 > b.length) break;
    out.push({ pos: b[o + 32], lap: b[o + 33], grid: b[o + 43], status: b[o + 45], pit: b[o + 34] > 0 || b[o + 46] > 0, dist: b.readFloatLE(o + 20), invalid: b[o + 37] > 0, lead: gap(b.readUInt16LE(o + 17), b[o + 19]), front: gap(b.readUInt16LE(o + 14), b[o + 16]),
      last: b.readUInt32LE(o), cur: b.readUInt32LE(o + 4), s1: b.readUInt16LE(o + 8) + b[o + 10] * 60000, s2: b.readUInt16LE(o + 11) + b[o + 13] * 60000, sector: b[o + 36], stops: b[o + 35], ds: b[o + 44], pen: b[o + 38], warn: b[o + 39], stopMs: b.readUInt16LE(o + 49) });
  }
  return out;
}
/** Car damage: each car's bodywork damage (front wings, rear wing, floor, diffuser, sidepods), in percent points added up. */
function parseBodyDamage(b, L) {
  const out = []; const w = stride(b, L, 46);
  for (let i = 0; i < L.cars; i++) { const o = HEADER + i * w; if (o + 34 > b.length) break; out.push(b[o + 28] + b[o + 29] + b[o + 30] + b[o + 31] + b[o + 32] + b[o + 33]); }
  return out;
}
/** Car damage: each car's front wing, in percent (the worse of its two sides). */
function parseFrontWings(b, L) {
  const out = []; const w = stride(b, L, 46);
  for (let i = 0; i < L.cars; i++) { const o = HEADER + i * w; if (o + 30 > b.length) break; out.push(Math.max(b[o + 28], b[o + 29])); }
  return out;
}
/** Car damage, your car part by part (percent): tyres and brakes (RL, RR, FL, FR), the wings, floor, diffuser and
 *  sidepods, DRS and ERS faults, gearbox and engine. For the race engineer. */
function parseMyDamage(b, L, i) {
  const w = stride(b, L, 46); const o = HEADER + i * w; if (i == null || o + 46 > b.length) return null;
  const q = (k) => [b[o + k], b[o + k + 1], b[o + k + 2], b[o + k + 3]];
  return { tyre: q(16), brake: q(20), fl: b[o + 28], fr: b[o + 29], rw: b[o + 30], floor: b[o + 31], diff: b[o + 32], side: b[o + 33], drs: b[o + 34], ers: b[o + 35], gb: b[o + 36], eng: b[o + 37], blown: b[o + 44], seized: b[o + 45] };
}
/** Car damage: each car's power unit and gearbox, in percent worn (gearbox and engine damage, then the MGU-H, energy
 *  store, control electronics, engine, MGU-K and turbocharger wear), for My Team's car development. */
function parsePuWear(b, L) {
  const out = []; const w = stride(b, L, 46);
  for (let i = 0; i < L.cars; i++) { const o = HEADER + i * w; if (o + 44 > b.length) break; out.push({ gb: b[o + 36], eng: b[o + 37], mguh: b[o + 38], es: b[o + 39], ce: b[o + 40], ice: b[o + 41], mguk: b[o + 42], tc: b[o + 43] }); }
  return out;
}
/** Car damage: the most worn of each car's four tyres, in percent. */
function parseWear(b, L) {
  const out = []; const w = stride(b, L, 46);
  for (let i = 0; i < L.cars; i++) {
    const o = HEADER + i * w; if (o + 16 > b.length) break;
    out.push(Math.max(b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8), b.readFloatLE(o + 12)));
  }
  return out;
}
/**
 * Tyre sets: one car's 20 sets (13 dry, 7 wet) as the game tracks them: compound, wear (%), still available (or
 * returned), the session the game meant it for, its life, the lap time it gives up to a new set (ms), and whether it is
 * on the car. Each record is 10 bytes; the size is worked out from the packet length in case a format changes it.
 */
function parseTyreSets(b) {
  if (b.length < HEADER + 1 + 20 * 10) return null;
  const w = Math.floor((b.length - HEADER - 2) / 20); const sets = [];
  for (let k = 0; k < 20; k++) {
    const o = HEADER + 1 + k * w;
    sets.push({ c: b[o + 1], actual: b[o], wear: b[o + 2], avail: !!b[o + 3], rec: b[o + 4], life: b[o + 5], usable: b[o + 6], delta: b.readInt16LE(o + 7), fitted: !!b[o + 9] });
  }
  return { car: b[HEADER], sets, fitted: b[HEADER + 1 + 20 * w] };
}
function parseHistory(b) {
  if (b.length < 1460) return null;
  const car = b[HEADER], n = Math.min(b[HEADER + 1], 100), ns = Math.min(b[HEADER + 2], 8);
  const laps = [];
  for (let k = 0; k < n; k++) {
    const o = HEADER + 7 + k * 14; const ms = b.readUInt32LE(o);
    const sec = (at) => b.readUInt16LE(at) + b[at + 2] * 60000;
    // [lap time, lap valid, sector 1, sector 2, sector 3, validity flags (bit 1-3: each sector)]
    if (ms) laps.push([ms, b[o + 13] & 1, sec(o + 4), sec(o + 7), sec(o + 10), b[o + 13]]);
  }
  const stints = [];
  for (let k = 0; k < ns; k++) { const o = HEADER + 7 + 1400 + k * 3; stints.push({ end: b[o], actual: b[o + 1], visual: b[o + 2] }); }
  return { car, laps, stints };
}

/*
  A session saved mid-way and carried on later comes back from the game as a new session (a new id), started where you
  left it. It's the same session to Pitwall: the game's session link stays the same, so the new one takes over what the
  unfinished one had gathered (contact, penalties, passes, wear, fuel, safety cars, laps, the starting grid). While a
  race or qualifying is running that is also kept on disk (stash), so closing Pitwall in between loses nothing.
*/
const CARRY = ['laps', 'stints', 'penalties', 'retirements', 'collisions', 'overtakes', 'swaps', 'damage', 'wear', 'fuel', 'dep', 'sc', 'leadFin', 'traces', 'grid0', 'gridSent', 'tyreSets'];
const sameSession = (a, b) => !!a && !!b && a.track === b.track && a.sessionType === b.sessionType && a.sessionLink === b.sessionLink && a.sessionLink > 0;
module.exports = function createTelemetry({ onResult, onStatus, onLive = () => {}, onButtons = null, stash = null, setLog = null }) {
  let sock = null; let cfg = { enabled: false, port: 20778 };
  const st = { listening: false, error: null, packets: 0, lastAt: null, format: null, session: null };
  const sessions = new Map();
  /*
    The laps on each of your tyre sets, across the whole weekend. The game's tyre age starts again in every session, so
    a set run in FP1 shows as new in FP2 and a scrubbed set fitted in the race as fresh. Each lap you finish is put down
    to the set on the car (by its place in the game's list of 20, which stays the same all weekend), session by
    session (by the game's session link, so a session saved and carried on later is still one). Kept on disk until the
    weekend changes. A lap driven again after a flashback replaces the one it undid.
  */
  let book = null; try { book = setLog?.load() || null; } catch { book = null; }
  const setKey = (s) => s.info.sessionLink > 0 ? 'L' + s.info.sessionLink : 'U' + s.uid;
  const setBook = (s) => {
    const W = s.info?.weekendLink || 0;
    if (!W) return (s.setBook ||= {}); // no weekend to link to (time trial and the like): this session only
    if (!book || book.weekend !== W) book = { weekend: W, sessions: {} };
    return book.sessions;
  };
  function logSetLap(s, lapNo) {
    const f = s.tyreSets?.fitted; if (!s.info || !(f >= 0 && f < 20) || !(lapNo > 0)) return;
    const B = setBook(s); (B[setKey(s)] ||= { type: s.info.sessionType, laps: {} }).laps[lapNo] = f;
    if (B === book?.sessions && setLog) try { setLog.save(book); } catch { /* the next lap will try again */ }
  }
  /** Laps on each set this weekend: { idx: { laps, before } } (before: in earlier sessions). */
  function setLaps(s) {
    if (!s.info) return {};
    const B = setBook(s), me = setKey(s); const now = {}, prev = {};
    for (const [k, S] of Object.entries(B)) for (const i of Object.values(S.laps || {})) { const o = k === me ? now : prev; o[i] = (o[i] || 0) + 1; }
    const out = {};
    for (let i = 0; i < 20; i++) {
      // a set the game shows unworn and that hasn't run in this session is new (a session restarted after it was used)
      let before = prev[i] || 0; if (before && s.tyreSets?.sets?.[i]?.wear === 0 && !now[i]) before = 0;
      const laps = before + (now[i] || 0); if (laps) out[i] = { laps, before };
    }
    return out;
  }
  const status = () => ({ ...cfg, ...st });
  let statusTimer = null;
  const pushStatus = () => { if (statusTimer) return; statusTimer = setTimeout(() => { statusTimer = null; onStatus(status()); }, 1000); };
  const sessionOf = (h) => {
    let s = sessions.get(h.uid);
    if (!s) {
      s = { uid: h.uid, format: h.format, info: null, parts: null, laps: {}, stints: {}, penalties: [], retirements: [], final: null, timer: null, sent: false, seen: Date.now(),
        curLap: [], wearNow: [], wear: {}, gridSent: false, pos: [], collisions: [], pit: [], live: [], overtakes: [], swaps: [], lead: [], leadFin: [],
        body: null, damage: [], sc: { now: 0, sc: 0, vsc: 0, periods: [] }, fuel: {}, dep: {}, depMax: [] };
      sessions.set(h.uid, s);
      for (const [k, v] of sessions) if (Date.now() - v.seen > 6 * 3600e3) sessions.delete(k); // forget sessions from hours ago
    }
    s.player = h.player; s.seen = Date.now();
    return s;
  };
  // Every pass as it happens, anywhere on the lap: two cars swapping places between one lap data packet and the next
  // (the game sends them many times a second). The game's own overtake event stands in if a session never shows a
  // swap. Passes in or out of the pit lane, or of a car that has stopped, don't count. A pass counts once it has held
  // for 2 s: retaken sooner, it was the timing flickering and both cancel out; retaken later, the two are racing
  // wheel to wheel and both count.
  const FLICKER = 2;
  function pass(s, list, a, b, t) {
    if (a === b || a == null || b == null || s.pit[a] || s.pit[b] || s.live[a] === false || s.live[b] === false) return;
    for (let k = list.length - 1; k >= 0 && t - list[k].t < FLICKER; k--) {
      const x = list[k];
      if (x.a === b && x.b === a) { list.splice(k, 1); return; } // straight back again: noise
      if (x.a === a && x.b === b) return; // the same pass, reported twice
    }
    list.push({ a, b, t, lap: s.curLap[a] || 0 });
  }
  // In the pit lane, for measuring laps: the game's pit flags, but only below 90 km/h (every pit lane's limit is 80 or
  // less). The flags can flicker on for a moment out on track, at full speed, on the laps after leaving the garage (seen
  // in practice and qualifying), and a lap with one of those was being thrown away as if it had been through the pits.
  const inPits = (c, spd) => !!c?.pit && !(spd > 90);
  // Your car only: every lap data packet adds a sample (throttle, brake, speed, ERS store, mode, deployed
  // and harvested so far this lap, MGU-K power, position) to the 20 m slice of the lap you're in.
  function logErs(s, c) {
    const pit = inPits(c, s.tel?.spd);
    if (pit && c.lap) ((s.ers ||= {})[c.lap] ||= { bins: {}, invalid: false }).pit = true; // a stop: not a lap to measure the race on
    if (!c || !s.tel || !s.stat || c.dist < 0 || pit || !c.lap) return;
    const kb = Math.floor(c.dist / ERS_BIN); const E = s.ersPos;
    // a flashback: what was driven after the point it went back to never happened; the lap is rebuilt from there
    if (E && (c.lap < E.lap || (c.lap === E.lap && kb < E.k))) {
      for (const L of Object.keys(s.ers || {})) if (+L > c.lap) delete s.ers[L];
      const cur = s.ers?.[c.lap]; if (cur) for (const b of Object.keys(cur.bins)) if (+b >= kb) delete cur.bins[b];
    }
    s.ersPos = { lap: c.lap, k: kb };
    const lap = (s.ers ||= {})[c.lap] ||= { bins: {}, invalid: false };
    const o = lap.bins[kb] ||= { n: 0, thr: 0, brk: 0, spd: 0, ers: 0, pw: 0, nm: 0, x: 0, z: 0, modes: {} };
    o.n++; o.thr += s.tel.thr; o.brk += s.tel.brk; o.spd += s.tel.spd; o.ers += s.stat.ers; o.pw += s.stat.mguk;
    o.dep = s.stat.dep; o.harv = s.stat.harv; if (s.stat.limit) o.limit = s.stat.limit; o.modes[s.stat.mode] = (o.modes[s.stat.mode] || 0) + 1;
    // DRS (or, under the 2026 rules, straight-mode aero) open, and within a second of the car ahead (the slipstream):
    // kept apart, since which one matters depends on the season's rules
    if (s.tel.drs) o.drs = 1;
    if (c.front > 0 && c.front < 1000) o.close = 1;
    if (s.mot) { o.nm++; o.x += s.mot.x; o.z += s.mot.z; }
    if (c.invalid) lap.invalid = true;
  }
  /** The ERS profile, packed: per lap one array per measure (one value per slice), and the track outline. */
  function packErs(s) {
    if (!s.ers || !s.info?.trackLength) return null;
    const nb = Math.ceil(s.info.trackLength / ERS_BIN); const r = (v, k = 1) => v == null ? null : Math.round(v * k) / k;
    const laps = []; const mx = Array(nb).fill(0), mz = Array(nb).fill(0), mn = Array(nb).fill(0);
    for (const [lapNo, lap] of Object.entries(s.ers)) {
      const have = Object.keys(lap.bins).length; if (have < nb * 0.8) continue; // a partial lap (out-lap, or the session ended)
      const col = (fn) => Array.from({ length: nb }, (_, i) => { const o = lap.bins[i]; return o ? fn(o) : null; });
      laps.push({ lap: +lapNo, invalid: lap.invalid, ...(lap.pit ? { pit: true } : {}),
        thr: col(o => Math.round(o.thr / o.n * 100)), brk: col(o => Math.round(o.brk / o.n * 100)), spd: col(o => Math.round(o.spd / o.n)),
        ers: col(o => Math.round(o.ers / o.n / 1000)), dep: col(o => Math.round(o.dep / 1000)), limit: col(o => o.limit ? Math.round(o.limit / 1000) : null), harv: col(o => Math.round(o.harv / 1000)), pw: col(o => Math.round(o.pw / o.n / 1000)),
        mode: col(o => +Object.entries(o.modes).sort((a, b) => b[1] - a[1])[0][0]), drs: col(o => o.drs ? 1 : 0), close: col(o => o.close ? 1 : 0) });
      for (let i = 0; i < nb; i++) { const o = lap.bins[i]; if (o?.nm) { mx[i] += o.x / o.nm; mz[i] += o.z / o.nm; mn[i]++; } }
    }
    if (!laps.length) return null;
    const diag = s.diag ? { format: s.diag.format, player: s.diag.player, lens: s.diag.lens, raw: s.diag.raw } : null;
    // v: how this version reads the packets (3: the 2026 record sizes and status layout)
    return { v: 3, player: s.player, bin: ERS_BIN, length: s.info.trackLength, laps, diag, map: mx.map((x, i) => mn[i] ? [r(x / mn[i], 10), r(mz[i] / mn[i], 10)] : null) };
  }
  /** In a race: your battery now (every second), and the whole profile when a new lap starts. */
  function live(s, c) {
    if (!c || !ersSession(s.info)) return; // every session of the weekend: practice and qualifying get their own dashboard
    const now = Date.now(); const newLap = c.lap !== s.liveLap;
    if (!newLap && now - (s.liveAt || 0) < LIVE_MS) return;
    s.liveAt = now;
    const msg = { uid: s.uid, format: s.format, sessionType: s.info.sessionType, track: s.info.track, weekend: s.info.weekend, link: s.info.sessionLink, totalLaps: s.info.totalLaps, timeLeft: s.info.timeLeft ?? null, duration: s.info.duration ?? null,
      lap: c.lap, dist: Math.round(c.dist), pit: !!c.pit, red: !!s.red, clock: Math.round((s.clock || 0) * 10) / 10, store: s.stat ? Math.round(s.stat.ers / 1000) : null, mode: s.stat?.mode ?? null,
      dep: s.stat ? Math.round(s.stat.dep / 1000) : null, limit: s.stat?.limit ? Math.round(s.stat.limit / 1000) : null, at: new Date().toISOString() };
    if (newLap) { s.liveLap = c.lap; msg.pack = packErs(s); }
    // the whole field: running order, gaps, tyres, sectors and each car's recent laps (from the lap history)
    const n = s.parts?.length ? Math.max(...s.parts.map(p => p.idx)) + 1 : 0;
    msg.parts = (s.parts || []).map(p => ({ idx: p.idx, name: p.name, number: p.number, team: p.team, driver: p.driver, myTeam: p.myTeam, ai: p.ai }));
    msg.field = (s.field || []).slice(0, n).map((x, i) => ({ i, pos: x.pos, lap: x.lap, last: x.last, cur: x.cur, s1: x.s1, s2: x.s2, sector: x.sector, gapF: x.front, gapL: x.lead, pit: x.pit, st: x.status, stops: x.stops, stopMs: s.stopMs?.[i] || 0, fw: s.fwing?.[i] ?? null, dist: Math.round(x.dist),
      c: s.tyres?.[i]?.c ?? null, age: s.tyres?.[i]?.age ?? null, fuel: s.tyres?.[i]?.fuel != null ? Math.round(s.tyres[i].fuel * 10) / 10 : null, fuelLaps: (s.fuel[i] || []).slice(-8), fuelN: (s.fuel[i] || []).length, wear: s.wearNow?.[i] != null ? Math.round(s.wearNow[i] * 10) / 10 : null, laps: (s.laps[i] || []).slice(-6), nLaps: (s.laps[i] || []).length,
      stints: s.stints[i]?.length ? s.stints[i].map(t => [t.visual, t.end]) : null, ...bests(s.laps[i]), ds: x.ds, inv: !!x.invalid, pen: x.pen || 0, warn: x.warn || 0 }));
    // every car's place on the map and the way it's going (decimetres, decimetres a second), with the session's clock (ms): for the 3D replay
    const dm = (v) => Math.round((v || 0) * 10); msg.mot = s.motAll ? { k: Math.round((s.clock || 0) * 1000), at: s.motAll.slice(0, n).map(m => m && isFinite(m.x) ? [dm(m.x), dm(m.z), dm(m.vx), dm(m.vz)] : 0),
      // what the onboard view shows: speed, gear, revs (hundreds), throttle, brake and steering (%), DRS open, DRS allowed, battery (% of 4 MJ), ERS mode
      x: s.telAll ? s.motAll.slice(0, n).map((m, i) => { const q = s.telAll[i], e = s.tyres?.[i] || {}; const pc = (v) => Math.round((v || 0) * 100); return q ? [q.spd, q.gear, Math.round(q.rpm / 100), pc(q.thr), pc(q.brk), pc(q.str), q.drs ? 1 : 0, e.drsOk ? 1 : 0, isFinite(e.ers) ? Math.round(e.ers / 4e4) : -1, e.mode ?? -1, ...(s.tel2?.[i] ? [aeroOf(s.info, s.tel2[i], s.field?.[i]?.dist || 0), s.tel2[i].ot] : [])] : 0; }) : null, // (the last two in the 2026 format: the wings, and Overtake)
      flag: s.red ? 2 : (s.tyres || []).slice(0, n).some(x => x.flag === 3) ? 1 : 0, q: s.quick?.length ? packQuick(s.quick, n) : null } : null; // (flag: 1 a yellow somewhere, 2 red; q: everything since the last message, five times a second)
    s.quick = [];
    msg.sc = s.sc.now; msg.scPeriods = s.sc.periods; msg.weather = s.info.weather; msg.player = s.player; msg.tyreSets = withSetLaps(s); msg.setup = s.setup || null; // (setup: the setup advisor)
    msg.myDmg = s.myDmg || null; // your car's damage, part by part
    msg.recentColl = s.collisions.slice(-8); msg.recentPens = s.penalties.slice(-10); // contact and penalties, for the race engineer
    // your own last contacts (a busy first lap can push them out of the last 8), with which cars were damaged by each
    msg.myColl = s.collisions.filter(x => x.a === s.player || x.b === s.player).slice(-4).map(x => ({ ...x, dmg: [...new Set(s.damage.filter(d => (d.car === x.a || d.car === x.b) && d.t >= x.t - 0.2 && d.t <= x.t + 1).map(d => d.car))] }));
    onLive(msg);
  }
  /*
    Contact where one car had already lost it: it spun in the 6 seconds before (and not because of the hit), or it was
    crawling at under 45% of its own best lap's speed at that spot while the other was near its usual speed. That car
    is `lost` (spun: from a spin), and the other had nowhere to go, whoever the stewards blame.
  */
  function lostBefore(s, a, b, t) {
    const spun = (i) => { const f = s.spin?.from[i]; return f != null && f <= t + 0.1 && t - f < 6 && t - (s.spin.last[i] ?? -99) < 3; };
    const sa = spun(a), sb = spun(b);
    if (sa !== sb) return { lost: sa ? a : b, spun: true };
    if (sa && sb) return {};
    const ref = (i) => { const bin = s.traces?.[i]?.best?.bins?.[Math.floor((s.distNow?.[i] ?? -1) / TRACE_BIN)]; return bin?.[0] ? bin[1] / bin[0] : null; };
    const va = s.telAll?.[a]?.spd, vb = s.telAll?.[b]?.spd, ra = ref(a), rb = ref(b);
    if (va == null || vb == null || !ra || !rb) return {};
    if (va < 0.45 * ra && vb >= 0.75 * rb && vb > 80) return { lost: a, spun: false };
    if (vb < 0.45 * rb && va >= 0.75 * ra && va > 80) return { lost: b, spun: false };
    return {};
  }
  // Every car, every lap: speed, throttle, brake and place on the map in 50 m slices, for the fastest-lap head to head.
  // A lap is followed as it's driven and kept only if it ran from the line to the line on track: an out-lap, a lap
  // into or out of the pits, a trip to the garage or a lap left invalid is dropped. A session started on a flying lap
  // counts from where the car joins, just after the line. A flashback doesn't lose the lap: what was driven after the
  // point it went back to is wiped and driven again, so the lap is rebuilt as it was finally driven (back across the
  // line too: the lap before carries on, and a lap kept from it is taken back). Validity is the game's own flag, which
  // a flashback to before the moment that cost the lap clears. The quickest lap per car goes out with the result,
  // timed by the game's own last-lap time.
  // a lap recorded from the line to the line: every 50 m slice but the last, nearly all of them, from the start
  const wholeLap = (L1, n) => n > 1 && L1.bins.length >= n - 1 && L1.bins.slice(0, n - 1).filter(Boolean).length >= (n - 1) * 0.92 && L1.d0 < 250;
  function logTraces(s, lap) {
    if (!s.telAll) return; const T = s.traces ||= {}; const n = Math.ceil((s.info?.trackLength || 0) / TRACE_BIN);
    lap.forEach((c, i) => {
      (s.distNow ||= [])[i] = c.dist; // (where each car is on the lap, for contact)
      const t = s.telAll[i]; if (!t || !c.lap) return;
      const R = T[i] ||= { cur: null, best: null, done: null, bestWas: null };
      // a flashback back across the line: the lap before carries on being rebuilt, and isn't kept until it's finished again
      if (R.cur && c.lap < R.cur.lap) {
        if (R.done?.lap === c.lap) { if (R.best?.from === R.done) R.best = R.bestWas; R.cur = R.done; R.done = null; } else R.cur = null;
      }
      if (R.cur && R.cur.lap !== c.lap) {
        const L1 = R.cur; const ms = c.last; const full = wholeLap(L1, n);
        if (c.lap === L1.lap + 1 && !L1.bad && !L1.inv && ms > 0 && full && (!R.best || ms < R.best.ms)) { R.bestWas = R.best; R.best = { lap: L1.lap, ms, bins: L1.bins.slice(0, n), from: L1 }; }
        R.done = c.lap === L1.lap + 1 ? L1 : null; R.cur = null;
      }
      if (c.status !== 2 || inPits(c, t.spd)) { R.cur = null; return; } // in the garage, stopped or in the pit lane: that lap is gone
      if (c.dist < 0) return;
      const k = Math.floor(c.dist / TRACE_BIN);
      if (!R.cur) R.cur = { lap: c.lap, bins: [], bad: false, d0: c.dist, k };
      const L1 = R.cur; L1.inv = !!c.invalid; // the game's flag as the lap stands
      // behind the furthest point reached: a flashback, which the game winds back gradually as you pick the moment. What
      // was driven past this point goes, slice by slice, and is driven again
      if (k < L1.k) L1.bins.length = k;
      L1.k = k;
      const o = L1.bins[k] ||= [0, 0, 0, 0, 0, 0]; const m = s.motAll?.[i];
      o[0]++; o[1] += t.spd; o[2] += t.thr; o[3] += t.brk; if (m) { o[4] += m.x; o[5] += m.z; }
      const e = s.tyres?.[i], w = wingsOf(s, i, c.dist); o[6] = [t.gear + 1, t.rpm / 100, isFinite(e?.ers) ? e.ers / 4e4 + 1 : 0, w.aero, w.ot, (e?.mode ?? -1) + 1]; // (as they are where the slice ends)
    });
  }
  /** The quickest lap traces so far of the session being driven (the one heard from last), for the cars asked for: the
   *  race engineer's "where am I losing time". { uid, sessionType, cars: { [i]: trace } } */
  function liveTraces(uid, idxs = []) {
    const s = (uid && sessions.get(uid)) || [...sessions.values()].filter(x => x.info).sort((a, b) => b.seen - a.seen)[0]; if (!s) return null;
    const cars = {}; for (const i of idxs) { try { const t = packTrace(s, +i); if (t) cars[i] = t; } catch { /* no lap */ } }
    return { uid: s.uid, sessionType: s.info?.sessionType ?? null, cars };
  }
  function packTrace(s, i) {
    const R = s.traces?.[i]; let B = R?.best;
    // the lap that was still going when the result came: a flying lap the session ended on as it crossed the line, or
    // one followed straight away by Return to Garage, never sees the next lap begin. It counts if it was recorded from
    // line to line and the game's own lap history has it as a finished, valid lap, timed there
    const C = R?.cur; const h = C && s.laps?.[i]?.[C.lap - 1]; const n = Math.ceil((s.info?.trackLength || 0) / TRACE_BIN);
    if (C && h && h[0] > 0 && (h[1] & 1) && !C.bad && !C.inv && wholeLap(C, n) && (!B || h[0] < B.ms)) B = { lap: C.lap, ms: h[0], bins: C.bins.slice(0, n) };
    if (!B) return null;
    const r = (v) => Math.round(v); const bins = Array.from(B.bins, x => x || null);
    const H = s.laps?.[i]?.[B.lap - 1], sec = H?.[0] === B.ms && H[2] > 0 && H[3] > 0 && H[4] > 0 ? H.slice(2, 5) : null; // (its sector times, for the lap comparison)
    return { lap: B.lap, ms: B.ms, ...(sec ? { sec } : {}), bin: TRACE_BIN, spd: bins.map(x => x ? r(x[1] / x[0]) : null), thr: bins.map(x => x ? r(x[2] / x[0] * 100) : null), brk: bins.map(x => x ? r(x[3] / x[0] * 100) : null),
      x: bins.map(x => x ? r(x[4] / x[0]) : null), z: bins.map(x => x ? r(x[5] / x[0]) : null),
      ...(bins.some(x => x?.[6]) ? { q: LAP_MORE.map((_, f) => bins.map(x => x?.[6] ? quickChar(x[6][f]) : ' ').join('')) } : {}) };
  }
  function resume(s, info) {
    let p = [...sessions.values()].find(x => x !== s && !x.sent && sameSession(x.info, info));
    if (!p && stash) { const saved = stash.load(); if (saved && sameSession(saved.info, info) && Date.now() - (saved.seen || 0) < 48 * 3600e3) p = saved; }
    if (!p) return;
    for (const k of CARRY) if (p[k] != null) s[k] = p[k];
    s.resumedFrom = p.uid; if (p.uid !== s.uid) sessions.delete(p.uid);
  }
  // what a running session has gathered, kept on disk now and then, so a save resumed after Pitwall was closed carries on
  function stashNow(s, force) {
    if (!stash || !s.info || s.sent || !(raceType(s.info.sessionType) || (s.info.sessionType >= 5 && s.info.sessionType <= 14))) return;
    if (!force && Date.now() - (s.stashedAt || 0) < 30e3) return; s.stashedAt = Date.now();
    const keep = { uid: s.uid, seen: Date.now(), info: s.info };
    for (const k of CARRY) if (s[k] != null) keep[k] = k === 'traces' ? Object.fromEntries(Object.entries(s.traces).map(([i, R]) => [i, { best: R.best && { lap: R.best.lap, ms: R.best.ms, bins: R.best.bins } }])) : s[k];
    try { stash.save(keep); } catch { /* the next try will do */ }
  }
  /** The game's tyre sets, each with the laps it has done this weekend (laps, and before: in earlier sessions). */
  function withSetLaps(s) {
    if (!s.tyreSets) return null; const SL = setLaps(s);
    return { ...s.tyreSets, sets: s.tyreSets.sets.map((x, k) => ({ ...x, laps: SL[k]?.laps || 0, before: SL[k]?.before || 0 })) };
  }
  function emit(s) {
    if (s.sent || !s.final || !s.info) return;
    s.sent = true; if (stash) try { stash.clear(); } catch { /* nothing kept */ }
    const parts = s.parts || [];
    // the lap that was running at the end
    s.curLap.forEach((lap, i) => { if (lap && s.wearNow[i] != null && (s.wear[i] ||= [])[lap - 1] == null) s.wear[i][lap - 1] = Math.round(s.wearNow[i] * 10) / 10; });
    // contact and what came of it: damage within a second of it, a retirement within a lap of it
    for (const x of s.collisions) {
      x.dmg = [...new Set(s.damage.filter(d => (d.car === x.a || d.car === x.b) && d.t >= x.t - 0.2 && d.t <= x.t + 1).map(d => d.car))];
      x.out = null;
    }
    // a retirement is put down to the last contact that car had, if it came within a lap of it
    for (const r of s.retirements) { if (r.t == null) continue; const x = s.collisions.filter(o => (o.a === r.car || o.b === r.car) && o.t <= r.t && r.lap <= o.lap + 1).pop(); if (x) x.out = r.car; }
    const open = s.sc.periods[s.sc.periods.length - 1]; if (open && open.to == null) open.to = s.curLap[s.player] || null;
    const cars = s.final.filter(x => x.position > 0).map(x0 => {
      let x = x0; const p = parts.find(q => q.idx === x.idx) || {};
      // the stint still running at the flag (or when the car stopped) ends on lap 255: it really ends on the car's last lap
      const stints = (s.stints[x.idx]?.length ? s.stints[x.idx] : x.stints).map(t => ({ ...t, end: Math.min(t.end, x.laps || t.end) }));
      if (s.grid0?.[x.idx]) x = { ...x, grid: s.grid0[x.idx] }; // the grid as the race started, not where a save resumed it
      return { ...x, name: p.name || '', number: p.number || 0, team: p.team ?? null, myTeam: !!p.myTeam, ai: p.ai !== false, driver: p.driver ?? null,
        lapTimes: s.laps[x.idx] || [], trace: packTrace(s, x.idx), stints, wear: s.wear[x.idx] || [], fuel: s.fuel[x.idx] || [], ersDep: s.dep[x.idx] || [], leadGap: s.leadFin[x.idx] ?? null, pu: s.pu?.[x.idx] || null };
    });
    onResult({ key: `${s.uid}:${s.info.sessionType}`, uid: s.uid, format: s.format, at: new Date().toISOString(), player: s.player, ...s.info, cars, resumed: !!(s.resumedFrom || s.resumed), gridKnown: !!s.grid0,
      penaltyEvents: s.penalties, retirements: s.retirements, collisions: s.collisions,
      tyreSets: withSetLaps(s),
      safetyCars: Math.max(s.info.safetyCars || 0, s.sc.sc), virtualSafetyCars: Math.max(s.info.virtualSafetyCars || 0, s.sc.vsc), scPeriods: s.sc.periods,
      overtakes: s.swaps.length ? s.swaps : s.overtakes, passSource: s.swaps.length ? 'positions' : s.overtakes.length ? 'event' : null,
      ers: ersSession(s.info) ? packErs(s) : null });
  }
  function onPacket(b) {
    if (b.length < HEADER) return;
    const h = header(b);
    if (h.format < 2025 || h.format > 2030) return; // not F1 25
    st.packets++; st.lastAt = new Date().toISOString(); st.format = h.format;
    const L = layout(h.format);
    if (!Object.values(PACKET).includes(h.type)) { pushStatus(); return; }
    const s = sessionOf(h); s.clock = h.time;
    if (h.type === PACKET.SESSION) {
      const info = parseSession(b); if (!info) return;
      if (!s.info) resume(s, info);
      s.info = info; st.session = { track: info.track, sessionType: info.sessionType, gameMode: info.gameMode };
      // safety cars, counted as they come out (the game's own count at the end has been seen to stay at zero)
      const sc = info.safetyCarNow === 1 || info.safetyCarNow === 2 ? info.safetyCarNow : 0;
      if (sc !== s.sc.now) {
        const lap = s.curLap[h.player] || 0; const open = s.sc.periods[s.sc.periods.length - 1];
        if (open && open.to == null) open.to = lap;
        if (sc) { s.sc[sc === 1 ? 'sc' : 'vsc']++; s.sc.periods.push({ kind: sc === 1 ? 'sc' : 'vsc', from: lap, to: null }); }
        s.sc.now = sc;
      }
    } else if (h.type === PACKET.PARTICIPANTS) {
      // keep every car seen this session: a later packet may leave some out
      const byIdx = new Map((s.parts || []).map(p => [p.idx, p]));
      for (const p of parseParticipants(b, L)) byIdx.set(p.idx, p);
      s.parts = [...byIdx.values()].sort((a, b) => a.idx - b.idx); st.old = oldFormat(s); // (old: 2026 cars sent in the 2025 format)
    }
    if (ersSession(s.info) && (h.type === PACKET.MOTION || h.type === PACKET.TELEMETRY || h.type === PACKET.STATUS || h.type === PACKET.LAP)) {
      // a few whole packets, 20 s apart, while you're on track and flat out (not in the garage), for the diagnostics
      const D = s.diag ||= { format: h.format, player: h.player, lens: {}, raw: {}, last: {} };
      D.lens[h.type] = b.length; D.player = h.player;
      const list = D.raw[h.type] ||= [];
      if (list.length < 4 && h.time - (D.last[h.type] ?? -99) > 20 && (s.tel?.spd || 0) > 150 && !s.pit[h.player]) { D.last[h.type] = h.time; list.push({ t: Math.round(h.time * 10) / 10, b64: b.toString('base64') }); }
    }
    if (h.type === PACKET.MOTION) {
      s.mot = playerMotion(b, L, h.player) || s.mot; s.motAll = allMotion(b, L);
      // when each car's latest spin began (a new one after 2 s without), for telling who had lost it before contact
      const sp = s.spin ||= { from: [], last: [] };
      s.motAll.forEach((m, i) => { if (!m.spin) return; if (!(h.time - (sp.last[i] ?? -99) < 2)) sp.from[i] = h.time; sp.last[i] = h.time; });
    }
    else if (h.type === PACKET.TELEMETRY) { s.tel = playerTelemetry(b, L, h.player) || s.tel; s.telAll = allTelemetry(b, L); logQuick(s); }
    else if (h.type === PACKET.TELEMETRY2) s.tel2 = allTelemetry2(b, L);
    else if (h.type === PACKET.STATUS) { s.stat = playerStatus(b, L, h.player) || s.stat; s.tyres = allTyres(b, L); s.tyres.forEach((x, i) => { if (isFinite(x.dep)) s.depMax[i] = Math.max(s.depMax[i] || 0, x.dep); }); }
    else if (h.type === PACKET.TYRE_SETS) { const x = parseTyreSets(b); if (x && x.car === h.player) s.tyreSets = { sets: x.sets, fitted: x.fitted }; }
    else if (h.type === PACKET.HISTORY) { const x = parseHistory(b); if (x) { s.laps[x.car] = x.laps; s.stints[x.car] = x.stints; } }
    else if (h.type === PACKET.SETUPS) { const x = parseSetup(b, L, h.player); if (x) s.setup = x; } // setup advisor
    else if (h.type === PACKET.DAMAGE) {
      s.wearNow = parseWear(b, L); s.pu = parsePuWear(b, L); s.myDmg = parseMyDamage(b, L, h.player);
      const body = parseBodyDamage(b, L); s.fwing = parseFrontWings(b, L); // (a new front wing at a stop, in the 3D replay)
      if (s.body) body.forEach((v, i) => { if (v - (s.body[i] || 0) >= 2) s.damage.push({ car: i, t: h.time }); });
      s.body = body;
    }
    else if (h.type === PACKET.LAP) {
      const lap = parseLapData(b, L); s.field = lap; s.stopMs ||= []; lap.forEach((c, i) => { if (c.stopMs > 0) s.stopMs[i] = c.stopMs; }); // (how long each car's last stop had it standing: the game's own timer)
      const before = s.pos.slice();
      lap.forEach((c, i) => {
        // a new lap: note the tyre wear at the end of the one just finished
        if (s.curLap[i] && c.lap > s.curLap[i] && s.wearNow[i] != null) (s.wear[i] ||= [])[s.curLap[i] - 1] = Math.round(s.wearNow[i] * 10) / 10;
        if (i === s.player && s.curLap[i] && c.lap > s.curLap[i]) logSetLap(s, s.curLap[i]); // the set it was driven on
        if (s.curLap[i] && c.lap > s.curLap[i] && s.tyres?.[i]) {
          const T = s.tyres[i]; if (isFinite(T.fuel) && T.fuel >= 0 && T.fuel < 200) (s.fuel[i] ||= [])[s.curLap[i] - 1] = Math.round(T.fuel * 100) / 100;
          if (s.depMax[i]) (s.dep[i] ||= [])[s.curLap[i] - 1] = Math.round(s.depMax[i] / 1000);
          s.depMax[i] = 0;
        }
        s.curLap[i] = c.lap; s.pos[i] = c.pos; s.pit[i] = c.pit; s.live[i] = c.status === 2;
        // the gap to the leader as the car takes the flag (the game's own interval, so a lapped car has one too)
        if (c.status === 2 && c.lead) s.lead[i] = c.lead;
        else if (c.status === 3 && s.leadFin[i] == null) s.leadFin[i] = c.lead || s.lead[i] || null;
      });
      // a red flag ends when most of the field is out of the pits and up to speed again
      if (s.red && s.telAll) { const on = lap.filter((c, i) => c.status === 2); if (on.length && on.filter(c => !c.pit && (s.telAll[lap.indexOf(c)]?.spd || 0) > 60).length > on.length / 2) s.red = false; }
      if (ersSession(s.info)) { logErs(s, lap[h.player]); live(s, lap[h.player]); logTraces(s, lap); }
      stashNow(s);
      // two cars that swapped places since the last packet (a stand-in for the overtake event)
      const race = s.info && (s.info.sessionType === 15 || s.info.sessionType === 16);
      if (race) lap.forEach((c, i) => {
        const was = before[i]; if (!was || !c.pos || c.pos >= was) return;
        const j = lap.findIndex((o, k) => k !== i && before[k] === c.pos && o.pos === was);
        if (j >= 0) pass(s, s.swaps, i, j, h.time);
      });
      // a race or sprint has started: the starting grid settles qualifying (whoever was eliminated, whatever was simulated)
      const n = s.parts?.length || 0;
      // a race carried on from a save starts with cars past lap 1: its grid fields are where you saved, not the grid
      if (!s.gridSent && s.info && raceType(s.info.sessionType) && lap.some(c => c.lap > 1)) { s.gridSent = true; s.resumed = true; }
      if (!s.gridSent && s.info && (s.info.sessionType === 15 || s.info.sessionType === 16) && n && lap.slice(0, n).every(c => c.grid > 0)) {
        s.gridSent = true; s.grid0 = Object.fromEntries(lap.slice(0, n).map((c, i) => [i, c.grid]));
        onResult({ kind: 'grid', key: `${s.uid}:grid`, uid: s.uid, at: new Date().toISOString(), player: s.player, ...s.info,
          cars: s.parts.map(p => ({ idx: p.idx, name: p.name, number: p.number, team: p.team, grid: lap[p.idx]?.grid || 0 })) });
      }
    }
    else if (h.type === PACKET.EVENT) {
      const code = b.toString('ascii', HEADER, HEADER + 4);
      if (code === 'PENA' && b.length >= HEADER + 11) s.penalties.push({ type: b[33], infringement: b[34], car: b[35], other: b[36], time: b[37], lap: b[38], places: b[39], t: h.time });
      else if (code === 'COLL' && b.length >= HEADER + 6) {
        // the game reports contact every frame it lasts: keep one per pair every 10 seconds, with who was ahead
        const a = b[33], c2 = b[34]; const last = s.collisions.find(x => ((x.a === a && x.b === c2) || (x.a === c2 && x.b === a)) && h.time - x.t < 10);
        if (!last && a !== c2) s.collisions.push({ a, b: c2, t: h.time, lap: s.curLap[a] || 0, posA: s.pos[a] || 0, posB: s.pos[c2] || 0, ...lostBefore(s, a, c2, h.time) });
      }
      else if (code === 'OVTK' && b.length >= HEADER + 6) pass(s, s.overtakes, b[33], b[34], h.time);
      else if (code === 'RTMT' && b.length >= HEADER + 6) s.retirements.push({ car: b[33], reason: b[34], t: h.time, lap: s.curLap[b[33]] || 0 });
      else if (code === 'BUTN' && b.length >= HEADER + 8) onButtons?.(b.readUInt32LE(HEADER + 4)); // buttons held (the race engineer's push to talk)
      else if (code === 'RDFL') s.red = true; // a red flag: cleared once the field is moving again
      else if (code === 'FLBK' && b.length >= HEADER + 12) {
        // a flashback: everything after the moment it went back to never happened (contact, penalties, passes, damage)
        const back = b.readFloatLE(37);
        if (isFinite(back) && back >= 0) for (const k of ['collisions', 'penalties', 'overtakes', 'swaps', 'damage', 'retirements']) s[k] = s[k].filter(x => x.t == null || x.t <= back);
      }
    } else if (h.type === PACKET.FINAL) {
      s.final = parseFinal(b, L);
      clearTimeout(s.timer); s.timer = setTimeout(() => emit(s), SETTLE_MS);
      if (ersSession(s.info)) onLive({ uid: s.uid, done: true });
    }
    pushStatus();
  }
  function stop() {
    if (sock) { try { sock.close(); } catch { } sock = null; }
    st.listening = false;
  }
  function start() {
    stop(); st.error = null;
    if (!cfg.enabled) { onStatus(status()); return status(); }
    sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('message', (b) => { try { onPacket(b); } catch (e) { st.error = 'A packet could not be read: ' + e.message; } });
    sock.on('error', (e) => { st.error = e.code === 'EADDRINUSE' ? `Port ${cfg.port} is already in use by another app. Pick another port, and forward to it.` : e.message; stop(); onStatus(status()); });
    sock.on('listening', () => { st.listening = true; onStatus(status()); });
    sock.bind(cfg.port, '0.0.0.0');
    return status();
  }
  return {
    configure(next = {}) { cfg = { enabled: !!next.enabled, port: Math.max(1024, Math.min(65535, +next.port || 20778)) }; return start(); },
    status,
    stop,
    traces: liveTraces,
    // as Pitwall closes: the session driven last is kept on disk as it stands, so a race saved and quit just before
    // carries on with everything up to the moment it was left
    flush() { const s = [...sessions.values()].filter(x => x.info && !x.sent).sort((a, b) => b.seen - a.seen)[0]; if (s) stashNow(s, true); },
    // test hook: feed a raw packet as if it arrived over the network
    _feed: onPacket,
  };
};
