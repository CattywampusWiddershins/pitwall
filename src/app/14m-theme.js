/* Pitwall — the theme songs. Part of the renderer, split into files that load in order (see index.html).
   Three songs the user adds in Settings, kept on this PC only (the files in IndexedDB, the rest in localStorage): the
   theme, the Sprint's version of it (a Sprint without one uses the theme), and the title showdown's (without one, the
   showdown has its piece of the theme). The title showdown plays only before a final race that decides the title, after
   the title sequence and before the race intro; any other race goes from the title sequence straight to the intro. A song file doesn't say where its
   parts are, so Pitwall guesses from its loudness and shows markers the user can drag: each part (the title sequence,
   the race intro, the grid loop) has its own start and end, anywhere in the song, as a real broadcast uses them (the
   title sequence is often the song's ending; the grid part loops, under the starting grid and the results pages). A Sprint's song has no title sequence: the theme's is used for both. Montages use the
   theme unless another song is picked for one.
   Each part can also have a start piece and an end piece of its own (each ticked on or off): the start plays first,
   then the part's normal piece (looped to fill the time), then the end. Every join (the song starting, start into
   normal, normal into end, one part into the next, the song ending) is a cut unless the user picks a fade for it. */
'use strict';
const TH = { cache: {}, play: null, tl: {} };
const TH_KINDS = { race: { name: 'Theme song', secs: ['title', 'showdown', 'intro', 'grid'] }, spr: { name: 'Sprint theme', secs: ['intro', 'grid'] }, sd: { name: 'Title showdown song', secs: ['showdown'] } };
const TH_SECS = { title: ['Title sequence', '#e10600'], showdown: ['Title showdown', '#d9a514'], intro: ['Race intro', '#2f7cf6'], grid: ['Grid loop ↻', '#00d26a'] };
const TH_SLOTS = { s: 'Start', n: 'Normal', e: 'End' };
const TH_JOIN = { cut: 'Cut', cross: 'Crossfade', dip: 'Fade out, then in', out: 'Fade out', in: 'Fade in' }, TH_BEGIN = { cut: 'Cut in', in: 'Fade in' }, TH_END = { cut: 'Cut off', out: 'Fade out' };
/** A song's parts: { title?, intro, grid }, each [start, end] in seconds. Songs saved before the parts were apart had their markers one after another. */
function thSecs(m) {
  if (!m) return null; let S = m.sec; if (!S) { const z = m.marks || [], o = z.length === 4 ? 1 : 0; S = {}; if (o) S.title = [z[0], z[1]]; S.intro = [z[o], z[o + 1]]; S.grid = [z[o + 1], z[o + 2]]; }
  if (S.title && !S.showdown && m.dur) S = { ...S, showdown: thSdGuess({ ...m, sec: S }) }; /* (a theme saved before the showdown had a part: it gets one) */ return S;
}
/** The title showdown's piece of the theme, before one is set: from where the song gets going (its hardest hits are often there), a minute and a half. */
/** The showdown's piece, a first guess: the song's loudest 90 s (its peaks' average) after the title sequence's piece where the song's long enough, else anywhere. */
const thSdGuess = (m) => { const pk = m.peaks || [], n = pk.length, D = m.dur || 0, L = Math.min(90, D), w = Math.max(1, Math.round(n * L / Math.max(1, D))), t1 = m.sec?.title?.[1] ?? 0; if (!n || !D) return [0, +L.toFixed(2)];
  const cs = [0]; for (const v of pk) cs.push(cs[cs.length - 1] + v); const best = (from) => { let bi = -1, bv = -1; for (let i = from; i + w <= n; i++) { const v = cs[i + w] - cs[i]; if (v > bv) { bv = v; bi = i; } } return bi; };
  let i = best(Math.ceil(t1 / D * n)); if (i < 0) i = best(0); const a0 = +(Math.max(0, i) / n * D).toFixed(2); return [a0, +Math.min(D, a0 + L).toFixed(2)]; };
const thMeta = (k) => { try { return JSON.parse(localStorage.getItem('pw.th.' + k) || 'null'); } catch { return null; } };
const thSave = (k, m) => { TH.tl = {}; if (TH.cache[k] && m) Object.assign(TH.cache[k], thCfg(m)); return m ? localStorage.setItem('pw.th.' + k, JSON.stringify(m)) : localStorage.removeItem('pw.th.' + k); };
/** The song a session uses: a Sprint's own, else the theme ('race' | 'spr' | null). */
const thFor = (sprint) => sprint && thMeta('spr') ? 'spr' : thMeta('race') ? 'race' : null;
/** The song the title showdown plays: its own, else the theme (read, with its showdown piece), or null. */
async function thSdSong() { const own = thMeta('sd') ? await thLoad('sd').catch(() => null) : null; if (own?.sec?.showdown) return own; const T = await thLoad('race').catch(() => null); return T?.sec?.showdown ? T : null; }
/** The song, read: { name, dur, peaks, sec, ss, se, use, tr (see thCfg), buf }, or null. */
async function thLoad(k) {
  if (!k) return null; if (TH.cache[k]) return TH.cache[k]; const m = thMeta(k); if (!m) return null;
  const blob = await mtGet('theme:' + k).catch(() => null); if (!blob) return null;
  const ac = new AudioContext(); try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return TH.cache[k] = { ...m, ...thCfg(m), k, buf }; } finally { ac.close(); }
}
/** The song's loudness, a value every quarter second, and the parts guessed from it. */
function thShape(buf) {
  const sr = buf.sampleRate, hop = Math.round(sr * 0.25), D0 = buf.getChannelData(0), D1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : D0, rms = [];
  for (let i = 0; i + hop <= D0.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j += 4) { const x = (D0[j] + D1[j]) / 2; s += x * x; } rms.push(Math.sqrt(s / (hop / 4))); }
  const mx = Math.max(1e-6, ...rms), v = rms.map(x => x / mx), n = v.length, sm = v.map((_, i) => { let a = 0, c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) { a += v[j]; c++; } return a / c; });
  const on = (i) => sm[i] > 0.12, first = Math.max(0, sm.findIndex((_, i) => on(i))), last = n - 1 - Math.max(0, sm.slice().reverse().findIndex((_, i) => on(n - 1 - i)));
  const dip = (a, b) => { let k = Math.round(a * n); for (let i = Math.round(a * n); i < Math.round(b * n); i++) if (sm[i] < sm[k]) k = i; return k; };
  const T = (i) => +(i * 0.25).toFixed(2), intro = dip(0.2, 0.45), grid = dip(Math.max(0.5, intro / n + 0.15), 0.85);
  const peaks = []; for (let i = 0; i < 300; i++) { const a = Math.floor(i / 300 * n), b = Math.max(a + 1, Math.floor((i + 1) / 300 * n)); peaks.push(+Math.max(...v.slice(a, b)).toFixed(2)); }
  const end = Math.max(grid + 8, last); return { peaks, all: [T(first), T(intro), T(grid), T(end)], sec: { title: [T(Math.max(0, end - 244)), T(end)], intro: [T(intro), T(Math.min(end, intro + 240))], grid: [T(grid), T(Math.min(end, grid + 77))] } }; /* (the title sequence: the song's last minute, ending on its final hit) */
}
async function thUpload(k, file) {
  if (!file) return; toast('Reading the song…');
  try { const ac = new AudioContext(); let buf; try { buf = await ac.decodeAudioData(await file.arrayBuffer()); } finally { ac.close(); }
    const sh = thShape(buf), m = { name: file.name, dur: buf.duration, peaks: sh.peaks, sec: sh.sec }; if (k === 'spr') delete m.sec.title; if (k === 'race') m.sec.showdown = thSdGuess(m); if (k === 'sd') m.sec = { showdown: [Math.max(sh.all[0], sh.all[3] - 90), sh.all[3]] }; /* (its own song: its last minute and a half, ending on its final hit) */ m.sec = thCfg(m).sec; await mtPut('theme:' + k, file);
    TH.cache[k] = null; thSave(k, m); render(); toast(`${TH_KINDS[k].name} saved: check its markers`);
  } catch (e) { toast('That song couldn’t be read: ' + e.message); }
}
/** The music's volume in everything it's under (videos, the Broadcast mode opening, these previews): 0 to 1.5, 1 the set loudness. */
const thVol = () => { const v = parseFloat(localStorage.getItem('pw.th.vol')); return v >= 0 && v <= 1.5 ? v : 1; };
/** Each part's longest: the broadcast's own (a shorter one is looped to fill its time, never cut). Its start and end pieces together: half of it at most. */
const thMax = (p) => p === 'title' ? 60 : p === 'showdown' ? 120 : p === 'intro' ? BCI.len : BC.pair * 12; /* (the showdown: as long as its races make it, two minutes at most) */
const thLen = (r) => r[1] - r[0];
/**
  A song's whole set-up, its gaps filled in and each part kept to its longest: sec (each part's normal piece), ss and
  se (its start and end pieces, kept even while ticked off), use ({ s, e }: which are on) and tr (each join: cut unless
  picked). A start keeps its start, an end its end; the normal piece is what's left (the title sequence's, with no end
  piece, keeps its end: its final hit).
*/
function thCfg(m) {
  const sec = thSecs(m) || {}, dur = m.dur || 1e9, C = { sec: {}, ss: {}, se: {}, use: {}, tr: { ...(m.tr || {}) } }, f2 = (r) => r.map(v => +v.toFixed(2));
  for (const [p, r] of Object.entries(sec)) {
    if (!r) continue; const [a, b] = r, mx = thMax(p), half = mx / 2, on = { s: !!m.use?.[p]?.s, e: !!m.use?.[p]?.e };
    const end = on.s && !on.e || !on.s && !on.e && (p === 'title' || p === 'showdown'), fit = (room) => b - a <= room ? [a, b] : end ? [b - room, b] : [a, a + room], n0 = fit(mx); /* (too long: cut on the side of a start piece, else the end's; the title sequence's and the showdown's on their own keep their end, their final hit) */
    let s = m.ss?.[p] || [n0[0], Math.min(n0[1] - 2, n0[0] + 5)], e = m.se?.[p] || [Math.max(n0[0] + 2, n0[1] - 5), n0[1]]; /* (not yet set: the normal piece's first or last five seconds) */
    if (thLen(s) > half - (on.e ? 1 : 0)) s = [s[0], s[0] + half - (on.e ? 1 : 0)];
    const eMax = half - (on.s ? thLen(s) : 0); if (thLen(e) > eMax) e = [e[1] - Math.max(1, eMax), e[1]];
    const n = fit(mx - (on.s ? thLen(s) : 0) - (on.e ? thLen(e) : 0));
    C.sec[p] = f2(n); C.ss[p] = f2(s); C.se[p] = f2(e); C.use[p] = on;
  }
  return C;
}
/** A song's set-up kept as it's shown: its normal pieces, and the start and end pieces the user has set (one never set follows its normal piece), each within its limits. */
function thKeep(m) { const C = thCfg(m); m.sec = C.sec; for (const z of ['ss', 'se']) if (m[z]) for (const p of Object.keys(m[z])) if (C[z][p]) m[z][p] = C[z][p]; return m; }
/** Kept for anything that only has a part's normal pieces: each no longer than it can be. */
function thFit(S) { return thCfg({ sec: S }).sec; }
const thNext = (k, p) => { const L = TH_KINDS[k].secs, i = L.indexOf(p); return i >= 0 && i < L.length - 1 ? L[i + 1] : null; };

/**
  What a song plays for one part from t0 to t1: its pieces, { T, p, slot ('s' | 'n' | 'e'), a (where in the song), at,
  len, seam (a loop of the normal piece starting again: a cut) }. The start piece first, the end piece last, the normal
  piece between, looped to fill: from its start when an end piece follows it (or it's the grid's loop), else laid so
  it ends on its own end.
*/
function thPart(T, p, t0, t1) {
  const out = [], u = T.use?.[p] || {}, n = T.sec?.[p]; if (!n || t1 - t0 < 0.05) return out;
  const sL = u.s ? Math.min(thLen(T.ss[p]), t1 - t0) : 0, eL = u.e ? Math.min(thLen(T.se[p]), Math.max(0, t1 - t0 - sL)) : 0;
  if (sL > 0.01) out.push({ T, p, slot: 's', a: T.ss[p][0], at: t0, len: sL });
  const m0 = t0 + sL, m1 = t1 - eL, M = m1 - m0, nL = thLen(n), fwd = u.e || p === 'grid';
  if (M > 0.05 && nL > 0.2) {
    if (nL >= M) out.push({ T, p, slot: 'n', a: fwd ? n[0] : n[1] - M, at: m0, len: M });
    else if (fwd) { for (let t = m0, j = 0; t < m1 - 0.05; t += nL, j++) out.push({ T, p, slot: 'n', a: n[0], at: t, len: Math.min(nL, m1 - t), seam: j > 0 }); }
    else { const x = M % nL; let t = m0, j = 0; if (x > 0.75 || (x > 0.01 && n[0] < x)) { out.push({ T, p, slot: 'n', a: n[0], at: t, len: x }); t += x; j++; } else if (x > 0.01) { out.push({ T, p, slot: 'n', a: n[0] - x, at: t, len: nL + x }); t += nL + x; j++; } /* (a moment more from just before it: no tiny piece) */
      for (; t < m1 - 0.05; t += nL, j++) out.push({ T, p, slot: 'n', a: n[0], at: t, len: Math.min(nL, m1 - t), seam: j > 0 }); }
  }
  if (eL > 0.01) out.push({ T, p, slot: 'e', a: T.se[p][1] - eL, at: m1, len: eL });
  return out;
}
/** How a piece joins the one before it ('begin' for the first): from the set-up of the song the piece is in. */
function thJoin(prev, x) {
  if (!prev || x.at > prev.at + prev.len + 0.05) return x.T.tr?.begin || 'cut'; if (x.seam) return 'cut'; /* (after a gap, as under the results pages: the song starting again) */
  if (prev.p !== x.p && (prev.p === 'showdown' || x.p === 'showdown')) return (x.p === 'showdown' ? x.T : prev.T).tr?.[`${prev.p}>${x.p}`] || 'cut'; /* (into and out of the title showdown: as set on the song it's in) */
  if (prev.p !== x.p) return (prev.T !== x.T && prev.p === 'title' && prev.T.tr?.['title>spr']) || x.T.tr?.[`${prev.p}>${x.p}`] || 'cut'; /* (a Sprint: the theme's title sequence into the Sprint song, as set on the theme) */
  return x.T.tr?.[`${x.p}.${prev.slot === 's' && x.slot === 'n' ? 'sn' : 'ne'}`] || 'cut';
}
/**
  The music under a broadcast's opening, in one buffer: each part's pieces in its own stretch of time (parts: [p, T, t0,
  t1]), and the joins as the user picked them: a cut (a few milliseconds, no click), a crossfade (1.5 s across the
  join, each piece running on past it in the song), fade out then in, or either alone. Returns { buf, pieces }.
*/
function thRender(parts, dur, endAt = null) {
  const pieces = []; for (const [p, T, t0, t1] of parts) if (T?.buf) pieces.push(...thPart(T, p, t0, t1));
  return thMix(pieces, dur);
}
/** Pieces of songs ({ T (its buf, and tr: the joins as picked), p, slot, a, at, len, seam }) mixed into one buffer dur s long, joined as thJoin says. Returns { buf, pieces }. */
function thMix(pieces, dur) {
  const sr = 48000, n = Math.max(1, Math.ceil(dur * sr)), out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  const X = 1.5, F = 0.9, CUT = 0.008;
  pieces.forEach((x, i) => {
    const prev = pieces[i - 1], nx = pieces[i + 1], next = nx && nx.at <= x.at + x.len + 0.05 ? nx : null, ji = thJoin(prev, x), jo = next ? thJoin(x, next) : (x.T.tr?.end || 'cut'), S = x.T.buf, sdur = S.duration;
    let a = x.a, at = x.at, len = x.len, fi = CUT, fo = CUT;
    if (ji === 'cross') { const pre = Math.min(X / 2, a); a -= pre; at -= pre; len += pre; fi = pre + X / 2; } else if (ji === 'dip') fi = F; else if (ji === 'in') fi = 1;
    if (jo === 'cross') { const post = Math.max(0, Math.min(X / 2, sdur - (x.a + x.len))); len += post; fo = post + X / 2; } else if (jo === 'dip') fo = F; else if (jo === 'out') fo = next ? 1 : 2;
    x.r = [a, at, len]; const rs = S.sampleRate;
    for (let c = 0; c < 2; c++) { const I = S.getChannelData(Math.min(c, S.numberOfChannels - 1)), O = out.getChannelData(c), o0 = Math.round(at * sr), N = Math.floor(len * sr);
      for (let k = Math.max(0, -o0); k < N; k++) { const o = o0 + k; if (o >= n) break; const t = k / sr, g = Math.min(1, t / fi, (len - t) / fo); if (g <= 0) continue; O[o] += (I[Math.floor((a + t) * rs)] || 0) * g * 0.9; } }
  });
  return { buf: out, pieces };
}
/** Where in its song the music is at a moment of a rendered broadcast (for the stripe), or null. */
function thPos(pieces, t) { let x = null; for (const q of pieces) if (q.at <= t + 1e-3) x = q; return x && t < x.at + x.len + 0.05 ? { T: x.T, s: x.a + Math.max(0, t - x.at) } : null; }
/**
  A song's opening as the videos play it, every part its longest (the title showdown as long as its pieces): what the
  previews in Settings play from. dec: a title decider's, the showdown between the title sequence and the intro (the
  showdown's own song: always, with the theme's parts round it).
*/
async function thTimeline(k, dec = false) {
  const id = k + (dec ? '+sd' : ''); if (TH.tl[id]) return TH.tl[id]; const T = await thLoad(k); if (!T) return null;
  const R = k === 'sd' ? await thLoad('race').catch(() => null) : T, S = k === 'sd' ? T : dec ? await thSdSong() : null, parts = []; let t = 0;
  const order = k === 'spr' ? ['intro', 'grid'] : k === 'sd' || dec ? ['title', 'showdown', 'intro', 'grid'] : ['title', 'intro', 'grid'];
  for (const p of order) { const X = p === 'showdown' ? S : R; if (!X?.sec?.[p]) continue; const u = X.use?.[p] || {}, L = p === 'showdown' ? thLen(X.sec[p]) + (u.s ? thLen(X.ss[p]) : 0) + (u.e ? thLen(X.se[p]) : 0) : thMax(p); parts.push([p, X, t, t + L]); t += L; }
  return TH.tl[id] = { ...thRender(parts, t + 0.1), parts };
}

function thStop() { TH.ask = null; try { for (const s of TH.play?.srcs || []) s.stop(); TH.play?.ac.close(); } catch { } TH.play = null; document.querySelectorAll('.th-play.on').forEach(e => e.classList.remove('on')); document.querySelectorAll('.th-head').forEach(e => e.hidden = true); }
/**
  Plays a piece of a part (slot: 's', 'n' or 'e'). how: 'all' the piece once; 'loop' its last five seconds, then from
  its start again, round and round until stopped (each new play starts five seconds from its end again); 'into' its
  last five seconds and on through the next piece (the next part's first, after a part's last), joined exactly as
  the videos join them; 'from' (the title showdown): the title sequence's last five seconds and on into it. Again on
  the same button: stops.
*/
async function thPlay(k, p, slot, how, el) {
  const id = `${p}.${slot}.${how}`, was = TH.play && TH.play.k === k && TH.play.id === id; thStop(); if (was) return;
  const ask = TH.ask = {}; el?.classList.add('on'); const t = await thLoad(k), tl = how === 'into' || how === 'from' ? await thTimeline(k, p === 'showdown') : null; if (TH.ask !== ask) return; if (!t) { el?.classList.remove('on'); return; } /* (lit at once; a newer press while the song loads wins) */
  const [a, b] = slot === 's' ? t.ss[p] : slot === 'e' ? t.se[p] : t.sec[p], ac = new AudioContext(), out = ac.createGain(); out.gain.value = (t.gain ??= sndSongGain(t.buf)) * thVol(); out.connect(ac.destination);
  const t0 = ac.currentTime + 0.05, srcs = []; let at, end;
  const play = (buf, from, len, loop) => { const s = ac.createBufferSource(); s.buffer = buf; s.connect(out); if (loop) { s.loop = true; s.loopStart = loop[0]; s.loopEnd = loop[1]; s.start(t0, from); } else s.start(t0, from, len); srcs.push(s); };
  if (how === 'all') { play(t.buf, a, b - a); at = (u) => a + u; end = b - a; }
  else if (how === 'loop') { const from = Math.max(a, b - 5), seg = b - a; play(t.buf, from, null, [a, b]); at = (u) => { const v = from + u; return v < b ? v : a + (v - b) % seg; }; end = Infinity; }
  else if (how === 'from') { const P = tl.pieces, fi = P.findIndex(x => x.p === 'showdown'); if (fi <= 0) { el?.classList.remove('on'); ac.close(); return; }
    let ni = fi; while (ni + 1 < P.length && P[ni + 1].p === 'showdown' && P[ni + 1].slot === P[fi].slot) ni++; const from = Math.max(0, P[fi].at - 5), to = P[ni].at + P[ni].len + 0.3;
    play(tl.buf, from, to - from); at = (u) => { const q = thPos(P, from + u); return q && q.T === t ? q.s : null; }; end = to - from; }
  else { const P = tl.pieces, li = P.findLastIndex(x => x.p === p && x.slot === slot); if (li < 0 || li === P.length - 1) { el?.classList.remove('on'); ac.close(); return; }
    let ni = li + 1; while (ni + 1 < P.length && P[ni + 1].p === P[li + 1].p && P[ni + 1].slot === P[li + 1].slot) ni++; /* (the next piece, all its loops) */
    const e0 = P[li].at + P[li].len, from = Math.max(P.find(x => x.p === p && x.slot === slot).at, e0 - 5), to = P[ni].at + P[ni].len + (ni === P.length - 1 ? 2 : 0.3);
    play(tl.buf, from, to - from); at = (u) => { const q = thPos(P, from + u); return q && q.T === t ? q.s : null; }; end = to - from; } /* (the stripe only over this song: the next part may be in another) */
  const P2 = TH.play = { k, id, ac, srcs, out };
  srcs[srcs.length - 1].onended = () => { if (TH.play === P2) thStop(); };
  el?.classList.add('on');
  // the stripe: where in the song it is, over the loudness and every piece's lane
  const heads = [...document.querySelectorAll(`.th-head[data-k="${k}"]`)]; const tick = () => { if (TH.play !== P2) return; const u = ac.currentTime - t0; if (u > end + 0.2) { thStop(); return; } const s = at(Math.max(0, u)); for (const h of heads) { h.hidden = u < 0 || s == null; if (s != null) h.style.left = (s / t.dur * 100).toFixed(3) + '%'; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
/** Settings: the three songs, each with its loudness, and each part's start, normal and end pieces (a lane each, with a marker at either end), the joins between them, and the music's volume. */
function thPanel() {
  const one = (k) => {
    const m = thMeta(k), K = TH_KINDS[k];
    if (!m) return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">${k === 'spr' ? 'Not added: Sprints use the theme song' : k === 'sd' ? 'Not added: title showdowns use the theme song’s showdown piece' : 'Not added'}</span><label class="btn sm file-btn" style="margin-left:auto">Add a song<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label></div></div>`;
    const at = (t) => (t / m.dur * 100).toFixed(2), C = thCfg(m), head = `<i class="th-head" data-k="${k}" hidden></i>`, tr = (j) => C.tr[j] || 'cut';
    const sel = (j, opts, label) => `<div class="th-join"><span>${label}</span><select data-ch="th-tr" data-k="${k}" data-j="${j}">${Object.entries(opts).map(([v, l]) => `<option value="${v}"${tr(j) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
    const btn = (p, s, how, sym, tip, off) => `<button class="th-play" data-act="th-play" data-k="${k}" data-p="${p}" data-s="${s}" data-how="${how}" title="${tip}"${off ? ' disabled' : ''}>${sym}</button>`;
    const sdOwn = !!thMeta('sd'), R = k === 'sd' ? thMeta('race') : m, secs = K.secs.filter(p => C.sec[p] && !(k === 'race' && p === 'showdown' && sdOwn)), rows = [], nm = (p) => TH_SECS[p][0].toLowerCase().replace(' ↻', '');
    const go = (p) => p === 'title' || p === 'showdown' ? (k === 'sd' ? (R ? 'intro' : null) : secs.includes('intro') ? 'intro' : null) : p === 'intro' && secs.includes('grid') ? 'grid' : null; /* (what a part plays on into: the title sequence and the showdown into the race intro) */
    if (k === 'race') rows.push(sel('begin', TH_BEGIN, 'The song starts'));
    if (k === 'sd' && thSecs(R)?.title) rows.push(sel('title>showdown', TH_JOIN, 'Out of the theme’s title sequence')); /* (into and out of the showdown: set on the song it's in) */
    secs.forEach((p) => {
      const [l, col] = TH_SECS[p], u = C.use[p], half = thMax(p) / 2, nx = go(p), from = p === 'showdown' && thSecs(R)?.title ? `<button class="th-play" data-act="th-play" data-k="${k}" data-p="showdown" data-s="n" data-how="from" title="The title sequence’s last five seconds, then on into the showdown, joined as the videos join them">⇤</button>` : '';
      rows.push(`<div class="th-sech">${from}<b style="color:${col}">${l}</b><span class="th-max">${p === 'showdown' ? 'only before a final race that decides the title, after the title sequence (any other race skips it) · as long as its races make it, ' : ''}up to ${reelClk(thMax(p))} · its start and end together up to ${reelClk(half)}</span></div>`);
      for (const s of ['s', 'n', 'e']) {
        if (s === 'e' && u.e) rows.push(sel(`${p}.ne`, TH_JOIN, 'Normal into end'));
        const r = s === 's' ? C.ss[p] : s === 'e' ? C.se[p] : C.sec[p], on = s === 'n' || u[s], last = !nx && (s === 'e' || (s === 'n' && !u.e)), into = s === 's' ? 'normal piece' : s === 'n' ? (u.e ? 'end piece' : nx ? nm(nx) : '') : nx ? nm(nx) : '';
        rows.push(`<span class="th-btns">${btn(p, s, 'all', '▶', 'Play this piece', !on)}${btn(p, s, 'loop', '↻', 'Its last five seconds, then round from its start again (until stopped)', !on)}${btn(p, s, 'into', '⇥', last ? 'The last piece: the song ends after it' : `Its last five seconds, then on into the ${into}`, !on || last)}</span>
          <label class="th-slot">${s === 'n' ? '<span></span>' : `<input type="checkbox" data-ch="th-use" data-k="${k}" data-p="${p}" data-s="${s}"${on ? ' checked' : ''}>`}${TH_SLOTS[s]}</label>
          <div class="th-lane${on ? '' : ' off'}" data-k="${k}" data-p="${p}" data-s="${s}"><div class="th-zone" style="left:${at(r[0])}%;width:${(at(r[1]) - at(r[0])).toFixed(2)}%;background:${col}"></div>${on ? [0, 1].map(e => `<div class="th-mk${e ? ' end' : ''}" data-k="${k}" data-p="${p}" data-s="${s}" data-e="${e}" style="left:${at(r[e])}%;background:${col}"></div>`).join('') : ''}<span class="th-lab"><span class="th-t">${reelClk(r[0])}–${reelClk(r[1])}</span>${on ? ` <span class="th-max">(${reelClk(thLen(r))})</span>` : ''}</span>${head}</div>`);
        if (s === 's' && u.s) rows.push(sel(`${p}.sn`, TH_JOIN, 'Start into normal'));
      }
      if (p === 'title' && secs.includes('showdown')) rows.push(sel('title>showdown', TH_JOIN, 'Into the title showdown (a title decider)'));
      if (nx) rows.push(sel(`${p}>${nx}`, TH_JOIN, `Into the ${nm(nx)}${p === 'title' ? ' (any race but a title decider)' : ''}`)); if (k === 'race' && p === 'title' && thMeta('spr')) rows.push(sel('title>spr', TH_JOIN, 'Into the Sprint intro (the Sprint song)'));
    });
    if (k !== 'sd') rows.push(sel('end', TH_END, 'The song ends (after the grid)'));
    return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">♫ ${esc(m.name)} · ${reelClk(m.dur)}</span><span style="margin-left:auto"></span><label class="btn sm file-btn">Replace<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label><button class="btn sm ghost danger" data-act="th-rm" data-k="${k}">Remove</button></div>
      <div class="th-grid"><span></span><span></span><div class="th-wave" data-k="${k}">${m.peaks.map((p, i) => `<i style="left:${(i / 3).toFixed(2)}%;height:${Math.max(2, p * 100).toFixed(0)}%"></i>`).join('')}${head}</div>${rows.join('')}</div></div>`;
  };
  const v = Math.round(thVol() * 100);
  return `<h3 style="margin-top:6px">Theme songs</h3><div class="row th-volrow" style="gap:10px"><span>Music volume</span><input type="range" class="th-vol" min="0" max="150" step="5" value="${v}" data-ch="th-vol"><b class="th-volv">${v}%</b></div>${one('race')}${one('spr')}${one('sd')}
    <p class="muted" style="font-size:12px;margin:0">Used for the broadcast opening (title sequence, race intro, starting grid), the results pages and montages. Before a final race that decides the title, the title sequence goes into the title showdown, then the race intro: the showdown plays the title showdown song if you add one, else its piece of the theme. Kept on this PC only. Each part has a normal piece, anywhere in the song, and can have a start piece and an end piece of its own (tick them on): the start plays first, then the normal piece (looped to fill the time), then the end. Drag a piece's ends to set it. A part can't be longer than the broadcast's, and its start and end together can't be more than half of that (the normal piece gets what's left). Every join is a cut unless you pick a fade for it. ▶ plays a piece; ↻ its last five seconds, then round from its start again until you stop it; ⇥ its last five seconds and on into what comes next, joined as the videos join it.</p>`;
}
/* dragging a piece's start or end: along its song, at least a second (two for a normal piece) from its other end, and within the part's limits */
document.addEventListener('pointerdown', (e) => {
  const mk = e.target.closest?.('.th-mk'); if (!mk) return; const lane = mk.parentElement, k = mk.dataset.k, p = mk.dataset.p, s = mk.dataset.s || 'n', j = +mk.dataset.e, m = thMeta(k); if (!m) return; e.preventDefault();
  const C = thCfg(m), u = C.use[p], mx = thMax(p), half = mx / 2, r = (s === 's' ? C.ss : s === 'e' ? C.se : C.sec)[p].slice();
  const most = s === 'n' ? mx - (u.s ? thLen(C.ss[p]) : 0) - (u.e ? thLen(C.se[p]) : 0) : half - (s === 's' ? (u.e ? thLen(C.se[p]) : 0) : (u.s ? thLen(C.ss[p]) : 0)), least = s === 'n' ? 2 : 1;
  const lo = j ? r[0] + least : Math.max(0, r[1] - most), hi = j ? Math.min(m.dur, r[0] + most) : r[1] - least, R = lane.getBoundingClientRect(), z = lane.querySelector('.th-zone'), tt = lane.querySelector('.th-t'); let t = r[j];
  const move = (ev) => { t = Math.max(lo, Math.min(hi, (ev.clientX - R.left) / R.width * m.dur)); const q = j ? [r[0], t] : [t, r[1]], pc = (v) => v / m.dur * 100; mk.style.left = pc(t).toFixed(2) + '%'; z.style.left = pc(q[0]).toFixed(2) + '%'; z.style.width = (pc(q[1]) - pc(q[0])).toFixed(2) + '%'; tt.textContent = `${reelClk(q[0])}–${reelClk(q[1])}`; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); r[j] = +t.toFixed(2); delete m.marks; m.sec = C.sec; (s === 's' ? (m.ss ||= {}) : s === 'e' ? (m.se ||= {}) : m.sec)[p] = r; thKeep(m); thSave(k, m); render(); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
/* the volume heard at once while dragging (saved when let go) */
document.addEventListener('input', (e) => { const el = e.target; if (!el.classList?.contains('th-vol')) return; const v = +el.value / 100; el.parentElement.querySelector('.th-volv').textContent = `${el.value}%`; if (TH.play) { const t = TH.cache[TH.play.k]; if (t?.gain) TH.play.out.gain.value = t.gain * v; } });
const TH_ACTIONS = {
  'th-play'(el) { thPlay(el.dataset.k, el.dataset.p, el.dataset.s || 'n', el.dataset.how, el); },
  'th-rm'(el) { const k = el.dataset.k; confirmBox(`Remove the ${TH_KINDS[k].name.toLowerCase()}?`, 'Its file is taken off this PC’s list. Montages and broadcasts go without it until you add one.', 'Remove', () => { thStop(); thSave(k, null); TH.cache[k] = null; mtDel('theme:' + k).catch(() => { }); render(); }); },
};
const TH_CHANGES = {
  'th-up'(el) { thUpload(el.dataset.k, el.files?.[0]); },
  'th-vol'(el) { localStorage.setItem('pw.th.vol', String(Math.max(0, Math.min(1.5, +el.value / 100)))); },
  /* a start or end piece ticked on or off: on, one never set takes the normal piece's first or last five seconds (what plays stays the same); off, one next to the normal piece gives it its time back */
  'th-use'(el) { const k = el.dataset.k, m = thMeta(k); if (!m) return; thStop(); const p = el.dataset.p, s = el.dataset.s, on = el.checked, C = thCfg(m), n = C.sec[p].slice(), set = !!(s === 's' ? m.ss : m.se)?.[p], r = (s === 's' ? C.ss : C.se)[p];
    if (on && !set && thLen(n) > 7) { if (s === 's') n[0] = r[1]; else n[1] = r[0]; } else if (!on && Math.abs(s === 's' ? r[1] - n[0] : r[0] - n[1]) < 0.01) { if (s === 's') n[0] = r[0]; else n[1] = r[1]; }
    m.sec = { ...C.sec, [p]: n }; m.use = { ...C.use, [p]: { ...C.use[p], [s]: on } }; if (on) (s === 's' ? (m.ss ||= {}) : (m.se ||= {}))[p] = r; delete m.marks; thKeep(m); thSave(k, m); render(); },
  'th-tr'(el) { const k = el.dataset.k, m = thMeta(k); if (!m) return; thStop(); m.tr = { ...(m.tr || {}), [el.dataset.j]: el.value }; thSave(k, m); },
};
