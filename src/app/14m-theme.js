/* Pitwall — the theme songs (dev mode). Part of the renderer, split into files that load in order (see index.html).
   Two songs the user adds in Settings, kept on this PC only (the files in IndexedDB, the rest in localStorage): the
   theme, and the Sprint's version of it (a Sprint without one uses the theme). A song file doesn't say where its
   parts are, so Pitwall guesses from its loudness and shows markers the user can drag: where the title sequence
   starts, where the race intro starts, and where the grid part starts and ends (that part loops, under the starting
   grid and the results pages). A Sprint's song has no title sequence: the theme's is used for both. Montages use the
   theme unless another song is picked for one. */
'use strict';
const TH = { cache: {}, play: null };
const TH_KINDS = { race: { name: 'Theme song', marks: ['Title sequence', 'Race intro', 'Grid loop ↻', 'Loop end'] }, spr: { name: 'Sprint theme', marks: ['Race intro', 'Grid loop ↻', 'Loop end'] } };
const thMeta = (k) => { try { return JSON.parse(localStorage.getItem('pw.th.' + k) || 'null'); } catch { return null; } };
const thSave = (k, m) => m ? localStorage.setItem('pw.th.' + k, JSON.stringify(m)) : localStorage.removeItem('pw.th.' + k);
/** The song a session uses: a Sprint's own, else the theme ('race' | 'spr' | null). */
const thFor = (sprint) => sprint && thMeta('spr') ? 'spr' : thMeta('race') ? 'race' : null;
/** The song, read: { name, dur, peaks, marks, buf }, or null. */
async function thLoad(k) {
  if (!k) return null; if (TH.cache[k]) return TH.cache[k]; const m = thMeta(k); if (!m) return null;
  const blob = await mtGet('theme:' + k).catch(() => null); if (!blob) return null;
  const ac = new AudioContext(); try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return TH.cache[k] = { ...m, buf }; } finally { ac.close(); }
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
  return { peaks, all: [T(first), T(intro), T(grid), T(Math.max(grid + 8, last))] };
}
async function thUpload(k, file) {
  if (!file) return; toast('Reading the song…');
  try { const ac = new AudioContext(); let buf; try { buf = await ac.decodeAudioData(await file.arrayBuffer()); } finally { ac.close(); }
    const sh = thShape(buf), marks = k === 'spr' ? sh.all.slice(1) : sh.all; await mtPut('theme:' + k, file);
    thSave(k, { name: file.name, dur: buf.duration, peaks: sh.peaks, marks }); TH.cache[k] = null; render(); toast(`${TH_KINDS[k].name} saved: check its markers`);
  } catch (e) { toast('That song couldn’t be read: ' + e.message); }
}
function thStop() { try { TH.play?.src.stop(); TH.play?.ac.close(); } catch { } TH.play = null; document.querySelectorAll('.th-play.on').forEach(e => e.classList.remove('on')); }
/** Plays the song for ten seconds from a marker (again: stops). */
async function thPlay(k, j, el) {
  const was = TH.play && TH.play.k === k && TH.play.j === j; thStop(); if (was) return;
  const t = await thLoad(k); if (!t) return; const ac = new AudioContext(), src = ac.createBufferSource(); src.buffer = t.buf; src.connect(ac.destination); src.start(0, t.marks[j], 10); src.onended = () => { if (TH.play?.src === src) thStop(); };
  TH.play = { k, j, ac, src }; el?.classList.add('on');
}
/** Settings: the two songs, each with its loudness and its markers. */
function thPanel() {
  const one = (k) => {
    const m = thMeta(k), K = TH_KINDS[k], cols = ['#e10600', '#2f7cf6', '#00d26a', '#00d26a'].slice(k === 'spr' ? 1 : 0);
    if (!m) return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">${k === 'spr' ? 'Not added: Sprints use the theme song' : 'Not added'}</span><label class="btn sm file-btn" style="margin-left:auto">Add a song<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label></div></div>`;
    const at = (t) => (t / m.dur * 100).toFixed(2), z = m.marks;
    return `<div class="th-song"><div class="row" style="gap:10px"><b>${K.name}</b><span class="muted" style="font-size:12px">♫ ${esc(m.name)} · ${reelClk(m.dur)}</span><span style="margin-left:auto"></span><label class="btn sm file-btn">Replace<input type="file" accept="audio/*" data-ch="th-up" data-k="${k}" hidden></label><button class="btn sm ghost danger" data-act="th-rm" data-k="${k}">Remove</button></div>
      <div class="th-wave" data-k="${k}">${m.peaks.map((p, i) => `<i style="left:${(i / 3).toFixed(2)}%;height:${Math.max(2, p * 100).toFixed(0)}%"></i>`).join('')}
        ${z.slice(0, -1).map((t, j) => `<div class="th-zone" style="left:${at(t)}%;width:${(at(z[j + 1]) - at(t)).toFixed(2)}%;background:${cols[j]}"></div>`).join('')}
        ${z.map((t, j) => `<div class="th-mk" data-k="${k}" data-j="${j}" style="left:${at(t)}%;background:${cols[j]}"><span><button class="th-play" data-act="th-play" data-k="${k}" data-j="${j}">▶</button>${K.marks[j]} · ${reelClk(t)}</span></div>`).join('')}</div></div>`;
  };
  return `<h3 style="margin-top:6px">Theme songs</h3>${one('race')}${one('spr')}
    <p class="muted" style="font-size:12px;margin:0">Used for the broadcast opening (title sequence, race intro, starting grid), the results pages and montages. Kept on this PC only. Pitwall guesses where each part starts: drag a marker to fix it, ▶ plays ten seconds from it.</p>`;
}
/* dragging a marker: along its song, never past the ones either side */
document.addEventListener('pointerdown', (e) => {
  const mk = e.target.closest?.('.th-mk'); if (!mk || e.target.closest('.th-play')) return; const wave = mk.parentElement, k = mk.dataset.k, j = +mk.dataset.j, m = thMeta(k); if (!m) return; e.preventDefault();
  const lo = j ? m.marks[j - 1] + 1 : 0, hi = j < m.marks.length - 1 ? m.marks[j + 1] - 1 : m.dur, R = wave.getBoundingClientRect(); let t = m.marks[j];
  const move = (ev) => { t = Math.max(lo, Math.min(hi, (ev.clientX - R.left) / R.width * m.dur)); mk.style.left = `${(t / m.dur * 100).toFixed(2)}%`; const sp = mk.querySelector('span'); if (sp?.lastChild) sp.lastChild.textContent = `${TH_KINDS[k].marks[j]} · ${reelClk(t)}`; };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); m.marks[j] = +t.toFixed(2); thSave(k, m); if (TH.cache[k]) TH.cache[k].marks = m.marks; render(); };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
const TH_ACTIONS = {
  'th-play'(el) { thPlay(el.dataset.k, +el.dataset.j, el); },
  'th-rm'(el) { const k = el.dataset.k; confirmBox(`Remove the ${TH_KINDS[k].name.toLowerCase()}?`, 'Its file is taken off this PC’s list. Montages and broadcasts go without it until you add one.', 'Remove', () => { thStop(); thSave(k, null); TH.cache[k] = null; mtDel('theme:' + k).catch(() => { }); render(); }); },
};
const TH_CHANGES = { 'th-up'(el) { thUpload(el.dataset.k, el.files?.[0]); } };
