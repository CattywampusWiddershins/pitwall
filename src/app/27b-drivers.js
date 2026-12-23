/* Pitwall — Drivers' pictures from F1 25: a head, a team's race suit and a stance from the game on this PC, drawn as a full-body picture and a chest-up one, and the Editor's Driver tab. Part of the renderer. */
'use strict';
/*
  driver-models.js (the main process) reads the models and puts them in their stance; this draws them. Every picture is
  made the first time it is needed and kept as a file in the data folder, so the save only holds the choices:
  state.driverModels = { on, list: { driver: { head, cap, off } }, uses, turn, light }. The last three are shared by every
  driver: which poses are used where (uses: one for the full body, one for the chest-up, any number for wins, titles and
  poles), how far each is turned (turn: 'full|pose' and 'head|pose', in degrees; until it's dragged, the face looks at the
  camera) and the light (dmLight).

  The suit is never picked: it comes from the career. A driver wears the team they drove for in the season (and at the
  race) being shown, in that year's suit: the game has 2024, 2025 and 2026, so earlier years wear 2024's and later ones
  2026's. Teams the game has no suit for (My Team, yours, the old names) get the game's plain suit in their colours.
  Older seasons (2014–2024) installed as F1 25 add-ons with the SWOFTY launcher say what each driver wore that year
  (dmKit): their own suit when they drove for that team, else the team's that year.
  Faces: the game's own first, then those add-ons bring (More Driver Models and the season add-ons: drivers from 2014 on
  the game left out, SW.heads). Most of those have no hair, so they wear the team's cap unless the driver's switch says
  otherwise: the season suit's own cap, else the same team's from the nearest other season (dmCaps), else one in its colours.
  wearing() says when, or which move is being announced: a driver announced by a new team wears its colours in the
  announcement, and goes on in their own until they have actually moved.

  A driver the game has no face for wears a black helmet.
*/
const DM = { opt: null, optWait: null, pics: new Map(), q: [], busy: false, R: null, env: null, tab: null, cur: null, wait: null, jobs: 0 };
const DM_V = 5; // the look of the pictures: raised, they're made again
const dmApi = () => window.api?.drivers || window.__dmStub || null; // (__dmStub: the browser copy's stand-in, for testing)
const dmCfg = () => state.driverModels || {};
const dmSet = () => { const d = (state.driverModels ||= { on: false }); d.list ||= {}; return d; };
// after a dot in a pose's name, the look on their face
// the ones from the trophy ceremony, with the trophy in hand (dmCup says which)
const DM_LIFT = [['t05-100', 'Trophy up, both arms aloft'], ['t01-150', 'Trophy up in one hand'], ['t04-170', 'Trophy lifted in both hands'], ['t05-50', 'Trophy in front, smiling down at it'], ['t03-90', 'Holding the trophy'], ['t03-155', 'Trophy in hand, thumbs up'], ['t02-90', 'Trophy in hand, hand on heart'], ['t02-115', 'Trophy in hand, blowing a kiss']].map(([p, n]) => [p + '.happy', n]);
const DM_RAISED = DM_LIFT.slice(0, 3).map(x => x[0]), DM_HELD = DM_LIFT.slice(3).map(x => x[0]);
const DM_POSES = [
  ['Standing', [['happy_pose03_idle01', 'Hands crossed'], ['happy_pose03_idle01.smile_lips_closed', 'Hands crossed, smiling'], ['happy_pose02_idle01', 'Hands on hips'], ['happy_pose02_idle01.happy', 'Hands on hips, smiling'], ['happy_pose01_idle01', 'Arms by the side'], ['happy_pose01_idle01.happy', 'Arms by the side, smiling'], ['happy_pose05_idle01', 'Hands behind the back'], ['happy_pose04_idle01', 'Arms folded'], ['happy_pose07_idle01', 'Hands together'], ['happy_pose06_idle01', 'Rubbing hands'], ['happy_pose08_idle01', 'Thinking']]],
  ['With the trophy', DM_LIFT]];
const DM_ALL = DM_POSES.flatMap(([, L]) => L), DM_POSE = DM_ALL[0][0], dmPoseName = (p) => DM_ALL.find(x => x[0] === p)?.[1] || 'Pose';
const DM_USES = [['full', 'Full body', 'Full-body pictures: pages, cards and graphics. With more than one ticked, each driver gets one at random'], ['head', 'Profile', 'Chest-up pictures: lists, tables and small cards. With more than one ticked, each driver gets one at random'], ['win', 'Win', 'Race win graphics: one of these, at random'], ['champ', 'Champion', 'Championship graphics: one of these in front, with the drivers’ trophy, and the season’s wins behind'], ['pole', 'Pole', 'Pole graphics: one of these, at random']];
const DM_USED = { full: [DM_POSE], head: [DM_POSE], win: ['t05-100.happy', 't01-150.happy', 't04-170.happy', 't05-50.happy', 't03-90.happy', 't03-155.happy'], champ: DM_HELD, pole: ['happy_pose02_idle01.happy', 'happy_pose03_idle01.smile_lips_closed', 'happy_pose01_idle01.happy', 't02-90.happy'] };
/** The poses ticked for something. */
function dmUse(k) {
  const v = [].concat(dmCfg().uses?.[k] ?? (k === 'full' || k === 'head' ? dmCfg().pose : null) ?? DM_USED[k]), L = v.filter(p => DM_ALL.some(x => x[0] === p));
  return L.length || !v.length && k !== 'full' && k !== 'head' ? L : DM_USED[k]; // (all of them poses that are gone: the usual ones)
}
/** A driver's own pose for the full body or the profile: one of the ticked ones, at random but always the same one for them (until the grid is made again). */
function dmPoseOf(k, c, id) { const L = dmUse(k); return L.length < 2 ? L[0] : L[Math.floor(seeded(`${bodyKey(c, id)}-${k}-${dmCfg().roll || 0}`)() * L.length)]; }

/*
  The trophies. The game has one for nearly every Grand Prix, with its country's ribbon: a win shows that race's. A
  circuit without one gets its country's, and the rest the game's Grand Prix cup; a title has the championship's own trophy.
*/
const DM_CUPS = { aus: 'mel', chn: 'sha', jpn: 'suz', bhr: 'bah', sau: 'jed', mia: 'mia', emi: 'imo', mon: 'mon', esp: 'cat', can: 'mot', aut: 'aus', gbr: 'sil', bel: 'spa', hun: 'hun', ned: 'zan', ita: 'moz', aze: 'bak', sgp: 'sin', usa: 'tex', mex: 'mex', bra: 'bra', lvg: 'tex', qat: 'los', abu: 'abu', mad: 'cat', por: 'por', fra: 'pau' };
const DM_CUP_GP = 'trophy_grand_prix_a', DM_CUP_TITLE = 'trophy_f1_career_championship_a';
/** The trophy for winning a round. */
function dmCup(r) { const t = trackOf(r), k = DM_CUPS[t] || DM_CUPS[Object.keys(DM_CUPS).find(x => D.TRACKS[x] && D.TRACKS[x].country === D.TRACKS[t]?.country)]; return k ? `trophy_country_career_champion_${k}_a` : DM_CUP_GP; }
/** A driver's look in a pose, with the trophy when it's one that holds it. */
const dmHolding = (sp, pose, cup) => ({ ...sp, pose, trophy: (/^t\d/.test(pose) && cup) || null });

// ---- who looks like whom
const dmPlain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z]/g, '');
const DM_SAME = { carlossainz: 'carlos_sainz-jr', kimiantonelli: 'andrea-kimi_antonelli', alexanderalbon: 'alex_albon', zhouguanyu: 'guanyu_zhou', emersonfittipaldijr: 'emmo_fittipaldi-jr', calliemayer: 'callie_mayer_malerig', alexanderdunne: 'alex_dunne', andreakimiantonelli: 'andrea-kimi_antonelli', josepmariamarti: 'pepe_marti', nyckdevries: null, sonnyhayes: 'zenith_driverfirst', joshuapearce: 'zenith_driversecond' };
// the game paints these drivers' hair on and has them in a cap: their team's cap covers it
const DM_CAPS = new Set(['michael_schumacher', 'mika_hakkinen', 'mark_webber', 'jenson_button', 'felipe_massa', 'david_coulthard', 'jacques_villeneuve', 'casper_akkerman', 'lucas_blakeley', 'ayrton_senna']);
const dmName = (c, id) => id === PLAYER_ID ? `${c?.profile.first || ''} ${c?.profile.last || ''}` : anyName(id);
/**
 * A driver's face, by name: the game's own, or one an add-on brings (an older season's). year: the season it's for, so the
 * face an add-on has for that very season wins (then one with no season, by its rank: see SW.heads; then the nearest
 * season's). null: none.
 */
function dmHeadOf(name, year = null) {
  const k = dmPlain(name); if (!k || !DM.opt) return null; const h = k in DM_SAME ? DM_SAME[k] : DM.opt.byName[k]; if (h && DM.opt.heads.includes(h)) return h;
  const L = DM.opt.oldBy?.[k] || DM.opt.oldBy?.[k.replace(/jr$/, '')]; if (!L) return null; const O = DM.opt.old;
  const cost = (x) => { const o = O[x]; return o.y && year && o.y === year ? 0 : o.y ? 10 + Math.abs(o.y - (year || 2016)) : 1 + o.r; };
  return L.slice().sort((a, b) => cost(a) - cost(b))[0] || null;
}
const dmOld = (h) => !!h && !!DM.opt?.old?.[h];
const dmIsMade = (h) => /^(male|female)_ls/.test(h);
/** A head's name for people: "Lando Norris", "Face 12". */
const DM_NAMES = { zenith_driverfirst: 'Sonny Hayes', zenith_driversecond: 'Joshua Pearce', zenith_principal: 'Ruben Cervantes' };
function dmHeadName(h) {
  if (DM_NAMES[h]) return DM_NAMES[h]; if (dmOld(h)) return DM.opt.old[h].n;
  if (!h) return 'Black helmet'; if (dmIsMade(h)) return `${h.startsWith('f') ? 'Woman' : 'Man'} ${DM.opt.heads.filter(x => dmIsMade(x) && x[0] === h[0]).indexOf(h) + 1}`;
  return h.replace(/_malerig$/, '').replace(/-jr$/, '').split(/[_-]/).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

// ---- which team, when
/**
 * A season as it was at one race (ri: the round's index, -1 before the first) or as a transfer announces it (tr): for
 * the picture lookups only (bodyFor, headOf, portrait, avatar…), which then dress each driver for that moment.
 */
const _wear = new WeakMap();
function wearing(s, ri = null, tr = null) {
  if (!s || (ri == null && !tr)) return s; let m = _wear.get(s); if (!m || m.gen !== renderGen) _wear.set(s, m = { gen: renderGen, of: new Map() });
  const k = tr ? 't' + tr.id : ri; if (m.of.has(k)) return m.of.get(k);
  const o = Object.create(s); if (ri != null) o._ri = ri;
  if (tr) { o._ri = tr.at - 1; o._wear = {}; for (const st of tr.steps) if (st.kind === 'move' && st.to && !['free', 'retire', 'pending'].includes(st.to)) o._wear[st.driver] = st.to; }
  m.of.set(k, o); return o;
}
/** A season with another line-up's seats (next year's grid): everyone in the team they'll drive for. */
function wearingTeams(s, teams, year) { const o = Object.create(s); o._wear = {}; o._wearTeams = teams; o._year = year; for (const t of teams) for (const d of t.drivers || []) if (d) o._wear[d] = t.id; return o; }
/** The team a driver wears in a season, and its year: { t, year }. Without a seat then: the last team they had, else their next. */
function dmTeam(c, s, id) {
  const w = s._wear?.[id]; if (w) return { t: s._wearTeams?.find(t => t.id === w) || s.teams.find(t => t.id === w) || teamMeta(c, w), year: s._year || s.year };
  const t = (s._ri != null ? teamAt(s, id, s._ri) : null) || teamOf(s, id); if (t) return { t, year: s.year };
  const i = s.index ?? c.seasons.length - 1;
  for (let j = i - 1; j >= 0; j--) { const x = teamOf(c.seasons[j], id); if (x) return { t: x, year: c.seasons[j].year }; }
  for (let j = i + 1; j < c.seasons.length; j++) { const x = teamOf(c.seasons[j], id); if (x) return { t: x, year: c.seasons[j].year }; }
  return null;
}
const DM_SUITS = { redbull: 'redbull', mclaren: 'mclaren', ferrari: 'ferrari', mercedes: 'mercedes', williams: 'williams', haas: 'haas', alpine: 'renault', aston: 'forceindia', rb: 'tororosso', sauber: 'sauber', audi: 'sauber', cadillac: 'cadillac', konnersport: 'konnersport', apxgp: 'zenith' };
const DM_SECOND = { renault: '#15151E', forceindia: '#FFFFFF', racingpoint: '#FFFFFF', manor: '#1F4FA3' };
/** A name as the add-ons key drivers: "Carlos Sainz" as "carlos_sainz-jr" is, "Kimi Antonelli" as "andrea-kimi_antonelli". */
const dmKitKey = (name) => { const p = dmPlain(name), s = DM_SAME[p]; return dmPlain(typeof s === 'string' ? s : name).replace(/jr$/, ''); };
/**
 * What a driver wore in an older season, from add-ons (DM.opt.kits; load it first with dmOptions): { suit, helmet } (either
 * may be null), or null. t: their team that season. The suit is theirs only if they drove for that team in it.
 */
function dmKit(name, t, year) {
  const K = DM.opt?.kits?.[year]; if (!K || !t || t.id === MYTEAM) return null; const slot = teamSlots(t.id).find(k => K.teams[k] || Object.values(K.drivers).some(d => d.team === k)); if (!slot) return null; // (the game's team slot it's in: TEAM_SLOT)
  const k = name ? K.drivers[dmKitKey(name)] : null; return { suit: (k?.team === slot && k.suit) || K.teams[slot] || null, helmet: k?.helmet || null };
}
/** A team's suit that year: { suit } (the game's, or an older season's from an add-on) or { design, colors, logo } (the plain one, painted). name: the driver's, for their own. */
function dmSuit(c, t, year, name = null) {
  { const k = year <= 2024 ? dmKit(name, t, year) : null; if (k?.suit) return { suit: k.suit }; }
  const f = DM_SUITS[t.id]; const old = year < 2024 && ((t.id === 'rb' && /toro|tauri/i.test(t.name)) || (t.id === 'sauber' && !/kick|stake/i.test(t.name)));
  if (f && !old) {
    const y = Math.max(2024, Math.min(2026, year)); const have = [2024, 2025, 2026].filter(n => DM.opt.suits.includes(`${n}-${f}`)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
    if (have.length) return { suit: `${have[0]}-${f}` };
  }
  const mine = t.id === MYTEAM, own = mine || !!c?.customTeams?.[t.id]; const c1 = (mine && c.myTeam?.color) || t.color || '#5E6A82';
  const c2 = (mine ? c.myTeam?.color2 : c?.customTeams?.[t.id]?.color2) || DM_SECOND[t.id] || (old ? (/toro/i.test(t.name) ? '#C8102E' : '#FFFFFF') : D.TEAM_BIO[t.id]?.color2) || '#FFFFFF';
  return { suit: null, design: (mine && DM.opt.designs.includes(c.myTeam?.suit) && c.myTeam.suit) || DM_DESIGN, colors: [c1, c2], logo: own || !f ? teamLogoUrl(c, t.id, year) : null };
}
const DM_DESIGN = 'tier01_livery76';
/** Which team a team is, for its cap: one of the game's slots goes by more than one name over the years (Toro Rosso, AlphaTauri, RB…). */
const dmTeamWho = (id, name) => id === 'rb' ? (/toro/i.test(name) ? 'tororosso' : /tauri/i.test(name) ? 'alphatauri' : 'rb') : id === 'sauber' ? (/alfa/i.test(name) ? 'alfaromeo' : /kick|stake/i.test(name) ? 'kick' : 'sauber') : id;
/**
 * Where a driver's cap can come from when their suit has none of its own (an older season's add-on often has today's cap from
 * the game in its place, which the driver models leave out): the same team's suits from the other seasons the add-ons have,
 * the nearest before this one first, then the nearest after, then the game's latest when it's still the same team. The
 * first with a cap of its own is worn; with none, a cap in the team's colours. A team of the player's or made up: none.
 */
function dmCaps(c, t, year, suit) {
  if (!t || t.id === MYTEAM || c?.customTeams?.[t.id]) return []; const who = dmTeamWho(t.id, t.name), K = DM.opt?.kits || {}, L = [];
  for (const y of Object.keys(K).map(Number)) { const T = window.F1HIST?.seasons?.[y]?.teams || []; for (const [slot, s] of Object.entries(K[y].teams || {})) { const x = T.find(q => teamSlots(q.id).includes(slot)); if (x && s !== suit && dmTeamWho(x.id, x.name) === who) L.push([y, s]); } }
  L.sort((a, b) => (a[0] > year) - (b[0] > year) || (a[0] <= year ? b[0] - a[0] : a[0] - b[0]));
  const f = DM_SUITS[t.id], old = year < 2024 && ((t.id === 'rb' && /toro|tauri/i.test(t.name)) || (t.id === 'sauber' && !/kick|stake/i.test(t.name)));
  const g = f && !old ? [2026, 2025, 2024].map(n => `${n}-${f}`).find(n => n !== suit && DM.opt.suits.includes(n)) : null;
  return [...new Set([...L.map(x => x[1]), ...(g ? [g] : [])])].slice(0, 8);
}
const dmHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const _dmLogo = new Map(); const dmLogoKey = (u) => { if (!u) return ''; if (!_dmLogo.has(u)) _dmLogo.set(u, dmHash(u)); return _dmLogo.get(u); };
/** What a driver's picture is made of: { head, cap, suit | design, colors, logo }, or null. */
function dmSpec(c, id, s, with_ = null) {
  if (!DM.opt) return null; const T = dmTeam(c, s, id); if (!T) return null;
  const L = with_ || dmCfg().list?.[bodyKey(c, id)] || {}; if (L.off) return null;
  const head = L.head === 'helmet' ? null : L.head && DM.opt.heads.includes(L.head) ? L.head : dmHeadOf(dmName(c, id), T.year);
  // (an add-on's face: most have no hair, so the team's cap unless the driver's switch says otherwise)
  const cap = !!head && (L.cap ?? (DM_CAPS.has(head) || dmOld(head))), su = dmSuit(c, T.t, T.year, dmName(c, id));
  // (an older season's, or a painted suit: where else the cap can come from, and its colour when from nowhere)
  return { head, cap, ...su, ...(cap && (T.year <= 2024 || !su.suit) ? { caps: dmCaps(c, T.t, T.year, su.suit), capColor: su.colors?.[0] || T.t.color || '#5E6A82' } : {}) };
}
const dmTurned = (pose, kind) => dmCfg().turn?.[`${kind === 'head' ? 'head' : 'full'}|${pose}`]; // (a graphic's pose is turned as the full body is)
const dmLook = (pose, kind) => `v${DM_V}${dmHash(JSON.stringify([dmLightNow(), dmTurned(pose, kind) ?? null]))}`;
/** A picture's name: who, in what, in which pose ('full' or 'head' of it), in the light and turned as they are now. */
const dmKey = (sp, pose, kind, cup) => [(sp.head || 'helmet') + (sp.cap ? '-cap' + (sp.caps ? dmHash(sp.caps.join() + sp.capColor) : '') : ''), sp.suit || `${sp.design}-${dmHash(sp.colors.join() + dmLogoKey(sp.logo))}`, pose.replace('_idle01', '') + (dmHolding(sp, pose, cup).trophy || '').replace(/^trophy_(country_career_champion_)?|_a$/g, '').replace(/^(?=.)/, '-'), kind, dmLook(pose, kind)].join('~');

// ---- the pictures
/** Reads once what the game (or, on a phone, the computer) has. */
function dmOptions() {
  if (DM.opt || !dmApi()) return Promise.resolve(DM.opt);
  return DM.optWait ||= dmApi().options().then(r => {
    DM.optWait = null; if (!r?.ok) { DM.err = r; return null; }
    r.old ||= {}; r.byName = {}; r.oldBy = {}; for (const h of r.heads) if (!dmIsMade(h) && !r.old[h]) r.byName[dmPlain(h.replace(/_malerig$/, '').replace(/-jr$/, 'jr'))] = h;
    for (const [h, o] of Object.entries(r.old)) for (const k of o.k || []) (r.oldBy[k] ||= []).push(h); // (an add-on's faces, by whose they are)
    DM.opt = r; DM.err = null; return r;
  }).catch(() => { setTimeout(() => { DM.optWait = null; }, 15000); return null; });
}
/**
 * A driver's picture from the game for a season (see wearing): { url, head, look } — the full body and the chest-up — or
 * null when this is off, or still being made: the page is drawn again when it's there.
 */
function modelPic(c, id, s) {
  if (!dmCfg().on || !c || !id || !dmApi()) return null; s ||= curSeason(); if (!s) return null;
  if (!DM.opt) { dmOptions().then(o => { if (o) dmRefresh(); }); return null; }
  const sp = dmSpec(c, id, s); return sp && dmGet(sp, dmPoseOf('full', c, id), dmPoseOf('head', c, id)).pic;
}
/** The same, waited for (the graphics and videos), in a pose of your own when it's given: then `stands` says where in the picture someone standing would be. cup: the trophy in their hand, in the poses with one (null: none). */
async function modelPicReady(c, id, s, pose = null, cup = DM_CUP_GP) {
  if (!dmCfg().on || !c || !id || !dmApi()) return null; s ||= curSeason(); if (!s || !await dmOptions()) return null;
  const sp = dmSpec(c, id, s); return (sp && await dmGet(sp, pose || dmPoseOf('full', c, id), pose ? null : dmPoseOf('head', c, id), cup).done) || null;
}
/** One of the poses ticked for wins or poles, the same one every time for the same race (seed). */
function dmPosed(use, seed) { const L = dmUse(use); return L.length ? L[Math.floor(seeded(`${seed}-${use}-pose`)() * L.length)] : null; }
function dmGet(sp, full, head, cup = DM_CUP_GP) {
  const want = (head ? [[full, 'full'], [head, 'head']] : [[full, 'pose']]).map(([pose, kind]) => ({ pose, kind, key: dmKey(sp, pose, kind, cup) })); const k = want.map(w => w.key).join('|');
  let e = DM.pics.get(k); if (e && !(e.failed && Date.now() - e.failed > 60000)) return e;
  DM.pics.set(k, e = { pic: null }); e.done = (async () => {
    try {
      const got = await Promise.all(want.map(w => dmOne(w.key))); const miss = want.filter((w, i) => !got[i]);
      if (miss.length && dmApi().model) { const made = await dmQueue(() => dmShoot(sp, miss, cup)); want.forEach((w, i) => { got[i] ||= made[w.key]; }); }
      if (got.every(Boolean)) e.pic = { url: got[0], head: got[1] || got[0], look: 'center', model: true, ...(head ? {} : { stands: DM_STANDS }) };
    } catch (err) { console.warn('driver picture', k, err); }
    if (e.pic) dmRefresh(); else e.failed = Date.now(); return e.pic;
  })(); return e;
}
/** A picture already made, as an address to show, or null. */
async function dmOne(key) { DM.urls ||= new Map(); if (DM.urls.has(key)) return DM.urls.get(key); const b = await dmApi().picture(key); if (!b?.length) return null; const u = dmUrl(b); DM.urls.set(key, u); return u; }
const dmUrl = (b) => URL.createObjectURL(b instanceof Blob ? b : new Blob([b], { type: 'image/webp' }));
/** Redraws the page once a few have come in (not under your hands while you type, nor the editor). */
function dmRefresh() {
  if (DM.wait) return; DM.wait = setTimeout(() => {
    DM.wait = null; if (ui.view === 'editor') return; const a = document.activeElement;
    if ((a && a.matches('input, textarea, select')) || $('#modal-root').innerHTML) { dmRefresh(); return; } render();
  }, DM.jobs ? 2500 : 120);
}
/** Work for the graphics card, one piece after another. Not while a session is being driven: the game needs the computer. */
function dmQueue(work) {
  DM.jobs++; const run = (DM.chain || Promise.resolve()).then(async () => { while (typeof isLive === 'function' && isLive()) await new Promise(r => setTimeout(r, 10000)); return work(); }).finally(() => { DM.jobs--; });
  DM.chain = run.catch(() => { }).then(() => (document.hidden ? dmYield() : new Promise(r => setTimeout(r, 60)))); return run; // (hidden, timers are slowed to one a minute: the next one straight away)
}
/** Makes the pictures asked for ([{ pose, kind, key }]) of one driver: { key: address }. */
async function dmShoot(sp, want, cup) {
  const out = {}; for (const pose of new Set(want.map(w => w.pose))) {
    const M = await dmModel(dmHolding(sp, pose, cup)); try {
      for (const w of want.filter(x => x.pose === pose)) { const cv = await dmStill(M, w.kind), b = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9)); await dmApi().keep(w.key, new Uint8Array(await b.arrayBuffer())); (DM.urls ||= new Map()).set(w.key, out[w.key] = dmUrl(b)); }
    } finally { M.dispose(); }
  } return out;
}

// ---- the light
/*
  Shared by every driver: { bright, contrast, colour, warm: -50 to 50; side: -100 (from the left) to 100 }. The last step of
  every material, so what the editor shows and what the pictures get are the same.
*/
const DM_LIGHT = { bright: 0, contrast: 0, colour: 0, warm: 0, side: -50 };
const dmLightNow = () => ({ ...DM_LIGHT, ...dmCfg().light });
const DM_GRADE = { value: null };
const DM_GRADE_GL = '#include <dithering_fragment>\n{vec3 c=gl_FragColor.rgb*vec3(1.+.16*dmG.w,1.+.02*dmG.w,1.-.18*dmG.w);c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,dmG.z);c=(c-.45)*dmG.y+.45;gl_FragColor.rgb=clamp(c,0.,1.);OPAQUE}';
function dmGraded(m) {
  const was = m.onBeforeCompile, solid = !m.transparent; // (what isn't see-through never is, whatever its texture keeps in its fourth channel)
  const key = m.customProgramCacheKey; m.customProgramCacheKey = function () { return (key.call(this) || '') + solid + (this.isMeshStandardMaterial ? 'S' + (this.userData.dm || '') : ''); };
  m.onBeforeCompile = (q, r) => { was.call(m, q, r); q.uniforms.dmG = DM_GRADE; q.fragmentShader = 'uniform vec4 dmG;\n' + q.fragmentShader.replace('#include <dithering_fragment>', DM_GRADE_GL.replace('OPAQUE', solid ? 'gl_FragColor.a=1.;' : '')); if (m.isMeshStandardMaterial) dmStudioGL(q, m.userData.dm); }; return m;
}
function dmLight(M) {
  const L = dmLightNow(); DM.R.toneMappingExposure = 0.8 * 2 ** (L.bright / 40); DM_GRADE.value ||= new THREE.Vector4(); DM_GRADE.value.set(0, 1.06 + L.contrast / 100, 1.22 + L.colour / 50, 0.1 + L.warm / 50);
  const a = L.side / 100 * 1.25; M.key.position.set(Math.sin(a) * 4.4, 3.2, Math.cos(a) * 4.4); M.rim.position.set(L.side > 0 ? -2.5 : 2.5, 2.5, -2.5);
}

// ---- a car for a team without a picture of one
/*
  F1 25's own car in the team's main colour, with its logo on the side (Racing Point, Manor, the teams you make up…).
  Made the first time it's needed and kept like the drivers' pictures. Taking a team's car picture away keeps it away.
*/
function paintedCar(c, id) {
  if (!c || !id || !dmApi() || (id !== MYTEAM && hasOwn(state.images?.cars, id))) return null; const m = teamMeta(c, id); const col = (id === MYTEAM && c.myTeam?.color) || m?.color; if (!/^#[0-9a-f]{6}$/i.test(col || '')) return null;
  const logo = teamLogoUrl(c, id); const key = `car~${dmHash(col.toLowerCase() + dmLogoKey(logo))}~v1`; DM.cars ||= new Map(); let e = DM.cars.get(key); if (e && !(e.failed && Date.now() - e.failed > 60000)) return e.url || null;
  DM.cars.set(key, e = { url: null }); e.done = (async () => {
    try { const b = await dmApi().picture(key); if (b?.length) e.url = dmUrl(b); else if (edApi()?.carModel) e.url = await dmQueue(async () => { const x = await dmPaintCar(col, logo); await dmApi().keep(key, new Uint8Array(await x.arrayBuffer())); return dmUrl(x); }); } catch (err) { console.warn('car picture', id, err.message); }
    if (e.url) dmRefresh(); else e.failed = Date.now(); return e.url;
  })(); return null;
}
/** A team's car picture, waited for when it's still to be painted (the graphics and videos). */
async function carPhotoReady(c, id) { const u = carPhoto(c, id); if (u || !c || !id) return u; await Promise.all([...(DM.cars?.values() || [])].map(e => e.done)); return carPhoto(c, id); }
async function dmPaintCar(col, logo) {
  const im = await loadImg(await edRenderCarPicture({ year: 2025, w: 64, h: 64, base: { color: col }, layers: [] })); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
  const l = logo && await loadImg(logo); if (l) { const w = l.naturalWidth || 256, h = l.naturalHeight || 256, k = Math.min(130 / w, 52 / h); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.95; g.drawImage(l, 600 - w * k / 2, 322 - h * k / 2, w * k, h * k); }
  return new Promise(r => cv.toBlob(r, 'image/webp', 0.92));
}

// ---- drawing
function dmRenderer() {
  if (DM.R) return DM.R; const R = DM.R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.setPixelRatio(1);
  for (const x of ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc']) R.extensions.get(x);
  // a photo studio's soft boxes, for what the visor and the eyes reflect
  const pm = new THREE.PMREMGenerator(R), rs = new THREE.Scene(); rs.background = new THREE.Color(0.25, 0.26, 0.28);
  const box = (x, y, z, w, h, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); rs.add(m); };
  box(-5, 3, 4, 4, 5, 4); box(5, 2, 3, 3, 5, 2); box(0, 6, 0, 6, 6, 2.5); box(3, 2, -6, 3, 5, 3); DM.env = pm.fromScene(rs, 0.03).texture; pm.dispose();
  const white = DM_HQ.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); white.needsUpdate = true; DM_HQ.res.value = new THREE.Vector2(1, 1); DM_HQ.w.value = new THREE.Vector3(); dmStudioOff(); return R;
}
/** How far a pose is turned in a view, in radians: as it was dragged, else the face looking at the camera. */
const dmTurn = (M, kind) => { const t = dmTurned(M.pose, kind); return t != null ? t * Math.PI / 180 : -M.look * (kind === 'head' ? 0.9 : 0.8); };
/** Reads a driver and builds the scene: { scene, G (what turns), top, dispose }. */
async function dmModel(sp) {
  const R = dmRenderer(); const J = await dmApi().model({ head: sp.head, suit: sp.suit, design: sp.design, pose: sp.pose, cap: !!sp.cap, caps: sp.caps || [], trophy: sp.trophy || null, anim: !!sp.anim, face: !!sp.face, faceHair: sp.faceHair || null, faceHairColour: sp.faceHairColour || null, faceDetail: Number.isFinite(sp.faceDetail) ? sp.faceDetail : null }); if (!J?.ok) throw new Error(J?.error || 'Couldn’t read the driver from F1 25.');
  const bin = J.bin.byteOffset % 4 ? J.bin.slice() : J.bin, B = bin.buffer, o0 = bin.byteOffset; const gone = [], tx = {}; const at = (T, q) => new T(B, o0 + q[0], q[1] / T.BYTES_PER_ELEMENT);
  const CT = { bc1: THREE.RGBA_S3TC_DXT1_Format, bc3: THREE.RGBA_S3TC_DXT5_Format, bc7: THREE.RGBA_BPTC_Format };
  const T = (n, srgb = false) => {
    const t = J.tex[n]; if (!t) return null; if (tx[n]) return tx[n]; const d = at(Uint8Array, t.b); let o;
    if (t.fmt === 'rgba') { o = new THREE.DataTexture(d, t.w, t.h, THREE.RGBAFormat); o.generateMipmaps = true; o.minFilter = THREE.LinearMipmapLinearFilter; } else { o = new THREE.CompressedTexture([{ data: d, width: t.w, height: t.h }], t.w, t.h, CT[t.fmt]); o.minFilter = THREE.LinearFilter; }
    o.magFilter = THREE.LinearFilter; o.wrapS = o.wrapT = THREE.RepeatWrapping; o.anisotropy = 8; if (srgb) o.encoding = THREE.sRGBEncoding; o.needsUpdate = true; gone.push(o); return tx[n] = o;
  };
  const pick = (k, e) => (J.mats[k] || []).find(x => x.endsWith(e) && J.tex[x]); const side = THREE.DoubleSide;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexTangents: !!o.normalMap, side, ...o });
  const vec = (v) => v.map(x => (+x).toFixed(5)).join(); const lin = (h) => { const q = new THREE.Color(h).convertSRGBToLinear(); return vec([q.r, q.g, q.b]); };
  // hair: three colours laid out by a mask, drawn as a solid core and then its soft ends, with a shine of its own colour
  const hair = (soft) => {
    const v = (k) => vec(Array.isArray(J.hair?.[k]) ? J.hair[k] : [0.05, 0.03, 0.02]); const m = new THREE.MeshStandardMaterial({ side, map: T(pick('hair', '_d'), true), roughness: 0.62, envMapIntensity: 0.7, ...(soft ? { transparent: true, depthWrite: false } : {}) });
    const col = [v('me_MatBaseColour'), v('me_MatBaseColour1'), v('me_MatBaseColour2')]; m.customProgramCacheKey = () => 'hair' + soft + col.join();
    m.onBeforeCompile = (q) => {
      q.uniforms.hm = { value: T(pick('hair', '_m')) };
      q.fragmentShader = q.fragmentShader.replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;uniform sampler2D hm;')
        .replace('#include <map_fragment>', `vec4 hd=mapTexelToLinear(texture2D(map,vUv));vec3 hk=texture2D(hm,vUv).rgb;float ha=hd.a;${soft ? 'ha=smoothstep(.04,.6,ha);if(ha<.02)discard;' : 'if(ha<.38)discard;ha=1.;'}diffuseColor.rgb=mix(mix(vec3(${col[0]}),vec3(${col[1]}),hk.r),vec3(${col[2]}),hk.g)*.62;diffuseColor.a=ha;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor=min(vec3(.04),diffuseColor.rgb*.35);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=diffuseColor.rgb*2.5;reflectedLight.indirectSpecular*=diffuseColor.rgb*2.5;');
    }; return m;
  };
  // the head: the hair the game paints on the scalp is matte (its shine map's second channel says how rough each part is; the skin keeps its own)
  const head = (n) => {
    const s = T(pick(n, '_head_s')), m = std({ map: T(pick(n, '_head_d'), true), normalMap: T(pick(n, '_head_n')), normalScale: new THREE.Vector2(1, 1).multiplyScalar(J.skinDetail != null ? 0.65 * (0.6 + 0.4 * J.skinDetail) : 0.65), roughness: 0.62, envMapIntensity: 0.7, ...(s ? { roughnessMap: s } : {}) }); if (!s) return m;
    m.customProgramCacheKey = () => 'head'; m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,1.,smoothstep(.8,.98,texture2D(roughnessMap,vUv).g));'); }; return m;
  };
  // eyes: the iris (the middle of the texture) a little fuller
  // (the player's own face can bring its eyes' colour: the iris takes it, its pattern and the pupil kept from the game's)
  const eyes = () => { const m = std({ map: T(pick('eye', '_d'), true), color: 0xf0ece8, roughness: 0.12, envMapIntensity: 0.18 }), ec = Array.isArray(J.eyeColour) ? J.eyeColour.map(x => (+x || 0).toFixed(4)).join(',') : ''; m.customProgramCacheKey = () => 'eyes' + ec;
    m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat ir=1.-smoothstep(.115,.14,distance(vUv,vec2(.5)));vec3 ic=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,1.15));' + (ec ? `ic=vec3(${ec})*clamp(dot(diffuseColor.rgb,vec3(.3,.59,.11))*4.,0.,2.);` : '') + 'diffuseColor.rgb=mix(diffuseColor.rgb,ic,ir);'); }; return m; };
  // the plain suit: its pattern's map says where each of the team's colours goes
  const painted = () => {
    const m = std({ map: T(`${sp.design}_livery_v2_m`), normalMap: T(`${sp.design}_livery_v2_n`), roughness: 0.8 }); const [a, b] = sp.colors; const col = [lin('#121318'), lin(a), lin(b), lin(dmThird(a, b))];
    m.customProgramCacheKey = () => 'suit' + col.join(); m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `vec3 sk=texture2D(map,vUv).rgb;diffuseColor.rgb=mix(mix(mix(vec3(${col[0]}),vec3(${col[1]}),sk.r),vec3(${col[2]}),sk.g),vec3(${col[3]}),sk.b);`); }; return m;
  };
  const decal = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  let badge = null; if (!sp.suit && sp.logo) { const im = await loadImg(sp.logo); if (im) { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const w = im.naturalWidth || 512, h = im.naturalHeight || 512, k = Math.min(480 / w, 480 / h); cv.getContext('2d').drawImage(im, 256 - w * k / 2, 256 - h * k / 2, w * k, h * k); badge = new THREE.CanvasTexture(cv); badge.flipY = false; badge.encoding = THREE.sRGBEncoding; badge.anisotropy = 8; gone.push(badge); } }
  const mat = (n) => n === 'eye_shadow' ? new THREE.MeshBasicMaterial({ color: 0, map: T((J.mats.eye_shadow || [])[0]), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    : n === 'livery_v2_badge' ? badge && std({ map: badge, roughness: 0.7, ...decal })
    : /logo/.test(n) ? std({ map: T(pick('livery_v2_logo', '_d'), true), roughness: 0.7, ...decal })
    : n === 'livery_v2' ? (sp.suit ? std({ map: T(pick(n, '_d'), true), normalMap: T(pick(n, '_n')), roughness: 0.8 }) : painted())
    : n === 'head_cutscene' ? head(n)
    : n === 'hair' ? hair(false) : n === 'lashes' ? std({ color: 0x120c08, map: T('charname_lashes_v2_da', true), alphaTest: 0.3 })
    : n === 'eyes' ? eyes()
    : n === 'mouth' ? std({ map: T('charname_teeth_d', true), roughness: 0.3 })
    : n === 'arm' ? std({ map: T('male_arm_d', true), normalMap: T('male_arm_n'), roughness: 0.55 })
    : n === 'cap' ? std(!J.capPaint && pick(n, '_d') ? { map: T(pick(n, '_d'), true), normalMap: T(pick(n, '_n')), roughness: 0.85 } : { color: new THREE.Color(sp.capColor || sp.colors?.[0] || '#5E6A82').convertSRGBToLinear(), normalMap: T(pick(n, '_n')), roughness: 0.85 })
    : /^trophy/.test(n) ? std({ map: T((J.cup[n] || []).find(x => x.endsWith('_d')), true), normalMap: T((J.cup[n] || []).find(x => x.endsWith('_n'))), ...(n === 'trophy_ribbon' ? { roughness: 0.8 } : { metalness: 0.85, roughness: 0.22, envMapIntensity: 1.1 }) })
    : n === 'balaclava' ? std({ color: 0x0b0b0d, roughness: 0.95 })
    : n === 'helmet' ? new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: 0.4, reflectivity: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.12, envMapIntensity: 0.4, side })
    : n === 'visor' ? new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.1, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.45, side })
    : n === 'boots' && !sp.suit ? std({ color: 0x020203, roughness: 0.7 })
    : std({ map: T(pick(n, '_d'), true), normalMap: T(pick(n, '_n')), roughness: 0.75 });
  const scene = new THREE.Scene(), G = new THREE.Group(); scene.add(G); scene.environment = DM.env;
  const key = new THREE.DirectionalLight(0xfff4ea, 1.5); key.position.set(-2, 3.2, 3.5); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.1, far: 10 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xdfeaff, 1.2); rim.position.set(2.5, 2.5, -2.5); scene.add(key, key.target, rim);
  let top = 0, hx = 0, hz = 0; const box = {};
  // moving (parc fermé): one skeleton for all of it, its bones set straight from the frame's matrices (see dmPoseAt)
  let sk = null; if (J.anim) { const bones = Array.from({ length: J.anim.nb }, () => new THREE.Bone()); sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = function () { if (this.boneTexture) this.boneTexture.needsUpdate = true; }; sk.fr = at(Float32Array, J.anim.fr); sk.n = J.anim.n; }
  const mesh = (g, m, p) => { if (!sk || !p.bi) return new THREE.Mesh(g, m); m.skinning = true; const o = new THREE.SkinnedMesh(g, m); o.bind(sk, new THREE.Matrix4()); o.bindMode = 'detached'; o.frustumCulled = false; return o; };
  for (const p of J.parts) {
    const m = mat(p.name); if (!m) continue; m.userData.dm = DM_SKIN.test(p.name) ? 'skin' : p.name === 'eyes' ? 'eye' : p.name === 'hair' ? 'hair' : ''; const g = new THREE.BufferGeometry(); const F = (q, n) => new THREE.BufferAttribute(at(Float32Array, q), n); gone.push(m, g);
    g.setAttribute('position', F(p.pos, 3)); g.setAttribute('normal', F(p.nor, 3)); g.setAttribute('tangent', F(p.tan, 4)); g.setAttribute('uv', F(/logo|badge/.test(p.name) && p.uv2 ? p.uv2 : p.uv, 2)); g.setIndex(new THREE.BufferAttribute(at(Uint32Array, p.idx), 1));
    if (sk && p.bi) { g.setAttribute('skinIndex', new THREE.BufferAttribute(at(Uint16Array, p.bi), 4)); g.setAttribute('skinWeight', F(p.bw, 4)); }
    dmGraded(m);
    const o = mesh(g, m, p); o.name = p.name; o.castShadow = !/lash|logo|badge|eye_sh/.test(p.name); o.receiveShadow = true; G.add(o);
    // (hair's shadow from its strands, not the whole cards they're drawn on: the studio's own pictures set theirs, see dmStudio)
    if (p.name === 'hair' && m.map && !m.transparent) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.38 }); gone.push(d); o.customDepthMaterial = d; }
    if (p.name === 'hair') { const m2 = hair(true); m2.userData.dm = 'hair'; dmGraded(m2); gone.push(m2); const o2 = mesh(g, m2, p); o2.receiveShadow = true; o2.renderOrder = 5; G.add(o2); }
    if (sp.head && /^(eyes|hair|head_cutscene)$/.test(p.name)) { g.computeBoundingBox(); box[p.name] = (box[p.name] || new THREE.Box3()).union(g.boundingBox); }
    if (p.name === (sp.head ? 'head_cutscene' : 'helmet')) { g.computeBoundingBox(); const b = g.boundingBox; top = b.max.y + (sp.head ? 0.015 : 0); hx = (b.min.x + b.max.x) / 2; hz = (b.min.z + b.max.z) / 2; }
  }
  // a plain head (Sainz, most of the legends) stops at the hairline: measured from the eyes, with the hair, instead
  const eye = box.eyes && (box.eyes.min.y + box.eyes.max.y) / 2; if (eye && top < eye + 0.1) { top = eye + 0.137; const b = box.head_cutscene.clone(); if (box.hair) b.union(box.hair); hx = (b.min.x + b.max.x) / 2; hz = (b.min.z + b.max.z) / 2; }
  // a celebration from the podium: stood on the floor
  if (!/^(happy|pf)/.test(sp.pose)) { let lo = 9; J.parts.forEach(p => { if (p.name === 'boots') { const a = at(Float32Array, p.pos); for (let i = 1; i < a.length; i += 3) lo = Math.min(lo, a[i]); } }); if (lo < 9) { G.position.y = -lo; top -= lo; } }
  // (busy: a picture is being made of it, and it's put away once that's done)
  return { scene, G, pose: sp.pose, key, rim, top, hx, hz, look: J.look || 0, headAt: J.headAt || null, sk, headBone: J.headBone ?? null, dispose() { if (this.busy) { this.later = true; return; } key.shadow.map?.dispose(); for (const x of gone) x.dispose(); } };
}
/** A moving driver (dmModel with anim) put at frame f of their scene (30 a second): dmPoseAt; and where their head is then, as a matrix from where it's modelled. */
function dmPoseAt(M, f) { const S = M.sk; if (!S) return; const k = Math.max(0, Math.min(S.n - 1, Math.round(f))), nb = S.bones.length; S.boneMatrices.set(S.fr.subarray(k * nb * 16, (k + 1) * nb * 16)); if (S.boneTexture) S.boneTexture.needsUpdate = true; }
function dmHeadAt(M, f) { const S = M.sk; if (!S || M.headBone == null) return M.headAt; const k = Math.max(0, Math.min(S.n - 1, Math.round(f))), o = (k * S.bones.length + M.headBone) * 16; return S.fr.subarray(o, o + 16); }
/** The pattern's third colour: white or near black, whichever stands off the other two. */
function dmThird(a, b) { const l = (h) => { const q = new THREE.Color(h); return 0.3 * q.r + 0.59 * q.g + 0.11 * q.b; }; return (l(a) + l(b)) / 2 > 0.55 ? '#17181E' : '#F4F4F2'; }
/** Draws a model on the renderer's canvas: what's in view is h metres tall around (x, y), at w x ht pixels. */
function dmDraw(M, w, ht, { h, y, x = 0, turn = 0 }) {
  const R = DM.R; dmLight(M); R.setRenderTarget(null); R.setSize(w, ht, false); R.setClearColor(0, 0); M.G.rotation.y = turn; const d = h / 2 / Math.tan(12 * Math.PI / 180), cam = new THREE.PerspectiveCamera(24, w / ht, 0.05, 50); cam.position.set(x, y + 0.05, d); cam.lookAt(x, y, 0); R.render(M.scene, cam);
}
const dmHeadX = (M, turn) => M.hx * Math.cos(turn) + M.hz * Math.sin(turn);
const DM_VIEW = { full: [760, 1400], head: [512, 512], pose: [1600, 1960] };
// a celebration's picture: room for the arms and legs, always at the same size, whatever the pose
const DM_PXM = 740, DM_STANDS = { cx: 800, top: 1900 - Math.round(1.8 * DM_PXM), h: Math.round(1.8 * DM_PXM) };
/** What a view of a model shows: its height in metres and middle (see dmDraw), and how wide it has to be for its height. */
function dmFrame(M, kind, turn) {
  if (kind === 'head') return { h: 0.5, y: M.top - 0.225, x: dmHeadX(M, turn), turn };
  if (kind === 'pose') return { h: DM_VIEW.pose[1] / DM_PXM, y: DM_VIEW.pose[1] / DM_PXM / 2 - 60 / DM_PXM, turn };
  const b = dmBox(M, turn), h = b.hi + 0.12; return { h, y: h / 2 - 0.05, x: (b.x0 + b.x1) / 2, turn, wide: (b.x1 - b.x0 + 0.08) / h };
}
/** How much room a model takes when it's turned: from x0 to x1, up to hi. */
function dmBox(M, turn) {
  const c = Math.cos(turn), n = Math.sin(turn); let x0 = 9, x1 = -9, hi = 0; M.G.children.forEach(o => { const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 9) { const x = p[i] * c + p[i + 2] * n; if (x < x0) x0 = x; if (x > x1) x1 = x; if (p[i + 1] > hi) hi = p[i + 1]; } });
  return { x0, x1, hi: hi + M.G.position.y };
}
/** A still on a canvas: 'full' (head to boots), 'head' (chest up) or 'pose' (see DM_STANDS), drawn as the studio does (one at a time), or quickly where it can't. */
async function dmStill(M, kind, turn = dmTurn(M, kind)) {
  M.busy = (M.busy || 0) + 1; // (held until it's drawn: put away after, and the editor's view of it waits)
  try {
    const run = (DM.studio || Promise.resolve()).then(() => dmStudio(M, kind, turn)); DM.studio = run.catch(() => { });
    let step = null; try { step = await run; } catch (e) { console.warn('studio picture', e.message); }
    return step || dmQuick(M, kind, turn);
  } finally { if (!--M.busy && M.later) { M.later = false; M.dispose(); } if (DM.tab?.isConnected) dmPaint(); }
}
/** The quick still: drawn once at twice the size and brought down (what the editor's view is). */
function dmQuick(M, kind, turn) {
  let [w, h] = DM_VIEW[kind]; const V = dmFrame(M, kind, turn); w = Math.max(w, Math.ceil(h * (V.wide || 0))); dmDraw(M, w * 2, h * 2, V);
  const step = document.createElement('canvas'); step.width = w; step.height = h; const g = step.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(DM.R.domElement, 0, 0, w, h); return step;
}

// ---- the studio
/*
  The saved pictures are drawn as a photo studio would light them, many times over and averaged (the editor's view stays
  the quick drawing, with the same light):
  - the room's light (the reflections and the soft fill) reaches less into creases, the collar, under the chin and
    between the arms and the body: worked out by lighting the model in plain white from each of `sky` directions in
    turn, with its shadows, and keeping how much reaches each point. A little of it darkens the key light too (aoDirect).
  - the key light is a soft box `soft` m across rather than a point: it moves over it from one drawing to the next, so
    shadows fall off. Hair casts the shadow of its strands (hairCut: how see-through a strand's picture can be and still
    cast one), not of the cards they're drawn on.
  - a little light passes into the skin past the shadow's edge (wrap: red, green, blue), the skin has a slight sheen
    (skin: roughness), and the eyes are wetter (eyes: reflections, roughness) with the soft box's catchlight.
  - each drawing is moved by under a pixel: smooth edges. All of them, frames in all, are averaged.
  On a slow graphics card it stops early (budget, in ms) with what it has. Same picture each time it's made again.
*/
const DM_STUDIO = { frames: 128, sky: 256, soft: 1.2, env: 0.85, aoDirect: 0.2, wrap: [0.1, 0.03, 0.015], skin: 0.52, eyes: [0.6, 0.06], catchlight: 6, hairCut: 0.12, budget: 4000 };
const DM_SKIN = /^(head_cutscene|arm)$/;
// what every driver material reads (nothing changes, in the editor's view): the room's light that reaches each point, how much of it to use
const DM_HQ = { ao: { value: null }, res: { value: null }, k: { value: 0 }, d: { value: 0 }, w: { value: null }, c: { value: 0 } };
function dmStudioOff() { if (!DM_HQ.white) return; DM_HQ.ao.value = DM_HQ.white; DM_HQ.k.value = DM_HQ.d.value = DM_HQ.c.value = 0; DM_HQ.w.value.set(0, 0, 0); }
/** The studio's part of a material's shader (kind: 'skin', 'eye', 'hair' or ''). */
function dmStudioGL(q, kind) {
  Object.assign(q.uniforms, { dmAO: DM_HQ.ao, dmAOr: DM_HQ.res, dmAOk: DM_HQ.k, dmAOd: DM_HQ.d }); let head = 'uniform sampler2D dmAO;uniform vec2 dmAOr;uniform float dmAOk;uniform float dmAOd;\n';
  // the room's light, less where it doesn't reach (hair less so: light gets through it); reflections hidden the same way
  const maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getLightProbeIndirectIrradiance', 'iblIrradiance += dmAo * getLightProbeIndirectIrradiance')
    .replace('radiance += getLightProbeIndirectRadiance( geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel );', 'radiance += DMSO(material.specularRoughness) * getLightProbeIndirectRadiance( geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel );')
    .replace('clearcoatRadiance += getLightProbeIndirectRadiance', 'clearcoatRadiance += DMSO(material.clearcoatRoughness) * getLightProbeIndirectRadiance');
  let f = q.fragmentShader.replace('#include <lights_fragment_maps>', `float dmAo=mix(1.,texture2D(dmAO,gl_FragCoord.xy/dmAOr).r,dmAOk*${kind === 'hair' ? '.4' : '1.'});\n#define DMSO(r) clamp(pow(max(dot(geometry.normal,geometry.viewDir),0.)+dmAo,exp2(-16.*(r)-1.))-1.+dmAo,0.,1.)\n${maps}`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=mix(1.,dmAo,dmAOd);' + (kind === 'eye' ? '\n#if NUM_DIR_LIGHTS > 0\n{vec3 hr=reflect(-geometry.viewDir,geometry.normal);reflectedLight.directSpecular+=vec3(pow(max(dot(hr,directionalLights[0].direction),0.),70.)*dmC);}\n#endif' : ''));
  if (kind === 'skin') { q.uniforms.dmW = DM_HQ.w; head += 'uniform vec3 dmW;\n'; f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = directLight.color * clamp((dot(geometry.normal,directLight.direction)+dmW)/(1.+dmW),0.,1.);')); }
  if (kind === 'eye') { q.uniforms.dmC = DM_HQ.c; head += 'uniform float dmC;\n'; }
  q.fragmentShader = head + f;
}
/** Lets the rest of Pitwall have a turn: by message, not a timer (timers are slowed to one a second or less while the window's hidden or minimised). */
const dmYield = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/** A point of a sequence spread evenly however many are taken (i from 1; b: a prime). */
const dmHalton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
/** The studio's still (see DM_STUDIO), or null where the graphics card can't add up pictures finely enough. */
async function dmStudio(M, kind, turn) {
  const R = DM.R, S = DM_STUDIO; if (!R?.capabilities.isWebGL2 || !R.extensions.get('EXT_color_buffer_float')) return null;
  let [w, h] = DM_VIEW[kind]; const V = dmFrame(M, kind, turn); w = Math.max(w, Math.ceil(h * (V.wide || 0))); const W = w * 2, H = h * 2;
  const meshes = []; M.G.traverse(x => { if (x.isMesh) meshes.push(x); }); dmLight(M); const made = [], T = {}, auto = R.autoClear, env = M.scene.environment, k0 = M.key.position.clone();
  const rt = (a, b, o = {}) => { const x = new THREE.WebGLRenderTarget(a, b, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, stencilBuffer: false, ...o }); made.push(x); return x; };
  const keep = meshes.map(x => [x, x.material, x.visible, x.customDepthMaterial]), mats = [...new Set(meshes.map(x => x.material))].filter(m => m.isMeshStandardMaterial), was = mats.map(m => [m, m.envMapIntensity, m.roughness]);
  try {
    M.G.rotation.y = turn; M.G.updateMatrixWorld(true); const d = V.h / 2 / Math.tan(12 * Math.PI / 180), cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 50); cam.position.set(V.x || 0, V.y + 0.05, d); cam.lookAt(V.x || 0, V.y, 0); cam.updateMatrixWorld();
    // the room's light at the picture's own size (it changes slowly); the picture at twice it, as the quick one
    T.skyOne = rt(w, h); T.skySum = rt(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); T.ao = rt(w, h, { depthBuffer: false }); T.one = rt(W, H); T.sum = rt(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); T.one.texture.encoding = THREE.sRGBEncoding; // (as the screen has it)
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad); made.push(quad.geometry);
    const sh = (frag, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D t;uniform float k;varying vec2 u;void main(){${frag}}`, depthTest: false, depthWrite: false, toneMapped: false, ...o }); made.push(m); return m; };
    const addM = sh('gl_FragColor=texture2D(t,u)*k;', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    const pass = (m, t, k, to) => { m.uniforms.t.value = t; m.uniforms.k.value = k; quad.material = m; R.setRenderTarget(to); R.autoClear = false; R.render(qs, qc); R.autoClear = true; };
    const fresh = (to) => { R.setRenderTarget(to); R.setClearColor(0, 0); R.clear(); }, px = new Uint8Array(4), wait = (to) => R.readRenderTargetPixels(to, 0, 0, 1, 1, px); // (waits for the card to catch up)
    const pause = async () => { R.setRenderTarget(null); dmStudioOff(); await dmYield(); }; // (the rest of Pitwall gets a turn, and draws on the screen as it always does)
    fresh(T.skySum); if (R.getContext().checkFramebufferStatus(R.getContext().FRAMEBUFFER) !== R.getContext().FRAMEBUFFER_COMPLETE) return null;
    // ---- 1. how much of the room's light reaches each point: the model in plain white (hair and lashes cut out by their pictures, what's see-through left out), lit from one direction at a time
    const cut = (m, a) => { const x = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: a }); made.push(x); return x; };
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false }); made.push(white);
    const strands = (m) => m.map && (m.alphaTest > 0 || (m.userData.dm === 'hair' && !m.transparent));
    for (const [x, m] of keep) {
      if (!m.isMeshStandardMaterial || m.transparent || m.depthWrite === false) { x.visible = false; continue; }
      if (!strands(m)) { x.material = white; continue; }
      const a = m.alphaTest || 0.38, c = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, map: m.map, toneMapped: false }); made.push(c); // (counted whole where it's there: see-through, it would count as lit more than it is)
      c.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `if(texture2D(map,vUv).a<${a.toFixed(3)})discard;`); }; c.customProgramCacheKey = () => 'dmcut' + a; x.material = c; x.customDepthMaterial = cut(m, a);
    }
    const box = new THREE.Box3().setFromObject(M.G), mid = box.getCenter(new THREE.Vector3()), rad = box.getSize(new THREE.Vector3()).length() / 2 + 0.05;
    const sky = new THREE.DirectionalLight(0xffffff, 1); sky.castShadow = true; sky.shadow.mapSize.set(2048, 2048); Object.assign(sky.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 0.05, far: rad * 2 + 1 }); sky.shadow.camera.updateProjectionMatrix(); sky.shadow.bias = -0.0003; sky.shadow.normalBias = 0.006; sky.target.position.copy(mid);
    M.scene.environment = null; M.key.visible = M.rim.visible = false; M.scene.add(sky, sky.target); const t0 = performance.now(); let n = 0;
    try {
      while (n < S.sky) {
        const z = 1 - 2 * dmHalton(n + 1, 2), a = 2 * Math.PI * dmHalton(n + 1, 3), s = Math.sqrt(1 - z * z); sky.position.set(mid.x + s * Math.cos(a) * (rad + 0.5), mid.y + z * (rad + 0.5), mid.z + s * Math.sin(a) * (rad + 0.5));
        fresh(T.skyOne); R.render(M.scene, cam); pass(addM, T.skyOne.texture, 1 / S.sky, T.skySum); n++;
        if (n % 16 === 0 && n < S.sky) { wait(T.skyOne); if (n >= 32 && performance.now() - t0 > S.budget * 0.35) break; await pause(); }
      }
    } finally { M.scene.remove(sky, sky.target); sky.shadow.map?.dispose(); M.scene.environment = env; M.key.visible = M.rim.visible = true; for (const [x, m, v, cd] of keep) { x.material = m; x.visible = v; x.customDepthMaterial = cd; } }
    // the share that reaches each point: the light from all round lands on a surface a quarter as strongly as light facing it
    pass(sh('vec4 c=texture2D(t,u);float a=c.a>0.?min(1.,c.r/c.a*4.):1.;gl_FragColor=vec4(a,a,a,1.);'), T.skySum.texture, 1, T.ao);
    // ---- 2. the picture, frames times, each with the key light somewhere else on its soft box and a little apart
    for (const m of mats) { m.envMapIntensity *= S.env; if (m.userData.dm === 'eye') { m.envMapIntensity = S.eyes[0]; m.roughness = S.eyes[1]; } if (m.userData.dm === 'skin') m.roughness = S.skin; }
    for (const [x, m] of keep) if (m.userData?.dm === 'hair' && !m.transparent && m.map) x.customDepthMaterial = cut(m, S.hairCut);
    const at = M.key.target.position, dir = k0.clone().sub(at).normalize(), e1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), e2 = new THREE.Vector3().crossVectors(e1, dir);
    const on = () => { DM_HQ.ao.value = T.ao.texture; DM_HQ.res.value.set(W, H); DM_HQ.k.value = 1; DM_HQ.d.value = S.aoDirect; DM_HQ.w.value.fromArray(S.wrap); DM_HQ.c.value = S.catchlight; };
    fresh(T.sum); const t1 = performance.now(); let f = 0;
    while (f < S.frames) {
      const r = Math.sqrt(dmHalton(f + 1, 5)) * S.soft / 2, a = 2 * Math.PI * dmHalton(f + 1, 7); M.key.position.copy(k0).addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r); M.G.rotation.y = turn;
      cam.setViewOffset(W, H, dmHalton(f + 1, 2) - 0.5, dmHalton(f + 1, 3) - 0.5, W, H); on(); fresh(T.one); R.render(M.scene, cam); pass(addM, T.one.texture, 1 / S.frames, T.sum); f++;
      if (f % 8 === 0 && f < S.frames) { wait(T.one); if (f >= 24 && performance.now() - t1 > S.budget * 0.65) break; await pause(); }
    }
    // the average, on the canvas and brought down to the picture's size
    R.setRenderTarget(null); R.setSize(W, H, false); R.setClearColor(0, 0); R.clear(); pass(sh('gl_FragColor=min(texture2D(t,u)*k,vec4(1.));', { blending: THREE.NoBlending }), T.sum.texture, S.frames / f, null);
    const step = document.createElement('canvas'); step.width = w; step.height = h; const g = step.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, 0, w, h); return step;
  } finally {
    for (const [m, e, r] of was) { m.envMapIntensity = e; m.roughness = r; } for (const [x, , , cd] of keep) x.customDepthMaterial = cd; M.key.position.copy(k0); R.autoClear = auto; R.setRenderTarget(null); dmStudioOff();
    for (const x of made) x.dispose();
  }
}

// ---- the Editor's Driver tab
const DMT = { id: null, year: null, page: 'driver', pose: null, zoom: 'full', find: '', faces: '', busy: 0, n: 0 };
/** Everyone you can dress: you, the grid, then everyone else who has raced or been added. */
function dmPeople(c) {
  const s = latestSeason(); const seen = new Set(); const add = (ids) => ids.filter(d => d && !seen.has(d) && seen.add(d)); const me = add([PLAYER]);
  const grid = add(s.teams.flatMap(t => t.drivers)); const rest = add([...(c.customDrivers || []).map(d => d.id), ...c.seasons.slice().reverse().flatMap(x => Object.keys(x.drivers || {}))].filter(d => dmTeam(c, s, d)));
  return [['You', me], [`${s.year} grid`, grid], ['Raced before', rest]];
}
/** The different suits a driver has worn in the career, latest first: [{ year, t }]. */
function dmWore(c, id) { const out = []; for (const s of c.seasons.slice().reverse()) { const t = teamOf(s, id); if (t) out.push({ year: s.year, t, s }); } return out; }
function dmTabMount(root) {
  let el = DM.tab; if (!el) {
    el = DM.tab = document.createElement('div'); el.className = 'dm';
    el.addEventListener('click', dmClick); el.addEventListener('change', dmChange); el.addEventListener('input', (e) => { if (e.target.id === 'dm-find') { DMT.find = e.target.value; dmList(); } if (e.target.dataset.dmlight) { const d = dmSet(); d.light = { ...d.light, [e.target.dataset.dmlight]: +e.target.value }; dmLights(); dmPaint(); } if (e.target.id === 'dm-ffind') { DMT.faces = e.target.value; dmFaces(); } });
  }
  if (el.parentElement !== root) root.appendChild(el); if (!career()) { el.innerHTML = '<div class="panel"><div class="panel-b muted">Start a career first: the suits come from it.</div></div>'; return; }
  if (!DM.opt) {
    el.innerHTML = '<div class="panel"><div class="panel-b muted"><span class="spinner"></span> Looking in F1 25…</div></div>';
    dmOptions().then(o => { if (ED.tab !== 'driver') return; if (o) dmBuild(); else el.innerHTML = `<div class="panel"><div class="panel-b"><p>Pitwall couldn’t find F1 25 on this computer.</p><button class="btn" data-dm="game">Pick the F1 25 folder…</button></div></div>`; }); return;
  }
  dmBuild();
}
function dmBuild() {
  const c = career(); if (DMT.career !== c.id) { DMT.career = c.id; DMT.id = PLAYER; DMT.year = null; }
  const poses = DMT.page === 'poses', range = (k, n, min, max) => `<div class="he-prow"><span>${n}</span><input type="range" data-dmlight="${k}" min="${min}" max="${max}" step="1"><span class="v" data-dmlv="${k}"></span></div>`;
  DM.tab.innerHTML = `<div class="dm-ed ${poses ? 'dm-poses' : ''}">
    ${poses ? '' : `<section class="panel he-panel"><div class="he-ph"><span class="label">Driver</span></div><div class="he-pb"><input class="he-search" id="dm-find" placeholder="Find a driver" value="${esc(DMT.find)}"><div id="dm-list"></div></div></section>`}
    <section class="panel he-view dm-view" id="dm-view"><canvas id="dm-cv"></canvas>
      <div class="he-vbar"><div class="he-row" id="dm-years"></div><div class="he-row"><div class="seg he-seg"><button data-dmzoom="full">Full body</button><button data-dmzoom="head">Profile</button></div></div></div>
      <div class="he-msg" id="dm-msg"></div><div class="he-foot dm-foot"><span class="he-hint" id="dm-hint"></span><button class="btn sm" data-dm="straight" title="Back to the face looking at the camera">Reset angle</button></div></section>
    ${poses ? `<section class="panel he-panel dm-plist"><div class="he-ph"><span class="label">Poses</span><button class="btn sm" data-dm="back">Back to the drivers</button></div><div class="he-pb"><div class="dm-ph"><span></span>${DM_USES.map(([, n, tip]) => `<b title="${esc(tip)}">${n}</b>`).join('')}</div><div id="dm-poses"></div></div><div class="he-ph he-bt"><span class="muted he-small">Every driver shares these. Tick as many as you like: each driver gets one of the ticked ones at random, and “Make the whole grid” deals them out again. Wins, titles and poles pick one of theirs at random. A win has that race’s trophy, and a title the drivers’ one.</span></div></section>`
    : `<section class="panel he-panel"><div class="he-ph"><span class="label">Face</span><span class="muted he-small" id="dm-face"></span></div><div class="he-pb dm-facebox"><div class="he-row"><button class="btn sm" data-dm="prev" title="Previous face">‹</button><button class="btn sm" data-dm="next" title="Next face">›</button><button class="btn sm ghost" data-dm="auto" id="dm-auto">Automatic</button></div><input class="he-search" id="dm-ffind" placeholder="Find a face" value="${esc(DMT.faces)}"><div id="dm-faces"></div></div>
      <div class="he-ph he-bt"><label class="he-chk"><input type="checkbox" id="dm-cap"> Wears the team cap</label></div><div class="he-pb dm-part" id="dm-design"></div>
      ${r3Can() ? '<div id="dm-helmet"></div>' : ''}<div class="he-ph he-bt"><span class="label">Light, for every driver</span><button class="btn sm ghost" data-dm="light0">Reset</button></div><div class="he-pb dm-part">${range('bright', 'Brightness', -50, 50)}${range('contrast', 'Contrast', -50, 50)}${range('colour', 'Colour', -50, 50)}${range('warm', 'Warmth', -50, 50)}${range('side', 'Side', -100, 100)}</div>
      <div class="he-ph he-bt"><button class="btn" data-dm="poses" style="flex:1">Poses…</button></div></section>`}</div>
    <div class="he-bottom"><label class="he-chk"><input type="checkbox" id="dm-on"> <b>Show these in Pitwall</b> <span class="muted he-small">in place of the drivers’ own pictures</span></label>
      <div class="he-row"><span class="muted he-small" id="dm-status"></span><label class="he-chk he-small" title="Keep this driver’s own pictures"><input type="checkbox" id="dm-off"> Not for this driver</label><button class="btn" data-dm="save-head">Save profile PNG</button><button class="btn" data-dm="save-full">Save full-body PNG</button><button class="btn primary" data-dm="grid">Make the whole grid</button></div></div>`;
  const v = DM.tab.querySelector('#dm-view'); let from = null;
  v.addEventListener('pointerdown', (e) => { if (e.target.closest('button, select, input')) return; if (!DM.cur) return; from = [e.clientX, dmTurn(DM.cur, DMT.zoom) * 180 / Math.PI]; v.setPointerCapture(e.pointerId); });
  v.addEventListener('pointermove', (e) => { if (from && DM.cur) { const d = dmSet(); (d.turn ||= {})[`${DMT.zoom}|${DM.cur.pose}`] = Math.round((((from[1] + (e.clientX - from[0]) * 0.5) % 360) + 540) % 360 - 180); dmPaint(); } });
  const done = () => { if (from) { from = null; dmChanged(); } }; v.addEventListener('pointerup', done); v.addEventListener('pointercancel', done);
  if (DMT.ro) DMT.ro.disconnect(); DMT.ro = new ResizeObserver(() => dmPaint()); DMT.ro.observe(v); dmPanels(); dmShow();
}
/** The light or an angle has changed: the pictures made before go, and are made again as they're needed. */
function dmChanged() { store.save(); clearTimeout(DMT.tidy); DMT.tidy = setTimeout(() => { DM.pics.clear(); dmApi()?.tidy?.([...new Set(DM_ALL.flatMap(([p]) => [dmLook(p, 'full'), dmLook(p, 'head')]))]); }, 1500); }
/** The pose on show: the one picked on the poses page, else the one this view uses. */
const dmShown = () => (DMT.page === 'poses' && DMT.pose) || dmPoseOf(DMT.zoom, career(), DMT.id);
const dmChoice = () => dmCfg().list?.[bodyKey(career(), DMT.id)] || {};
/** Changes a choice for the driver being dressed (undefined takes it away). */
function dmChoose(patch) { const L = dmSet().list, k = bodyKey(career(), DMT.id); const o = { ...L[k], ...patch }; for (const x of Object.keys(o)) if (o[x] === undefined) delete o[x]; if (Object.keys(o).length) L[k] = o; else delete L[k]; store.save(); dmPanels(); dmShow(); }
function dmSeasonShown() { const c = career(); return c.seasons.find(s => s.year === DMT.year && teamOf(s, DMT.id)) || latestSeason(); }
function dmPanels() {
  const c = career(), q = (x) => DM.tab.querySelector(x), L = dmChoice(); if (DMT.page === 'poses') dmPoseList(); else { dmList(); dmFaces(); }
  const sp = dmSpec(c, DMT.id, dmSeasonShown(), { ...L, off: false }); q('#dm-hint').textContent = `${dmPoseName(dmShown())} · drag to turn: every ${DMT.zoom === 'head' ? 'profile' : 'full-body'} picture in this pose uses this angle`;
  q('#dm-on').checked = !!dmCfg().on; q('#dm-off').checked = !!L.off; DM.tab.querySelectorAll('[data-dmzoom]').forEach(b => b.classList.toggle('on', b.dataset.dmzoom === DMT.zoom)); dmYears(c, sp); if (DMT.page === 'poses') return; dmLights();
  q('#dm-cap').checked = !!sp?.cap; q('#dm-cap').disabled = !sp?.head; q('#dm-face').textContent = sp ? dmHeadName(sp.head) : '';
  q('#dm-auto').classList.toggle('on', !L.head); q('#dm-auto').title = dmHeadOf(dmName(c, DMT.id)) ? 'Their own face' : 'The game has no face for this driver: a black helmet';
  dmHelmets(L);
  // My Team's suit: one of the game's patterns, in its colours
  const T = dmTeam(c, dmSeasonShown(), DMT.id)?.t; q('#dm-design').innerHTML = T?.id === MYTEAM ? `<div class="he-row"><span class="muted he-small">Your team’s suit</span><select id="dm-pattern">${DM.opt.designs.map((d, i) => `<option value="${d}" ${sp?.design === d ? 'selected' : ''}>Pattern ${i + 1}</option>`).join('')}</select></div>` : '';
}
/** The helmet you wear in the 3D replay: one of those saved in the helmet editor (only you have a choice: the others wear their own). */
async function dmHelmets(L) {
  const el = DM.tab.querySelector('#dm-helmet'); if (!el) return; if (DMT.id !== PLAYER) { el.innerHTML = ''; return; } let H = []; try { H = (await edApi().list()).filter(x => (x.kind || 'helmet') === 'helmet'); } catch { /* none saved */ } if (!el.isConnected || DMT.id !== PLAYER) return;
  el.innerHTML = `<div class="he-ph he-bt"><span class="label">Helmet</span><span class="muted he-small">for the 3D replay</span></div><div class="he-pb dm-part"><select id="dm-helm"><option value="">Team colours</option>${H.map(h => `<option value="${esc(h.id)}" ${L.helmet === h.id ? 'selected' : ''}>${esc(h.name || 'Untitled')}</option>`).join('')}</select>${H.length ? '' : '<span class="muted he-small">Helmets you save in the helmet editor can be picked here.</span>'}</div>`;
  el.querySelector('#dm-helm').onchange = (e) => { dmChoose({ helmet: e.target.value || undefined }); R3.carsFor = null; };
}
/** The seasons they've raced: each in that year's suit. */
function dmYears(c, sp) {
  const wore = dmWore(c, DMT.id), now = dmSeasonShown(); DM.tab.querySelector('#dm-years').innerHTML = wore.length > 1 ? `<select class="he-mini" id="dm-year" title="The suit follows the team they drove for that year">${wore.map(w => `<option value="${w.year}" ${w.s === now ? 'selected' : ''}>${w.year} · ${esc(w.t.name)}</option>`).join('')}</select>` : sp ? `<span class="muted he-small">${esc(dmTeam(c, now, DMT.id).t.name)}</span>` : '';
}
function dmLights() { const L = dmLightNow(); DM.tab.querySelectorAll('[data-dmlight]').forEach(x => { if (document.activeElement !== x) x.value = L[x.dataset.dmlight]; }); DM.tab.querySelectorAll('[data-dmlv]').forEach(x => { const k = x.dataset.dmlv, v = L[k]; x.textContent = k === 'side' ? (v < -5 ? 'left' : v > 5 ? 'right' : 'front') : (v > 0 ? '+' : '') + v; }); }
/** Every pose with its ticks: a click on its name shows it on the driver. */
function dmPoseList() {
  const on = dmShown(), used = Object.fromEntries(DM_USES.map(([k]) => [k, dmUse(k)])); const el = DM.tab.querySelector('#dm-poses');
  el.innerHTML = DM_POSES.map(([h, L]) => `<div class="he-group"><span class="label">${h}</span></div>${L.map(([p, n]) => `<div class="dm-prow ${p === on ? 'on' : ''}"><button class="dm-who" data-pose="${p}"><span>${n}</span></button>${DM_USES.map(([k, t]) => `<label title="${esc(n)}: ${t}"><input type="checkbox" data-use="${k}" data-p="${p}" aria-label="${esc(n)}: ${t}" ${used[k].includes(p) ? 'checked' : ''}></label>`).join('')}</div>`).join('')}`).join('');
}
function dmList() {
  const c = career(), s = latestSeason(), f = dmPlain(DMT.find);
  DM.tab.querySelector('#dm-list').innerHTML = dmPeople(c).map(([h, ids]) => { const L = ids.filter(d => !f || dmPlain(dmName(c, d)).includes(f)).slice(0, f ? 60 : 200); if (!L.length) return '';
    return `<div class="he-group"><span class="label">${esc(h)}</span></div>${L.map(d => { const t = dmTeam(c, s, d)?.t; const own = dmCfg().list?.[bodyKey(c, d)]?.head; const face = own ? own !== 'helmet' : !!dmHeadOf(dmName(c, d)); return `<button class="dm-who ${d === DMT.id ? 'on' : ''}" data-who="${esc(d)}"><i style="background:${esc(t?.color || '#5E6A82')}"></i><span>${esc(dmName(c, d))}</span>${face ? '' : '<small title="No face in the game: a black helmet, or pick a face">helmet</small>'}</button>`; }).join('')}`; }).join('');
}
const dmFaceList = () => ['helmet', ...DM.opt.heads.filter(h => !dmIsMade(h) && !dmOld(h)).sort(), ...DM.opt.heads.filter(dmOld).sort((a, b) => dmHeadName(a).localeCompare(dmHeadName(b))), ...DM.opt.heads.filter(dmIsMade)];
function dmFaces() {
  const cur = dmChoice().head || dmHeadOf(dmName(career(), DMT.id)) || 'helmet', f = dmPlain(DMT.faces);
  const row = (h) => `<button class="dm-who ${h === cur ? 'on' : ''}" data-face="${h}"><span>${esc(dmHeadName(h === 'helmet' ? null : h))}</span></button>`; const all = dmFaceList().filter(h => !f || dmPlain(dmHeadName(h === 'helmet' ? null : h)).includes(f));
  const part = (n, L) => L.length ? `<div class="he-group"><span class="label">${n}</span></div>${L.map(row).join('')}` : '';
  const el = DM.tab.querySelector('#dm-faces'), top = el.scrollTop; el.innerHTML = (all.includes('helmet') ? row('helmet') : '') + part('Made-up faces', all.filter(dmIsMade)) + part('Real drivers', all.filter(h => h !== 'helmet' && !dmIsMade(h) && !dmOld(h))) + part('Older faces, from add-ons', all.filter(dmOld)); el.scrollTop = top;
}
/** Reads and shows the driver being dressed (the last one asked for wins). */
async function dmShow() {
  const n = ++DMT.n, c = career(), msg = (t) => { const m = DM.tab.querySelector('#dm-msg'); if (m) { m.innerHTML = t; m.style.display = t ? '' : 'none'; } };
  const sp = dmSpec(c, DMT.id, dmSeasonShown(), { ...dmChoice(), off: false }); if (!sp) { msg('This driver hasn’t raced for a team in your career yet.'); return; }
  Object.assign(sp, dmHolding(sp, dmShown(), DM_CUP_GP)); const key = JSON.stringify(sp); if (DM.curKey === key && DM.cur) { msg(''); dmPaint(); return; } msg('<span class="spinner"></span>');
  await (DMT.run = (DMT.run || Promise.resolve()).then(async () => { // (one at a time; the ones passed over while it read are skipped)
    if (n !== DMT.n) return; try { const M = await dmModel(sp); DM.cur?.dispose(); DM.cur = M; DM.curKey = key; if (n === DMT.n) { msg(''); dmPaint(); } } catch (e) { if (n === DMT.n) msg(esc(e.message)); }
  }));
}
function dmPaint() {
  const cv = DM.tab?.querySelector('#dm-cv'), v = DM.tab?.querySelector('#dm-view'); if (!DM.cur || DM.cur.busy || !cv || !v.clientWidth || ED.tab !== 'driver') return; const M = DM.cur, k = Math.min(2, (window.devicePixelRatio || 1) * 1.5), w = Math.round(v.clientWidth * k), h = Math.round(v.clientHeight * k), turn = dmTurn(M, DMT.zoom);
  const room = DMT.zoom === 'full' && (M.hi ??= dmBox(M, 0).hi) + 0.25; dmDraw(M, w, h, room ? { h: Math.max(room, 2 / (w / h)), y: Math.max(room, 2 / (w / h)) / 2 - 0.16, turn } : { h: 0.62, y: M.top - 0.24, x: dmHeadX(M, turn), turn });
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(DM.R.domElement, 0, 0);
}
async function dmClick(e) {
  const t = e.target.closest('[data-dm],[data-who],[data-face],[data-dmzoom],[data-pose]'); if (!t) return;
  if (t.dataset.who) { DMT.id = t.dataset.who; DMT.year = null; dmPanels(); dmShow(); return; }
  if (t.dataset.face) { const f = t.dataset.face; dmChoose({ head: f === (dmHeadOf(dmName(career(), DMT.id)) || 'helmet') ? undefined : f }); return; }
  if (t.dataset.dmzoom) { DMT.zoom = t.dataset.dmzoom; dmPanels(); dmShow(); return; }
  if (t.dataset.pose) { DMT.pose = t.dataset.pose; dmPanels(); dmShow(); return; }
  const a = t.dataset.dm;
  if (a === 'prev' || a === 'next') { const L = dmFaceList(), cur = dmChoice().head || dmHeadOf(dmName(career(), DMT.id)) || 'helmet'; dmChoose({ head: L[(L.indexOf(cur) + (a === 'next' ? 1 : L.length - 1)) % L.length] }); DM.tab.querySelector('#dm-faces .on')?.scrollIntoView({ block: 'nearest' }); }
  if (a === 'auto') dmChoose({ head: undefined });
  if (a === 'straight' && DM.cur) { const d = dmSet(); if (d.turn) delete d.turn[`${DMT.zoom}|${DM.cur.pose}`]; dmPaint(); dmChanged(); }
  if (a === 'light0') { delete dmSet().light; dmLights(); dmPaint(); dmChanged(); }
  if (a === 'poses' || a === 'back') { DMT.page = a === 'poses' ? 'poses' : 'driver'; DMT.pose = null; dmBuild(); }
  if (a === 'game') { const r = await edApi().pickGame(); if (r?.ok) { DM.opt = null; dmTabMount(ED.root); } else if (r?.error) toast(r.error); }
  if ((a === 'save-full' || a === 'save-head') && DM.cur) { const cv = await dmStill(DM.cur, a.slice(5)); const b = await new Promise(r => cv.toBlob(r, 'image/png')); if (await edApi().savePng(new Uint8Array(await b.arrayBuffer()), dmName(career(), DMT.id) + (a === 'save-head' ? ' profile' : ''))) toast('Picture saved'); }
  if (a === 'grid') dmGrid();
}
function dmChange(e) {
  const t = e.target, c = career();
  if (t.id === 'dm-year') { DMT.year = +t.value; dmPanels(); dmShow(); }
  if (t.dataset.use) { // any number of poses for each (the pages need at least one)
    const k = t.dataset.use, p = t.dataset.p, u = (dmSet().uses ||= {}); const L = dmUse(k).filter(x => x !== p); u[k] = t.checked ? [...L, p] : L.length || k !== 'full' && k !== 'head' ? L : [p];
    store.save(); dmPoseList(); DM.tab.querySelector(`[data-use="${k}"][data-p="${p}"]`)?.focus(); }
  if (t.dataset.dmlight) dmChanged();
  if (t.id === 'dm-cap') dmChoose({ cap: t.checked });
  if (t.id === 'dm-on') { dmSet().on = t.checked; store.save(); toast(t.checked ? 'Drivers now wear their team’s suit across Pitwall' : 'Back to the drivers’ own pictures'); }
  if (t.id === 'dm-off') dmChoose({ off: t.checked || undefined });
  if (t.id === 'dm-pattern') { c.myTeam.suit = t.value; store.save(); dmPanels(); dmShow(); }
}
/** Makes the latest season's whole grid, so every page has its pictures ready, and turns them on. */
async function dmGrid() {
  if (DMT.busy) return; DMT.busy = 1; const c = career(), s = latestSeason(), ids = gridIds(s), st = (t) => { const x = DM.tab.querySelector('#dm-status'); if (x) x.textContent = t; }; dmSet().on = true; if (dmUse('full').length > 1 || dmUse('head').length > 1) dmSet().roll = (dmCfg().roll || 0) + 1; store.save(); dmPanels(); let bad = 0; // (each driver's pose is drawn again)
  for (const [i, d] of ids.entries()) { st(`${dmName(c, d)} (${i + 1} of ${ids.length})`); if (!await modelPicReady(c, d, s) && !dmCfg().list?.[bodyKey(c, d)]?.off) bad++; }
  DMT.busy = 0; st(''); toast(bad ? `The grid is ready, except ${plural(bad, 'driver')}` : 'The whole grid is ready');
}
