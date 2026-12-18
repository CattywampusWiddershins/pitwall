/* Pitwall — the theme songs (dev mode). Part of the renderer, split into files that load in order (see index.html).
   Two songs the user adds in Settings, kept on this PC only (the files in IndexedDB, the rest in localStorage): the
   theme, and the Sprint's version of it (a Sprint without one uses the theme). A song file doesn't say where its
   parts are, so Pitwall guesses from its loudness and shows markers the user can drag: each part (the title sequence,
   the race intro, the grid loop) has its own start and end, anywhere in the song, as a real broadcast uses them (the
   title sequence is often the song's ending; the grid part loops, under the starting grid and the results pages). A Sprint's song has no title sequence: the theme's is used for both. Montages use the
   theme unless another song is picked for one. */
'use strict';
const TH = { cache: {}, play: null };
const TH_KINDS = { race: { name: 'Theme song', secs: ['title', 'intro', 'grid'] }, spr: { name: 'Sprint theme', secs: ['intro', 'grid'] } };
const TH_SECS = { title: ['Title sequence', '#e10600'], intro: ['Race intro', '#2f7cf6'], grid: ['Grid loop ↻', '#00d26a'] };
/** A song's parts: { title?, intro, grid }, each [start, end] in seconds. Songs saved before the parts were apart had their markers one after another. */
function thSecs(m) { if (!m) return null; if (m.sec) return m.sec; const z = m.marks || [], o = z.length === 4 ? 1 : 0, S = {}; if (o) S.title = [z[0], z[1]]; S.intro = [z[o], z[o + 1]]; S.grid = [z[o + 1], z[o + 2]]; return S; }
const thMeta = (k) => { try { return JSON.parse(localStorage.getItem('pw.th.' + k) || 'null'); } catch { return null; } };
const thSave = (k, m) => m ? localStorage.setItem('pw.th.' + k, JSON.stringify(m)) : localStorage.removeItem('pw.th.' + k);
/** The song a session uses: a Sprint's own, else the theme ('race' | 'spr' | null). */
const thFor = (sprint) => sprint && thMeta('spr') ? 'spr' : thMeta('race') ? 'race' : null;
/** The song, read: { name, dur, peaks, sec (its parts, see thSecs), buf }, or null. */
async function thLoad(k) {
  if (!k) return null; if (TH.cache[k]) return TH.cache[k]; const m = thMeta(k); if (!m) return null;
  const blob = await mtGet('theme:' + k).catch(() => null); if (!blob) return null;
  const ac = new AudioContext(); try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return TH.cache[k] = { ...m, sec: thFit(thSecs(m)), buf }; /* (each part no longer than it can be) */ } finally { ac.close(); }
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
    const sh = thShape(buf), sec = thFit(sh.sec); if (k === 'spr') delete sec.title; await mtPut('theme:' + k, file);
    thSave(k, { name: file.name, dur: buf.duration, peaks: sh.peaks, sec }); TH.cache[k] = null; render(); toast(`${TH_KINDS[k].name} saved: check its markers`);
  } catch (e) { toast('That song couldn’t be read: ' + e.message); }
}
/** The music's volume in everything it's under (videos, the Broadcast mode opening, these previews): 0 to 1.5, 1 the set loudness. */
const thVol = () => { const v = parseFloat(localStorage.getItem('pw.th.vol')); return v >= 0 && v <= 1.5 ? v : 1; };
/** Each part's longest: the broadcast's own (a shorter one is looped to fill its time, never cut). */
const thMax = (p) => p === 'title' ? 60 : p === 'intro' ? BCI.len : BC.pair * 12;
/** A part kept to its longest: the title sequence keeps its end (its final hit), the others their start. */
function thFit(S) { const o = {}; for (const [p, r] of Object.entries(S || {})) { if (!r) continue; const [a, b] = r, mx = thMax(p); o[p] = b - a <= mx ? [a, b] : p === 'title' ? [+(b - mx).toFixed(2), b] : [a, +(a + mx).toFixed(2)]; } return o; }
const thNext = (k, p) => { const L = TH_KINDS[k].secs, i = L.indexOf(p); return i >= 0 && i < L.length - 1 ? L[i + 1] : null; };
function thStop() { TH.ask = null; try { for (const s of TH.play?.srcs || []) s.stop(); TH.play?.ac.close(); } catch { } TH.play = null; document.querySelectorAll('.th-play.on').forEach(e => e.classList.remove('on')); document.querySelectorAll('.th-head').forEach(e => e.hidden = true); }
/**
  Plays a part. how: 'all' the whole part, then stops; 'loop' its last five seconds, then from its start again, round
  and round until stopped (each new play starts five seconds from its end again); 'into' its last five seconds and on
  into the next part, joined as the videos join them. Again on the same button: stops.
*/
async function thPlay(k, p, how, el) {
  const was = TH.play && TH.play.k === k && TH.play.id === p + how; thStop(); if (was) return;
  const ask = TH.ask = {}; el?.classList.add('on'); const t = await thLoad(k); if (TH.ask !== ask) return; if (!t) { el?.classList.remove('on'); return; } /* (lit at once; a newer press while the song loads wins) */ const [a, b] = t.sec[p], ac = new AudioContext(), out = ac.createGain(); out.gain.value = (t.gain ??= sndSongGain(t.buf)) * thVol(); out.connect(ac.destination);
  const t0 = ac.currentTime + 0.05, src = (from, at, len, fin = 0.02, fout = 0.05, loop = null) => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = t.buf; s.connect(g).connect(out); if (loop) { s.loop = true; s.loopStart = loop[0]; s.loopEnd = loop[1]; }
    g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(1, t0 + at + fin); if (len != null) { g.gain.setValueAtTime(1, t0 + at + Math.max(fin, len - fout)); g.gain.linearRampToValueAtTime(0, t0 + at + len); s.start(t0 + at, from, len + 0.05); } else s.start(t0 + at, from); return s; };
  let srcs = [], at = null, end;
  if (how === 'all') { srcs.push(src(a, 0, b - a)); at = (u) => a + u; end = b - a; }
  else if (how === 'loop') { const from = Math.max(a, b - 5), seg = b - a; srcs.push(src(from, 0, null, 0.02, 0, [a, b])); at = (u) => { const v = from + u; return v < b ? v : a + (v - b) % seg; }; end = Infinity; }
  else { const n = thNext(k, p); if (!n) return; const [c, d] = t.sec[n], from = Math.max(a, b - 5), lenA = b - from, xf = p === 'intro' ? 2 : 0; /* (into the grid: crossfaded over two seconds, as the videos do; the title sequence into the intro: a cut) */
    srcs.push(src(from, 0, lenA, 0.02, xf ? xf : 0.3)); const bAt = lenA - (xf ? 1 : 0); srcs.push(src(c, bAt, d - c, xf ? xf : 0.05)); at = (u) => u < bAt + (xf ? 1 : 0) ? from + u : c + (u - bAt); end = bAt + d - c; }
  const P = TH.play = { k, id: p + how, ac, srcs, out };
  srcs[srcs.length - 1].onended = () => { if (TH.play === P) thStop(); };
  el?.classList.add('on');
  // the stripe: where in the song it is, over the loudness and every part's lane
  const heads = [...document.querySelectorAll(`.th-head[data-k="${k}"]`)]; const tick = () => { if (TH.play !== P) return; const u = ac.currentTime - t0; if (u > end + 0.2) { thStop(); return; } const s = at(Math.max(0, u)), pc = (s / t.dur * 100).toFixed(3) + '%'; for (const h of heads) { h.hidden = u < 0; h.style.left = pc; } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
/** Settings: the two songs, each with its loudness and its parts (a lane each, with a marker at either end), and the music's volume. */
function thPanel() {
  const one = (k) => {
    const m = thMeta(k), K = TH_KINDS[k];
    if (!m) return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">${k === 'spr' ? 'Not added: Sprints use the theme song' : 'Not added'}</span><label class="btn sm file-btn" style="margin-left:auto">Add a song<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label></div></div>`;
    const at = (t) => (t / m.dur * 100).toFixed(2), S = thFit(thSecs(m)), head = `<i class="th-head" data-k="${k}" hidden></i>`;
    const btn = (p, how, sym, tip, off) => `<button class="th-play" data-act="th-play" data-k="${k}" data-p="${p}" data-how="${how}" title="${tip}"${off ? ' disabled' : ''}>${sym}</button>`;
    return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">♫ ${esc(m.name)} · ${reelClk(m.dur)}</span><span style="margin-left:auto"></span><label class="btn sm file-btn">Replace<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label><button class="btn sm ghost danger" data-act="th-rm" data-k="${k}">Remove</button></div>
      <div class="th-grid"><span></span><div class="th-wave" data-k="${k}">${m.peaks.map((p, i) => `<i style="left:${(i / 3).toFixed(2)}%;height:${Math.max(2, p * 100).toFixed(0)}%"></i>`).join('')}${head}</div>
      ${K.secs.map(p => { const [a, b] = S[p], [l, col] = TH_SECS[p], n = thNext(k, p); return `<span class="th-btns">${btn(p, 'all', '▶', 'Play the whole part')}${btn(p, 'loop', '↻', 'Its last five seconds, then round from its start again (until stopped)')}${btn(p, 'into', '⇥', n ? `Its last five seconds, then on into the ${TH_SECS[n][0].toLowerCase().replace(' ↻', '')}` : 'The last part: nothing comes after it', !n)}</span><div class="th-lane" data-k="${k}" data-p="${p}"><div class="th-zone" style="left:${at(a)}%;width:${(at(b) - at(a)).toFixed(2)}%;background:${col}"></div>${[a, b].map((t, e) => `<div class="th-mk${e ? ' end' : ''}" data-k="${k}" data-p="${p}" data-e="${e}" style="left:${at(t)}%;background:${col}"></div>`).join('')}<span class="th-lab">${l} · <span class="th-t">${reelClk(a)}–${reelClk(b)}</span> <span class="th-max">(up to ${reelClk(thMax(p))})</span></span>${head}</div>`; }).join('')}</div></div>`;
  };
  const v = Math.round(thVol() * 100);
  return `<h3 style="margin-top:6px">Theme songs</h3><div class="row th-volrow" style="gap:10px"><span>Music volume</span><input type="range" class="th-vol" min="0" max="150" step="5" value="${v}" data-ch="th-vol"><b class="th-volv">${v}%</b></div>${one('race')}${one('spr')}
    <p class="muted" style="font-size:12px;margin:0">Used for the broadcast opening (title sequence, race intro, starting grid), the results pages and montages. Kept on this PC only. Each part has its own start and end, anywhere in the song: drag either end to fix it. A part can't be longer than the broadcast's (a shorter one is looped to fill the time). ▶ plays the whole part; ↻ its last five seconds, then round from its start again until you stop it; ⇥ its last five seconds and on into the next part.</p>`;
}
/* dragging a part's start or end: along its song, at least two seconds from its other end, and no longer than the part can be */
document.addEventListener('pointerdown', (e) => {
  const mk = e.target.closest?.('.th-mk'); if (!mk) return; const lane = mk.parentElement, k = mk.dataset.k, p = mk.dataset.p, j = +mk.dataset.e, m = thMeta(k); if (!m) return; e.preventDefault();
  const S = m.sec = thFit(thSecs(m)), r = S[p], mx = thMax(p), lo = j ? r[0] + 2 : Math.max(0, r[1] - mx), hi = j ? Math.min(m.dur, r[0] + mx) : r[1] - 2, R = lane.getBoundingClientRect(), z = lane.querySelector('.th-zone'), tt = lane.querySelector('.th-t'); let t = r[j];
  const move = (ev) => { t = Math.max(lo, Math.min(hi, (ev.clientX - R.left) / R.width * m.dur)); const q = j ? [r[0], t] : [t, r[1]], pc = (v) => v / m.dur * 100; mk.style.left = pc(t).toFixed(2) + '%'; z.style.left = pc(q[0]).toFixed(2) + '%'; z.style.width = (pc(q[1]) - pc(q[0])).toFixed(2) + '%'; tt.textContent = `${reelClk(q[0])}–${reelClk(q[1])}`; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); r[j] = +t.toFixed(2); delete m.marks; thSave(k, m); if (TH.cache[k]) TH.cache[k].sec = S; render(); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
/* the volume heard at once while dragging (saved when let go) */
document.addEventListener('input', (e) => { const el = e.target; if (!el.classList?.contains('th-vol')) return; const v = +el.value / 100; el.parentElement.querySelector('.th-volv').textContent = `${el.value}%`; if (TH.play) { const t = TH.cache[TH.play.k]; if (t?.gain) TH.play.out.gain.value = t.gain * v; } });
const TH_ACTIONS = {
  'th-play'(el) { thPlay(el.dataset.k, el.dataset.p, el.dataset.how, el); },
  'th-rm'(el) { const k = el.dataset.k; confirmBox(`Remove the ${TH_KINDS[k].name.toLowerCase()}?`, 'Its file is taken off this PC’s list. Montages and broadcasts go without it until you add one.', 'Remove', () => { thStop(); thSave(k, null); TH.cache[k] = null; mtDel('theme:' + k).catch(() => { }); render(); }); },
};
const TH_CHANGES = { 'th-up'(el) { thUpload(el.dataset.k, el.files?.[0]); }, 'th-vol'(el) { localStorage.setItem('pw.th.vol', String(Math.max(0, Math.min(1.5, +el.value / 100)))); } };
