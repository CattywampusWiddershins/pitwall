/* Pitwall — Dashboard, calendar, weekends, award cards, standings. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* ------------------------------------------------------------- dashboard */
function renderDashboard() {
  const c = career(); const s = curSeason();
  if (c.type === 'myteam' && c.myTeam) return renderMyTeam();
  const stats = seasonStats(s);
  const ds = driverStandings(s, stats);
  const me = stats[PLAYER] || emptyStat();
  const myRow = ds.find(x => x.id === PLAYER);
  const team = s.teams.find(t => t.id === s.playerTeamId);
  const mate = teammateOf(s);
  const nr = nextRound(s);
  const done = roundsDone(s);
  const rounds = activeRounds(s); const total = rounds.length;
  const leader = ds[0];
  const gap = myRow && leader ? leader.pts - myRow.pts : 0;
  const top = ds.slice(0, 10);
  if (myRow && !top.some(x => x.id === PLAYER)) top.push(myRow);
  const cs = constructorStandings(s, stats);
  const prevD = done > 1 ? driverStandings(s, seasonStats(s, done - 1)) : null;
  // the title won (with rounds to go or at the end): P1, the points and the finish in gold, as in the standings
  const won = (() => { try { return decidedChamps(s, done, ds, cs).champ === PLAYER; } catch { return false; } })();
  const gld = won ? ' gold-v' : '';
  const col = team?.color || 'var(--team)';
  const [fn, ln] = nameParts(dName(s, PLAYER));
  const num = s.drivers[PLAYER]?.number ?? c.profile.number;
  // the chips in the header: the championship, points, the lead (or the gap) and the predicted finish
  const second = ds[1];
  const lead = myRow?.pos === 1 && second ? `+${fmtPts(myRow.pts - second.pts)}` : gap > 0 ? `−${fmtPts(gap)}` : '–';
  const predicted = (() => { if (won) return nr ? 'Champion' : 'Champion'; try { const m = titleMath(s, 'driver'); if (!m.left.length || !done) return null; const Pj = projection(c, s, m); if (!Pj.hasForm) return null; const k = Pj.rows.findIndex(x => x.id === PLAYER); return k < 0 ? null : `P${k + 1}`; } catch { return null; } })();
  const chip = (k, v, act = '') => `<div class="dh-chip" ${act}><small>${k}</small><b>${v}</b></div>`;
  const gained = Object.values(me.byRound).filter(b => typeof b.q === 'number' && typeof b.r === 'number').reduce((a, b) => a + b.q - b.r, 0);
  const stat = (k, v, title = '') => `<div class="dh-stat" ${title ? `title="${esc(title)}"` : ''}><small>${k}</small><b>${v}</b></div>`;
  const played = rounds.map((r, i) => ({ r, i, br: me.byRound[r.id] })).filter(x => x.br && (x.br.r != null || x.br.q != null));
  const pos = (v) => v == null ? '<span class="pos muted">–</span>' : typeof v === 'number' ? `<span class="pos ${v === 1 ? 'p1' : ''}">P${v}</span>` : `<span class="pos dnf">${esc(v)}</span>`;

  return `<div class="page dash">
    <div class="dh-top" style="--c:${col}">
      <section class="dh-hero">
        ${carNum(s, team, num, 'dh-num')}${carPhoto(c, team?.id) ? `<img class="dh-car" src="${esc(carPhoto(c, team.id))}" alt="">` : ''}
        ${portrait(c, PLAYER, s, { x: 0.5, span: 0.27, top: 0.07, cls: 'dh-pt' })}
        <div class="dh-band"><i></i><div class="nm">${fn ? `<span class="sig">${esc(fn)}</span>` : ''}<h1>${esc(ln)}</h1></div><i></i></div>
        <div class="dh-sub">${roundFlag(c.profile.nationality)}<span>${esc(team?.name || '')}${isPrincipal(c) ? ' · lead driver' : ''}</span>${isPrincipal(c) ? `<span>Team principal ${esc(c.profile.first)} ${esc(c.profile.last)}</span>` : ''}${mate ? `<span>Teammate ${esc(dName(s, mate))}</span>` : ''}${(() => { const a = !isPrincipal(c) && archRivalOf(c, s); return a ? `<span>Archrival ${esc(dName(s, a))}</span>` : ''; })()}</div>
        <div class="dh-chips">${chip('Championship', myRow && done ? `<span class="${gld}">P${myRow.pos}</span>` : '–')}${chip('Points', `<span class="${gld}">${fmtPts(me.pts)}</span>`)}${chip(myRow?.pos === 1 ? 'Lead' : 'To the lead', lead)}${predicted ? chip(nr ? 'Predicted' : 'Finish', predicted, 'data-act="nav" data-view="forecast" title="From the title forecast, on current form" style="cursor:pointer"') : ''}</div>
      </section>
      ${dashRace(c, s, nr, total)}
    </div>

    <div class="f1-redbar"></div>
    <div class="dh-h"><h2 class="f1-h">${s.year} season</h2><span class="label">After ${done} of ${total} rounds</span></div>
    <div class="dh-stats">${stat('Wins', me.wins)}${stat('Podiums', me.podiums)}${stat('Poles', me.poles)}${stat('Fastest laps', me.fls)}
      ${stat('Avg finish', me.finPos.length ? 'P' + fmtAvg(avg(me.finPos)) : '–')}${stat('Avg qualifying', me.qPos.length ? 'P' + fmtAvg(avg(me.qPos)) : '–')}
      ${stat('Places gained', `<span style="color:${gained > 0 ? 'var(--green)' : gained < 0 ? 'var(--red)' : 'inherit'}">${gained > 0 ? '+' + gained : gained}</span>`, 'Places gained from the grid to the flag, in races you finished')}${stat('DNFs', me.dnfs)}</div>

    <div class="dh-two">
      <div><div class="dh-h"><h2 class="f1-h3">Drivers’ standings</h2><button class="btn sm ghost" data-act="nav" data-view="standings">All</button></div>${standingsBars(c, s, top, false, prevD)}</div>
      <div><div class="dh-h"><h2 class="f1-h3">Constructors’ standings</h2><button class="btn sm ghost" data-act="nav" data-view="standings">All</button></div>${standingsBars(c, s, cs, true, null)}</div>
    </div>

    <div class="dh-card"><div class="dh-h"><h2 class="f1-h3">Recent results</h2><button class="btn sm ghost" data-act="nav" data-view="calendar">Full calendar</button></div>
      ${played.length ? `<div class="dh-res">${played.slice(-7).map(({ r, i, br }) => `<button class="dh-rc" data-act="open-round" data-round="${r.id}">${flagHtml(roundFlagCode(r), 20) ? `<span class="f1-flag">${flagHtml(roundFlagCode(r), 20)}</span>` : ''}<span class="dh-g">R${i + 1} · ${esc(r.name)}</span>${pos(br.r)}<span class="dh-q">${br.q ? `Q P${br.q}` : 'Q –'}${br.s != null ? ` · S ${typeof br.s === 'number' ? 'P' + br.s : esc(br.s)}` : ''}${br.fl ? ' · <span class="fl">FL</span>' : ''}</span></button>`).join('')}</div>` : '<div class="empty">No sessions logged yet.</div>'}</div>

    <div class="dh-two">
      <div><div class="dh-h"><h2 class="f1-h3">Teammate battle</h2><button class="btn sm ghost" data-act="nav" data-view="h2h">Details</button></div>${mate ? mateGfx(c, s, mate) : '<div class="empty">No teammate this season.</div>'}</div>
      <div><div class="dh-h"><h2 class="f1-h3">${s.year} goals</h2><button class="btn sm ghost" data-act="edit-goals">Edit goals</button></div>${goalsGfx(c, s)}</div>
    </div>
  </div>`;
}
/** The race weekend under the dashboard's header: the next round with its track, sessions and your record there; or the season's end. */
function dashRace(c, s, nr, total) {
  if (!nr) return `<section class="dh-race"><div><div class="rn">Season complete</div><h2>All ${total} rounds logged</h2>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="open-review" data-idx="${s.index}">Season review</button>${s.index === c.seasons.length - 1 ? `<button class="btn primary" data-act="next-season">Start ${s.year + 1} season</button>` : ''}</div></div></section>`;
  const tid = trackOf(nr); const T = D.TRACKS[tid]; const w = s.weekends[nr.id];
  const sess = sessionsFor(s, nr);
  // your record there (your career's seasons): your best and your last qualifying and race, and who won last time
  const eds = trackEditions(c, tid);
  let bq = null, br = null, last = null;
  for (const e of eds.filter(x => x.career && x.played)) {
    const o = seasonStatsCache(e.s)[PLAYER]?.byRound?.[e.r.id]; if (!o) continue;
    if (!last) last = { year: e.year, q: o.q, r: o.r };
    if (typeof o.q === 'number' && (!bq || o.q < bq.v)) bq = { v: o.q, year: e.year };
    if (typeof o.r === 'number' && (!br || o.r < br.v)) br = { v: o.r, year: e.year };
  }
  const prev = eds.find(e => e.s !== s);
  const winner = prev?.podium?.[0]; const wName = winner ? (prev.career ? dName(prev.s, winner) : refName(winner)) : null;
  const res = (v) => v == null ? '–' : typeof v === 'number' ? 'P' + v : esc(v);
  const record = last ? `<div class="dh-rec"><span></span><small>Best</small><small>${last.year}</small>
      <small>Qualifying</small><b>${bq ? `P${bq.v}` : '–'}${bq && bq.year !== last.year ? ` <i>${bq.year}</i>` : ''}</b><b>${res(last.q)}</b>
      <small>Race</small><b>${br ? `P${br.v}` : '–'}${br && br.year !== last.year ? ` <i>${br.year}</i>` : ''}</b><b>${res(last.r)}</b></div>`
    : `<div class="dh-rec-none"><small>Your record here</small><b>First visit</b></div>`;
  return `<section class="dh-race">
    <div><div class="rn">Round ${activeRounds(s).indexOf(nr) + 1} of ${total} · Next up${nr.sprint ? ' · Sprint weekend' : ''}</div>
      <h2 class="fit">${esc(gpTitle(nr) || nr.name)}</h2>
      <div class="when">${T?.country ? `<span class="f1-flag">${countryFlag(T.country, 20)}</span>` : ''}${esc(nr.venue)} · ${weekendTxt(s, nr)}</div>
      <div class="dh-sess">${sess.map(k => `<div class="${w?.sessions?.[k]?.done ? 'done' : ''}"><small>${SESSION_SHORT[k] || k}</small><b>${w?.sessions?.[k]?.done ? '✓' : '–'}</b></div>`).join('')}</div>
      <button class="btn-pill" data-act="open-round" data-round="${nr.id}">Log weekend</button></div>
    <div class="dh-trackside"><div class="dh-track">${trackMap(tid, 240)}</div>
      <div class="dh-facts"><small class="dh-rec-h">Your record here</small>${record}${wName ? `<div class="dh-win"><small>Winner ${prev.year}</small><b>${esc(lastName(wName))}</b></div>` : ''}</div></div>
  </section>`;
}
/** The teammate battle drawn like the Head to Head graphic (part of the page, not exported): both of you in your team's colours, the bars meeting in the middle. */
function mateGfx(c, s, mate) {
  const h = h2hCompare([s], PLAYER, mate);
  const ca = teamColor(s, PLAYER), cb0 = teamColor(s, mate); const cb = ca === cb0 ? '#8B97AF' : cb0;
  const avgOf = (v) => v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
  const rows = [['Qualifying', h.q[0], h.q[1]], ['Races', h.r[0], h.r[1]], ['Points', h.pts[0], h.pts[1]], ['Wins', h.wins[0], h.wins[1]], ['Podiums', h.podiums[0], h.podiums[1]], ['Poles', h.poles[0], h.poles[1]], ['Avg finish', avgOf(h.finPos[0]), avgOf(h.finPos[1]), true]];
  const pic = (id) => portrait(c, id, s, { x: 0.5, span: 0.45, top: 0.12, cls: 'gx-pt' });
  return `<div class="gx" style="--ca:${ca};--cb:${cb}"><div class="gx-top" data-act="nav" data-view="h2h"><div class="half a">${pic(PLAYER)}</div><div class="half b">${pic(mate)}</div><span class="v">V</span><span class="nm a">${esc(lastName(dName(s, PLAYER)))}</span><span class="nm b">${esc(lastName(dName(s, mate)))}</span></div>
    <div class="gx-scope">${s.year} season</div>
    ${rows.map(([k, va, vb, low]) => { const na = va ?? 0, nb = vb ?? 0, t = na + nb || 1; const aB = va != null && vb != null && va !== vb && (low ? va < vb : va > vb), bB = va != null && vb != null && va !== vb && !aB;
      const pa = va == null || vb == null ? 0.5 : low ? nb / t : na / t; const f = (v) => v == null ? '–' : low ? v.toFixed(1) : fmtPts(v);
      return `<div class="hrow"><span class="v l ${bB ? 'dim' : ''}">${f(va)}</span><span class="tr l"><i style="width:${pa * 100}%"></i></span><span class="k">${k}</span><span class="tr r"><i style="width:${(1 - pa) * 100}%"></i></span><span class="v ${aB ? 'dim' : ''}">${f(vb)}</span></div>`; }).join('')}</div>`;
}
/**
 * The season's goals drawn like the Head to Head graphic: blocky bars. A count (wins, podiums, poles) is a block each
 * with a line at the target, and any past it in gold; points a bar with the same line; a championship place a scale of
 * places; beating someone, the two of you side by side; your own goals a tick.
 */
function goalsGfx(c, s) {
  if (!s.goals.length) return `<div class="gx"><div class="empty">No goals set for ${s.year}.<button class="btn sm" data-act="edit-goals">Set goals</button></div></div>`;
  const done = roundsDone(s), total = activeRounds(s).length; const tc = teamColor(s, PLAYER);
  const stats = seasonStatsCache(s); const cs = constructorStandings(s, stats); const myTeam = cs.find(x => x.team.id === s.playerTeamId);
  const line = (pct, label) => `<span class="gl-line" style="left:${pct}%"><small>${label}</small></span>`;
  const one = (g) => {
    const e = evalGoal(g, s); const t = +g.target || 0; const title = esc(goalTitle(g, s));
    const status = (txt, cls) => `<div class="gl-h"><b>${title}</b><span class="${cls}">${txt}</span></div>`;
    const pace = (have) => done && done < total ? `On pace for ${Math.round(have / done * total)} by the end` : '';
    switch (g.type) {
      case 'wins': case 'podiums': case 'poles': case 'team_wins': case 'team_podiums': {
        const have = e.value || 0; const unit = (D.GOAL_TYPES.find(x => x.id === g.type)?.label || '').toLowerCase();
        const n = Math.max(t, have) + Math.max(2, Math.ceil(Math.max(t, have) * 0.2));
        const bar = n <= 40 ? `<div class="gl-bar">${Array.from({ length: n }, (_, i) => `<div class="seg ${i < have ? (i < t ? 'in' : 'past') : ''}">${i < have && n <= 24 ? i + 1 : ''}</div>`).join('')}${line(t / n * 100, `Target ${t}`)}</div>`
          : `<div class="gl-bar fill"><i style="width:${Math.min(have, t) / n * 100}%"></i>${have > t ? `<i class="past" style="width:${(have - t) / n * 100}%"></i>` : ''}${line(t / n * 100, `Target ${t}`)}</div>`;
        return `<div>${status(have >= t ? `Done${have > t ? ` · ${have - t} more` : ''}` : `${t - have} to go`, have >= t ? 'done' : done ? 'behind' : '')}${bar}<div class="gl-foot"><span>${have} ${unit}</span><span>${have >= t ? '' : pace(have)}</span></div></div>`;
      }
      case 'points': case 'team_points': {
        const have = e.value || 0; const max = Math.max(t, have) * 1.15 || 1;
        return `<div>${status(have >= t ? `Done${have > t ? ` · ${fmtPts(have - t)} more` : ''}` : `${fmtPts(t - have)} to go`, have >= t ? 'done' : done ? 'behind' : '')}<div class="gl-bar fill"><i style="width:${Math.min(have, t) / max * 100}%"></i>${have > t ? `<i class="past" style="width:${(have - t) / max * 100}%"></i>` : ''}${line(t / max * 100, `Target ${t}`)}</div><div class="gl-foot"><span>${fmtPts(have)} points</span><span>${have >= t ? '' : pace(have)}</span></div></div>`;
      }
      case 'champ_pos': case 'constructor_pos': {
        const p = e.value; const field = g.type === 'champ_pos' ? gridIds(s).length : s.teams.length;
        const n = Math.min(field, Math.max(10, (p || 0) + 1, t + 2));
        return `<div>${status(p == null ? 'Not started' : p <= t ? (p < t ? `P${p} · beyond the target` : `P${p} · on target`) : `P${p} · ${p - t} to go`, p != null && p <= t ? 'done' : done ? 'behind' : '')}
          <div class="gl-places" style="grid-template-columns:repeat(${n}, 1fr)">${Array.from({ length: n }, (_, i) => { const q = n - i; return `<div class="${q === p ? 'me' : q <= t ? 'ok' : ''}">P${q}</div>`; }).join('')}${line((n - t) / n * 100, `Target P${t}`)}</div>
          <div class="gl-foot"><span>${esc(e.text)}</span><span></span></div></div>`;
      }
      case 'beat_teammate': case 'quali_h2h': case 'beat_team': {
        const mate = teammateOf(s);
        const pair = g.type === 'beat_team' ? (() => { const o = cs.find(x => x.team.id === g.team); return o && myTeam ? [[myTeam.team.name, myTeam.pts, myTeam.team.color], [o.team.name, o.pts, o.team.color]] : null; })()
          : g.type === 'quali_h2h' ? (() => { const h = h2hCompare([s], PLAYER, mate); return [[lastName(dName(s, PLAYER)), h.q[0], tc], [lastName(dName(s, mate)), h.q[1], '#8B97AF']]; })()
          : [[lastName(dName(s, PLAYER)), stats[PLAYER]?.pts || 0, tc], [lastName(dName(s, mate)), stats[mate]?.pts || 0, '#8B97AF']];
        if (!pair) return `<div>${status('Not on the grid', '')}</div>`;
        const max = Math.max(pair[0][1], pair[1][1]) * 1.1 || 1; const diff = pair[0][1] - pair[1][1];
        return `<div>${status(diff > 0 ? `Ahead by ${fmtPts(diff)}` : diff < 0 ? `Behind by ${fmtPts(-diff)}` : 'Level', diff > 0 ? 'ok' : done ? 'behind' : '')}
          ${pair.map(([nm, v, cl], k) => `<div class="gl-pair ${k ? 'b' : ''}"><span>${esc(nm)}</span><div><i style="width:${v / max * 100}%;background:${cl}"></i></div><b>${fmtPts(v)}</b></div>`).join('')}</div>`;
      }
      default: return `<div class="gl-custom">${status(g.done ? 'Done' : 'To do', g.done ? 'done' : '')}<label class="check"><input type="checkbox" data-ch="goal-done" data-id="${g.id}" ${g.done ? 'checked' : ''}> Achieved</label></div>`;
    }
  };
  return `<div class="gx" style="--ca:${tc}"><div class="gx-goals">${s.goals.map(one).join('')}</div></div>`;
}
/** The newest graphics made in Stories, newest first. */
function latestGraphics(c, s, n) {
  try { return buildStories(c, s).flatMap(x => storyGfx(s, x)).slice(0, n); } catch { return []; }
}
function miniH2H(label, a, b, s, mate) {
  const tot = a + b || 1;
  return `<div style="display:grid;gap:6px">
    <div class="row" style="justify-content:space-between"><span><b class="tnum">${a}</b> <span class="muted">You</span></span><span class="label">${label}</span><span><span class="muted">${esc(dAbbr(s, mate))}</span> <b class="tnum">${b}</b></span></div>
    <div class="h2h-bar"><i style="--c:var(--team);width:${a / tot * 100}%"></i><i style="--c:var(--panel-3);width:${b / tot * 100}%;background:var(--dim)"></i></div>
  </div>`;
}

/* -------------------------------------------------------------- calendar */
function renderCalendar() {
  const c = career(); const s = curSeason();
  const stats = seasonStats(s);
  const me = stats[PLAYER] || emptyStat();
  const nr = nextRound(s);
  const rounds = activeRounds(s);
  const isLatest = s.index === c.seasons.length - 1;
  const calTabs = () => `<div class="seg">${[['now', `${s.year}`], ['next', `Next season`]].map(([v, l]) => `<button data-act="cal-tab" data-v="${v}" class="${(ui.calTab || 'now') === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (isLatest && ui.calTab === 'next') return `<div class="page"><div class="page-head"><div><h1>${s.year + 1} season</h1><div class="sub">Next season as it stands: the line-up, the calendar and the track deals</div></div><div class="row">${calTabs()}</div></div>${renderNextSeason(c, s)}</div>`;
  return `<div class="page">
    <div class="page-head">
      <div><h1>${s.year} Calendar</h1><div class="sub">${rounds.length} rounds · ${rounds.filter(r => r.sprint).length} sprint weekends · ${roundsDone(s)} logged</div></div>
      <div class="row">${isLatest ? calTabs() : ''}${seasonPicker(c, s.index)}${roundsDone(s) ? `<button class="btn" data-act="open-review" data-idx="${s.index}">Season review</button>` : ''}${isLatest ? `<button class="btn ${nr ? '' : 'primary'}" data-act="next-season">Start ${s.year + 1} season</button>` : ''}</div>
    </div>
    ${nr ? nextRaceHero(s, nr, rounds) : ''}
    <div class="rounds">${rounds.map((r, i) => {
      const w = s.weekends[r.id];
      const keys = sessionsFor(s, r);
      const doneN = keys.filter(k => w?.sessions[k]?.done).length;
      const br = me.byRound[r.id] || {};
      const isDone = w?.sessions?.R?.done;
      return `<button class="round ${nr?.id === r.id ? 'is-next' : ''}" data-act="open-round" data-round="${r.id}">
        <div class="row" style="justify-content:space-between"><span class="rn">Round ${i + 1}</span>
        <span class="row" style="gap:6px">${r.sprint ? '<span class="tag sprint">Sprint</span>' : ''}${isDone ? '<span class="tag done">Done</span>' : nr?.id === r.id ? '<span class="tag next">Next</span>' : doneN ? `<span class="tag">${doneN}/${keys.length}</span>` : ''}</span></div>
        <div><div class="gp">${countryFlag(D.TRACKS[trackOf(r)]?.country, 13)} ${esc(r.name)}</div><div class="muted" style="font-size:12px">${esc(r.venue)} · ${weekendTxt(s, r)}</div></div>
        <div class="res"><span>Q <b>${br.q ? 'P' + br.q : '–'}</b></span>${r.sprint ? `<span>Spr <b>${br.s != null ? (typeof br.s === 'number' ? 'P' + br.s : br.s) : '–'}</b></span>` : ''}<span>Race <b>${br.r != null ? (typeof br.r === 'number' ? 'P' + br.r : br.r) : '–'}</b></span>${br.fl ? '<span class="fl-tag">FL</span>' : ''}</div>
      </button>`;
    }).join('')}</div>
  </div>`;
}

/** The next race across the top of the Season page, so it never has to be looked for (it stays in the list too). */
function nextRaceHero(s, r, rounds) {
  const ri = rounds.indexOf(r); const code = A.country[D.TRACKS[trackOf(r)]?.country]; const flag = code && A.flags[code];
  const M = titleMath(s, 'driver'); const dec = !M.decided && !!roundPerms(M)?.clinch?.length && M.left[0]?.r.id === r.id;
  return `<button class="next-hero" data-act="open-round" data-round="${r.id}">${flag ? `<span class="nh-flag">${flag}</span>` : ''}<span class="nh-rn">R${ri + 1}</span>
    <span class="nh-mid"><span class="tag next">Next race</span><b>${esc(gpTitle(r))}</b><span class="muted">${esc(r.venue)} · ${weekendTxt(s, r)}${r.sprint ? ' · sprint weekend' : ''}${dec ? ' · title decider' : ''}</span></span>
    <span class="btn primary nh-go">Open weekend</span></button>`;
}
/* --------------------------------------------------------------- weekend */
function renderWeekend() {
  const s = curSeason();
  const rounds = activeRounds(s);
  const ri = rounds.findIndex(r => r.id === ui.round);
  const r = rounds[ri];
  if (!r) { ui.view = 'calendar'; return renderCalendar(); }
  if (isHist(s)) return renderHistWeekend(s, rounds, ri, r);
  const keys = sessionsFor(s, r);
  if (!keys.includes(ui.session)) ui.session = keys.find(k => !s.weekends[r.id]?.sessions[k]?.done) || keys[0];
  const key = ui.session;
  const sd = sessionData(s, r.id, key, true);
  const fl = fastestOf(sd);
  const race = isRaceKind(key);
  const w = weekend(s, r.id);
  const media = career().media.filter(m => m.seasonIdx === s.index && m.roundId === r.id);

  const copyOpts = keys.filter(k => k !== key && w.sessions[k]).map(k => `<option value="sess:${k}">Order from ${SESSION_LABEL[k]}</option>`).join('');
  const tapping = ui.tap && ui.tap.key === key;

  return `<div class="page">
    <div class="page-head">
      <div class="row" style="gap:14px">
        <button class="icon-btn" title="Previous round" data-act="open-round" data-round="${rounds[ri - 1]?.id || ''}" ${ri === 0 ? 'disabled style="opacity:.3"' : ''}>${ICON.left}</button>
        <div><span class="label">${s.year} · Round ${ri + 1} of ${rounds.length}</span><h1>${esc(gpTitle(r))} ${r.sprint ? '<span class="tag sprint" style="vertical-align:middle">Sprint weekend</span>' : ''}</h1><div class="sub">${esc(r.venue)} · ${weekendTxt(s, r)}</div></div>
        <button class="icon-btn" title="Next round" data-act="open-round" data-round="${rounds[ri + 1]?.id || ''}" ${ri === rounds.length - 1 ? 'disabled style="opacity:.3"' : ''}>${ICON.right}</button>
      </div>
      <div class="row">
        <div class="seg" title="Race distance you run in the game. Race pace is worked out per lap at this distance.">${RACE_LENGTHS.map(p => `<button data-act="race-length" data-v="${p}" class="${raceLength(s, r.id) === p ? 'on' : ''}">${p}%</button>`).join('')}</div>
        <span class="muted">${raceLaps(s, r.id)} laps</span>
        <div class="seg" title="The tyre allocation preset you picked in F1 25 for this weekend">${TYRE_PRESETS.map(p => `<button data-act="tyre-preset" data-round="${r.id}" data-v="${p}" class="${tyrePreset(s, r.id) === p ? 'on' : ''}">${PRESET_NAME[p]}</button>`).join('')}</div>
        ${media.length ? `<span class="muted">${media.length} media session${media.length > 1 ? 's' : ''}</span>` : ''}
        ${D.TRACKS[trackOf(r)] ? `<button class="btn" data-act="open-track" data-track="${trackOf(r)}">${ICON.track} Circuit guide</button>` : ''}
        ${Object.values(w.sessions).some(x => x.done) ? `<button class="btn" data-act="weekend-card" data-round="${r.id}">${ICON.camera} Weekend summary</button>` : ''}
        <button class="btn" data-act="new-media" data-round="${r.id}">${ICON.mic} Media session</button>
      </div>
    </div>

    <div class="panel">
      <div class="session-tabs">${keys.map(k => `<button data-act="pick-session" data-key="${k}" class="${k === key ? 'on' : ''}">${w.sessions[k]?.done ? '<span class="ok"></span>' : ''}${SESSION_LABEL[k]}</button>`).join('')}</div>
      <div class="panel-h">
        <div class="row">
          <select data-ch="copy-order" style="width:auto"><option value="">Fill order…</option>${copyOpts}<option value="champ">Championship order</option><option value="grid">Team order</option></select>
          <button class="btn sm" data-act="tap-start">${tapping ? 'Tapping…' : 'Tap finishing order'}</button>
          <button class="btn sm" data-act="autofill-laps" title="Fill the empty lap times from the fastest one you entered">Auto-fill laps</button>
          <button class="btn sm ghost" data-act="clear-session">Clear times</button>
        </div>
        <div class="row">
          <label class="check"><input type="checkbox" data-ch="sess-done" ${sd.done ? 'checked' : ''}> Session complete</label>
        </div>
      </div>
      ${tapping ? renderTap(s, sd) : ''}
      <div class="panel-b tight table-wrap">
        <table class="res-table">
          <thead><tr><th></th><th>Pos</th><th>Driver</th><th>${key === 'Q' || key === 'SQ' ? 'Best lap' : 'Fastest lap'}</th><th title="Relative to the leader">${race ? 'Race time / gap to winner' : 'Gap to fastest'}</th>${race ? '<th title="Laps behind the winner">Laps down</th><th>Status</th><th class="num">Pts</th>' : ''}<th></th></tr></thead>
          <tbody>${sd.results.map((x, i) => {
            const isFl = x.d === fl;
            return `<tr draggable="true" data-drag="${i}" class="${x.d === PLAYER ? 'me' : ''} ${isFl ? 'is-fl' : ''}">
              <td class="handle" title="Drag to reorder">${ICON.grip}</td>
              <td class="pos ${i < 3 && !OUT.includes(x.st) ? 'p' + (i + 1) : ''}">${OUT.includes(x.st) ? `<span class="tag dnf">${x.st}</span>` : i + 1}</td>
              <td>${drvCell(s, x.d, { team: true })}</td>
              <td class="w-lap"><input type="text" inputmode="numeric" class="lap-in" placeholder="${i === 0 ? '1:23.456' : ''}" value="${esc(x.lap)}" data-ch="res-field" data-f="lap" data-i="${i}" data-mask="lap"></td>
              <td class="w-gap">${!race && i === 0 ? '<span class="muted" style="font-size:12px">Fastest</span>'
                : `<input type="text" inputmode="numeric" placeholder="${i === 0 ? '1:32:15.120' : i === 1 ? (race ? '+5.123' : '+0.123') : ''}" value="${esc(x.gap)}" data-ch="res-field" data-f="gap" data-i="${i}" data-mask="${race ? (i === 0 ? 'rtime' : 'rgap') : 'qgap'}" ${race && +x.laps > 0 ? 'disabled title="Lapped: the gap is not needed"' : ''}>`}</td>
              ${race ? `<td class="w-laps">${i === 0 ? '' : `<input type="number" min="0" max="99" placeholder="0" value="${+x.laps > 0 ? +x.laps : ''}" data-ch="res-field" data-f="laps" data-i="${i}">`}</td><td class="w-st"><select data-ch="res-field" data-f="st" data-i="${i}">${['FIN', ...OUT].map(o => `<option ${x.st === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
              <td class="num">${pointsFor(key, i + 1, x.st, x.pts) || ''}</td>` : ''}
              <td><div class="row" style="gap:2px;flex-wrap:nowrap"><button class="icon-btn" title="Move up" data-act="move" data-i="${i}" data-dir="-1">${ICON.up}</button><button class="icon-btn" title="Move down" data-act="move" data-i="${i}" data-dir="1">${ICON.down}</button></div></td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
      <div class="panel-h" style="border-top:1px solid var(--line);border-bottom:0">
        <div class="row"><span class="fl-tag">Fastest lap</span>
          ${fl ? `<b>${esc(dName(s, fl))}</b><span class="mono fl">${esc(sd.results.find(x => x.d === fl)?.lap || '')}</span>` : '<span class="muted">Enter lap times to detect it automatically</span>'}
        </div>
        <label class="row muted" style="font-size:13px">Override
          <select data-ch="fl-override" style="width:auto"><option value="">Auto (quickest time)</option>${sd.results.map(x => `<option value="${x.d}" ${sd.fl === x.d ? 'selected' : ''}>${esc(dName(s, x.d))}</option>`).join('')}</select>
        </label>
      </div>
    </div>

    ${sd.est ? `<div class="callout">Estimated: this ${key === 'SPR' ? 'sprint' : 'race'} was logged with only its order, so Pitwall filled in the times, the gaps and every lap from each driver’s qualifying pace, the grid and the other races here. The order is as you entered it. A ${key === 'SPR' ? 'sprint' : 'race'} logged from F1 25 replaces it; Settings can take the estimate out.</div>` : sd.estimated ? `<div class="callout">Estimated from ${key === 'FP' || key.startsWith('FP') ? 'qualifying' : ''}: this practice session wasn't logged, so Pitwall filled it in, about seven tenths off each driver's qualifying time. Edit it like any session.</div>` : ''}
    ${isRaceKind(key) ? positionChartPanel(s, sd) : ''}
    ${key !== 'Q' && key !== 'SQ' ? strategyPanel(s, sd, key, r.id) : ''}

    <div class="panel">
      <div class="panel-h"><h3>Weekend notes</h3><span class="muted" style="font-size:12px">Setups, strategy, incidents. These feed into your media sessions.</span></div>
      <div class="panel-b"><textarea data-ch="notes" placeholder="e.g. Two-stop medium-hard-medium, lost a place to the safety car on lap 31.">${esc(w.notes || '')}</textarea></div>
    </div>
  </div>`;
}

/** A weekend of a real (or simulated) season: the results as they were, read-only. */
function renderHistWeekend(s, rounds, ri, r) {
  const c = career(); const w = s.weekends[r.id] || { sessions: {} };
  const keys = ['Q', 'SPR', 'R'].filter(k => w.sessions[k]?.done);
  if (!keys.includes(ui.session)) ui.session = keys[keys.length - 1];
  const key = ui.session; const sd = w.sessions[key]; const race = isRaceKind(key);
  const fl = race ? fastestOf(sd) : null;
  const t = D.TRACKS[trackOf(r)];
  return `<div class="page">
    <div class="page-head">
      <div class="row" style="gap:14px">
        <button class="icon-btn" title="Previous round" data-act="open-round" data-round="${rounds[ri - 1]?.id || ''}" ${ri === 0 ? 'disabled style="opacity:.3"' : ''}>${ICON.left}</button>
        <div><span class="label">${s.year} · Round ${ri + 1} of ${rounds.length} · ${s.historic === 'sim' ? 'Simulated season' : 'Real result'}</span><h1>${t ? countryFlag(t.country, 22) + ' ' : ''}${esc(gpTitle(r))} ${r.sprint ? '<span class="tag sprint" style="vertical-align:middle">Sprint weekend</span>' : ''}</h1><div class="sub">${esc(r.venue)} · ${weekendTxt(s, r)}${r.laps ? ` · ${r.laps} laps` : ''}</div></div>
        <button class="icon-btn" title="Next round" data-act="open-round" data-round="${rounds[ri + 1]?.id || ''}" ${ri === rounds.length - 1 ? 'disabled style="opacity:.3"' : ''}>${ICON.right}</button>
      </div>
      <div class="row">
        ${t ? `<button class="btn" data-act="open-track" data-track="${trackOf(r)}">${ICON.track} Circuit guide</button>` : ''}
      </div>
    </div>
    <div class="panel">
      <div class="session-tabs">${keys.map(k => `<button data-act="pick-session" data-key="${k}" class="${k === key ? 'on' : ''}"><span class="ok"></span>${SESSION_LABEL[k]}</button>`).join('')}</div>
      ${sd ? `<div class="panel-b">${tvBoard(`${SESSION_LABEL[key]} · classification`, [{ h: '', w: '34px' }, { h: '', w: '26px' }, { h: 'Driver', w: 'minmax(140px, 1.4fr)' }, { h: 'Team', w: 'minmax(100px, 1fr)' }, { h: race ? 'Fastest lap' : 'Best lap', w: '104px', num: true }, { h: race ? 'Time / gap' : 'Gap to pole', w: '110px', num: true }, ...(race ? [{ h: 'Pts', w: '44px', num: true }] : [])],
        sd.results.map((x, i) => ({ me: x.d === PLAYER, act: 'open-driver', id: x.d, cells: [OUT.includes(x.st) ? `<small>${x.st}</small>` : i + 1, tvLogo(c, teamOf(s, x.d)), `<b>${esc(dName(s, x.d).toUpperCase())}</b>`, `<small>${esc(teamOf(s, x.d)?.name || '')}</small>`, `${esc(x.lap || '')}${x.d === fl ? ' <span class="fl">FL</span>' : ''}`, OUT.includes(x.st) ? '' : +x.laps > 0 ? `+${x.laps} lap${+x.laps > 1 ? 's' : ''}` : esc(x.gap || (i === 0 && !race ? 'Pole' : '')), ...(race ? [pointsFor(key, i + 1, x.st, x.pts) || ''] : [])] })))}</div>` : '<div class="empty">No results for this weekend.</div>'}
      <div class="panel-b muted" style="font-size:12px;border-top:1px solid var(--line)">${s.historic === 'sim' ? 'Simulated before your career began. It cannot be edited.' : 'Real results, from before your career began. They cannot be edited.'}</div>
    </div>
  </div>`;
}

/* ---------------------------------------------------------- weekend card */
const loadImg = (src) => new Promise(res => { if (!src) { res(null); return; } const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
function hexA(hex, a) { const h = String(hex || '#5E6A82').replace('#', ''); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; }
/** A shareable 1200×675 summary of your weekend, drawn on a canvas. */
async function drawWeekendCard(c, s, r) {
  const W = 1200, H = 675;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const F = '"Bahnschrift", "DIN Alternate", "Barlow Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  const rounds = activeRounds(s); const ri = rounds.indexOf(r);
  const ses = s.weekends[r.id]?.sessions || {};
  const team = teamOf(s, PLAYER); const col = team?.color || '#E10600';
  const col2 = (team && (team.id === MYTEAM ? c.myTeam?.color2 : D.TEAM_BIO[team.id]?.color2)) || '#FFFFFF';
  const text = (t, x, y, { size = 20, weight = 400, color = '#E7ECF5', align = 'left', font = F } = {}) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  const fit = (t, size, maxW, weight = 600) => { let sz = size; g.font = `${weight} ${sz}px ${F}`; while (sz > 12 && g.measureText(t).width > maxW) { sz -= 2; g.font = `${weight} ${sz}px ${F}`; } return sz; };
  const circlePic = async (id, x, y, rad, ring) => {
    const img = await loadImg((await modelPicReady(c, id, wearing(s, activeRounds(s).indexOf(r))))?.head || driverPhoto(c, id));
    const tc = teamColor(s, id);
    g.save(); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.closePath();
    if (img) { g.clip(); const k = Math.max(rad * 2 / img.width, rad * 2 / img.height); g.drawImage(img, x - img.width * k / 2, y - rad, img.width * k, img.height * k); }
    else { const gr = g.createRadialGradient(x - rad * 0.4, y - rad * 0.5, rad * 0.1, x, y, rad); gr.addColorStop(0, mixHex(tc, '#FFFFFF', 0.35)); gr.addColorStop(1, mixHex(tc, '#000000', 0.35)); g.fillStyle = gr; g.fill();
      text(initials(id === PLAYER_ID ? `${c.profile.first} ${c.profile.last}` : dName(s, id)), x, y + rad * 0.3, { size: Math.round(rad * 0.8), weight: 700, color: contrastInk(tc), align: 'center' }); }
    g.restore();
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.lineWidth = ring; g.strokeStyle = tc; g.stroke();
  };
  // backdrop: dark base, team-colour wash and livery stripes
  g.fillStyle = '#0B0F17'; g.fillRect(0, 0, W, H);
  const wash = g.createLinearGradient(0, 0, W, 0); wash.addColorStop(0, hexA(col, 0.42)); wash.addColorStop(0.62, hexA(col, 0)); g.fillStyle = wash; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = 0.1; g.strokeStyle = col2; g.lineWidth = 6;
  for (let x = 820; x < W + 400; x += 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 300, H); g.stroke(); }
  g.restore();
  g.fillStyle = col; g.fillRect(0, 0, 14, H);
  // header
  text(`ROUND ${ri + 1} OF ${rounds.length}  ·  ${weekendTxt(s, r).toUpperCase()}`, 60, 70, { size: 20, weight: 600, color: '#8B97AF' });
  text(gpTitle(r), 60, 130, { size: fit(gpTitle(r), 60, 1080), weight: 700 });
  text(r.venue, 60, 168, { size: 24, color: '#8B97AF' });
  // you
  await circlePic(PLAYER, 150, 300, 86, 6);
  const me = dName(s, PLAYER);
  text(me, 262, 288, { size: fit(me, 46, 430, 700), weight: 700 });
  text(`${team?.name || ''}  ·  #${s.drivers[PLAYER]?.number ?? c.profile.number}`, 262, 326, { size: 22, color: '#8B97AF' });
  // results tiles
  const at = (k) => { const sd = ses[k]; if (!sd?.done) return null; const i = sd.results.findIndex(x => x.d === PLAYER); return i < 0 ? null : OUT.includes(sd.results[i].st) ? sd.results[i].st : 'P' + (i + 1); };
  const pts = ['SPR', 'R'].reduce((a, k) => { const sd = ses[k]; if (!sd?.done) return a; const i = sd.results.findIndex(x => x.d === PLAYER); return a + (i >= 0 ? pointsFor(k, i + 1, sd.results[i].st, sd.results[i].pts) : 0); }, 0);
  const before = driverStandings(s, seasonStats(s, ri)).find(x => x.id === PLAYER)?.pos;
  const after = driverStandings(s, seasonStats(s, ri + 1)).find(x => x.id === PLAYER)?.pos;
  const move = ri > 0 && before && after && before !== after ? (after < before ? `▲${before - after}` : `▼${after - before}`) : '';
  const tiles = [['QUALIFYING', at('Q') || '–'], ...(r.sprint ? [['SPRINT', at('SPR') || '–']] : []), ['RACE', at('R') || '–'], ['POINTS', `+${pts}`], ['CHAMPIONSHIP', after ? `P${after}` : '–', move]];
  const tw = 128, gap = 10; let tx = 60;
  for (const [lab, val, extra] of tiles) {
    g.fillStyle = 'rgba(18,24,38,0.85)'; g.fillRect(tx, 420, tw, 104); g.fillStyle = col; g.fillRect(tx, 420, tw, 3);
    text(lab, tx + 14, 448, { size: 14, weight: 600, color: '#8B97AF' });
    text(val, tx + 14, 500, { size: 42, weight: 700, color: val === 'P1' ? '#E9C46A' : '#E7ECF5' });
    if (extra) text(extra, tx + tw - 12, 500, { size: 18, weight: 700, color: extra.startsWith('▲') ? '#2FD07A' : '#F0535A', align: 'right' });
    tx += tw + gap;
  }
  // teammate
  const mate = teammateOf(s);
  if (mate) {
    const cmp = (k) => { const sd = ses[k]; if (!sd?.done) return null; const a = sd.results.findIndex(x => x.d === PLAYER), b = sd.results.findIndex(x => x.d === mate); return a >= 0 && b >= 0 ? a < b : null; };
    const q = cmp('Q'), rr = cmp('R');
    const bits = [q != null ? `${q ? 'ahead' : 'behind'} in qualifying` : null, rr != null ? `${rr ? 'ahead' : 'behind'} in the race` : null].filter(Boolean);
    if (bits.length) text(`vs ${dName(s, mate)}: ${bits.join(', ')}`, 60, 560, { size: 22, color: '#C9D1E0' });
  }
  // podium
  const fin = ses.R?.done ? ses.R.results.filter(x => !OUT.includes(x.st)).slice(0, 3) : [];
  text('PODIUM', 820, 232, { size: 16, weight: 600, color: '#8B97AF' });
  for (const [k, x] of fin.entries()) {
    const y = 270 + k * 62;
    g.fillStyle = 'rgba(18,24,38,0.8)'; g.fillRect(820, y - 26, 320, 52);
    g.fillStyle = teamColor(s, x.d); g.fillRect(820, y - 26, 4, 52);
    text(String(k + 1), 846, y + 9, { size: 26, weight: 700, color: ['#E9C46A', '#C7CED9', '#CD8A5A'][k], align: 'center' });
    await circlePic(x.d, 892, y, 20, 2);
    text(dName(s, x.d), 924, y + 7, { size: fit(dName(s, x.d), 22, 205, 600), weight: 600, color: x.d === PLAYER ? '#FFFFFF' : '#E7ECF5' });
  }
  if (!fin.length) text('Race not logged yet', 820, 270, { size: 20, color: '#5E6A82' });
  // headline from the race report
  const story = buildStories(c, s).find(x => x.kind === 'race' && x.r === r);
  if (story) {
    g.font = `italic 500 24px ${F}`; g.fillStyle = '#E7ECF5'; g.textAlign = 'left';
    const words = `“${story.headline}”`.split(' '); let line = ''; let y = 618; const lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > 900) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    lines.slice(0, 2).forEach((l, i) => g.fillText(l, 60, y + i * 30 - (lines.length > 1 ? 30 : 0)));
  }
  text('PITWALL', W - 40, H - 32, { size: 22, weight: 700, color: col, align: 'right' });
  return cv;
}
async function weekendCardModal(roundId) {
  const c = career(); const s = curSeason(); const r = activeRounds(s).find(x => x.id === roundId);
  if (!r) return;
  modal(`<div class="modal-h"><h2>Weekend summary</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div><div class="modal-b"><div class="row"><span class="spinner"></span><span class="muted">Drawing the card…</span></div></div>`, 'wide');
  const cv = await drawWeekendCard(c, s, r);
  const url = cv.toDataURL('image/png');
  ui.modal = { kind: 'card', url, name: `pitwall-${s.year}-r${activeRounds(s).indexOf(r) + 1}-${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png` };
  modal(`<div class="modal-h"><h2>${esc(gpTitle(r))} · weekend summary</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div>
    <div class="modal-b"><img src="${url}" alt="Weekend summary card" style="width:100%;border-radius:6px;border:1px solid var(--line)"></div>
    <div class="modal-f"><span class="muted" style="font-size:12px;margin-right:auto">1200 × 675 PNG, sized for social posts.</span><button class="btn ghost" data-act="modal-close">Close</button><button class="btn primary" data-act="card-save">Save image</button></div>`, 'wide');
}

/* ------------------------------------------------------------ award cards */
/** Driver of the Day (round ri) or Driver of the Season, drawn in the story-graphics style (gfxAward), to save. */
async function awardCardModal(kind, ri) {
  const c = career(); const s = curSeason();
  const title = kind === 'dots' ? `${s.year} Driver of the Season` : `Driver of the Day · ${gpTitle(activeRounds(s)[ri])}`;
  modal(`<div class="modal-h"><h2>${esc(title)}</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div><div class="modal-b"><div class="row"><span class="spinner"></span><span class="muted">Drawing the card…</span></div></div>`, 'wide');
  const cv = await gfxAward(c, s, kind, ri);
  if (!cv) { closeModal(); toast('Nothing to show yet'); return; }
  const url = cv.toDataURL('image/png');
  ui.modal = { kind: 'card', url, name: kind === 'dots' ? `pitwall-${s.year}-driver-of-the-season.png` : `pitwall-${s.year}-r${ri + 1}-driver-of-the-day.png` };
  modal(`<div class="modal-h"><h2>${esc(title)}</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div>
    <div class="modal-b"><img src="${url}" alt="${esc(title)}" style="width:100%;max-width:540px;display:block;margin:0 auto;border-radius:6px"></div>
    <div class="modal-f"><span class="muted" style="font-size:12px;margin-right:auto">1080 × 1350 PNG, sized for social posts.</span><button class="btn ghost" data-act="modal-close">Close</button><button class="btn primary" data-act="card-save">Save image</button></div>`, 'wide');
}

function renderTap(s, sd) {
  const taken = ui.tap.order;
  return `<div class="panel-b" style="border-bottom:1px solid var(--line);display:grid;gap:12px;background:var(--panel-2)">
    <div class="row" style="justify-content:space-between"><span>Tap drivers in finishing order. <span class="muted">${taken.length} of ${sd.results.length} placed. Untapped drivers keep their current order behind them.</span></span>
    <div class="row"><button class="btn sm ghost" data-act="tap-undo">Undo</button><button class="btn sm ghost" data-act="tap-cancel">Cancel</button><button class="btn sm primary" data-act="tap-apply">Apply order</button></div></div>
    <div class="tap-grid">${sd.results.map(x => {
      const p = taken.indexOf(x.d);
      return `<button class="tap ${p >= 0 ? 'taken' : ''}" data-act="tap-pick" data-d="${x.d}" ${p >= 0 ? 'disabled' : ''}><span class="chip" style="--c:${teamColor(s, x.d)}"></span><span class="p">${p >= 0 ? p + 1 : ''}</span><span>${esc(dAbbr(s, x.d))}</span><span class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(dName(s, x.d).split(' ').slice(-1)[0])}</span></button>`;
    }).join('')}</div>
  </div>`;
}

/* ------------------------------------------------------------- standings */
/** The tabs along the top of Standings (the title forecast is one of them). */
const standingsTabs = (tab) => `<div class="seg">${[['drivers', 'Drivers'], ['constructors', 'Constructors'], ['progress', 'Progress'], ['grid', 'Results grid'], ['forecast', 'Title forecast']].map(([id, l]) => `<button data-act="standings-tab" data-tab="${id}" class="${tab === id ? 'on' : ''}">${l}</button>`).join('')}</div>`;
/** The top three as podium cards (second, first, third), as in the results graphics: the Simple standings. */
function standingsPodium(c, s, rows, team) {
  if (rows.length < 3) return '';
  const champ = !!titleDecision(s, team ? 'team' : 'driver');
  const card = (x, n) => {
    const tm = team ? x.team : teamOf(s, x.id); const col = tm?.color || '#5E6A82'; const ink = contrastInk(col);
    // headshots only (the full-body pictures are for the story graphics); a team shows both its drivers, the logo over them
    // a team stands both drivers in full body, the better-placed one in front (headshots when there are no full bodies)
    const st2 = team ? seasonStatsCache(s) : null; const two = team ? (tm.drivers || []).filter(Boolean).slice(0, 2).sort((p, q) => (st2[q]?.pts || 0) - (st2[p]?.pts || 0)) : [];
    const bodies = two.map(d => bodyFor(c, d, s)).filter(b => b && b.fallback !== 'default').map(b => b.url); // the generic default driver would make every team look alike
    const pair = team ? (bodies.length ? bodies.map(u => `<img src="${esc(u)}" alt="">`).join('') : two.map(d => headOf(c, d, s) ? `<img src="${esc(headOf(c, d, s))}" alt="">` : '').join('')) : '';
    const pairCls = bodies.length ? 'pod-pair body' : 'pod-pair';
    const pic = team ? `${pair ? `<span class="${pairCls}">${pair}</span>` : ''}${teamLogoUrl(c, tm.id, s.year) ? `<img class="pod-logo" src="${esc(teamLogoUrl(c, tm.id, s.year))}" alt="">` : ''}` : portrait(c, x.id, s, { x: 0.7, cls: 'pod-photo' });
    const nm = team ? tm.name : lastName(dName(s, x.id));
    // the champion, once the title is settled, gets gold points as in the graphics
    return `<button class="pod-card p${n} ${n === 1 && champ ? 'champ' : ''}" style="--c:${col};--i:${ink}" data-act="${team ? 'open-team' : 'open-driver'}" data-id="${team ? tm.id : x.id}"><span class="pod-n">${n}</span>${pic}<span class="pod-name fit">${esc(nm)}</span><span class="pod-pts"><b>${fmtPts(x.pts)}</b><small>PTS</small></span></button>`;
  };
  return `<div class="podium">${card(rows[1], 2)}${card(rows[0], 1)}${card(rows[2], 3)}</div>`;
}
/** Positions four and down as the standings graphic draws them: team-colour bars, red points, the places moved. */
function standingsBars(c, s, rows, team, prev) {
  // the champion, once the title is won, gets the points box in gold as in the graphics
  const ch = (() => { try { const k = decidedChamps(s, roundsDone(s), driverStandings(s), constructorStandings(s)); return team ? k.champT : k.champ; } catch { return null; } })();
  return `<ol class="sgx">${rows.map(x => {
    const tm = team ? x.team : teamOf(s, x.id); const col = tm?.color || '#5E6A82';
    const id = team ? tm.id : x.id; const me = team ? id === s.playerTeamId : id === PLAYER;
    const was = prev ? prev.findIndex(p => (team ? p.team.id : p.id) === id) + 1 : 0; const mv = was ? was - x.pos : 0;
    const ph = !team && headOf(c, id, s);
    return `<li class="${me ? 'me' : ''}${ch && id === ch ? ' champ' : ''}" style="--c:${col};--i:${contrastInk(col)}" data-act="${team ? 'open-team' : 'open-driver'}" data-id="${id}">
      <span class="sgx-pos">${x.pos}</span><span class="sgx-bar"><span class="sgx-logo">${teamLogo(c, tm, 28)}</span>${ph ? `<img class="sgx-ph" src="${esc(ph)}" alt="">` : ''}<b>${esc(team ? tm.name : lastName(dName(s, id)))}</b></span>
      <span class="sgx-pts">${fmtPts(x.pts)}</span>${team ? '' : `<span class="sgx-mv ${mv > 0 ? 'up' : mv < 0 ? 'down' : ''}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + -mv : '–'}</span>`}</li>`;
  }).join('')}</ol>`;
}
/**
 * A table in the live championship's look (Live Race): dark, heavy type, a team-colour chip per row. cols: [{ h, w, num }]
 * (w a CSS grid width); rows: [{ cells, me, act, id, attrs }] (attrs: more attributes for the row). side: HTML for a verdict box beside it (the forecast's).
 */
function tvBoard(title, cols, rows, side = '') {
  const tpl = cols.map(c => c.w || 'minmax(0, 1fr)').join(' ');
  const line = (cells, extra = '') => cells.map((v, k) => `<span class="${cols[k].num ? 'n' : ''}">${v}</span>`).join('');
  return `<div class="tvb ${side ? 'has-side' : ''}"><div class="tvb-main"><span class="cb-ttl">${esc(title)}</span><div class="tvb-scroll"><div class="tvb-in" style="--tpl:${tpl}">
    <div class="tvb-h">${line(cols.map(c => c.h))}</div>
    ${rows.map(r => `<div class="tvb-r ${r.me ? 'me' : ''} ${r.cls || ''}" ${r.act ? `data-act="${r.act}" data-id="${esc(r.id)}"` : ''} ${r.attrs || ''}>${line(r.cells)}</div>`).join('')}
  </div></div></div>${side}</div>`;
}
/** The team's logo beside a name on a board (its badge when no logo is uploaded). */
const tvLogo = (c, tm) => tm ? `<span class="tvb-logo">${teamLogo(c, tm, 22)}</span>` : '';
/**
 * Rows in the practice classification's look (the story graphic): team-colour bar with logo and photo, the name and a
 * line under it, a progress bar inside, the figure in red. Each opens the driver's or team's profile.
 * rows: [{ id, team (the team, for a team row), name, sub, val, pct, me }]
 */
function practiceRows(c, s, rows) {
  return `<ol class="sgx prx">${rows.map((o, k) => {
    const tm = o.team || teamOf(s, o.id); const col = tm?.color || '#5E6A82'; const ph = !o.team && headOf(c, o.id, s);
    return `<li class="${o.me ? 'me' : ''}" style="--c:${col};--i:${contrastInk(col)}" data-act="${o.team ? 'open-team' : 'open-driver'}" data-id="${o.team ? tm.id : o.id}">
      <span class="sgx-pos">${o.pos ?? k + 1}</span><span class="sgx-bar"><span class="sgx-logo">${tm ? teamLogo(c, tm, 26) : ''}</span>${ph ? `<img class="sgx-ph" src="${esc(ph)}" alt="">` : ''}<span class="prx-who"><b>${esc(o.name)}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.pct != null ? `<span class="prx-bar"><i style="width:${Math.max(2, Math.min(100, o.pct))}%"></i></span>` : ''}</span>
      <span class="sgx-pts prx-val">${o.val}</span></li>`;
  }).join('')}</ol>`;
}
function renderStandings() {
  if (ui.standingsTab === 'forecast') return renderForecast();
  const c = career(); const s = curSeason();
  const stats = seasonStats(s);
  const ds = driverStandings(s, stats);
  const cs = constructorStandings(s, stats);
  const rounds = activeRounds(s);
  const tab = ui.standingsTab;
  let body = '';
  const simple = ui.standingsDetail !== 'detailed'; // Simple unless you pick Detailed
  const prevStats = roundsDone(s) > 1 ? seasonStats(s, roundsDone(s) - 1) : null;
  if (simple && tab === 'drivers') {
    body = standingsBars(c, s, ds.slice(3), false, prevStats && driverStandings(s, prevStats));
  } else if (simple && tab === 'constructors') {
    body = standingsBars(c, s, cs.slice(3), true, null);
  } else if (tab === 'drivers') {
    body = tvBoard(`Drivers’ championship · after round ${roundsDone(s)}`, [{ h: '', w: '30px' }, { h: '', w: '26px' }, { h: 'Driver', w: 'minmax(130px, 1.4fr)' }, { h: 'Team', w: 'minmax(110px, 1fr)' }, ...['Wins', 'Podiums', 'Poles', 'FL', 'DNF', 'Avg Q', 'Avg finish'].map(h => ({ h, w: '64px', num: true })), { h: 'Pts', w: '64px', num: true }],
      ds.map(x => ({ me: x.id === PLAYER, act: 'open-driver', id: x.id, cells: [x.pos, tvLogo(c, teamOf(s, x.id)), `<b>${esc(dName(s, x.id).toUpperCase())}</b>`, `<small>${esc(teamOf(s, x.id)?.name || '')}</small>`, x.wins, x.podiums, x.poles, x.fls ? `<span class="fl">${x.fls}</span>` : 0, x.dnfs, fmtAvg(avg(x.qPos)), fmtAvg(avg(x.finPos)), `<b>${x.pts}</b>`] })));
  } else if (tab === 'constructors') {
    const max = cs[0]?.pts || 1;
    body = tvBoard(`Constructors’ championship · after round ${roundsDone(s)}`, [{ h: '', w: '30px' }, { h: '', w: '26px' }, { h: 'Team', w: 'minmax(130px, 1.4fr)' }, { h: 'Drivers', w: 'minmax(90px, 1fr)' }, { h: 'Wins', w: '64px', num: true }, { h: 'Podiums', w: '64px', num: true }, { h: '', w: 'minmax(80px, 1fr)' }, { h: 'Pts', w: '64px', num: true }],
      cs.map(x => ({ me: x.team.id === s.playerTeamId, act: 'open-team', id: x.team.id, cells: [x.pos, tvLogo(c, x.team), `<b>${esc(x.team.name.toUpperCase())}</b>`, `<small>${x.team.drivers.filter(Boolean).map(d => esc(dAbbr(s, d))).join(' · ')}</small>`, x.wins, x.podiums, `<span class="tvb-bar"><i style="--c:${x.team.color};width:${x.pts / max * 100}%"></i></span>`, `<b>${x.pts}</b>`] })));
  } else if (tab === 'progress') {
    const dp = progression(s, 'driver'); const tp = progression(s, 'team');
    body = !dp.n ? '<div class="empty">Log a race to see how the championship develops.</div>' : `<div class="panel-b stack">
      <div><h3>Drivers’ points</h3><p class="muted" style="font-size:12px;margin:2px 0 6px">Top eight plus you. Second driver of a team is dashed.</p>${lineChart(driverSeries(s, dp, 'pts'), dp.labels, { names: dp.names, flags: dp.flags })}</div>
      <div><h3>Drivers’ championship position</h3>${lineChart(driverSeries(s, dp, 'pos'), dp.labels, { invert: true, names: dp.names, flags: dp.flags })}</div>
      <div><h3>Constructors’ points</h3>${lineChart(s.teams.map(t => ({ label: D.TEAM_BIO[t.id]?.short || (t.id === MYTEAM ? c.myTeam?.short : t.name.slice(0, 3).toUpperCase()), name: t.name, color: t.color, bold: t.id === s.playerTeamId, vals: tp.by[t.id]?.pts || [] })), tp.labels, { names: tp.names, flags: tp.flags })}</div>
    </div>`;
  } else {
    body = `<table class="matrix"><thead><tr><th>Driver</th>${rounds.map((r, i) => `<th title="${esc(r.name)}">${i + 1}<br><span class="dim">${esc(r.id.toUpperCase())}</span></th>`).join('')}<th class="num">Pts</th></tr></thead><tbody>
      ${ds.map(x => `<tr class="${x.id === PLAYER ? 'me' : ''}"><td>${drvCell(s, x.id)}</td>${rounds.map(r => {
        const br = stats[x.id].byRound[r.id] || {};
        const v = br.r;
        if (v == null) return '<td><span class="cell nopts">·</span></td>';
        const cls = typeof v !== 'number' ? 'dnf' : v === 1 ? 'p1' : v === 2 ? 'p2' : v === 3 ? 'p3' : v <= 10 ? 'pts' : 'nopts';
        return `<td><span class="cell ${cls} ${br.fl ? 'flb' : ''}" title="${esc(r.name)}${br.s != null ? ' · Sprint ' + br.s : ''}${br.q ? ' · Quali P' + br.q : ''}">${typeof v === 'number' ? v : v === 'DNS' ? 'NS' : v === 'DSQ' ? 'DQ' : 'R'}</span></td>`;
      }).join('')}<td class="num"><b>${x.pts}</b></td></tr>`).join('')}
    </tbody></table>
    <div class="row muted" style="padding:12px 16px;font-size:12px;gap:16px"><span><span class="cell p1">1</span> Win</span><span><span class="cell pts">7</span> Points</span><span><span class="cell dnf">R</span> Retired</span><span><span class="cell flb nopts">12</span> Fastest lap</span></div>`;
  }
  return `<div class="page">
    <div class="page-head"><div><h1>${s.year} Standings</h1><div class="sub">After ${roundsDone(s)} of ${rounds.length} rounds</div></div>
    <div class="row">${seasonPicker(c, s.index)}${tab === 'drivers' || tab === 'constructors' ? `<div class="seg">${[['simple', 'Simple'], ['detailed', 'Detailed']].map(([v, l]) => `<button data-act="standings-detail" data-v="${v}" class="${(ui.standingsDetail || 'simple') === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}${standingsTabs(tab)}</div></div>
    ${simple && tab === 'drivers' ? standingsPodium(c, s, ds, false) : simple && tab === 'constructors' ? standingsPodium(c, s, cs, true) : ''}
    ${(tab === 'drivers' || tab === 'constructors') ? body : `<div class="panel"><div class="panel-b tight table-wrap">${body}</div></div>`}
  </div>`;
}
