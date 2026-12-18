/*
  Reconstructed races (dev mode): a race with no recording, played out by the race prediction's simulation, steered so it
  ends on what really happened: the real grid (qualifying), the real finishing order, the real retirements, and the real
  gaps where the result has them. What it invents (the passes on the way, the laps the retirements came on) is only
  ever labelled as reconstructed, never as a recording.

  How it's steered: run the race, compare where each driver finished (and by how much, where the real gaps are known)
  with the real result, nudge each driver's pace by the difference, run it again; the best of a few dozen runs is kept.
*/
const REC = { tries: 48, step: 70, seeds: [1, 2, 3], cache: new Map() };

/** A result's time or gap as ms ('42:36.886', '+1:00.680', '+49.669'), or null. */
function recMs(v) { const m = /^\+?(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(String(v || '').trim()); if (!m) return null; const [a, b, c] = [m[1], m[2], m[3]]; const h = b != null ? +a : 0, mi = b != null ? +b : a != null ? +a : 0; return Math.round(((h * 60 + mi) * 60 + +c) * 1000); }

/** The steered race: { B, sc, sim, err (places out, summed), real, dnf, gaps } or null (no result to steer to). */
function recSteer(c, s, r, k = 'R') {
  const R = s.weekends[r.id]?.sessions?.[k]; if (!R?.done || !R.results?.length) return null;
  const B = prBase(c, s, r), ids = new Set(B.ids), real = R.results.filter(x => x.st === 'FIN' && ids.has(x.d)).map(x => x.d), dnf = R.results.filter(x => x.st !== 'FIN' && ids.has(x.d)).map(x => x.d);
  if (real.length < 2) return null;
  // the real gaps to the winner, where the result has them (a lapped car's '+1 Lap' has none)
  const gaps = {}; R.results.forEach((x, p) => { if (x.st !== 'FIN') return; if (p === 0) gaps[x.d] = 0; else { const g = recMs(x.gap); if (g != null && g < 600000) gaps[x.d] = g; } }); const useGaps = Object.keys(gaps).length >= real.length * 0.6;
  const base = prScenario(B); Object.assign(base, { random: false, dyn: false, rndStart: false }); const inRace = new Set([...real, ...dnf]); base.grid = [...B.grid.filter(d => inRace.has(d)), ...[...inRace].filter(d => !B.grid.includes(d))]; base.hidden = B.ids.filter(d => !inRace.has(d)); /* (only those who raced: an old season's list has its reserves and mid-season swaps) */
  base.ev = dnf.map(d => ({ lap: Math.max(1, Math.min(B.n - 1, Math.round(B.n * (0.08 + 0.8 * prRand(11, 'rec-dnf', s.index, r.id, d))))), kind: 'retire', d, rec: true })); /* (the game doesn't say on which lap: spread over the race, the same each time) */
  const err = (sim) => { const o = sim.order.filter(d => !dnf.includes(d)); return { e: real.reduce((a, d, p) => a + Math.abs(o.indexOf(d) - p), 0), o }; };
  let best = null;
  for (const seed of REC.seeds) {
    const sc = JSON.parse(JSON.stringify(base));
    for (let it = 0; it < REC.tries; it++) {
      const sim = prRun(B, sc, seed), { e, o } = err(sim); if (!best || e < best.err) best = { err: e, sc: JSON.parse(JSON.stringify(sc)), seed };
      if (!e) break; const k0 = REC.step * (1 - it / REC.tries * 0.7), win = sim.cars[o[0]], end = (d) => { const L = sim.cars[d]?.laps; return L?.length ? L[L.length - 1].t : null; };
      real.forEach((d, p) => { const q = o.indexOf(d); if (q < 0) return; let v = (p - q) * k0; if (useGaps && gaps[d] != null && win && end(d) != null && sim.cars[d].laps.length === win.laps.length) v += Math.max(-150, Math.min(150, ((gaps[d] - (end(d) - end(o[0]))) / B.n) * 0.5)); sc.pace[d] = Math.round((sc.pace[d] || 0) + v); });
    }
    if (best?.err === 0) break;
  }
  const sim = prRun(B, best.sc, best.seed); return { B, sc: best.sc, seed: best.seed, sim, err: best.err, real, dnf, gaps: useGaps };
}

/** A reconstructed race as a replay (as a recording would be read): the race state, marked rec, or null. Kept for the last few. */
async function recRace(s, r, k = 'R') {
  const key = `rec:${s.index}:${r.id}:${k}`; let D = REC.cache.get(key);
  if (!D) { const c = career(); let st = null; try { st = recSteer(c, s, r, k); } catch (e) { console.warn('reconstruct', e); } if (!st) return null;
    D = prRecording(st.B, st.sim, prGeo(c, st.B)); D.meta.key = key; D.meta.rec = { err: st.err, seed: st.seed, gaps: st.gaps }; REC.cache.set(key, D); if (REC.cache.size > 3) REC.cache.delete(REC.cache.keys().next().value); }
  const rp = replayStateOf({ x: { key, recon: true, rebuilt: true }, s, r, k }, D, (i) => D.meta.ids[i]); rp.rec = D.meta.rec; return rp; /* (a fresh state each time: the race is kept, not where it was left) */
}

