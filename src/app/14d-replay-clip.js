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
  const c = career(), s = c.seasons[+el.dataset.si], x = s && socStories(c, s).find(q => q.id === el.dataset.id), v = x && clipOf(s, x); if (!v) return; clipEnd();
  document.querySelectorAll('.r3.clip').forEach(e => e.remove()); // (one of another story: its picture is back at the next redraw)
  const C = R3.clip = { ...v, view: ui.view, at: 0, playing: true, part: -1, idx: -1, was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus } };
  const old = C.poster = el.outerHTML; const tpl = document.createElement('template'); tpl.innerHTML = clipBox(); el.replaceWith(tpl.content.firstElementChild); r3Mount(); if (!old) return;
  const r = s.calendar.find(y => y.id === v.rid); let rp = null; try { rp = await replayState({ x: { key: v.key }, s, r, k: v.k }); } catch (e) { console.error(e); } if (R3.clip !== C) return;
  C.parts = rp ? clipParts(v, rp) : []; if (!C.parts.length) { C.bad = rp ? 'This moment isn’t in the race’s recording' : 'That recording couldn’t be read'; r3Msg(C.bad); return; }
  const z = C.parts[C.parts.length - 1]; C.dur = z.at + z.to - z.from; C.rp = RP = rp; rp.speed = 1; rp.T = C.parts[0].from; { const v1 = v.moves ? 'onboard' : 'cast'; R3.cam = { view: v1, ...R3_VIEWS[v1][1] }; R3.cast = null; } R3.names = true; R3.lines = false; clipTo(0); r3Mount();
}
/** The video's closed: the replay that was open (if any) and its view are as they were. */
function clipEnd() {
  const C = R3.clip; if (!C) return; R3.clip = null; RP = C.was.RP; Object.assign(R3, { cam: C.was.cam, names: C.was.names, lines: C.was.lines, focus: C.was.focus, src: null, cast: null }); r3Msg(''); R3.el?.classList.remove('is-clip'); const b = R3.el?.closest('.r3.clip'); R3.el?.remove();
  if (b) { const t = document.createElement('template'); t.innerHTML = C.poster; b.replaceWith(t.content.firstElementChild); }
}
/** Goes to a moment of the video: the race's clock, its state, and whose car it is. */
function clipTo(at) {
  const C = R3.clip; C.at = Math.max(0, Math.min(C.dur, at)); let k = C.parts.length - 1; while (k > 0 && C.parts[k].at > C.at) k--; const p = C.parts[k], T = Math.min(p.to, p.from + C.at - p.at), cut = k !== C.part, gap = Math.abs(T - RP.T) > 2;
  RP.T = T; const idx = replayIdx(T); if (idx !== C.idx) { C.idx = idx; replayTo(idx); }
  if (cut) { C.part = k; R3.cast = null; R3.focus = p.i; R3.headSet = false; R3.cam.yaw = 0; R3.cam.pitch = R3_VIEWS.onboard[1].pitch; if (gap && R3.world) R3.el.querySelector('.clip-cut')?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 500 }); }
  R3.dirty = true;
}
/** The video as what the 3D view shows: the race, with a clock of its own. */
function clipSource(c) {
  const C = R3.clip, base = r3Race(c); C.key3 ||= `clip:${C.id}`; const live = () => R3.clip === C;
  return { ...base, key: C.key3, clip: true, dur: C.dur, end: C.rp.dur, note: '', at: () => C.at, speed: () => 1, setSpeed() { }, playing: () => C.playing, seek: (t) => { if (live()) clipTo(t); }, play() { if (!live()) return; C.playing = !C.playing; if (C.playing && C.at >= C.dur - 0.05) clipTo(0); },
    skip(d) { const p = C.parts[C.part]; clipTo(d < 0 ? (C.at - p.at > 2 ? p.at : C.parts[Math.max(0, C.part - 1)].at) : C.parts[C.part + 1]?.at ?? C.dur); },
    tick(dt) { if (!live() || !C.playing || document.hidden) return; if (C.at + dt >= C.dur) { clipTo(C.dur); C.playing = false; return; } clipTo(C.at + dt); } };
}
/** The words along the bottom, as they are now: { lap, long, short, n (which part, of how many) }, or null. */
function clipWords() {
  const C = R3.clip, p = C?.parts?.[C.part]; if (!p) return null; const done = RP.T >= p.t; const say = (n) => !done ? `${n(p.i)} v ${n(p.o)}` : p.hit ? `${n(p.i)} and ${n(p.o)} touch` : `${n(p.i)} passes ${n(p.o)} for P${p.pos}`;
  return { lap: p.lap, long: say((i) => lastName(dName(RP.s, RP.idOf(i)))), short: say((i) => dAbbr(RP.s, RP.idOf(i))), n: C.parts.length > 1 ? `${C.part + 1} / ${C.parts.length}` : '' };
}
/** The words along the bottom: the lap, who's fighting, and what happened once it has. */
function clipCaption(el) {
  const w = clipWords(); if (!w) { if (el.innerHTML) el.innerHTML = ''; return; }
  const h = `<span>LAP ${w.lap}</span><b>${esc(w.long)}</b><b class="short">${esc(w.short)}</b>${w.n ? `<small>${w.n}</small>` : ''}`; if (el._h !== h) { el._h = h; el.innerHTML = h; }
}

/* ---- saving it ---- */
const CLIP_REC = { w: 1920, h: 1080, fps: 30, bits: 12e6 }; // the saved video: its size, pictures a second and bits a second
/** The words along the bottom, drawn into a picture of the video (as clipCaption shows them over the view). */
function clipCapDraw(g, W, H) {
  const w = clipWords(); if (!w) return; const fs = Math.round(H * 0.028), lh = Math.round(fs * 2), y = H - Math.round(H * 0.06) - lh, pad = Math.round(fs * 0.75), font = getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif';
  g.font = `700 ${fs}px ${font}`; const a = `LAP ${w.lap}`, aw = g.measureText(a).width + pad * 2; g.font = `600 ${fs}px ${font}`; const bw = g.measureText(w.long).width + pad * 2; g.font = `400 ${Math.round(fs * 0.8)}px ${font}`; const cw = w.n ? g.measureText(w.n).width + pad : 0;
  const x = Math.round((W - aw - bw - cw) / 2); g.fillStyle = 'rgba(14, 15, 20, .93)'; g.fillRect(x, y, aw + bw + cw, lh); g.fillStyle = '#E10600'; g.fillRect(x, y, aw, lh); g.fillStyle = '#fff'; g.textBaseline = 'middle';
  g.font = `700 ${fs}px ${font}`; g.fillText(a, x + pad, y + lh / 2); g.font = `600 ${fs}px ${font}`; g.fillText(w.long, x + aw + pad, y + lh / 2); if (w.n) { g.font = `400 ${Math.round(fs * 0.8)}px ${font}`; g.fillStyle = '#aeb4c2'; g.fillText(w.n, x + aw + bw, y + lh / 2); }
}
/** Saves the open video as a file (MP4; WebM where the system can't make one): played through a picture at a time, full HD, with its words, then saved where the user picks. */
async function clipSave() {
  const C = R3.clip; if (!C?.parts?.length || C.saving) return; if (!R3.ready) { toast('Still reading the cars from F1 25 — try again in a moment'); return; }
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)); if (!type) { toast('Videos can’t be made on this computer'); return; }
  const { w: W, h: H, fps } = CLIP_REC, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), stream = cv.captureStream(0), tr = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: CLIP_REC.bits }), parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data); const done = new Promise(res => { rec.onstop = res; });
  const was = { at: C.at, playing: C.playing, ratio: R3.R.getPixelRatio() }; C.saving = true; C.playing = false; R3.el.classList.add('saving');
  const yieldNow = () => new Promise(res => { const m = new MessageChannel(); m.port1.onmessage = res; m.port2.postMessage(0); }); // (not a timer: a window in the background slows those down)
  try {
    R3.R.setPixelRatio(1); R3.R.setSize(W, H, false); R3.camera.aspect = W / H; R3.camera.updateProjectionMatrix(); rec.start();
    const n = Math.ceil(C.dur * fps), t0 = performance.now(); clipTo(0);
    for (let f = 0; f <= n && R3.clip === C; f++) {
      clipTo(f / fps); r3Draw(f ? 1 / fps : 0); g.drawImage(R3.R.domElement, 0, 0, W, H); clipCapDraw(g, W, H); tr.requestFrame();
      r3Msg(`Making the video… ${Math.round(f / n * 100)}%`); while (performance.now() - t0 < (f + 1) * 1000 / fps) await yieldNow(); // (a picture every 30th of a second: the file's clock is the real one)
    }
    rec.stop(); await done;
  } catch (e) { console.error(e); toast('The video couldn’t be made: ' + e.message); try { rec.state !== 'inactive' && rec.stop(); } catch { } C.failed = true; }
  finally { C.saving = false; R3.el?.classList.remove('saving'); r3Msg(''); if (R3.R) { R3.R.setPixelRatio(was.ratio); r3Size(); } } // (back to the size of the view on the page)
  if (C.failed) { C.failed = false; return; } if (R3.clip !== C) return; clipTo(was.at); C.playing = false;
  const blob = new Blob(parts, { type }), s = RP.s, r = RP.r, t = r && D.TRACKS[trackOf(r)], kind = C.moves ? 'contact' : 'battle', duels = [...new Set(C.parts.map(p => [p.i, p.o].map(i => dAbbr(s, RP.idOf(i))).join('-v-')))], who = duels.length === 1 ? '-' + duels[0] : ''; /* (who's in it, as it plays) */
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `pitwall-${s?.year || ''}-${(t?.name || r?.name || 'race').replace(/[^\w]+/g, '-').toLowerCase()}-${kind}${who.toLowerCase()}.${type.includes('mp4') ? 'mp4' : 'webm'}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
