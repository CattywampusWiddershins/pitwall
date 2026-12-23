/* Pitwall — the 3D replay. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ the replay in 3D */
/*
  Race Replay and the fastest laps, in 3D: the track and the cars from F1 25 itself, read on this
  PC each time (replay-3d.js) and never saved. Only the track is there: what's between the barriers, and the barriers.
  Everything past them is plain dark, with nothing in it.

  Where a car is comes from the recording. From 8.0 one holds every car's own place and speed each second, so the cars
  are exactly where they were, side by side. An older one has only how far round the lap each car was: those follow the
  racing line, and step aside for each other when they're level. A fastest lap has its own line through every corner.

  One view (one canvas) serves the whole app: it moves into whichever page shows a .r3 box, and draws only while that
  box is on the page and something has changed.
*/
const R3 = { R: null, el: null, world: null, loading: null, err: '', cars: new Map(), src: null, drawn: [], cam: { view: 'chase', yaw: 0, pitch: 0.2, dist: 10 }, now: null, head: 0, names: true, lines: false, raf: 0, dirty: true };
/*
  Waiting for the 3D view to finish reading something (a track, its cars), or for a video's encoder to take more: by
  waiting for that thing itself, then a short rest with nothing to do. Asking "is it ready yet?" flat out, over and over,
  never left the page a quiet moment to free what reading a track leaves behind: making a title showdown grew the
  window's memory by gigabytes a race, until it stalled or crashed. The rest is an idle callback, not a timer: a window
  in the background slows its timers to a second or more, not this.
*/
const r3Rest = (ms = 50) => new Promise(res => (window.requestIdleCallback ? requestIdleCallback(() => res(), { timeout: ms }) : setTimeout(res, 16)));
/** One step of waiting for the 3D view: until the track or the cars it's reading are read, if it is; then a rest. */
async function r3Settle() { const p = R3.loading ? R3.loadP : !R3.ready ? R3.carsP : null; if (p) await p.catch(() => { }); await r3Rest(); }
/** Until a video's encoder has room for more (its own word that it took one), or a moment's passed (it may have failed). */
const encRoom = (enc) => new Promise(res => { const go = () => { enc.removeEventListener('dequeue', go); res(); }; enc.addEventListener('dequeue', go); r3Rest(250).then(go); });
const R3_BG = 0x0a0b0d;
const R3_VIEWS = {
  chase: ['Follow', { yaw: 0, pitch: 0.2, dist: 10 }], side: ['Side', { yaw: -1.45, pitch: 0.12, dist: 9 }], front: ['Front', { yaw: 2.75, pitch: 0.14, dist: 9 }],
  onboard: ['Onboard Front', { yaw: 0, pitch: 0.06, dist: 0 }], rear: ['Onboard Back', { yaw: 0, pitch: 0.16, dist: 0 }], cast: ['Broadcast', { yaw: 0, pitch: 0.2, dist: 10 }], above: ['Above', { yaw: 0, pitch: 1.5, dist: 110 }], track: ['Whole track', { yaw: 0, pitch: 1.05, dist: 0 }],
};
const r3Seat = (v) => v === 'onboard' || v === 'rear'; // the views from on the car
const r3Can = () => !!window.api?.replay3d;
const r3On = () => r3Can() && (!!ui.r3 || !!R3.clip || prHere());
/** The 2D / 3D switch (nothing on a phone, which has no game to read). */
const r3Switch = () => r3Can() ? `<div class="seg">${[['', '2D'], ['1', '3D']].map(([v, l]) => `<button data-act="r3-mode" data-v="${v}" class="${!!ui.r3 === !!v ? 'on' : ''}">${l}</button>`).join('')}</div>` : '';
/** The box the view moves into. mode: 'race' (the replay open) or 'laps' (the fastest laps compared). */
const r3Box = (mode) => r3On() ? `<div class="r3" data-r3mode="${mode}"></div>` : '';

/* ---- the view ---- */
function r3View() {
  if (R3.el) return R3.el;
  const el = R3.el = document.createElement('div'); el.className = 'r3-in';
  el.innerHTML = `<canvas></canvas><div class="r3-tags"></div>
    <div class="r3-bar r3-top"><div class="r3-grp"><button class="r3-b" data-r3="prev" title="The car ahead">‹</button><select data-r3="who" title="The car in view"></select><button class="r3-b" data-r3="next" title="The car behind">›</button></div>
      <div class="r3-grp tb-grp"><button class="r3-b r3-tbb" data-r3="tb" title="True Broadcast: the race as television shows it, the camera and graphics chosen for you">● Broadcast mode</button><button class="r3-b r3-cmb" data-r3="cm" hidden title="Commentary (dev mode): the commentators over Broadcast mode. Their voices are in Settings">Commentary</button></div><div class="r3-grp r3-views">${Object.entries(R3_VIEWS).map(([k, [l]]) => `<button class="r3-b" data-r3="view" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="r3-grp"><button class="r3-b" data-r3="names">Names</button><button class="r3-b" data-r3="lines">Lines</button><span class="r3-grp r3-dev" hidden><button class="r3-b" data-r3="scenery" title="Everything round the circuit, and the sky (the track is read again)">Scenery</button><button class="r3-b" data-r3="sound" title="The engines, up to 2x speed">Sound</button><input type="range" data-r3="vol" min="0" max="100" title="Volume" hidden></span><button class="r3-b" data-r3="scale" title="Make each graphic larger or smaller (the replay stops meanwhile)">Scale graphics</button><button class="r3-b" data-r3="full" title="Full screen">⛶</button></div></div>
    ${r3TvHtml()}
    <div class="r3-gap"></div><div class="clip-cap"></div><div class="clip-cut"></div>
    <div class="r3-bar r3-foot"><button class="r3-b for-clip" data-r3="back" title="The moment before">‹</button><button class="r3-b r3-play" data-r3="play">Play</button><button class="r3-b for-clip" data-r3="on" title="The next moment">›</button><input type="range" data-r3="seek" min="0" max="1000" value="0"><span class="r3-clock num"></span><select data-r3="speed" title="Speed"></select><button class="r3-b for-clip r3-cmc" data-r3="cmc" hidden title="Commentary over this video (dev mode)">Commentary</button><button class="r3-b for-clip" data-r3="save" title="Save the video as an MP4 file (full HD)">Save MP4</button><button class="r3-b for-clip" data-r3="full" title="Full screen">⛶</button><button class="r3-b for-clip" data-r3="shut" title="Close the video">✕</button></div>
    <div class="r3-msg"></div>`;
  el.addEventListener('click', (e) => { const b = e.target.closest('button[data-r3]'); if (b) r3Click(b.dataset.r3, b.dataset.v); });
  el.addEventListener('change', (e) => { const k = e.target.dataset.r3; if (k === 'who') r3Focus(+e.target.value); if (k === 'speed') { R3.src?.setSpeed(+e.target.value); e.target.blur(); } });
  el.addEventListener('input', (e) => { if (e.target.dataset.r3 === 'seek') { if (!R3.clip && tbLineOn()) tbSeek(+e.target.value / 1000 * tbTotal()); else R3.src?.seek(+e.target.value / 1000 * R3.src.dur); } /* (Broadcast mode: the opening and the results are on the timeline too) */ if (e.target.dataset.r3 === 'vol') { localStorage.setItem('pw.r3vol', String(+e.target.value / 100)); R3.dirty = true; } if (e.target.dataset.sc) r3SetScale(e.target.dataset.sc, +e.target.value / 100); });
  const cv = el.querySelector('canvas'); let from = null;
  cv.addEventListener('pointerdown', (e) => { if (e.button) return; if (R3.cam.view === 'cast') { from = { x: e.clientX, y: e.clientY, still: true }; return; } from = { x: e.clientX, y: e.clientY, yaw: R3.cam.yaw, pitch: R3.cam.pitch, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!from || from.still) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (Math.abs(dx) + Math.abs(dy) > 3) from.moved = true; if (!from.moved) return;
    const onb = r3Seat(R3.cam.view), s = onb ? -0.004 : 0.006; R3.cam.yaw = from.yaw - dx * s; R3.cam.pitch = Math.max(onb ? -0.6 : 0.02, Math.min(1.55, from.pitch + dy * s)); R3.dirty = true;
  });
  const up = (e) => { if (from && !from.moved && e.type === 'pointerup') r3Pick(e); from = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); r3Pick(e, true); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (r3Seat(R3.cam.view) || R3.cam.view === 'cast') return; R3.cam.dist = Math.max(3.2, Math.min(6000, R3.cam.dist * Math.exp(Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) / 600)))); R3.dirty = true; }, { passive: false });
  el.addEventListener('pointermove', (e) => { const b = el.getBoundingClientRect(); el.classList.toggle('at-foot', b.bottom - e.clientY < 90); el.classList.toggle('at-top', e.clientY - b.top < 90); }); /* (the timeline, and the Broadcast and Commentary toggles, shown as the pointer comes near) */
  el.addEventListener('pointerleave', () => { el.classList.remove('at-top'); if (document.activeElement?.dataset.r3 !== 'speed') el.classList.remove('at-foot'); }); // (the list of speeds opens outside the picture)
  new ResizeObserver(() => r3Size()).observe(el);
  return el;
}
/**
 * How many pixels are drawn for each one shown: up to twice as many, which steadies thin things (fences, lettering), and
 * fewer on a computer that can't keep up (r3Keep lowers R3.sharp).
 */
function r3Sharp() { const d = window.devicePixelRatio || 1, px = R3.el.clientWidth * R3.el.clientHeight * d * d, k = R3.sharp ?? 2; return d * Math.max(0.75, Math.min(k, Math.sqrt(16.6e6 / px))); } // (never more than a 4K picture twice over)
/** Too slow for two lots of 60 frames running (most of them, so the hitches as cars load don't count): less sharp, a step at a time. */
function r3Keep(ms) {
  const K = R3.keep ||= { a: [], slow: 0 }; K.a.push(ms); if (K.a.length < 60) return; const mid = K.a.sort((x, y) => x - y)[30]; K.a = [];
  if (mid <= 24) { K.slow = 0; return; } if (++K.slow < 2 || (R3.sharp ?? 2) <= 0.75) return; K.slow = 0; R3.sharp = Math.max(0.75, (R3.sharp ?? 2) - 0.5); r3Size();
}
function r3Size() {
  const el = R3.el; if (!R3.R || !el?.isConnected || R3.clip?.saving) return; /* (a video being saved is drawn at its own size) */ const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  R3.R.setPixelRatio(r3Sharp()); R3.R.setSize(w, h, false); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix(); R3.dirty = true; if (R3.src) r3Tv(true); // (the tower's as tall as there's room for)
}
function r3Click(k, v) {
  if (R3.clip?.saving) return; if (k === 'save') return clipSave();
  if (k === 'view') { R3.cam = { view: v, ...R3_VIEWS[v][1] }; if (v === 'track') R3.cam.dist = r3Fit(); R3.headSet = false; R3.cast = null; }
  if (k === 'scenery') { localStorage.setItem('pw.r3scenery', scnOn() ? '0' : '1'); R3.cast = null; r3Load(R3.world?.tid || trackOf(RP?.r)); }
  if (k === 'sound') { localStorage.setItem('pw.r3sound', sndOn() ? '0' : '1'); if (!sndOn()) sndStop(); R3.dirty = true; }
  if ((k === 'play' || k === 'tb-go') && !R3.clip && tbPlay()) { R3.dirty = true; replayBar(); return; } if (k === 'tb-go') return; if (k === 'tb-skip') { tbOpenEnd(true); return; } if (k === 'tb') { tbToggle(); if (TB.on && RP) RP.speed = 1; }
  if (k === 'cmc' && R3.clip && typeof cmClipTalk === 'function') { const C = R3.clip, on = !cmClipTalk(C); C.talk = on; cmVidPrefSet(on); if (!on) cmClipStop(); if (on && !cmVoices()) toast('No commentators’ voices yet: download one in Settings'); } /* (a video's commentary on or off as it plays, dev mode) */
  if (k === 'cm' && typeof cmSet === 'function') { const on = !cmCfg().on; cmSet({ on }); const none = () => { if (on && !cmVoices()) toast('No commentators’ voices yet: download one in Settings'); }; if (on && !engStatus) engRefresh().then(none); else none(); R3.dirty = true; } /* (commentary on or off, dev mode) */
  if (k === 'names') R3.names = !R3.names;
  if (k === 'lines') R3.lines = !R3.lines;
  if (k === 'tv') { const o = r3TvOn(); o[v] = !o[v]; r3Tv(true); if (R3.scaling) r3ScalePanel(); }
  if (k === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else (R3.el.parentElement || R3.el).requestFullscreen?.().catch(() => { }); }
  if (k === 'scale') r3Scaling(!R3.scaling);
  if (k === 'reset') r3ScaleReset();
  if (k === 'back' || k === 'on') R3.src?.skip?.(k === 'back' ? -1 : 1);
  if (k === 'shut') { if (document.fullscreenElement) document.exitFullscreen(); clipEnd(); return; }
  if (k === 'play') { if (R3.scaling) r3Scaling(false, false); R3.src?.play(); }
  if (k === 'prev' || k === 'next') { const L = R3.src?.order() || []; if (!L.length) return; const i = L.indexOf(R3.focus); r3Focus(L[(i + (k === 'prev' ? -1 : 1) + L.length) % L.length]); }
  if (R3.clip && R3.el.contains(document.activeElement)) document.activeElement.blur(); // (a video's controls go again once the mouse has left)
  R3.dirty = true; r3Ui();
}
function r3Focus(i) { const h = !R3.src?.laps && RP?.flt; if (h && h.mode !== 'all' && !replayShown(RP.L.field || []).has(i)) replayToggle(i); R3.focus = i; R3.headSet = false; if (R3.cam.view === 'track') R3.cam = { view: 'chase', ...R3_VIEWS.chase[1] }; R3.dirty = true; r3Ui(); }
/** A click on a car: the view goes to it. A right click hides it (the tower brings it back). */
function r3Hide(i) { if (RP?.pred && R3.src?.pred) return prMenu(i, window.event); if (R3.src?.laps || R3.clip || !RP) return; replayToggle(i); R3.dirty = true; r3Tv(true); }
function r3Pick(e, hide = false) {
  if (R3.clip) { if (!hide) r3Click('play'); return; } // (a click on a video: play or pause)
  const b = R3.R.domElement.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 40; const v = new THREE.Vector3();
  for (const c of R3.drawn) { if (!c.on) continue; v.copy(c.g.position); v.y += 0.6; v.project(R3.camera); if (v.z > 1) continue; const d = Math.hypot((v.x + 1) / 2 * b.width - x, (1 - v.y) / 2 * b.height - y); if (d < bd) { bd = d; best = c; } }
  if (best && hide) r3Hide(best.i); else if (best && best.i !== R3.focus) r3Focus(best.i);
}
function r3Ui() {
  const el = R3.el, S = R3.src; if (!el || !S) return; const q = (x) => el.querySelector(x); el.classList.toggle('is-cast', R3.cam.view === 'cast');
  el.querySelectorAll('[data-r3="view"]').forEach(b => b.classList.toggle('on', b.dataset.v === R3.cam.view)); q('[data-r3="names"]').classList.toggle('on', R3.names); { const b = q('[data-r3="cm"]'); if (b) { b.hidden = !DEV_MODE || typeof cmCfg !== 'function'; b.classList.toggle('on', !b.hidden && !!cmCfg().on); } } { const b = q('[data-r3="cmc"]'); if (b) { b.hidden = !DEV_MODE || typeof cmClipKind !== 'function' || !cmClipKind(R3.clip); b.classList.toggle('on', !b.hidden && cmClipTalk(R3.clip)); } } { const b = q('[data-r3="tb"]'); if (b) { b.classList.toggle('on', !!TB.on); b.parentElement.hidden = !!S.laps || !!R3.clip || !RP || !!RP.pred; } } q('.r3-dev').hidden = false; q('[data-r3="scenery"]').classList.toggle('on', scnOn()); q('[data-r3="sound"]').classList.toggle('on', sndOn()); const vol = q('[data-r3="vol"]'); vol.hidden = !sndOn(); vol.value = Math.round(sndVol() * 100); q('[data-r3="lines"]').classList.toggle('on', R3.lines); q('[data-r3="scale"]').classList.toggle('on', !!R3.scaling);
  const sel = q('[data-r3="who"]'); if (sel.dataset.k !== S.key) { sel.dataset.k = S.key; sel.innerHTML = S.cars.map(c => `<option value="${c.i}">${esc(c.name)}</option>`).join(''); } sel.value = String(R3.focus);
  const sp = q('[data-r3="speed"]'), now = S.speed(); const list = [...new Set([0.25, 0.5, 1, 2, 5, 10, 20, now])].sort((a, b) => a - b); if (S.laps) list.splice(list.findIndex(v => v > Math.max(2, now)), 99); const html = list.map(v => `<option value="${v}">${v}x</option>`).join(''); if (sp.innerHTML !== html) sp.innerHTML = html; sp.value = String(now);
}
const r3Msg = (t) => { const m = R3.el?.querySelector('.r3-msg'); if (m) { m.textContent = t || ''; m.classList.toggle('on', !!t); } };

/* ---- what's in the picture ---- */
function r3Start() {
  if (R3.R) return true;
  const cv = r3View().querySelector('canvas');
  try { R3.R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch { R3.err = 'This computer can’t draw in 3D.'; return false; }
  const R = R3.R; R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R3.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.3, 9000);
  // what everything reflects: a circuit at night, with floodlights in rows down both sides and dark ground
  const room = new THREE.Scene(); const pane = (c, p, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c) })); m.position.set(...p); room.add(m); };
  room.background = new THREE.Color(0x07080a); for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) { pane(14, [s * 9, 7.5, k * 5], [1.1, 0.3, 1.7]); pane(14, [k * 5 + 2, 8, s * 17], [1.7, 0.3, 0.4]); } pane(0.9, [0, 13, 0], [6, 0.1, 20]); for (const s of [-1, 1]) { pane(0.16, [s * 19, 0.6, 0], [0.1, 2.6, 38]); pane(0.16, [0, 0.6, s * 19], [38, 2.6, 0.1]); } pane(0.035, [0, -2, 0], [44, 0.1, 44]);
  const gen = new THREE.PMREMGenerator(R); R3.env = gen.fromScene(room, 0.012).texture; gen.dispose();
  return true;
}
const R3_SUN = [70, 105, 45]; // where the main light is, from what's in view
/** The rubber on the racing line: how much of it there is, over the same area as the ground's mask. */
function r3Rubber(M, lap, P) {
  const out = new Uint8Array(M.w * M.h), n = lap.n, R = 2.6; for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x0 = P[i * 5], z0 = P[i * 5 + 1], x1 = P[j * 5], z1 = P[j * 5 + 1], N = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.7)); if (N > 60) continue;
    for (let k = 0; k < N; k++) { const x = x0 + (x1 - x0) * k / N, z = z0 + (z1 - z0) * k / N; for (let b = Math.floor((z - R - M.z) / M.cell); b <= (z + R - M.z) / M.cell; b++) for (let a = Math.floor((x - R - M.x) / M.cell); a <= (x + R - M.x) / M.cell; a++) { if (a < 0 || b < 0 || a >= M.w || b >= M.h) continue; const d = Math.hypot((a + 0.5) * M.cell + M.x - x, (b + 0.5) * M.cell + M.z - z) / R; if (d >= 1) continue; const v = Math.round(255 * (1 - d * d) ** 1.5); if (v > out[b * M.w + a]) out[b * M.w + a] = v; } }
  }
  const t = new THREE.DataTexture(out, M.w, M.h, THREE.LuminanceFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const R3_FMT = { bc1: ['WEBGL_compressed_texture_s3tc', THREE.RGBA_S3TC_DXT1_Format], bc3: ['WEBGL_compressed_texture_s3tc', THREE.RGBA_S3TC_DXT5_Format], bc7: ['EXT_texture_compression_bptc', THREE.RGBA_BPTC_Format] };
/** What came from the game, as numbers: f (floats), i (indexes), u (bytes). */
function r3Read(r) { const ab = r.bin.buffer, o = r.bin.byteOffset || 0; return { f: (p) => new Float32Array(ab, o + p[0], p[1] / 4), i: (p) => new Uint32Array(ab, o + p[0], p[1] / 4), u: (p) => new Uint8Array(ab, o + p[0], p[1]) }; }
function r3Tex(L, x) {
  if (!x || !R3_FMT[x.fmt] || !R3.R.extensions.get(R3_FMT[x.fmt][0])) return null;
  const mm = x.lv.map((p, i) => ({ data: L.u(p), width: Math.max(1, x.w >> i), height: Math.max(1, x.h >> i) }));
  for (let i = mm.length; mm.length > 1 && (mm[i - 1].width > 1 || mm[i - 1].height > 1); i++) { const w = Math.max(1, x.w >> i), h = Math.max(1, x.h >> i), q = mm[i - 1].data; mm.push({ data: q.slice(0, Math.ceil(w / 4) * Math.ceil(h / 4) * (x.fmt === 'bc1' ? 8 : 16)), width: w, height: h }); } // (the game leaves out the smallest sizes, and without all of them far-off ground shimmers)
  const t = new THREE.CompressedTexture(mm, x.w, x.h, R3_FMT[x.fmt][1]), last = mm[mm.length - 1], full = mm.length > 1 && last.width === 1 && last.height === 1;
  t.minFilter = full ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = full ? 16 : 1; t.encoding = THREE.sRGBEncoding; t.needsUpdate = true; return t;
}
/**
 * What a piece of ground is, from its material's name: 'line' (white lines and grid boxes), 'kerb', 'soil' (grass and
 * gravel), 'road' (asphalt and concrete), 'other', or 'none' (marks and blends that only dirty the road).
 */
function r3Kind(n, fx = '') {
  if (/sponsor/.test(fx) && /terrain_decal/.test(n)) return 'kerb'; // (a mod's kerbs and lines)
  if (/full_alpha|^terrain_alpha/.test(fx)) return 'none';
  if (/hump|drain/.test(n)) return 'road';
  if (/skid|detritus|bridge|crack|debris|alpha|pour|_tar_|tarline|macro_01|_mesh_|stain|puddle|lattice|detail/.test(n) && !/rumble|kerb/.test(n)) return 'none';
  if (/line|marking|gridbox/.test(n) && !/kerb|rumble|drain|outline/.test(n)) return 'line';
  if (/kerb|rumble|kurb|curb|sausage/.test(n)) return 'kerb';
  if (/grass|gravel|sand|dirt|turf|mud|rock|bank|desert|landscape|terrain|earth|biome|macro|outer/.test(n) && !/track_outfield/.test(n)) return 'soil';
  return /track|tarmac|road|pit|asphalt|runoff|concrete|conc_|cnc|paving|pavement|resurf/.test(n) ? 'road' : 'other';
}
/** The track in the scene: the ground cut at the barriers, the barriers, and the lines the cars follow. */
function r3World(r, tid) {
  const L = r3Read(r); const S = new THREE.Scene(); S.background = new THREE.Color(R3_BG); S.fog = new THREE.Fog(R3_BG, 500, 1800); const bin = [];
  const hemi = new THREE.HemisphereLight(0xdbe6f7, 0x2c2e33, 0.3); S.add(hemi); const scn = scnStart(r, L, bin, tid); const sun = new THREE.DirectionalLight(0xfff4e4, 2.1), rim = new THREE.DirectionalLight(0xa9c4ff, 0.55); rim.position.set(...R3_SUN).multiplyScalar(-1).setY(R3_SUN[1] * 0.6); S.add(rim); // (one strong light with shadows, and a cool one from the other side)
  sun.castShadow = true; sun.shadow.camera.layers.enable(R3_SHADOW_LAYER); sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { near: 1, far: 320 }); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03; sun.shadow.radius = 1.6; S.add(sun, sun.target);
  const M = r.mask, mask = new THREE.DataTexture(L.u(M.d), M.w, M.h, THREE.LuminanceFormat); mask.unpackAlignment = 1; mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.needsUpdate = true; bin.push(mask);
  const rub = r3Rubber(M, r.lap, L.f(r.lap.pts)); bin.push(rub);
  const rect = new THREE.Vector4(M.x, M.z, 1 / (M.w * M.cell), 1 / (M.h * M.cell));
  const texs = {}; const tex = (id) => { if (!id) return null; if (texs[id] === undefined) { texs[id] = r3Tex(L, r.tex[id]); if (texs[id]) bin.push(texs[id]); } return texs[id]; };
  const bg = new THREE.Color(R3_BG).toArray().map(q => q.toFixed(4)).join(','); const mats = {};
  /* The ground's look: asphalt plain dark grey, kerbs in their own colours, lines white, and the run-off (grass, gravel,
     painted areas) darker and with little colour, so the eye stays on the track. */
  const LOOK = { line: 'c', kerb: 'mix(vec3(g), c, 1.1) * 0.9', grass: 'vec3(0.012, 0.015, 0.011) * (0.7 + g * 1.6)', gravel: 'vec3(0.030, 0.027, 0.023) * (0.75 + g * 0.8)', road: '0.8 * mix(vec3(0.034, 0.036, 0.040), vec3(g) * 0.2, 0.45) * worn * (1.0 - 0.42 * rb)', paint: '0.7 * mix(vec3(0.034, 0.036, 0.040), c, 0.1) * worn', other: 'mix(vec3(g), c, 0.4) * 0.3' };
  const FEEL = { line: [0.62, 0.25], kerb: [0.5, 0.4], grass: [1, 0.06], gravel: [1, 0.06], road: [0.78, 0.24], paint: [0.78, 0.2], other: [0.85, 0.2] }; // how rough each is, and how much of the lights it reflects
  const ground = (id) => {
    if (mats[id] !== undefined) return mats[id];
    const m = r.mats[id], n = (id || '').split('/').pop().replace('.material', ''), v = m?.v || {}, fx = m?.fx || ''; let kind = r3Kind(n, fx.split('/').pop()); if (kind === 'none') return (mats[id] = null); if (kind === 'soil') kind = /gravel|sand|dirt|desert/.test(n) ? 'gravel' : 'grass'; else if (kind === 'road' && /red|green|blue|yellow|white|orange|aqua|salmon|turf/.test(n)) kind = 'paint';
    const map = kind === 'line' ? null : tex(m?.map); const k = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: FEEL[kind][0], envMap: R3.env, envMapIntensity: FEEL[kind][1], bumpMap: map, bumpScale: kind === 'grass' || kind === 'gravel' ? 0.05 : 0.012 }); bin.push(k); k.userData.kind = kind;
    if (!map) k.color.set(kind === 'kerb' ? 0x8a2020 : 0x3a3d42).convertSRGBToLinear(); if (!map && v.me_paintLineColour) k.color.setRGB(...v.me_paintLineColour.map(x => kind === 'kerb' ? x * 0.6 : x));
    const tint = v.me_baseMapTint || v.me_diffuseTint || v.me_diffuseColour; if (map && Array.isArray(tint)) k.color.setRGB(...tint.map(x => Math.min(1.5, x)));
    if (kind === 'line' || /decal|drain|manhole/.test(n + fx)) { k.polygonOffset = true; k.polygonOffsetFactor = kind === 'line' ? -3 : -2; k.polygonOffsetUnits = kind === 'line' ? -6 : -4; }
    if (kind === 'line' && !v.me_paintLineColour) k.color.set(/yellow/.test(n) ? 0xd9b520 : /red/.test(n) ? 0x9a2a2a : /black/.test(n) ? 0x101114 : 0xe9eaec).convertSRGBToLinear();
    const ws = kind === 'line' ? 0 : v.me_baseMapWSM === 1 || v.me_diffuseWSM === 1 || /4way|^terrain/.test(fx) ? (/4way/.test(fx) ? 0.22 : v.me_baseMapUScale || v.me_diffuseWSMScale || 0.25) : 0; // (its picture laid over the world, not by its own coordinates)
    k.onBeforeCompile = (q) => {
      q.uniforms.uMask = { value: mask }; q.uniforms.uRub = { value: rub }; q.uniforms.uRect = { value: rect }; Object.assign(q.uniforms, rnU()); /* (the rain: how wet the track is, and the cars mirrored in it) */
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      if (ws) q.vertexShader = q.vertexShader.replace('#include <uv_vertex>', `#ifdef USE_UV\nvUv = position.xz * ${ws.toFixed(4)};\n#endif`);
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; varying vec3 vWP; uniform sampler2D uMask, uRub, uRefl; uniform vec4 uRect; uniform float uWet, uRon; uniform mat4 uRM;\nfloat h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${kind === 'road' ? 'roughnessFactor -= 0.2 * rb + 0.1 * (worn - 1.0);' : ''}
float wt = uWet * ${(({ road: 1, paint: 0.9, kerb: 0.9, line: 0.8, gravel: 0.25, other: 0.5 })[kind] ?? 0).toFixed(2)}; float pud = smoothstep(0.3, 0.8, n2(vW * 0.045) * 0.7 + n2(vW * 0.17) * 0.3);
diffuseColor.rgb *= 1.0 - (${kind === 'grass' ? 0.25 : 0.5}) * uWet; roughnessFactor = mix(roughnessFactor, mix(0.3, 0.05, pud), wt);`)
        .replace('#include <encodings_fragment>', `if (wt > 0.01 && uRon > 0.5) { vec4 rp = uRM * vec4(vWP, 1.0); vec2 ruv = rp.xy / rp.w + (vec2(n2(vW * 2.3), n2(vW * 2.3 + 9.1)) - 0.5) * 0.008; vec3 rc = vec3(0.0); for (int k = 0; k < 5; k++) rc += texture2D(uRefl, ruv + vec2(0.0, (float(k) - 2.0) * 0.006)).rgb; rc /= 5.0;
  vec3 vd = normalize(cameraPosition - vWP); float fr = 0.03 + 0.97 * pow(1.0 - clamp(vd.y, 0.0, 1.0), 5.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, rc * 0.85, wt * mix(0.45, 1.0, pud) * clamp(fr * 1.3, 0.05, 0.9)); }
#include <encodings_fragment>`)
        .replace('#include <map_fragment>', `#include <map_fragment>\nfloat mk = texture2D(uMask, (vW - uRect.xy) * uRect.zw).r; if (mk < 0.06) discard; float rb = texture2D(uRub, (vW - uRect.xy) * uRect.zw).r, fine = 1.0 - smoothstep(0.02, 0.12, fwidth(vW.x) + fwidth(vW.y)); float worn = 0.86 + 0.2 * n2(vW * 0.11) + 0.1 * n2(vW * 0.7) + 0.45 * fine * (h2(floor(vW * 90.0)) - 0.5) * n2(vW * 38.0); vec3 c = diffuseColor.rgb; float g = dot(c, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = max(vec3(0.0), ${LOOK[kind]});`)
        .replace('#include <fog_fragment>', `gl_FragColor.rgb = mix(vec3(${bg}), gl_FragColor.rgb, smoothstep(0.06, 0.5, mk));\n#include <fog_fragment>`);
      if (scn) scnGround(q, kind, m, tex, scn.night);
    };
    k.customProgramCacheKey = () => `r3g${ws.toFixed(4)}${kind}${scn ? `s${scn.night}${scnKey(m)}` : ''}`; return (mats[id] = k);
  };
  const geo = (p) => { if (p._g) return p._g; const g = p._g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.f(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.f(p.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(L.f(p.uv), 2)); g.setIndex(new THREE.BufferAttribute(L.i(p.idx), 1)); g.computeBoundingSphere(); bin.push(g); return g; };
  for (const t of r.ground) { const k = ground(t.mat); if (!k) continue; const x = new THREE.Mesh(geo(t), k); x.receiveShadow = true; S.add(x); }
  // the barriers: their own pictures, toned down
  const wall = (id) => {
    const key = 'w' + id; if (mats[key]) return mats[key]; const m = r.mats[id], n = (id || '').split('/').pop(), fx = m?.fx || ''; const map = tex(m?.map), see = /alpha|mask|fence|double/.test(fx) || /fence|mesh|wire|chain/.test(n);
    const k = new THREE.MeshStandardMaterial({ roughness: see ? 0.55 : 0.75, metalness: see ? 0.3 : 0, envMap: R3.env, envMapIntensity: 0.3, bumpMap: see ? null : map, bumpScale: 0.02, map, side: THREE.DoubleSide, transparent: !!(see && map), depthWrite: !(see && map), alphaTest: see && map ? 0.04 : 0, opacity: 1 }); bin.push(k); if (!map) { k.color.set(0x5a5e66).convertSRGBToLinear(); if (see) { k.transparent = true; k.depthWrite = false; k.opacity = 0.12; } }
    k.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat g = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, 0.5) * 0.4;' + (see && map ? ' diffuseColor.a *= mix(0.45, 1.0, smoothstep(0.75, 1.0, diffuseColor.a));' : '')); };
    k.customProgramCacheKey = () => 'r3w' + (see && map ? 's' : ''); return (mats[key] = k);
  };
  const groups = []; // the barriers by squares of 150 m, so only what's near and in view is drawn
  for (const I of scn ? [] : r.inst) { // (the scenery has them too, as the game paints them)
    const T = L.f(I.T), cell = {}; for (let i = 0; i < I.n; i++) (cell[Math.round(T[i * 16 + 12] / 150) + ',' + Math.round(T[i * 16 + 14] / 150)] ||= []).push(i);
    const G = I.parts.map(p => [geo(p), wall(p.mat)]); if (!G.length) continue;
    for (const ix of Object.values(cell)) {
      const box = new THREE.Box3(), p = new THREE.Vector3(); const own = ix.map(i => new THREE.Matrix4().fromArray(T, i * 16));
      for (const m of own) for (const [g] of G) { const s = g.boundingSphere, q = s.radius * m.getMaxScaleOnAxis(); p.copy(s.center).applyMatrix4(m); box.expandByPoint(p.clone().addScalar(q)).expandByPoint(p.clone().addScalar(-q)); }
      const b = box.getBoundingSphere(new THREE.Sphere()); for (const [g, k] of G) { const x = new THREE.InstancedMesh(g, k, ix.length); own.forEach((m, j) => x.setMatrixAt(j, m)); x.frustumCulled = false; x.receiveShadow = true; x.castShadow = !k.transparent; S.add(x); groups.push({ x, b }); bin.push(x); }
    }
  }
  const line = (l) => ({ n: l.n, P: L.f(l.pts), H: L.f(l.h), lim: l.lim ? L.f(l.lim) : null });
  if (scn) scnBuild(scn, S, r, L, tex, ground, geo, bin);
  const W = { S, sun, hemi, rim, scn, groups, bin, cams: r.cams || [], lap: line(r.lap), pits: r.pits.map(line), len: r.lap.len, dist: r.dist ? L.f(r.dist) : null, length: r.length, wings: r.wings || null, grid: r.grid || null, boxes: r.boxes || null, parc: r.parc || null, across: r.across, gap: r.gap, stats: r.stats };
  // the pit lane's points by where they are along the lap
  // (and where it parts from the racing line and joins it again: more than a car's width off it)
  for (const p of W.pits) { p.at = new Float32Array(p.n); p.split = null; let prev = null; for (let i = 0; i < p.n; i++) { const n = r3Near(W, p.P[i * 5], p.P[i * 5 + 1], prev == null ? null : prev + 2); let s = n.s; if (prev != null) { while (s < prev - W.len / 2) s += W.len; while (s > prev + W.len / 2) s -= W.len; s = Math.max(s, prev + 0.01); } p.at[i] = prev = s; if (Math.abs(n.o) > R3_APART) { if (!p.split) p.split = [s, s]; p.split[1] = s; p.side = Math.sign(n.o) || 1; } } /* (side: which side of the racing line the lane meets the track) */ p.split ||= [p.at[0], p.at[p.n - 1]]; }
  W.box = new THREE.Box3(); for (let i = 0; i < W.lap.n; i++) W.box.expandByPoint(new THREE.Vector3(W.lap.P[i * 5], W.lap.H[i * W.across + 12], W.lap.P[i * 5 + 1])); return W;
}
/** A point on a line (the lap, or a pit lane): s metres along it and o metres to its right. { x, y, z, dx, dz (the way ahead) } */
function r3At(W, l, s, o = 0) {
  const n = l.n, P = l.P; const closed = l === W.lap; if (closed) s = ((s % W.len) + W.len) % W.len; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (P[m * 5 + 4] <= s) a = m; else b = m - 1; }
  const i = !closed && a === n - 1 ? n - 2 : a, j = (i + 1) % n; const s0 = P[i * 5 + 4], s1 = j > i ? P[j * 5 + 4] : W.len, u = s1 > s0 ? Math.min(1, Math.max(0, (s - s0) / (s1 - s0))) : 0; const L = (k) => P[i * 5 + k] + (P[j * 5 + k] - P[i * 5 + k]) * u;
  const nx = L(2), nz = L(3), q = Math.hypot(nx, nz) || 1; const h = Math.max(0, Math.min(W.across - 1.001, o / W.gap + 12)), k = Math.floor(h), w = h - k; const H = (r) => l.H[r * W.across + k] * (1 - w) + l.H[r * W.across + k + 1] * w;
  // (the way ahead turns smoothly from one piece of the line to the next)
  const way = (p, r) => { const x = P[r * 5] - P[p * 5], z = P[r * 5 + 1] - P[p * 5 + 1], e = Math.hypot(x, z) || 1; return [x / e, z / e]; }; const p0 = closed ? (i - 1 + n) % n : Math.max(0, i - 1), p2 = closed ? (j + 1) % n : Math.min(n - 1, j + 1); const A = way(p0, j), B = way(i, p2); const dx = A[0] + (B[0] - A[0]) * u, dz = A[1] + (B[1] - A[1]) * u, e = Math.hypot(dx, dz) || 1;
  return { x: L(0) + nx / q * o, z: L(1) + nz / q * o, y: H(i) * (1 - u) + H(j) * u, dx: dx / e, dz: dz / e };
}
/** The nearest place on a line to a point: { s, o, d }. near: about how far along it is, where that's known (a circuit can cross itself). */
function r3Near(W, x, z, near = null, l = W.lap) {
  const n = l.n, P = l.P, closed = l === W.lap; let bd = 1e12, bi = 0; const test = (i) => { const d = (P[i * 5] - x) ** 2 + (P[i * 5 + 1] - z) ** 2; if (d < bd) { bd = d; bi = i; } };
  if (near != null) { const c = Math.round(((near % W.len) + W.len) % W.len / W.len * n); for (let k = -60; k <= 60; k++) test(((c + k) % n + n) % n); } else for (let i = 0; i < n; i++) test(i);
  const i = !closed && bi === n - 1 ? n - 2 : bi, j = (i + 1) % n; const ex = x - P[i * 5], ez = z - P[i * 5 + 1]; const dx = P[j * 5] - P[i * 5], dz = P[j * 5 + 1] - P[i * 5 + 1], e = Math.hypot(dx, dz) || 1;
  return { s: P[i * 5 + 4] + (ex * dx + ez * dz) / e, o: ex * P[i * 5 + 2] + ez * P[i * 5 + 3], d: Math.sqrt(bd) };
}
/** The game's distance round the lap, as metres along the line here. */
function r3Dist(W, d) {
  if (!W.dist) return d; const D1 = W.dist, n = D1.length, L = W.length; d = ((d % L) + L) % L; const i = Math.min(n - 1, Math.floor(d / 5)), a = D1[i]; let b = i + 1 < n ? D1[i + 1] : D1[0]; if (b - a < -W.len / 2) b += W.len; if (b - a > W.len / 2) b -= W.len;
  return a + (b - a) * Math.min(1, (d - i * 5) / ((i + 1 < n ? 5 : L - i * 5) || 5));
}

/* ---- the cars ---- */
/** A team's car, ready to put copies of in the scene. */
async function r3Car(team, year, col, design) {
  const key = `${team || 'own:' + (design || col)}:${year}`; if (R3.cars.has(key)) return R3.cars.get(key);
  const job = (async () => {
    const r = await window.api.replay3d.car(team, year); if (!r?.ok) throw new Error(r?.error || 'Couldn’t read the car'); const L = r3Read(r); const T = Object.fromEntries(Object.entries(r.tex).map(([k, t]) => [k, r3Tex(L, t)]));
    if (!team && design) try { // your own livery, made in the Editor
      const D0 = await edApi().open(design); if (D0 && ((D0.year || 2026) >= 2026) === (year >= 2026)) { edPicRenderer(); const cv = await edComposeLivery(D0, await edEnsureCar(D0.year || 2026)); T.paint = new THREE.CanvasTexture(cv); T.paint.flipY = false; T.paint.encoding = THREE.sRGBEncoding; T.paint.wrapS = T.paint.wrapT = THREE.RepeatWrapping; T.paint.anisotropy = 4; }
    } catch { /* plain, in the team's colour */ }
    const logos = (m, D = T.decal) => { if (!D) return m; m.onBeforeCompile = (s) => {
      s.uniforms.uDecal = { value: D }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uvD; varying vec2 vUvD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvD = uvD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDecal; varying vec2 vUvD;').replace('#include <map_fragment>', '#include <map_fragment>\nvec4 dcl = texture2D(uDecal, vUvD); diffuseColor.rgb = mix(diffuseColor.rgb, sRGBToLinear(dcl).rgb, dcl.a);'); };
      m.customProgramCacheKey = () => 'r3logos'; return m; };
    const std = (o) => new THREE.MeshStandardMaterial({ envMap: R3.env, side: THREE.DoubleSide, ...o }), lacquer = (o) => new THREE.MeshPhysicalMaterial({ envMap: R3.env, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.06, ...o }); // (paint under a clear coat)
    const M = { liv: logos(lacquer({ map: T.paint || null, color: T.paint ? 0xffffff : new THREE.Color(col || '#888').convertSRGBToLinear(), roughness: 0.5, metalness: 0.15, envMapIntensity: 0.8 })), carbon: logos(lacquer({ color: 0x0c0d0f, roughness: 0.55, envMapIntensity: 0.7, clearcoat: 0.6, clearcoatRoughness: 0.18 })), detail: std({ map: T.detail || null, color: T.detail ? 0xffffff : 0x131518, roughness: 0.5 }), wheel: std({ map: T.wheel || null, color: T.wheel ? 0xffffff : 0x24262a, roughness: 0.4, metalness: 0.3 }),
      rest: std({ color: 0x131518, roughness: 0.5 }), tread: std({ color: 0x070708, roughness: 0.86, envMapIntensity: 0.35 }), metal: std({ color: 0x24262a, roughness: 0.4, metalness: 0.6 }), glass: std({ color: 0x0b0d10, roughness: 0.08 }), steer: logos(std({ map: T.steer || null, color: T.steer ? 0xffffff : 0x131518, roughness: 0.6 }), T.steerLogo || null),
      carbonW: lacquer({ color: 0x0b0c0e, roughness: 0.5, envMapIntensity: 0.6, clearcoat: 0.5, clearcoatRoughness: 0.2 }), screen: r3ScreenMats().idle, lights: std({ color: 0x0a0b0d, roughness: 0.3 }) }; // (the steering wheel's carbon, its screen (r3Screen) and its lights)
    const shapes = (p) => {
      const at = { position: new THREE.BufferAttribute(L.f(p.pos), 3) }; if (p.uv) at.uv = new THREE.BufferAttribute(L.f(p.uv), 2); if (p.uv2) at.uvD = new THREE.BufferAttribute(L.f(p.uv2), 2);
      return p.idx.map((ix) => { const g = new THREE.BufferGeometry(); for (const n in at) g.setAttribute(n, at[n]); g.setIndex(new THREE.BufferAttribute(L.i(ix), 1)); if (!at.normal) { g.computeVertexNormals(); at.normal = g.attributes.normal; } return g; });
    };
    const all = (P) => Object.fromEntries(Object.entries(P).map(([k, p]) => [k, shapes(p)]));
    return { M, low: r.low, wall: T.tyre, parts: all(r.parts), wheels: Object.fromEntries(Object.entries(r.wheels).map(([k, w]) => [k, { at: w.at, r: w.r, parts: all(w.parts) }]).map(([k, w]) => { const U = w.at[0] < 0 && w.parts.tyre?.[0].attributes.uv?.array; if (U) for (let i = 0; i < U.length; i += 2) U[i] = 1 - U[i]; /* (the right-hand wheels are the left ones mirrored: their lettering turned round again) */ return [k, w]; })), steer: r.steer ? { at: r.steer.at, g: shapes(r.steer.part), more: all(r.steer.more || {}) } : null, wings: Object.fromEntries(Object.entries(r.wings || {}).filter(([, w]) => Object.keys(w.parts).length).map(([k, w]) => [k, { at: w.at, ax: new THREE.Vector3(...w.ax), parts: all(w.parts) }])), nose: r.nose ? all(r.nose.parts) : null };
  })().catch((e) => { R3.cars.delete(key); throw e; });
  R3.cars.set(key, job); return job;
}
/** The side of a tyre: what's printed on it in the compound's colour (P ZERO on a slick, Cinturato on an intermediate or a wet), smeared round as it spins. */
function r3Wall(map) {
  const u = { uCol: { value: new THREE.Color(0, 0, 0) }, uWet: { value: 0 }, uBlur: { value: 0 } }; const m = new THREE.MeshStandardMaterial({ map, envMap: R3.env, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.4, color: map ? 0xffffff : 0x0d0d0e }); m.userData.u = u; if (!map) return m;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCol; uniform float uWet; uniform float uBlur;')
      .replace('#include <map_fragment>', 'vec2 ink = vec2(0.0); for (int k = 0; k < 9; k++) { float a = uBlur * (float(k) / 8.0 - 0.5), sn = sin(a), cs = cos(a); vec2 q = vUv - 0.5; ink += texture2D(map, vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y) + 0.5).rg; } diffuseColor.rgb = mix(vec3(0.011), uCol, mix(ink.x, ink.y, uWet) / 9.0);');
  }; m.customProgramCacheKey = () => 'r3wall'; return m;
}
/** A race number, ready to go on a car: its material, or null. */
function r3Number(team, n, year) {
  if (!(n >= 1 && n <= 99)) return Promise.resolve(null); const key = `no:${team}:${n}:${year}`; if (R3.cars.has(key)) return R3.cars.get(key);
  const job = window.api.replay3d.number(team, n, year).then((r) => { const t = r?.ok && r3Tex(r3Read(r), r.tex); return t ? new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.4, envMap: R3.env, envMapIntensity: 0.6, side: THREE.DoubleSide }) : null; }).catch(() => null);
  R3.cars.set(key, job); return job;
}
/*
  Helmets: each driver's own from the game, the nearest season and team it has, or (2014–2024) the one an older season's
  add-on has them wear that year (dmKit); the player's is the one picked in the Drivers editor from the helmets saved in
  the helmet editor. Anyone without one wears a plain helmet in the team's
  colour with a darker shade of it round the bottom and over the top.
*/
async function r3Helmet(c) {
  await dmOptions().catch(() => null); const mine = c.id === PLAYER ? (dmCfg().list?.[bodyKey(career(), PLAYER)] || {}).helmet : null; const who = !mine && c.id && c.id !== PLAYER ? dmHeadOf(c.full) : null, own = who && !dmOld(who) ? who : null; /* (an add-on's face has no helmet of its own) */ const f = DM_SUITS[c.root] || null;
  const kit = !mine && c.id && c.id !== PLAYER && c.season <= 2024 ? dmKit(c.full, c.tm, c.season)?.helmet || null : null;
  const key = `hel:${mine ? 'own:' + mine : kit ? 'kit:' + kit : own ? `${own}:${f}:${c.season}` : c.col}`; if (R3.cars.has(key)) return R3.cars.get(key);
  const job = (async () => {
    let own = null; if (mine) try { const D0 = await edApi().open(mine), base = D0 && await edApi().load(); if (base?.ok) own = await edHelmetPixels(D0, base); } catch (e) { console.warn('helmet', e); }
    let r = kit ? await window.api.replay3d.helmet(null, f, c.season, kit) : null; if (!r?.ok && own) r = await window.api.replay3d.helmet(own, f, c.season); const real = !!r?.ok; if (!real) r = await window.api.replay3d.helmet(null, null, c.season); if (!r?.ok) throw new Error(r?.error); const L = r3Read(r);
    const paint = (q) => { if (!q) return null; const t = new THREE.DataTexture(q.px, q.w, q.h, THREE.RGBAFormat); t.encoding = THREE.sRGBEncoding; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const skin = { helmet: paint(own), wing: paint(own?.wing) }; const std = (o) => new THREE.MeshStandardMaterial({ envMap: R3.env, side: THREE.DoubleSide, roughness: 0.28, envMapIntensity: 0.8, ...o });
    const plain = () => { // (no helmet of their own: two shades of the team's colour)
      const m = std({ color: new THREE.Color(c.col).convertSRGBToLinear() }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <map_fragment>', 'float dk = max(step(abs(vP.x), 0.03) * step(1.6, vP.y), 1.0 - smoothstep(1.555, 1.558, vP.y + vP.z * 0.18)); diffuseColor.rgb *= mix(1.0, 0.3, dk);'); }; m.customProgramCacheKey = () => 'r3plain'; return m;
    };
    return r.parts.map((p) => {
      const at = { position: new THREE.BufferAttribute(L.f(p.pos), 3), uv: new THREE.BufferAttribute(L.f(p.uv), 2) }; let nor = null; const g = p.idx.map((ix) => { const q = new THREE.BufferGeometry(); for (const n in at) q.setAttribute(n, at[n]); q.setIndex(new THREE.BufferAttribute(L.i(ix), 1)); if (nor) q.setAttribute('normal', nor); else { q.computeVertexNormals(); nor = q.attributes.normal; } return q; });
      const shell = p.name === 'helmet' || p.name === 'wing'; const map = skin[p.name] || (real || !shell ? r3Tex(L, r.tex[p.name]) : null);
      const m = p.name === 'visor' ? std({ color: 0x07080a, roughness: 0.06, envMapIntensity: 1.2 }) : shell && !map && !real ? plain() : std({ map, color: map ? 0xffffff : 0x16181c }); return { g, m };
    });
  })().catch((e) => { R3.cars.delete(key); throw e; });
  R3.cars.set(key, job); return job;
}
/** The dark under a car, where hardly any light gets: deepest under the floor and round where the tyres touch. */
function r3Contact() {
  const C = R3.contact ||= (() => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const g = cv.getContext('2d'), m = 256 / 3.2; const box = (x, z, w, l, a, blur) => { g.filter = `blur(${blur}px)`; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(128 + (x - w / 2) * m, 256 - (z + l / 2) * m, w * m, l * m); };
    box(0, -0.2, 1.3, 3.4, 0.75, 16); box(0, -0.4, 1.5, 2.6, 0.5, 24); box(0, 2.35, 1.5, 0.5, 0.4, 12); for (const s of [-1, 1]) { box(s * 0.78, 1.62, 0.32, 0.5, 0.8, 8); box(s * 0.76, -1.72, 0.42, 0.55, 0.85, 8); }
    const t = new THREE.CanvasTexture(cv), q = new THREE.PlaneGeometry(3.2, 6.4); q.rotateX(-Math.PI / 2); q.rotateY(Math.PI); return { q, m: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, toneMapped: false }) };
  })(); const x = new THREE.Mesh(C.q, C.m); x.position.y = 0.012; x.renderOrder = 1; return x;
}
/*
  Fewer, bigger draws. Each piece of a car is drawn on its own, and it's the number of those (not their size) that costs the
  processor: 22 cars of about 37 pieces, then again for the shadows. So past the nearest level of detail the parts that stay
  put there (body, wheels, nose, the steering wheel) are joined into one piece for each material (the wheels' turning can't be
  seen from 28 m), the wings kept apart as they still open, and each car's shadow is cast by one joined shape of its far
  level that isn't drawn itself (layer 1, which only the sun's shadow camera sees).
*/
const R3_SHADOW_LAYER = 1;
/** Geometries joined into one: [geometry, Matrix4 or null]. Only the points their triangles use are kept; they all have the same attributes. */
function r3Join(list) {
  const names = Object.keys(list[0][0].attributes), maps = []; let n = 0, ni = 0;
  for (const [g] of list) { const ix = g.index.array, map = new Int32Array(g.attributes.position.count).fill(-1); for (let k = 0; k < ix.length; k++) if (map[ix[k]] < 0) map[ix[k]] = n++; maps.push(map); ni += ix.length; }
  const out = new THREE.BufferGeometry(), A = Object.fromEntries(names.map((k) => [k, new Float32Array(n * list[0][0].attributes[k].itemSize)])), I = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0;
  list.forEach(([g, M], j) => {
    const map = maps[j], ix = g.index.array; if (M) nm.getNormalMatrix(M);
    for (const k of names) { const src = g.attributes[k], s = src.itemSize, dst = A[k]; for (let q = 0; q < map.length; q++) { const t = map[q]; if (t < 0) continue; if (M && (k === 'position' || k === 'normal')) { v.fromBufferAttribute(src, q); if (k === 'position') v.applyMatrix4(M); else v.applyMatrix3(nm).normalize(); dst[t * 3] = v.x; dst[t * 3 + 1] = v.y; dst[t * 3 + 2] = v.z; } else for (let e = 0; e < s; e++) dst[t * s + e] = src.array[q * s + e]; } }
    for (let k = 0; k < ix.length; k++) I[o++] = map[ix[k]];
  });
  for (const k of names) out.setAttribute(k, new THREE.BufferAttribute(A[k], list[0][0].attributes[k].itemSize)); out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere(); return out;
}
/** A car model's level i, its still parts joined by material (kept with the model, shared by both cars of a team): [[geometry, material key]]. */
function r3Joined(p, i) {
  const J = (p.joined ||= [])[i]; if (J) return J; const by = new Map(), add = (g, k, M) => { const sig = k + '|' + Object.keys(g.attributes).sort().join(); if (!by.has(sig)) by.set(sig, { k, L: [] }); by.get(sig).L.push([g, M]); }, at = (x) => new THREE.Matrix4().makeTranslation(...x);
  for (const [k, g] of Object.entries(p.parts)) if (k !== 'number') add(g[i], k);
  for (const w of Object.values(p.wheels)) for (const [k, g] of Object.entries(w.parts)) add(g[i], k, at(w.at));
  if (p.nose) for (const [k, g] of Object.entries(p.nose)) add(g[i], k);
  if (p.steer && i < 2) { const M = at(p.steer.at); add(p.steer.g[i], 'steer', M); for (const [k, g] of Object.entries(p.steer.more)) add(g[i], k === 'carbon' ? 'carbonW' : k, M); }
  return (p.joined[i] = [...by.values()].map(({ k, L }) => [r3Join(L), k]));
}
/** The one shape a car's shadow is cast by: its far level, everything joined, the wings shut. */
function r3ShadowGeo(p) {
  if (p.shadowGeo) return p.shadowGeo; const L = [], at = (x) => new THREE.Matrix4().makeTranslation(...x), pos = (g) => { const h = new THREE.BufferGeometry(); h.setAttribute('position', g.attributes.position); h.setIndex(g.index); return h; };
  for (const [k, g] of Object.entries(p.parts)) if (k !== 'number') L.push([pos(g[2]), null]);
  for (const w of Object.values(p.wheels)) for (const g of Object.values(w.parts)) L.push([pos(g[2]), at(w.at)]);
  for (const w of Object.values(p.wings)) for (const g of Object.values(w.parts)) L.push([pos(g[2]), at(w.at)]);
  if (p.nose) for (const g of Object.values(p.nose)) L.push([pos(g[2]), null]);
  return (p.shadowGeo = r3Join(L));
}
const R3_SHADOW_MAT = new THREE.MeshBasicMaterial({ colorWrite: false });
/** One car to stand in the scene: { lod, wheels (what rolls, and what steers), steer (the steering wheels), wall (the tyres' sides), heads (where the helmet goes) }. Only the nearest level moves its wheels and steering wheel. */
function r3Build(p) {
  const lod = new THREE.LOD(), wall = r3Wall(p.wall), out = { lod, wheels: [], wings: [], steers: [], screens: [], heads: [], nums: [], noses: [], wall }; const mesh = (g, k) => { const x = new THREE.Mesh(g, k === 'tyre' ? wall : p.M[k]); x.receiveShadow = true; if (k === 'screen') out.screens.push(x); return x; };
  for (let i = 0; i < 3; i++) {
    const q = new THREE.Group(); for (const [k, g] of Object.entries(p.parts)) if (k === 'number') out.nums.push([q, g[i]]); else if (i === 0) q.add(mesh(g[i], k));
    if (i === 0) {
      for (const [k, w] of Object.entries(p.wheels)) { const turn = new THREE.Group(), roll = new THREE.Group(); turn.position.set(...w.at); turn.add(roll); for (const [n, g] of Object.entries(w.parts)) roll.add(mesh(g[i], n)); q.add(turn); out.wheels.push({ turn, roll, r: w.r, front: k[0] === 'f', key: k }); }
      if (p.nose) { const x = new THREE.Group(); for (const [n, g] of Object.entries(p.nose)) x.add(mesh(g[i], n)); q.add(x); out.noses.push(x); } // (the nose and front wing: off the car while the crew change it)
      if (p.steer) { const x = new THREE.Group(); x.position.set(...p.steer.at); x.add(mesh(p.steer.g[i], 'steer')); for (const [k, g] of Object.entries(p.steer.more)) x.add(mesh(g[i], k === 'carbon' ? 'carbonW' : k)); q.add(x); out.steers.push(x); }
    } else for (const [g, k] of r3Joined(p, i)) q.add(mesh(g, k));
    for (const [k, w] of Object.entries(p.wings)) { const x = new THREE.Group(); x.position.set(...w.at); for (const [n, g] of Object.entries(w.parts)) x.add(mesh(g[i], n)); q.add(x); out.wings.push({ x, ax: w.ax, rear: k === 'rear' }); }
    if (i < 2) { const h = new THREE.Group(); h.position.set(0, 0.4, 0.13); q.add(h); out.heads.push(h); } // (the helmets are modelled on a standing driver: their middle is 1.61 m up)
    q.position.y = -p.low; lod.addLevel(q, [0, 28, 110][i]);
  }
  const sh = new THREE.Mesh(r3ShadowGeo(p), R3_SHADOW_MAT); sh.castShadow = true; sh.layers.set(R3_SHADOW_LAYER); sh.position.y = -p.low; out.shadow = sh; lod.add(sh);
  return out;
}
const R3_TYRE = { 16: '#E8002D', 17: '#F5C518', 18: '#F2F3F5', 7: '#2FB560', 8: '#2E7BEA' };
/** The compound a car is on, painted on its tyres. */
function r3Tyres(c, k) { if (c.tyre === k) return; c.tyre = k; const u = c.b.wall.userData.u; u.uCol.value.set(R3_TYRE[k] || '#0d0d0e').convertSRGBToLinear(); u.uWet.value = k === 7 || k === 8 ? 1 : 0; }
/** The wheels roll as far as the car has gone since the last picture, and the front ones point where it's heading next (n: its place a moment later). */
function r3Wheels(c, p, n, dt, steer) {
  const was = c.was; c.was = p; const d = was ? (p.x - was.x) * p.dx + (p.z - was.z) * p.dz : 0, go = Math.abs(d) < 30 ? d : 0;
  let to = 0; if (steer != null) to = -steer * 0.32; else if (n) { const run = Math.hypot(n.x - p.x, n.z - p.z); if (run > 1.2) to = Math.atan(3.3 * r3Ang(Math.atan2(n.dx, n.dz) - Math.atan2(p.dx, p.dz)) / run) * 1.3; } to = Math.max(-0.34, Math.min(0.34, to)); c.ang = (c.ang || 0) + (to - (c.ang || 0)) * (dt ? 1 - Math.exp(-dt * 12) : 1);
  c.roll = ((c.roll || 0) + go / 0.35) % (Math.PI * 2); for (const w of c.b.wheels) { w.roll.rotation.x = c.roll; if (w.front) w.turn.rotation.y = c.ang; } for (const x of c.b.steers) x.rotation.z = -c.ang * 7; c.b.wall.userData.u.uBlur.value = Math.min(6.2, Math.abs(go) / 0.35 * 0.6);
}
/**
 * The wings: on a 2026 car in straight mode the front flaps drop and the rear one lifts (the front alone in partial straight
 * mode); on an older car DRS lifts the rear one. They take a moment to move. Says whether they're still moving.
 */
const R3_WING = { rear: -0.6, drs: -0.52, front: -0.36, s: 0.22 }; // how far each turns (radians), and how long it takes (s)
function r3Wings(c, dt) {
  const A = r3Aero(c.i), step = dt ? dt / R3_WING.s : 1; let moving = false; const go = (k, to) => { const v = c[k] ?? to, n = v + Math.max(-step, Math.min(step, to - v)); c[k] = n; moving ||= n !== to; return n * n * (3 - 2 * n); };
  const f = go('wf', A.front ? 1 : 0), r = go('wr', A.rear ? 1 : 0); for (const w of c.b.wings) w.x.quaternion.setFromAxisAngle(w.ax, w.rear ? r * (c.c.year >= 2026 ? R3_WING.rear : R3_WING.drs) : f * R3_WING.front);
  return moving;
}
const R3_TRAIL = 150; // points in the line behind a car
function r3Trail(col) {
  const N = R3_TRAIL, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let k = 0; k < N - 1; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(ix);
  g.setAttribute('fade', new THREE.BufferAttribute(Float32Array.from({ length: N * 2 }, (_, k) => 1 - (k >> 1) / (N - 1)), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, uniforms: { uC: { value: new THREE.Color(col) } },
    vertexShader: 'attribute float fade; varying float a; void main(){ a = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 uC; varying float a; void main(){ gl_FragColor = vec4(uC, min(0.85, a * 1.4)); }' });
  const t = new THREE.Mesh(g, m); t.frustumCulled = false; t.visible = false; return t;
}
function r3ClearCars() { crewClear(); scClear(); drvClear(); for (const c of R3.drawn) { c.g.parent?.remove(c.g); c.b.wall.dispose(); c.trail.parent?.remove(c.trail); c.trail.geometry.dispose(); c.trail.material.dispose(); c.tag.remove(); } R3.drawn = []; }
/** Puts the cars of what's shown into the scene. */
async function r3Cars(S, W) {
  const run = R3.carRun = {}; r3ClearCars(); const tags = R3.el.querySelector('.r3-tags');
  await Promise.all(S.cars.map(async (c) => {
    let p = null; try { p = await r3Car(c.team, c.year, c.col, c.design); } catch { try { p = await r3Car(null, c.year, c.col); } catch (e) { R3.err = e.message; return; } } if (R3.carRun !== run || R3.world !== W) return;
    const g = new THREE.Group(), b = r3Build(p); g.add(b.lod, r3Contact()); g.visible = false; W.S.add(g);
    const tag = document.createElement('button'); tag.className = 'r3-tag'; tag.style.setProperty('--c', c.col); tag.innerHTML = `<i></i><b>${esc(c.abbr)}</b><small></small>`; tag.addEventListener('click', () => r3Focus(c.i)); tag.addEventListener('contextmenu', (e) => { e.preventDefault(); r3Hide(c.i); }); tags.appendChild(tag);
    const trail = r3Trail(c.col); W.S.add(trail); const me = { i: c.i, c, g, b, model: p, tag, trail, on: false }; R3.drawn.push(me); R3.dirty = true;
    await Promise.all([r3Number(c.team, c.num, c.year).then((m) => { if (!m || !R3.drawn.includes(me)) return; for (const [q, a] of b.nums) q.add(new THREE.Mesh(a, m)); R3.dirty = true; }),
      r3Helmet(c).then((H) => { if (!R3.drawn.includes(me)) return; b.heads.forEach((h, k) => { for (const x of H) { const q = new THREE.Mesh(x.g[k], x.m); q.position.y = -1.61; h.add(q); } }); R3.dirty = true; }).catch((e) => console.warn('helmet', e)), drvReady(me)]); // (its number, its driver's helmet and the driver: all read before the race plays)
  }));
}

/* ---- drawing ---- */
/** The main light and its shadows, over a place: moved in whole steps of the shadow picture, so its edges don't crawl. */
function r3Light(W, at, sh) {
  const d = R3.sunD ||= (() => { const z = new THREE.Vector3(...R3_SUN).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(); return { x, y: z.clone().cross(x), z }; })(), st = sh * 2 / W.sun.shadow.mapSize.x, p = d.x.clone().multiplyScalar(Math.round(at.dot(d.x) / st) * st).addScaledVector(d.y, Math.round(at.dot(d.y) / st) * st).addScaledVector(d.z, at.dot(d.z));
  W.sun.target.position.copy(p); W.sun.position.copy(p).addScaledVector(d.z, 150); W.sun.target.updateMatrixWorld();
}
/** How far away the camera has to be to see the whole track. */
function r3Fit() { const b = R3.world?.box; if (!b) return 1500; const s = b.getSize(new THREE.Vector3()); return Math.max(s.z * 1.6, s.x * 1.85 / (R3.camera.aspect || 1.7), 500); }
const r3Ang = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
/** The height of the ground a little ahead of, or to the right of, a car's place. */
function r3Ground(W, p, ahead, right) { const y = r3At(W, p.line, p.s + ahead, p.o + right).y; return p.w ? y * (1 - p.w) + r3At(W, p.line2, p.s2 + ahead, p.o2 + right).y * p.w : y; }
/** One picture: every car put where it is, and the camera on the one in view. Says whether it should go on moving. */
function r3Draw(dt) {
  if (typeof pfDraw === 'function' && pfDraw(dt)) return false; /* (the parc fermé after the race: its own scene and cameras) */
  const W = R3.world, S = R3.src, cam = R3.camera, C = R3.cam; scnLight(W); const t = S.time(); const P = S.poses(W, t), soon = S.poses(W, t + 0.15), shown = S.shown?.(); const up = new THREE.Vector3(), fw = new THREE.Vector3(), rt = new THREE.Vector3(), m = new THREE.Matrix4(); let flap = false;
  for (const c of R3.drawn) {
    const p = P.get(c.i); c.on = !!p && (!shown || shown.has(c.i)); c.g.visible = c.on; c.p = p; if (!p) { c.was = null; continue; } const a = r3Ground(W, p, 1.7, 0), b = r3Ground(W, p, -1.7, 0), l = r3Ground(W, p, 0, -0.8), r = r3Ground(W, p, 0, 0.8);
    fw.set(p.dx * 3.4, a - b, p.dz * 3.4).normalize(); rt.set(-p.dz * 1.6, r - l, p.dx * 1.6).normalize(); up.crossVectors(rt, fw).normalize(); rt.crossVectors(fw, up); m.makeBasis(rt.clone().negate(), up, fw); c.g.quaternion.setFromRotationMatrix(m); c.g.position.set(p.x, (a + b) / 2 + crewLift(c.i, t), p.z);
    const D1 = S.drive?.(c.i, t); r3Tyres(c, crewTyre(c.i, t, S.tyre?.(c.i))); r3Wheels(c, p, soon.get(c.i), dt, D1?.steer); { const off = CREW.off.get(c.i); for (const w of c.b.wheels) w.turn.visible = !off?.has(w.key.replace(/^b/, 'r')); const nose = !off?.has('nose'); for (const x of c.b.noses) x.visible = nose; for (const w of c.b.wings) if (!w.rear) w.x.visible = nose; const busy = !!off?.size; c.b.lod.autoUpdate = !busy; if (busy) c.b.lod.levels.forEach((l, k) => { l.object.visible = k === 0; }); } /* (in a stop the nearest level is drawn, whatever the distance: only it has wheels and a nose that come off) */ /* (a wheel the crew has taken off, or the nose: the car's back wheels are bl, br) */ if (r3Wings(c, dt) && c.on) flap = true;
  }
  crewRace(S, W); crewDraw(W, S, t); if (scDraw(W, S, P, t, dt)) flap = true;
  let f = C.view === 'track' ? null : R3.drawn.find(c => c.i === R3.focus && c.on); if (!f && C.view !== 'track') { const i = S.order().find(i1 => R3.drawn.some(d => d.i === i1 && d.on)); f = R3.drawn.find(c => c.i === i); }
  const T = f ? f.g.position.clone() : W.box.getCenter(new THREE.Vector3()); let moving = false;
  if (f) { const h = Math.atan2(f.p.dx, f.p.dz); if (!R3.headSet) { R3.head = h; R3.headSet = true; } else { const e = r3Ang(h - R3.head); R3.head += e * (Math.abs(e) > 2 ? 1 : 1 - Math.exp(-dt * 5)); moving = Math.abs(e) > 0.002; } }
  const fly = (typeof noirCam === 'function' && noirCam(W, f)) || (R3.clip && typeof moFly === 'function' ? moFly(W, f) : null) || (!R3.clip && typeof tbOpenFly === 'function' && TB.open ? tbOpenFly(W, f) : null); /* (a video's shots, or Broadcast mode's opening) */ /* (a montage's opening: gliding over the track) */
  const cast = !fly && C.view === 'cast' && f ? castDraw(W, S, f, t, dt) : null, seat = cast ? cast.c : r3Seat(C.view) ? f : null, onb = !!seat, back = cast ? !!cast.back : C.view === 'rear'; R3.seat = seat; if (!cast) { cam.fov = onb ? 72 : 45; cam.zoom = 1; } // (seat: whose car we're in)
  if (fly) { cam.fov = fly.fov || 50; cam.zoom = 1; cam.up.set(0, 1, 0); cam.position.set(fly.x, fly.y, fly.z); cam.lookAt(fly.l); } else if (cast) { if (!onb) T.y += 0.5; } else if (onb) r3Onboard(cam, f, C.yaw, C.pitch, back);
  else {
    const dist = C.dist || r3Fit(); const a = (!f || C.view === 'above' ? 0 : R3.head) + Math.PI + C.yaw; if (f) T.y += 0.5; cam.up.set(0, 1, 0);
    cam.position.set(T.x + Math.sin(a) * Math.cos(C.pitch) * dist, T.y + Math.sin(C.pitch) * dist, T.z + Math.cos(a) * Math.cos(C.pitch) * dist);
    if (f && dist < 60) { const n = r3Near(W, cam.position.x, cam.position.z, f.p.s); if (n.d < 40) cam.position.y = Math.max(cam.position.y, r3At(W, W.lap, n.s, n.o).y + 0.35); } // (never under the ground)
    cam.lookAt(T);
  }
  const zoom = onb ? 5 : cast ? cast.far : fly?.near ?? (C.dist || 1500); cam.near = fly?.clip ?? (cast && !onb ? Math.max(0.3, Math.min(8, zoom * 0.15)) : Math.max(0.12, Math.min(8, zoom / 40))); /* (clip: a shot right up to something, e.g. through a wheel nut) */ cam.far = Math.max(2500, zoom * 4); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); W.S.fog.near = Math.max(350, zoom * 1.6); W.S.fog.far = Math.max(1300, zoom * 4);
  const sh = onb ? 60 : cast ? 80 : Math.max(45, Math.min(140, zoom * 2.5)); r3Light(W, onb ? seat.g.position.clone().add(new THREE.Vector3(seat.p.dx, 0, seat.p.dz).multiplyScalar(back ? -45 : 45)) : T, sh); if (W.sh !== sh) { W.sh = sh; Object.assign(W.sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh }); W.sun.shadow.camera.updateProjectionMatrix(); }
  const fr = new THREE.Frustum().setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const reach = Math.max(900, zoom * 2.2); for (const g of W.groups) g.x.visible = zoom < 900 && fr.intersectsSphere(g.b) && g.b.center.distanceTo(cam.position) - g.b.radius < reach; if (W.scn) scnDraw(W, cam, fr, zoom, sh);
  drvDraw(W, S, t, seat); r3Trails(W, S, t); const other = R3.f?.i !== f?.i; R3.f = f; r3Hud(S, seat || f, onb, t, back); r3Screen(S, seat || f); if (typeof noirFrame === 'function') noirFrame(W); rnDraw(W, S, t, cam, seat || f, onb); R3.R.render(W.S, cam); rnLens(onb, t); sndDraw(dt); if (other) r3Tv(true); r3Tags(S, f, seat, cast ? 10 : zoom); r3Mini(W, S, t); // (someone else in view: the graphics follow, paused or not)
  return moving || flap;
}
/** The names over the cars: the one in view and the four round it (r3Named), the one in view first, then the nearest; one that would cover another goes above it. */
function r3Tags(S, f, seat, zoom) {
  const cam = R3.camera, kn = r3Scale('names'), w = R3.el.clientWidth / kn, h = R3.el.clientHeight / kn, v = new THREE.Vector3(); const tags = [], near = r3Named(S, f), bc = (typeof tbOk === 'function' && tbOk()) || !!R3.clip?.tb; /* (Broadcast mode and its videos: no name tags, as on television; the user's rule) */
  for (const c of R3.drawn) {
    let on = R3.names && !bc && c.on && c !== seat && (!near || near.get(c.i) > 0.02);
    if (on) { v.copy(c.g.position); const d = v.distanceTo(cam.position); v.y += zoom > 300 ? 0 : 1.35; v.project(cam); on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && (zoom > 100 || d < 420 * Math.max(1, cam.zoom / 2)); if (on) tags.push({ c, d, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }); }
    if (!on) c.tag.style.display = 'none';
  }
  tags.sort((a, b) => (a.c !== f) - (b.c !== f) || a.d - b.d); const had = [];
  for (const q of tags) {
    let y = q.y; for (let k = 0; k < 8; k++) { const hit = had.find(o => Math.abs(o.x - q.x) < 58 && Math.abs(o.y - y) < 19); if (!hit) break; y = hit.y - 19.5; } had.push({ x: q.x, y });
    const st = q.c.tag.style; st.display = ''; st.opacity = near ? near.get(q.c.i).toFixed(2) : ''; st.transform = `translate(${q.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; st.zIndex = String(q.c === f ? 999 : Math.max(1, 900 - Math.round(q.d / 10))); q.c.tag.classList.toggle('on', q.c === f);
    const g = S.tag?.(q.c.i) || '', sm = q.c.tag.lastElementChild; if (sm.textContent !== g) sm.textContent = g;
  }
}
/**
 * Whose names show, and how strongly: the driver in view and the four nearest in the order (two ahead and two behind; more
 * on one side near the front or the back), fading with the gap and gone at three seconds. null: everyone's (the whole
 * track in view, or two laps side by side).
 */
function r3Named(S, f) {
  if (!f || S.laps) return null; const run = (RP.L.field || []).filter(x => x.pos > 0 && x.st === 2).sort((a, b) => a.pos - b.pos), k = run.findIndex(x => x.i === f.i), out = new Map([[f.i, 1]]); if (k < 0) return out;
  const G = raceGaps(RP.L.field), g0 = G[f.i]?.g ?? 0; let ahead = Math.min(2, k); const behind = Math.min(4 - ahead, run.length - 1 - k); ahead = Math.min(4 - behind, k);
  for (let j = k - ahead; j <= k + behind; j++) if (j !== k) out.set(run[j].i, Math.max(0, Math.min(1, (3000 - Math.abs((G[run[j].i]?.g ?? 1e9) - g0)) / 2000))); // (full strength up to a second away)
  return out;
}
/** The line each car has just driven, in its colour, fading out behind it. */
function r3Trails(W, S, t) {
  const every = S.trail || 0.04, N = R3_TRAIL; let at = null; if (R3.lines) { at = []; for (let k = 0; k < N; k++) at.push(t - k * every < 0 ? null : S.poses(W, t - k * every)); }
  for (const c of R3.drawn) {
    c.trail.visible = !!at && c.on; if (!c.trail.visible) continue; const A = c.trail.geometry.attributes.position, a = A.array, w = 0.2; let last = null, gone = false;
    for (let k = 0; k < N; k++) {
      let p = gone ? null : at[k]?.get(c.i) || null; if (p && last && Math.hypot(p.x - last.x, p.z - last.z) > 25) p = null;
      if (!p) { gone = true; p = last; } else { p = { x: p.x, z: p.z, dx: p.dx, dz: p.dz, y: r3Ground(W, p, 0, 0) + 0.03 }; last = p; }
      a[k * 6] = p.x - p.dz * w; a[k * 6 + 1] = p.y; a[k * 6 + 2] = p.z + p.dx * w; a[k * 6 + 3] = p.x + p.dz * w; a[k * 6 + 4] = p.y; a[k * 6 + 5] = p.z - p.dx * w;
    }
    A.needsUpdate = true;
  }
}

/* ---- where the cars are ---- */
/*
  What's shown is a source: { key, cars, dur (s), time(), poses(world, t), order(), play, seek, speed… }. poses gives each
  car's place at any moment: { x, z, dx, dz, line, s, o } (the line it's beside, how far along and how far to its right:
  the road's height comes from those; w, line2, s2, o2: on its way between the track and the pit lane).
*/
/** Between two samples (b and c; a and d are the ones either side, or null): smooth, and never past either. */
function r3Ease(a, b, c, d, u) {
  const m = (p, q, r) => { const e = q - p, f = r - q; return e * f <= 0 ? 0 : 2 * e * f / (e + f); }; const k0 = a == null ? c - b : m(a, b, c), k1 = d == null ? c - b : m(b, c, d); const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * k0 + (3 * u2 - 2 * u3) * c + (u3 - u2) * k1;
}
/** Who a car is, for the view: its name, letters, colour and the game's car for its team. */
/*
  Older seasons' cars: F1 25 add-ons (SWOFTY's Classic Seasons, 2016–2024; 2014–2015 from others) hold each season's ten
  cars in the game's own team slots. Which slots have a car, by year, asked once; a team of an older season races its
  own car when there is one, and this year's when there isn't.
*/
const R3_SLOT = { mercedes: 'mercedes', redbull: 'redbull', ferrari: 'ferrari', williams: 'williams', mclaren: 'mclaren', haas: 'haas', forceindia: 'force_india', racingpoint: 'force_india', aston: 'force_india', renault: 'lotus', lotus: 'lotus', alpine: 'lotus', rb: 'toro_rosso', sauber: 'sauber', manor: 'x_sauber' };
let r3Classic = null;
async function r3ClassicLoad() { if (!r3Classic && window.api?.replay3d?.classic) try { r3Classic = await window.api.replay3d.classic() || {}; } catch { r3Classic = {}; } return r3Classic; }
function r3Who(c, s, id, name = '?') {
  const t = id ? teamOf(s, id) : null, own = t?.id === MYTEAM, year = s.year >= 2026 ? 2026 : 2025; const root = !t || own ? null : TEAM_CAR_IDS.has(t.id) ? t.id : TEAM_CAR_IDS.has(teamRoot(t.id)) ? teamRoot(t.id) : null;
  const slot = t && !own && s.year < 2025 && (R3_SLOT[t.id] || R3_SLOT[teamRoot(t.id)]), old = slot && r3Classic?.[s.year]?.includes(slot);
  const team = old ? slot : root === 'audi' && year < 2026 ? 'sauber' : root === 'sauber' && year >= 2026 ? 'audi' : root; return { id, name: id ? dName(s, id) : name, abbr: id ? dAbbr(s, id) : name.slice(0, 3).toUpperCase(), full: id ? dmName(c, id) : name, num: id ? s.drivers[id]?.number : null, root: t?.id || null, season: s.year, tm: t, col: (id && teamColor(s, id)) || t?.color || '#8a8f98', team, year: old ? s.year : year, design: own ? c.myTeam?.carDesign : null };
}
/** The race being replayed. */
function r3Race(c) {
  const D1 = RP.data, s = RP.s, smp = D1.samples; const ids = [...new Set([...(smp[0]?.f || []), ...(smp[Math.min(30, smp.length - 1)]?.f || [])].map(x => x[0]))];
  const cars = ids.map(i => { const q = D1.meta.parts?.find(p => p.idx === i), w = r3Who(c, s, RP.idOf(i), q?.name); return { i, ...w, num: q?.number || w.num }; }); const at = smp.map(S => new Map(S.f.map(x => [x[0], x]))); const real = smp.some(S => S.m); const prog = {}; const pace = D1.meta.lapByLap ? r3Pace(c, s, RP.r) : null;
  const live = () => RP.L.field || [];
  // a car's grid box, where the recording starts with the cars on the grid: { s, o (its place by the line), d (the distance it was recorded at there) }
  const boxes = {}; const boxOf = (W, i) => { if (i in boxes) return boxes[i]; const f = at[0].get(i), slot = f && f[2] <= 1 && !f[6] && f[1] > 0 && W.grid[f[1] - 1]; let r = null; if (slot && smp[0].t < 30) { const e = Math.hypot(slot[3], slot[4]) || 1, ux = slot[3] / e, uz = slot[4] / e, n = r3Near(W, slot[0] - ux * R3_GRID_BACK + uz * R3_GRID_SIDE, slot[2] - uz * R3_GRID_BACK - ux * R3_GRID_SIDE, r3Dist(W, f[3])); if (n.d < 25) { const [l, h] = r3Lim(W, n.s); r = { s: n.s, o: n.o, d: f[3], t1: r3NextTurn(W, n.s)?.ds ?? 400, f: Math.max(0, Math.min(1, (n.o - l) / Math.max(0.1, h - l))), ux, uz }; } } return (boxes[i] = r); }; /* (the game's slot is on the box's front line, near its right-hand corner: the car's nose just behind the line, in the box's middle) */
  /** Where a car is from its own recorded place and speed at both samples. */
  const exact = (W, A, B, a, b, u, i, s0) => {
    const ma = A.m[i], mb = B.m?.[i]; let x = ma[0] / 10, z = ma[1] / 10, dx = ma[2], dz = ma[3];
    if (mb && B !== A && Math.hypot(mb[0] - ma[0], mb[1] - ma[1]) < 2000) {
      const h = Math.min(2.5, Math.max(0.2, A.mk != null && B.mk > A.mk ? (B.mk - A.mk) / 1000 : B.t - A.t)), u2 = u * u, u3 = u2 * u;
      const H = (p0, p1, v0, v1) => ((2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * v0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * h * v1) / 10, V = (p0, p1, v0, v1) => (6 * u2 - 6 * u) * (p0 - p1) / h + (3 * u2 - 4 * u + 1) * v0 + (3 * u2 - 2 * u) * v1;
      x = H(ma[0], mb[0], ma[2], mb[2]); z = H(ma[1], mb[1], ma[3], mb[3]); dx = V(ma[0], mb[0], ma[2], mb[2]); dz = V(ma[1], mb[1], ma[3], mb[3]);
    }
    let line = W.lap, N = r3Near(W, x, z, s0); if (a[6] || b[6]) for (const p of W.pits) { const e = r3Near(W, x, z, null, p); if (Math.abs(e.o) < Math.abs(N.o) && e.d < 12) { N = e; line = p; } }
    const sp = Math.hypot(dx, dz); if (sp < 15) { const on = r3At(W, line, N.s, N.o); dx = on.dx; dz = on.dz; } else { dx /= sp; dz /= sp; } return { x, z, dx, dz, line, s: N.s, o: N.o, w: 0 }; // (near standstill: facing along the road)
  };
  /*
    How far into the pit lane a car is, for recordings with only its distance (0 to 1). The game only says a car is in
    the pits from its entry line, after it's left the track; with hindsight each visit's whole way through is known, so
    the car takes the pit lane from where the lane parts from the racing line to where it joins it again.
  */
  const visits = {}; const visitsOf = (i) => visits[i] ||= (() => { const L = []; let v = null; for (let j = 0; j < smp.length; j++) { const x = at[j].get(i); if (x?.[6]) { if (!v) L.push(v = { a: smp[j].t, b: smp[j].t }); v.b = smp[j].t; } else v = null; } return L; })();
  const inPits = (W, i, T, s0) => {
    if (!visitsOf(i).some(v => T > v.a - R3_PITWAY && T < v.b + R3_PITWAY)) return 0; const l = W.pits.find(q => r3PitAt(q, s0, W.len) != null); if (!l) return 0;
    const q = [s0, s0 + W.len, s0 - W.len].find(x => x >= l.at[0] && x <= l.at[l.n - 1]), e = Math.min(1, Math.max(0, Math.min(q - l.split[0] + R3_PITIN, l.split[1] + R3_PITIN - q) / R3_PITIN)); return e * e * (3 - 2 * e);
  };
  // leaving the pits: the white line at the exit (the user's rule): the car keeps to the pit side of the road for R3_PITLINE m after the lane meets the track (its place across: o)
  const pitOut = (W, i, T, s0) => { if (!visitsOf(i).some(v => T > v.b - 5 && T < v.b + R3_PITWAY)) return null; for (const l of W.pits) { if (!l.side || [s0, s0 + W.len, s0 - W.len].every(x => x < l.split[1] - R3_PITIN || x > l.split[1] + R3_PITIN + R3_PITLINE)) continue; const [lo, hi] = r3Lim(W, s0), room = l.side > 0 ? hi : -lo; return l.side * Math.max(0, Math.min(R3_APART + 0.5, room - 0.2)); } return null; };
  let stops = null; const game = s.weekends?.[RP.r?.id]?.sessions?.[RP.k]?.game || null;
  return { key: `race:${D1.meta.key}`, cars, dur: RP.dur, real, moments: (i) => r3Moments(smp, i), pits: () => stops ||= D1.meta.lapByLap ? new Map() : crewStops(smp, cars, game, RP.idOf), pitsKey: D1.meta.key, life: () => D1.meta.lapByLap ? new Map() : drvLife(smp, cars, game, RP.idOf), get note() { if (real && cars.some(x => x.year >= 2026) && smp.some(x => x.q) && RP.aeroOff == null) RP.aeroOff = !smp.some(x => x.q && (/[$%]/.test(x.q.v[6]) || /[$%]/.test(x.q.v[7]))); if (RP.aeroOff) RP.noteAt ||= performance.now(); return D1.meta.sim ? '' : !real ? 'Recorded before 8.0: the cars follow the racing line' : RP.aeroOff && performance.now() - RP.noteAt < 15000 ? 'Active aero is worked out here: F1 25’s UDP Format was set to 2025, not 2026' : ''; },
    time: () => RP.T, speed: () => RP.speed, playing: () => RP?.playing, play: () => actions['rp-play'](), seek: (t) => { RP.T = t; replayShow(true); },
    setSpeed(v) { RP.speed = v; const b = document.getElementById('rp-speed'), r = document.querySelector('[data-ch="rp-speed"]'); if (b) b.textContent = v + 'x'; if (r) r.value = v; },
    order: () => live().filter(x => x.pos > 0 && x.st === 2).sort((a, b) => a.pos - b.pos).map(x => x.i), tag: (i) => { const x = live().find(q => q.i === i); return x?.pos ? 'P' + x.pos : ''; },
    shown: () => RP.flt && RP.flt.mode !== 'all' ? replayShown(live()) : null, tyre: (i) => live().find(q => q.i === i)?.c ?? null, drive: (i, T) => r3Drive(smp, i, T), when: (i, T) => D1.meta.lapByLap ? null : { smp, i, T },
    poses(W, T, raw = false) {
      const out = new Map(); const n = smp.length, k = replayIdx(T), A = smp[k], B = smp[k + 1] || A; const u = B === A ? 0 : Math.min(1, Math.max(0, (T - A.t) / (B.t - A.t))); const L = D1.meta.lapByLap ? 5000 : W.length;
      // each car's whole distance, over the laps (the distance alone starts again every lap)
      const way = (i) => prog[i] ||= (() => { const a = new Float64Array(n).fill(NaN); let was = null; for (let j = 0; j < n; j++) { const x = at[j].get(i); if (!x) continue; if (was) { const d = x[3] - was.d; a[j] = was.v + ((d + L / 2) % L + L) % L - L / 2; } else a[j] = x[3]; was = { v: a[j], d: x[3] }; } return a; })();
      for (const { i } of cars) {
        const a = at[k].get(i), b = at[Math.min(n - 1, k + 1)].get(i) || a; if (!a || !a[1] || (a[7] !== 2 && a[7] !== 3)) continue;
        const g = way(i), v = (j) => j < 0 || j >= n || Number.isNaN(g[j]) ? null : g[j]; let d = B === A || v(k + 1) == null ? v(k) : r3Ease(v(k - 1), v(k), v(k + 1), v(k + 2), u);
        let dd = d; if (D1.meta.lapByLap) { const q = Math.floor(d / L), p = d / L - q; d = (pace ? pace(p) : p) * W.length; dd = q * W.length + d; } const s0 = r3Dist(W, d); /* (dd: how far it's gone in the race, over the laps) */
        if (A.m?.[i]) { out.set(i, exact(W, A, B, a, b, u, i, s0)); continue; }
        const box = W.grid && a[2] <= 1 && boxOf(W, i), run = box && d - box.d; if (box && run < R3_GRID) { // (in the grid box at the start, and away from it in its column)
          const e = Math.max(0, run) / R3_GRID, q = e * e * (3 - 2 * e); let ds = ((s0 - box.s - Math.max(0, run)) % W.len + W.len * 1.5) % W.len - W.len / 2; const sb = box.s + Math.max(0, run) + ds * q, [l, h] = r3Lim(W, sb); const bp = { ...r3OnLine(W, sb, l + box.f * (h - l)), boxed: true, d: dd }, hx = box.ux * (1 - q) + bp.dx * q, hz = box.uz * (1 - q) + bp.dz * q, hh = Math.hypot(hx, hz) || 1; bp.dx = hx / hh; bp.dz = hz / hh; out.set(i, bp); continue; /* (its column: a place across the road, as the plan below keeps it; pointing straight down its grid box, then turning onto the road's way as it goes) */
        }
        const pit = inPits(W, i, T, s0), px = pitOut(W, i, T, s0), pl = r3OnLine(W, s0, px ?? 0, pit); pl.d = dd; /* (who's close behind whom) */ if (px != null && !pit) pl.pitX = px; if (A.sc) pl.sc = A.sc;
        if (box && run < box.t1 + R3_START.cap) pl.col = box.f; /* (lap 1, off the grid: its column, as a place across the road) */
        out.set(i, pl);
      }
      if (!real || !A.m) { for (const [i, p] of out) if (p.line2) out.set(i, crewInBox(W, i, T, p)); if (!raw) r3Aside(W, out, T, this.key, (t) => this.poses(W, t, true)); } return out; /* (a recording carried on by a reconstruction has none after it stops) */
    } };
}
const R3_GRID = 60, R3_GRID_BACK = 2.5, R3_GRID_SIDE = 0.85; // m a car goes from its grid box before the plan below takes it on (in its column); m the car's middle is behind the game's slot (the box's front line: the nose just behind the white line); m the box's middle is left of the slot (as the car faces: measured on the painted boxes at seven tracks, 0.84 to 0.93)
const R3_START = { cap: 600, side: 9, wait: [0.3, 0.9] }; // off the grid: m past the first corner a car's column can last at most; a car within side m of it (in the race) is alongside; s with none before it falls in line (from, and as much again as a car's own)
const R3_APART = 2.5, R3_PITIN = 80, R3_PITWAY = 30, R3_PITLINE = 200; // m off the racing line where the pit lane has parted from it; m before that a car moves across to it; s either side of a visit to the pits the car can be on its way in or out
/** A place by its distance alone: on the racing line, or in the pit lane (pit: 0 to 1, on its way in or out). */
function r3OnLine(W, s, o, pit = 0) {
  const a = r3At(W, W.lap, s, o); const p = { ...a, line: W.lap, s, o, w: 0 }; if (!pit) return p; const l = W.pits.find(q => r3PitAt(q, s, W.len) != null); if (!l) return p;
  const ps = r3PitAt(l, s, W.len), b = r3At(W, l, ps, 0); p.x += (b.x - p.x) * pit; p.z += (b.z - p.z) * pit; const dx = a.dx + (b.dx - a.dx) * pit, dz = a.dz + (b.dz - a.dz) * pit, e = Math.hypot(dx, dz) || 1; return Object.assign(p, { dx: dx / e, dz: dz / e, w: pit, line2: l, s2: ps, o2: 0 });
}
/** How far along a pit lane, for a place along the lap (null: not beside it). */
function r3PitAt(l, s, len) {
  const n = l.n; for (const q of [s, s + len, s - len]) { if (q < l.at[0] || q > l.at[n - 1]) continue; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l.at[m] <= q) a = m; else b = m - 1; } const j = Math.min(n - 1, a + 1), u = j > a ? (q - l.at[a]) / (l.at[j] - l.at[a]) : 0; return l.P[a * 5 + 4] + (l.P[j * 5 + 4] - l.P[a * 5 + 4]) * u; } return null;
}
/*
  Cars close to each other on the racing line move aside so none is in another, keeping on the road (within its track limits).
  Worked out ahead, a step at a time (R3_PLAN.dt), not picture by picture: each car looks a few seconds ahead
  (R3_PLAN.ahead) at where the cars in front of it and the edges of the road will be, and drifts across in good time,
  speeding up and slowing down its move as a car would. Where there's no room beside, it eases off and drops in behind
  (b: metres it's held back), and catches up again once there's room. A jump in time starts the plan afresh a few seconds
  before (R3_PLAN.warm), so it's ready at once.
*/
const R3_CAR_L = 6, R3_CAR_W = 2.3; // m a car takes up along the road and across it (with a little room)
const R3_PLAN = { dt: 0.2, ahead: 3, look: 0.5, v: 3.2, a: 7, home: 1.5, warm: 6, back: 9, backA: 12, steer: [0.105, 0.158], slow: 1.2, push: 10 }; const R3_CAR_HALF = 1.0; // s a step; s looked ahead, in steps of look; m/s across at most, m/s² to get there; s clear before a car goes back to the line; s worked out before a jump; m/s and m/s² a car drops back at most; across for each metre along at most (about 6 degrees of steering, 9 to miss a car); m/s across it can always go; m/s it drops back at most not to hit the car ahead. Half a car's width (m)
function r3Aside(W, out, T, key, rawAt) {
  let P = R3.plan; if (!P || P.key !== key || P.W !== W) P = R3.plan = { key, W, k: -1, slot: new Map(), o: [], raw: new Map(), rawP: new Map(), st: new Map() };
  const dt = R3_PLAN.dt, k1 = Math.ceil(Math.max(0, T) / dt) + 1, n0 = Math.round(R3_PLAN.ahead / dt), lk = Math.round(R3_PLAN.look / dt), warm = Math.round(R3_PLAN.warm / dt);
  if (k1 - P.k > warm * 2 || (k1 <= P.k && (!P.o[k1] || !P.o[k1 - 1]))) { P.k = Math.max(-1, k1 - warm - 2); P.raw.clear(); P.rawP.clear(); P.duel?.clear(); } // (a jump: afresh, from a little before)
  const gap = (a, b) => { let d = ((a - b) % W.len + W.len) % W.len; return d > W.len / 2 ? d - W.len : d; }; // (how far a is ahead of b)
  const rawOf = (k) => { let m = P.raw.get(k); if (!m) { m = new Map(); const x = new Map(); for (const [i, p] of rawAt(k * dt)) if (!p.w) { x.set(i, p); if (!p.boxed) m.set(i, p.s); } P.raw.set(k, m); P.rawP.set(k, x); } return m; }, rawP = (k) => (rawOf(k), P.rawP.get(k));
  while (P.k < k1) {
    const k = ++P.k, now = rawOf(k), R = rawP(k), cars = [...now.entries()].map(([i, s]) => { const st = P.st.get(i); return { i, s: s - (st && st.k === k - 1 ? Math.min(2, st.b) : 0) }; }).sort((a, b) => gap(b.s, a.s)), done = [], doneM = new Map(); /* (in the race's own order, not as drawn: a car held back that has got by in the race goes first, and the one it passed makes room; 2 m in hand so two side by side don't keep swapping) */
    r3Duels(W, P, k, R, gap, rawP); // (who's racing whom into the corner coming)
    for (const c of cars) {
      const me = R.get(c.i), D = P.dOf.get(c.i);
      let st = P.st.get(c.i); const fresh = !st || st.k !== k - 1; if (fresh) st = { o: 0, v: 0, b: 0, vb: 0, free: 0, col: me?.col != null, alone: 0 }; // (a car back on the road starts on the line; one off the grid, in its column)
      if (me?.col == null) st.col = false; if (st.pit && me?.pitX == null) { st.pit = false; st.to = 0; } /* (out past the white line: back to the racing line) */
      // the road over the next seconds, and the cars it'll be beside then
      let lo = -99, hi = 99; const fut = []; for (let j = 0; j <= n0; j += lk) { const s = rawOf(k + j).get(c.i); if (s == null) continue; fut.push([j, s - st.b]); if (st.col || me?.pitX != null ? j > 0 : (D || me?.sc || st.blue) && j > lk) continue; const [l, h] = r3Lim(W, s - st.b); lo = Math.max(lo, l); hi = Math.min(hi, h); } /* (in its grid column or racing a car into a corner: the road's edges only for the next moment, as the line moves across: the place it keeps on the road is its own) */
      if (lo > hi) lo = hi = (lo + hi) / 2; const near = [];
      // the cars alongside it now (ahead of it in the race or behind): it can't go through one, only keep to its own side of it (the user's rule: no car through another)
      let loS = -99, hiS = 99; const s0 = now.get(c.i) - st.b, sides = [], ahead = [], n1 = rawOf(k + 1);
      for (const [j, sj0] of now) { if (j === c.i) continue; const d = doneM.get(j), sq = P.st.get(j), oq = d ? d.o : sq && sq.k === k - 1 ? sq.o : null; if (oq == null) continue; const sj = d ? d.s : sj0 - sq.b; const gj = gap(sj, s0); if (gj > 0 && gj < R3_CAR_L + 14) { const vq = P.st.get(j); ahead.push({ o: oq, g: gj, v: Math.max(0, gap(n1.get(j) ?? sj0, sj0) / dt - (vq?.vb || 0)) }); } if (Math.abs(gj) >= R3_CAR_L) continue; sides.push({ o: oq, g: gj }); if (st.o <= oq) hiS = Math.min(hiS, Math.max(st.o, oq - R3_CAR_W)); else loS = Math.max(loS, Math.min(st.o, oq + R3_CAR_W)); }
      for (const d of done) {
        if (Math.abs(gap(d.s, c.s)) > 60) continue; let g = Infinity, when = 0; for (const [j, s] of fut) { const sd = rawOf(k + j).get(d.i); if (sd == null) continue; const x = Math.abs(gap(sd - d.b, s)); if (x < g) { g = x; when = j; } }
        const need = g < R3_CAR_L ? R3_CAR_W : g < R3_CAR_L + 14 && !(st.col && d.col) && !(me?.sc && d.sc) ? R3_CAR_W * (1 - (g - R3_CAR_L) / 14) : 0; /* (off the grid, a column's cars one behind another stay in it; behind the safety car they run nose to tail) */ if (need > 0) near.push({ d, o: d.o, need, soon: when * dt });
      }
      const L0 = Math.max(lo, loS), H0 = Math.min(hi, hiS), clamp = (o) => L0 <= H0 ? Math.max(L0, Math.min(H0, o)) : Math.max(loS, Math.min(hiS, st.o)), clear = (o) => near.every(x => Math.abs(o - x.o) >= x.need - 1e-6); /* (squeezed between a car and the edge: it stays where it is, and eases off below) */
      // where it'd be with the road to itself: the racing line; off the grid, its place across the road in its column, until no car's alongside it (then it falls in behind, each in its own time: the user's rule); racing a car into a corner, its side
      let pref = 0, fast = D ? R3_DUEL.v / R3_PLAN.v : 1, own = !!D; const v = Math.max(1, gap(rawOf(k + 1).get(c.i) ?? now.get(c.i), now.get(c.i)) / dt); // (m/s along)
      if (st.col) { pref = lo + me.col * (hi - lo); if (fresh) st.o = pref; const by = [...R].some(([j, q]) => j !== c.i && q.d != null && Math.abs(q.d - me.d) < R3_START.side); st.alone = by ? 0 : st.alone + dt; if (st.alone > R3_START.wait[0] + R3_START.wait[1] * r3U(c.i, 'start')) { st.col = false; pref = 0; st.to = 0; } }
      else if (me?.pitX != null) { pref = clamp(me.pitX); if (fresh) st.o = pref; st.pit = own = true; }
      else if (D) pref = r3DuelPref(D, c.i, me, st, lo, hi, P, k, gap, rawP);
      else if (me?.sc) { pref = r3Weave(W, c.i, me, lo, hi, k * dt, v); own = true; fast = R3_WEAVE.v / R3_PLAN.v; } // (behind the safety car: weaving to keep the tyres warm)
      else { // (being lapped: off the racing line on a straight for the car coming through, back on once it's by)
        let lap = false; for (const [j, q] of R) { if (j === c.i || q.d == null || me?.d == null || q.d - me.d < W.length * 0.5) continue; const g = gap(q.s, me.s); if (g > -Math.max(25, R3_BLUE.t * Math.max(15, v)) && g < R3_CAR_L + 3) { lap = true; break; } }
        if (!lap) st.blue = 0; else if (!st.blue && r3Straight(W, me.s) > 0.5) st.blue = hi > -lo ? 1 : -1;
        if (st.blue) { pref = st.blue * Math.max(0, Math.min((st.blue > 0 ? hi : -lo) - 0.2, R3_CAR_W * 1.5)); own = true; fast = R3_BLUE.v / R3_PLAN.v; }
      }
      st.free = near.length ? 0 : st.free + dt; const home = st.free > R3_PLAN.home || st.col || own;
      let to = st.to ?? 0; if (home) to = pref; const cand = [to, st.o, pref, ...near.flatMap(x => [x.o - x.need, x.o + x.need])].map(clamp);
      if (!clear(clamp(to)) || home) { const cost = home ? (o) => Math.abs(o - pref) + Math.abs(o - st.o) * 0.3 : (o) => Math.abs(o - st.o) + Math.abs(o - pref) * 0.3; to = cand.filter(clear).sort((a, b) => cost(a) - cost(b))[0] ?? clamp(to); } to = clamp(to); st.to = to; /* (going back: as near its own place as there's room for; moving over for a car: as little as will do) */
      // across, as a car moves across: up to speed and slowing down into place, sooner the sooner it's needed
      const urgent = near.some(x => x.soon < 1 && Math.abs(st.o - x.o) < x.need), vmax = Math.min(R3_PLAN.v * fast * (urgent ? 1.6 : 1), Math.max(R3_PLAN.slow, v * (urgent ? R3_PLAN.steer[1] : R3_PLAN.steer[0]))), want = Math.max(-vmax, Math.min(vmax, (to - st.o) * 2.2)), acc = R3_PLAN.a * Math.max(1, fast * 1.4) * (urgent ? 1.6 : 1) * dt; /* (racing into a corner, letting a car by: a quicker move across) */
      const o0 = st.o; st.v += Math.max(-acc, Math.min(acc, want - st.v)); st.o += st.v * dt;
      // never through a car alongside, never off the road (its side at the road's edge at most, or as far out as the racing line goes there)
      { const [aL, aR] = r3Lim(W, s0), [eL, eR] = r3Edge(W, s0), o1 = Math.max(Math.max(aL, Math.min(0, eL + R3_CAR_HALF)), Math.min(Math.min(aR, Math.max(0, eR - R3_CAR_HALF)), Math.max(Math.min(loS, o0), Math.min(Math.max(hiS, o0), st.o)))); if (o1 !== st.o) { st.o = o1; st.v = (o1 - o0) / dt; } } /* (the road's edge as it comes, no quicker than a car steers: r3Lim) */
      // no room beside the car it's on: it eases off behind it, and catches up again once there's room
      let held = 0; const mine = Math.max(0, v - st.vb); for (const x of ahead) if (Math.abs(st.o - x.o) < R3_CAR_W - 0.3) held = Math.max(held, st.b + (R3_CAR_L + 0.5 - (x.g - Math.max(0, mine - x.v) * 0.8))); /* (a car just ahead in its way, or squeezed against one by the road: it eases off before it closes up, as fast as it's catching) */
      for (const x of near) { if (Math.abs(st.o - x.o) >= R3_CAR_W - 0.3 || gap(x.d.s, s0) < -1) continue; /* (dropping back for a car behind it, right behind: into it. That one waits for room to come by, instead) */ for (const [j, sc] of fut) { const sd = rawOf(k + j).get(x.d.i); if (sd == null) continue; const g = gap(sd - x.d.b, sc); if (g > -R3_CAR_L * 0.5 && g < R3_CAR_L + 0.5) held = Math.max(held, st.b + (R3_CAR_L + 0.5 - g) * (1 - 0.5 * j / Math.max(1, n0))); } } // (looking ahead: it eases off before it closes up, not once it has)
      st.b0 = st.b; const wb = Math.max(-R3_PLAN.back * 0.5, Math.min(R3_PLAN.back, (Math.min(30, held) - st.b) * 1.5)), ab = R3_PLAN.backA * dt; st.vb += Math.max(-ab, Math.min(ab, wb - st.vb)); st.b = Math.max(0, st.b + st.vb * dt); if (st.b === 0 && st.vb < 0) st.vb = 0;
      for (const x of ahead) { if (Math.abs(st.o - x.o) >= R3_CAR_W - 0.3) continue; const b1 = st.b0 + Math.min(R3_PLAN.push * dt, R3_CAR_L - 0.4 - x.g); if (st.b < b1) { st.vb = Math.max(st.vb, (b1 - st.b0) / dt); st.b = b1; } } /* (and never closer than a car's length to one it'd hit: the user's rule, no car through another) */
      st.k = k; P.st.set(c.i, st); c.o = st.o; c.b = st.b; c.col = st.col; c.sc = me?.sc; c.s = now.get(c.i) - st.b; done.push(c);
      if (!P.slot.has(c.i)) P.slot.set(c.i, P.slot.size); const q = P.slot.get(c.i); let row = P.o[k]; if (!row || row.length < q * 3 + 3) { const r2 = new Float32Array(Math.max(24, q * 3 + 12)).fill(NaN); if (row) r2.set(row); row = P.o[k] = r2; } row[q * 3] = st.o; row[q * 3 + 1] = st.b; row[q * 3 + 2] = Math.max(-0.3, Math.min(0.3, (st.o - o0) / (dt * Math.max(3, v - st.vb)))); doneM.set(c.i, c);
    }
    if (!P.o[k] || cars.length === 0) P.o[k] = new Float32Array(24).fill(NaN); else for (const [i, q] of P.slot) if (!now.has(i) && q * 3 + 2 < P.o[k].length) { P.o[k][q * 3] = NaN; P.o[k][q * 3 + 1] = NaN; P.o[k][q * 3 + 2] = NaN; }
    P.raw.delete(k - 1); P.rawP.delete(k - 1);
  }
  // this moment, between two steps
  const k = Math.floor(Math.max(0, T) / dt), u = Math.max(0, T) / dt - k, A = P.o[k], B = P.o[k + 1], mix = (q) => { const a = A?.[q], b = B?.[q], na = a == null || Number.isNaN(a), nb = b == null || Number.isNaN(b); return na && nb ? null : na ? b : nb ? a : a + (b - a) * u; };
  for (const [i, p] of out) { if (p.w || p.boxed) continue; const q = P.slot.get(i); if (q == null) continue; const o = mix(q * 3), b = mix(q * 3 + 1), sl = mix(q * 3 + 2) || 0; if (o == null || (Math.abs(o) < 0.01 && !(b > 0.01) && Math.abs(sl) < 0.002)) continue;
    const np = r3OnLine(W, p.s - (b || 0), o); if (sl) { const e = r3At(W, W.lap, np.s, o + 1), hx = np.dx + (e.x - np.x) * sl, hz = np.dz + (e.z - np.z) * sl, h = Math.hypot(hx, hz) || 1; np.dx = hx / h; np.dz = hz / h; } out.set(i, np); } /* (moving across, it points that way: steering, not sliding) */
}
/**
  The corners round the lap, from the racing line: where each turns in, its apex and where it's straight again (s, apex, exit: m along) and which side its inside is (in: +1 or -1, as o counts).
  Corners one straight after another (a chicane, an S) are one group, G: two cars racing keep their sides through it, so the inside into the first is the outside of the next.
*/
function r3Turns(W) {
  const l = W.lap; if (l.turns) return l.turns; const st = 5, n = Math.ceil(W.len / st), h = new Float64Array(n); for (let k = 0; k < n; k++) { const a = r3At(W, l, k * st, 0); h[k] = Math.atan2(a.dz, a.dx); }
  const turn = (k, w) => { let d = h[(k + w) % n] - h[k % n]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }, out = [];
  for (let k = 0; k < n;) {
    if (Math.abs(turn(k, 16)) <= 0.6) { k++; continue; } // (a corner: the line turns 35 degrees or more within 80 m)
    let a = k; while (a < k + 16 && Math.abs(turn(a, 2)) < 0.035) a++; let e = a + 1, top = a; while (e < a + 80 && Math.abs(turn(e, 4)) >= 0.06) { if (Math.abs(turn(e, 2)) > Math.abs(turn(top, 2))) top = e; e++; } // (turning in: 2 degrees in 10 m; straight again: under 3.5 in 20; the apex: where it turns most)
    const s = a * st, a0 = r3At(W, l, s, 0), a1 = r3At(W, l, s, 1), b = r3At(W, l, (top + 2) * st, 0);
    out.push({ s, apex: (top + 1) * st, exit: e * st, in: Math.sign((b.x - a0.x) * (a1.x - a0.x) + (b.z - a0.z) * (a1.z - a0.z)) || 1 }); k = Math.max(e, k + 4);
  }
  let G = null; out.forEach((t, j) => { if (G && t.s - G.exit < 70) { G.exit = t.exit; G.n++; } else G = { id: j, s: t.s, apex: t.apex, exit: t.exit, in: t.in, n: 1 }; t.G = G; });
  return (l.turns = out);
}
/** The next corner (or group of them) from s: { ds (m to where it turns in; a little below 0 just past it), in, G }, or null. */
function r3NextTurn(W, s) { let best = null; for (const t of r3Turns(W)) { if (t.G.s !== t.s) continue; let ds = ((t.s - s) % W.len + W.len) % W.len; if (ds > W.len - 20) ds -= W.len; if (!best || ds < best.ds) best = { ds, in: t.in, G: t.G }; } return best; }
/** How straight the road is at s, 0 to 1: 0 from `before` m ahead of a corner group (each corner on its own: each) to its end, rising to 1 over `ramp` m either side. */
function r3Straight(W, s, before = 120, ramp = 80, each = false) {
  let m = 1; for (const t of r3Turns(W)) { const G = each ? t : t.G; if (G.s !== t.s) continue; let x = ((s - G.s) % W.len + W.len) % W.len; if (x > W.len / 2) x -= W.len; const len = G.exit - G.s; m = Math.min(m, x < -before ? Math.min(1, (-before - x) / ramp) : x <= len ? 0 : Math.min(1, (x - len) / ramp)); }
  return m * m * (3 - 2 * m);
}
/*
  Behind the safety car, cars weave to keep their tyres warm (half as much behind the virtual one): between the corners, most stretches but not all,
  each car its own way (how far, how often), always the same. Being lapped (blue flags): a car moves off the racing line on a straight for the one
  coming through (within R3_BLUE.t s behind), to the side with more room, and back once it's by. (The user's rules.)
*/
const R3_WEAVE = { amp: 2.2, wave: [2.4, 1.4], chunk: 450, often: 0.8, slow: [40, 80, 0.55], v: 6 }, R3_BLUE = { t: 1.2, v: 4.5 }; // m either way at most; s a weave takes (from, and as much again); m stretches, how many of them it weaves on; m/s it weaves fully under, less and less up to, and how much less; m/s across. s behind for blue flags; m/s across
function r3Weave(W, i, me, lo, hi, T, v) {
  const Q = R3_WEAVE, ch = Math.floor(me.d / Q.chunk); if (r3U(i, 'weave', ch) > Q.often) return 0; const f = me.d / Q.chunk - ch, e = 1 - Q.slow[2] * Math.max(0, Math.min(1, (v - Q.slow[0]) / (Q.slow[1] - Q.slow[0]))), env = (0.5 - 0.5 * Math.cos(2 * Math.PI * f)) * r3Straight(W, me.s, 0, 30, true) * e, per = Q.wave[0] + Q.wave[1] * r3U(i, 'wl'); /* (less the faster it goes: the game's safety car is quick on the straights) */
  return Math.max(lo, Math.min(hi, Q.amp * (me.sc === 2 ? 0.5 : 1) * env * Math.sin(2 * Math.PI * T / per + 2 * Math.PI * r3U(i, 'ph'))));
}
/** A number from 0 to 1, always the same for the same things: a driver's choice in a duel is the same every time it's watched. */
function r3U(...a) { let h = 2166136261; for (const x of a) for (const ch of String(x) + '|') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
/*
  Two cars racing into a corner (recordings before 8.0 and rebuilt races: purely the look of it, who's ahead after is the race's own; the user's rules).
  A car with another close behind it (R3_DUEL.near s, in the race) as it comes to a corner defends the inside most times (inside), over before the braking
  zone (commit m before it turns in): there it keeps its place, no move under braking. Half the time (block) it goes right over, leaving less than a car and
  a half; otherwise it leaves that much room. The car behind picks its way in the braking zone: into a gap of a car and a half or more now and then (dive;
  most times if the one ahead stayed on the line), otherwise round the outside. Through the corner each keeps its side, through a chicane too. Now and then
  the one that went inside runs deep, and the one outside, on the better line, turns back under it on the way out (a cutback; more often when it does get by).
*/
const R3_DUEL = { near: 0.5, cover: 0.3, far: 2500, keep: 0.9, from: 380, commit: 150, past: 40, inside: 0.85, block: 0.5, dive: 0.3, cut: 0.45, cutMiss: 0.12, tight: 0.35, v: 5, a: 10 }; // s behind to race (the user's rule); s behind to race from further out (the user's rule: the inside covered as soon as a car's that close, however far the braking zone is), and how far; s behind it drops away; m before a corner it starts; the braking zone (m); m past the corner it's over; how often: inside, right over, into the gap, a cutback (got by / not); m left on the inside going right over; m/s and m/s² across
function r3Duels(W, P, k, R, gap, rawP) {
  const Q = R3_DUEL; P.duel ||= new Map(); P.dOf = new Map(); const sc = W.length / W.len, R1 = rawP(k + 1), behind = (a, b, ia) => { const n = R1?.get(ia), v = Math.max(15, n ? gap(n.s, a.s) / R3_PLAN.dt : 60) * sc; return (a.d - b.d) / v; }; // (s the one behind is behind, at the speed the one ahead is going)
  for (const [key, D] of P.duel) { // (the ones going on: over once both are through the corner, or the one behind has dropped away before it)
    const a = R.get(D.a), b = R.get(D.b), end = D.G.exit - D.G.s + Q.past, ra = a ? gap(a.s, D.G.s) : 0, rb = b ? gap(b.s, D.G.s) : 0;
    if (!a || !b || D.k !== k - 1 || a.col != null || b.col != null || a.sc || b.sc || (ra > end && rb > end) || (Math.max(ra, rb) < 0 && Math.abs(behind(a, b, D.a)) > Q.keep) || (Math.max(ra, rb) < -Q.commit && b.d > a.d + R3_CAR_L)) { P.duel.delete(key); continue; } /* (or the one behind is by before the braking zone: the corner's the other's to defend) */
    D.k = k; P.dOf.set(D.a, D); P.dOf.set(D.b, D);
  }
  const L = [...R].filter(([, p]) => p.col == null && p.pitX == null && !p.boxed && !p.sc && p.d != null).sort((x, y) => y[1].d - x[1].d); /* (no racing behind the safety car, nor just out of the pits) */
  for (let n = 0; n + 1 < L.length; n++) {
    const [ia, A] = L[n], [ib, B] = L[n + 1]; if (P.dOf.has(ia) || P.dOf.has(ib) || behind(A, B, ia) > Q.near) continue; // (one car racing one: in a train, the third races the fourth)
    const t = r3NextTurn(W, A.s); if (!t || t.ds < Q.commit || t.ds > (behind(A, B, ia) <= Q.cover ? Q.far : Q.from)) continue; /* (within a few tenths: from as far out as it is, the user's rule) */ /* (close before the braking zone: closing up in it is only both slowing down) */ const G = t.G, lap = Math.round((A.d + (t.ds - G.s) * sc) / W.length), key = `${ia}|${ib}|${G.id}|${lap}`;
    const u = [0, 1, 2, 3].map(x => r3U(ia, ib, G.id, lap, x));
    const D = { key, a: ia, b: ib, G, sd: G.in, k, def: u[0] < Q.inside, gapD: u[1] < Q.block ? Q.tight : R3_CAR_W * 1.5 + 0.9, u, hold: null, dive: null, cut: false };
    P.duel.set(key, D); P.dOf.set(ia, D); P.dOf.set(ib, D);
  }
}
/** Where a car racing another into a corner wants to be (o). */
function r3DuelPref(D, i, me, st, lo, hi, P, k, gap, rawP) {
  const Q = R3_DUEL, sd = D.sd, G = D.G, roomIn = Math.max(0, sd > 0 ? hi : -lo), rel = gap(me.s, G.s), def = i === D.a, at = (h) => sd * (roomIn - h); // (roomIn: m from the line to the inside's edge, for a car's middle; at: h m from that edge)
  let p;
  if (def) {
    if (rel < -Q.commit && D.hold == null) { // (before the braking zone: over to the inside, or not; never with the other car alongside on the inside already: then it keeps the racing line, the user's rule)
      const qb = P.st.get(D.b), mb = rawP(k)?.get(D.b); if (!D.taken && qb && mb && qb.k >= k - 1 && gap(me.s - st.b, mb.s - qb.b) < R3_CAR_L + 1.5 && sd * (qb.o - st.o) > R3_CAR_W * 0.6) D.taken = true;
      p = D.def && !D.taken ? sd * Math.max(0, roomIn - D.gapD) : 0; }
    else { if (D.hold == null) D.hold = Math.max(0, roomIn - sd * st.o); p = at(D.hold); } // (in it: no move, its place on the road kept)
  } else {
    const o = P.st.get(D.a)?.o ?? 0;
    if (rel < -Q.commit && D.dive == null) p = 0; // (behind, on the line, until the braking zone: there it picks its way)
    else {
      if (D.dive == null) {
        const room = D.hold ?? Math.max(0, roomIn - sd * o); D.dive = !!D.taken || room >= R3_CAR_W * 1.5 && D.u[2] < (D.def && !D.taken ? Q.dive : Q.inside); /* (already on the inside: it stays there) */
        if (G.n === 1 && D.def && !D.dive) { let by = false; const end = G.exit - G.s + 60; for (let j = 1; j <= 90; j++) { const R2 = rawP(k + j), a = R2?.get(D.a), b = R2?.get(D.b); if (!a || !b) break; if (gap(a.s, G.s) > end) { by = b.d > a.d; break; } } D.cut = D.u[3] < (by ? Q.cut : Q.cutMiss); }
      }
      p = D.dive ? at(Q.tight) : D.def ? sd * Math.min(0, sd * o - R3_CAR_W - 0.5) : 0; // (inside it, to the edge; or the outside: the line, or wider if the one ahead is in the way)
    }
  }
  if (rel < 0) return p;
  const span = Math.max(15, G.apex - G.s), e0 = Math.min(1, rel / span), e = e0 * e0 * (3 - 2 * e0), side = def ? (D.dive || D.taken ? -sd : D.def ? sd : 0) : (D.dive || D.taken ? sd : D.def ? -sd : 0);
  if (D.cut && rel > span) return def ? -sd * R3_CAR_W * 1.3 : sd * R3_CAR_W * 0.9; // (a cutback: past the apex the inside car runs wide, the outside one turns back under it)
  return p * (1 - e) + side * R3_CAR_W * 0.6 * e; // (through the corner: each on its own side of the line, to the apex and on)
}
const R3_LIM = { ahead: 160, slope: 0.09 }; // m ahead a car looks for the road narrowing; m across for each metre along it comes over for it (a little under the most it steers: R3_PLAN.steer)
/** How far the road goes to the left and right of the racing line just here (m): [left (below 0), right]. */
function r3Edge(W, s) {
  const l = W.lap, P = l.P; if (!l.lim) return [-6, 6]; s = ((s % W.len) + W.len) % W.len; let a = 0, b = l.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (P[m * 5 + 4] <= s) a = m; else b = m - 1; }
  const j = (a + 1) % l.n, s1 = j > a ? P[j * 5 + 4] : W.len, u = s1 > P[a * 5 + 4] ? Math.max(0, Math.min(1, (s - P[a * 5 + 4]) / (s1 - P[a * 5 + 4]))) : 0; return [l.lim[a * 2] + (l.lim[j * 2] - l.lim[a * 2]) * u, l.lim[a * 2 + 1] + (l.lim[j * 2 + 1] - l.lim[a * 2 + 1]) * u];
}
/** How far the road goes to the left and right of the racing line here and for the next stretch (m), less half a car. */
function r3Lim(W, s) {
  const l = W.lap, P = l.P; if (!l.lim) return [-3.6, 3.6]; s = ((s % W.len) + W.len) % W.len; let a = 0, b = l.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (P[m * 5 + 4] <= s) a = m; else b = m - 1; }
  // (and ahead: where it narrows, a car's back in by then, coming across a little for every metre it goes, as much as it can steer)
  let lo = -99, hi = 99; for (let k = 0; k < 400; k++) { const j = (a + k) % l.n, ds = Math.max(0, ((P[j * 5 + 4] - s) % W.len + W.len) % W.len); if (k > 1 && ds > R3_LIM.ahead) break; const d = ds * R3_LIM.slope; lo = Math.max(lo, l.lim[j * 2] + 1.15 - d); hi = Math.min(hi, l.lim[j * 2 + 1] - 1.15 + d); }
  return [Math.min(-0.5, lo), Math.max(0.5, hi)];
}
/** How far round the lap a car is for how much of its time has gone, from the quickest lap recorded at this track (a race rebuilt from its lap times only says when each lap began). */
function r3Pace(c, s, r) {
  const tid = trackOf(r); let T = null;
  for (const q of [s, ...c.seasons]) { for (const y of q.calendar || []) { const X = trackOf(y) === tid && q.weekends?.[y.id]?.traces; if (!X) continue; const n = Math.max(0, ...Object.values(X).map(t => t?.spd?.length || 0)); T = Object.values(X).filter(t => flWhole(t, n)).sort((a, b) => a.ms - b.ms)[0]; if (T) break; } if (T) break; }
  if (!T) return null; const C = [0, ...flTimes(T)], n = C.length - 1, all = C[n]; return (u) => { const t = u * all; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (C[m] <= t) a = m; else b = m - 1; } return Math.min(1, (a + (t - C[a]) / (C[a + 1] - C[a] || 1)) / n); };
}
/** Two fastest laps, started together. */
function r3Laps(c, { s, r, a, b, colA, colB }) {
  const X = s.weekends[r.id].traces; const key = `laps:${s.index}:${r.id}:${a}:${b}`; if (R3.lapT?.key !== key) R3.lapT = { key, T: 0, speed: 1, playing: true }; const st = R3.lapT; const dur = Math.max(X[a].ms, X[b].ms) / 1000; const Lt = {};
  // a lap as places along the line and to the side of it. The recorded points are whole metres, each the middle of what was
  // driven through 25 m: the corners they cut a little are put back, and the side is smoothed
  const lapOf = (W, i) => Lt[i] ||= (() => {
    const t = X[i ? b : a], n = t.spd.length, bin = t.bin || 25; const fix = (v) => v.map((q, k) => k && k < n - 1 ? q - (v[k - 1] - 2 * q + v[k + 1]) / 24 : q); const x = fix(flFill(t.x)), z = fix(flFill(t.z));
    let o = x.map((v, k) => Math.max(-14, Math.min(14, r3Near(W, v, z[k], r3Dist(W, (k + 0.5) * bin)).o))); for (let g = 0; g < 2; g++) { const q = o; o = q.map((v, k) => (q[(k - 1 + n) % n] + 2 * v + q[(k + 1) % n]) / 4); }
    const S = []; for (let k = 0; k <= n; k++) { let v = r3Dist(W, Math.min(k * bin, W.length - 0.01)); if (k) { while (v < S[k - 1] - W.len / 2) v += W.len; v = Math.max(v, S[k - 1]); } S.push(v); } return { cum: [0, ...flTimes(t)], S, o, n, end: t.ms / 1000 };
  })();
  const more = [a, b].map((d, i) => r3LapMore(c, s.weekends[r.id].sessions?.[X[d].key]?.game?.key, d, X[d], () => Lt[i]));
  return { key, laps: true, trail: 0.05, moments: (i) => more[i].moments(), more: () => more.map(m => +m.ready()).join(''), dur, cars: [{ i: 0, ...r3Who(c, s, a), col: colA }, { i: 1, ...r3Who(c, s, b), col: colB }], time: () => Math.min(dur, st.T), raw: () => st.T, times: () => st.times ||= r3LapTimes(s, r, [a, b]), speed: () => st.speed, setSpeed: (v) => { st.speed = v; }, seek: (t) => { st.T = t; R3.dirty = true; }, playing: () => st.playing, play() { st.playing = !st.playing; if (st.playing && st.T >= dur) st.T = 0; }, order: () => [0, 1],
    tick(dt) { if (!st.playing) return; st.T += dt * st.speed; if (st.T > dur + 5 * st.speed) { // (five seconds at the end: the last sector, then the lap time)
      st.T = 0; R3.headSet = false; } R3.dirty = true; },
    /** The gap where the car behind is now: how long ago the other one was there. */
    gap() { const A = Lt[0], B = Lt[1]; if (!A || !B) return null; const t = Math.min(st.T, A.end, B.end), p = [A, B].map(l => r3LapAt(l, t).s); const back = p[0] < p[1] ? 0 : 1, l = [A, B][1 - back], q = p[back]; let k = 0; while (k < l.n - 1 && l.S[k + 1] < q) k++; const was = l.cum[k] + (l.cum[k + 1] - l.cum[k]) * Math.max(0, Math.min(1, (q - l.S[k]) / (l.S[k + 1] - l.S[k] || 1))); return { ahead: 1 - back, t: Math.max(0, t - was) }; },
    when(i, t) { const l = Lt[i]; if (!l) return null; let k = 0; while (k < l.n - 1 && l.cum[k + 1] <= t) k++; const u = Math.min(1, (t - l.cum[k]) / (l.cum[k + 1] - l.cum[k] || 1)), T1 = X[i ? b : a]; return more[i].when?.(k, u) || { u: (k + u) / l.n, free: !['R', 'SPR'].includes(T1.key) }; }, // (free: DRS is for everyone outside a race)
    tyre: () => 16, drive(i, t) { const l = Lt[i], T1 = X[i ? b : a]; if (!l) return null; let k = 0; while (k < l.n - 1 && l.cum[k + 1] <= t) k++; const u = Math.min(1, (t - l.cum[k]) / (l.cum[k + 1] - l.cum[k] || 1)), j = Math.min(l.n - 1, k + 1); const at = (A) => A?.[k] == null ? null : A[k] + ((A[j] ?? A[k]) - A[k]) * u; return { ...more[i].at(t, k, u), spd: at(T1.spd), thr: at(T1.thr), brk: at(T1.brk) }; },
    poses(W, t) { const out = new Map(); for (const i of [0, 1]) { const q = r3LapAt(lapOf(W, i), t); const p = r3At(W, W.lap, q.s, q.o), h = r3At(W, W.lap, q.s + 2, q.o2); const dx = h.x - p.x, dz = h.z - p.z, e = Math.hypot(dx, dz) || 1; out.set(i, { x: p.x, z: p.z, dx: dx / e, dz: dz / e, line: W.lap, s: q.s, o: q.o, w: 0 }); } return out; } };
}
/**
 * The rest of a fastest lap's controls (gear, revs, battery, wings, Overtake). A lap recorded from 8.4 on has them in
 * slices (telemetry.js, LAP_MORE); an older one gets them from the race's recording, if it was set in one: the same car at
 * the same moment of the same lap. Otherwise there are none. rec: that recording's key. { at(seconds into the lap, slice, how far through it), moments, ready }
 */
function r3LapMore(c, rec, d, t, lap) {
  const n = t.spd.length; if (t.q) {
    const Q = t.q.map(s => Array.from({ length: n }, (_, k) => { const x = s.charCodeAt(k); return x >= 35 ? (x > 92 ? x - 1 : x) - 35 : null; })); for (const A of Q) { for (let k = 1; k < n; k++) A[k] ??= A[k - 1]; for (let k = n - 2; k >= 0; k--) A[k] ??= A[k + 1]; } const [G, R, E, A, O, M] = Q;
    return { ready: () => true, moments: () => G.map((g, k) => [g - 1, R[k] * 100, t.spd[k] || 0, t.thr[k] || 0]), at(_t, k, u) { // (each value is from the end of its slice)
      const j = Math.max(0, k - 1), p = u < 0.5 ? j : k, m = (L) => L[j] + (L[k] - L[j]) * u, C = lap()?.cum, x = Math.max(0, k - 4), y = Math.min(n - 1, k + 4), has = E[k] > 0; return { gear: G[p] - 1, rpm: m(R) * 100, steer: null, ers: has ? m(E) - 1 : null, flow: has && C ? (E[y] - E[x]) / (C[y + 1] - C[x + 1] || 1) : null, aero: A[p] === 3 ? null : A[p], drs: A[p] === 1, ot: O[p] === 3 ? null : O[p], mode: M[p] - 1, shift: [G[j] - 1, G[k] - 1, u] }; } };
  }
  const H = (R3.lapRec ||= new Map()), id = `${rec}:${d}:${t.lap}`; let h = H.get(id); if (!h) {
    H.set(id, h = { x: null }); if (H.size > 8) H.delete(H.keys().next().value); (async () => {
      if (replayList == null) replayList = await replayApi().list() || []; const item = replaysHere(c).find(x => x.x.key === rec && !x.x.rebuilt); if (!item) return; const rp = await (R3.lapRp?.key === rec ? R3.lapRp.p : (R3.lapRp = { key: rec, p: replayState(item) }).p); if (!rp) return;
      const smp = rp.data.samples, i = (rp.data.meta.parts || []).map(p => p.idx).find(q => rp.idOf(q) === d); if (i == null || !smp.some(S => S.q)) return; const at = r3LapWay(smp, i, t.lap); if (!at) return; h.x = { smp, i, at }; R3.dirty = true;
    })().catch((e) => console.warn('the lap’s recording', e));
  }
  return { ready: () => !!h.x, moments: () => h.x ? r3Moments(h.x.smp, h.x.i) : [], when: (k, u) => h.x ? { smp: h.x.smp, i: h.x.i, T: h.x.at((k + u) * (t.bin || 25)) } : null, at: (_s, k, u) => h.x ? r3Drive(h.x.smp, h.x.i, h.x.at((k + u) * (t.bin || 25))) : null };
}
/** When a car was so many metres into a lap, in its recording: distance (m) to time. The distance is kept once a second; the speeds in between, five times a second, say how it was covered. */
function r3LapWay(smp, i, lap) {
  const V = []; for (const S of smp) if (S.q) S.q.k.forEach((k, j) => { if (!V.length || k > V[V.length - 1][0]) V.push([k, r3Quick(S.q, 0, i, j) / 3600]); }); if (V.length < 10) return null; const out = []; // (metres a millisecond)
  for (let q = 0; q < smp.length - 1; q++) {
    const A = smp[q], B = smp[q + 1], a = A.f.find(x => x[0] === i), b = B.f.find(x => x[0] === i); if (!a || !b || A.mk == null || !(B.mk > A.mk) || B.mk - A.mk > 4000 || (a[2] !== lap && b[2] !== lap) || b[2] - a[2] > 1) continue;
    const v = (k) => { let j = V.findIndex(x => x[0] >= k); if (j < 0) return V[V.length - 1][1]; if (!j) return V[0][1]; const [k0, v0] = V[j - 1], [k1, v1] = V[j]; return v0 + (v1 - v0) * (k - k0) / (k1 - k0); };
    const K = [A.mk, ...V.map(x => x[0]).filter(k => k > A.mk && k < B.mk), B.mk], D = [0]; for (let j = 1; j < K.length; j++) D.push(D[j - 1] + (v(K[j - 1]) + v(K[j])) / 2 * (K[j] - K[j - 1])); const all = D[D.length - 1];
    K.forEach((k, j) => { const d = a[2] === b[2] ? a[3] + (b[3] - a[3]) * (all > 0 ? D[j] / all : 0) : b[2] === lap ? b[3] - all + D[j] : a[3] + D[j]; if (!out.length || d > out[out.length - 1][0]) out.push([d, A.t + (k - A.mk) / (B.mk - A.mk) * (B.t - A.t)]); }); // (over the line the distance starts again)
  }
  if (out.length < 20) return null; return (d) => { let a = 0, b = out.length - 1; if (d <= out[0][0]) return out[0][1]; while (a < b) { const m = (a + b + 1) >> 1; if (out[m][0] <= d) a = m; else b = m - 1; } const p = out[a], q = out[Math.min(out.length - 1, a + 1)]; return q === p ? p[1] : p[1] + (q[1] - p[1]) * (d - p[0]) / (q[0] - p[0]); };
}
/** Where a lap is after t seconds: s along the line, o to its side (and o2, the side two metres on). */
function r3LapAt(l, t) {
  t = Math.max(0, Math.min(l.end, t)); let a = 0, b = l.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l.cum[m] <= t) a = m; else b = m - 1; } const d = l.cum[a + 1] - l.cum[a] || 1, u = Math.min(1, (t - l.cum[a]) / d);
  const v = (k) => k <= 0 || k >= l.n ? (l.S[a + 1] - l.S[a]) / d : (l.S[k + 1] - l.S[k - 1]) / (l.cum[k + 1] - l.cum[k - 1] || 1); const u2 = u * u, u3 = u2 * u; const s = (2 * u3 - 3 * u2 + 1) * l.S[a] + (u3 - 2 * u2 + u) * d * v(a) + (3 * u2 - 2 * u3) * l.S[a + 1] + (u3 - u2) * d * v(a + 1); // (the speed at each end, so it doesn't change in steps)
  const side = (f) => { const i = Math.floor(f), w = f - i, n = l.n, O = (k) => l.o[((k % n) + n) % n]; const p = O(i - 1), q = O(i), r = O(i + 1), e = O(i + 2); return 0.5 * (2 * q + (r - p) * w + (2 * p - 5 * q + 4 * r - e) * w * w + (3 * q - p - 3 * r + e) * w * w * w); };
  const f = a + (s - l.S[a]) / (l.S[a + 1] - l.S[a] || 1) - 0.5; return { s, o: side(f), o2: side(f + 0.08) };
}

/* ---- on the page ---- */
/** After every redraw: the view goes into the page's 3D box, and shows what that page is about. */
function r3Mount() {
  const box = R3.host?.isConnected ? R3.host : document.querySelector('.r3'); /* (host: a view of its own, out of sight, while pictures are made beforehand) */ if (!box || !r3On()) { R3.el?.remove(); return; }
  const el = r3View(); if (el.parentNode !== box) box.appendChild(el); if (!r3Start()) { r3Msg(R3.err); return; } r3Size();
  const c = career(); const clip = box.dataset.r3mode === 'clip', race = clip || box.dataset.r3mode === 'race' || box.dataset.r3mode === 'pred'; el.classList.toggle('is-clip', clip); if (clip && (!R3.clip?.parts?.length || RP !== R3.clip.rp)) { el.classList.add('held'); r3Msg(R3.clip?.bad || 'Reading the race…'); return; } if (race ? !RP : !R3.want) return; const r = race ? RP.r : R3.want.r, src = clip ? clipSource(c) : box.dataset.r3mode === 'pred' ? prSource(c) : race ? r3Race(c) : r3Laps(c, R3.want);
  const same = R3.src?.key === src.key; R3.src = src; if (!same) { r3Scaling(false, false); r3TvReset(); }
  if (!same) { R3.focus = clip ? R3.clip.parts[R3.clip.part].i : src.laps ? 1 : RP.data.meta.player; R3.lines = !!src.laps; R3.headSet = false; }
  if (!src.cars.some(q => q.i === R3.focus)) R3.focus = src.cars[0]?.i; r3Ui(); R3.dirty = true; r3Load(trackOf(r)); if (!R3.raf) { R3.at = performance.now(); R3.raf = requestAnimationFrame(r3Tick); }
}
async function r3Load(tid) {
  const full = scnOn(); if (R3.world?.tid !== tid || R3.world.full !== full) {
    const key = tid + (full ? '+' : ''); if (R3.loading === key) return; R3.loading = key; r3Drop(); r3Msg('Reading the track from F1 25…'); const t = D.TRACKS[tid]; let r = null; try { r = await (R3.loadP = window.api.replay3d.track(tid, [t?.circuit, t?.name, t?.city].filter(Boolean).join(' '), full)); } catch (e) { r = { ok: false, error: e.message }; }
    if (R3.loading !== key) return; R3.loading = null; if (!r?.ok) { r3Msg(r?.needGame ? 'F1 25 wasn’t found on this PC. Show Pitwall where it is in the Editor.' : r?.error || 'The track couldn’t be read.'); return; }
    R3.game = true; try { R3.world = r3World(r, tid); R3.world.tid = tid; R3.world.full = full; } catch (e) { console.error(e); r3Msg('The track couldn’t be drawn: ' + e.message); return; } if (typeof recGeoFix === 'function') try { recGeoFix(tid); } catch (e) { console.warn('reconstruct', e); } /* (a reconstructed race: worked out again on the track, now it's read) */ if (R3.cam.view === 'track') R3.cam.dist = r3Fit();
  }
  const S = R3.src, W = R3.world; if (R3.carsFor !== S.key) { R3.carsFor = S.key; R3.ready = false; r3Msg('Reading the cars…'); await (R3.carsP = r3Cars(S, W)); if (R3.carsFor === S.key && R3.world === W) R3.ready = true; } if (R3.src?.key === S.key && R3.world === W) r3Msg(''); R3.dirty = true;
}
/** The 3D view is on the page and still reading the track or the cars from F1 25: the race's clock waits for it, so it doesn't start on the wrong car. */
const r3Holding = () => !!(R3.el?.isConnected && r3On() && R3.src && (R3.loading || R3.world && !R3.ready));
/** Lets go of the track (the graphics card's memory goes with it). */
/** The replay's or the simulation's page was left: the track and the cars go, and the pictures made in advance for it kept in memory (they're kept on disk too). All read again on coming back. */
function r3Unload() { r3Drop(); if (typeof OP3 !== 'undefined') OP3.mem.clear(); if (typeof PRE !== 'undefined') { for (const b of PRE.bm.values()) b?.close?.(); PRE.bm.clear(); PRE.p.clear(); } }
function r3Drop() { r3ClearCars(); R3.carsFor = null; R3.ready = false; const W = R3.world; R3.world = null; if (!W) return; for (const x of W.bin) x.dispose?.(); W.sun.shadow.map?.dispose(); }
const el3Low = (S) => !S.laps && (r3TvOn().speed || r3TvOn().champ);
function r3Tick(now) {
  if (!R3.el?.isConnected || !r3On()) { sndHush(); R3.raf = 0; clearTimeout(R3.idle); R3.idle = setTimeout(() => { if (!R3.el?.isConnected) r3Unload(); }, 3000); return; } // (the page was left: what it read goes a moment later, read again on coming back)
  R3.raf = requestAnimationFrame(r3Tick); if (R3.clip?.saving || R3.busy) { R3.at = now; sndHush(); return; } /* (busy: pictures being made beforehand, and no sound meanwhile) */ if (R3.src?.playing() && R3.drawn.length && !document.hidden) r3Keep(now - R3.at); const dt = Math.min(0.1, (now - R3.at) / 1000); R3.at = now; const S = R3.src; if (!S || !R3.world || !S.laps && !RP) return; if (R3.ready) S.tick?.(dt); const T = S.time(); if (!R3.dirty && T === R3.now) { sndHush(); if (S.clip) R3.el.querySelector('[data-r3="play"]').textContent = S.playing() ? 'Pause' : 'Play'; if (S.clip) R3.el.classList.toggle('held', !S.playing()); return; } R3.now = T; R3.dirty = false;
  try { if (R3.covered && !R3.clip) sndHush(); /* (Broadcast mode's results over it all: nothing to see under them) */ else if (r3Draw(dt) || performance.now() < (TV.sliding || 0)) R3.dirty = true; } catch (e) { console.error(e); r3Msg('This couldn’t be drawn: ' + e.message); R3.src = null; return; }
  const q = (x) => R3.el.querySelector(x), put = (e, t) => { if (e.textContent !== t) e.textContent = t; }; const clk = (v) => S.laps ? `${Math.floor(v / 60)}:${(Math.floor(v * 10) / 10 % 60).toFixed(1).padStart(4, '0')}` : `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
  const C1 = S.at?.() ?? T; clipCaption(q('.clip-cap')); if (S.clip) R3.el.classList.toggle('held', !S.playing()); // (a video has a clock of its own)
  const BL = !S.clip && !S.laps && tbLineOn(), C2 = BL ? tbNow() : C1, D2 = BL ? tbTotal() : S.dur, on = BL ? tbPlaying() : S.playing(); /* (Broadcast mode: the opening and the results are on the timeline too) */ put(q('.r3-clock'), `${clk(C2)} / ${clk(D2)}`); put(q('[data-r3="play"]'), on ? 'Pause' : 'Play'); const k = q('[data-r3="seek"]'); if (document.activeElement !== k || on) k.value = C2 / D2 * 1000;
  r3Tv(); if (R3.scaling) { r3Frames(); R3.dirty = true; }
  const sp = q('[data-r3="speed"]'); if (document.activeElement !== sp && sp.value !== String(S.speed())) r3Ui();
  const g = S.gap?.(); q('.r3-gap').classList.toggle('up', r3TvOn().speed); q('.r3-gap').style.bottom = S.laps && TV.gapAt ? TV.gapAt + 'px' : ''; put(q('.r3-gap'), el3Low(S) ? '' : g ? `${S.cars[g.ahead].abbr} ahead by ${g.t.toFixed(2)} s` : S.note || '');
}
