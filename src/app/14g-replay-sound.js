/* Pitwall — the 3D replay's engine sound. Part of the renderer, split into files that load in order (see index.html).
   Dev mode only, and off until it's switched on. The engines are the player's own F1 25's: recordings of each maker's
   engine going through its revs (replay-3d.js reads them from the game, engine-worklet.js plays them at any revs). The
   brighter one is most of what's heard, with a little of the deeper one: clear onboard, muffled from outside and more so
   with distance, higher as a car comes and lower as it goes. The revs are the recorded ones; a race recorded before those
   were kept gets them worked out from each car's speed. The wind is made up here. Silent when paused and above 2x speed. */
'use strict';
const SND = { eng: {}, v: [], cars: {} };
const sndOn = () => !!DEV_MODE && localStorage.getItem('pw.r3sound') === '1';
const sndVol = () => { const v = parseFloat(localStorage.getItem('pw.r3vol')); return v >= 0 && v <= 1 ? v : 0.5; };
/** Silence, now: the replay was paused or left. */
function sndHush() { if (!SND.ready || SND.t == null) return; SND.t = null; SND.out.gain.setTargetAtTime(0, SND.ctx.currentTime, 0.04); }
/** Switched off: everything goes, so switching it on again starts afresh. */
function sndStop() { const C = SND.ctx; Object.assign(SND, { ctx: null, ready: false, bad: null, v: [], cars: {}, t: null, eye: null }); C?.close().catch(() => { }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) sndHush(); });
const SND_PU = { mercedes: 'mercedes', mclaren: 'mercedes', williams: 'mercedes', alpine: 'mercedes', ferrari: 'ferrari', haas: 'ferrari', cadillac: 'ferrari', redbull: 'ford', rb: 'ford', racingbulls: 'ford', astonmartin: 'honda', aston: 'honda', audi: 'renault', sauber: 'renault' };
const SND_PU25 = { mercedes: 'mercedes', mclaren: 'mercedes', williams: 'mercedes', astonmartin: 'mercedes', aston: 'mercedes', ferrari: 'ferrari', haas: 'ferrari', sauber: 'ferrari', alpine: 'renault', redbull: 'honda', rb: 'honda', racingbulls: 'honda' };
function sndName(c) { const t = String(c.team || c.root || '').toLowerCase().replace(/[^a-z]/g, ''); if (c.year >= 2026) { const p = SND_PU[t] || 'mercedes'; return p === 'honda' ? 'honda_2025' : p + '_2026'; } return (SND_PU25[t] || 'mercedes') + '_2025'; }
async function sndStart() {
  if (SND.ctx || SND.bad) return; try {
    const C = SND.ctx = new AudioContext({ latencyHint: 'interactive' }); await C.audioWorklet.addModule('app/engine-worklet.js'); SND.master = C.createGain(); const k = C.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 5; k.attack.value = 0.004; k.release.value = 0.18; SND.out = C.createGain(); SND.out.gain.value = 0; SND.master.gain.value = 0.63; SND.master.connect(k); k.connect(SND.out); SND.out.connect(C.destination); // (the volume comes last, so it's true to the slider)
    // the air and the road, onboard: made-up noise, more of it with speed
    const n = C.createBuffer(1, C.sampleRate * 3, C.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.8 + (Math.random() * 2 - 1) * 0.2; d[i] = b; } const w = C.createBufferSource(); w.buffer = n; w.loop = true; SND.windF = C.createBiquadFilter(); SND.windF.type = 'bandpass'; SND.windF.Q.value = 0.25; SND.wind = C.createGain(); SND.wind.gain.value = 0; w.connect(SND.windF).connect(SND.wind).connect(SND.master); w.start(); SND.ready = true;
  } catch (e) { console.error('sound', e); SND.bad = e.message; }
}
function sndEngine(n) { return SND.eng[n] ||= { p: window.api.replay3d.engine(n).then(r => { if (r?.ok) { const L = r3Read(r); SND.eng[n].set = r.set.map(x => ({ pcm: new Int16Array(r.bin.buffer, (r.bin.byteOffset || 0) + x.pcm[0], x.pcm[1] / 2), rpm: L.f(x.rpm) })).map(x => ({ pcm: x.pcm.slice(), rpm: x.rpm.slice() })); } else { console.error('engine', n, r?.error); SND.eng[n].bad = true; } }) }; }
/** How much of the on and the off throttle recording: hardly ever both, as two at once beat against each other. */
function sndMix(a) { const u = Math.max(0, Math.min(1, (a - 0.12) / 0.2)), w = u * u * (3 - 2 * u); return [Math.sqrt(w) * (0.55 + 0.45 * a), Math.sqrt(1 - w) * 0.5]; }
const SND_MAX = 0.22; // the loudest there is, with the slider all the way up
const SND_GEAR = [0, 125, 102, 81, 65, 54.7, 46.8, 41, 36.3], SND_PEAK = 12400; // revs for each km/h in every gear, and where they change up, for a car whose recording doesn't say
/**
 * A car's gears, from its own recording: { r (revs for each km/h in every gear), up (the revs it changes up at) }. The
 * revs are then worked out from the speed and the gear, as the ones recorded, five times a second, fall between two gears
 * during a shift.
 */
function sndBox(S, i) {
  const M = SND.box?.key === S.key + (S.more?.() || '') ? SND.box : (SND.box = { key: S.key + (S.more?.() || ''), c: {} }); if (M.c[i]) return M.c[i]; const D = S.moments?.(i) || [], R = {}, U = {};
  for (let k = 1; k < D.length - 1; k++) { const [g, rpm, v, thr] = D[k]; if (g < 1 || g > 8 || v < 50) continue; if (D[k - 1][0] === g && D[k + 1][0] === g) (R[g] ||= []).push(rpm / v); if (D[k + 1][0] === g + 1 && thr > 80) (U[g] ||= []).push(rpm); }
  const r = SND_GEAR.map((d, g) => { const m = R[g]?.length > 4 ? median(R[g]) : d; return Math.abs(m / d - 1) < 0.2 ? m : d; }), up = SND_GEAR.map((_, g) => { const L = (U[g] || []).sort((x, y) => x - y); return L.length > 2 ? Math.max(11000, Math.min(12700, L[Math.floor(L.length * 0.8)])) : SND_PEAK; }); return (M.c[i] = { r, up });
}
/** A car's revs now: from its speed and the gear it was in, or (a race recorded before those were kept) a gear worked out too. dt: s since the last time, 0 after a jump. */
function sndRevs(c, dt, jump) {
  const S = R3.src, o = SND.cars[c.i] ||= { gear: 1, thr: 0.5 }; const q = r3Doing(c.i); if (!q || !isFinite(q.spd ?? NaN)) return null; let v = q.spd, rpm, thr; const { r, up } = sndBox(S, c.i);
  if (q.rpm > 0 && q.gear != null) {
    let g = q.gear; if (q.shift && g > 0) { const [g0, g1, w] = q.shift; if (g1 === g0 + 1 && g0 > 0) g = w > 0.85 || v * r[g0] >= up[g0] ? g1 : g0; else if (g0 > 0 && g1 > 0) g = w < 0.5 ? g0 : g1; } // (a change up comes when the revs are where this driver changes up, somewhere between the two moments)
    const est = v * (r[g] || 0); rpm = g > 0 && v > 50 && Math.abs(est / q.rpm - 1) < 0.3 ? est : q.rpm; if (!jump && o.was > 0 && g > 0 && g !== o.was) o.cut = g > o.was ? 0.03 : -0.05; o.was = g; thr = (q.thr ?? 50) / 100;
  } else {
    const top = (g) => 13000 / r[g]; if (jump || o.sv == null) { o.sv = v; o.gear = 1; while (o.gear < 8 && v / top(o.gear) > 0.93) o.gear++; o.pv = null; o.acc = 0; o.wait = 0; } else o.sv += Math.max(-260 * dt, Math.min(95 * dt, (v - o.sv) * (1 - Math.exp(-dt * 12)))); v = o.sv;
    const acc = o.pv == null || dt <= 0 ? 0 : (v - o.pv) / dt; o.pv = v; o.acc += (acc - o.acc) * (1 - Math.exp(-dt * 7)); const off = o.off ? o.acc < -6 : o.acc < -16; o.off = off;
    o.wait -= dt; if (o.wait <= 0) { if (o.gear < 8 && !off && v * r[o.gear] > SND_PEAK) { o.gear++; o.wait = 0.25; o.cut = 0.03; } else if (o.gear > 1 && v < top(o.gear - 1) * (off ? 0.92 : 0.78)) { o.gear--; o.wait = 0.12; o.cut = -0.05; } }
    rpm = Math.max(v > 15 ? 8200 : 4600, v * r[o.gear]); thr = off ? 0 : Math.max(0.45, Math.min(1, 0.8 + o.acc / 25)); if (c.p?.w && v < 5) rpm = 4600;
  }
  if (o.cut > 0) { thr *= 0.6; o.cut -= dt; } else if (o.cut < 0) { thr = Math.max(thr, 0.5); o.cut = Math.min(0, o.cut + dt); } // (a lift going up, a blip coming down)
  o.thr = jump ? thr : o.thr + (thr - o.thr) * (1 - Math.exp(-dt * 18)); o.rpm = Math.max(3800, Math.min(12800, rpm)); o.spd = v; if (!isFinite(o.thr + o.rpm)) { delete SND.cars[c.i]; return null; } return o;
}
function sndVoice() { const C = SND.ctx, n = new AudioWorkletNode(C, 'pitwall-engine', { numberOfInputs: 0, outputChannelCount: [1] }), f = C.createBiquadFilter(), g = C.createGain(), p = C.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 16000; f.Q.value = 0.3; g.gain.value = 0; n.connect(f).connect(g).connect(p).connect(SND.master); return { n, f, g, p, i: null }; }
/** Every picture: who's heard, from where, and how. */
function sndDraw(dt) {
  const S = R3.src; if (!SND.ready) { if (sndOn() && S?.playing() && !S.clip && !SND.ctx) sndStart(); return; } const C = SND.ctx, now = C.currentTime, set = (p, v, k = 0.03) => { if (isFinite(v)) p.setTargetAtTime(v, now, k); }, sp = S?.speed() || 1, live = sndOn() && S?.playing() && !S.clip && !document.hidden && sp <= 2.01 && R3.drawn.length > 0;
  set(SND.out.gain, live ? SND_MAX * sndVol() ** 2 : 0, live ? 0.05 : 0.04); if (!live) { SND.t = null; return; } if (C.state === 'suspended') C.resume();
  const t = S.time(); let gone = SND.t == null ? 0 : t - SND.t; const jump = SND.t == null || gone < 0 || gone > 1; if (jump) gone = 0; SND.t = t; const cam = R3.camera, me = R3.seat, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), cut = SND.eye ? SND.eye.distanceTo(cam.position) > Math.max(12, 110 * dt * sp * 2) : true; SND.eye = cam.position.clone();
  const L = R3.drawn.filter(c => c.on).map(c => ({ c, d: c === me ? 0 : c.g.position.distanceTo(cam.position) })).sort((a, b) => (b.c === R3.f) - (a.c === R3.f) || a.d - b.d).slice(0, 6).filter(x => x.d < 600 || x.c === R3.f);
  for (const v of SND.v) if (v.i != null && !L.some(x => x.c.i === v.i)) { v.i = null; set(v.g.gain, 0, 0.05); v.n.port.postMessage({ rpm: 5000, g: [0, 0, 0, 0], dop: 1 }); }
  for (const { c, d } of L) {
    const q = S.cars.find(x => x.i === c.i), E = sndEngine(sndName(q || {})); if (!E.set) continue; let v = SND.v.find(x => x.i === c.i); if (!v) { v = SND.v.find(x => x.i == null); if (!v) SND.v.push(v = sndVoice()); v.i = c.i; v.d = null; } if (v.eng !== E) { v.eng = E; v.n.port.postMessage({ set: E.set }); }
    const o = sndRevs(c, gone, jump); if (!o) continue; const own = c === me, to = c.g.position.clone().sub(cam.position), n = Math.max(1, d); to.divideScalar(n);
    let dop = 1; if (!own && v.d != null && !cut && !jump && dt > 0) { const vr = Math.max(-100, Math.min(100, (d - v.d) / dt)); v.vr = (v.vr || 0) + (vr - (v.vr || 0)) * (1 - Math.exp(-dt * 9)); dop = 343 / (343 + v.vr); } else if (cut || jump) v.vr = 0; v.d = d;
    const a = Math.max(0, Math.min(1, o.thr)), [on, off] = sndMix(a), A = own ? 0.22 : 0.1, B = own ? 0.9 : 1; v.n.port.postMessage({ rpm: o.rpm, dop, g: [A * on, A * off, B * on, B * off].map(x => x * 0.28) });
    const back = own ? 1 : 0.72 - 0.28 * (c.p ? c.p.dx * -to.x + c.p.dz * -to.z : 0), far = Math.max(0, d - 6); set(v.g.gain, own ? 0.8 : (me ? 0.5 : 1) * back * 1 / (1 + (far / 30) ** 1.25), cut ? 0.01 : 0.03); set(v.f.frequency, own ? 15000 : 600 + 1800 * Math.exp(-far / 40) * (me ? 0.5 : 1), cut ? 0.01 : 0.04); set(v.p.pan, own ? 0 : Math.max(-0.85, Math.min(0.85, right.dot(to) * Math.min(1, d / 8))), cut ? 0.005 : 0.04); if (own) SND.wv = o.spd;
  }
  const w = me ? Math.min(1, (SND.wv || 0) / 330) : 0; set(SND.wind.gain, w * w * 0.28, 0.08); set(SND.windF.frequency, 700 + 1500 * w, 0.1);
}
