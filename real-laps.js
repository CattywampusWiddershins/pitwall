'use strict';
/*
  A real race lap by lap, for its reconstruction (main process: the page itself may only talk to Pitwall).
    - Jolpica F1 (https://api.jolpi.ca): every driver's time and place on every lap (1996 on), the pit stops (2012 on), the
      grid and who finished where.
    - OpenF1 (https://api.openf1.org, 2023 on): the tyres each driver ran (stints), and race control's messages (safety
      car, VSC, red flags).
  Kept on disk once it's in (a race that's run doesn't change), so each race is only fetched once. A race of 2023 on whose
  OpenF1 part wasn't in yet (it comes a little after the race) is asked for again a day later.
*/
const fs = require('fs'), path = require('path');

const JOLPICA = 'https://api.jolpi.ca/ergast/f1/', OPENF1 = 'https://api.openf1.org/v1/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const lapMs = (v) => { const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(String(v || '').trim()); return m ? Math.round(((+m[1] || 0) * 60 + +m[2]) * 1000) : null; };

module.exports = function realLaps({ dataDir }) {
  const dir = () => path.join(dataDir(), 'real-laps');
  let last = 0; // (Jolpica allows a few requests a second: they're spaced out)
  const get = async (base, p) => {
    if (base === JOLPICA) { const wait = last + 350 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now(); }
    for (let k = 0; k < 3; k++) {
      let res; try { res = await fetch(base + p, { headers: { 'User-Agent': 'Pitwall' }, signal: AbortSignal.timeout(30000) }); } catch { return null; } /* (a server that never answers: given up on after 30 s) */
      if (res.ok) return res.json();
      if (res.status === 404) return null;
      if (res.status === 429) { await sleep(Math.max(2, +res.headers.get('retry-after') || 0) * 1000 + k * 2000); continue; }
      return null;
    }
    return null;
  };
  const jol = (p) => get(JOLPICA, p), of1 = (p) => get(OPENF1, p);

  async function fetchRace(year, round, date) {
    // the race (its date checked: a round number can shift when a race is called off)
    let R = (await jol(`${year}/${round}/results.json?limit=100`))?.MRData?.RaceTable?.Races?.[0];
    if (date && R && R.date !== date) { const all = (await jol(`${year}.json?limit=100`))?.MRData?.RaceTable?.Races || []; const hit = all.find(x => x.date === date); if (!hit) return { ok: false, error: 'No such race' }; round = +hit.round; R = (await jol(`${year}/${round}/results.json?limit=100`))?.MRData?.RaceTable?.Races?.[0]; }
    if (!R?.Results?.length) return { ok: false, error: 'No result yet' };
    const code = {}, drivers = {};
    for (const x of R.Results) { const c = x.Driver.code || x.Driver.driverId.slice(0, 3).toUpperCase(); code[x.Driver.driverId] = c; drivers[c] = { id: x.Driver.driverId, name: `${x.Driver.givenName} ${x.Driver.familyName}`, num: +x.number || 0, grid: +x.grid || 0, pos: +x.position || 0, status: x.status, laps: +x.laps || 0, team: x.Constructor?.constructorId || '' }; }
    // every lap: a page at a time
    const laps = {}, pos = {}; let off = 0, total = Infinity;
    while (off < total) {
      const M = (await jol(`${year}/${round}/laps.json?limit=100&offset=${off}`))?.MRData; if (!M) break; total = +M.total || 0;
      const Ls = M.RaceTable?.Races?.[0]?.Laps || []; let got = 0;
      for (const L of Ls) for (const t of L.Timings || []) { const c = code[t.driverId]; if (!c) continue; const j = +L.number - 1; (laps[c] ||= [])[j] = lapMs(t.time); (pos[c] ||= [])[j] = +t.position || 0; got++; }
      if (!got) break; off += got;
    }
    if (!Object.keys(laps).length) return { ok: false, error: 'No laps for this race' };
    const pits = {}; for (const p of (await jol(`${year}/${round}/pitstops.json?limit=100`))?.MRData?.RaceTable?.Races?.[0]?.PitStops || []) { const c = code[p.driverId]; if (c) (pits[c] ||= []).push({ lap: +p.lap, lane: lapMs(p.duration) }); }
    const out = { ok: true, year, round, date: R.date, laps: +R.Results[0].laps || 0, drivers, times: laps, pos, pits, stints: null, rc: null, got: Date.now() };
    // the tyres and race control: OpenF1, from 2023
    if (year >= 2023) {
      const ss = await of1(`sessions?year=${year}&session_name=Race`) || []; const S = ss.find(x => String(x.date_start || '').slice(0, 10) === R.date) || ss.find(x => Math.abs(Date.parse(x.date_start) - Date.parse(R.date)) < 2 * 864e5);
      if (S) {
        const byNum = {}; for (const [c, d] of Object.entries(drivers)) byNum[d.num] = c;
        for (const x of await of1(`drivers?session_key=${S.session_key}`) || []) if (x.name_acronym && drivers[x.name_acronym]) byNum[x.driver_number] = x.name_acronym; // (a number a driver ran that isn't their own)
        const st = await of1(`stints?session_key=${S.session_key}`);
        if (st?.length) { out.stints = {}; for (const x of st) { const c = byNum[x.driver_number]; if (c && x.compound) (out.stints[c] ||= []).push([x.lap_start, x.lap_end, x.compound, x.tyre_age_at_start || 0]); } }
        const rc = await of1(`race_control?session_key=${S.session_key}`);
        if (rc?.length) out.rc = rc.filter(x => x.category === 'SafetyCar' || x.flag === 'RED' || x.flag === 'GREEN' && x.scope === 'Track' || /SAFETY CAR|VSC/.test(x.message || '')).map(x => ({ lap: x.lap_number || 0, cat: x.category, flag: x.flag || '', msg: x.message || '' }));
      }
    }
    return out;
  }

  return {
    /** A real race lap by lap: { ok, laps (the race's), drivers: { code: { num, grid, pos, status, laps } }, times: { code: [ms] }, pos: { code: [place] }, pits: { code: [{ lap, lane }] }, stints: { code: [[from, to, compound, age]] } | null, rc: [{ lap, cat, flag, msg }] | null }. */
    async race(year, round, date) {
      year = +year; round = +round; if (!(year >= 1996 && year <= 2100) || !(round >= 1 && round <= 40) || (date && !/^\d{4}-\d\d-\d\d$/.test(date))) return { ok: false, error: 'Bad request' };
      const f = path.join(dir(), `${year}-${String(round).padStart(2, '0')}.json`); let kept = null;
      try { kept = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { kept = null; }
      if (kept?.ok && (!date || kept.date === date) && (year < 2023 || kept.stints || Date.now() - kept.got < 864e5)) return kept;
      let o; try { o = await fetchRace(year, round, date); } catch (e) { o = { ok: false, error: String(e.message || e) }; }
      if (!o.ok) return kept?.ok ? kept : o;
      if (kept?.ok && !o.stints && kept.stints) o.stints = kept.stints;
      try { fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); } catch { /* (kept for next time if it can be) */ }
      return o;
    },
  };
};
