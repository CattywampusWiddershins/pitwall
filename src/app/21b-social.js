/* Pitwall — Stories as a social platform (7.7): the season's stories as posts, from F1's account (results, records,
   previews) and the outlets (interviews, contact, rivalries, rumours), with drivers and teams posting their wins, fans
   replying and posting their own takes, follower counts that rise and fall with how a driver races, your own posts,
   replies and bio, and animated videos made from the results. Part of the renderer, split into files that load in
   order (see index.html). */
'use strict';

/* ------------------------------------------------------------ the platform */
/** Your platform: its name, logo, colour and font (Settings → Social platform). */
const SOC_DEFAULT = { name: 'boxbox', logo: null, color: '#FF2D55', font: '' };
const socCfg = () => ({ ...SOC_DEFAULT, ...(state.social || {}) });
/** Your account on it, per career: bio, handle, your posts, replies and likes. */
function socMe(c) {
  const m = (c.social ||= {}); m.posts ||= []; m.comments ||= {}; m.likes ||= {};
  if (!m.handle) m.handle = `${c.profile.first}${c.profile.last}${c.profile.number || ''}`.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return m;
}
const socHandle = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
const socNum = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n));
const socPick = (rnd, a) => a[Math.floor(rnd() * a.length)];

/* ---------------------------------------------------- popularity, followers */
// How big a driver's following is to begin with: champions and race winners first, a few names bigger than their
// record (0–100). Followers come from it, then rise and fall race by race.
const SOC_STAR = { HAM: 100, VER: 92, LEC: 90, NOR: 88, ALO: 80, RIC: 74, RUS: 70, PIA: 66, SAI: 64, ANT: 62, PER: 62, GAS: 50, BOT: 52, VET: 85, RAI: 70, BUT: 60, MAS: 50 };
function socStar(c, id) {
  if (SOC_STAR[id]) return SOC_STAR[id];
  const b = D.DRIVER_BIO[id]; if (!b) return 26;
  return Math.max(24, Math.min(85, 26 + (b.titles?.length || 0) * 12 + Math.min(24, (b.wins || 0) * 0.8) + Math.min(10, (b.podiums || 0) * 0.15)));
}
const _socF = { c: null, key: '', v: null };
/**
 * Followers race by race for every driver in the career's own seasons: a following grows with points, wins, podiums,
 * poles, places gained and Driver of the Day, and shrinks with retirements and with contact: hit a popular driver and
 * their fans unfollow you (more for causing it than being hit). { at(id, s, i): followers after round i of season s,
 * gain(id, s, i): the change that round }.
 */
function socFollowers(c) {
  const key = socGenKey(c);
  if (_socF.key === key && _socF.c === c) return _socF.v;
  const F = {}; const hist = {}; // F[id]: current followers; hist[s.index][i][id]
  const base = (id) => { const p = id === PLAYER ? (PLAYER === PLAYER_ID ? 30 : socStar(c, id)) : socStar(c, id); return Math.round(p * p * 900 + p * 22000); };
  for (const s of c.seasons) {
    hist[s.index] = [];
    if (isHist(s)) continue;
    const rounds = activeRounds(s); const done = roundsDone(s);
    const clashes = socClashes(c, s);
    let prev = seasonStats(s, 0);
    for (let i = 0; i < done; i++) {
      const cur = seasonStats(s, i + 1); const r = rounds[i];
      const dd = (() => { try { const V = dotdVotes(s, i) || {}; return Object.keys(V).sort((a, b) => V[b] - V[a])[0] || null; } catch { return null; } })();
      for (const id of gridIds(s)) {
        if (F[id] == null) F[id] = base(id);
        const a = cur[id], b = prev[id]; if (!a) continue;
        const pts = a.pts - (b?.pts || 0), br = a.byRound[r.id] || {};
        let g = 0.002 + pts * 0.0009;
        if (br.r === 1) g += 0.012; else if (typeof br.r === 'number' && br.r <= 3) g += 0.004;
        if (br.q === 1) g += 0.003; if (typeof br.q === 'number' && typeof br.r === 'number' && br.q > br.r) g += (br.q - br.r) * 0.0015;
        if (dd === id) g += 0.01; if (br.r != null && typeof br.r !== 'number') g -= 0.002;
        for (const k of clashes.filter(k => k.i === i && (k.a === id || k.b === id))) { const other = k.a === id ? k.b : k.a; const op = Math.sqrt((F[other] || base(other)) / 900); g -= (op / 100) * (k.a === id ? 0.016 : 0.004); }
        F[id] = Math.max(2000, Math.round(F[id] * (1 + g)));
      }
      hist[s.index][i] = { ...F };
      prev = cur;
    }
  }
  const at = (id, s, i) => { const h = hist[s.index]; for (let k = Math.min(i, (h?.length || 0) - 1); k >= 0; k--) if (h[k]?.[id] != null) return h[k][id]; for (let j = s.index - 1; j >= 0; j--) { const hh = hist[j]; if (hh?.length) { const v = hh[hh.length - 1][id]; if (v != null) return v; } } return base(id); };
  const v = { at, gain: (id, s, i) => at(id, s, i) - (i > 0 ? at(id, s, i - 1) : at(id, s, -1)), now: (id) => F[id] ?? base(id), base };
  _socF.c = c; _socF.key = key; _socF.v = v; return v;
}
// Every save counts as an edit: what's worked out from the results (the stories, the followers) is kept until the next one.
let socDataGen = 0;
{ const save0 = store.save.bind(store); store.save = (...a) => { socDataGen++; return save0(...a); }; }
// (a career loaded again, from the phone or a backup, is a new object, so it gets a new number too)
const _socObj = new WeakMap(); let _socObjN = 0;
const socObjId = (c) => { if (!c) return 0; if (!_socObj.has(c)) _socObj.set(c, ++_socObjN); return _socObj.get(c); };
const socGenKey = (c) => socObjId(c) + ':' + socDataGen + ':' + c?.seasons.length + ':' + (c?.seasons.map(s => roundsDone(s)).join(',') || '');
/** A season's stories, built once until the next edit (the feed, the followers and the fans all read them). */
const _socSt = new Map();
function socStories(c, s) { const k = s.index + ':' + socGenKey(c); if (!_socSt.has(k)) { if (_socSt.size > 8) _socSt.clear(); _socSt.set(k, buildStories(c, s)); } return _socSt.get(k); }
const _socCl = new Map();
/** Contact between drivers in a season, from the stories: { i, a (at fault, where there is one), b }. */
function socClashes(c, s) {
  const k = s.index + ':' + socGenKey(c); if (_socCl.has(k)) return _socCl.get(k);
  const out = []; if (_socCl.size > 8) _socCl.clear(); _socCl.set(k, out);
  try { for (const x of socStories(c, s)) { if (x.kind === 'incident' && x.replay?.ds?.length === 2) out.push({ i: x.i, a: x.replay.ds[0], b: x.replay.ds[1], noFault: x.noFault, kicker: x.kicker }); else if (x.feud) out.push({ i: x.i, a: x.feud.a, b: x.feud.b, feud: true }); } } catch { /* none */ }
  return out;
}
/** A team's followers: its history, then its season. */
function socTeamFollowers(c, s, tid) {
  const b = D.TEAM_BIO[teamRoot(tid)] || D.TEAM_BIO[tid] || {};
  const p = Math.min(100, 30 + (b.conTitles?.length || 0) * 4 + Math.min(30, (b.wins || 0) * 0.12));
  const row = constructorStandings(s).find(x => x.team.id === tid);
  return Math.round(p * p * 1400 + (row?.pts || 0) * 900 + (row?.wins || 0) * 40000);
}

/* ------------------------------------------------------------------ fans */
// Fans are made up per reply from a seed, so the same post always has the same people saying the same things, and no
// two read alike: a name from many countries, a handle built from F1 slang, their allegiance, a way of writing.
const SF_FIRST = ['Giulia', 'Marco', 'Sophie', 'Lars', 'Mateo', 'Aisha', 'Kenji', 'Priya', 'Tom', 'Chloé', 'Diego', 'Freya', 'Omar', 'Yuki', 'Jonas', 'Ines', 'Rafa', 'Emily', 'Luca', 'Noor', 'Sven', 'Ana', 'Dev', 'Hannah', 'Kai', 'Lucía', 'Max', 'Zara', 'Thabo', 'Mia', 'Pedro', 'Elif', 'Callum', 'Femke', 'Hiro', 'Leila', 'Nico', 'Olivia', 'Raj', 'Saskia', 'Tariq', 'Vera', 'Wes', 'Xavi', 'Yara', 'Zoe', 'Bram', 'Carla', 'Dani', 'Eitan', 'Finn', 'Gabi', 'Hugo', 'Isla', 'Jake', 'Kasia', 'Leo', 'Maya', 'Nils', 'Oskar', 'Pia', 'Quinn', 'Rosa', 'Sami', 'Tess', 'Ugo', 'Vic', 'Will', 'Ximena', 'Yusuf', 'Ziggy', 'Bea', 'Cian', 'Dora', 'Emre', 'Fleur', 'Gus', 'Hana', 'Ivo', 'Jess', 'Kofi', 'Liv', 'Mo', 'Nadia', 'Ollie', 'Paz', 'Ronan', 'Sun', 'Teo', 'Uma', 'Vik', 'Wren'];
const SF_WORDS = ['apex', 'slipstream', 'dirtyair', 'kerbs', 'hairpin', 'chicane', 'drs', 'undercut', 'overcut', 'pitwall', 'gravel', 'purplesector', 'lightsout', 'quali', 'mediums', 'softs', 'inters', 'boxbox', 'paddock', 'grid', 'tifoso', 'parcferme', 'redflag', 'vsc', 'safetycar', 'flatout', 'lockup', 'deg', 'stint', 'sendit', 'divebomb', 'outlap', 'sector3', 'cooldownroom', 'fastestlap', 'formationlap', 'blueflags', 'trackliits', 'eau_rouge', 'maggotts', 'turn1', 'monza', 'suzuka', 'spa'];
const SF_FLAIR = ['', '', '', ' 🏎️', ' 🏁', ' 🦁', ' 🧡', ' ❤️', ' 💙', ' 💚', ' 🐐', ' 🏆', ' 🔥', ' 😎', ' 🍝', ' 🧃', ' 🎮', ' 🌍', ' 🐢', ' 🦊', ' 🐝', ' 🌈', ' ⚡', ' 🛞', ' 🌶️', ' ☕', ' 🎧', ' 📸', ' ✨'];
const SF_COLS = ['#b91c1c', '#ea580c', '#d97706', '#65a30d', '#16a34a', '#0d9488', '#0891b2', '#2563eb', '#4f46e5', '#7c3aed', '#c026d3', '#db2777', '#475569', '#78716c'];
/** A fan, from a seed: who they support (a driver or team id, or nobody), name, handle, picture colour, writing style. */
function socFan(seed, c, s, team = null, driver = null) {
  const rnd = seeded('fan' + seed);
  const first = socPick(rnd, SF_FIRST); const w = socPick(rnd, SF_WORDS); const n = Math.floor(rnd() * 99) + 1;
  const sup = driver ? lastName(gName(s, driver)).toLowerCase() : team ? (D.TEAM_BIO[team]?.short || team).toLowerCase() : '';
  const handle = socPick(rnd, [`${first.toLowerCase()}_${w}`, `${w}${n}`, `${first.toLowerCase()}${n}`, sup ? `${sup}_${w}` : `${w}_${first.toLowerCase()}`, sup ? `${sup}fan${n}` : `f1_${first.toLowerCase()}`, `${w}.${socPick(rnd, ['enjoyer', 'hunter', 'merchant', 'connoisseur', 'truther'])}`, `${first.toLowerCase()}watchesf1`, sup ? `team${sup}` : `${w}army`, `the${w}`, `${first.toLowerCase()}.${w}`, `${w}_${1990 + Math.floor(rnd() * 18)}`, `its${first.toLowerCase()}again`, `${first.toLowerCase()}_on_${socPick(rnd, ['track', 'the_grid', 'the_pitwall', 'softs', 'mediums', 'sundays'])}`, sup ? `${sup}${socPick(rnd, ['szn', 'era', 'stan', 'army', 'nation'])}` : `f1${socPick(rnd, ['szn', 'brain', 'addict', 'insider'])}`, rnd() < 0.15 ? `not${first.toLowerCase()}` : `${first.toLowerCase()}${w.slice(0, 4)}`]).replace(/[^a-z0-9_.]/g, '');
  const name = socPick(rnd, [first, `${first} ${String.fromCharCode(65 + Math.floor(rnd() * 26))}.`, `${first}${socPick(rnd, SF_FLAIR)}`, sup ? `${first} | ${sup[0].toUpperCase() + sup.slice(1)} fan` : first, handle.replace(/[_.]/g, ' '), `${first} 🏁`]);
  const style = { lower: rnd() < 0.3, caps: rnd() < 0.05, emoji: rnd() < 0.45, aside: rnd() < 0.25, nopunct: rnd() < 0.35, slang: rnd() < 0.1 }; // about one fan in ten writes in slang
  return { handle, name, col: socPick(rnd, SF_COLS), init: first.slice(0, 2).toUpperCase(), style, rnd, driver, team };
}
const SF_EMO = { joy: ['🔥', '🏆', '👏', '🙌', '💪', '🏁', '😍', '🎉'], sad: ['😔', '😩', '😞', '💔', '😢', '🙈'], mad: ['😤', '🙄', '😠', '🤦', '😒'], fun: ['😂', '👀', '🍿', '😬', '🤔', '😅', '🙃'], kind: ['❤️', '🙏', '💪', '👊', '🤝'] };
// plain asides, no slang: how people talk about a race with their mates
const SF_ASIDE = ['honestly', 'to be fair', 'for me', 'in my opinion', 'I have to say', 'I think', 'let\'s be honest', 'if you ask me', 'personally', 'mark my words'];
// the few fans who write in slang
const SF_SLANG = ['ngl', 'fr', 'lowkey', 'tbh', 'genuinely', 'no cap', 'imo', 'deadass'];
/** A fan's words in their own way of writing: lower case or shouting, an aside or slang, emoji, no full stop. */
function socVoice(f, text, mood = 'fun') {
  const r = f.rnd; let t = text; const plain = t;
  // an aside only sits with an opinion, not with a cheer, a question or a thank-you, or a line that has one already
  const take = !/[!?]|^[“"]|^(thank|congrat|hope |good luck|go |come on|can’t|chin|head|keep|i |i’|we |next|let’s|happy|get |still |counting|cannot|already|who |great to|.{1,24} fan here)|mark my words|for me|i think/i.test(t);
  if (take && f.style.slang && r() < 0.7) { const w = socPick(r, SF_SLANG); t = r() < 0.5 ? `${w} ${t[0].toLowerCase() + t.slice(1)}` : `${t.replace(/[.!?]$/, '')} ${w}`; }
  else if (take && f.style.aside && r() < 0.5) { const a = socPick(r, SF_ASIDE); t = r() < 0.6 ? `${a[0].toUpperCase() + a.slice(1)}, ${t[0].toLowerCase() + t.slice(1)}` : `${t.replace(/[.!?]$/, '')}, ${a}.`; }
  if (f.style.nopunct) t = t.replace(/[.]$/, '');
  if (f.style.lower) t = t.toLowerCase(); else if (f.style.caps && t === plain && t.length < 60) t = t.toUpperCase(); // shouting: short, plain lines only
  if (f.style.emoji) { const e = SF_EMO[mood] || SF_EMO.fun; const k = r() < 0.75 ? 1 : 2; t += ' ' + Array.from({ length: k }, () => socPick(r, e)).join(''); }
  return t;
}
/** A fan's line for a moment (its kind in SF_LINES, or a list of lines), with the names filled in; null when no line fits. */
function socLine(f, kind, vars, mood, used = null) {
  const r = f.rnd; const list = Array.isArray(kind); const has = (t) => !/\{(\w)\}/.test(t) || [...t.matchAll(/\{(\w)\}/g)].every(m => vars[m[1]]); // (a line about someone needs to know who)
  let b = (list ? kind : f.style.slang && SF_SLANG_LINES[kind] && r() < 0.5 ? SF_SLANG_LINES[kind] : SF_LINES[kind] || SF_LINES.general).filter(has);
  if (used) { const left = b.filter(t => !used.has(t)); if (!left.length) return null; b = left; } // no line twice under one post, and under a post about something, never one about nothing
  if (!b.length) b = SF_LINES.general;
  const fill = (t) => t.replace(/\{(\w)\}/g, (m, k) => vars[k] || '');
  const base = socPick(r, b); if (used) used.add(base); let t = fill(base);
  if (!list && /^(winFor|pole|record)$/.test(kind) && r() < 0.15) { const t2 = socPick(r, SF_LINES.joinB); if (!used?.has(t2)) { used?.add(t2); t = `${t.replace(/[.!]$/, '')}, ${socPick(r, SF_LINES.joinA)} ${t2}`; } }
  return socVoice(f, t[0].toUpperCase() + t.slice(1), mood);
}
/** Is round i a home race for this driver? (only yours is known) */
function socHome(c, s, i, d) {
  if (d !== PLAYER || i == null || i < 0) return false; const r = activeRounds(s)[i]; if (!r) return false;
  try { const cc = natCode(c.profile.nationality); return !!cc && cc === window.F1ASSETS.country[D.TRACKS[trackOf(r)]?.country]; } catch { return false; }
}
/** Who won round i, and who was second. */
const socTopTwo = (s, i) => { const r = activeRounds(s)[i]; const R = s.weekends[r?.id]?.sessions?.R; return R?.done ? R.results.slice(0, 2).map(x => x.d) : []; };
/** The championship after round i, for what people say about it: { kind, d (the leader), o (second) }. */
function socTitleMood(s, i) {
  const ds = driverStandings(s, seasonStats(s, i + 1)); const [a, b] = ds; if (!a || !b) return { kind: 'general', d: null, o: null };
  let done = false; try { done = !!titleMath(s, 'driver', i + 1).decided; } catch { /* not known */ }
  const gap = a.pts - b.pts; const left = activeRounds(s).length - i - 1;
  return { kind: done ? 'standingsDone' : gap <= 12 && i >= 2 ? 'standingsClose' : gap > 25 + left * 6 ? 'standingsBig' : 'standings', d: a.id, o: b.id };
}

/* -------------------------------------------------------------- accounts */
/** Who posts: F1, an outlet, a driver, a team, a fan, or you. { kind, id, name, handle, tick, avatar(size), followers }. */
function socAcct(c, s, kind, id) {
  const F = socFollowers(c); const i = roundsDone(s) - 1;
  if (kind === 'f1') return { kind, id: 'f1', name: 'F1', handle: 'F1', tick: 'gold', followers: 48.6e6, av: (z) => `<span class="sp-av sq f1" style="width:${z}px;height:${z}px">${gfxLogoUrl() ? `<img src="${esc(gfxLogoUrl())}" alt="">` : 'F1'}</span>` };
  if (kind === 'outlet') { const h = socHandle(id); const r = seeded('out' + id); const col = socPick(r, ['#1f6feb', '#d97706', '#2563eb', '#059669', '#7c3aed', '#db2777', '#0891b2', '#b45309']);
    return { kind, id, name: id, handle: h.replace(/^the/, ''), tick: 'blue', followers: 600e3 + r() * 2.4e6, av: (z) => `<span class="sp-av sq" style="width:${z}px;height:${z}px;background:${col}">${esc(id.replace(/^The /, '').split(' ').map(w => w[0]).join('').slice(0, 2))}</span>` }; }
  if (kind === 'team') { const t = s.teams.find(x => x.id === id) || teamMeta(c, id); const lg = teamLogoUrl(c, id, s?.year) || teamLogoUrl(c, teamRoot(id));
    return { kind, id, name: t?.name || id, handle: socHandle(t?.name || id), tick: 'blue', followers: socTeamFollowers(c, s, id), av: (z) => `<span class="sp-av sq" style="width:${z}px;height:${z}px;background:${mixHex(t?.color || '#333', '#000000', 0.45)}">${lg ? `<img src="${esc(lg)}" alt="" style="object-fit:contain;padding:18%">` : esc((t?.name || '?')[0])}</span>` }; }
  if (kind === 'me' || (kind === 'driver' && id === PLAYER)) {
    const me = socMe(c); const nm = PLAYER === PLAYER_ID ? `${c.profile.first} ${c.profile.last}` : gName(s, PLAYER);
    return { kind: 'driver', id: PLAYER, me: true, name: nm, handle: me.handle, tick: 'grey', followers: F.at(PLAYER, s, i), av: (z, ri) => socFace(c, wearing(s, ri), PLAYER, z) };
  }
  if (kind === 'driver') { const nm = gName(s, id) || anyName(id); const num = s.drivers[id]?.number;
    return { kind, id, name: nm, handle: socHandle(nm) + (num ?? ''), tick: 'grey', followers: F.at(id, s, i), av: (z, ri) => socFace(c, wearing(s, ri), id, z) }; }
  return null;
}
function socFace(c, s, id, z) { const u = headOf(c, id, s); const col = teamOf(s, id)?.color || '#444'; return u ? `<img class="sp-av" src="${esc(u)}" alt="" style="width:${z}px;height:${z}px;background:${col}">` : `<span class="sp-av" style="width:${z}px;height:${z}px;background:${col}">${esc(initials(gName(s, id)))}</span>`; }
const socTick = (t) => t ? `<span class="sp-tick ${t}" title="${t === 'gold' ? 'Official' : t === 'grey' ? 'Driver' : 'Verified'}">✓</span>` : '';

/* ------------------------------------------------------------------ posts */
// Which account posts which story: results, records and previews are F1's; interviews, contact, rivalries and rumours
// the outlets'.
const SOC_F1 = new Set(['practice', 'quali', 'race', 'sprint', 'dotd', 'ratings', 'preview', 'friday', 'record', 'milestone', 'title', 'calendar', 'review', 'battle']);
const SOC_EMO = { practice: '⏱️', quali: '🔥', race: '🏁', sprint: '⚡', dotd: '🗳️', ratings: '⭐', preview: '📍', friday: '📊', record: '📚', milestone: '🎉', title: '🏆', calendar: '🗓️', review: '📖', battle: '⚔️', interview: '🎙️', pen: '🎤', rivalry: '😤', incident: '💥', rumour: '👀', transfer: '✍️' };
/** The tag for a round: #CanadianGP. */
const socTag = (r) => r ? '#' + (gpAdj(r) || r.name).replace(/[^A-Za-z]/g, '') + 'GP' : '#F1';
/** The season's posts, newest first: one for each story, plus the drivers' and teams' own, fans' takes, and yours. */
function socPosts(c, s) {
  const stories = socStories(c, s); const out = []; const rounds = activeRounds(s);
  const F = socFollowers(c);
  const ctx = socRaceCtx(c, s);
  for (const x of stories) {
    const live = socLive(c, s, x, ctx); // contact and battles are called as they happen, on the race's timeline; the story itself (it knows how it ended) comes after the race
    if (live?.skip) { out.push(...live.posts); continue; }
    const f1 = SOC_F1.has(x.kind) && !x.media && !x.fanVoice;
    const acct = x.fanVoice ? socAcct(c, s, 'f1') : f1 ? socAcct(c, s, 'f1') : socAcct(c, s, 'outlet', x.outlet || 'Pit Lane Radio');
    const caps = (x.kicker || '').toUpperCase();
    const text = f1 ? `${caps} ${SOC_EMO[x.kind] || ''} ${x.headline}${x.standfirst && x.standfirst.length < 220 && x.kind !== 'race' ? '. ' + x.standfirst.replace(/\.$/, '') + '.' : '.'} ${socTag(x.r)}`.replace(/\.\./g, '.').replace(/\s+/g, ' ')
      : x.kind === 'rumour' ? `RUMOUR ${SOC_EMO.rumour} ${x.headline}` : x.quotes?.[0] && x.kind !== 'interview' ? `“${quoteClip(x.quotes[0].text, 140)}” — ${x.quotes[0].id ? gName(s, x.quotes[0].id) : 'Paddock source'} ${socTag(x.r)}` : `${SOC_EMO[x.kind] || ''} ${x.standfirst || x.headline}`.trim();
    // the title review comes after the announcement that someone is champion
    const seq = (x.seq ?? 0) + (/-retro$/.test(x.id) ? 0.25 : 0);
    const p = { id: 'st:' + x.id, seq, i: x.i, r: x.r, acct, text, story: x, card: !f1 || x.kind === 'title' || x.kind === 'review' ? { kicker: x.kicker, headline: x.headline } : null, videos: socVideosFor(c, s, x), weight: { race: 2.2, title: 4, quali: 1.2, sprint: 1, dotd: 1, practice: 0.35, interview: 0.8, pen: 0.7, rivalry: 1.4, incident: 1.6, rumour: 1.5, transfer: 1.8, record: 1.2, milestone: 0.9, preview: 0.7, friday: 0.5, ratings: 0.8, calendar: 0.6, review: 1.5, battle: 1.4 }[x.kind] || 0.7 };
    out.push(p); if (live) out.push(...live.posts);
    // the race starting: F1's lights-out post opens the race's timeline (and the sprint's)
    if ((x.kind === 'race' || x.kind === 'sprint') && x.r) for (const lp of socLatePasses(s, x.i, x.kind === 'sprint' ? 'SPR' : 'R')) {
      const k = x.kind === 'sprint' ? 'SPR' : 'R'; const sq = ctx.at(x.i, k, lp.lap); const Ln = (id) => lastName(gName(s, id));
      out.push({ id: `lp:${x.id}-${lp.lap}`, seq: sq, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), weight: 1.6, kind: 'live', pass: { a: lp.a, b: lp.b }, text: `LAP ${lp.lap} 🔥 ${Ln(lp.a).toUpperCase()} TAKES THE LEAD FROM ${Ln(lp.b).toUpperCase()}! ${ctx.laps(x.i, k) - lp.lap + 1 <= 1 ? 'On the final lap!' : `${ctx.laps(x.i, k) - lp.lap} to go.`} ${socTag(x.r)}` });
      for (let q = 0; q < 2; q++) { const f = socFan(`lp${x.id}-${lp.lap}-${q}`, c, s, null, q ? lp.b : lp.a); out.push(socFanPost(f, `lpf:${x.id}-${lp.lap}-${q}`, sq + 0.001 * (q + 1), x.i, x.r, socLine(f, q ? 'passLost' : 'pass', { d: q ? Ln(lp.b) : Ln(lp.a), o: q ? Ln(lp.a) : Ln(lp.b) }, q ? 'sad' : 'joy') + socTags(s, lp.a, lp.b), { d: q ? lp.b : lp.a, o: q ? lp.a : lp.b, kinds: [q ? 'rePassLost' : 'rePass'] })); }
    }
    if ((x.kind === 'race' || x.kind === 'sprint') && x.r) out.push({ id: 'lo:' + x.id, seq: ctx.start(x.i, x.kind === 'sprint' ? 'SPR' : 'R'), i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), text: `${x.kind === 'sprint' ? 'SPRINT' : 'IT\'S LIGHTS OUT'} 🚦 ${x.kind === 'sprint' ? `The ${gpAdj(x.r)} sprint is under way` : `And away we go in ${x.r.venue}`}! ${socTag(x.r)}`, weight: 1.3, kind: 'live' });
    if ((x.kind === 'race' || x.kind === 'sprint') && x.r) out.push(...socOutLive(c, s, x, ctx));
    // pole: the pole-sitter posts (never as you: your account posts only what you write)
    if (x.kind === 'quali' && x.subject && x.subject !== PLAYER && !/sprint/i.test(x.kicker || '')) out.push({ id: 'dp:' + x.id, seq: (x.seq ?? 0) + 0.02, i: x.i, r: x.r, acct: socAcct(c, s, 'driver', x.subject), text: socDriverPole(seeded('pole' + x.id), s, x.subject, x.r), weight: 1.2, own: 'pole' });
    // after a win: the winner (a grand slam or a hat-trick said so) and their team post; the championship with its graph
    if (x.kind === 'race' && x.subject) {
      const w = x.subject; const rnd = seeded('win' + x.id); const tm = teamOf(s, w); const feat = socWinFeat(s, x.i, w);
      if (w !== PLAYER) out.push({ id: 'dw:' + x.id, seq: (x.seq ?? 0) + 0.02, i: x.i, r: x.r, acct: socAcct(c, s, 'driver', w), text: socDriverWin(rnd, s, w, x.r, feat), weight: feat ? 2 : 1.6, own: 'win', videos: [{ type: 'winner', si: s.index, ri: x.i, id: w }] });
      const TR = socTeamDay(c, s, x.i); out.push(...TR.filter(t => t.id !== tm?.id).map((t, k) => ({ id: `tr:${x.id}-${t.id}`, seq: (x.seq ?? 0) + 0.029 - k * 0.0004, i: x.i, r: x.r, acct: socAcct(c, s, 'team', t.id), text: t.text, weight: t.weight, own: 'team', topic: t.topic }))); // every team on its own two drivers
      if (tm) out.push({ id: 'tw:' + x.id, seq: (x.seq ?? 0) + 0.03, i: x.i, r: x.r, acct: socAcct(c, s, 'team', tm.id), text: `${socTeamWin(rnd, s, w, tm, x.r, feat)}${TR.find(t => t.id === tm.id)?.mate || ''}`, weight: 1.2, own: 'team', winner: w, videos: [{ type: 'winner', si: s.index, ri: x.i, id: w }] });
      out.push({ id: 'sd:' + x.id, seq: (x.seq ?? 0) + 0.05, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), text: `CHAMPIONSHIP STANDINGS 📈 After round ${x.i + 1} of ${rounds.length}: ${socTop3(s, x.i)} ${socTag(x.r)}`, weight: 1.1, videos: [{ type: 'standings', si: s.index, ri: x.i }], kind: 'standings' });
    }
    if (x.kind === 'title') out.push(...socChampions(c, s, x));
    // the race's highlights, from its recording
    if (x.kind === 'race' && x.i === rounds.length - 2) { const sd = sdPost(c, s, x); if (sd) out.push(sd); } // (F1's title showdown video, when the final race decides it)
    if (x.kind === 'sprint' && x.r && reelKey(s, x.r, 'SPR', true)) out.push({ id: 'hl:' + x.id, seq: (x.seq ?? 0) + 0.045, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), text: `SPRINT HIGHLIGHTS 🎥 Every big moment from the ${gpTitle(x.r)} Sprint${x.subject ? `, as ${lastName(gName(s, x.subject))} takes the win` : ''} 🍿 ${socTag(x.r)}`, weight: 2, kind: 'sprint', reel: { rid: x.r.id, k: 'SPR' }, winner: x.subject || null });
    if (x.kind === 'race' && x.r && reelKey(s, x.r, 'R', true)) out.push({ id: 'hl:' + x.id, seq: (x.seq ?? 0) + 0.045, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), text: `RACE HIGHLIGHTS 🎥 Every big moment from the ${gpTitle(x.r)}${x.subject ? `, as ${lastName(gName(s, x.subject))} takes the win` : ''} 🍿 ${socTag(x.r)}`, weight: 2.4, kind: 'race', reel: { rid: x.r.id }, winner: x.subject || null });
  }
  // fans' own takes, a few a weekend
  for (let i = 0; i < roundsDone(s); i++) for (const fp of socFanPosts(c, s, i)) out.push(fp);
  // yours
  for (const [mk, m] of socMe(c).posts.entries()) { if (m.si !== s.index) continue;
    // a post about one of your moments carries its graphics and video; about a rivalry, just the words
    const about = m.about?.story ? stories.find(x => x.id === m.about.story) : null;
    // about one of your moments: right after it (and after the drivers' and teams' own posts about it), so you can post about
    // an old race; about a rivalry or nothing in particular: where it was when you posted it
    const at = about ? { seq: about.seq + 0.045 + mk * 0.00001, i: about.i } : { seq: m.seq, i: m.ri }; // (the newer of two on top)
    out.push({ id: 'me:' + m.id, seq: at.seq, i: at.i, r: rounds[at.i] || null, acct: socAcct(c, s, 'me'), text: m.text, mine: m, weight: about ? 1.6 : m.about?.rival ? 1.4 : 1, about, rival: m.about?.rival || null, videos: about ? socVideosFor(c, s, about) : [] });
  }
  out.push(...mtPosts(c, s));
  if (c.single) { const NO = new Set(['title', 'review', 'rumour', 'record', 'milestone', 'move']); const keep = out.filter(p => !/^(sd|ch|dt|ct|tt|cd):/.test(p.id) && !p.showdown && !NO.has(p.story?.kind) && !NO.has(p.about?.kind) && p.montage?.kind !== 'season' && !/BREAKING/.test(p.text || '')); for (const p of keep) if (p.videos) p.videos = p.videos.filter(v => v.type !== 'standings'); return keep.sort((a, b) => b.seq - a.seq || (b.weight - a.weight)); } /* (a single weekend has no championship: only the race and what came of it) */
  return out.sort((a, b) => b.seq - a.seq || (b.weight - a.weight));
}
/**
 * What you can post about: your moments this season, newest first (a pole, a win, a podium, a sprint, Driver of the
 * Day, a title, a record or milestone), and your rivals (the ones you started, and your archrival).
 * [{ v, label, group }]: v is 'st:<story id>' or 'rv:<driver id>'.
 */
function socAboutOptions(c, s) {
  const out = []; const L = (id) => lastName(gName(s, id));
  for (const x of socStories(c, s).filter(x => !c.single || x.kind !== 'title' && x.kind !== 'record' && x.kind !== 'milestone').slice().sort((a, b) => b.seq - a.seq)) {
    const where = x.r ? ` · ${x.r.name}` : '';
    if (x.kind === 'quali' && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: `${/sprint/i.test(x.kicker || '') ? 'Sprint pole' : 'Pole position'}${where}`, group: 'Your season' });
    else if (x.kind === 'race' && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: `Win${where}`, group: 'Your season' });
    else if (x.kind === 'race' && x.results?.some(r => r.d === PLAYER && r.pos <= 3)) out.push({ v: 'st:' + x.id, label: `Podium, P${x.results.find(r => r.d === PLAYER).pos}${where}`, group: 'Your season' });
    else if (x.kind === 'sprint' && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: `Sprint win${where}`, group: 'Your season' });
    else if (x.kind === 'dotd' && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: `Driver of the Day${where}`, group: 'Your season' });
    else if (x.kind === 'title' && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: /-retro$/.test(x.id) ? `World champion ${s.year}` : `${x.kicker}${where}`, group: 'Your season' }); // (title stories are also the lead changing hands)
    else if ((x.kind === 'record' || x.kind === 'milestone') && x.subject === PLAYER) out.push({ v: 'st:' + x.id, label: `${x.kicker}${where}`, group: 'Your season' });
  }
  const rivals = new Set((c.rivalries || []).filter(fd => fd.seasonIdx === s.index && (fd.a === PLAYER || fd.b === PLAYER)).map(fd => fd.a === PLAYER ? fd.b : fd.a));
  try { const a = archRivalOf(c, s); if (a) rivals.add(a); } catch { /* none yet */ }
  for (const id of rivals) if (s.drivers[id]) out.push({ v: 'rv:' + id, label: `Your rivalry with ${L(id)}`, group: 'Rivalries' });
  return out.slice(0, 14);
}
function socTop3(s, i) { const ds = driverStandings(s, seasonStats(s, i + 1)).slice(0, 3); return ds.map(x => `${x.pos}. ${lastName(gName(s, x.id))} ${fmtPts(x.pts)}`).join(' · ') + '.'; }
function socDriverWin(rnd, s, w, r, feat = null) {
  const gp = r ? gpTitle(r) : 'this one'; const tm = teamOf(s, w)?.name || 'the team';
  const a = feat === 'slam' ? socPick(rnd, ['GRAND SLAM', 'Pole, win, fastest lap, every lap led. GRAND SLAM', 'The full set. GRAND SLAM']) : feat === 'hat' ? socPick(rnd, ['HAT-TRICK', 'Pole, win and fastest lap', 'The hat-trick']) : socPick(rnd, ['WHAT A DAY', 'P1', 'We did it', 'Unreal', 'Get in there', 'Speechless', 'That one felt special', 'Yes yes yes', 'Back on top', 'Dreams do come true', 'Another one']);
  const b = socPick(rnd, [`Huge thanks to everyone at ${tm}, the car was a rocket today.`, `${gp} winner. I still can't believe it.`, `Thank you to all the fans who came out, you were incredible.`, `That's for everyone back at the factory.`, `The team gave me everything I needed. Proud of this one.`, `Couldn't have done it without the crew, those stops were perfect.`, `Love this place. Love this team.`, `What a race, what a feeling.`]);
  const e = socPick(rnd, ['🏆', '🏁', '🙏', '❤️', '🔥', '🥇', '💪', '']);
  return `${a} ${e} ${b}`.replace(/\s+/g, ' ');
}
function socDriverPole(rnd, s, d, r) {
  const tm = teamOf(s, d)?.name || 'the team';
  const a = socPick(rnd, ['POLE', 'P1 on the grid', 'Pole position', 'Front of the grid', 'What a lap', 'Top spot', 'Starting from the front']);
  const b = socPick(rnd, ['Everything came together on that last run.', `Great job by everyone at ${tm} today.`, 'The car felt amazing in Q3. Tomorrow is what counts.', 'Really happy with that lap. Now the hard part.', 'That one was right on the edge. Loved it.', 'Thanks for the support out there today!', 'Job half done. See you tomorrow.']);
  return `${a} ${socPick(rnd, ['⏱️', '🔥', '💪', '🙌', ''])} ${b}`.replace(/\s+/g, ' ');
}
function socTeamWin(rnd, s, w, tm, r, feat = null) {
  const ln = nameParts(gName(s, w))[0] || lastName(gName(s, w)); const gp = r ? gpTitle(r) : ''; // teams call their drivers by first name
  if (feat === 'slam') return `A GRAND SLAM FOR ${ln.toUpperCase()}! 🏆 Pole, the win, the fastest lap and every single lap led in the ${gp}.`;
  if (feat === 'hat') return `HAT-TRICK! 🎩 Pole, win and fastest lap for ${ln} in the ${gp}.`;
  return socPick(rnd, [`YESS! ${ln} wins in ${gpThe(r?.name || '')}! 🏆`, `P1 FOR ${ln.toUpperCase()}! 🏆 What a drive in the ${gp}.`, `${ln} WINS THE ${gp.toUpperCase()}! 🏁 Incredible work from everyone.`, `Race winners. 🥇 ${ln} brings it home.`, `That's a win! ${ln} is unstoppable today. 🔥`, `GET IN THERE ${ln.toUpperCase()}! 🙌 ${gp} winners.`]);
}
/** The drivers a fan's post is about, as tags: #Verstappen #Norris. */
const socTags = (s, ...ids) => [...new Set(ids.filter(Boolean))].map(d => ' #' + lastName(gName(s, d)).normalize('NFD').replace(/[^A-Za-z0-9]/g, '')).filter(t => t.length > 2).join('');
/** The lap a car stopped on (null where the game's laps aren't known), and whether contact with another car put it out. */
function socOutLap(sd, d) {
  const g = sd?.game, n = g?.finished?.[d] ?? g?.laps?.[d]?.length; if (n == null) return { lap: null, hit: false }; const tot = g.totalLaps || Infinity, lap = Math.min(tot, n + 1);
  const hit = (g.incidents || []).some(q => q.out === d || (q.a === d || q.b === d) && q.lap >= lap - 1 && (!q.dmg || q.dmg.includes(d))); return { lap, hit };
}
/** Cars that stop during the race, as it happens: F1 says so on the lap, then the team. Not where contact with another driver did it, which has posts and a story of its own. */
function socOutLive(c, s, x, ctx) {
  const k = x.kind === 'sprint' ? 'SPR' : 'R', sd = s.weekends[x.r.id]?.sessions?.[k], out = []; if (!sd?.game?.laps) return out;
  for (const row of sd.results || []) {
    if (row.st !== 'DNF') continue; const { lap, hit } = socOutLap(sd, row.d); if (lap == null || hit) continue; const d = row.d, full = gName(s, d), L = lastName(full), fn = nameParts(full)[0] || L, tm = teamAt(s, d, x.i) || teamOf(s, d), seq = ctx.at(x.i, k, lap), rnd = seeded(`out${x.id}-${d}`);
    out.push({ id: `rf:${x.id}-${d}`, seq: seq + 0.0006, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), weight: 1.2, kind: 'live', topic: { d, kinds: ['retireLive'], mood: 'sad' }, text: `LAP ${lap} 🛑 ${socPick(rnd, [`${L} is out of the race`, `${full}’s race is over`, `${L} has stopped and is out`, `${full} retires from the ${k === 'SPR' ? 'sprint' : 'race'}`])}. ${socTag(x.r)}` });
    if (tm) out.push({ id: `rt:${x.id}-${d}`, seq: seq + 0.0016, i: x.i, r: x.r, acct: socAcct(c, s, 'team', tm.id), weight: 0.9, kind: 'live', topic: { d, t: tm.name, kinds: ['retireTeam', 'retireTeam', 'retireLive'], mood: 'sad' }, text: socPick(rnd, [`${fn}’s race is over. Not how we wanted today to go. 💔`, `We have to retire ${fn}’s car. Gutted.`, `That’s the end of the ${k === 'SPR' ? 'sprint' : 'race'} for ${fn}. Sorry, ${fn}. 😞`, `${fn} is out. We’ll look into what happened and come back stronger.`, `Unfortunately ${fn} has had to stop. Heads up, everyone. 💔`]) });
  }
  return out;
}
/**
 * How the race went for each team, in its own words: the better-placed driver first, then the other (by first name, as
 * teams do). [{ id, text, mate (what the winner's team adds about its other driver), weight, topic }], best first.
 */
function socTeamDay(c, s, i) {
  const r = activeRounds(s)[i], sd = s.weekends[r?.id]?.sessions?.R; if (!sd?.done) return []; const st = seasonStatsCache(s), by = new Map(); const pl = gpThe(r.name);
  sd.results.forEach((x, k) => { const t = teamAt(s, x.d, i) || teamOf(s, x.d); if (!t) return; if (!by.has(t.id)) by.set(t.id, { t, L: [] }); const b = st[x.d]?.byRound?.[r.id], g = b?.g ?? b?.q; by.get(t.id).L.push({ d: x.d, st: x.st, pos: OUT.includes(x.st) ? 99 : k + 1, up: typeof g === 'number' && !OUT.includes(x.st) ? g - k - 1 : 0, g, n: nameParts(gName(s, x.d))[0] || lastName(gName(s, x.d)), lap: x.st === 'DNF' ? socOutLap(sd, x.d).lap : null }); });
  return [...by.values()].map(({ t, L }) => {
    L.sort((a, b) => a.pos - b.pos); const [a, b] = L, rnd = seeded(`td${s.index}-${i}-${t.id}`), P = (...v) => socPick(rnd, v); const o = { id: t.id, pos: a.pos, d: a.d };
    const gone = (q) => q.st === 'DNS' ? `${q.n} didn’t get to start.` : q.st === 'DSQ' ? `${q.n} was disqualified.` : q.lap ? P(`${q.n} unfortunately retired on lap ${q.lap}.`, `Sadly ${q.n}’s race ended on lap ${q.lap}.`, `No finish for ${q.n}, who had to stop on lap ${q.lap}.`) : `${q.n} unfortunately didn’t finish.`;
    const then = (q, first) => !q ? '' : q.pos === 99 ? gone(q) : q.pos === 2 && first === 1 ? `And ${q.n} makes it a ONE-TWO! 🥈` : q.pos <= 3 ? `${q.n} is on the podium too, in P${q.pos}! ${q.pos === 2 ? '🥈' : '🥉'}` : q.pos <= 10 ? (q.up >= 5 ? `${q.n} climbs from P${q.g} to P${q.pos} for more points.` : P(`${q.n} comes home in ${ordWord(q.pos)} to score some ${q.pos <= 6 ? 'big' : 'crucial'} points.`, `${q.n} adds more points in P${q.pos}.`, `${q.n} brings the other car home in P${q.pos}.`)) : P(`${q.n} finishes P${q.pos}, just not our day on that side of the garage.`, `${q.n} crosses the line in P${q.pos}.`, `P${q.pos} for ${q.n}.`);
    o.mate = b ? ' ' + then(b, a.pos) : '';
    if (a.pos === 1) o.text = `YESS! ${a.n} wins in ${pl}. 🏆${o.mate}`;
    else if (a.pos <= 3) o.text = `${P('PODIUM!', 'YES!', 'GET IN!', 'What a result!')} ${a.pos === 2 ? '🥈' : '🥉'} ${P(`${a.n} takes P${a.pos} in ${pl}.`, `${a.n} is on the podium in ${pl}.`)}${o.mate}`;
    else if (b && b.pos <= 10) o.text = `${P('Double points! 💪', 'Both cars in the points! 🙌', 'A strong day for the team. 💪')} ${a.up >= 5 ? `${a.n} climbs from P${a.g} to P${a.pos}` : P(`P${a.pos} for ${a.n}`, `${a.n} finishes ${ordWord(a.pos)}`)} and ${b.n} ${P(`follows in P${b.pos}`, `comes home ${ordWord(b.pos)}`, `takes P${b.pos}`)} in ${pl}.`;
    else if (a.pos <= 10) o.text = `${P('Points on the board.', 'We’ll take that.', 'Good points today. 👊')} ${a.up >= 5 ? `${a.n} charges from P${a.g} to P${a.pos} in ${pl}.` : P(`${a.n} brings it home in P${a.pos} in ${pl}.`, `P${a.pos} for ${a.n} in ${pl}.`)}${o.mate}`;
    else if (a.pos < 99) o.text = `${P(`No points in ${pl} this time.`, `Not the result we wanted in ${pl}.`, `A long afternoon in ${pl}.`)} ${a.n} finishes P${a.pos}${!b ? '.' : b.pos < 99 ? ` and ${b.n} P${b.pos}.` : `. ${gone(b)}`} ${P('We’ll regroup and go again.', 'Back to work. 💪', 'On to the next one.')}`;
    else o.text = `${P('One to forget.', 'A painful day.', 'That hurts.')} 💔 ${L.map(gone).join(' ')} ${P('Thanks for sticking with us.', 'We’ll be back.', 'Heads up, we go again.')}`;
    return { ...o, text: `${o.text} ${socTag(r)}`, weight: a.pos <= 3 ? 1 : a.pos <= 10 ? 0.7 : 0.5, topic: { d: a.pos === 99 ? null : a.d, t: t.name, kinds: [a.pos <= 3 ? 'teamPodium' : a.pos <= 10 ? 'teamPoints' : a.pos < 99 ? 'teamNone' : 'teamOut'], mood: a.pos <= 10 ? 'joy' : 'kind', podium: a.pos <= 3 ? a.d : null } };
  }).sort((a, b) => a.pos - b.pos);
}
/** A title won: the champion and the team post about the drivers' title; the team and both its drivers about the constructors'. (Never as you.) */
function socChampions(c, s, x) {
  const out = [], at = x.seq ?? 0, id = x.titleGfx?.ids?.[0]; if (x.titleGfx?.mode !== 'won' || !id || !/(wdc|wcc)$/.test(x.id)) return out; const rnd = seeded('ch' + x.id), P = (...v) => socPick(rnd, v); const base = { i: x.i, r: x.r, own: 'title' };
  if (x.titleGfx.kind === 'driver') {
    const tm = teamAt(s, id, x.i) || teamOf(s, id), fn = nameParts(gName(s, id))[0] || lastName(gName(s, id)), n = (id === PLAYER_ID ? 0 : D.DRIVER_BIO[id]?.titles?.length || 0) + c.seasons.slice(0, s.index).filter(q => roundsDone(q) === activeRounds(q).length && driverStandings(q)[0]?.id === id).length + 1; const videos = [{ type: 'champion', si: s.index, ri: x.i, id }], topic = { d: id, t: tm?.name, kinds: ['titleDriver'], mood: 'joy', champ: id };
    if (id !== PLAYER) out.push({ ...base, id: 'dt:' + x.id, seq: at + 0.02, acct: socAcct(c, s, 'driver', id), weight: 3.5, videos, topic, text: n > 1 ? `${P(`${n}-TIME WORLD CHAMPION`, `WORLD CHAMPION. Number ${n}`, `${n} TIMES WORLD CHAMPION`)} 🏆 ${P('It never gets old. Thank you to every single person in this team.', 'To do this again with this group of people means everything. Thank you.', 'I still can’t believe it. This one belongs to all of us.')}` : `${P('WORLD CHAMPION', 'I AM THE WORLD CHAMPION', 'WE DID IT. WORLD CHAMPION')} 🏆 ${P('I have dreamed of writing that since I was a kid in a kart.', 'No words. Thank you to my family, to the team, to every one of you.', 'All the early mornings, all the long drives to the track. It was for this.')}` });
    if (tm) out.push({ ...base, id: 'tt:' + x.id, seq: at + 0.03, acct: socAcct(c, s, 'team', tm.id), weight: 2.6, videos, topic: { ...topic, kinds: ['titleDriver', 'titleDriver', 'title'] }, text: P(`${gName(s, id).toUpperCase()}. WORLD CHAMPION. 🏆 What a season, ${fn}. We are so proud of you.`, `OUR DRIVER IS THE WORLD CHAMPION! 🏆 Take a bow, ${fn}. You earned every point of it.`, `${s.year} WORLD CHAMPION: ${fn.toUpperCase()}! 🏆 Thank you for an unforgettable year.`) });
  } else {
    const tm = s.teams.find(t => t.id === id); if (!tm) return out; const L = tm.drivers.filter(d => d && s.drivers[d]), fn = L.map(d => nameParts(gName(s, d))[0] || lastName(gName(s, d))); const videos = [{ type: 'teamchamp', si: s.index, ri: x.i, id }];
    out.push({ ...base, id: 'ct:' + x.id, seq: at + 0.03, acct: socAcct(c, s, 'team', id), weight: 2.8, videos, topic: { t: tm.name, kinds: ['titleTeam'], mood: 'joy', crew: L }, text: P(`CONSTRUCTORS’ CHAMPIONS! 🏆 For everyone at the track and everyone back at the factory. This is yours.`, `WE ARE THE ${s.year} CONSTRUCTORS’ CHAMPIONS! 🏆 Thank you ${listJoin(fn)}, and thank you to every person in this team.`, `CHAMPIONS OF THE WORLD! 🏆 ${listJoin(fn)}, the crew, the factory: what a team.`) });
    L.filter(d => d !== PLAYER).forEach((d, k) => { const q = seeded('cd' + x.id + d); out.push({ ...base, id: `cd:${x.id}-${d}`, seq: at + 0.02 - k * 0.001, acct: socAcct(c, s, 'driver', d), weight: 1.8, topic: { d, t: tm.name, kinds: ['titleMates'], mood: 'joy' }, text: `${[['CONSTRUCTORS’ CHAMPIONS', 'So proud of this team', 'What a team'], ['Champions, together', 'We are the champions', 'That one is for the factory']][k % 2][Math.floor(q() * 3)]} 🏆 ${socPick(q, [`Everyone at ${tm.name} worked day and night for this.`, 'Every mechanic, every engineer, everyone at the factory: thank you.', 'Proud to drive for these people. Time to celebrate.'])}` }); });
  }
  return out;
}
/** A win's extras: 'slam' (pole, win, fastest lap and every lap led, where the laps are known), 'hat' (pole, win, fastest lap), or null. */
function socWinFeat(s, i, w) {
  const r = activeRounds(s)[i]; const ses = s.weekends[r?.id]?.sessions || {}; const b = seasonStatsCache(s)[w]?.byRound?.[r?.id];
  const pole = ses.Q?.done && (ses.Q.pole ?? ses.Q.results?.find(x => !OUT.includes(x.st))?.d) === w;
  if (!pole || !b?.fl || b.r !== 1) return null;
  const laps = ses.R?.game?.laps; if (!laps?.[w]) return 'hat';
  const cum = {}; for (const [d, L] of Object.entries(laps)) { let t = 0; cum[d] = L.map(l => (t += l[0] || 0)); }
  const n = cum[w].length; for (let k = 0; k < n; k++) { const lead = Object.keys(cum).filter(d => cum[d].length > k).sort((a, z) => cum[a][k] - cum[z][k])[0]; if (lead !== w) return 'hat'; }
  return 'slam';
}
function socWinPic(c, s, w) { const b = bodyFor(c, w, s); return b ? { type: 'pic', url: b.url, col: teamOf(s, w)?.color } : null; }
/*
  The race as it happens: between F1's lights-out post and the result, contact, battles and late passes for the win are posted
  at the lap they happened, in the words of someone watching it. Blame, verdicts, interviews and how it ended come after. Fans react to all of them; the outlets and F1 only to the big ones (a penalty, title
  contenders, or rivals).
*/
function socRaceCtx(c, s) {
  const st = socStories(c, s);
  const res = (i, k) => st.find(x => x.i === i && x.kind === (k === 'SPR' ? 'sprint' : 'race'))?.seq ?? (i * 10 + (k === 'SPR' ? 2.3 : 4));
  const laps = (i, k) => { const r = activeRounds(s)[i]; const g = s.weekends[r?.id]?.sessions?.[k]?.game; const n = g?.laps ? Math.max(...Object.values(g.laps).map(l => l.length)) : 0; return n || D.TRACKS[trackOf(r)]?.laps || (k === 'SPR' ? 20 : 60); };
  const start = (i, k) => res(i, k) - 0.45;
  return { start, at: (i, k, lap) => start(i, k) + 0.02 + 0.4 * Math.min(1, (lap || 1) / laps(i, k)), laps,
    contenders: (i) => { try { return new Set(titleMath(s, 'driver', i).rows.filter(x => x.alive).slice(0, 3).map(x => x.id)); } catch { return new Set(); } },
    rivals: (i, a, b) => { try { if (feudsAt(c, s, i).some(fd => (fd.a === a && fd.b === b) || (fd.a === b && fd.b === a))) return true; const ar = archRivalOf(c, s, i); return (a === PLAYER && b === ar) || (b === PLAYER && a === ar); } catch { return false; } } };
}
/** Whose side a fan takes on contact: mostly nobody's when nobody was at fault, the innocent driver's when the stewards acted. */
function socBlame(rnd, x) { const v = rnd(); const a = x.noFault ? 0.1 : x.kicker === 'Stewards' ? 0.55 : 0.35; return v < a ? 'contactBlameA' : v < a + (x.noFault ? 0.1 : 0.15) ? 'contactBlameB' : 'contactEven'; }
/** Where a story goes on the race's timeline, and the fans' posts with it: { posts, skip (a small incident: only the fans post) } or null. */
function socLive(c, s, x, ctx) {
  if (!['incident', 'battle'].includes(x.kind) || !x.replay?.k || x.i == null) return null;
  const k = x.replay.k === 'SPR' ? 'SPR' : 'R'; const lap = x.replay.lap || 1; const seq = ctx.at(x.i, k, lap);
  const [a, b] = x.replay.ds || []; const L = (id) => lastName(gName(s, id)); const posts = []; const rnd = seeded('lv' + x.id);
  const big = x.kind === 'battle' || x.kicker === 'Stewards' || (a && b && ([...ctx.contenders(x.i)].some(id => id === a || id === b) || ctx.rivals(x.i, a, b)));
  const n = big ? 2 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 2);
  for (let q = 0; q < n; q++) {
    const kind = x.kind === 'battle' ? 'battleLive' : 'contactLive'; const f = socFan(`lv${x.id}-${q}`, c, s, null, null);
    posts.push(socFanPost(f, `lv:${x.id}-${q}`, seq + 0.001 * (q + 1), x.i, x.r, socLine(f, kind, { d: a ? L(a) : '', o: b ? L(b) : '', t: teamOf(s, a)?.name, gp: x.r?.name }, kind === 'battleLive' ? 'joy' : 'fun') + socTags(s, a, b), { d: a, o: b, kinds: [kind === 'battleLive' ? 'reBattle' : 'reContact'], mood: 'fun' }));
  }
  // a big moment: F1 calls it on the lap, knowing no more than what is happening then
  if (big && a && b) posts.push({ id: 'lvf:' + x.id, seq: seq + 0.0005, i: x.i, r: x.r, acct: socAcct(c, s, 'f1'), weight: 1.4, kind: 'live', ...(x.kind === 'battle' ? { duel: { a, b } } : { clash: { a, b } }),
    text: x.kind === 'battle' ? `LAP ${lap} ⚔️ ${L(a).toUpperCase()} AND ${L(b).toUpperCase()} ARE WHEEL TO WHEEL${x.forLead ? ' FOR THE LEAD' : ''}! ${socTag(x.r)}` : `LAP ${lap} 💥 Contact between ${L(a)} and ${L(b)}${x.kicker === 'Stewards' ? '. The stewards are looking at it' : ''}. ${socTag(x.r)}` });
  return { posts, skip: !big };
}
/** Lead changes in the last five laps of a race (from the game's lap times): [{ lap, a (the new leader), b (who led) }]. */
function socLatePasses(s, i, k) {
  const r = activeRounds(s)[i]; const laps = s.weekends[r?.id]?.sessions?.[k]?.game?.laps; if (!laps) return [];
  const cum = {}; for (const [d, L] of Object.entries(laps)) { let t = 0; cum[d] = L.map(l => (t += l[0] || 0)); }
  const N = Math.max(...Object.values(cum).map(x => x.length)); const lead = (q) => Object.keys(cum).filter(d => cum[d].length > q).sort((a, z) => cum[a][q] - cum[z][q])[0];
  const out = []; for (let q = Math.max(1, N - 5); q < N; q++) { const a = lead(q), b = lead(q - 1); if (a && b && a !== b) out.push({ lap: q + 1, a, b }); }
  return out;
}
/** A fan's own post. topic: what it's about, for the replies: { d, o (drivers), kinds (of lines), mood }. */
function socFanPost(f, id, seq, i, r, text, topic) {
  return { id, seq, i, r, acct: { kind: 'fan', id: f.handle, name: f.name, handle: f.handle, tick: null, followers: 200 + Math.round(f.rnd() * 9000), av: (z) => `<span class="sp-av" style="width:${z}px;height:${z}px;background:${f.col}">${esc(f.init)}</span>` }, text, weight: 0.3, fan: true, topic };
}
/** Fans' own posts for round i: the winner, someone struggling, contact, a hot take. */
function socFanPosts(c, s, i) {
  const r = activeRounds(s)[i]; const st = seasonStats(s, i + 1); const out = []; const rnd = seeded(`fp-${s.index}-${i}`);
  const res = activeRounds(s).length && st; if (!res) return out;
  const grid = gridIds(s); const tit = socTitleMood(s, i);
  const W = grid.find(id => st[id]?.byRound[r.id]?.r === 1);
  const flop = grid.filter(id => { const b = st[id]?.byRound[r.id]; return b && (typeof b.r !== 'number' || b.r > 12) && socStar(c, id) > 60; });
  const items = [];
  if (W) items.push({ kind: socHome(c, s, i, W) ? 'winHome' : 'winFor', d: W, sup: W });
  for (const d of flop.slice(0, 2)) items.push({ kind: 'dnf', d, sup: d });
  for (const k of socClashes(c, s).filter(k => k.i === i).slice(0, 2)) { const kind = socBlame(rnd, k); items.push({ kind, d: k.a, o: k.b, sup: kind === 'contactBlameA' ? k.b : kind === 'contactBlameB' ? k.a : null }); }
  items.push(rnd() < 0.5 ? { kind: 'general' } : { kind: tit.kind, d: tit.d, o: tit.o });
  items.slice(0, 4).forEach((it, k) => {
    const f = socFan(`fp${s.index}-${i}-${k}`, c, s, null, it.sup || null);
    const tm = it.d ? teamOf(s, it.d) : null;
    const K = it.kind, re = K === 'winHome' ? ['reHome', 'reWin'] : K === 'winFor' ? ['reWin'] : K === 'dnf' ? ['reDnf'] : K === 'contactEven' ? ['reEven'] : /Blame/.test(K) ? ['reBlame'] : K === 'standingsDone' ? ['reStandingsDone'] : /^standings/.test(K) ? ['reStandings'] : ['reGeneral'];
    const turn = K === 'contactBlameB'; // (this one blames the other driver)
    out.push(socFanPost(f, `fan:${s.index}-${i}-${k}`, i * 10 + 4.6 + k * 0.07, i, r, socLine(f, it.kind, { d: it.d ? lastName(gName(s, it.d)) : '', o: it.o ? lastName(gName(s, it.o)) : '', t: tm?.name, gp: r.name }, /dnf/i.test(it.kind) ? 'kind' : /win/.test(it.kind) ? 'joy' : /Blame/.test(it.kind) ? 'mad' : 'fun') + socTags(s, it.d, it.o) + (!it.d || f.rnd() < 0.4 ? ' ' + socTag(r) : ''), { d: turn ? it.o : it.d, o: turn ? it.d : it.o, kinds: re, mood: K === 'dnf' ? 'kind' : /^win/.test(K) ? 'joy' : 'fun' }));
  });
  return out;
}
/** Engagement for a post: replies, reposts, likes and views, from the account's following and what it's about. */
function socStats(p) {
  const r = seeded('st' + p.id); const base = p.acct.followers * 0.0012 * (p.weight || 1) * (0.55 + r());
  const likes = Math.max(1, Math.round(base)); return { likes, reposts: Math.round(likes * (0.12 + r() * 0.2)), replies: Math.round(likes * (0.03 + r() * 0.05)), views: Math.round(likes * (14 + r() * 30)) };
}

/* ---------------------------------------------------------------- replies */
/**
 * The replies under a post, seeded by it: fans in a mix of moods for what it's about, the podium under F1's win post,
 * and when you were in contact with someone, their fans come for you (more of them, the bigger their following) and yours
 * stand up for you. Under an interview they answer what was asked and said. Sharp words are for contact and rivalries only.
 */
function socReplies(c, s, p, n = 4) {
  const x = p.story; const out = []; const rnd = seeded('rp' + p.id); const used = new Set();
  const L = (id) => lastName(gName(s, id));
  const add = (f, kind, vars, mood) => { const text = socLine(f, kind, vars, mood, used); if (text) out.push({ fan: f, text }); };
  const fanOf = (k, d, t) => socFan(`${p.id}-${k}`, c, s, t || null, d || null);
  // drivers on the podium reply under F1's race result
  if (x?.kind === 'race' && x.results) for (const row of x.results.slice(1, 3)) if (rnd() < 0.7) out.push({ acct: socAcct(c, s, 'driver', row.d), text: socPick(seeded('pod' + p.id + row.d), ['Good points today 💪', 'P' + row.pos + ', we take it 🙏', 'Congrats to the winner, deserved.', 'Solid day for the team. Next one.', 'Not the win but a strong one 👊', 'Great battle out there today!', 'On the podium, happy with that.', 'We keep pushing. Thanks team!']) });
  // the front row behind the pole-sitter, under F1's qualifying result
  if (x?.kind === 'quali' && x.r) { const sd = s.weekends[x.r.id]?.sessions?.[/sprint/i.test(x.kicker || '') ? 'SQ' : 'Q']; for (const [k, row] of (sd?.results || []).slice(1, 3).entries()) if (rnd() < 0.55) out.push({ acct: socAcct(c, s, 'driver', row.d), text: socPick(seeded('fr' + p.id + row.d), [`P${k + 2}, close one. Tomorrow is a long race.`, 'So close! Happy with the car though.', 'A few hundredths... we go again tomorrow 🤏', 'Good starting spot, let\'s make it count.', 'Front of the grid, that will do.', 'Solid session. Race pace looks good.']) }); }
  // (no driver replies under practice)
  // under a team's win post: the winner thanks the team, the teammate chips in
  if (p.own === 'team' && p.winner) { const sdR = s.weekends[p.r?.id]?.sessions?.R;
    const tm = s.teams.find(t => t.id === p.acct.id); const mate = tm?.drivers.find(d => d && d !== p.winner);
    if (p.winner !== PLAYER) out.push({ acct: socAcct(c, s, 'driver', p.winner), text: socPick(seeded('tt' + p.id), ['Thank you team ❤️', 'Couldn\'t have done it without you all 🙏', 'What a car today. Thank you!', 'Proud of every single one of you', 'Team effort 💪']) });
    if (mate && mate !== PLAYER && rnd() < 0.7) out.push({ acct: socAcct(c, s, 'driver', mate), text: socPick(seeded('tm' + p.id), OUT.includes(sdR?.results.find(v => v.d === mate)?.st) ? ['Brilliant, mate 👏 At least one of us had a good day', 'So happy for you and the team. My turn next time 😉', 'That cheers me up. Well done! 🙌'] : ['Great job mate 👏', 'Well deserved! Big points for the team', 'Congrats! My turn next time 😉', 'Massive result for all of us', 'Brilliant drive 🙌']) });
  }
  // under a driver's pole or win post: the teammate and a rival or two congratulate them
  if (p.own === 'win' || p.own === 'pole') {
    const d = p.acct.id; const tm = teamOf(s, d); const mate = tm?.drivers.find(x2 => x2 && x2 !== d);
    const others = gridIds(s).filter(x2 => x2 !== d && x2 !== mate && x2 !== PLAYER);
    const who = [...(mate && mate !== PLAYER ? [mate] : []), others[Math.floor(rnd() * others.length)]].filter(Boolean);
    for (const o of who) if (rnd() < 0.75) out.push({ acct: socAcct(c, s, 'driver', o), text: socPick(seeded('cg' + p.id + o), p.own === 'win' ? ['Congrats mate, well driven 👏', 'Deserved today. Enjoy it!', 'Strong race 💪', 'Well done, see you next weekend', 'Good one 🏆'] : ['Nice lap 👏', 'Great lap mate, see you at turn 1 😉', 'Strong one! Tomorrow is another day', 'Fast today 🔥']) });
  }
  // a title: the runner-up and the teammate congratulate the champion; the drivers thank their team
  if (p.topic?.champ) { const d = p.topic.champ, run = driverStandings(s, seasonStats(s, p.i + 1)).find(v => v.id !== d)?.id, mate = teamOf(s, d)?.drivers.find(v => v && v !== d); for (const [o, T] of [[run, ['Congratulations, champion. You earned it. See you next year 😉', 'Fair play, what a season. Congratulations 👏', 'Pushed you all the way. Well deserved 🤝']], [mate, ['World champion in the other garage! So well deserved 👏', 'Congrats mate! Drinks are on you 🍾', 'What a season you’ve had. Congratulations 🏆']]]) if (o && o !== PLAYER && !out.some(v => v.acct.id === o)) out.push({ acct: socAcct(c, s, 'driver', o), text: socPick(seeded('cc' + p.id + o), T) }); if (p.own === 'title' && p.acct.kind === 'team' && d !== PLAYER) out.unshift({ acct: socAcct(c, s, 'driver', d), text: socPick(seeded('cq' + p.id), ['Love you guys. We did this together ❤️', 'Best team in the world. Thank you 🙏', 'Couldn’t have done it without any of you ❤️']) }); }
  if (p.topic?.podium && p.topic.podium !== PLAYER && rnd() < 0.8) out.push({ acct: socAcct(c, s, 'driver', p.topic.podium), text: socPick(seeded('tp' + p.id), ['Great work today team 💪', 'Happy with that one. Thank you all 🙏', 'On the podium together ❤️', 'You gave me a great car. Thanks!']) });
  // a post that says what it's about: every comment is about that, and those drivers
  if (p.topic) {
    const T = p.topic, who = [T.d, T.o].filter(Boolean), V = { d: T.d ? L(T.d) : '', o: T.o ? L(T.o) : '', t: T.t || (T.d ? teamOf(s, T.d)?.name : ''), gp: p.r?.name };
    for (const t of T.kinds.flatMap(q => SF_LINES[q])) if (p.text.toLowerCase().includes(t.replace(/\{(\w)\}/g, (m, k) => V[k] || '').toLowerCase())) used.add(t); // (nobody repeats the post)
    for (let k = 0, got = 0; got < n && k < n + 10; k++) { const b4 = out.length; add(fanOf(k, who.length ? who[Math.floor(rnd() * who.length)] : null), T.kinds[Math.floor(rnd() * T.kinds.length)], V, T.mood || 'fun'); got += out.length - b4; } return out;
  }
  // your post about a rivalry: your rival's fans come for you, the rest pick sides
  const cx = x || p; // (F1's post about contact has no story of its own)
  const clash = p.clash || (x?.kind === 'incident' && x.replay?.ds ? { a: x.replay.ds[0], b: x.replay.ds[1] } : x?.feud ? { a: x.feud.a, b: x.feud.b, rival: true } : p.rival ? { a: PLAYER, b: p.rival, rival: true } : null);
  if (p.kind === 'live' && (clash || p.duel)) { // during the race: what they see, not a verdict
    const { a, b } = p.duel || clash; for (let k = 0; k < n; k++) add(fanOf(k, rnd() < 0.5 ? a : b), p.duel ? 'reBattle' : 'reContact', { d: L(a), o: L(b) }, p.duel ? 'joy' : 'fun'); return out;
  }
  if (clash) {
    const meIn = clash.a === PLAYER || clash.b === PLAYER; const other = clash.a === PLAYER ? clash.b : clash.a; const V = { d: L(PLAYER), o: L(other) };
    // how many of them come for you: the bigger their driver's following, and the more it was on you
    const share = !meIn ? 0 : Math.min(0.5, 0.15 + socStar(c, other) / 300) * (clash.rival ? 0.9 : cx.noFault ? 0.4 : clash.a === PLAYER ? 1 : 0.35);
    const sorry = !clash.rival && clash.a === PLAYER && cx.kicker === 'Stewards';
    for (let k = 0; k < n + 2; k++) {
      if (meIn) {
        const v = rnd();
        if (v < share) { add(fanOf(k, other), clash.rival ? 'rivalFan' : 'attack', V, 'mad'); continue; }
        if (v < share + 0.35) { add(fanOf(k, PLAYER), clash.rival ? 'rivalMine' : sorry ? 'defendSorry' : 'defend', V, clash.rival ? 'joy' : 'fun'); continue; }
      }
      if (clash.rival) { add(fanOf(k, null), 'rivalry', { d: L(clash.a), o: L(clash.b) }, 'fun'); continue; }
      const kind = socBlame(rnd, cx); add(fanOf(k, kind === 'contactBlameA' ? clash.b : kind === 'contactBlameB' ? clash.a : null), kind, { d: L(clash.a), o: L(clash.b) }, kind === 'contactBlameA' ? 'mad' : 'fun');
    }
    return out;
  }
  // an interview: every comment is about one of the answers
  const QA = x?.media ? x.media.questions.map(q => [q.question, q.answer]) : x?.qa || null;
  if (QA?.length) {
    const who = x.media ? PLAYER : x.subject; if (who && s.drivers[who] || x.media) {
      const name = x.media ? c.profile.last : L(who); const tm = x.media ? s.teams.find(t => t.id === s.playerTeamId) : teamOf(s, who);
      const after = ['race', 'sprint', 'endseason'].includes(x.media?.kind) || !x.media; const won = (i) => socTopTwo(s, i)[0] === who;
      const home = socHome(c, s, x.i, who); const lastHomeWin = x.i > 0 && socHome(c, s, x.i - 1, who) && won(x.i - 1);
      const ev = { home, homeWin: home && after && x.media?.kind !== 'sprint' && won(x.i), lastHomeWin };
      const all = QA.map(([q, a]) => ({ ...socQaLines(s, who, q, a, ev), q: socPickQuote(a) }));
      const said = all.filter(t => t.topic !== 'none'), quiet = all.filter(t => t.topic === 'none');
      if (ev.homeWin) { const H = { topic: 'homewin', tone: 'joy', o: null, mine: SOC_TOPICS.find(t => t[0] === 'homewin')[2].say, other: [], q: null }; said.unshift(H); if (said.length > 3) said.splice(3, 0, H); } // (a home win is what everyone's talking about)
      const pool = said.length ? said : quiet; const from = ev.homeWin ? 0 : Math.floor(rnd() * pool.length); let quotes = 0, sil = 0;
      const ofTeam = tm?.name || ''; const limit = said.length ? n : Math.min(n, 2);
      for (let k = 0, got = 0; k < n * 3 && got < limit; k++) {
        let T = pool[(from + k) % pool.length]; if (said.length && quiet.length && !sil && k > 2 && rnd() < 0.2) { T = quiet[0]; sil = 1; }
        const theirs = T.other.length && rnd() < 0.3; const f = fanOf(k, theirs ? T.o : T.tone === 'none' ? null : who);
        const vars = { d: name, o: T.o ? L(T.o) : '', t: ofTeam, gp: p.r?.name, q: quotes < Math.max(1, n / 4) && !used.has('q:' + T.q) ? T.q : null };
        const lines = theirs ? T.other : T.mine; const before = out.length;
        add(f, lines, vars, theirs && T.tone === 'blame' ? 'mad' : T.topic !== 'homewin' && (T.tone === 'low' || T.tone === 'none' || /^(dnf|drop|qout|streakend|beaten|sorry)$/.test(T.topic)) ? 'kind' : 'joy');
        if (out.length > before) { got++; if (T.q && out[out.length - 1].text.toLowerCase().includes(T.q.toLowerCase().slice(0, 20))) { quotes++; used.add('q:' + T.q); } }
      }
      return out;
    }
  }
  // everything else: who it's about, and the other driver in it (never just anyone on the grid)
  const sx = x || p.about || null; const i = sx?.i ?? p.i; const K = sx?.kind;
  const tit = () => socTitleMood(s, Math.max(0, i));
  const about = () => {
    const d = sx?.subject && s.drivers[sx.subject] ? sx.subject : p.winner || (p.own === 'win' || p.own === 'pole' ? p.acct.id : null) || (p.mine ? PLAYER : null);
    const sr = (key) => s.weekends[p.r?.id]?.sessions?.[key]?.results || [];
    if (K === 'race' || p.own === 'win' || p.own === 'team') { const [w, o] = socTopTwo(s, i); if (p.mine && w !== PLAYER) return { d: PLAYER, kinds: ['youPost'] }; return { d: w || d, o, kinds: socHome(c, s, i, w) ? ['winHome', 'winHome', 'winFor'] : ['winFor', 'winFor', 'winFor', 'winFor', 'winFor', 'winFor', 'winOther'] }; }
    if (K === 'quali' || p.own === 'pole') { const R = sr(/sprint/i.test(sx?.kicker || '') ? 'SQ' : 'Q'); const back = R.slice(10).map(v => v.d).filter(v => socStar(c, v) > 60)[0] || null; return { d, o: back, kinds: ['pole', 'pole', 'quali'] }; }
    if (K === 'sprint') return { d, kinds: ['winFor'] };
    if (K === 'practice' || K === 'friday') return { d, kinds: ['practice'] };
    if (K === 'dotd') { const b = s.drivers[d] ? seasonStatsCache(s)[d]?.byRound?.[p.r?.id] : null; const g = b?.g ?? b?.q; return { d, kinds: typeof g === 'number' && typeof b?.r === 'number' && g - b.r >= 5 ? ['dotd', 'dotdClimb'] : ['dotd'] }; }
    if (p.pass) return { d: p.pass.a, o: p.pass.b, kinds: ['pass', 'rePass'] };
    if (p.kind === 'live') return { d: null, kinds: ['start'] };
    if (K === 'ratings') return { d: null, kinds: ['ratings'] };
    if (K === 'calendar') return { d: null, kinds: ['calendar'] };
    if (K === 'rumour' || K === 'transfer') return { d, kinds: [sx.kicker === 'Confirmed' || K === 'transfer' ? 'rumourDone' : sx.kicker === 'Denied' ? 'rumourNo' : 'rumour'] };
    if (K === 'record') return { d, kinds: ['record'] };
    if (K === 'milestone') return { d, kinds: ['milestone'] };
    if (K === 'review') return { d: null, kinds: ['review'] };
    if (K === 'title') {
      if (sx.titleGfx?.kind === 'team' && sx.titleGfx.mode === 'won' || /wcc$/.test(sx.id) || !d && /-retro$/.test(sx.id)) return { d: null, t: s.teams.find(v => v.id === sx.titleGfx?.ids?.[0])?.name, kinds: ['titleTeam'] };
      if (/wdc$|-retro$/.test(sx.id)) return { d, kinds: ['title'] };
      return d ? { d, kinds: ['lead'] } : { d: null, kinds: ['titleOut'] };
    }
    if (K === 'rivalry') return { d: null, kinds: ['rivalry'] };
    if (K === 'preview') return i < 0 ? { d, kinds: ['preseason'] } : { d: sx.massive ? null : d, kinds: ['preview'] };
    if (K === 'standings' || p.kind === 'standings') { const v = tit(); return { d: v.d, o: v.o, kinds: [v.kind] }; }
    if (K === 'battle') { const [a, b] = sx.replay?.ds || []; return { d: a, o: b, kinds: ['battle'] }; }
    if (p.mine) return { d: PLAYER, kinds: ['youPost'] };
    return d ? { d, kinds: ['support'] } : { d, kinds: ['reGeneral'] };
  };
  const W = about(); const mine = p.mine && W.kinds[0] !== 'youPost';
  for (let k = 0, got = 0; got < n && k < n + 8; k++) {
    const kind = mine && rnd() < 0.3 ? 'youPost' : W.kinds[Math.floor(rnd() * W.kinds.length)]; const b4 = out.length;
    add(fanOf(k, kind === 'winOther' ? W.o : W.d), kind, { d: W.d ? L(W.d) : '', o: W.o ? L(W.o) : '', t: W.t || (W.d ? teamOf(s, W.d)?.name : ''), gp: p.r?.name }, /winOther|titleOut/.test(kind) ? 'kind' : /title|win|record|pole|lead|youPost|dotd/.test(kind) ? 'joy' : 'fun');
    got += out.length - b4;
  }
  return out;
}

/* ---------------------------------------------------------------- the page */
function renderStories() {
  if (ui.storiesClassic) return renderStoriesClassic();
  const c = career(); const s = curSeason(); const cfg = socCfg(); const me = socMe(c);
  const all = socPosts(c, s); const rounds = activeRounds(s); const nr = nextRound(s);
  const prof = ui.socProfile || null;
  const FIL = [['all', 'Everything', null], ['results', 'Results', ['practice', 'quali', 'race', 'sprint', 'dotd', 'standings', 'friday', 'live', 'battle', 'incident', 'win', 'pole', 'team']], ['interviews', 'Interviews', ['interview', 'pen']], ['title', 'Title fight', ['title', 'preview', 'review', 'rivalry', 'standings']], ['rumours', 'Rumours', ['rumour', 'transfer']], ['records', 'Records', ['record', 'milestone']], ['fans', 'Fans', ['fan']], ['you', 'You', ['me']], ['highlights', 'Race highlights', (p) => String(p.id || '').startsWith('hl:') || !!p.reel]]; /* (the races' highlights videos, Grand Prix and Sprint) */
  if (c.single) for (let k = FIL.length - 1; k >= 0; k--) if (['title', 'rumours', 'records'].includes(FIL[k][0])) FIL.splice(k, 1); /* (a single weekend: no title fight, rumours or records) */
  const fil = FIL.find(x => x[0] === ui.socFilter) || FIL[0];
  const kindOf = (p) => p.fan ? 'fan' : p.mine ? 'me' : p.kind || p.story?.kind || p.own;
  const rf = ui.storyRound ?? 'all'; const inRound = (p) => rf === 'all' || (rf === 'pre' ? p.i < 0 : p.i === +rf);
  const noFans = state.prefs?.socNoFans === true; // fans' own posts can be switched off
  let list = all.filter(p => (!fil[2] || (typeof fil[2] === 'function' ? fil[2](p) : fil[2].includes(kindOf(p)))) && inRound(p) && !(noFans && p.fan && fil[0] !== 'fans'));
  if (prof) list = all.filter(p => socAcctKey(p.acct) === prof);
  const shown = list.slice(0, ui.socMore || 40);
  const F = socFollowers(c); const myF = F.at(PLAYER, s, roundsDone(s) - 1); const myG = F.gain(PLAYER, s, roundsDone(s) - 1);
  const trending = socTrending(c, s, all);
  return `<div class="page sp" style="--sp:${esc(cfg.color)};${cfg.font ? `--sp-font:${esc(cfg.font)};` : ''}">
    <div class="sp-app">
      <nav class="sp-rail">
        <div class="sp-brand">${cfg.logo ? `<img class="sp-logo" src="${esc(cfg.logo)}" alt="">` : `<span class="sp-logo def">${SOC_LOGO}</span>`}<b>${esc(cfg.name)}</b></div>
        ${[['home', 'Home', '⌂'], ...(c.realSeason ? [] : [['prof:me', 'Your profile', '◉']]), ['prof:f1', 'F1', '🏁']].map(([v, l, ic]) => `<button class="${(v === 'home' && !prof) || (v === 'prof:me' && prof === 'driver:' + PLAYER) || (v === 'prof:f1' && prof === 'f1:f1') ? 'on' : ''}" data-act="sp-nav" data-v="${v}"><i>${ic}</i><span>${l}</span></button>`).join('')}
        ${c.realSeason ? '' : `<button class="sp-cta" data-act="rm-new">Start a rumour</button>
        <button class="sp-cta ghost" data-act="rv-new">Start a rivalry</button>
        <div class="sp-me" data-act="sp-nav" data-v="prof:me">${socFace(c, s, PLAYER, 40)}<div><b>${esc(socAcct(c, s, 'me').name)}</b><small>@${esc(me.handle)} · ${socNum(myF)}</small></div></div>`}
        <button class="sp-classic" data-act="sp-classic">Classic view</button>
      </nav>
      <main class="sp-feed">
        ${prof ? '' : `<div class="mt-cta"><span class="mt-ic">🎬</span><div><b>Create Montage</b><small>Your song, your races, your drivers, cut to the beat. Or the whole season in one go.</small></div><button class="sp-btn" data-act="mt-new">Create Montage</button></div>`}
        ${prof ? socProfileHead(c, s, prof) : `<div class="sp-tabs"><span class="on">For you</span>${seasonPicker(c, s.index)}</div>
        ${isHist(s) ? '' : `<div class="sp-compose">${socFace(c, s, PLAYER, 44)}<div><textarea class="no-caps" id="sp-new" rows="2" maxlength="280" placeholder="What's on your mind, ${esc(c.profile.first)}?">${esc(ui.socDraft || '')}</textarea>${(() => { const O = socAboutOptions(c, s); const grp = (g) => O.filter(o => o.group === g).map(o => `<option value="${esc(o.v)}">${esc(o.label)}</option>`).join('');
          return `<select class="sp-about" id="sp-about" data-ch="sp-about" title="Post about one of your moments (its graphics and video come with it) or a rivalry"><option value="">About… nothing in particular</option>${grp('Your season') ? `<optgroup label="Your season">${grp('Your season')}</optgroup>` : ''}<optgroup label="Rivalries">${grp('Rivalries')}<option value="rv-new">Start a new rivalry…</option></optgroup></select>`; })()}
          <div class="sp-compose-f"><small>${socNum(myF)} followers${myG ? ` · <span class="${myG > 0 ? 'up' : 'down'}">${myG > 0 ? '+' : '−'}${socNum(Math.abs(myG))} this round</span>` : ''}</small><button class="sp-btn" data-act="sp-post">Post</button></div></div></div>`}
        <div class="sp-chips">${FIL.map(([id, l]) => `<button data-act="sp-filter" data-v="${id}" class="${fil[0] === id ? 'on' : ''}">${l}</button>`).join('')}<button class="sp-fans ${noFans ? '' : 'on'}" data-act="sp-fans" title="Show or hide fans' own posts (their replies stay)">${noFans ? 'Fan posts: off' : 'Fan posts: on'}</button></div>
        <div class="sp-chips rounds">${[['all', 'Every race'], ...rounds.map((r, i) => i <= Math.max(0, roundsDone(s)) ? [String(i), `R${i + 1} ${r.name}`] : null).filter(Boolean)].map(([v, l]) => `<button data-act="story-round" data-v="${v}" class="${String(rf) === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`}
        ${shown.length ? `<div class="sp-list">${shown.map(p => socPostHtml(c, s, p)).join('')}</div>` : `<div class="empty">Nothing here yet. Log a session and the paddock starts posting.</div>`}
        ${list.length > shown.length ? `<button class="sp-more" data-act="sp-more">Show more posts</button>` : ''}
        <p class="sp-note">Posts by drivers, teams and fans are invented for your career and are not real statements.</p>
      </main>
      <aside class="sp-side">
        <div class="sp-box"><small>${nr ? `NEXT UP · ROUND ${rounds.indexOf(nr) + 1}` : 'SEASON COMPLETE'}</small><b class="big">${esc(nr ? gpTitle(nr) : `${s.year} is in the books`)}</b>${nr ? `<small>${esc(nr.venue)} · ${weekendTxt(s, nr)}</small>` : ''}</div>
        <div class="sp-box"><h3>Trending</h3>${trending.map(t => `<div class="sp-trend"><small>${esc(t.cat)}</small><b>${esc(t.tag)}</b><small>${socNum(t.n)} posts</small></div>`).join('')}</div>
        <div class="sp-box"><h3>Most followed</h3>${socTopFollowed(c, s)}</div>
        <div class="sp-box sp-wide-only"><h3>Standings</h3>${driverStandings(s).slice(0, 6).map(x => `<div class="sp-follow" data-act="sp-nav" data-v="prof:driver:${x.id}">${socFace(c, s, x.id, 32)}<div><b>${x.pos}. ${esc(lastName(gName(s, x.id)))}</b><small>${fmtPts(x.pts)} pts</small></div></div>`).join('')}</div>
      </aside>
    </div>
  </div>`;
}
const SOC_LOGO = `<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 6l6 6-6 6M12 6l6 6-6 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const socAcctKey = (a) => `${a.kind === 'me' ? 'driver' : a.kind}:${a.id}`;
function socTrending(c, s, posts) {
  const i = roundsDone(s) - 1; const r = activeRounds(s)[Math.max(0, i)]; const rnd = seeded('tr' + s.index + i); const out = [];
  if (r) out.push({ cat: 'Racing · Trending', tag: socTag(r), n: 20000 + rnd() * 60000 });
  const st = seasonStats(s); const W = r && gridIds(s).find(id => st[id]?.byRound[r.id]?.r === 1);
  if (W) out.push({ cat: `Trending with ${lastName(gName(s, W))}`, tag: lastName(gName(s, W)), n: 8000 + rnd() * 30000 });
  for (const k of socClashes(c, s).filter(k => k.i === i).slice(0, 1)) out.push({ cat: k.feud ? 'Rivalry · Trending' : 'Contact · Trending', tag: `${lastName(gName(s, k.a))} ${lastName(gName(s, k.b))}`, n: 5000 + rnd() * 20000 });
  const ds = c.single ? [] : driverStandings(s); if (ds[0]) out.push({ cat: 'Championship', tag: `#${socHandle(lastName(gName(s, ds[0].id)))}${s.year}`, n: 3000 + rnd() * 12000 });
  return out.slice(0, 4);
}
function socTopFollowed(c, s) {
  const F = socFollowers(c); const i = roundsDone(s) - 1;
  return gridIds(s).map(id => ({ id, f: F.at(id, s, i), g: F.gain(id, s, i) })).sort((a, b) => b.f - a.f).slice(0, 5).map(o => `<div class="sp-follow" data-act="sp-nav" data-v="prof:driver:${o.id}">${socFace(c, s, o.id, 36)}<div><b>${esc(gName(s, o.id))}</b><small>${socNum(o.f)} followers${o.g ? ` · <span class="${o.g > 0 ? 'up' : 'down'}">${o.g > 0 ? '+' : '−'}${socNum(Math.abs(o.g))}</span>` : ''}</small></div></div>`).join('');
}
/** A profile's header: banner, picture, name, bio, followers (and for you, an editable bio). */
function socProfileHead(c, s, key) {
  const [kind, id] = key.split(':'); const a = socAcct(c, s, kind, id) || socAcct(c, s, 'f1'); const me = a.me ? socMe(c) : null;
  const col = kind === 'driver' ? teamOf(s, id)?.color : kind === 'team' ? (s.teams.find(t => t.id === id)?.color) : kind === 'f1' ? '#E10600' : '#333';
  const F = socFollowers(c); const i = roundsDone(s) - 1;
  const spark = kind === 'driver' ? (() => { const v = []; for (let k = 0; k <= i; k++) v.push(F.at(id, s, k)); if (v.length < 2) return ''; const lo = Math.min(...v), hi = Math.max(...v) || 1; return `<svg class="sp-spark" viewBox="0 0 100 24" preserveAspectRatio="none"><polyline points="${v.map((y, k) => `${(k / (v.length - 1) * 100).toFixed(1)},${(22 - (y - lo) / ((hi - lo) || 1) * 20).toFixed(1)}`).join(' ')}"/></svg>`; })() : '';
  const bio = me ? (me.bio || '') : kind === 'driver' ? `${teamOf(s, id)?.name || ''} · #${s.drivers[id]?.number ?? ''} · ${D.DRIVER_BIO[id]?.nat || ''}`.replace(/ · $/, '') : kind === 'team' ? `Official account of ${a.name}. ${s.year} season.` : kind === 'f1' ? 'The official home of Formula 1 on ' + socCfg().name + '.' : `News and opinion from ${a.name}.`;
  return `<div class="sp-prof"><div class="sp-banner" style="background:linear-gradient(120deg, ${mixHex(col || '#333', '#000000', 0.4)}, ${col || '#333'})"></div>
    <div class="sp-prof-b"><div class="sp-prof-av">${a.av(96)}</div><button class="sp-btn ghost" data-act="sp-nav" data-v="home">← Back</button>
    <h2>${esc(a.name)} ${socTick(a.tick)}</h2><small>@${esc(a.handle)}</small>
    ${me ? `<textarea class="sp-bio" data-ch="sp-bio" maxlength="160" placeholder="Write your bio">${esc(me.bio || '')}</textarea><label class="sp-handle">@<input data-ch="sp-handle" value="${esc(me.handle)}" maxlength="24"></label>` : `<p>${esc(bio)}</p>`}
    <div class="sp-counts"><span><b>${socNum(a.followers)}</b> followers</span>${kind === 'driver' ? `<span><b>${socNum(F.gain(id, s, i) >= 0 ? F.gain(id, s, i) : -F.gain(id, s, i))}</b> ${F.gain(id, s, i) >= 0 ? 'gained' : 'lost'} last round</span>` : ''}${spark}</div></div></div>`;
}
/** One post: who, when, the words, the picture, graphics or video, the article, the counts, replies and your reply box. */
function socPostHtml(c, s, p) {
  const st = socStats(p); const me = socMe(c); const liked = !!me.likes[p.id]; const x = p.story;
  const when = p.r ? `R${p.i + 1} · ${esc(p.r.name)}` : p.i < 0 ? 'Pre-season' : '';
  const G = x ? storyGfx(s, x) : p.about ? storyGfx(s, p.about) : [];
  const open = ui.socOpen?.[p.id]; const reps = socReplies(c, s, p, open ? 12 : 3); const mine = (me.comments[p.id] || []);
  const key = socAcctKey(p.acct);
  return `<article class="sp-post">
    <div class="sp-post-av" data-act="${p.acct.kind === 'fan' ? '' : 'sp-nav'}" data-v="prof:${esc(key)}">${p.acct.av(46, p.i)}</div>
    <div class="sp-post-b">
      <div class="sp-who"><b data-act="${p.acct.kind === 'fan' ? '' : 'sp-nav'}" data-v="prof:${esc(key)}">${esc(p.acct.name)}</b>${socTick(p.acct.tick)}<span>@${esc(p.acct.handle)}</span>${when ? `<span>· ${when}</span>` : ''}${p.mine ? `<button class="sp-x" data-act="sp-del" data-id="${esc(p.mine.id)}" title="Delete your post">✕</button>` : ''}</div>
      ${p.about || p.rival ? `<div class="sp-about-tag">${p.rival ? `⚔️ About your rivalry with ${esc(lastName(gName(s, p.rival)))}` : `${SOC_EMO[p.about.kind] || '📌'} ${esc(p.about.kicker || '')}${p.about.r ? ' · ' + esc(p.about.r.name) : ''}`}</div>` : ''}
      <p class="sp-txt ${p.fan || p.mine || p.acct.kind === 'driver' ? 'no-caps' : ''}">${socLinkify(esc(p.text))}</p>
      ${p.card ? `<div class="sp-card"><div class="sp-card-t"><span>${esc(p.card.kicker || '')}</span><b>${esc(p.card.headline)}</b></div><div class="sp-card-f">${esc(p.acct.handle)} · ${Math.max(2, Math.round((x?.body?.join(' ').length || 400) / 900))} min read</div></div>` : ''}
      ${p.media?.type === 'pic' ? `<div class="sp-media pic" style="background:${esc(p.media.col || '#222')}"><img src="${esc(p.media.url)}" alt=""></div>` : ''}
      ${(p.videos || []).map(socVideoHtml).join('')}
      ${x ? clipHtml(s, x) : ''}${p.reel ? reelPostHtml(c, s, p) : ''}${p.montage ? mtPostHtml(p.montage) : ''}${p.showdown ? sdPostHtml(p.showdown) : ''}
      ${G.length ? `<div class="sp-gfx">${G.map(gfxSlot).join('')}</div>` : ''}
      ${x ? `<details class="sp-read"><summary>${p.card ? 'Read the article' : 'More'}</summary>${storyHtml(c, s, { ...x, inPost: true })}</details>` : ''}
      <div class="sp-acts"><button data-act="sp-reply" data-id="${esc(p.id)}">💬 ${socNum(st.replies + mine.length)}</button><span>🔁 ${socNum(st.reposts)}</span><button class="${liked ? 'liked' : ''}" data-act="sp-like" data-id="${esc(p.id)}">♥ ${socNum(st.likes + (liked ? 1 : 0))}</button><span>📊 ${socNum(st.views)}</span></div>
      ${ui.socReply === p.id ? `<div class="sp-replybox">${socFace(c, s, PLAYER, 32)}<input id="sp-reply-in" maxlength="280" placeholder="Post your reply"><button class="sp-btn" data-act="sp-comment" data-id="${esc(p.id)}">Reply</button></div>` : ''}
      ${mine.length || reps.length ? `<div class="sp-replies no-caps">${mine.map(m => `<div class="sp-rep">${socFace(c, wearing(s, p.i), PLAYER, 30)}<div><div class="sp-who"><b>${esc(socAcct(c, s, 'me').name)}</b>${socTick('grey')}<span>@${esc(me.handle)}</span><button class="sp-x" data-act="sp-uncomment" data-id="${esc(p.id)}" data-c="${esc(m.id)}">✕</button></div><p class="sp-txt">${esc(m.text)}</p></div></div>`).join('')}
        ${reps.map(rp => rp.acct ? `<div class="sp-rep">${rp.acct.av(30, p.i)}<div><div class="sp-who"><b>${esc(rp.acct.name)}</b>${socTick(rp.acct.tick)}<span>@${esc(rp.acct.handle)}</span></div><p class="sp-txt">${esc(rp.text)}</p></div></div>`
          : `<div class="sp-rep"><span class="sp-av" style="width:30px;height:30px;background:${rp.fan.col}">${esc(rp.fan.init)}</span><div><div class="sp-who"><b>${esc(rp.fan.name)}</b><span>@${esc(rp.fan.handle)}</span></div><p class="sp-txt">${esc(rp.text)}</p></div></div>`).join('')}
        ${st.replies > reps.length ? `<button class="sp-link" data-act="sp-open" data-id="${esc(p.id)}">${open ? 'Show fewer replies' : `Show ${socNum(Math.max(0, st.replies - reps.length))} more replies`}</button>` : ''}</div>` : ''}
    </div></article>`;
}
const socLinkify = (t) => t.replace(/(^|[^&\w])(#[A-Za-z][A-Za-z0-9]*)/g, '$1<span class="sp-tag">$2</span>'); // hashtags start with a letter (not an escaped &#39;)

/* ------------------------------------------------------------------ videos */
// Animated videos made from the results, drawn frame by frame on a canvas: shown in the post, played there, and saved
// as a video file (MP4 where the system can make one, else WebM).
const VID_W = 1080, VID_H = 1350, VID_FPS = 30;
const _vids = new Map();
/**
 * The videos a story gets: the starting grid after qualifying, the Driver of the Day vote, the winner, the champion (only
 * the story that says so, not the lead changing hands), and every graph the story has, animated.
 */
function socVideosFor(c, s, x) {
  const out = [];
  if (x.kind === 'quali' && x.r) { const k = /sprint/i.test(x.kicker || '') ? 'SQ' : 'Q'; if (s.weekends[x.r.id]?.sessions?.[k]?.done) out.push({ type: 'grid', si: s.index, ri: x.i, k }); }
  if (x.kind === 'dotd' && x.dotd) out.push({ type: 'dotd', si: s.index, ri: x.dotd.ri, id: x.subject });
  if (x.kind === 'race' && x.subject) out.push({ type: 'winner', si: s.index, ri: x.i, id: x.subject });
  if (x.kind === 'title' && x.subject && /wdc$/.test(x.id)) out.push({ type: 'champion', si: s.index, ri: x.i, id: x.subject });
  if (x.kind === 'title' && /wcc$/.test(x.id) && x.titleGfx?.ids?.[0]) out.push({ type: 'teamchamp', si: s.index, ri: x.i, id: x.titleGfx.ids[0] });
  if (x.massive && x.titleGfx?.mode === 'pre' && (x.titleGfx.ids || []).length >= 2) out.push({ type: 'showdown', si: s.index, ri: x.i, kind: x.titleGfx.kind, ids: x.titleGfx.ids.slice(0, 4) });
  try { for (const g of storyGfx(s, x)) if (g.type === 'graph') out.push({ type: 'graph', si: s.index, ri: g.ri, mode: g.mode, ids: g.ids || [] }); } catch { /* no graphs */ }
  return out;
}
const VID_DUR = { grid: 9, dotd: 7, winner: 7, champion: 8, standings: 8, graph: 8, teamchamp: 8, showdown: 8 };
/** A video's size: graphs are landscape, like the graphic they come from, and so is the title race. */
const vidSize = (spec) => spec.type === 'graph' || spec.type === 'standings' ? [1920, 1080] : [VID_W, VID_H];
function socVideoHtml(spec) {
  const key = JSON.stringify(spec); _vids.set(key, spec); const [w, h] = vidSize(spec);
  return `<div class="sp-media vid"><canvas class="sp-vid" width="${w}" height="${h}" data-vid="${esc(key)}"></canvas><button class="sp-play" data-act="vid-play" data-vid="${esc(key)}"><span>▶</span></button><span class="sp-vbadge">0:0${VID_DUR[spec.type]}</span></div>
    <div class="sp-vtools"><button class="sp-btn" data-act="vid-save" data-vid="${esc(key)}">⬇ Save video</button><button class="sp-btn ghost" data-act="vid-play" data-vid="${esc(key)}">↻ Play</button><small class="sp-vstat"></small></div>`;
}
/** Draws the last frame of every video on the page as its poster (after the page is drawn). */
function socVideoPosters() {
  document.querySelectorAll('canvas.sp-vid[data-vid]').forEach(async (cv) => { if (cv.dataset.drawn === '1') return; cv.dataset.drawn = '1'; const v = await vidScene(JSON.parse(cv.dataset.vid)); if (v) v.draw(cv.getContext('2d'), v.dur); });
}
/** A video's scene: { dur, draw(g, t) }, its pictures loaded first. */
async function vidScene(spec) {
  const c = career(); const s = c.seasons[spec.si]; if (!s) return null; const r = activeRounds(s)[spec.ri];
  const css = getComputedStyle(document.documentElement); const disp = (css.getPropertyValue('--font-display') || '').trim() || 'Bahnschrift, sans-serif';
  const font = (sz, w = 800) => `${w} ${sz}px ${disp}`;
  const firstFam = state.fonts?.first ? (css.getPropertyValue('--font-first') || '').trim() || null : null; const firstScale = firstFam ? 1.55 : 1;
  if (firstFam) try { await document.fonts.load(`100px ${firstFam}`); } catch { /* drawn in what there is */ } // a canvas only uses a font that's loaded
  const im = async (u) => u ? await loadImg(u) : null;
  const logo = await im(gfxLogoUrl());
  const ease = (t) => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
  const bg = (g, col = '#15151E', VID_W = 1080, VID_H = 1350) => { const gr = g.createLinearGradient(0, 0, 0, VID_H); gr.addColorStop(0, mixHex(col, '#1a1a26', 0.6)); gr.addColorStop(1, '#0b0b12'); g.fillStyle = gr; g.fillRect(0, 0, VID_W, VID_H); g.save(); g.globalAlpha = 0.05; g.fillStyle = '#fff'; for (let x = -VID_H; x < VID_W; x += 90) { g.beginPath(); g.moveTo(x, VID_H); g.lineTo(x + 40, VID_H); g.lineTo(x + 40 + VID_H * 0.5, 0); g.lineTo(x + VID_H * 0.5, 0); g.fill(); } g.restore(); };
  const head = (g, t, title, sub) => { const a = ease(t / 0.6); g.save(); g.globalAlpha = a; if (logo) { const k = Math.min(150 / logo.width, 40 / logo.height); g.drawImage(logo, 60, 50, logo.width * k, logo.height * k); } g.fillStyle = '#fff'; g.font = font(72, 900); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(title, 60 - (1 - a) * 80, 170); g.font = font(30, 600); g.fillStyle = '#B8C0D0'; g.fillText(sub, 60, 215); g.restore(); g.fillStyle = '#E10600'; g.fillRect(60, 238, 260 * a, 8); };
  const lum = (h) => { const x = String(h || '#888').replace('#', ''); return 0.299 * parseInt(x.slice(0, 2), 16) + 0.587 * parseInt(x.slice(2, 4), 16) + 0.114 * parseInt(x.slice(4, 6), 16); };
  const gpU = r ? gpTitle(r).toUpperCase() : '';
  if (spec.type === 'grid') {
    const sd = s.weekends[r.id]?.sessions?.[spec.k]; if (!sd) return null;
    const rows = sd.results.map((x, k) => ({ id: x.d, p: k + 1, lap: x.lap || '', st: x.st, tm: teamAt(s, x.d, spec.ri) || teamOf(s, x.d) }));
    for (const o of rows) { o.ph = await im(await headOfAsync(c, o.id, wearing(s, spec.ri))); o.lg = o.tm ? await im((await oldLogosLoad(s.year), teamLogoUrl(c, o.tm.id, s.year)) || teamLogoUrl(c, teamRoot(o.tm.id))) : null; }
    const n = rows.length, nr = Math.ceil(n / 2), top = 280, rh = (VID_H - top - 60) / nr, colW = 440, xL = 70, xR = 570, per = Math.min(0.3, 6 / n), start = 0.9;
    return { dur: VID_DUR.grid, draw(g, t) {
      bg(g); head(g, t, spec.k === 'SQ' ? 'SPRINT GRID' : 'STARTING GRID', `${gpU} · ROUND ${spec.ri + 1}`);
      for (let k = 0; k < n; k++) { const o = rows[k]; const at = start + (n - 1 - k) * per; const a = ease((t - at) / 0.45); if (a <= 0) continue;
        const right = k % 2 === 1, x = right ? xR : xL, y = top + Math.floor(k / 2) * rh + (right ? rh * 0.5 : 0), ch = rh * 0.78, cy = y + 12; const col = o.tm?.color || '#5E6A82';
        g.save(); g.globalAlpha = a; g.translate((1 - a) * (right ? 300 : -300), 0);
        g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 20, y + 4); g.lineTo(x + colW, y + 4); g.stroke();
        g.fillStyle = col; g.fillRect(x, cy, colW, ch); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, cy, 74, ch);
        g.fillStyle = '#fff'; g.font = font(44, 900); g.textAlign = 'center'; g.fillText(String(o.p), x + 37, cy + ch / 2 + 15);
        if (o.ph) { g.save(); g.beginPath(); g.rect(x + 80, cy, ch, ch); g.clip(); g.drawImage(o.ph, x + 80, cy, ch, ch); g.restore(); }
        g.fillStyle = lum(col) > 170 ? '#15151e' : '#fff'; g.textAlign = 'left'; g.font = font(34, 800); g.fillText(lastName(gName(s, o.id)).toUpperCase(), x + 90 + ch, cy + ch / 2 + 2);
        g.font = font(21, 600); g.globalAlpha = a * 0.85; g.fillText(OUT.includes(o.st) ? o.st : o.lap, x + 90 + ch, cy + ch / 2 + 28); g.globalAlpha = a;
        if (o.lg) { const sz = ch * 0.55, kk = Math.min(sz / o.lg.width, sz / o.lg.height); g.drawImage(o.lg, x + colW - 14 - o.lg.width * kk, cy + (ch - o.lg.height * kk) / 2, o.lg.width * kk, o.lg.height * kk); }
        g.restore();
        if (o.p === 1 && a >= 1) { const pu = 0.5 + 0.5 * Math.sin((t - at) * 6); g.strokeStyle = `rgba(233,196,106,${0.6 + 0.4 * pu})`; g.lineWidth = 6; g.strokeRect(x - 3, cy - 3, colW + 6, ch + 6); } }
      const e = ease((t - (VID_DUR.grid - 1.4)) / 0.5); if (e > 0) { g.save(); g.globalAlpha = e * 0.92; g.fillStyle = '#0d0d14'; g.fillRect(0, VID_H - 150, VID_W, 150); g.globalAlpha = e; g.fillStyle = '#fff'; g.font = font(52, 900); g.textAlign = 'center'; g.fillText(spec.k === 'SQ' ? 'LIGHTS OUT · SPRINT' : 'LIGHTS OUT', VID_W / 2, VID_H - 62); g.restore(); }
    } };
  }
  if (spec.type === 'dotd') {
    const V = dotdVotes(s, spec.ri) || {}; const win = spec.id || (() => { try { return driverOfTheDay(s, spec.ri)?.id; } catch { return null; } })();
    const rows = Object.entries(V).sort((a, b) => (b[0] === win) - (a[0] === win) || b[1] - a[1]).slice(0, 6).map(([id, v]) => ({ id, v, tm: teamOf(s, id) }));
    for (const o of rows) o.ph = await im(await headOfAsync(c, o.id, wearing(s, spec.ri))); const max = rows[0]?.v || 1;
    return { dur: VID_DUR.dotd, draw(g, t) {
      bg(g); head(g, t, 'DRIVER OF THE DAY', `${gpU} · FANS' VOTE`);
      rows.forEach((o, k) => { const y = 330 + k * 150; const a = ease((t - 0.8 - k * 0.15) / 0.5); if (a <= 0) return; const grow = ease((t - 1.4) / 2.8); const pct = o.v * grow; const col = o.tm?.color || '#5E6A82';
        g.save(); g.globalAlpha = a; if (o.ph) { g.save(); g.beginPath(); g.arc(120, y + 50, 50, 0, Math.PI * 2); g.clip(); g.fillStyle = col; g.fillRect(70, y, 100, 100); g.drawImage(o.ph, 70, y, 100, 100); g.restore(); }
        g.fillStyle = '#fff'; g.font = font(36, 800); g.textAlign = 'left'; g.fillText(lastName(gName(s, o.id)).toUpperCase(), 200, y + 32);
        g.fillStyle = '#2A2A34'; g.fillRect(200, y + 50, 760, 42); g.fillStyle = k === 0 && grow >= 1 ? '#E9C46A' : col; g.fillRect(200, y + 50, 760 * (pct / max) * 0.98, 42);
        g.fillStyle = '#fff'; g.font = font(40, 900); g.textAlign = 'right'; g.fillText(`${Math.round(pct * 1000) / 10}%`, 1010, y + 32); g.restore(); });
      const e = ease((t - 4.8) / 0.6); if (e > 0 && rows[0]) { g.save(); g.globalAlpha = e; g.fillStyle = '#E9C46A'; g.font = font(54, 900); g.textAlign = 'center'; g.fillText(`${lastName(gName(s, rows[0].id)).toUpperCase()} WINS THE VOTE`, VID_W / 2, VID_H - 90); g.restore(); }
    } };
  }
  if (spec.type === 'winner' || spec.type === 'champion') {
    const tm = teamOf(s, spec.id); const col = tm?.color || '#E10600'; const b = await gfxBody(c, spec.id, wearing(s, spec.ri), dmPosed(spec.type === 'champion' ? 'champ' : 'win', `${s.index}-${activeRounds(s)[spec.ri]?.id}-R`), spec.type === 'champion' ? DM_CUP_TITLE : dmCup(activeRounds(s)[spec.ri])); const body = await im(b?.url), stands = b?.stands;
    // how tall they stand and where the top of the head is: raised arms and a trophy stay below the headline
    const box = stands && await gfxBodyBox(b.url), over = box ? (stands.top - box.y) / stands.h : 0; let tall = 1060; while (tall > 780 && over * tall + 245 > 560) tall -= 10; const headY = Math.max(385, over * tall + 245);
    const num = s.drivers[spec.id]?.number;
    const [fn, ln] = nameParts(gName(s, spec.id)); const champ = spec.type === 'champion';
    const bgc = champ ? '#C9A227' : col; // the champion's video is gold, a winner's in their team's colour
    // a line of text no wider than the frame: smaller until it fits
    const fitFont = (g, txt, size, weight, max = VID_W - 100) => { let z = size; g.font = font(z, weight); while (z > 18 && g.measureText(txt).width > max) { z -= 4; g.font = font(z, weight); } return z; };
    return { dur: VID_DUR[spec.type], draw(g, t) {
      const gr = g.createRadialGradient(VID_W / 2, 600, 80, VID_W / 2, 700, 1100); gr.addColorStop(0, mixHex(bgc, '#FFFFFF', champ ? 0.35 : 0.15)); gr.addColorStop(0.55, bgc); gr.addColorStop(1, mixHex(bgc, '#000000', 0.6)); g.fillStyle = gr; g.fillRect(0, 0, VID_W, VID_H);
      // light streaks sweeping across
      g.save(); g.globalAlpha = champ ? 0.16 : 0.12; g.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { const x = ((t * 500 + k * 260) % (VID_W + 600)) - 300; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 70, 0); g.lineTo(x - 330, VID_H); g.lineTo(x - 400, VID_H); g.fill(); } g.restore();
      // the number, huge, behind
      const nA = ease((t - 0.2) / 0.8); g.save(); g.globalAlpha = 0.18 * nA; g.fillStyle = '#000'; g.font = font(760, 900); g.textAlign = 'center'; g.fillText(String(num ?? ''), VID_W / 2, 980 + (1 - nA) * 80); g.restore();
      if (body) { const a = ease((t - 0.5) / 0.9); const h = stands ? tall * body.height / stands.h : 1150, w = body.width * (h / body.height); g.save(); g.globalAlpha = a; g.drawImage(body, VID_W / 2 - w * (stands ? stands.cx / body.width : 0.5), (stands ? headY - stands.top * h / body.height : 230) + (1 - a) * 120, w, h); g.restore(); }
      const sh = g.createLinearGradient(0, 860, 0, VID_H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.85)'); g.fillStyle = sh; g.fillRect(0, 860, VID_W, VID_H - 860);
      if (logo) { const k = Math.min(160 / logo.width, 44 / logo.height); g.drawImage(logo, 60, 56, logo.width * k, logo.height * k); }
      const big = ease((t - 1.4) / 0.5); const head = champ ? 'WORLD CHAMPION' : 'WINNER';
      g.save(); g.globalAlpha = big; g.translate(VID_W / 2, 210); g.scale(0.8 + 0.2 * big, 0.8 + 0.2 * big); fitFont(g, head, champ ? 118 : 140, 900); g.fillStyle = champ ? '#FFF4CF' : '#fff'; if (champ) { g.shadowColor = 'rgba(80,55,0,.55)'; g.shadowBlur = 18; } g.textAlign = 'center'; g.fillText(head, 0, 0); g.restore();
      const nm = ease((t - 2.2) / 0.6); g.save(); g.globalAlpha = nm; g.textAlign = 'center'; g.fillStyle = '#fff'; fitFont(g, ln.toUpperCase(), 120, 900); g.fillText(ln.toUpperCase(), VID_W / 2, 1230 + (1 - nm) * 40);
      // the first name over it, in the team's colour with a shadow (your first-name font when you have one, overlapping the surname's top)
      if (fn) { g.save(); g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 16; g.shadowOffsetY = 3; g.fillStyle = col;
        if (firstFam) { g.translate(VID_W / 2, 1148 + (1 - nm) * 40); g.rotate(-0.06); g.font = `400 ${Math.round(92 * firstScale)}px ${firstFam}`; g.fillText(fn, 0, 0); }
        else { fitFont(g, fn.toUpperCase(), 48, 700); g.fillText(fn.toUpperCase(), VID_W / 2, 1122 + (1 - nm) * 40); }
        g.restore(); }
      g.restore();
      const sub = ease((t - 3) / 0.6); const line = champ ? `${s.year} FORMULA 1 SEASON · ${(tm?.name || '').toUpperCase()}` : `${gpU} · ${(tm?.name || '').toUpperCase()}`;
      g.save(); g.globalAlpha = sub; g.fillStyle = '#E8ECF4'; fitFont(g, line, 34, 700); g.textAlign = 'center'; g.fillText(line, VID_W / 2, 1295); g.restore();
    } };
  }
  // constructors' champions: gold, the car, the logo, the team and its drivers
  if (spec.type === 'teamchamp') {
    const tm = s.teams.find(t => t.id === spec.id) || teamMeta(c, spec.id); const car = await im(await carPhotoReady(c, spec.id)); const lg = await im((await oldLogosLoad(s.year), teamLogoUrl(c, spec.id, s.year)) || teamLogoUrl(c, teamRoot(spec.id)));
    const drv = (tm?.drivers || []).filter(Boolean).slice(0, 2); const faces = []; for (const d of drv) faces.push(await im(await headOfAsync(c, d, wearing(s, spec.ri))));
    const fitFont = (g, txt, size, weight, max = VID_W - 100) => { let z = size; g.font = font(z, weight); while (z > 18 && g.measureText(txt).width > max) { z -= 4; g.font = font(z, weight); } };
    return { dur: VID_DUR.teamchamp, draw(g, t) {
      const gr = g.createRadialGradient(VID_W / 2, 620, 80, VID_W / 2, 700, 1100); gr.addColorStop(0, '#F6E3A1'); gr.addColorStop(0.5, '#C9A227'); gr.addColorStop(1, '#5A4710'); g.fillStyle = gr; g.fillRect(0, 0, VID_W, VID_H);
      g.save(); g.globalAlpha = 0.16; g.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { const x = ((t * 500 + k * 260) % (VID_W + 600)) - 300; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 70, 0); g.lineTo(x - 330, VID_H); g.lineTo(x - 400, VID_H); g.fill(); } g.restore();
      if (logo) { const k = Math.min(160 / logo.width, 44 / logo.height); g.drawImage(logo, 60, 56, logo.width * k, logo.height * k); }
      const h = ease((t - 0.3) / 0.6); g.save(); g.globalAlpha = h; g.textAlign = 'center'; g.fillStyle = '#FFF4CF'; g.shadowColor = 'rgba(80,55,0,.55)'; g.shadowBlur = 18; fitFont(g, 'CONSTRUCTORS’', 96, 900); g.fillText('CONSTRUCTORS’', VID_W / 2, 210); fitFont(g, 'CHAMPIONS', 130, 900); g.fillText('CHAMPIONS', VID_W / 2, 330); g.restore();
      if (lg) { const a = ease((t - 0.9) / 0.6); const z = 170 * (0.7 + 0.3 * a), k = Math.min(z / lg.width, z / lg.height); g.save(); g.globalAlpha = a; g.drawImage(lg, VID_W / 2 - lg.width * k / 2, 400, lg.width * k, lg.height * k); g.restore(); }
      if (car) { const a = ease((t - 1.4) / 0.9); const w = 1000, hh = car.height * (w / car.width); g.save(); g.globalAlpha = a; g.drawImage(car, VID_W / 2 - w / 2 + (1 - a) * -500, 560, w, hh); g.restore(); }
      const n = ease((t - 2.4) / 0.6); g.save(); g.globalAlpha = n; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12; fitFont(g, (tm?.name || '').toUpperCase(), 92, 900); g.fillText((tm?.name || '').toUpperCase(), VID_W / 2, 1060); g.restore();
      drv.forEach((d, k) => { const a = ease((t - 3.2 - k * 0.25) / 0.5); if (a <= 0) return; const x = VID_W / 2 + (k ? 60 : -60) + (k ? 0 : -300); g.save(); g.globalAlpha = a; const f = faces[k]; if (f) { g.save(); g.beginPath(); g.arc(x + 45, 1160, 45, 0, Math.PI * 2); g.clip(); g.fillStyle = tm?.color || '#333'; g.fillRect(x, 1115, 90, 90); g.drawImage(f, x, 1115, 90, 90); g.restore(); } g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(26, 600); g.fillText(nameParts(gName(s, d))[0].toUpperCase(), x + 105, 1150); g.font = font(36, 900); g.fillText(lastName(gName(s, d)).toUpperCase(), x + 105, 1188); g.restore(); });
      const y = ease((t - 4) / 0.6); g.save(); g.globalAlpha = y; g.textAlign = 'center'; g.fillStyle = '#2b2205'; g.font = font(34, 800); g.fillText(`${s.year} FORMULA 1 SEASON`, VID_W / 2, 1290); g.restore();
    } };
  }
  // a title showdown going into the last race: the contenders side by side, their points and the gaps
  if (spec.type === 'showdown') {
    const team = spec.kind === 'team'; const m = titleMath(s, team ? 'team' : 'driver', spec.ri); const rows = spec.ids.map(id => m.rows.find(x => x.id === id)).filter(Boolean);
    for (const o of rows) { if (team) { o.tm = s.teams.find(t => t.id === o.id); o.pic = await im(await carPhotoReady(c, o.id)); o.lg = await im((await oldLogosLoad(s.year), teamLogoUrl(c, o.id, s.year)) || teamLogoUrl(c, teamRoot(o.id))); } else { o.tm = teamOf(s, o.id); o.pic = await im((await modelPicReady(c, o.id, wearing(s, spec.ri)) || bodyFor(c, o.id, s))?.url); } }
    const n = rows.length; const lead = rows[0]?.pts || 0; const fitFont = (g, txt, size, weight, max) => { let z = size; g.font = font(z, weight); while (z > 14 && g.measureText(txt).width > max) { z -= 2; g.font = font(z, weight); } };
    return { dur: VID_DUR.showdown, draw(g, t) {
      g.fillStyle = '#0d0d14'; g.fillRect(0, 0, VID_W, VID_H); const w = VID_W / n;
      rows.forEach((o, k) => { const col = o.tm?.color || '#5E6A82'; const a = ease((t - 0.6 - k * 0.3) / 0.7); if (a <= 0) return;
        const x = k * w; const gr = g.createLinearGradient(0, 0, 0, VID_H); gr.addColorStop(0, mixHex(col, '#000000', 0.2)); gr.addColorStop(0.7, mixHex(col, '#000000', 0.75)); gr.addColorStop(1, '#0d0d14');
        g.save(); g.globalAlpha = a; g.beginPath(); g.rect(x, 0, w, VID_H); g.clip(); g.fillStyle = gr; g.fillRect(x, 0, w, VID_H);
        if (o.pic) { if (team) { const ww = w * 1.1, hh = o.pic.height * (ww / o.pic.width); g.drawImage(o.pic, x + w / 2 - ww / 2, 600, ww, hh); if (o.lg) { const z = Math.min(140, w * 0.5), kk = Math.min(z / o.lg.width, z / o.lg.height); g.drawImage(o.lg, x + w / 2 - o.lg.width * kk / 2, 360, o.lg.width * kk, o.lg.height * kk); } }
          else { const hh = 1100, ww = o.pic.width * (hh / o.pic.height); g.drawImage(o.pic, x + w / 2 - ww / 2, 300 + (1 - a) * 120, ww, hh); } }
        const sh = g.createLinearGradient(0, 860, 0, VID_H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.9)'); g.fillStyle = sh; g.fillRect(x, 860, w, VID_H - 860);
        g.restore();
        const ta = ease((t - 2 - k * 0.2) / 0.5); g.save(); g.globalAlpha = ta; g.textAlign = 'center'; g.fillStyle = '#fff';
        const nm = team ? (o.tm?.name || o.name || '').toUpperCase() : lastName(gName(s, o.id)).toUpperCase(); fitFont(g, nm, 64, 900, w - 30); g.fillText(nm, x + w / 2, 1130);
        g.font = font(46, 900); g.fillStyle = k === 0 ? '#F3D98B' : '#fff'; g.fillText(`${fmtPts(o.pts)} PTS`, x + w / 2, 1195);
        g.font = font(28, 700); g.fillStyle = '#C9CFDC'; g.fillText(k === 0 ? 'LEADS' : `−${fmtPts(lead - o.pts)}`, x + w / 2, 1240); g.restore(); });
      // the heading over everyone
      const h = ease(t / 0.6); g.save(); g.globalAlpha = h; g.fillStyle = 'rgba(13,13,20,.65)'; g.fillRect(0, 0, VID_W, 270); if (logo) { const k = Math.min(150 / logo.width, 40 / logo.height); g.drawImage(logo, 60, 50, logo.width * k, logo.height * k); }
      g.fillStyle = '#fff'; g.textAlign = 'left'; fitFont(g, team ? 'CONSTRUCTORS’ SHOWDOWN' : 'TITLE SHOWDOWN', 80, 900, VID_W - 120); g.fillText(team ? 'CONSTRUCTORS’ SHOWDOWN' : 'TITLE SHOWDOWN', 60, 175); g.font = font(30, 600); g.fillStyle = '#B8C0D0'; g.fillText(`${gpU} · ONE RACE · ${n} ${team ? 'TEAMS' : 'DRIVERS'}`, 60, 225); g.restore();
      g.fillStyle = '#E10600'; g.fillRect(60, 245, 260 * h, 8);
      const v = ease((t - 4.6) / 0.5); if (v > 0) { g.save(); g.globalAlpha = v; g.fillStyle = '#E10600'; g.font = font(130, 900); g.textAlign = 'center'; for (let k = 1; k < n; k++) g.fillText('V', k * w, 780); g.restore(); }
    } };
  }
  if (spec.type === 'graph') {
    const gs = { type: 'graph', si: spec.si, ri: spec.ri, mode: spec.mode, ids: spec.ids }; const parts = {}; const base = await drawGraphic(gs, parts); if (!base || !parts.lines) return null;
    const W = base.width, H = base.height; const top = 250; const kits = new WeakMap(); const kit = (g) => { if (!kits.has(g)) kits.set(g, gfxKit(g)); return kits.get(g); };
    return { dur: VID_DUR.graph, draw(g, t) {
      g.fillStyle = '#121218'; g.fillRect(0, 0, W, H);
      const h = ease(t / 0.7); g.save(); g.globalAlpha = h; g.drawImage(base, 0, 0, W, top, 0, 0, W, top); g.restore();
      // the axes and grid, then every line drawn race by race over them, then the names one after the other
      g.save(); g.globalAlpha = Math.min(1, t / 0.8); g.drawImage(base, 0, top, W, H - top, 0, top, W, H - top); g.restore();
      const p = t <= 0.8 ? 0 : Math.min(1, (t - 0.8) / 4.9); g.save(); g.globalAlpha = Math.min(1, t / 0.8); parts.lines(g, kit(g), p * p * (3 - 2 * p), (q) => ease((t - 5.7 - q * 0.18) / 0.5)); g.restore();
    } };
  }
  if (spec.type === 'standings') {
    // who's on it: the drivers who can still win the title; the race that decides it, everyone who could win it going in;
    // the races after it's settled, the top three
    const upto = spec.ri + 1; const after = titleMath(s, 'driver', upto), before = titleMath(s, 'driver', spec.ri);
    let ids = (!after.decided ? after.rows.filter(x => x.alive) : !before.decided ? before.rows.filter(x => x.alive) : after.rows.slice(0, 3)).slice(0, 6).map(x => x.id);
    if (ids.length < 2) ids = after.rows.slice(0, 3).map(x => x.id);
    const series = ids.map(id => ({ id, col: teamOf(s, id)?.color || '#888', v: [0] })); for (let k = 1; k <= upto; k++) { const st = seasonStats(s, k); series.forEach(o => o.v.push(st[o.id]?.pts || 0)); }
    const same = {}; series.forEach(o => { same[o.col] = (same[o.col] || 0) + 1; o.dash = same[o.col] > 1; });
    for (const o of series) o.ph = await im(await headOfAsync(c, o.id, wearing(s, spec.ri)));
    const maxV = Math.max(1, ...series.flatMap(o => o.v)); const [W, H] = vidSize(spec); const X0 = 130, X1 = 1500, Y0 = 990, Y1 = 320;
    return { dur: VID_DUR.standings, draw(g, t) {
      bg(g, undefined, W, H); head(g, t, 'THE TITLE RACE', `${s.year} · AFTER ROUND ${upto}${r ? ' · ' + gpU : ''}`);
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { const y = Y0 - (Y0 - Y1) * k / 4; g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); g.fillStyle = '#7C8293'; g.font = font(26, 600); g.textAlign = 'right'; g.fillText(String(Math.round(maxV * k / 4)), X0 - 16, y + 9); }
      const prog = ease((t - 0.8) / 5.2) * upto; // rounds drawn so far
      series.forEach(o => { g.save(); g.strokeStyle = o.col; g.lineWidth = 7; g.lineJoin = 'round'; if (o.dash) g.setLineDash([18, 12]); g.beginPath(); let lx = X0, ly = Y0;
        for (let k = 0; k <= upto; k++) { if (k > prog + 1) break; const f = Math.min(1, prog - k + 1); const xk = X0 + (X1 - X0) * k / Math.max(1, upto), yk = Y0 - (Y0 - Y1) * o.v[k] / maxV; const x = k === 0 ? xk : lx + (xk - lx) * f, y = k === 0 ? yk : ly + (yk - ly) * f; if (k === 0) g.moveTo(x, y); else g.lineTo(x, y); lx = x; ly = y; if (f < 1) break; }
        g.stroke(); g.restore(); o.end = [lx, ly]; });
      // the leaders' faces at the ends of their lines, then the order
      const placed = series.map(o => ({ o, y: o.end[1] })).sort((a, b) => a.y - b.y); let last = -99; placed.forEach(p => { p.y = Math.max(p.y, last + 96); last = p.y; }); let cap = Y0; for (const p of placed.slice().reverse()) { p.y = Math.min(p.y, cap); cap = p.y - 96; } // (apart, and never past the foot of the graph)
      placed.forEach(({ o, y }) => { const [x] = o.end; g.save(); g.beginPath(); g.arc(x, o.end[1], 10, 0, Math.PI * 2); g.fillStyle = o.col; g.fill(); if (o.ph) { g.beginPath(); g.arc(X1 + 90, y, 42, 0, Math.PI * 2); g.closePath(); g.save(); g.clip(); g.fillStyle = o.col; g.fillRect(X1 + 48, y - 42, 84, 84); g.drawImage(o.ph, X1 + 48, y - 42, 84, 84); g.restore(); } g.fillStyle = '#fff'; g.font = font(36, 800); g.textAlign = 'left'; const q = Math.min(upto, Math.floor(prog + 1e-6)); const cur = Math.round(o.v[q] + ((o.v[q + 1] ?? o.v[q]) - o.v[q]) * (prog - q)); const nm = lastName(gName(s, o.id)).toUpperCase(); g.fillText(nm, X1 + 148, y - 2, W - X1 - 168); g.fillStyle = '#B8C0D0'; g.font = font(30, 700); g.fillText(`${cur} PTS`, X1 + 148, y + 34); g.restore(); });
    } };
  }
  return null;
}
/** Plays a video in its post. */
async function vidPlay(key, el) {
  // the copy that was clicked: the same video can be in the feed more than once
  const box = el?.closest('.sp-media') || el?.closest('.sp-vtools')?.previousElementSibling; const cv = box?.querySelector('canvas.sp-vid'); if (!cv) return; const v = await vidScene(JSON.parse(key)); if (!v) return;
  const btn = cv.parentElement.querySelector('.sp-play'); if (btn) btn.style.display = 'none'; const badge = cv.parentElement.querySelector('.sp-vbadge');
  const g = cv.getContext('2d'); const t0 = performance.now();
  const step = (now) => { const t = (now - t0) / 1000; v.draw(g, Math.min(t, v.dur)); if (badge) badge.textContent = `0:0${Math.max(0, Math.ceil(v.dur - t))}`; if (t < v.dur && cv.isConnected) requestAnimationFrame(step); else if (btn) btn.style.display = ''; };
  requestAnimationFrame(step);
}
/** Records a video frame by frame and saves it (MP4 where the system can, else WebM). */
async function vidSave(key, el) {
  const spec = JSON.parse(key); const v = await vidScene(spec); if (!v) return;
  const stat = el?.closest('.sp-vtools')?.querySelector('.sp-vstat');
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t));
  if (!type) { toast('Videos can’t be made on this device'); return; }
  const cv = document.createElement('canvas'); [cv.width, cv.height] = vidSize(spec); const g = cv.getContext('2d');
  const stream = cv.captureStream(0); const tr = stream.getVideoTracks()[0]; const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 }); const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data); const done = new Promise(res => { rec.onstop = res; }); rec.start();
  const n = Math.round(v.dur * VID_FPS);
  for (let f = 0; f <= n; f++) { v.draw(g, f / VID_FPS); tr.requestFrame(); if (stat) stat.textContent = `Making the video… ${Math.round(f / n * 100)}%`; await new Promise(res => setTimeout(res, 1000 / VID_FPS)); }
  rec.stop(); await done;
  const blob = new Blob(parts, { type }); const c = career(); const s = c.seasons[spec.si]; const r = activeRounds(s)[spec.ri];
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `pitwall-${s.year}-r${spec.ri + 1}-${spec.type}${r ? '-' + socHandle(r.name) : ''}.${type.includes('mp4') ? 'mp4' : 'webm'}`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  if (stat) stat.textContent = `Saved · ${(blob.size / 1e6).toFixed(1)} MB`;
}

/* ----------------------------------------------------------------- actions */
const SOC_ACTIONS = {
  'sp-nav'(el) { const v = el.dataset.v; ui.socProfile = v === 'home' ? null : v === 'prof:me' ? 'driver:' + PLAYER : v.replace(/^prof:/, ''); ui.socMore = 40; render(); document.querySelector('.sp-feed')?.scrollIntoView(); },
  'sp-filter'(el) { ui.socFilter = el.dataset.v; ui.socMore = 40; render(); },
  'sp-fans'() { (state.prefs ||= {}).socNoFans = !(state.prefs.socNoFans === true); store.save(); render(); },
  'sp-more'() { ui.socMore = (ui.socMore || 40) + 40; render(); },
  'sp-open'(el) { (ui.socOpen ||= {})[el.dataset.id] = !ui.socOpen[el.dataset.id]; render(); },
  'sp-like'(el) { const m = socMe(career()); if (m.likes[el.dataset.id]) delete m.likes[el.dataset.id]; else m.likes[el.dataset.id] = 1; store.save(); render(); },
  'sp-reply'(el) { ui.socReply = ui.socReply === el.dataset.id ? null : el.dataset.id; render(); setTimeout(() => document.getElementById('sp-reply-in')?.focus(), 0); },
  'sp-comment'(el) { const t = document.getElementById('sp-reply-in')?.value.trim(); if (!t) return; const m = socMe(career()); (m.comments[el.dataset.id] ||= []).push({ id: Date.now().toString(36), text: t }); ui.socReply = null; store.save(); render(); },
  'sp-uncomment'(el) { const m = socMe(career()); m.comments[el.dataset.id] = (m.comments[el.dataset.id] || []).filter(x => x.id !== el.dataset.c); store.save(); render(); },
  'sp-post'() {
    const t = document.getElementById('sp-new')?.value.trim(); if (!t) return; const c = career(); const s = curSeason();
    // it goes on top of the feed as it is now, with the round it's in
    const top = socPosts(c, s)[0]; const ri = top ? top.i : -1; const seq = (top ? top.seq : -1) + 0.001;
    const ab = document.getElementById('sp-about')?.value || ''; const about = ab.startsWith('st:') ? { story: ab.slice(3) } : ab.startsWith('rv:') ? { rival: ab.slice(3) } : null;
    const m = socMe(c); m.posts.push({ id: Date.now().toString(36), text: t, si: s.index, ri, seq, ...(about ? { about } : {}) }); ui.socDraft = ''; store.save(); render();
  },
  'sp-del'(el) { const m = socMe(career()); m.posts = m.posts.filter(x => x.id !== el.dataset.id); store.save(); render(); },
  'sp-classic'() { ui.storiesClassic = true; render(); },
  'sp-modern'() { ui.storiesClassic = false; render(); },
  'vid-play'(el) { vidPlay(el.dataset.vid, el); },
  'vid-save'(el) { vidSave(el.dataset.vid, el); },
  'sp-logo-clear'() { (state.social ||= {}).logo = null; store.save(); render(); },
  'sp-reset'() { state.social = {}; store.save(); render(); },
};
const SOC_CHANGES = {
  // a new rivalry from the post box: your words wait while you start it
  'sp-about'(el) { if (el.value !== 'rv-new') return; ui.socDraft = document.getElementById('sp-new')?.value || ''; el.value = ''; rivalryModal(); },
  'sp-bio'(el) { socMe(career()).bio = el.value.slice(0, 160); store.save(); },
  'sp-handle'(el) { const h = el.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24); if (h) { socMe(career()).handle = h; store.save(); render(); } },
  'sp-cfg'(el) { (state.social ||= {})[el.dataset.k] = el.value; store.save(); render(); },
  'sp-logo'(el) { const f = el.files?.[0]; if (!f) return; readImage(f, { max: 256 }).then(u => { (state.social ||= {}).logo = u; store.save(); render(); }).catch(e => toast(e.message)); },
};
/** Settings → Social platform: its name, logo, colour and font. */
function socSettingsPanel() {
  const g = socCfg();
  return `<div class="panel"><div class="panel-h"><h2>Social platform</h2><span class="muted" style="font-size:12px">Stories, as your own social network</span></div><div class="panel-b stack">
    <div class="form-grid">
      <label class="field"><span>Name</span><input data-ch="sp-cfg" data-k="name" value="${esc(g.name)}" maxlength="24"></label>
      <label class="field"><span>Colour</span><input type="color" data-ch="sp-cfg" data-k="color" value="${esc(g.color)}"></label>
      <label class="field"><span>Font</span><select data-ch="sp-cfg" data-k="font">${[['', 'The app’s own'], ['"Segoe UI", system-ui, sans-serif', 'Segoe UI'], ['"Bahnschrift", sans-serif', 'Bahnschrift'], ['Georgia, serif', 'Georgia'], ['"Trebuchet MS", sans-serif', 'Trebuchet'], ['"Courier New", monospace', 'Courier'], ['"Comic Sans MS", cursive', 'Comic Sans']].map(([v, l]) => `<option value="${esc(v)}" ${g.font === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="field"><span>Logo</span><div class="row">${g.logo ? `<img src="${esc(g.logo)}" alt="" style="width:36px;height:36px;border-radius:9px;object-fit:cover">` : `<span class="sp-logo def" style="--sp:${esc(g.color)}">${SOC_LOGO}</span>`}<label class="btn sm file-btn">${ICON.camera} ${g.logo ? 'Replace' : 'Upload'}<input type="file" accept="image/*" data-ch="sp-logo" hidden></label>${g.logo ? '<button class="btn sm ghost danger" data-act="sp-logo-clear">Remove</button>' : ''}</div></div>
    </div>
    <div class="row"><button class="btn sm ghost" data-act="sp-reset">Back to boxbox</button><span class="muted" style="font-size:12px">Your bio, handle and posts are on your profile in Stories.</span></div>
  </div></div>`;
}
