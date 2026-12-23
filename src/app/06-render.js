/* Pitwall — The page frame: render(), navigation, themes, capitals, pictures. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/* --------------------------------------------------------------- render */
/* ---------------------------------------------------------------- themes */
function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => hex2(Math.round(v + (B[i] - v) * t))).join('');
}
/** A theme for a team we have no preset for (your own team, or a renamed one): derived from its colours. */
function themeFromTeam(t) {
  return { name: t.name, accent: t.color, accent2: t.color2 || '#FFFFFF', base: mixHex('#090B10', t.color, 0.07) };
}
function teamTheme(c, s, teamId) {
  const t = s?.teams.find(x => x.id === teamId);
  if (teamId === MYTEAM && c?.myTeam) return themeFromTeam(c.myTeam);
  if (D.THEMES[teamId]) return { ...D.THEMES[teamId], accent: t?.color || D.THEMES[teamId].accent };
  return t ? themeFromTeam(t) : D.THEMES.classic;
}
function activeTheme() {
  const pref = state.prefs?.theme || 'auto';
  const c = career(); const s = curSeason();
  if (pref === 'auto') return s ? teamTheme(c, s, s.playerTeamId) : D.THEMES.classic;
  if (pref === MYTEAM) return c?.myTeam ? themeFromTeam(c.myTeam) : D.THEMES.classic;
  return D.THEMES[pref] || D.THEMES.classic;
}
const THEME_VARS = ['--bg', '--panel', '--panel-2', '--panel-3', '--line', '--rail'];
/*
  Looks: the app's style, chosen in Settings, each working with the team colours of the theme. Classic is Pitwall as
  it has always been; Broadcast takes F1's TV graphics (near-black, red stripes, heavy capitals, team-colour bars);
  Paddock is light and editorial; Livery makes the team colour the whole look. Each uses your fonts.
*/
const UI_STYLES = [
  ['classic', 'Classic', 'Pitwall as it has always been: the blue-black timing screen, tinted by your team'],
  ['broadcast', 'Broadcast', 'F1’s TV graphics: near-black, red stripes, bold capitals and team-colour bars'],
  ['paddock', 'Paddock', 'Light and editorial, like F1’s website: easy to read in daylight and on a phone'],
  ['livery', 'Livery', 'Your team’s colour is the whole look, with its livery stripes'],
];
const uiStyle = () => UI_STYLES.some(x => x[0] === state.uiStyle) ? state.uiStyle : 'classic';
const LOOK_PALETTES = { broadcast: ['#15151E', '#1F1F27', '#26262F', '#2E2E38', '#363642', '#0E0E14'], paddock: ['#F4F4F1', '#FFFFFF', '#F7F7F4', '#EDEDE8', '#DCDCD5', '#FFFFFF'] };
/** Your uploaded fonts: a display face (headings, numbers; regular and bold), a body face, and one for first names (a
 *  script, as F1 has used since 2025: the driver pages and the graphics; without one, first names use the display face). */
const FONT_SLOTS = [['display', 'Display (headings and numbers)', 400], ['displayBold', 'Display, bold', 700], ['body', 'Body text', 400], ['first', 'First names (driver pages and graphics)', 400]];
let sysFonts = null; // fonts installed on this PC, once listed: [{ full, family }]
/** A copy of an installed font's file, as a data URL (for devices that don't have it): null where it can't be read. */
async function localFontData(name) {
  try {
    const list = await window.queryLocalFonts(); const n = name.toLowerCase();
    const f = list.find(x => x.fullName.toLowerCase() === n) || list.find(x => x.family.toLowerCase() === n && /regular|book|normal/i.test(x.style)) || list.find(x => x.family.toLowerCase() === n);
    const blob = f && await f.blob(); if (!blob || blob.size > 3e6) return null;
    return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(blob); });
  } catch { return null; }
}
function applyFonts() {
  const F = state.fonts || {}; const key = FONT_SLOTS.map(([k]) => (F[k]?.name || F[k]?.local || '') + (F[k]?.data ? '+' : '')).join('|');
  let el = document.getElementById('user-fonts'); if (el?.dataset.key === key) return;
  if (!el) { el = document.createElement('style'); el.id = 'user-fonts'; document.head.appendChild(el); }
  el.dataset.key = key;
  // an uploaded file, or a font installed on this PC (by its full name; its family name works as a fallback). An
  // installed font also carries a copy of its file, so a phone or tablet without it installed still shows it.
  const q = (n) => n.replace(/["\\]/g, '');
  const face = (fam, k, w) => !F[k] ? '' : `@font-face { font-family: "${fam}"; src: ${[F[k].local ? `local("${q(F[k].local)}")` : '', F[k].data ? `url("${F[k].data}")` : ''].filter(Boolean).join(', ')}; font-weight: ${w}; font-display: swap; }`;
  const fallback = (k) => F[k]?.local ? `"${q(F[k].family || F[k].local)}", ` : '';
  const disp = F.display || F.displayBold; const bodyF = F.body;
  el.textContent = [face('PW Display', 'display', '100 599'), face('PW Display', 'displayBold', '600 900'), face('PW Body', 'body', '100 900'), face('PW First', 'first', '100 900'),
    `:root { ${disp ? `--font-display: "PW Display", ${fallback('display') || fallback('displayBold')}"Bahnschrift", "Barlow Condensed", sans-serif;` : ''} ${bodyF ? `--font-body: "PW Body", ${fallback('body')}"Segoe UI", system-ui, sans-serif;` : ''} ${F.first ? `--font-first: "PW First", ${fallback('first')}var(--font-display); --first-scale: 1.55;` : ''} }`].join('\n');
}
function fontsPanel() {
  const F = state.fonts || {};
  return `<div class="panel"><div class="panel-h"><h2>Fonts</h2><span class="muted" style="font-size:12px">Use your own, such as F1’s fonts</span></div><div class="panel-b stack">
    ${FONT_SLOTS.map(([k, l]) => `<div class="row" style="gap:8px"><span style="min-width:240px">${l}</span>${F[k] ? `<span class="muted" style="font-size:12px;font-family:${k === 'body' ? 'var(--font-body)' : k === 'first' ? 'var(--font-first)' : 'var(--font-display)'};${k === 'displayBold' ? 'font-weight:700' : ''}">${esc(F[k].local ? `${F[k].local} (installed${F[k].data ? ', copied for your phone' : ''})` : F[k].name)}</span>${F[k].local && !F[k].data ? `<button class="btn sm" data-act="font-embed" data-k="${k}">Copy for your phone</button>` : ''}<button class="btn sm ghost" data-act="font-clear" data-k="${k}">Remove</button>` : `<label class="btn sm">Upload<input type="file" accept=".ttf,.otf,.woff,.woff2,font/*" data-ch="font-upload" data-k="${k}" hidden></label><span class="muted" style="font-size:12px">or</span><input type="text" list="sys-fonts" placeholder="An installed font…" data-ch="font-local" data-k="${k}" style="width:240px">`}</div>`).join('')}
    <datalist id="sys-fonts">${(sysFonts || []).map(x => `<option value="${esc(x.full)}">${esc(x.family)}</option>`).join('')}</datalist>
    <div class="row" style="gap:8px">${sysFonts ? `<span class="muted" style="font-size:12px">${plural(sysFonts.length, 'installed font')} listed: start typing a name to pick one</span>` : `<button class="btn sm ghost" data-act="font-list">List my installed fonts</button><span class="muted" style="font-size:12px">or type a font’s name</span>`}</div>
    <p class="muted" style="font-size:12px;margin:0">F1’s fonts belong to Formula 1, so they can’t come with Pitwall: if you have them, upload the files here (TTF, OTF or WOFF). For the F1 look, use Formula1 Display Regular for display, Formula1 Display Bold for bold, Titillium Web (free) or Formula1 Display Regular for body text, and Northwell (a script by Set Sail Studios, sold separately) for first names. Fonts are kept with your data, so a paired phone or tablet shows them too (an installed font is copied in when you pick it).</p></div></div>`;
}
/*
  The app's icon: your logo (the one at the top left: yours if you uploaded one, else the F1 logo that comes with
  Pitwall) on a dark rounded square, for the window and taskbar and the Pitwall shortcuts (desktop, Start menu, pinned
  taskbar). Drawn here, saved by the main process as an icon file in your data folder; only when the logo changes. No
  logo: the main process goes back to Pitwall's own icon.
*/
let _iconSig = null;
function syncAppIcon() {
  if (!window.api?.setAppIcon) return; const url = gfxLogoUrl() || ''; const sig = url.length + ':' + url.slice(-64);
  if (sig === _iconSig) return; _iconSig = sig;
  if (!url) { window.api.setAppIcon(null).catch(() => {}); return; }
  const im = new Image();
  im.onload = () => { try {
    const S = 256, pad = 40, R = 56; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    g.fillStyle = '#15151E'; g.beginPath(); g.moveTo(R, 0); g.arcTo(S, 0, S, S, R); g.arcTo(S, S, 0, S, R); g.arcTo(0, S, 0, 0, R); g.arcTo(0, 0, S, 0, R); g.closePath(); g.fill();
    const w = im.naturalWidth || im.width || S, h = im.naturalHeight || im.height || S; const k = Math.min((S - 2 * pad) / w, (S - 2 * pad) / h);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
    window.api.setAppIcon(cv.toDataURL('image/png')).catch(() => {});
  } catch (e) { console.error(e); } };
  im.onerror = () => { _iconSig = null; }; im.src = url;
}
function applyTheme() {
  applyFonts();
  const th = activeTheme();
  const st = document.documentElement.style;
  st.setProperty('--team', th.accent);
  st.setProperty('--team-ink', contrastInk(th.accent));
  st.setProperty('--team-2', th.accent2);
  st.setProperty('--team-2-ink', contrastInk(th.accent2));
  st.setProperty('--fia-logo', fiaLogoUrl() ? `url("${fiaLogoUrl()}")` : 'none'); document.documentElement.classList.toggle('has-fia', !!fiaLogoUrl());
  st.setProperty('--fv-logo', gfxLogoUrl() ? `url("${gfxLogoUrl()}")` : 'none');
  syncAppIcon();
  const look = uiStyle(); document.documentElement.dataset.style = look;
  if (LOOK_PALETTES[look]) { THEME_VARS.forEach((v, i) => st.setProperty(v, LOOK_PALETTES[look][i])); return; }
  if (look === 'livery') { // a dark shade of the team's colour throughout
    const base = mixHex('#06070A', th.accent, 0.17); const lift = mixHex('#FFFFFF', th.accent, 0.45);
    const vals = [base, mixHex(base, lift, 0.07), mixHex(base, lift, 0.11), mixHex(base, lift, 0.16), mixHex(base, lift, 0.22), mixHex(base, '#000000', 0.4)];
    THEME_VARS.forEach((v, i) => st.setProperty(v, vals[i])); return;
  }
  if (!th.base) { THEME_VARS.forEach(v => st.removeProperty(v)); return; }
  // lift the panels from the team's dark base, with a hint of the accent so they read as one palette
  const lift = mixHex('#FFFFFF', th.accent, 0.3);
  const vals = [th.base, mixHex(th.base, lift, 0.045), mixHex(th.base, lift, 0.075), mixHex(th.base, lift, 0.11), mixHex(th.base, lift, 0.155), mixHex(th.base, '#000000', 0.35)];
  THEME_VARS.forEach((v, i) => st.setProperty(v, vals[i]));
}

/*
  F1-style capitals: drivers' surnames, countries and race names show in capitals wherever they appear. It's done on
  the page as it's drawn (text only, never form fields), so the data keeps its normal spelling.
*/
let _caps = { key: null, re: null };
function capsRe() {
  const c = career(); const S = c?.seasons || [];
  const key = `${c?.id}|${S.length}|${S.reduce((a, s) => a + Object.keys(s.drivers || {}).length + (s.calendar || []).length, 0)}|${Object.keys(c?.generated || {}).length}|${c?.customDrivers?.length}|${c?.profile?.last}|${Object.keys(D.TRACKS || {}).length}`; // (a track added brings its country)
  if (_caps.key === key) return _caps.re;
  const words = new Set();
  const addName = (n) => { const l = lastName(n); if (l && l.length >= 3 && /^\p{Lu}/u.test(l.replace(/^(de|van|von|di|da|del|der) /, ''))) words.add(l); };
  Object.values(D.DRIVERS || {}).forEach(d => addName(d.name));
  for (const s of S) { Object.values(s.drivers || {}).forEach(d => addName(d.name)); (s.calendar || []).forEach(r => r.name && words.add(r.name)); }
  Object.values(c?.generated || {}).forEach(d => addName(d.name)); (c?.customDrivers || []).forEach(d => addName(d.name));
  if (c?.profile?.last?.length >= 3) words.add(c.profile.last);
  Object.values(D.TRACKS || {}).forEach(x => x.country && words.add(x.country));
  const list = [...words].sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  _caps = { key, re: list.length ? new RegExp(`(?<![\\p{L}])(${list.join('|')})(?![\\p{L}])`, 'gu') : null };
  return _caps.re;
}
const CAPS_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
function capsNode(n, re) {
  if (n.nodeType === 3) { const p = n.parentNode; if (!p || CAPS_SKIP.has(p.nodeName) || p.closest?.('.no-caps,[contenteditable]')) return; re.lastIndex = 0; const v = n.nodeValue.replace(re, m => m.toUpperCase()); if (v !== n.nodeValue) n.nodeValue = v; return; }
  if (n.nodeType !== 1 || CAPS_SKIP.has(n.nodeName) || n.matches('.no-caps,[contenteditable]')) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); const all = []; while (w.nextNode()) all.push(w.currentNode); all.forEach(x => capsNode(x, re));
}
if (typeof MutationObserver !== 'undefined') new MutationObserver((muts) => {
  if (state.caps === false) return; let re; try { re = capsRe(); } catch { return; } if (!re) return;
  for (const m of muts) { if (m.type === 'characterData') capsNode(m.target, re); else m.addedNodes.forEach(x => capsNode(x, re)); }
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
function render() {
  renderGen++;
  if (typeof clipEnd === 'function' && R3.clip && R3.clip.view !== ui.view) clipEnd(); // (a story's video, left behind)
  // a real driver's career: the real moves the season has reached
  { const c = career(); if (realDriverOf(c) && applyRealMoves(c, latestSeason())) { renderGen++; store.save(); } }
  { const c = career(); if (c && settleRumours(c)) { renderGen++; store.save(); } }
  syncPlayer();
  applyTheme();
  document.body.classList.toggle('rail-auto', state.prefs?.railPinned === false); // the sidebar folded away until pointed at
  const main = $('#main');
  const keepScroll = main.dataset.view === viewKey();
  const top = main.scrollTop;
  $('#rail').innerHTML = renderRail();
  $('#topbar').innerHTML = renderTopbar();
  main.innerHTML = (ui.view === 'setup' ? '' : updateNoticeHtml() + gameNoticeHtml()) + renderView();
  main.dataset.view = viewKey();
  if (typeof fillGraphics === 'function') setTimeout(fillGraphics, 0);
  fitText(main);
  if (typeof socVideoPosters === 'function') setTimeout(socVideoPosters, 0); // the videos' first frames in Stories
  if (typeof reelAfter === 'function') setTimeout(reelAfter, 0); // highlights' chapters, montages' videos
  if (typeof flAnimate === 'function') flAnimate();
  if (typeof r3Mount === 'function') r3Mount(); // the 3D replay's view, kept alive across redraws
  if (ui.modal?.kind === 'next' && typeof drawNextSeasonModal === 'function') drawNextSeasonModal(); // the calendar edited inside it
  if (typeof champBarView === 'function') main.querySelectorAll('.champ-bar').forEach(champBarView);
  main.scrollTop = keepScroll ? top : 0;
  if (typeof edMount === 'function') edMount(); // the helmet editor's page, kept alive across redraws
}
/** Names in fixed-width cards (.fit) shrink until they fit, so a wide uploaded font never cuts them off. */
function fitText(root) {
  for (const el of root.querySelectorAll('.fit')) {
    el.style.fontSize = ''; let sz = parseFloat(getComputedStyle(el).fontSize);
    while (sz > 9 && el.scrollWidth > el.clientWidth + 1) { sz -= 1; el.style.fontSize = sz + 'px'; }
  }
}
window.addEventListener('resize', () => fitText(document));
document.fonts?.addEventListener?.('loadingdone', () => fitText(document));
const viewKey = () => `${ui.view}|${ui.round}|${ui.session}|${ui.seasonIdx}|${ui.driverId}|${ui.trackId}|${ui.teamId}`;

const NAV = [
  ['dashboard', 'Dashboard', 'home'],
  ['calendar', 'Season', 'flag'],
  ['standings', 'Standings', 'trophy'],
  ['now', 'Current Weekend', 'flag'],
  ['replay', 'Race Replay', 'play'],
  ['performance', 'Performance', 'gauge'],
  ['stories', 'Stories', 'news'],
  ['transfers', 'Transfers', 'swap'],
  ['h2h', 'Head to Head', 'vs'],
  ['stats', 'Career Stats', 'stats'],
  ['drivers', 'Drivers', 'helmet'],
  ['teams', 'Teams', 'garage'],
  ['tracks', 'Circuits', 'track'],
  ['world', 'World Map', 'globe'],
  ['hof', 'Hall of Fame', 'laurel'],
  ['records', 'Records', 'medal'],
  ['media', 'Media', 'mic'],
  ['editor', 'Editor', 'brush'], // (the desktop app: the editor, 27-editor.js)
  ['settings', 'Settings', 'gear'],
  ['help', 'Help', 'help'], // (it lists the race engineer's instructions)
];
const navActive = () => ({ forecast: 'standings', weekend: 'calendar', driver: 'drivers', track: 'tracks', team: 'teams', review: 'stats' }[ui.view] || ui.view);
const setNavOpen = (on) => document.body.classList.toggle('nav-open', on);

/** Small screens: a bar with the menu button and the page name; the rail slides in as a drawer. */
function renderTopbar() {
  const c = career();
  const here = NAV.find(n => n[0] === navActive());
  const title = ui.view === 'weekend' && ui.round ? (curSeason()?.calendar.find(r => r.id === ui.round)?.name || 'Weekend') : here ? here[1] : 'Pitwall';
  return `${c ? `<button class="icon-btn menu-btn" data-act="nav-toggle" aria-label="Menu">${ICON.menu}</button>` : ''}
    ${gfxLogoUrl() ? '<span class="brand-logo sm" role="img" aria-label="Logo"></span>' : `<div class="brand-mark" style="color:var(--team-ink)">${ICON.logo}</div>`}
    <div class="topbar-title">${esc(c ? title : 'Pitwall')}</div>`;
}

function renderRail() {
  const c = career();
  const s = curSeason();
  const nav = NAV.filter(([id]) => id !== 'help' || !!window.api?.engineer).filter(([id]) => id !== 'editor' || !!window.api?.editor).filter(([id]) => c?.realSeason ? REAL_VIEWS.includes(id) : !c?.single || SINGLE_VIEWS.includes(id)).map(([id, label, ic]) => [id, label, ICON[ic]]);
  return `
    <div class="brand">${gfxLogoUrl() ? '<span class="brand-logo" role="img" aria-label="Logo"></span>' : `<div class="brand-mark" style="color:var(--team-ink)">${ICON.logo}</div><div class="brand-name">PITWALL</div>`}<button class="icon-btn rail-pin ${state.prefs?.railPinned === false ? '' : 'on'}" data-act="rail-pin" title="${state.prefs?.railPinned === false ? 'Keep the sidebar open' : 'Fold the sidebar away (it opens when you point at it)'}" aria-label="Pin the sidebar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/></svg></button></div>
    ${c ? `<div class="career-pill">
      ${c.myTeam ? `<div class="row" style="gap:8px;flex-wrap:nowrap">${teamBadge(c.myTeam, 28)}<span class="label">My Team · ${esc(c.myTeam.name)}</span></div>` : `<span class="label">${c.realSeason ? 'Real season' : c.single ? 'Single weekend' : 'Driver Career'}</span>`}
      ${c.realSeason ? `<span class="who">${esc(String(s?.year || ''))} Formula 1 season</span><span class="muted" style="font-size:12px">${c.real?.checked ? `Results checked ${new Date(c.real.checked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Looking for results…'}</span>` : isPrincipal(c) ? `<span class="who"><span class="n" style="font-size:12px">TP</span>${esc(c.profile.first)} ${esc(c.profile.last)}</span>`
        : `<span class="who">${avatar(c, s, PLAYER, 26)}<span class="n">${esc(s?.drivers?.[PLAYER]?.number ?? c.profile.number)}</span>${esc(c.profile.first)} ${esc(c.profile.last)}</span>`}
      ${c.realSeason ? '' : `<span class="muted" style="font-size:12px">${esc(s?.teams.find(t => t.id === s.playerTeamId)?.name || '')} · ${s?.year || ''}</span>`}
    </div>` : ''}
    ${c ? `<nav class="nav">${nav.map(([id, label, ic]) => `<button data-act="nav" data-view="${id}" class="${navActive() === id ? 'active' : ''}">${ic}<span>${label}</span>${id === 'now' && isLive() ? '<i class="live-dot" title="Tracking a race live"></i>' : ''}</button>`).join('')}</nav>` : ''}
    <div class="rail-foot">
      ${state.careers.length > 1 ? `<label class="field"><span>Career save</span><select data-ch="switch-career">${state.careers.map(x => `<option value="${x.id}" ${x.id === state.activeCareerId ? 'selected' : ''}>${x.realSeason ? `Real season · ${realYear()}` : `${esc(x.profile.first)} ${esc(x.profile.last)}${x.single ? ` · ${x.single.year} single weekend` : ` · ${x.seasons.length} season${x.seasons.length > 1 ? 's' : ''}`}`}</option>`).join('')}</select></label>` : ''}
      <button class="btn ghost sm" data-act="new-career">+ New career</button>
    </div>`;
}

function renderView() {
  if (ui.view === 'setup' || !career()) return renderSetup();
  if (career().single && !SINGLE_VIEWS.includes(ui.view)) ui.view = 'now'; // a single weekend is only the weekend, and its replays
  if (career().realSeason && !REAL_VIEWS.includes(ui.view)) ui.view = 'standings'; // the real season: only what reads a season
  switch (ui.view) {
    case 'calendar': return renderCalendar();
    case 'weekend': return renderWeekend();
    case 'standings': return renderStandings();
    case 'h2h': return renderH2H();
    case 'stats': return renderStats();
    case 'drivers': return renderDrivers();
    case 'driver': return renderDriver();
    case 'teams': return renderTeams();
    case 'team': return renderTeam();
    case 'forecast': ui.view = 'standings'; ui.standingsTab = 'forecast'; return renderForecast();
    case 'now': return renderCurrentWeekend();
    case 'replay': return renderReplay();
    case 'performance': return renderPerformance();
    case 'stories': return renderStories();
    case 'transfers': return renderTransfers();
    case 'tracks': return renderTracks();
    case 'track': return renderTrack();
    case 'myteam': ui.view = 'dashboard'; return renderDashboard();
    case 'hof': return renderHof();
    case 'world': return renderWorld();
    case 'records': return renderRecords();
    case 'review': return renderReview();
    case 'media': return renderMedia();
    case 'settings': return renderSettings();
    case 'editor': return typeof renderEditor === 'function' ? renderEditor() : renderDashboard();
    case 'help': return window.api?.engineer ? renderHelp() : renderDashboard();
    default: return renderDashboard();
  }
}

function seasonPicker(c, idx, act = 'pick-season') {
  if (c.seasons.length < 2) return '';
  if (c.seasons.length > 5) return `<select class="season-sel" data-ch="season-sel" data-to="${act}" style="width:auto" title="Season">${c.seasons.slice().reverse().map(s => `<option value="${s.index}" ${s.index === idx ? 'selected' : ''}>${s.year}${s.historic === 'sim' ? ' · simulated' : s.historic ? ' · real' : ''}</option>`).join('')}</select>`;
  return `<div class="seg">${c.seasons.map((s, i) => `<button data-act="${act}" data-idx="${i}" class="${i === idx ? 'on' : ''}">${s.year}</button>`).join('')}</div>`;
}

function drvCell(s, id, opts = {}) {
  return `<div class="drv">${avatar(career(), s, id, opts.size || 24)}
    <span class="ab">${esc(dAbbr(s, id))}</span><span class="nm">${esc(opts.name || (s.drivers[id] ? dName(s, id) : id === PLAYER_ID ? dName(s, id) : anyName(id)))}</span>
    ${opts.team ? `<span class="tm">${esc(teamOf(s, id)?.name || '')}</span>` : ''}</div>`;
}

/* --------------------------------------------------------------- pictures */
// Photos and logos. Real drivers and teams share one set across every career: the ones you upload, else the ones
// that come with Pitwall (pictures.js); removing one that came with it keeps it removed (null) until you restore it.
// Your own driver, custom drivers and My Team keep theirs on the career.
const imgStore = () => (state.images ||= { drivers: {}, teams: {} });
const BUILT_IN = typeof DEFAULT_IMAGES === 'undefined' ? {} : DEFAULT_IMAGES;
/** A real driver's or team's picture: kind is drivers, teams or cars. */
function picOf(kind, id) {
  const own = state.images?.[kind];
  if (own && Object.prototype.hasOwnProperty.call(own, id)) return own[id] || null;
  return BUILT_IN[kind]?.[id] || null;
}
/** Sets or removes one: removing a built-in picture remembers that you did. */
function setPic(kind, id, url) {
  const own = (imgStore()[kind] ||= {});
  if (url) own[id] = url; else if (BUILT_IN[kind]?.[id]) own[id] = null; else delete own[id];
}
/** Back to the picture that came with Pitwall. */
const restorePic = (kind, id) => { delete imgStore()[kind]?.[id]; };
// The other pictures that come with Pitwall work the same way: full-body pictures (bodies), each team's default driver
// (teamBodies), the default driver, the trophies and the graphics' logo. Yours take their place; one you remove stays
// removed (null) until you go back to the default.
const hasOwn = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const sameImg = (a, b) => (a?.url ?? a ?? null) === (b?.url ?? b ?? null);
/** Whether a picture you set (own) can go back to a different one that comes with Pitwall (built). */
const canDefault = (own, k, built) => !!built && hasOwn(own, k) && !sameImg(own[k], built);
function teamBodyOf(root) { const all = state.images?.teamBodies; const b = hasOwn(all, root) ? all[root] : BUILT_IN.teamBodies?.[root]; return b?.url ? b : null; }
function defaultBodyOf() { const im = state.images; const b = hasOwn(im, 'defaultBody') ? im.defaultBody : BUILT_IN.defaultBody; return b?.url ? b : null; }
/** The logo at the top of the graphics (F1's). */
/** The FIA's badge the user uploaded (Race Control, the safety car and flags), or null: a plain round badge then. */
const fiaLogoUrl = () => state.fiaLogo || null;
const gfxLogoUrl = () => hasOwn(state, 'gfxLogo') ? state.gfxLogo || null : BUILT_IN.logo || null;
const canRestore = (kind, id) => !!BUILT_IN[kind]?.[id] && state.images?.[kind]?.[id] !== undefined && state.images[kind][id] !== BUILT_IN[kind][id];
function driverPhoto(c, id) {
  if (id === PLAYER_ID) return c?.profile.photo || null;
  const cd = c?.customDrivers?.find(x => x.id === id);
  return cd ? cd.photo || null : picOf('drivers', id);
}
/*
  Headshots from full-body pictures: a driver with no photo is shown with a square cut from the top of their full body
  (their own, else their team's default driver, else the default driver), so one upload covers both.
*/
const _heads = new Map(); let _headWait = null;
function bodyHead(url) {
  if (!url) return null; if (_heads.has(url)) return _heads.get(url);
  _heads.set(url, null);
  loadImg(url).then(im => {
    if (!im) return;
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height; const sc = Math.min(1, 400 / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, cw, ch);
    const d = x.getImageData(0, 0, cw, ch).data; const op = (xx, yy) => d[(yy * cw + xx) * 4 + 3] > 24;
    let y0 = 0, y1 = ch - 1; while (y0 < ch && ![...Array(cw).keys()].some(xx => op(xx, y0))) y0++; while (y1 > y0 && ![...Array(cw).keys()].some(xx => op(xx, y1))) y1--;
    const bh = y1 - y0 + 1; const ym = Math.min(ch - 1, y0 + Math.round(bh * 0.06)); let a = cw, b = -1; for (let xx = 0; xx < cw; xx++) if (op(xx, ym)) { if (xx < a) a = xx; if (xx > b) b = xx; }
    const cx = b < 0 ? cw / 2 : (a + b) / 2; const side = Math.max(8, bh * 0.2);
    const out = document.createElement('canvas'); out.width = out.height = 160;
    out.getContext('2d').drawImage(cv, cx - side / 2, y0 - side * 0.04, side, side, 0, 0, 160, 160);
    _heads.set(url, out.toDataURL('image/png'));
    clearTimeout(_headWait); _headWait = setTimeout(() => render(), 80);
  });
  return null;
}
/*
  Portraits for cards and banners: head and upper body, framed the same whatever the card's width and height. A
  full-body cut-out is measured once (where the figure starts and ends, and where the head is across) and placed by
  the frame's height: the head near the top, the body down to about the waist. A square headshot fills the height.
*/
const _frames = new Map(); let _frameWait = null;
function bodyFrame(url) {
  if (_frames.has(url)) return _frames.get(url);
  _frames.set(url, null);
  loadImg(url).then(im => {
    if (!im) return;
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height; const sc = Math.min(1, 300 / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, cw, ch);
    const d = x.getImageData(0, 0, cw, ch).data; const op = (xx, yy) => d[(yy * cw + xx) * 4 + 3] > 24;
    const row = (yy) => { for (let xx = 0; xx < cw; xx++) if (op(xx, yy)) return true; return false; };
    let y0 = 0, y1 = ch - 1; while (y0 < ch && !row(y0)) y0++; while (y1 > y0 && !row(y1)) y1--;
    const bh = y1 - y0 + 1; const ym = Math.min(ch - 1, y0 + Math.round(bh * 0.06)); let a = cw, b = -1; for (let xx = 0; xx < cw; xx++) if (op(xx, ym)) { if (xx < a) a = xx; if (xx > b) b = xx; }
    _frames.set(url, { y0: y0 / ch, bh: bh / ch, hx: b < 0 ? 0.5 : (a + b) / 2 / cw });
    clearTimeout(_frameWait); _frameWait = setTimeout(() => render(), 80);
  });
  return null;
}
/**
 * A driver's portrait inside a positioned frame (the card): their own full body, else their photo, else their team's
 * (or the default) driver. x: where the head sits across the frame (0–1); span: how much of the figure fills the
 * frame's height (0.42: head to waist); generic: false keeps to the driver's own pictures. Nobody is mirrored. ''
 * when there is no picture.
 */
function portrait(c, id, s, { x = 0.62, span = 0.42, top = 0.05, cls = '', generic = true } = {}) {
  const own = modelPic(c, id, s) || bodyOf(c, id); const photo = driverPhoto(c, id); const b = own || (photo || !generic ? null : bodyFor(c, id, s));
  if (b) {
    const f = bodyFrame(b.url) || { y0: 0.02, bh: 0.96, hx: 0.5 };
    return `<span class="pt ${cls}" data-look="${esc(b.look || 'center')}"><img class="pt-body" src="${esc(b.url)}" alt="" style="--span:${(span * f.bh).toFixed(4)};--y0:${f.y0.toFixed(4)};--hx:${f.hx.toFixed(4)};--x:${x * 100}%;--top:${top * 100}%"></span>`;
  }
  return photo ? `<span class="pt ${cls}"><img class="pt-head" src="${esc(photo)}" alt="" style="--x:${x * 100}%"></span>` : '';
}
/** The face to show for a driver: their photo, else a head cut from their full-body picture (or its fallbacks). */
function headOf(c, id, s = curSeason()) { return modelPic(c, id, s)?.head || driverPhoto(c, id) || bodyHead(bodyFor(c, id, s)?.url); }
/** headOf for the story graphics, waiting for the cut. */
async function headOfAsync(c, id, s) { const p = (await modelPicReady(c, id, s))?.head || driverPhoto(c, id); if (p) return p; const u = bodyFor(c, id, s)?.url; if (!u) return null; bodyHead(u); for (let n = 0; n < 40 && !_heads.get(u); n++) await new Promise(r => setTimeout(r, 25)); return _heads.get(u) || null; }
function setDriverPhoto(c, id, url) {
  if (id === PLAYER_ID) { c.profile.photo = url; return; }
  const cd = c?.customDrivers?.find(x => x.id === id);
  if (cd) cd.photo = url;
  else setPic('drivers', id, url);
}
/*
  Full-body pictures for the special graphics (title showdowns, permutations, ratings, Driver of the Day): a cut-out
  on a transparent background, with the way the driver faces in it (left, right or center, as you look at it), so a
  graphic can mirror them to face where it needs. Real drivers share one across careers; your own driver and custom
  drivers keep theirs per career.
*/
const bodyKey = (c, id) => id === PLAYER_ID || c?.customDrivers?.some(x => x.id === id) ? `${c?.id}:${id}` : id;
/** { url, look } or null. */
function bodyOf(c, id) { const k = bodyKey(c, id); const all = state.images?.bodies; const b = hasOwn(all, k) ? all[k] : k.includes(':') ? null : BUILT_IN.bodies?.[k]; return b?.url ? b : null; }
/**
 * The picture a driver is shown with: their own full body, else their team's default driver (Team page), else the
 * default driver (Settings → Pictures). s: the season that says which team they drive for.
 */
function bodyFor(c, id, s = null) {
  const own = modelPic(c, id, s) || bodyOf(c, id); if (own) return own; // (modelPic: from the game, in the season's suit, 27b-drivers.js)
  const tm = s && teamOf(s, id); const root = tm && (D.TEAM_BIO[tm.id]?.lineage?.[0] || tm.id);
  const tb = root && teamBodyOf(root); if (tb) return { look: 'center', ...tb, fallback: 'team' };
  const df = defaultBodyOf(); return df ? { look: 'center', ...df, fallback: 'default' } : null;
}
function setBody(c, id, patch) {
  const all = (imgStore().bodies ||= {}); const k = bodyKey(c, id); const built = k.includes(':') ? null : BUILT_IN.bodies?.[k];
  if (patch === null) { if (built) all[k] = null; else delete all[k]; } else all[k] = { look: 'center', ...(hasOwn(all, k) ? all[k] : built), ...patch };
}
const readBody = (file) => readImage(file, { max: 1400, type: 'image/webp' });
/** A championship trophy for the title graphics: kind driver or team. */
const trophyOf = (kind) => hasOwn(state.gfxTrophy, kind) ? state.gfxTrophy[kind] || null : BUILT_IN.trophy?.[kind] || null;
const BODY_LOOKS = [['left', 'Looking left'], ['center', 'Straight ahead'], ['right', 'Looking right']];
/** Upload, facing and remove controls for a driver's full-body picture. */
function bodyControls(c, id, { thumb = true } = {}) {
  const b = bodyOf(c, id);
  return `<div class="body-ctl">${thumb && b ? `<img class="body-thumb" src="${esc(b.url)}" alt="">` : ''}
    <label class="btn sm file-btn">${ICON.camera} ${b ? 'Replace' : 'Upload'} full-body picture<input type="file" accept="image/png,image/webp" data-ch="body-upload" data-id="${esc(id)}" hidden></label>
    ${b ? `<select data-ch="body-look" data-id="${esc(id)}" title="Which way the driver faces in the picture, as you look at it">${BODY_LOOKS.map(([v, l]) => `<option value="${v}" ${b.look === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn sm ghost danger" data-act="body-clear" data-id="${esc(id)}">Remove</button>` : ''}${canDefault(state.images?.bodies, bodyKey(c, id), bodyKey(c, id).includes(':') ? null : BUILT_IN.bodies?.[bodyKey(c, id)]) ? `<button class="btn sm ghost" data-act="body-default" data-id="${esc(id)}" title="The picture that comes with Pitwall">Default</button>` : ''}</div>`;
}
/**
 * A team's logo: My Team's and your own teams' own; else one you uploaded (or removed) for it; else, in an older season
 * (year), the badge that season's add-on has for it, if it's that season's own (oldLogo); else Pitwall's.
 */
const teamLogoUrl = (c, id, year = null) => id === MYTEAM ? c?.myTeam?.logo || null : c?.customTeams?.[id] ? c.customTeams[id].logo || null : (year && !picMine('teams', id) && oldLogo(year, id)) || picOf('teams', id);
/** The logo of a team as a season holds it (s.teams), as it was that season. */
const teamLogoOf = (c, t) => t ? teamLogoUrl(c, t.id, teamYear(c, t)) : null;
/** Whether you've put your own picture in (or taken Pitwall's out). */
function picMine(kind, id) { const own = state.images?.[kind]; return !!own && Object.prototype.hasOwnProperty.call(own, id) && own[id] !== (BUILT_IN[kind]?.[id] || null); }
/** Which season a team, as a season holds it, is from (for its logo that year), or null. */
let _tyC = null, _tyM = new WeakMap();
function teamYear(c, t) {
  if (!c || !t || typeof t !== 'object') return null; if (_tyC !== c) { _tyC = c; _tyM = new WeakMap(); }
  let y = _tyM.get(t); if (y === undefined) { for (const s of c.seasons || []) for (const x of s.teams || []) _tyM.set(x, s.year); y = _tyM.get(t) ?? null; if (y == null) _tyM.set(t, null); }
  return y;
}
/*
  Older seasons' team badges (2010–2024), from add-ons installed with F1 25's SWOFTY launcher, read from the player's
  own install (never kept in Pitwall): only a season's own (Toro Rosso, Force India, Renault, Manor…), not today's
  teams' copied in. Asked for once a year; the page is drawn again when they come.
*/
const OLD_LOGOS = {};
// the game's team slots each of Pitwall's teams is in, in the add-ons (the first a season has)
const TEAM_SLOT = { mercedes: 'mercedes', redbull: 'redbull', ferrari: 'ferrari', williams: 'williams', mclaren: 'mclaren', haas: 'haas', sauber: 'sauber', forceindia: 'force_india', racingpoint: 'force_india', aston: 'force_india', renault: 'lotus', lotus: 'lotus', alpine: 'lotus', rb: 'toro_rosso', manor: ['manor', 'marussia'], marussia: ['marussia', 'manor'], caterham: 'caterham' };
const teamSlots = (id) => [].concat(TEAM_SLOT[id] || TEAM_SLOT[typeof teamRoot === 'function' ? teamRoot(id) : id] || []);
/** A team's own badge in an older season (a picture's address), or null (none, or not here yet: then it's asked for). */
function oldLogo(year, id) {
  if (!(year >= 2010 && year <= 2024) || !window.api?.seasonLogos) return null; const slots = teamSlots(id); if (!slots.length) return null;
  const Y = OLD_LOGOS[year]; if (!Y?.v) { oldLogosLoad(year); return null; } for (const k of slots) if (Y.v[k]) return Y.v[k]; return null;
}
/** A season's badges, once they're ready to draw (for the graphics that are drawn once: wait for this first). */
function oldLogosLoad(year) {
  if (!(year >= 2010 && year <= 2024) || !window.api?.seasonLogos) return Promise.resolve({}); const Y = OLD_LOGOS[year] ||= { v: null };
  return Y.p ||= window.api.seasonLogos(year).then((r) => { const v = {}; for (const [k, t] of Object.entries(r || {})) { const u = bc7Picture(t); if (u) v[k] = u; } Y.v = v; if (Object.keys(v).length && typeof dmRefresh === 'function') dmRefresh(); return v; }).catch(() => (Y.v = {}));
}
/** A BC7 picture (the game's: { w, h, data }) as a PNG's address, cut to what's drawn in it; null if this computer can't. */
let _bc7 = null;
function bc7Picture(t) {
  try {
    if (!_bc7) {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }), ext = gl?.getExtension('EXT_texture_compression_bptc'); if (!ext) { _bc7 = { none: true }; return null; }
      const sh = (k, src) => { const o = gl.createShader(k); gl.shaderSource(o, src); gl.compileShader(o); return o; }, p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 uv; void main() { vec2 q = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); uv = q; gl_Position = vec4(q * 2.0 - 1.0, 0.0, 1.0); }'));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform sampler2D t; in vec2 uv; out vec4 o; void main() { o = texture(t, vec2(uv.x, 1.0 - uv.y)); }'));
      gl.linkProgram(p); _bc7 = { cv, gl, ext, p, tex: gl.createTexture() };
    }
    if (_bc7.none) return null; const { cv, gl, ext, p, tex } = _bc7, w = t.w, h = t.h, data = t.data instanceof Uint8Array ? t.data : new Uint8Array(t.data); if (!w || !h || w % 4 || h % 4 || data.length < w * h) return null;
    cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.compressedTexImage2D(gl.TEXTURE_2D, 0, ext.COMPRESSED_RGBA_BPTC_UNORM_EXT, w, h, 0, data.subarray(0, w * h));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // (read bottom row first) and cut to the drawn part, with a little room
    let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[((h - 1 - y) * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const pad = 2; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const ow = x1 - x0 + 1, oh = y1 - y0 + 1, im = new ImageData(ow, oh); for (let y = 0; y < oh; y++) { const r = (h - 1 - (y0 + y)) * w * 4; im.data.set(px.subarray(r + x0 * 4, r + (x1 + 1) * 4), y * ow * 4); }
    const out = document.createElement('canvas'); out.width = ow; out.height = oh; out.getContext('2d').putImageData(im, 0, 0); return out.toDataURL('image/png');
  } catch (e) { console.warn('old team logo', e); return null; }
}
function initials(name) {
  const w = String(name || '?').replace(/[^\p{L}\s-]/gu, '').split(/[\s-]+/).filter(Boolean);
  return ((w[0]?.[0] || '?') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
}
/** Round driver picture: the uploaded photo, or initials in the team's colours. */
function avatar(c, s, id, size = 28) {
  const col = (s && teamOf(s, id)?.color) || '#5E6A82';
  const url = headOf(c, id, s);
  const st = `width:${size}px;height:${size}px;--c:${col}`;
  if (url) return `<img class="avatar" src="${esc(url)}" alt="" style="${st}">`;
  const name = id === PLAYER_ID && c ? `${c.profile.first} ${c.profile.last}` : s?.drivers[id]?.name || D.DRIVERS[id]?.name || c?.customDrivers?.find(x => x.id === id)?.name || D.HIST_DRIVERS[id] || id;
  return `<span class="avatar gen" style="${st};color:${contrastInk(col)};font-size:${Math.max(9, Math.round(size * 0.36))}px" aria-hidden="true">${esc(initials(name))}</span>`;
}
/** Team logo: the uploaded one, or a badge in the team's colours. */
function teamLogo(c, t, size = 22) {
  if (!t) return '';
  const bio = D.TEAM_BIO[t.id];
  const meta = t.id === MYTEAM && c?.myTeam ? { ...t, ...c.myTeam } : { ...t, short: bio?.short, color2: bio?.color2 };
  return teamBadge({ ...meta, logo: teamLogoOf(c, t) }, size);
}

function readImage(file, { max = 256, square = false, type = 'image/png' } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) { reject(new Error('Pick an image file (PNG, JPG, SVG or WebP)')); return; }
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('That file could not be read'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That image could not be read'));
      img.onload = () => {
        const w0 = img.naturalWidth || max, h0 = img.naturalHeight || max;
        // photos: crop to a square, keeping the top of portrait shots where the face usually is
        const side = Math.min(w0, h0);
        const [sx, sy, sw, sh] = square ? [(w0 - side) / 2, 0, side, side] : [0, 0, w0, h0];
        const k = Math.min(1, max / Math.max(sw, sh));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
        cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL(type, 0.9));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
const readLogo = (file) => readImage(file, { max: 256 });
const readPhoto = (file) => readImage(file, { max: 220, square: true, type: 'image/webp' });
const readCar = (file) => readImage(file, { max: 1000, type: 'image/webp' });
/** A team's car picture: for the profile banners and the undercut graphic. */
const carPhoto = (c, id) => !id ? null : (id === MYTEAM ? c?.myTeam?.car : picOf('cars', id) || picOf('cars', teamRoot(id))) || paintedCar(c, id);

/** Upload / remove controls for a driver photo or team logo. kind: driver | team | setup */
/** Upload and remove for a fallback driver picture: scope 'team' (id: the team) or 'default'. */
function fallbackControls(scope, id = '') {
  const has = scope === 'team' ? !!teamBodyOf(id) : !!defaultBodyOf();
  const dflt = scope === 'team' ? canDefault(state.images?.teamBodies, id, BUILT_IN.teamBodies?.[id]) : canDefault(state.images, 'defaultBody', BUILT_IN.defaultBody);
  return `<label class="btn sm file-btn">${ICON.camera} ${has ? 'Replace' : 'Upload'} default driver<input type="file" accept="image/png,image/webp" data-ch="fallback-upload" data-scope="${scope}" data-id="${esc(id)}" hidden></label>${has ? `<button class="btn sm ghost danger" data-act="fallback-clear" data-scope="${scope}" data-id="${esc(id)}">Remove</button>` : ''}${dflt ? `<button class="btn sm ghost" data-act="fallback-default" data-scope="${scope}" data-id="${esc(id)}" title="The default driver that comes with Pitwall">Default</button>` : ''}`;
}
function pictureControls(kind, id, has, label = kind === 'team' ? 'logo' : 'photo') {
  const pk = { driver: 'drivers', team: 'teams', car: 'cars' }[kind];
  return `<label class="btn sm file-btn">${ICON.camera} ${has ? 'Replace' : 'Upload'} ${label}<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif" data-ch="pic-upload" data-kind="${kind}" data-id="${esc(id)}" hidden></label>
    ${has ? `<button class="btn sm ghost danger" data-act="pic-clear" data-kind="${kind}" data-id="${esc(id)}">Remove</button>` : ''}
    ${pk && canRestore(pk, id) ? `<button class="btn sm ghost" data-act="pic-default" data-kind="${pk}" data-id="${esc(id)}" title="The ${label} that comes with Pitwall">Default ${label}</button>` : ''}`;
}
function photoModal(id) { ui.modal = { kind: 'photo', id }; drawPhotoModal(); }
function drawPhotoModal() {
  const c = career(); const s = latestSeason(); const id = ui.modal.id;
  const name = id === PLAYER_ID ? `${c.profile.first} ${c.profile.last}` : allKnownDrivers(c, s)[id]?.name || id;
  const has = !!driverPhoto(c, id);
  modal(`<div class="modal-h"><h2>Add a photo for ${esc(name)}</h2><button class="icon-btn" data-act="modal-close">${ICON.x}</button></div>
    <div class="modal-b"><div class="row" style="gap:18px;flex-wrap:nowrap">${avatar(c, s, id, 96)}
      <div class="stack" style="gap:10px"><p class="muted">Real drivers can be given photos from their profile page. Drivers you create need one from you: a square head-and-shoulders shot works best. Images are cropped to a square and kept in your save file.</p>
      <div class="row">${pictureControls('driver', id, has)}</div>
      <label class="row muted" style="gap:8px">Date of birth <input type="date" data-ch="dob" data-id="${id}" value="${esc(bornOf(c, id) || '')}" style="width:auto"></label>
      <span class="muted" style="font-size:12px">Used for ages and age records such as youngest winner.</span></div></div></div>
    <div class="modal-f"><button class="btn ${has ? 'primary' : 'ghost'}" data-act="modal-close">${has ? 'Done' : 'Skip for now'}</button></div>`);
}
