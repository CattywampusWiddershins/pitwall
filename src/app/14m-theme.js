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
  const ac = new AudioContext(); try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return TH.cache[k] = { ...m, sec: thSecs(m), buf }; } finally { ac.close(); }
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
    const sh = thShape(buf), sec = { ...sh.sec }; if (k === 'spr') delete sec.title; await mtPut('theme:' + k, file);
    thSave(k, { name: file.name, dur: buf.duration, peaks: sh.peaks, sec }); TH.cache[k] = null; render(); toast(`${TH_KINDS[k].name} saved: check its markers`);
  } catch (e) { toast('That song couldn’t be read: ' + e.message); }
}
function thStop() { try { TH.play?.src.stop(); TH.play?.ac.close(); } catch { } TH.play = null; document.querySelectorAll('.th-play.on').forEach(e => e.classList.remove('on')); }
/** Plays ten seconds of a part: from its start, or up to its end (again: stops). */
async function thPlay(k, p, e, el) {
  const was = TH.play && TH.play.k === k && TH.play.j === p + e; thStop(); if (was) return;
  const t = await thLoad(k); if (!t) return; const [a, b] = t.sec[p], from = e ? Math.max(a, b - 10) : a; const ac = new AudioContext(), src = ac.createBufferSource(); src.buffer = t.buf; src.connect(ac.destination); src.start(0, from, Math.min(10, b - from)); src.onended = () => { if (TH.play?.src === src) thStop(); };
  TH.play = { k, j: p + e, ac, src }; el?.classList.add('on');
}
/** Settings: the two songs, each with its loudness and its parts (a lane each, with a marker at either end). */
function thPanel() {
  const one = (k) => {
    const m = thMeta(k), K = TH_KINDS[k];
    if (!m) return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">${k === 'spr' ? 'Not added: Sprints use the theme song' : 'Not added'}</span><label class="btn sm file-btn" style="margin-left:auto">Add a song<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label></div></div>`;
    const at = (t) => (t / m.dur * 100).toFixed(2), S = thSecs(m);
    return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">♫ ${esc(m.name)} · ${reelClk(m.dur)}</span><span style="margin-left:auto"></span><label class="btn sm file-btn">Replace<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label><button class="btn sm ghost danger" data-act="th-rm" data-k="${k}">Remove</button></div>
      <div class="th-wave" data-k="${k}">${m.peaks.map((p, i) => `<i style="left:${(i / 3).toFixed(2)}%;height:${Math.max(2, p * 100).toFixed(0)}%"></i>`).join('')}</div>
      ${K.secs.map(p => { const [a, b] = S[p], [l, col] = TH_SECS[p]; return `<div class="th-lane" data-k="${k}" data-p="${p}"><div class="th-zone" style="left:${at(a)}%;width:${(at(b) - at(a)).toFixed(2)}%;background:${col}"></div>${[a, b].map((t, e) => `<div class="th-mk${e ? ' end' : ''}" data-k="${k}" data-p="${p}" data-e="${e}" style="left:${at(t)}%;background:${col}"></div>`).join('')}<span class="th-lab"><button class="th-play" data-act="th-play" data-k="${k}" data-p="${p}" data-e="0" title="Ten seconds from its start">▶</button>${l} · <span class="th-t">${reelClk(a)}–${reelClk(b)}</span><button class="th-play" data-act="th-play" data-k="${k}" data-p="${p}" data-e="1" title="The last ten seconds">▶|</button></span></div>`; }).join('')}</div>`;
  };
  return `<h3 style="margin-top:6px">Theme songs</h3>${one('race')}${one('spr')}
    <p class="muted" style="font-size:12px;margin:0">Used for the broadcast opening (title sequence, race intro, starting grid), the results pages and montages. Kept on this PC only. Each part has its own start and end, anywhere in the song: drag either end to fix it. ▶ plays ten seconds from the start, ▶| the last ten seconds.</p>`;
}
/* dragging a part's start or end: along its song, at least two seconds from its other end */
document.addEventListener('pointerdown', (e) => {
  const mk = e.target.closest?.('.th-mk'); if (!mk) return; const lane = mk.parentElement, k = mk.dataset.k, p = mk.dataset.p, j = +mk.dataset.e, m = thMeta(k); if (!m) return; e.preventDefault();
  const S = m.sec = thSecs(m), r = S[p], lo = j ? r[0] + 2 : 0, hi = j ? m.dur : r[1] - 2, R = lane.getBoundingClientRect(), z = lane.querySelector('.th-zone'), tt = lane.querySelector('.th-t'); let t = r[j];
  const move = (ev) => { t = Math.max(lo, Math.min(hi, (ev.clientX - R.left) / R.width * m.dur)); const q = j ? [r[0], t] : [t, r[1]], pc = (v) => v / m.dur * 100; mk.style.left = pc(t).toFixed(2) + '%'; z.style.left = pc(q[0]).toFixed(2) + '%'; z.style.width = (pc(q[1]) - pc(q[0])).toFixed(2) + '%'; tt.textContent = `${reelClk(q[0])}–${reelClk(q[1])}`; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); r[j] = +t.toFixed(2); delete m.marks; thSave(k, m); if (TH.cache[k]) TH.cache[k].sec = S; render(); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
const TH_ACTIONS = {
  'th-play'(el) { thPlay(el.dataset.k, el.dataset.p, +el.dataset.e, el); },
  'th-rm'(el) { const k = el.dataset.k; confirmBox(`Remove the ${TH_KINDS[k].name.toLowerCase()}?`, 'Its file is taken off this PC’s list. Montages and broadcasts go without it until you add one.', 'Remove', () => { thStop(); thSave(k, null); TH.cache[k] = null; mtDel('theme:' + k).catch(() => { }); render(); }); },
};
const TH_CHANGES = { 'th-up'(el) { thUpload(el.dataset.k, el.files?.[0]); } };
