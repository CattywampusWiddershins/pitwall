/* Pitwall — highlight videos in Stories. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------ a story's highlight, as it happened */
/*
  A story about contact, a battle or a new rivalry has its video in it, made from the race's recording like the 3D
  replay: the moment itself, with every car there. Contact is seen from the car behind; a battle's has each pass between its
  drivers, one after the other, as a broadcast would show them (14e-replay-cast.js). Nothing is stored: it's played from the race's recording as it's watched, with a
  replay state of its own, so a race open in Race Replay stays as it was.
*/
const CLIP = { before: 8, after: 5, end: 2 }; // s before a moment, after it, and more after the last one
/** What a story's video is about: { id, k, key (the recording), pairs, moves (contacts, or null: the passes between the pairs) } or null (also where F1 25 isn't on this PC: a console's races). */
function clipOf(s, x) {
  if (!r3Can() || R3.game === false || !x.r || !replayList) return null; const k = x.replay?.k || x.clip?.k, key = k && s.weekends[x.r.id]?.sessions?.[k]?.game?.key; if (!key || !replayList.some(y => y.key === key)) return null;
  const pairs = x.clip?.pairs || (x.replay?.ds?.length === 2 ? [x.replay.ds] : null); if (!pairs) return null;
  return { id: x.id, si: s.index, rid: x.r.id, k, key, pairs, moves: x.kind === 'incident' ? x.replay.hits || [{ a: pairs[0][0], b: pairs[0][1], lap: x.replay.lap, t: null }] : null };
}
/** The video in its story: the view while it's open, else its first picture with a play button. */
function clipHtml(s, x) {
  const v = clipOf(s, x); if (!v) return ''; if (R3.clip?.id === v.id) return clipBox();
  const t = D.TRACKS[trackOf(x.r)], n = (d) => lastName(gName(s, d)), what = v.moves ? 'The contact, onboard' : 'Every pass, as broadcast', who = v.pairs.length > 1 || v.moves?.length > 1 ? '' : `${n(v.pairs[0][0])} v ${n(v.pairs[0][1])} · `;
  const faces = v.pairs[0].map(d => `<i style="--c:${teamColor(s, d) || '#888'}">${avatar(career(), wearing(s, x.i ?? null), d, 84)}</i>`).join('');
  return `<button class="clip-p" data-act="clip-open" data-id="${esc(v.id)}" data-si="${s.index}"><span class="clip-f">${faces}</span><span class="clip-go"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg></span><span class="clip-t"><b>${esc(what)}</b><small>${esc(who)}${esc(x.r.name)}${v.k === 'SPR' ? ' sprint' : ''}${t?.circuit ? ` · ${esc(t.circuit)}` : ''}</small></span></button>`;
}
const clipBox = () => '<div class="r3 clip" data-r3mode="clip"></div>';

/* ---- what's in it ---- */
/** A moment on the recording's clock, from the session's (null: not in it, or before a recording that began part-way through). */
const clipAt = (smp, k) => { if (k == null) return null; const j = smp.findIndex(S => S.k != null && S.k >= k); return j < 0 || !j && smp[0].k > k + 3 ? null : smp[j].t; };
/** When two cars were closest on a lap (null: never both on it). */
function clipNear(smp, a, b, lap) {
  let best = null, bd = 1e9; for (const S of smp) { const x = S.f.find(y => y[0] === a), z = S.f.find(y => y[0] === b); if (!x || !z || x[2] !== lap || z[2] !== lap) continue; const d = Math.abs(x[3] - z[3]); if (d < bd) { bd = d; best = S.t; } } return best;
}
/** Every time two cars swapped places on the road: [{ t, i (who went ahead), o, pos, lap }]. Not round a pit stop (from five seconds before it to ten after the swap), and not a swap undone within five seconds. */
function clipPasses(smp, a, b) {
  const out = []; let was = null; const pits = smp.filter(S => S.f.some(y => (y[0] === a || y[0] === b) && y[6])).map(S => S.t), pitted = (t) => pits.some(p => p > t - 5 && p < t + 10);
  for (const S of smp) {
    const x = S.f.find(y => y[0] === a), z = S.f.find(y => y[0] === b); const on = x && z && x[1] && z[1] && x[7] === 2 && z[7] === 2; if (!on) { was = null; continue; }
    const pit = !!(x[6] || z[6]), up = x[1] < z[1]; if (was && !pit && !was.pit && up !== was.up && !pitted(S.t) && S.t > 5) { const w = up ? x : z, q = up ? z : x; const last = out[out.length - 1]; if (last && last.i === q[0] && S.t - last.t <= 5) out.pop(); else out.push({ t: S.t, i: w[0], o: q[0], pos: w[1], lap: w[2] }); }
    was = { up, pit };
  }
  return out;
}
/** The parts of a video, in order: [{ from, to, t (the moment), i (whose car), lap, a, b, pos }], cut where one runs into the next. */
function clipParts(v, rp) {
  const smp = rp.data.samples, iOf = {}; for (const x of smp[0]?.f || []) { const d = rp.idOf(x[0]); if (d) iOf[d] = x[0]; }
  const row = (i, t) => { let lo = 0, hi = smp.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (smp[m].t <= t) lo = m; else hi = m - 1; } return smp[lo].f.find(x => x[0] === i); }, runs = (i, t) => { const x = row(i, t); return !!x && (x[7] === 2 || x[7] === 3); };
  let L = [];
  if (v.moves) for (const m of v.moves) {
    const a = iOf[m.a], b = iOf[m.b]; if (a == null || b == null) continue; const t = clipAt(smp, m.t) ?? clipNear(smp, a, b, m.lap); if (t == null) continue;
    // seen from the car behind (the contact's in front of it), unless that's the one that stops there
    let i = (row(a, t - 2)?.[1] ?? 99) > (row(b, t - 2)?.[1] ?? 99) ? a : b; const o = i === a ? b : a; if (!runs(i, t + CLIP.after) && runs(o, t + CLIP.after)) i = o; L.push({ t, i, o: i === a ? b : a, lap: m.lap, hit: true });
  } else for (const [p, q] of v.pairs) if (iOf[p] != null && iOf[q] != null) L.push(...clipPasses(smp, iOf[p], iOf[q]));
  L.sort((x, y) => x.t - y.t); L = L.filter((x, k) => !k || x.t - L[k - 1].t >= 1 || x.i !== L[k - 1].i); const out = [];
  for (const m of L) {
    const was = out[out.length - 1]; let from = Math.max(0, m.t - CLIP.before); const end = Math.min(rp.dur, m.t + CLIP.after);
    if (was && from < was.to + 3) { if (from < was.to) was.to = Math.min(was.to, (was.t + m.t) / 2); from = was.to; } // (one runs on into the next: just another car's view)
    let to = end; while (to > m.t + 1 && !runs(m.i, to)) to -= 0.5; out.push({ ...m, from, to });
  }
  const last = out[out.length - 1]; if (last && runs(last.i, last.t + CLIP.after + CLIP.end)) last.to = Math.min(rp.dur, last.to + CLIP.end);
  let at = 0; for (const p of out) { p.at = at; at += p.to - p.from; } return out;
}

/* ---- playing it ---- */
/** Opens a story's video where its picture was clicked. */
async function clipOpen(el) {
  const c = career(), s = c.seasons[+el.dataset.si], x = s && !el.dataset.reel && socStories(c, s).find(q => q.id === el.dataset.id), v = el.dataset.reel ? s && reelOf(s, el.dataset.rid, el.dataset.k || 'R') : x && clipOf(s, x); if (!v) return; clipEnd(); const at0 = +el.dataset.at || 0; delete el.dataset.at; /* (a highlights video: from a chapter) */
  document.querySelectorAll('.r3.clip').forEach(e => e.remove()); // (one of another story: its picture is back at the next redraw)
  const C = R3.clip = { ...v, view: ui.view, at: 0, playing: true, part: -1, idx: -1, was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus, mode: TV.mode } }; if (v.reel) TV.mode = 0; /* (highlights: the tower on Interval) */
  const old = C.poster = el.outerHTML; const tpl = document.createElement('template'); tpl.innerHTML = clipBox(); el.replaceWith(tpl.content.firstElementChild); r3Mount(); if (!old) return;
  const r = s.calendar.find(y => y.id === v.rid); let rp = null; try { rp = v.reel ? await reelRace(s, r, v.k) : await replayState({ x: { key: v.key }, s, r, k: v.k }); } catch (e) { console.error(e); } if (R3.clip !== C) return;
  let plan = null; if (v.reel && rp) { plan = HL.plans.get(v.key) || reelPlan(rp); HL.plans.set(v.key, plan); try { C.end = await reelEndPrep(s, v.rid, v.k); } catch (e) { console.error(e); } if (R3.clip !== C) return; } /* (highlights end on the result and the championships) */ C.parts = rp ? plan ? plan.parts.map(p => ({ ...p })) : clipParts(v, rp) : []; C.tower = !!v.reel; C.tb = !!v.reel; /* (highlights: shown as True Broadcast shows a race) */ if (v.reel && C.parts.length && typeof pfAddPart === 'function') { pfAddPart(C.parts); setTimeout(() => { if (R3.clip === C) pfClipPrep(C).catch(e => console.warn('parc fermé', e)); }); } /* (highlights: the parc fermé after the finish) */ if (!C.parts.length) { C.bad = rp ? 'This moment isn’t in the race’s recording' : 'That recording couldn’t be read'; r3Msg(C.bad); return; }
  const z = C.parts[C.parts.length - 1]; C.dur = z.at + z.to - z.from; if (C.end && C.parts.length) { C.parts.push({ ...z, from: z.to, to: z.to, at: C.dur, end: true, label: '' }); C.end.at = C.dur; C.dur += C.end.dur; } C.rp = RP = rp; rp.speed = 1; rp.T = C.parts[0].from; { const v1 = v.moves ? 'onboard' : 'cast'; R3.cam = { view: v1, ...R3_VIEWS[v1][1] }; R3.cast = null; } R3.names = true; R3.lines = false; clipTo(Math.min(at0, C.dur - 1)); r3Mount();
}
/** The video's closed: the replay that was open (if any) and its view are as they were. */
function clipEnd() {
  const C = R3.clip; if (!C) return; R3.clip = null; if (typeof pfDrop === 'function') pfDrop(); if (typeof cmClipStop === 'function') cmClipStop(); RP = C.was.RP; TV.mode = C.was.mode ?? TV.mode; Object.assign(R3, { cam: C.was.cam, names: C.was.names, lines: C.was.lines, focus: C.was.focus, src: null, cast: null }); r3Msg(''); R3.el?.classList.remove('is-clip'); const b = R3.el?.closest('.r3.clip'); R3.el?.remove();
  if (b && C.poster) { const t = document.createElement('template'); t.innerHTML = C.poster; b.replaceWith(t.content.firstElementChild); }
}
/** Goes to a moment of the video: the race's clock, its state, and whose car it is. */
function clipTo(at) {
  const C = R3.clip; C.at = Math.max(0, Math.min(C.dur, at)); let k = C.parts.length - 1; while (k > 0 && C.parts[k].at > C.at) k--; if (C.parts[k].key && C.parts[k].key !== RP?.data?.meta?.key) { C.want = k; return; } /* (another race's: clipSwap reads it) */ const p = C.parts[k], T = p.hold ? p.from : Math.min(p.to, p.from + C.at - p.at), /* (hold: the race kept still, as on the grid under the intro's last shot) */ cut = k !== C.part, gap = Math.abs(T - RP.T) > 2;
  if (typeof PF !== 'undefined') { PF.f = p.pf ? (C.at - p.at) * PFX.fps : null; PF.film = null; } /* (the parc fermé: its own clock) */
  RP.T = T; const idx = replayIdx(T); if (idx !== C.idx) { C.idx = idx; replayTo(idx); }
  if (cut) { C.part = k; R3.cast = null; R3.focus = p.i; R3.headSet = false; R3.cam.yaw = 0; R3.cam.pitch = R3_VIEWS.onboard[1].pitch; if (gap && R3.world) R3.el.querySelector('.clip-cut')?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 500 }); }
  R3.dirty = true;
}
/** The video as what the 3D view shows: the race, with a clock of its own. */
function clipSource(c) {
  const C = R3.clip, base = r3Race(c); C.key3 = `clip:${C.id}:${C.rp?.data?.meta?.key || ''}`; const live = () => R3.clip === C;
  return { ...base, key: C.key3, clip: true, dur: C.dur, end: C.rp.dur, note: '', at: () => C.at, speed: () => 1, setSpeed() { }, playing: () => C.playing, seek: (t) => { if (live()) clipTo(t); }, play() { if (!live()) return; C.playing = !C.playing; if (C.playing && C.at >= C.dur - 0.05) clipTo(0); },
    skip(d) { const p = C.parts[C.part]; clipTo(d < 0 ? (C.at - p.at > 2 ? p.at : C.parts[Math.max(0, C.part - 1)].at) : C.parts[C.part + 1]?.at ?? C.dur); },
    tick(dt) { if (C.want != null) { clipSwap(); return; } if (live() && typeof cmClipTick === 'function') cmClipTick(C); /* (its commentary, as it plays) */ if (!live() || !C.playing || document.hidden) return; if (C.at + dt >= C.dur) { clipTo(C.dur); C.playing = false; return; } clipTo(C.at + dt); } };
}
/** The words along the bottom, as they are now: { lap, long, short, n (which part, of how many) }, or null. */
function clipWords() {
  const C = R3.clip, p = C?.parts?.[C.part]; if (!p || p.end || C.reel === 'mt' || C.tb) return null; /* (highlights: the broadcast graphics say it) */ if (p.label) return { lap: p.lap, long: p.label, short: p.label, n: '' }; const done = RP.T >= p.t; const say = (n) => !done ? `${n(p.i)} v ${n(p.o)}` : p.hit ? `${n(p.i)} and ${n(p.o)} touch` : `${n(p.i)} passes ${n(p.o)} for P${p.pos}`;
  return { lap: p.lap, long: say((i) => lastName(dName(RP.s, RP.idOf(i)))), short: say((i) => dAbbr(RP.s, RP.idOf(i))), n: C.parts.length > 1 ? `${C.part + 1} / ${C.parts.length}` : '' };
}
/** The words along the bottom: the lap, who's fighting, and what happened once it has. */
function clipCaption(el) {
  if (typeof reelEndLive === 'function') reelEndLive();
  const w = clipWords(); if (!w) { if (el.innerHTML) el.innerHTML = ''; return; }
  const h = `<span>LAP ${w.lap}</span><b>${esc(w.long)}</b><b class="short">${esc(w.short)}</b>${w.n ? `<small>${w.n}</small>` : ''}`; if (el._h !== h) { el._h = h; el.innerHTML = h; }
}

/* ---- saving it ---- */
const CLIP_REC = { w: 1920, h: 1080, fps: 30, bits: 20e6 }; // the saved video: its size (as chosen in Settings), pictures a second and bits a second at full HD
const VID_RES = [['screen', 'Your screen'], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']];
const vidRes = () => localStorage.getItem('pw.vidRes') || 'screen';
/** The screen's size in pixels, each side even (as a video must be). */
function clipScreenSize() { const r = window.devicePixelRatio || 1, e = (v) => Math.max(2, Math.round(v / 2) * 2); return [e(screen.width * r), e(screen.height * r)]; }
/** The size videos are saved: the screen's, or a height at 16:9. [w, h] */
function clipSize() { if (clipSize.force) return clipSize.force.slice(); /* (a phone's own size, while a video's made for it: phone-render.js) */ const v = vidRes(); if (v === 'screen') { const [w, h] = clipScreenSize(); return w * h > 3840 * 2400 ? [Math.round(w * 2160 / h / 2) * 2, 2160] : [w, h]; } const h = +v || 1080; return [Math.round(h * 16 / 9 / 2) * 2, h]; } // (bigger than 4K: brought down to 4K's height)
/** The broadcast's pictures made beforehand: the full-screen size, 1080 high at most (sharp in full screen, scaled down in the window). */
function preScreenWH() { const r = Math.min(2, devicePixelRatio || 1), cw = (screen.width || 1920) * r, ch = (screen.height || 1080) * r, k = Math.min(1, 1080 / ch); return [Math.round(cw * k / 2) * 2, Math.round(ch * k / 2) * 2]; }
/** One size for a picture made beforehand that the broadcast and a video both show (the tyres, the globe), where they're the same shape: the bigger of the two, up to 1440 high. Made for one, the other uses it (the user's ask); w × h, its own, where they aren't. */
function preShared(w, h) { if (clipSize.force) return [w, h]; const A = preScreenWH(), V = clipSize(), big = A[1] >= V[1] ? A : V; return Math.abs(A[0] / A[1] - V[0] / V[1]) < 0.01 && big[1] <= 1440 ? big : [w, h]; }
/** The season's racing shots and the logo for the broadcast: a video's size (they're kept on this PC at each size, so one made for a video is there for the broadcast, and the other way round), 1920 × 1080 past 1440 high. */
function preReelWH() { const V = clipSize.force ? null : clipSize(); return V && V[1] <= 1440 ? V : [1920, 1080]; }
/** The words along the bottom, drawn into a picture of the video (as clipCaption shows them over the view). */
function clipCapDraw(g, W, H) {
  const w = clipWords(); if (!w) return; const fs = Math.round(H * 0.028), lh = Math.round(fs * 2), y = H - Math.round(H * 0.06) - lh, pad = Math.round(fs * 0.75), font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif';
  g.font = `700 ${fs}px ${font}`; const a = `LAP ${w.lap}`, aw = g.measureText(a).width + pad * 2; g.font = `600 ${fs}px ${font}`; const bw = g.measureText(w.long).width + pad * 2; g.font = `400 ${Math.round(fs * 0.8)}px ${font}`; const cw = w.n ? g.measureText(w.n).width + pad : 0;
  const x = Math.round((W - aw - bw - cw) / 2); g.fillStyle = 'rgba(14, 15, 20, .93)'; g.fillRect(x, y, aw + bw + cw, lh); g.fillStyle = '#E10600'; g.fillRect(x, y, aw, lh); g.fillStyle = '#fff'; g.textBaseline = 'middle';
  g.font = `700 ${fs}px ${font}`; g.fillText(a, x + pad, y + lh / 2); g.font = `600 ${fs}px ${font}`; g.fillText(w.long, x + aw + pad, y + lh / 2); if (w.n) { g.font = `400 ${Math.round(fs * 0.8)}px ${font}`; g.fillStyle = '#aeb4c2'; g.fillText(w.n, x + aw + bw, y + lh / 2); }
}
/** Another race's part is next (a montage): its recording read, and the 3D view on its track with its cars. */
async function clipSwap() {
  const C = R3.clip, k = C?.want; if (k == null || C.swapping) return; C.swapping = true; const p = C.parts[k];
  try {
    const s = career().seasons[p.si], r = s?.calendar.find(y => y.id === p.rid); r3Msg(`Reading ${r?.name || 'the race'}…`); const rp = r ? await reelRace(s, r, p.k || 'R') : null; if (R3.clip !== C) return;
    if (!rp) { C.parts = C.parts.filter(q => q.key !== p.key); let at = 0; for (const q of C.parts) { q.at = at; at += q.to - q.from; } C.dur = at; C.want = null; if (!C.parts.length) { C.bad = 'Those recordings couldn’t be read'; r3Msg(C.bad); return; } clipTo(Math.min(C.at, C.dur)); return; }
    rp.speed = 1; C.rp = RP = rp; C.want = null; C.part = -1; C.idx = -1; R3.cast = null; clipTo(C.at); r3Mount();
  } finally { C.swapping = false; }
}
/** Waits until the 3D view has the race now playing ready to draw (false: it couldn't be, or the video was closed). */
async function clipReady(C) {
  const t0 = performance.now(); /* (waits for the race and its track being read, then rests: never asks flat out, see r3Settle) */
  while (R3.clip === C && (C.want != null || C.swapping || R3.loading || !R3.world || !R3.ready || R3.src?.key !== `clip:${C.id}:${C.rp?.data?.meta?.key || ''}`)) { if (C.want != null && !C.swapping) await clipSwap().catch(e => console.warn('clip', e)); if (C.bad || performance.now() - t0 > 180e3) return false; await r3Settle(); }
  return R3.clip === C;
}
/**
 * Makes the open video into an MP4 file, a picture at a time (each exactly a 30th of a second on, however long it takes
 * to draw, so nothing in it stutters), encoded here at a high bitrate: full HD with its words, and the tower for
 * highlights. A montage's shots are drawn race by race (each track read once) and put in their order in the file.
 * o: { song (an AudioBuffer under it all, faded out at the end), sound (the cars' engines, as the 3D view plays them),
 * bits, progress(f) }. Returns the file, or null.
 */
async function clipRecord(C, o = {}) {
  if (!o.grab && (!window.VideoEncoder || !window.AudioEncoder)) { toast('Videos can’t be made on this computer'); return null; } /* (o.grab: no video, the pictures put in it as webp, o.size big, for an opening to play) */
  if (typeof pfClipPrep === 'function' && C.parts?.some(p => p.pf)) await pfClipPrep(C); /* (its parc fermé ready, or taken out) */
  const [W, H] = o.size || clipSize(), { fps } = CLIP_REC, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const was = { at: C.at, playing: C.playing, ratio: R3.R.getPixelRatio() }; C.saving = true; C.playing = false; R3.el.classList.add('saving'); let ok = true, enc = null;
  const yieldNow = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); }); // (not a timer: a window in the background slows those down)
  try {
    // the shots, in the order they're drawn: a race's together
    const N = Math.max(1, Math.round(C.dur * fps)), P = C.parts.map((p, k) => ({ k, key: p.key || '', fs: Math.min(N, Math.ceil(p.at * fps - 1e-6)), fe: k === C.parts.length - 1 ? N : Math.min(N, Math.ceil(C.parts[k + 1].at * fps - 1e-6)), chunks: [] })).filter(x => x.fe > x.fs);
    const races = [...new Set([...P.filter(x => x.key).map(x => x.key), ''])]; /* (the races first, the graphics after: a title scene's screens show footage only once it has been drawn) */ const order = P.slice().sort((x, y) => races.indexOf(x.key) - races.indexOf(y.key) || x.fs - y.fs);
    let desc = null, err = null; const pend = []; if (!o.grab) enc = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) desc = m.decoderConfig.description; const b = new Uint8Array(c.byteLength); c.copyTo(b); const to = pend.shift(); to.chunks.push([b, c.type === 'key']); }, error: (e) => { err = e; } });
    const px = W * H, cfg = { codec: px <= 1920 * 1088 ? 'avc1.640028' : px <= 2560 * 1600 ? 'avc1.640032' : 'avc1.640033', width: W, height: H, bitrate: Math.round(Math.min(80e6, (o.bits || CLIP_REC.bits) * Math.max(0.5, px / (1920 * 1080)))), framerate: fps, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } }; /* (the H.264 level the size needs; the bitrate with it) */
    if (!o.grab) { let okc = (await VideoEncoder.isConfigSupported(cfg)).supported; for (const c2 of ['avc1.640033', 'avc1.640034', 'avc1.4d0033']) { if (okc) break; cfg.codec = c2; okc = (await VideoEncoder.isConfigSupported(cfg)).supported; } if (!okc) throw new Error(`this computer can’t encode videos ${W} × ${H}`); enc.configure(cfg); }
    const snd = o.sound ? await sndRecStart(C.dur) : null; let done = 0, n = 0;
    R3.R.setPixelRatio(1); R3.R.setSize(W, H, false); R3.camera.aspect = W / H; R3.camera.updateProjectionMatrix();
    for (const x of order) {
      for (let f = x.fs; f < x.fe; f++) {
        if (R3.clip !== C) throw new Error('it was closed'); if (err) throw err; const at = f / fps, gp = C.parts[x.k];
        if (gp.gfx) { C.at = at; if (gp.gfx === 'wc') wcDraw(g, W, H, C.wc, at - gp.at); else if (gp.gfx === 'bc-noir') { const R = C.bc?.noirReel, sh = R?.shots[gp.shot]; if (sh) await prePut(g, W, H, sh.frames, (at - gp.at + (gp.from || 0)) * R.fps); else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } } /* (the season's racing shots, filmed beforehand) */ else if (gp.gfx.startsWith('bc-')) { const u = at - gp.at + (gp.from || 0); try { const pre = typeof bcPreAt === 'function' && bcPreAt(C.bc, gp.gfx, u); if (pre) await Promise.all([].concat(pre).map(preBitmap)); /* (a picture made beforehand: read before it's drawn) */ if (gp.gfx === 'bc-intro' && typeof gtRec === 'function' && (gtRec(C.bc, u, f === x.fs, fps) || (typeof tyRec === 'function' && tyRec(C.bc, u, f === x.fs, fps)))) g.drawImage(R3.R.domElement, 0, 0, W, H); bcDraw(g, W, H, C.bc, gp.gfx, u); } finally { if (typeof GT !== 'undefined') GT.rec = null; if (typeof TY !== 'undefined') TY.rec = null; } } /* (the intro's circuit: the 3D under the map) */ else if (C.sd) sdFrame(g, W, H, C.sd, gp, at - gp.at); else tfSceneDraw(g, W, H, C.tf, at, null); } else { clipTo(at);
        if (C.want != null || !R3.ready) { if (!await clipReady(C)) throw new Error('a race couldn’t be read'); clipTo(at); R3.R.setSize(W, H, false); R3.camera.aspect = W / H; R3.camera.updateProjectionMatrix(); }
        if (snd) snd.at = at; const fin = C.end && at >= C.end.at; if (fin) { if (snd && !snd.quiet) { snd.quiet = true; for (const v of snd.v) sndTell(snd, v, { rpm: 5000, g: [0, 0, 0, 0], dop: 1 }); } reelEndDraw(g, W, H, C.end, at - C.end.at); } else { r3Draw(f === x.fs ? 0 : 1 / fps); if (gp.tfs) tfSceneDraw(g, W, H, C.tf, at, R3.R.domElement); else { g.drawImage(R3.R.domElement, 0, 0, W, H); if (!gp.noir && !gp.fly?.air && !gp.pf) { if (C.tower && !gp.rpl) reelTowerDraw(g, W, H); if (C.tb && typeof tbClipDraw === 'function') tbClipDraw(g, W, H, C, gp); clipCapDraw(g, W, H); } if (C.bc && typeof bcSeam === 'function') bcSeam(g, W, H, C, gp, at); const cd = reelCardAt(C, at); if (cd) lapCardDraw(g, W, H, cd[0].lap, cd[1]); if (C.mo) moDraw(g, W, H, C.mo, at); if (C.ts) tsDraw(g, W, H, C.ts, at); } } } /* (the end pages: the graphic alone, and the engines quiet) */
        { const Z = typeof pfZone === 'function' && pfZone(C); if (Z) pfOver(g, W, H, Z, at); } /* (the parc fermé's bars and the winner's card) */
        if (o.grab) { const ff = f; (o.wait ||= []).push(new Promise(res => cv.toBlob(b => { o.grab[ff] = b; res(); }, 'image/webp', 0.88))); if (o.wait.length > 6) await o.wait.shift(); if (!(++done % 3)) { o.progress?.(done / N); await yieldNow(); } continue; } /* (taken as it is when asked) */
        const fr = new VideoFrame(cv, { timestamp: Math.round(n++ * 1e6 / fps), duration: Math.round(1e6 / fps) }); pend.push(x); enc.encode(fr, { keyFrame: f === x.fs || (f - x.fs) % (fps * 2) === 0 }); fr.close();
        while (enc.encodeQueueSize > 3 && !err) await encRoom(enc); if (!(++done % 3)) { if (o.progress) o.progress(done / N * 0.92); else r3Msg(`Making the video… ${Math.round(done / N * 92)}%`); await yieldNow(); }
      }
      const gp = C.parts[x.k], nx = C.parts[x.k + 1]; if (snd && !gp.gfx && !(nx && !nx.gfx && nx.key === gp.key)) { snd.at = x.fe / fps; for (const v of snd.v) { sndTell(snd, v, { rpm: 5000, g: [0, 0, 0, 0], dop: 1 }); v.g.gain.setTargetAtTime(0, snd.at, 0.03); } } /* (the shot's over: its engines don't carry on under what follows) */
    }
    if (o.grab) { await Promise.all(o.wait || []); return o.grab; }
    await enc.flush(); if (err) throw err; if (!desc) throw new Error('nothing was encoded');
    // the sound: the song and the engines, made all at once, then encoded
    let aud = null; const say = (t) => o.progress ? o.progress(0.93, t) : r3Msg(t);
    const talk = typeof cmClipLines === 'function' && !!cmClipLines(C)?.length; /* (the commentators, dev mode) */
    if (o.song || snd || o.under || talk) { say('Making the sound…'); const buf = await sndRecFinish(snd, C.dur, o.under ? null : o.song); if (o.under) clipUnder(buf, o.under); if (talk) await cmMix(C, buf, say); /* (the engines brought up on their own, then the music laid under them) */ say('Encoding the sound…'); aud = await clipAac(buf); }
    const mp4 = mp4Writer({ w: W, h: H, fps, desc }, aud && { rate: 48000, ch: 2, desc: aud.desc });
    for (const x of P) for (const [b, key] of x.chunks) mp4.video(b, key); if (aud) for (const [b, d] of aud.chunks) mp4.audio(b, d);
    return mp4.finish();
  } catch (e) { console.error(e); if (R3.clip === C) toast('The video couldn’t be made: ' + e.message); ok = false; return null; }
  finally { C.saving = false; SND.rec = null; try { enc?.state !== 'closed' && enc?.close(); } catch { } R3.el?.classList.remove('saving'); r3Msg(''); if (R3.R) { R3.R.setPixelRatio(was.ratio); r3Size(); } if (ok && R3.clip === C) { clipTo(Math.min(was.at, C.dur)); C.playing = false; } }
}
/** Sound (an AudioBuffer) as AAC: { desc, chunks: [[bytes, samples]] }. */
async function clipAac(buf) {
  const out = { desc: null, chunks: [] }; let err = null; const enc = new AudioEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) out.desc = m.decoderConfig.description; const b = new Uint8Array(c.byteLength); c.copyTo(b); out.chunks.push([b, Math.round(c.duration * 48000 / 1e6) || 1024]); }, error: (e) => { err = e; } });
  enc.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }); const n = buf.length, L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, step = 48000;
  for (let i = 0; i < n; i += step) { const k = Math.min(step, n - i), d = new Float32Array(k * 2); d.set(L.subarray(i, i + k), 0); d.set(R.subarray(i, i + k), k); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d }); enc.encode(a); a.close(); if (err) throw err; }
  await enc.flush(); enc.close(); if (err) throw err; if (!out.desc) out.desc = new Uint8Array([0x11, 0x90]); return out; // (AAC-LC, 48 kHz, stereo)
}
/** Saves the open video as a file where the user picks. */
async function clipSave(asked = false) {
  const C = R3.clip; if (!C?.parts?.length || C.saving) return; if (!R3.ready) { toast('Still reading the cars from F1 25 — try again in a moment'); return; }
  if (!asked && typeof cmAsk === 'function' && cmClipRace(C)) return cmAsk('Save the video', 'Save MP4', cmClipTalk(C), (on) => { if (on != null) C.talk = on; if (R3.clip === C) clipSave(true); }); /* (with commentary or without: a tick box, dev mode) */
  const blob = await clipRecord(C, C.reel === 'hl' ? { sound: true } : {}); if (!blob) return; const type = blob.type;
  const s = RP.s, r = RP.r, t = r && D.TRACKS[trackOf(r)], kind = C.reel === 'hl' ? 'highlights' : C.moves ? 'contact' : 'battle', duels = C.reel ? [] : [...new Set(C.parts.map(p => [p.i, p.o].map(i => dAbbr(s, RP.idOf(i))).join('-v-')))], who = duels.length === 1 ? '-' + duels[0] : ''; /* (who's in it, as it plays) */
  clipDownload(blob, `pitwall-${s?.year || ''}-${(t?.name || r?.name || 'race').replace(/[^\w]+/g, '-').toLowerCase()}-${kind}${who.toLowerCase()}.${type.includes('mp4') ? 'mp4' : 'webm'}`);
}
/** Lays a song (as long as the video, silent where it should be) into the sound, brought up to a set loudness. */
function clipUnder(buf, song) {
  const k = sndSongGain(song) * thVol(); /* (to the same loudness as a montage's song, then the music volume set in Settings) */
  for (let c = 0; c < buf.numberOfChannels; c++) { const O = buf.getChannelData(c), I = song.getChannelData(Math.min(c, song.numberOfChannels - 1)); for (let i = 0, n = Math.min(O.length, I.length); i < n; i++) O[i] = Math.max(-1, Math.min(1, O[i] + I[i] * k)); }
}
function clipDownload(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
