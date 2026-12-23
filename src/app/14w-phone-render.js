/* ---- Videos made on the computer for a phone or tablet ----
   On the phone, a replay's export buttons ask the computer to make the video (at a size picked there, this phone's own
   included, and with commentary or without), follow it as it's made, then fetch the MP4 over the Wi-Fi and save it.
   On the computer, the job is made as its own extended highlights and full races are (xhMake), and the file handed to the
   phone link (companion.js) instead of saved. This file runs on both: each half checks where it is. */

/* ---- the computer ---- */
const PRJ = { id: null };
/** A phone has asked for a video: J = { id, kind (xh, full), cid, si, rid, k, w, h, talk }. */
async function prJob(J) {
  const P = window.api.phoneRender, tell = (patch) => P.progress(J.id, patch).catch(() => false); let last = 0;
  const c = state?.careers?.find(x => x.id === J.cid), s = c?.seasons[J.si], r = s?.calendar.find(y => y.id === J.rid);
  if (!c || c !== career()) return tell({ state: 'failed', text: c ? 'Your computer has another career open. Open this one there too, then try again.' : 'That career isn’t on your computer' });
  if (!r) return tell({ state: 'failed', text: 'That race isn’t in the career on your computer' });
  if (XH.busy || MT.busy || R3.clip?.saving) return tell({ state: 'failed', text: 'Your computer is already making a video' });
  if (!reelKey(s, r, J.k, true)) return tell({ state: 'failed', text: 'This race has no recording, and no result to reconstruct it from' });
  PRJ.id = J.id; clipSize.force = [J.w, J.h];
  const talk = typeof cmCan === 'function' && cmCan() ? !!J.talk : null; /* (commentary: dev mode, as on the computer) */
  try {
    await xhMake(s, J.rid, J.k, J.kind === 'full', talk, {
      progress(t, f) { const now = performance.now(); if (now - last < 400) return; last = now; tell({ state: 'making', f: f ?? undefined, text: t ?? undefined }); },
      async done(blob, name) {
        const N = 8 << 20; /* (in pieces: a whole race can be 2 GB) */
        for (let at = 0; at < blob.size; at += N) {
          if (!await P.write(J.id, at, new Uint8Array(await blob.slice(at, at + N).arrayBuffer()))) throw new Error('it couldn’t be kept for your phone');
          tell({ state: 'making', f: 1, text: `Handing it to your phone… ${Math.round(Math.min(1, (at + N) / blob.size) * 100)}%` });
        }
        await tell({ state: 'ready', f: 1, text: 'Ready', name, bytes: blob.size });
      },
      fail(why) { tell({ state: why ? 'failed' : 'stopped', text: why || 'Stopped' }); },
    });
  } finally { clipSize.force = null; PRJ.id = null; }
}
if (window.api?.phoneRender) {
  window.api.phoneRender.onJob((J) => { prJob(J).catch(e => { console.error(e); window.api.phoneRender.progress(J.id, { state: 'failed', text: e.message }); }); });
  window.api.phoneRender.onStop((id) => { if (PRJ.id === id) { XH.stop = true; if (R3.clip?.id?.startsWith('xh:')) clipEnd(); } });
}

/* ---- the phone ---- */
const PRK = 'pitwall-phone-video', PRS = 'pitwall-phone-video-size';
const PRP = { job: null, got: null, pct: -1, saved: '', err: '' };
const prPhone = () => window.api?.companion === true && !!window.api.render;
/** On a phone, the export buttons are greyed out while the computer can't be reached. */
function xhDis() { return prPhone() && !window.api.isOnline() ? ' disabled title="Connect to your computer to make videos"' : ''; }
/** This device's screen, held sideways, in pixels (brought down to 4K's height if it's bigger). [w, h] */
function prPhoneSize() {
  const d = window.devicePixelRatio || 1; let w = Math.max(screen.width, screen.height) * d, h = Math.min(screen.width, screen.height) * d;
  if (w * h > 3840 * 2400) { w = w * 2160 / h; h = 2160; }
  return [Math.round(w / 2) * 2, Math.round(h / 2) * 2];
}
const prSizes = () => { const [pw, ph] = prPhoneSize(); return [['phone', 'This phone', `${pw} × ${ph}, to fill the screen sideways`], ['720', '720p', '1280 × 720'], ['1080', '1080p', '1920 × 1080'], ['1440', '1440p', '2560 × 1440'], ['2160', '4K', '3840 × 2160']]; };
/** The export buttons on a phone: what size and whether with commentary, then the computer makes it. */
async function prAsk(el) {
  const full = el.dataset.full === '1', s = career()?.seasons[+el.dataset.si], r = s?.calendar.find(y => y.id === el.dataset.rid); if (!r) return;
  const what = full ? 'full race' : 'extended highlights', ds = `data-full="${full ? 1 : 0}" data-si="${s.index}" data-rid="${esc(r.id)}" data-k="${esc(el.dataset.k || 'R')}"`;
  const show = (body, go = '') => { if (!document.querySelector('.pr-ask')) return; $('.pr-ask').innerHTML = body; $('.pr-foot').innerHTML = `<button class="btn ghost" data-act="modal-close">${go ? 'Cancel' : 'Close'}</button>${go}`; };
  modal(`<div class="modal-h"><h2>Make the ${what}</h2></div><div class="modal-b pr-ask"><p class="muted">Asking your computer…</p></div><div class="modal-f pr-foot"><button class="btn ghost" data-act="modal-close">Cancel</button></div>`, 'pr-modal');
  let caps; try { caps = await window.api.render.caps(); } catch { return show('<p>Your computer can’t be reached. Open Pitwall on it, then try again.</p>'); }
  if (!caps?.game) return show('<p>Videos are made from F1 25 on your computer, and it isn’t installed there.</p>');
  if (caps.busy) return show(`<p>Your computer is already making a video${caps.job?.label ? ` (${esc(caps.job.label)})` : ''}. Try again once it’s done.</p>`);
  if (caps.live) return show('<p>You’re in a session in F1 25 on your computer. Try again after it.</p>');
  const pick = localStorage.getItem(PRS) || 'phone', talk = localStorage.getItem(PRK + '-talk') === '1';
  show(`<p class="muted" style="margin:0 0 12px">Your computer makes it, then sends it to this phone over your Wi-Fi, where it’s saved to your videos. ${full ? 'A full race takes about as long as the race to make, or longer.' : 'It’s about 30 minutes long, and takes a while to make.'} Keep Pitwall open on both until it’s saved.</p>
    <div class="pr-sizes" role="radiogroup" aria-label="Size">${prSizes().map(([v, l, sub]) => `<label class="check"><input type="radio" name="pr-res" value="${v}" ${v === pick ? 'checked' : ''}><span><b>${l}</b><small class="muted">${sub}</small></span></label>`).join('')}</div>
    ${caps.dev ? `<label class="check" style="margin-top:14px"><input type="checkbox" id="pr-talk" ${talk ? 'checked' : ''}> Commentary</label><p class="muted" style="font-size:12px;margin:6px 0 0">The commentators over the video, as in Broadcast mode (dev mode).</p>` : ''}
    <p class="pair-err" id="pr-err"></p>`, `<button class="btn primary" data-act="pr-go" ${ds}>Make it on your computer</button>`);
}
/** Following the video: its note along the bottom (made, sent, saved), on the phone that asked for it. */
function prNote() {
  let el = document.getElementById('pr-note'); const J = PRP.job;
  if (!J || J.id !== localStorage.getItem(PRK)) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'pr-note'; el.className = 'update-note pr-note'; document.body.appendChild(el); }
  const bar = (f) => `<div class="mt-prog"><i style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></div>`, x = '<button class="btn sm ghost" data-act="pr-dismiss" aria-label="Close">×</button>';
  const head = (side) => `<div class="pr-head"><b>${esc(J.label || 'Your video')}</b>${side}</div>`;
  let html;
  if (J.state === 'making' || J.state === 'stopping') html = `${head(J.state === 'making' ? '<button class="btn sm ghost" data-act="pr-stop">Stop</button>' : '')}<span class="muted">${esc(J.text || 'Your computer is making it…')}</span>${bar(J.f || 0)}`;
  else if (J.state === 'ready' && !window.api.inApp) html = `${head(x)}<span>It’s ready. <a href="${esc(window.api.render.url(J.id))}" download="${esc(J.name)}">Download it</a> (${(J.bytes / 1048576).toFixed(0)} MB)</span>`;
  else if (J.state === 'ready') html = PRP.err ? `${head(x)}<span>It couldn’t be saved on this phone (${esc(PRP.err)}).</span> <button class="btn sm primary" data-act="pr-retry">Try again</button>` : `${head('')}<span class="muted">Sending it to this phone… ${Math.max(0, PRP.pct)}%</span>${bar(Math.max(0, PRP.pct) / 100)}`;
  else if (J.state === 'saved') html = `${head(x)}<span>${PRP.saved ? `Saved to ${esc(PRP.saved)}` : 'Saved'}</span>`;
  else html = `${head(x)}<span>${J.state === 'stopped' ? esc(J.text || 'Stopped') : `It couldn’t be made: ${esc(J.text || 'something went wrong')}`}</span>`;
  el.innerHTML = html; el.hidden = false;
}
/** The video's made: fetch it into the phone (the app saves it to Movies/Pitwall), once. */
function prFetch() {
  const J = PRP.job; if (!J || J.state !== 'ready' || !window.api.inApp || PRP.got === J.id) return;
  PRP.got = J.id; PRP.pct = 0; PRP.err = '';
  window.api.render.fetch(J, {
    progress: (p) => { if (PRP.job?.id === J.id) { PRP.pct = p; prNote(); } },
    done: (where) => { PRP.saved = where; PRP.job = { ...J, state: 'saved' }; window.api.render.got(J.id); prNote(); },
    fail: (msg) => { PRP.got = null; PRP.err = String(msg || 'unknown'); prNote(); },
  });
}
/** Where the video stands on the computer (after the link's come back, or the app's opened again). */
async function prSync() {
  if (!prPhone() || !localStorage.getItem(PRK)) return;
  let caps; try { caps = await window.api.render.caps(); } catch { return; }
  const J = caps?.job;
  if (J?.id === localStorage.getItem(PRK)) { if (!(PRP.job?.id === J.id && PRP.job.state === 'saved')) PRP.job = J; prFetch(); }
  else if (PRP.job?.state !== 'saved') { PRP.job = null; localStorage.removeItem(PRK); } /* (the computer's been restarted: it's gone) */
  prNote();
}
if (prPhone()) {
  window.api.render.on((J) => { if (!J?.id || J.id !== localStorage.getItem(PRK)) return; if (PRP.job?.state === 'saved' && J.state !== 'making') return; PRP.job = J; prFetch(); prNote(); });
  window.addEventListener('pw-link', (e) => { if (e.detail) prSync(); if (typeof ui !== 'undefined' && ui.view === 'replay' && RP && !document.querySelector('.modal')) render(); });
}
const PR_ACTIONS = {
  async 'pr-go'(el) {
    const full = el.dataset.full === '1', s = career()?.seasons[+el.dataset.si], r = s?.calendar.find(y => y.id === el.dataset.rid); if (!r) return;
    const v = document.querySelector('input[name="pr-res"]:checked')?.value || 'phone', talk = !!document.getElementById('pr-talk')?.checked, err = (t) => { const e = document.getElementById('pr-err'); if (e) e.textContent = t; el.disabled = false; };
    const [w, h] = v === 'phone' ? prPhoneSize() : [Math.round(+v * 16 / 9 / 2) * 2, +v];
    try { localStorage.setItem(PRS, v); localStorage.setItem(PRK + '-talk', talk ? '1' : '0'); } catch { /* full */ }
    el.disabled = true;
    const label = `${s.year} ${gpTitle(r)}${el.dataset.k === 'SPR' ? ' Sprint' : ''} · ${full ? 'full race' : 'extended highlights'}`;
    let res; try { res = await window.api.render.start({ kind: full ? 'full' : 'xh', cid: career().id, si: s.index, rid: r.id, k: el.dataset.k || 'R', w, h, talk, label }); } catch (e) { return err(e.message || 'Your computer can’t be reached'); }
    if (!res?.job) return err(res?.error || 'Your computer couldn’t start it');
    localStorage.setItem(PRK, res.job.id); PRP.job = res.job; PRP.got = null; PRP.pct = -1; PRP.saved = ''; PRP.err = ''; closeModal(); prNote();
  },
  async 'pr-stop'() { const J = PRP.job; if (!J) return; try { const r = await window.api.render.stop(J.id); if (r?.job) { PRP.job = r.job; prNote(); } } catch { toast('Your computer can’t be reached'); } },
  'pr-retry'() { PRP.got = null; prFetch(); },
  'pr-dismiss'() { localStorage.removeItem(PRK); PRP.job = null; prNote(); },
};
