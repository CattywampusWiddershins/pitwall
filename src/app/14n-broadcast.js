/* Pitwall — the broadcast opening. Part of the renderer, split into files that load in order (see index.html).
   Three sections drawn on a canvas, timed to the theme song's parts (14m): the title sequence (every driver in turn,
   close-ups of the cars between, ending on the user's logo), the race intro (starting on that same logo screen: the
   Grand Prix's title card, the globe turning to the circuit, the track with its sectors and corners, the tyres) and the
   starting grid (a cover card, then two at a time from the back to pole, with the whole grid down the middle). The
   grid's part of the song loops, and plays again under the results pages. bcPrep gathers what they show; bcDraw draws
   one at a moment of the video. */
'use strict';
/* The race intro, as long as the broadcast's (s): its parts start at these; the circuit's map is drawn in 2 s, its sectors in 2 s, its corners in 2 s. The last part is the 3D fly-over the grid comes after. */
const BCI = { len: 63, card: 2, globe: 5.5, track: 17.5, tyres: 39.5, air: 53.8, draw: 0.8, sec: 3.4, secOff: 10.5, cor: 12, gx: 0.7, bx: 0.45, bin: 0.55 }; /* (gx: the globe zooming in and dissolving into the circuit; bx, bin: the red bars closing over the circuit and opening on the tyres) */
const BC = { slot: 2.0, car: 1.5, logo: 2.6, pair: 2.6, wipe: 0.7, mosaic: 0.45, cover: 0.45 };
/** Everything the opening shows for one race (k: 'R' or 'SPR'). */
async function bcPrep(s, rid, k = 'R', say) {
  const c = career(), rounds = activeRounds(s), ri = rounds.findIndex(r => r.id === rid), r = rounds[ri]; if (!r) return null;
  const w = s.weekends[rid], sd = w?.sessions?.[k], tid = trackOf(r), T = D.TRACKS[tid] || {}, up = (t) => String(t || '').toUpperCase(), img = async (u) => { try { return u ? await loadImg(u) : null; } catch { return null; } };
  // the grid: the game's, else qualifying's order, else the result's
  const res = sd?.results || [], g = sd?.game?.grid; let order = res.map(x => x.d);
  if (g && Object.values(g).some(Boolean)) order = order.slice().sort((a, b) => (g[a] || 99) - (g[b] || 99));
  else { const qk = k === 'SPR' ? ['SQ', 'SQ3'] : ['Q', 'Q3']; const q = qk.map(x => w?.sessions?.[x]?.results).find(x => x?.length); if (q) { const qo = q.map(x => x.d); order = order.slice().sort((a, b) => (qo.indexOf(a) + 1 || 99) - (qo.indexOf(b) + 1 || 99)); } }
  await oldLogosLoad(s.year); const logos = {}, logo = async (t) => t ? logos[t.id] ??= await img(teamLogoUrl(c, t.id, s.year)) : null;
  const first = (d) => { const n = dName(s, d), l = lastName(n); return n.slice(0, Math.max(0, n.length - l.length)).trim(); };
  const drivers = []; let n = 0;
  for (const d of order) {
    say?.(`Getting the drivers ready… (${++n} of ${order.length})`); let u = null; try { u = (await modelPicReady(c, d, s))?.url; } catch { } u ||= bodyOf(c, d)?.url || bodyFor(c, d, s)?.url || driverPhoto(c, d);
    const t = teamOf(s, d); drivers.push({ d, first: first(d), last: up(lastName(dName(s, d))), abbr: dAbbr(s, d), num: s.drivers[d]?.number ?? '', team: up(t?.name), tc: teamColor(s, d) || '#888', logo: await logo(t), pic: await img(u) });
  }
  // the cars for the close-ups: a few, the leader's among them
  const lead = driverStandings(s, seasonStats(s, ri))[0]?.id, carIds = [...new Set([lead, ...order.slice(0, 6)].filter(Boolean))].slice(0, 5), cars = { si: s.index, ids: carIds };
  say?.('Building the cars…'); try { await tfCars(cars); } catch (e) { console.warn('opening cars', e); }
  // the circuit: where it is, its shape, its numbers
  const cc = A.country[T.country] || null, wc = (window.F1WORLD?.circuits || []).filter(x => x.track === tid || x.cc === cc), ci = wc.find(x => x.track === tid) || wc.find(x => x.loc === T.city) || wc[0] || null;
  const prev = rounds[ri - 1], pT = prev && D.TRACKS[trackOf(prev)], pc = pT && (window.F1WORLD?.circuits || []).find(x => x.track === trackOf(prev) || x.cc === A.country[pT.country]);
  const path = A.maps[tid] || T.map || learnedTrackPath(tid) || null; let pts = null;
  if (path) { const pe = document.createElementNS('http://www.w3.org/2000/svg', 'path'); pe.setAttribute('d', path); const L = pe.getTotalLength(); pts = []; for (let i = 0; i <= 240; i++) { const p = pe.getPointAtLength(L * i / 240); pts.push([p.x, p.y]); } }
  const tyres = (() => { try { const got = new Set(); for (const x of Object.values(w?.sessions || {})) for (const st of Object.values(x?.game?.tyreSets?.sets || {})) if (st?.actual >= 16 && st.actual <= 22) got.add(st.actual); const C = { 16: 5, 17: 4, 18: 3, 19: 2, 20: 1, 21: 0, 22: 6 }; return [...got].sort((a, b) => C[b] - C[a]).slice(0, 3).map(v => C[v]); } catch { return []; } })();
  const lastWin = (() => { for (let j = s.index - 1; j >= 0; j--) { const ps = c.seasons[j], pr = ps && activeRounds(ps).find(x => trackOf(x) === tid), wd = pr && ps.weekends[pr.id]?.sessions?.R?.results?.[0]?.d; if (wd) return up(lastName(dName(ps, wd))); } const h = T.history?.[0]; return h ? h[1] : ''; })();
  const order0 = bcOrder(c, s, ri, k, drivers);
  return { order: order0.list, decider: order0.decider, s, r, k, ri, year: s.year, gp: up(gpTitle(r)), country: up(T.country || r.venue || r.name), city: T.city || r.venue || '', drivers, cars, carIds, logo: await img(gfxLogoUrl()), feat: typeof worldFeaturesLow === 'function' ? worldFeaturesLow() : null, at: ci ? [ci.lon, ci.lat] : null, from: pc ? [pc.lon, pc.lat] : null,
    pts, km: T.km, laps: T.laps ? Math.round(T.laps * (raceLength(s, rid) || 100) / 100) : '', corners: T.corners, record: T.record, lastWin, tyres, tyPace: bcPace(s, r), sprint: k === 'SPR' };
}
/** Race pace on the medium and the hard against the soft, from practice (seconds; null where there's none to go by). */
/** The race intro's last shot: from Turn 1, high, looking back down the straight at the grid (pole at lap distance s0), u s in. */
function bcT1(W, s0, u) {
  let T = W.t1; if (!T || T.s0 !== Math.round(s0)) { const P = (s) => r3At(W, W.lap, s, 0), a = P(s0); let prev = a, run = 0, h0 = null, hit = null;
    for (let k = 1; k < 600 && run < 1200; k++) { const p = P(s0 + k * 3), dx = p.x - prev.x, dz = p.z - prev.z, st = Math.hypot(dx, dz); if (st < 1e-3) continue; run += st; prev = p; const h = Math.atan2(dx, dz);
      if (h0 == null) { if (run > 25) h0 = Math.atan2(p.x - a.x, p.z - a.z); continue; } const d = Math.atan2(Math.sin(h - h0), Math.cos(h - h0)); if (Math.abs(d) > 0.4) { hit = { p, run }; break; } }
    h0 ??= 0; const D = { x: Math.sin(h0), z: Math.cos(h0) }, far = Math.min(hit ? hit.run + 20 : 300, 300); /* (past the turn-in, in the run-off: the straight's own line; a long straight's, part way down it) */
    T = W.t1 = { s0: Math.round(s0), a, D, far }; }
  const { a, D, far } = T, side = -4 + u * 0.6, c = { x: a.x + D.x * far + D.z * side, z: a.z + D.z * far - D.x * side }, y = a.y + 6 + far * 0.05 - u * 0.15;
  const l = new THREE.Vector3(a.x - D.x * 45, a.y + 0.5, a.z - D.z * 45), dist = Math.hypot(c.x - l.x, c.z - l.z), fov = Math.max(5, Math.min(38, 2 * Math.atan(24 / dist) * 180 / Math.PI)) * (1 - u * 0.006);
  return { x: c.x, y, z: c.z, l, fov };
}
function bcPace(s, r) { try { const G = strategyRuns(s, r).grid || {}, base = [16, 17, 18].map(k => G[k]?.base || null), b0 = Math.min(...base.filter(Boolean)); return isFinite(b0) ? base.map(v => v ? (v - b0) / 1000 : null) : []; } catch { return []; } }
/**
 * The title sequence's order: teams in reverse of last season's constructors' order (a new team first), and last
 * season's champion last. In a final race that decides the title, its contenders come last of all: the defending
 * champion last among them, else the leader going in.
 */
function bcOrder(c, s, ri, k, drivers) {
  const prev = c.seasons[s.index - 1]; let tRank = new Map(), champ = null;
  try { if (prev) { constructorStandings(prev, seasonStats(prev)).forEach((x, j) => { tRank.set(x.team?.id, j); tRank.set(x.team?.name, j); }); champ = driverStandings(prev, seasonStats(prev))[0]?.id || null; } } catch { }
  if (!tRank.size) try { constructorStandings(s, seasonStats(s, ri)).forEach((x, j) => { tRank.set(x.team?.id, j); tRank.set(x.team?.name, j); }); } catch { }
  const WAS = { audi: 'sauber' }, by = (x) => { const t = teamOf(s, x.d), id = t?.id; return tRank.has(id) ? tRank.get(id) : tRank.has(WAS[id]) ? tRank.get(WAS[id]) : tRank.has(t?.name) ? tRank.get(t.name) : 99; } /* (by the team, whatever it's called now: a renamed one keeps its place) */, R = activeRounds(s).length, on = k === 'R' && ri === R - 1 ? sdOn(s) : null;
  let L = drivers.slice().sort((a, b) => by(b) - by(a) || (teamOf(s, a.d)?.id || '').localeCompare(teamOf(s, b.d)?.id || '') || a.d.localeCompare(b.d)); const last = (id) => { const x = L.find(y => y.d === id); if (x) { L = L.filter(y => y !== x); L.push(x); } };
  if (champ) last(champ);
  if (on) { let st = []; try { st = driverStandings(s, seasonStats(s, ri)); } catch { } const pts = (id) => st.find(x => x.id === id)?.pts ?? 0, ids = on.P.clinch.map(o => o.x.id).sort((a, b) => pts(a) - pts(b)); if (champ && ids.includes(champ)) { ids.splice(ids.indexOf(champ), 1); ids.push(champ); } for (const id of ids) last(id); }
  return { list: L, decider: !!on };
}
/** How long each section is: the title sequence and the intro fill their parts of the song (or a set length without one); the grid, a pair at a time. */
function bcLens(B, th) {
  const S = th?.sec, title = S?.title ? S.title[1] - S.title[0] : 30, intro = S?.intro ? S.intro[1] - S.intro[0] : 26;
  return { title: thMax('title'), intro: BCI.len, grid: BC.pair * (1 + Math.ceil(B.drivers.length / 2)) }; /* (each as long as the broadcast's: a song part shorter than that is looped to fill it) */
}
const bcFont = () => getComputedStyle(document.body).getPropertyValue('--font-display').trim() || 'sans-serif';
const bcFirst = () => { const cs = getComputedStyle(document.body); return [cs.getPropertyValue('--font-first').trim() || bcFont(), +cs.getPropertyValue('--first-scale') || 1]; };
const bcCl = (v) => Math.max(0, Math.min(1, v)), bcOut = (v) => 1 - (1 - bcCl(v)) ** 3;
/** Our texture: a dot grid and two bars drifting across. */
function bcTex(g, W, H, t, col = 'rgba(225,6,0,.16)') {
  const q = W / 100; g.save(); g.fillStyle = 'rgba(255,255,255,.06)'; for (let y = q * 0.6; y < H; y += q * 1.2) for (let x = q * 0.6; x < W; x += q * 1.2) g.fillRect(x, y, q * 0.12, q * 0.12);
  for (const [y, h, sp] of [[0.18, 7, 1], [0.64, 3, -0.7]]) { const x = ((t * sp * 0.06) % 1 + 1) % 1 * W * 1.6 - W * 0.6, gr = g.createLinearGradient(x, 0, x + W, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.setTransform(1, 0, -0.45, 1, 0, 0); g.fillRect(x, H * y, W, h * q); g.setTransform(1, 0, 0, 1, 0, 0); }
  g.restore();
}
function bcLogo(g, W, H, B, cx, cy, h) { const L = B.logo; if (L) { const w = L.width * h / L.height; g.drawImage(L, cx - w / 2, cy - h / 2, w, h); } else { g.font = `900 italic ${h * 0.8}px ${bcFont()}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('PITWALL', cx, cy); } }
/** The logo screen: the title sequence ends on it and the race intro starts on it (z: how far it's grown or shrunk). */
function bcLogoScreen(g, W, H, B, t, z = 1, a = 1) { g.fillStyle = '#0d0e13'; g.fillRect(0, 0, W, H); bcTex(g, W, H, t); g.globalAlpha = a; bcLogo(g, W, H, B, W / 2, H / 2, H * 0.16 * z); g.globalAlpha = 1; }
/** A picture, cover-fitted, anchored at its bottom. */
function bcPic(g, im, x, y, w, h, fx = 0.5) { if (!im) return; const k = Math.max(w / im.width, h / im.height) * 0.98, iw = im.width * k, ih = im.height * k; g.drawImage(im, x + (w - iw) * fx, y + h - ih, iw, ih); }

/* ---- the title sequence ---- */
function bcTitlePlan(B, len) {
  const lg = Math.min(typeof OP3 !== 'undefined' ? OP3.logo : 3, len * 0.25), L = B.order, room = len - lg, carEvery = 3, has = !!(B.noir?.length || B.cars.cars), nc = has ? Math.floor((L.length - 1) / carEvery) : 0, per = Math.max(1.1, Math.min(BC.slot, (room - nc * BC.car) / L.length)), fit = Math.max(3, Math.floor((room - nc * BC.car) / per)), list = L.slice(-fit), shots = []; let t = 0; /* (everyone, each a little quicker if need be) */
  list.forEach((x, j) => { if (j && j % carEvery === 0 && has && j < list.length - 2) { const id = B.carIds[(j / carEvery) % B.carIds.length]; shots.push({ car: id, noir: B.noir?.length ? B.noir[(j / carEvery - 1) % B.noir.length] : null, t0: t, t1: t + BC.car, az: [8, 56, 20, 44][(j / carEvery) % 4] }); t += BC.car; } /* (noir: racing filmed in black, white and red, see noir.js; else a picture of a car) */ shots.push({ x, t0: t, t1: t + per }); t += per; });
  const k = room / Math.max(1, t); for (const s of shots) { s.t0 = s.t0 * k + lg; s.t1 = s.t1 * k + lg; } if (shots[0]) { shots[0].after = true; shots[0].a0 = 0; } /* (no fade in: seen through the logo's gap; and moving from the start of the logo, so it's going by the time it's seen; it still ends when it did) */ shots.unshift({ lg: true, t0: 0, t1: lg }); return shots; /* (first, the logo zooming in) */
}
function bcTitleDraw(g, W, H, B, t, len, only = null) {
  const P = B.titlePlan ||= bcTitlePlan(B, len), q = bcQ(W, H), font = bcFont(), [ff, fs] = bcFirst();
  const sh = only || P.find(x => t >= x.t0 && t < x.t1) || P[P.length - 1], s0 = sh.a0 ?? sh.t0, u = (t - s0) / (sh.t1 - s0), zoom = 1.08 - 0.08 * u; /* (a0: where its own movement starts, before it's on screen) */
  if (sh.lg) { const nx = P[P.indexOf(sh) + 1]; if (nx) { bcTitleDraw(g, W, H, B, t, len, nx); const e = bcCl((t - sh.t0 - (sh.t1 - sh.t0) * 0.2) / ((sh.t1 - sh.t0) * 0.6)); if (e < 1) { g.fillStyle = `rgba(0,0,0,${1 - e * e * (3 - 2 * e)})`; g.fillRect(0, 0, W, H); } } /* (the first driver, behind the logo, already going: their shot fades in inside its gap as the camera closes in) */
    g.globalAlpha = B.lg?.gap ? 1 : 1 - bcCl((t - sh.t1 + 0.45) / 0.45); if (!(B.lg && preDraw(g, W, H, B.lg.frames, t * B.lg.fps))) bcLogoZoom(g, W, H, B, t); g.globalAlpha = 1; return; } /* (the logo in 3D, made beforehand, else the picture; without a gap to fly into, it fades to them) */
  g.fillStyle = '#07080b'; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
  if (sh.car) { // a close-up: the car, big and cropped, sliding past in a red glow
    const rg = g.createRadialGradient(W * 0.55, H * 0.55, 0, W * 0.55, H * 0.55, W * 0.6); rg.addColorStop(0, 'rgba(225,6,0,.45)'); rg.addColorStop(1, 'rgba(5,5,7,1)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    const im = tfCarPic(B.cars, sh.car, sh.az, 8, 2048); if (im) { const w = W * 1.9, h = w / 2, x = -W * 0.45 + (u - 0.5) * -W * 0.25; g.globalAlpha = 0.25; g.drawImage(im, x - q * 3, H * 0.55 - h / 2, w, h); g.globalAlpha = 1; g.drawImage(im, x, H * 0.55 - h / 2, w, h); }
  } else { // a driver: their colour, their name across the screen behind them, then in front
    const x = sh.x, rg = g.createRadialGradient(W * 0.68, H * 0.6, 0, W * 0.68, H * 0.6, W * 0.5); rg.addColorStop(0, x.tc + '66'); rg.addColorStop(1, 'rgba(7,8,11,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); bcTex(g, W, H, t, x.tc + '22');
    g.font = `900 italic ${22 * q}px ${font}`; g.textBaseline = 'top'; g.textAlign = 'left'; g.lineWidth = 0.15 * q; g.strokeStyle = 'rgba(255,255,255,.08)'; g.strokeText(x.last, -2 * q + u * 4 * q, 8 * q);
    if (x.pic) { const k = H * 0.9 / x.pic.height, iw = x.pic.width * k; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 3 * q; g.drawImage(x.pic, W * 0.68 - iw / 2, H * 0.08, iw, H * 0.9); g.shadowBlur = 0; } /* (the whole driver, never cropped) */
    const a = bcOut(u / 0.25); g.globalAlpha = a; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.save(); g.translate(30 * q, 24.5 * q); g.rotate(-0.1); g.font = `${3.8 * q * fs}px ${ff}`; g.fillStyle = x.tc; g.fillText(x.first, 0, 0); g.restore();
    g.font = `900 italic ${6.4 * q}px ${font}`; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = q; g.fillText(x.last, 33 * q - (1 - a) * 3 * q, 31 * q); g.shadowBlur = 0;
    g.font = `700 ${1.3 * q}px ${font}`; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(`${x.num}  ·  ${x.team}`, 33 * q, 34.5 * q); g.globalAlpha = 1;
  }
  g.restore(); if (!sh.after && u < 0.12) { g.fillStyle = `rgba(0,0,0,${1 - u / 0.12})`; g.fillRect(0, 0, W, H); }
}

/* ---- the race intro ---- */
function bcIntroDraw(g, W, H, B, t, len) { bcIntroBody(g, W, H, B, t, len); if (t < BCI.air) bcLogo(g, W, H, B, ...bcIntroLogo(B, W, H, t)); }
/** The logo's place in the top left corner, where it stays through the race intro: [x, y, its height]. */
function bcCornerAt(B, W, H) { const q = bcQ(W, H), h = 2.6 * q, L = B.logo, w = L ? L.width * h / L.height : h * 3; return [2.8 * q + w / 2, 2.7 * q + h / 2, h]; }
/** Where the intro's logo is at t: gliding to the corner from the middle (where the logo screen left it), or in a title decider from where it was on the showdown's gantry; then in the corner. */
function bcIntroLogo(B, W, H, t) {
  const C = bcCornerAt(B, W, H); if (t >= BCI.card) return C; const F = bcLgFrom(B, W, H), A = F || [W / 2, H / 2, H * 0.16], v = bcCl((t - (F ? 0.1 : 0.2)) / 1.2), e = v * v * (3 - 2 * v); return A.map((x, i) => x + (C[i] - x) * e);
}
/** Where the logo was on the showdown's gantry as it ended, in a picture W × H (B.lgFrom: the showdown itself, drawn at this size; or where it was in its pictures made beforehand, w × h, cover-fitted). */
function bcLgFrom(B, W, H) { const F = B.lgFrom; if (!F) return null; if (F.D) return tfGateLogo(F.D, W, H); const p = preFit(F.w, F.h, W, H)(F.r); return [p[0], p[1], F.r[2] * Math.max(W / F.w, H / F.h)]; }
function bcIntroBody(g, W, H, B, t, len) {
  const q = bcQ(W, H), font = bcFont(), cut = [BCI.card, BCI.globe, BCI.track], trk = BCI.tyres - BCI.track;
  if (t < cut[0]) { g.fillStyle = '#0d0e13'; g.fillRect(0, 0, W, H); g.globalAlpha = B.lgFrom ? bcCl(t / 0.6) : 1; bcTex(g, W, H, t); g.globalAlpha = 1; return; } /* (the logo screen, its logo on its way to the corner; in a decider out of the gantry's fade, its texture coming up) */
  if (t >= cut[2] && t < cut[2] + trk) { bcTrackDraw(g, W, H, B, t - cut[2], trk); if (t < cut[2] + BCI.gx) bcGlobeOut(g, W, H, B, (t - cut[2]) / BCI.gx, len); if (t > cut[2] + trk - BCI.bx) bcBars(g, W, H, (t - (cut[2] + trk - BCI.bx)) / BCI.bx, '#e10600', '#e10600'); return; } /* (it fills its own background, or leaves the 3D under it; the globe dissolves into it, and the red bars close over its end) */
  if (t >= cut[1] && t < cut[2] && B.globe) { g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H); preDraw(g, W, H, B.globe.frames, (t - cut[1]) * B.globe.fps); return; } /* (the globe in 3D, made beforehand, see opening-3d.js) */
  if (t >= cut[2] + trk && typeof tyLive === 'function' && tyLive(B)) { if (B.ty) tyDraw(g, W, H, B, t - cut[2] - trk); tyOver(g, W, H, B, t - cut[2] - trk); if (t < cut[2] + trk + BCI.bin) bcBarsBack(g, W, H, (t - cut[2] - trk) / BCI.bin, '#e10600', '#e10600'); return; } /* (the tyres in 3D: made beforehand, or a video's 3D under it; opened on by the red bars) */
  g.fillStyle = '#0b0c11'; g.fillRect(0, 0, W, H); bcTex(g, W, H, t);
  if (t < cut[1]) { // the title card
    const u = (t - cut[0]) / (cut[1] - cut[0]), a = bcOut(u / 0.15) * (1 - bcCl((u - 0.9) / 0.1)); g.globalAlpha = a; bcBrandBars(g, W / 2, q, [[0, H * 0.25, 0, 1], [H * 0.74, H, 1, 0]]); /* (clear of the words) */
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#aaa'; g.font = `600 ${1.3 * q}px ${font}`; g.fillText(B.sprint ? 'FORMULA 1 · SPRINT' : 'FORMULA 1', W / 2, H * 0.32);
    const words = B.gp.replace(' GRAND PRIX', '').trim(); g.fillStyle = '#fff'; g.font = `900 italic ${6 * q}px ${font}`; g.fillText(words, W / 2, H * 0.44); g.fillText('GRAND PRIX', W / 2, H * 0.56);
    g.fillStyle = '#e10600'; g.font = `600 ${1.6 * q}px ${font}`; g.fillText(String(B.year).split('').join(' '), W / 2, H * 0.68); g.globalAlpha = 1; return;
  }
  if (t < cut[2]) { // the globe, turning from the last round to this one
    const u = (t - cut[1]) / (cut[2] - cut[1]), to = B.at || [0, 0], fr = B.from || [to[0] - 60, to[1] - 10], e = bcOut(u / 0.6), rot = [-(fr[0] + (to[0] - fr[0]) * e), -(fr[1] + (to[1] - fr[1]) * e) * 0.7, 0];
    const R0 = H * 0.36, cx = W / 2, cy = H * 0.46; if (window.d3 && B.feat) { const pr = d3.geoOrthographic().rotate(rot).translate([cx, cy]).scale(R0).clipAngle(90), pa = d3.geoPath(pr, g);
      const sea = g.createRadialGradient(cx - R0 * 0.3, cy - R0 * 0.3, 0, cx, cy, R0); sea.addColorStop(0, '#16100f'); sea.addColorStop(1, '#040404'); g.beginPath(); g.arc(cx, cy, R0, 0, Math.PI * 2); g.fillStyle = sea; g.fill();
      g.beginPath(); pa(d3.geoGraticule10()); g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.stroke();
      for (const f of B.feat) { g.beginPath(); pa(f); g.fillStyle = f.cc && f.cc === A.country[D.TRACKS[trackOf(B.r)]?.country] ? '#ff3b2f' : '#b00a0d'; g.fill(); g.strokeStyle = 'rgba(40,0,0,.5)'; g.stroke(); }
      if (B.at) { const p = pr(B.at); if (p) { const pu = (t * 1.5) % 1; g.beginPath(); g.arc(p[0], p[1], q * 0.5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(p[0], p[1], q * (0.6 + pu * 2.4), 0, Math.PI * 2); g.strokeStyle = `rgba(255,255,255,${1 - pu})`; g.lineWidth = q * 0.2; g.stroke(); } }
      const hl = g.createRadialGradient(cx, cy, R0 * 0.9, cx, cy, R0 * 1.25); hl.addColorStop(0, 'rgba(80,140,255,.0)'); hl.addColorStop(0.25, 'rgba(80,140,255,.25)'); hl.addColorStop(1, 'rgba(80,140,255,0)'); g.fillStyle = hl; g.fillRect(0, 0, W, H); }
    const a = bcOut((u - 0.55) / 0.2); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e10600'; g.font = `600 ${1.5 * q}px ${font}`; g.fillText(`ROUND ${B.ri + 1}`.split('').join(' '), W / 2, H * 0.74);
    g.fillStyle = '#fff'; g.font = `900 italic ${6 * q}px ${font}`; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = q; g.fillText(B.country, W / 2, H * 0.82); g.shadowBlur = 0; g.fillStyle = '#bbb'; g.font = `600 ${1.3 * q}px ${font}`; g.fillText(up2(B.city).split('').join(' '), W / 2, H * 0.89);
    if (B.sprint) { g.fillStyle = '#e10600'; g.font = `900 italic ${1.8 * q}px ${font}`; g.fillText('SPRINT', W / 2, H * 0.94); } g.globalAlpha = 1; return;
  }
  // the tyres for the weekend
  if (t < cut[2] + trk + BCI.bin) { const c0 = (t - cut[2] - trk) / BCI.bin; g.save(); bcTyresFlat(); g.restore(); bcBarsBack(g, W, H, c0, '#e10600', '#e10600'); return; } bcTyresFlat(); return;
  function bcTyresFlat() {
  const u = (t - cut[2] - trk) / 5, CO = { SOFT: '#e10600', MEDIUM: '#f5c400', HARD: '#eeeeee' }, names = ['SOFT', 'MEDIUM', 'HARD'], cs = B.tyres.length === 3 ? B.tyres : [];
  names.forEach((nm, j) => { const a = bcOut((u - j * 0.08) / 0.2), cx = W * (0.3 + j * 0.2), cy = H * 0.46, R = H * 0.15; g.globalAlpha = a; g.save(); g.translate(cx, cy + (1 - a) * q * 4);
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fillStyle = '#111114'; g.fill(); g.beginPath(); g.arc(0, 0, R * 0.62, 0, Math.PI * 2); g.lineWidth = R * 0.05; g.strokeStyle = CO[nm]; g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.5, 0, Math.PI * 2); g.fillStyle = '#1a1a1e'; g.fill();
    g.textAlign = 'center'; g.fillStyle = CO[nm]; g.font = `800 italic ${1.8 * q}px ${font}`; g.fillText(nm, 0, R + 3.5 * q); if (cs[j]) { g.fillStyle = '#aaa'; g.font = `600 ${1.1 * q}px ${font}`; g.fillText(`C${cs[j]}`, 0, R + 5.6 * q); } g.restore(); });
  g.globalAlpha = 1; g.textAlign = 'center'; g.fillStyle = '#aaa'; g.font = `600 ${1.2 * q}px ${font}`; g.fillText('THE TYRES FOR THE WEEKEND'.split('').join(' '), W / 2, H * 0.14);
  }
}
/**
  The red bars of the branding: two side by side, upright, centred on x, over each [top, bottom, cut top, cut bottom] span
  (always exactly upright or level). An end that is cut, the end towards the words, is cut across both bars by one line
  falling to the right at 45 degrees, as the broadcast's are.
*/
function bcBrandBars(g, x, q, spans) {
  const bw = 1.3 * q, X0 = x - 1.8 * q, X1 = x + 1.8 * q; g.fillStyle = '#c8150e';
  for (const [a, b, ca = 0, cb = 0] of spans) for (const x0 of [X0, x + 0.5 * q]) { const x1 = x0 + bw, ta = (xx) => ca ? a + (xx - X0) : a, tb = (xx) => cb ? b - (X1 - xx) : b;
    if (tb(x0) <= ta(x0)) continue; g.beginPath(); g.moveTo(x0, ta(x0)); g.lineTo(x1, ta(x1)); g.lineTo(x1, tb(x1)); g.lineTo(x0, tb(x0)); g.closePath(); g.fill(); }
}
const up2 = (t) => String(t || '').toUpperCase();
/** The circuit: tilted back, drawn in, then its three sectors, then its corners, with its numbers along the bottom. */
/** The graphics' unit: a hundredth of the width of a 16:9 picture the same height or less (wider pictures don't make it bigger). */
const bcQ = (W, H) => Math.min(W / 100, H / 56.25);
/** The globe's last moment, zooming on into the race's place and dissolving (u: 0 to 1) into the circuit drawn under it. */
function bcGlobeOut(g, W, H, B, u, len) {
  const e = bcCl(u), a = 1 - e * e * (3 - 2 * e); if (a <= 0) return; const cv = bcGlobeOut.cv ||= document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const x = cv.getContext('2d'); x.save(); bcIntroBody(x, W, H, B, BCI.track - 1e-3, len); x.restore(); /* (the globe as it ends, without the logo: that stays in its corner) */
  const k = 1 + 0.55 * e * e, q = bcQ(W, H); g.save(); g.globalAlpha = a; if (e > 0.02) g.filter = `blur(${(e * 0.9 * q).toFixed(1)}px)`; g.translate(W / 2, H * 0.5); g.scale(k, k); g.translate(-W / 2, -H * 0.5); g.drawImage(cv, 0, 0); g.restore();
}
function bcTrackDraw(g, W, H, B, t, len) {
  const q = bcQ(W, H), font = bcFont(), G3 = typeof gtView === 'function' ? gtView(B, { t, len }, W, H) : null, P = G3 ? G3.S : B.pts;
  if (G3) { const [cx, cy] = G3.c, fade = g.createRadialGradient(cx, cy, W * 0.24, cx, cy, W * 0.52); fade.addColorStop(0, 'rgba(21,23,28,0)'); fade.addColorStop(0.5, 'rgba(21,23,28,.6)'); fade.addColorStop(1, 'rgba(21,23,28,1)'); g.fillStyle = fade; g.fillRect(0, 0, W, H); } /* (the circuit's own 3D underneath, grey: faded out past it) */
  else { g.fillStyle = '#12151b'; g.fillRect(0, 0, W, H); bcTex(g, W, H, t, 'rgba(255,255,255,.05)'); }
  if (P) {
    const e0 = bcCl(t / len), spin = -0.75 + 1.5 * (e0 < 0.5 ? 2 * e0 * e0 : 1 - (-2 * e0 + 2) ** 2 / 2), tilt = 0.55, sc = H * 0.0078 * (1 + 0.12 * e0), cx = W / 2, cy = H * 0.44, pj = ([x, y]) => { const X = x - 50, Y = y - 50, rx = X * Math.cos(spin) - Y * Math.sin(spin), ry = X * Math.sin(spin) + Y * Math.cos(spin), f = 1 + ry * 0.004; return [cx + rx * sc * f, cy + ry * sc * tilt * f]; };
    const S = G3 ? P : P.map(pj), draw = (a, b, col, wd, glow) => { g.save(); if (glow) { g.shadowColor = col; g.shadowBlur = glow; } g.beginPath(); for (let i = a; i <= b; i++) { const p = S[Math.min(S.length - 1, i)]; i === a ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); } g.strokeStyle = col; g.lineWidth = wd; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); g.restore(); };
    if (!G3) { g.save(); g.translate(0, q * 1.2); draw(0, S.length - 1, 'rgba(0,0,0,.5)', q * 1.6); g.restore(); } /* (its shadow) */
    const grow = bcCl((t - BCI.draw) / 2), n = Math.round(grow * (S.length - 1)); if (G3) { if (n > 0) { draw(0, n, 'rgba(0,0,0,.55)', q * 0.95); draw(0, n, '#e10600', q * 0.5, q * 0.8); } } else { draw(0, S.length - 1, '#2a2e38', q * 1.4); draw(0, n, '#f2f2f2', q * 0.9); }
    const sec = bcCl((t - BCI.sec) / 2), secA = 1 - bcCl((t - BCI.secOff) / 0.7), third = Math.floor((S.length - 1) / 3), cols = ['#e10600', '#2f7cf6', '#f5c400'];
    g.globalAlpha = secA; if (sec > 0 && secA > 0) for (let j = 0; j < 3; j++) { const e = Math.round(third * j + third * bcCl(sec * 3 - j)); if (e > third * j) draw(third * j, e, cols[j], q * (G3 ? 0.55 : 0.6), G3 ? q * 0.6 : 0); if (sec * 3 > j + 0.5) { const m = S[third * j + Math.floor(third / 2)]; g.save(); g.translate(m[0], m[1] - q * 2.4); g.transform(1, 0, -0.2, 1, 0, 0); g.fillStyle = cols[j]; g.font = `800 ${1 * q}px ${font}`; const w = g.measureText(`SECTOR ${j + 1}`).width + q; g.fillRect(-w / 2, -q * 0.9, w, q * 1.8); g.fillStyle = j === 2 ? '#000' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`SECTOR ${j + 1}`, 0, 0); g.restore(); } }
    g.globalAlpha = 1; const cor = bcCl((t - BCI.cor) / 2), nc = B.corners || 0;
    if (cor > 0 && nc) { // the corners: where the line turns most, in order round the lap
      const T = G3 ? G3.plan : S, turn = T.map((p, i) => { const a = T[(i - 4 + T.length) % T.length], b = T[(i + 4) % T.length]; const v1 = [p[0] - a[0], p[1] - a[1]], v2 = [b[0] - p[0], b[1] - p[1]]; return Math.abs(Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1])); });
      const picks = []; for (const i of turn.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(x => x[1])) { if (picks.length >= nc) break; if (picks.every(j => Math.min(Math.abs(j - i), S.length - Math.abs(j - i)) > 5)) picks.push(i); } picks.sort((a, b) => a - b);
      picks.forEach((i, k) => { if (k / picks.length > cor) return; const p = S[i]; g.fillStyle = '#e10600'; g.fillRect(p[0] - q * 0.9, p[1] - q * 2.6, q * 1.8, q * 1.6); g.fillStyle = '#fff'; g.font = `800 ${0.95 * q}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k + 1), p[0], p[1] - q * 1.8); });
    }
    const st = S[0]; g.fillStyle = '#fff'; g.beginPath(); g.arc(st[0], st[1], q * 0.45, 0, Math.PI * 2); g.fill();
  }
  // the numbers along the bottom
  const a = bcOut((t - 0.6) / 0.5), cells = [['LAPS', String(B.laps || '—')], ['CIRCUIT LENGTH', B.km ? `${B.km} km` : '—'], ['LAP RECORD', B.record ? `${B.record[0]}` : '—'], ['LAST WINNER HERE', B.lastWin || '—']], bw = Math.min(W * 0.64, q * 64), x0 = (W - bw) / 2, cw = bw / cells.length, bh = q * 5.4, y0 = H - bh - H * 0.06; /* (sized by the picture's smaller side: a wide video keeps it all on) */
  g.globalAlpha = a; g.fillStyle = 'rgba(12,13,17,.94)'; g.fillRect(x0, y0, bw, bh); g.fillStyle = '#e10600'; g.fillRect(x0, y0, bw, q * 0.3);
  cells.forEach(([l, v], j) => { g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = '#888'; g.font = `600 ${0.85 * q}px ${font}`; g.fillText(l.split('').join(' '), x0 + cw * j + q * 1.2, y0 + q * 1.1); g.fillStyle = '#fff'; g.font = `800 ${1.8 * q}px ${font}`; const vw = g.measureText(v).width, room = cw - q * 2; if (vw > room) g.font = `800 ${1.8 * q * room / vw}px ${font}`; g.fillText(v, x0 + cw * j + q * 1.2, y0 + q * 2.4); });
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 italic ${2.6 * q}px ${font}`; { const nm = up2(D.TRACKS[trackOf(B.r)]?.circuit || B.r.name), nw = g.measureText(nm).width; if (nw > W * 0.92) g.font = `900 italic ${2.6 * q * W * 0.92 / nw}px ${font}`; g.fillText(nm, W / 2, H * 0.06); } g.globalAlpha = 1;
}

/* ---- the starting grid ---- */
function bcGridDraw(g, W, H, B, t) {
  const q = bcQ(W, H), font = bcFont(), [ff, fs] = bcFirst(), N = B.drivers.length, pairs = Math.ceil(N / 2), j = Math.floor(t / BC.pair) - 1, u = t / BC.pair - Math.floor(t / BC.pair), tp = u * BC.pair, h = BC.mosaic;
  if (j < 0) { // the cover card
    g.fillStyle = '#101218'; g.fillRect(0, 0, W, H); bcTex(g, W, H, t); bcBrandBars(g, W / 2, q, [[0, H * 0.25, 0, 1], [H * 0.67, H, 1, 0]]); /* (clear of the words) */
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#aaa'; g.font = `600 ${1.3 * q}px ${font}`; g.fillText(`ROUND ${B.ri + 1} · ${B.country}`.split('').join(' '), W / 2, H * 0.38);
    if (B.sprint) { g.fillStyle = '#e10600'; g.font = `900 italic ${2.2 * q}px ${font}`; g.fillText('SPRINT', W / 2, H * 0.31); }
    g.fillStyle = '#fff'; g.font = `900 italic ${5.6 * q}px ${font}`; g.fillText('STARTING GRID', W / 2, H * 0.48); g.save(); g.translate(W / 2, H * 0.58); g.rotate(-0.05); g.fillStyle = '#e10600'; g.font = `${3 * q * fs}px ${ff}`; g.fillText(B.city, 0, 0); g.restore();
    bcLogo(g, W, H, B, W - 7 * q, 4 * q, 2.6 * q); if (t < h) bcBarsBack(g, W, H, t / h, '#e10600', '#e10600'); /* (in from the Turn 1 shot: the bars that closed over it open on the card) */ if (tp > BC.pair - BC.cover) { const P0 = B.drivers[(pairs - 1) * 2], P1 = B.drivers[(pairs - 1) * 2 + 1]; bcBars(g, W, H, (tp - (BC.pair - BC.cover)) / BC.cover, P0?.tc || '#e10600', P1?.tc || P0?.tc || '#e10600'); } return;
  }
  const p = Math.max(0, pairs - 1 - Math.min(j, pairs - 1)), L = B.drivers[p * 2], R = B.drivers[p * 2 + 1];
  const half = (x, k, side) => {
    const x0 = side ? W / 2 : 0, hw = W / 2; g.save(); g.beginPath(); g.rect(x0, 0, hw, H); g.clip(); const bg = g.createLinearGradient(x0, 0, x0 + hw, H); bg.addColorStop(0, '#1d2029'); bg.addColorStop(1, '#12141a'); g.fillStyle = bg; g.fillRect(x0, 0, hw, H);
    if (!x) { g.restore(); return; } const gl = g.createRadialGradient(x0 + hw * 0.45, H * 0.7, 0, x0 + hw * 0.45, H * 0.7, hw * 0.8); gl.addColorStop(0, x.tc + '55'); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(x0, 0, hw, H);
    g.strokeStyle = 'rgba(255,255,255,.025)'; g.lineWidth = q * 0.4; for (let i = -10; i < 30; i++) { g.beginPath(); g.moveTo(x0 + i * q * 3.4, H); g.lineTo(x0 + i * q * 3.4 + H * 0.7, 0); g.stroke(); }
    if (x.pic) { const ph = H * 2.05, k = ph / x.pic.height, iw = x.pic.width * k, cx = side ? x0 + hw * 0.66 : x0 + hw * 0.34; g.drawImage(x.pic, cx - iw / 2, H * 0.1, iw, ph); } /* (head and shoulders: the picture's top half fills the height) */
    const n1 = k + 1, posTxt = String(n1), sfx = n1 % 100 >= 11 && n1 % 100 <= 13 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n1 % 10] || 'TH';
    g.fillStyle = '#e8e8e8'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `900 italic ${7.5 * q}px ${font}`; const pw = g.measureText(posTxt).width; g.font = `900 italic ${3.2 * q}px ${font}`; const sw = g.measureText(sfx).width, px = side ? x0 + 6 * q : x0 + hw - 3.6 * q - pw - 0.4 * q - sw; /* (the left one ends short of the middle strip, however wide) */ g.font = `900 italic ${7.5 * q}px ${font}`; g.fillText(posTxt, px, H * 0.62); g.font = `900 italic ${3.2 * q}px ${font}`; g.fillText(sfx, px + pw + 0.4 * q, H * 0.52);
    // the team down the outer side, its badge centred under it
    g.save(); const sx = side ? x0 + hw - 2.4 * q : x0 + 2.4 * q; g.translate(sx, H / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d8d8d8'; g.font = `700 ${1.3 * q}px ${font}`; g.fillText(x.team.split('').join(' '), 0, 0); g.restore();
    // (a wide badge, Aston Martin's: no wider than 6, and kept on the screen, its outer edge in from it if it can't be centred)
    if (x.logo) { let lh = 2.4 * q, lw = x.logo.width * lh / x.logo.height; if (lw > 6 * q) { lh *= 6 * q / lw; lw = 6 * q; } const lx = side ? Math.min(sx - lw / 2, x0 + hw - 0.8 * q - lw) : Math.max(sx - lw / 2, x0 + 0.8 * q); g.drawImage(x.logo, lx, H * 0.72 + (2.4 * q - lh) / 2, lw, lh); }
    // the names stop short of the grid's boxes down the middle: a long one is drawn smaller
    const room = (from) => side ? from - (W * 0.516 + 8.7 * q) : W * 0.484 - 8.7 * q - from, fit = (txt, size, f0, wide) => { g.font = f0(size); const w = g.measureText(txt).width; if (w > wide && wide > 0) g.font = f0(size * wide / w); };
    g.textAlign = side ? 'right' : 'left'; const nx = side ? x0 + hw - 6 * q : x0 + 9 * q; g.fillStyle = x.tc; fit(x.last, 4.8 * q, (z) => `900 ${z}px ${font}`, room(nx)); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = q; g.fillText(x.last, nx, H * 0.95); g.shadowBlur = 0;
    g.save(); g.translate(nx + (side ? -8 * q : 8 * q), H * 0.86); g.rotate(-0.09); g.fillStyle = '#fff'; fit(x.first, 3 * q * fs, (z) => `${z}px ${ff}`, room(nx + (side ? -8 * q : 8 * q))); g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = q * 0.7; g.shadowOffsetY = q * 0.12; g.fillText(x.first, 0, 0); g.shadowBlur = q * 0.25; g.fillText(x.first, 0, 0); /* (a shadow: readable over a white suit) */ g.restore(); g.restore();
  };
  half(L, p * 2, 0); half(R, p * 2 + 1, 1);
  // the whole grid down the middle: odd places left, even right, the two on screen left out
  const col = (side) => { const xs = side ? W * 0.516 : W * 0.484 - 7.5 * q; const y = side ? 3 * q : 1 * q, cnt = B.drivers.filter((_, k) => k % 2 === side).length; B.drivers.forEach((x, k) => { if (k % 2 !== side) return; const n = Math.floor(k / 2), yy = n < 5 ? y + n * 3 * q : H - (cnt - n) * 3 * q - (side ? 0 : 2 * q); if (k >= p * 2 + 2) { const nw = k < p * 2 + 4 ? bcOut(tp / 0.35) : 1; g.globalAlpha = nw; g.save(); g.translate((1 - nw) * (side ? 2 : -2) * q, 0); g.strokeStyle = '#d6c34a'; g.lineWidth = q * 0.12; g.beginPath(); g.moveTo(xs, yy + 2.2 * q); g.lineTo(xs, yy); g.lineTo(xs + 7.5 * q, yy); g.lineTo(xs + 7.5 * q, yy + 2.2 * q); g.stroke();
    g.fillStyle = '#eee'; g.font = `700 ${1.15 * q}px ${font}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(String(k + 1), xs + 0.5 * q, yy + 1.2 * q); g.beginPath(); g.arc(xs + 3 * q, yy + 1.2 * q, 0.45 * q, 0, Math.PI * 2); g.fillStyle = x.tc; g.fill(); g.textAlign = 'right'; g.fillStyle = '#eee'; g.fillText(x.abbr, xs + 7.1 * q, yy + 1.2 * q); g.restore(); g.globalAlpha = 1; } }); }; /* (only the places already shown: each pair's boxes go in as the next pair comes up) */
  col(0); col(1);
  g.fillStyle = '#c8150e'; for (const [a, b] of [[0, 0.32], [0.68, 1]]) { g.fillRect(W / 2 - 1.8 * q, H * a, 1.3 * q, H * (b - a)); g.fillRect(W / 2 + 0.5 * q, H * a, 1.3 * q, H * (b - a)); }
  g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#d6c34a'; g.font = `800 ${1.6 * q}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(B.sprint ? 'SPRINT GRID' : 'STARTING GRID', 0, 0); g.restore();
  bcLogo(g, W, H, B, W - 7 * q, 4 * q, 2.6 * q);
  // the change of pair: bars in each driver's colour cover their half, the cut made under them, and go back to the middle
  if (tp < h) bcBarsBack(g, W, H, tp / h, L?.tc || '#e10600', R?.tc || L?.tc || '#e10600'); else if (j === pairs - 1 && tp > BC.pair - BC.cover) bcBars(g, W, H, (tp - (BC.pair - BC.cover)) / BC.cover, '#e10600', '#e10600'); /* (the last pair: the bars close, and open on the race) */ else if (j < pairs - 1 && tp > BC.pair - BC.cover) { const n = Math.max(0, p - 1), A = B.drivers[n * 2], Z = B.drivers[n * 2 + 1]; bcBars(g, W, H, (tp - (BC.pair - BC.cover)) / BC.cover, A?.tc || '#e10600', Z?.tc || A?.tc || '#e10600'); }
}
/** Into and out of the grid in a video: red bars close over the end of the Turn 1 shot, and open on the race after the grid. */
function bcSeam(g, W, H, C, gp, at) { const u = at - gp.at, len = gp.to - gp.from; if (gp.fly?.air) { bcLogo(g, W, H, C.bc, ...bcCornerAt(C.bc, W, H)); /* (the intro's logo still in its corner over the fly-over) */ if (u > len - BC.cover) bcBars(g, W, H, (u - (len - BC.cover)) / BC.cover, '#e10600', '#e10600'); } else if (u < BC.mosaic && C.parts[C.parts.indexOf(gp) - 1]?.gfx === 'bc-grid') bcBarsBack(g, W, H, u / BC.mosaic, '#e10600', '#e10600'); }
/** The grid's change of pair, its first half (c 0 → 1): bars in the next pair's colours (the middle one first, then outwards in pairs) shoot out from the middle to the sides, then close back in from the sides until nothing of the old pair shows. Their ends dotted, as the wipe's. */
function bcBars(g, W, H, c, colL, colR) {
  c = bcCl(c); if (c <= 0) return; const q = W / 100, rows = 13, mid = (rows - 1) / 2, rh = H / rows, dot = q * 0.9;
  const dots = (x0, x1, y, h, dir) => { for (let yy = y + dot / 2; yy < y + h; yy += dot) for (let k = 0, xx = x0; k < 6; k++, xx += dir * dot) { const r = dot * 0.42 * (1 - k / 6); if (r <= 0.3) break; g.moveTo(xx + r, yy); g.arc(xx, yy, r, 0, Math.PI * 2); } };
  for (let r = 0; r < rows; r++) {
    const n = Math.abs(r - mid) / mid, v = bcCl((c - n * 0.3) / 0.7), y = r * rh; /* (the middle bar first, then the two either side of it together, and so on out to the edges, as the broadcast's) */
    for (const [side, col] of [[-1, colL], [1, colR]]) {
      g.fillStyle = col; g.beginPath();
      if (v < 0.5) { // out: a thin bar from the middle to the side, gone past it
        const a = bcOut(v / 0.5), head = W / 2 + side * (W / 2 + q * 8) * a, tail = W / 2 + side * (W / 2 + q * 8) * Math.max(0, a * 1.6 - 0.6), th = rh * 0.28, yy = y + (rh - th) / 2;
        g.rect(Math.min(head, tail), yy, Math.abs(head - tail), th); dots(head, 0, yy, th, side);
      } else { // back in: the row filled from the side to the middle
        const a = bcOut((v - 0.5) / 0.5), edge = W / 2 + side * (W / 2) * (1 - a), x = side < 0 ? 0 : edge, w = side < 0 ? edge : W - edge;
        g.rect(x, y - 0.5, w, rh + 1); if (a < 1) dots(edge, 0, y, rh, -side); g.fill(); bcShade(g, x, y - 0.5, w, rh + 1, W); continue;
      }
      g.fill();
    }
  }
}
/** A team colour made the broadcast's: darker towards the bottom, with a fine dot screen over it. */
function bcShade(g, x, y, w, h, W) {
  const k = Math.max(4, Math.round(W / 100 * 0.9)); let P = bcShade.p; if (!P || P.k !== k || P.g !== g) { const c = document.createElement('canvas'); c.width = c.height = k; const t = c.getContext('2d'); t.fillStyle = 'rgba(0,0,0,.34)'; t.beginPath(); t.arc(k / 2, k / 2, k * 0.3, 0, Math.PI * 2); t.fill(); P = bcShade.p = { k, g, pat: g.createPattern(c, 'repeat') }; }
  g.save(); const gr = g.createLinearGradient(0, 0, 0, g.canvas.height); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.58)'); g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = P.pat; g.fillRect(x, y, w, h); g.restore();
}
/** The grid's change of pair, its second half (c 0 → 1): the same bars in reverse order (the outer ones first, the middle one last) go back to the middle, the new pair under them. */
function bcBarsBack(g, W, H, c, colL, colR) {
  c = bcCl(c); if (c >= 1) return; const q = W / 100, rows = 13, mid = (rows - 1) / 2, rh = H / rows, dot = q * 0.9;
  for (let r = 0; r < rows; r++) {
    const n = 1 - Math.abs(r - mid) / mid, v = bcOut(bcCl((c - n * 0.3) / 0.7)), y = r * rh, w = (W / 2) * (1 - v); if (w <= 0.5) continue;
    for (const [side, col] of [[-1, colL], [1, colR]]) {
      const x = side < 0 ? W / 2 - w : W / 2, edge = W / 2 + side * w; g.fillStyle = col; g.beginPath(); g.rect(x, y - 0.5, w, rh + 1);
      if (v > 0) for (let yy = y + dot / 2; yy < y + rh; yy += dot) for (let k = 0, xx = edge; k < 6; k++, xx += side * dot) { const rr = dot * 0.42 * (1 - k / 6); if (rr <= 0.3) break; g.moveTo(xx + rr, yy); g.arc(xx, yy, rr, 0, Math.PI * 2); }
      g.fill(); bcShade(g, x, y - 0.5, w, rh + 1, W);
    }
  }
}
/** Between pairs: bars of dots in the outgoing team's colour sweep across and away. */
function bcWipe(g, W, H, u, col) {
  const d = BC.wipe / BC.pair, v = (u - (1 - d)) / d; if (v <= 0 || v >= 1) return; const q = W / 100;
  [[0, 0.3, 0.34], [0.08, 0.44, 0.6], [0, 0.58, 0.3], [0.62, 0.3, 0.38], [0.44, 0.44, 0.56], [0.66, 0.58, 0.34]].forEach(([x, y, w], i) => {
    const dir = i % 2 ? 1 : -1, off = v < 0.45 ? (1 - v / 0.45) * dir * W * 0.6 : v > 0.55 ? -(v - 0.55) / 0.45 * dir * W * 0.6 : 0, a = v < 0.45 ? v / 0.45 : v > 0.55 ? 1 - (v - 0.55) / 0.45 : 1;
    const X = W * x + off, Y = H * y, bw = W * w, bh = q * 11; g.globalAlpha = a; g.fillStyle = col; g.fillRect(X + bw * 0.12, Y, bw * 0.76, bh); g.globalAlpha = a * 0.9; for (let yy = Y; yy < Y + bh; yy += q * 0.9) for (let xx = X; xx < X + bw; xx += q * 0.9) { if (xx > X + bw * 0.12 && xx < X + bw * 0.88) continue; g.beginPath(); g.arc(xx, yy, q * 0.34, 0, Math.PI * 2); g.fill(); } });
  g.globalAlpha = 1;
}
/** One of the sections at a moment (u: seconds into it). */
function bcLogoIn(g, W, H, B, u) { bcLogoScreen(g, W, H, B, u - BC.logo, 1.35 - 0.35 * bcOut(u / 0.4), bcCl(u / 0.25)); if (u < 0.2) { g.fillStyle = `rgba(255,255,255,${0.8 * (1 - u / 0.2)})`; g.fillRect(0, 0, W, H); } }
function bcDraw(g, W, H, B, part, u) { g.save(); try { if (part === 'bc-logo') bcLogoIn(g, W, H, B, u); else if (part === 'bc-title') bcTitleDraw(g, W, H, B, u, B.dl ?? B.lens.title - BC.logo); else if (part === 'bc-intro') bcIntroDraw(g, W, H, B, u, B.lens.intro); else bcGridDraw(g, W, H, B, u); } finally { g.restore(); } }

/* ---- the 30-minute extended highlights: an MP4 to keep, never posted ---- */
const XH = { len: 1800, busy: false };
/** The song under it all: the title sequence and the intro from the theme, the grid part looped under the grid and again under the results; nothing under the race. */
/** The song under a broadcast's opening: the title sequence's part up to the logo (in a title decider: up to the title showdown, then the showdown's piece, L.sdT's, up to the intro), the intro's under the race intro, the grid's under the starting grid, and the grid's again under the results pages (at.end). Each part's pieces and joins as the user set them (see thRender). */
function bcSong(T0, T1, L, at) {
  const hd = L.head || L.title, I = T1?.sec?.intro ? T1 : T0, SD = L.dl != null && L.sdT?.sec?.showdown ? L.sdT : null, parts = [];
  if (T0?.sec?.title) parts.push(['title', T0, 0, SD ? L.dl : hd]); /* (the hit at the end of the title part lands on the logo) */
  if (SD) parts.push(['showdown', SD, L.dl, hd]); /* (a title decider: the title showdown's piece after the title sequence, its last hit on the logo's dive into the intro) */
  if (I?.sec?.intro) parts.push(['intro', I, hd, hd + L.intro]);
  if (I?.sec?.grid) { parts.push(['grid', I, hd + L.intro, Math.min(at.dur, hd + L.intro + L.grid)]); if (at.end != null) parts.push(['grid', I, at.end, at.dur]); }
  return thRender(parts, at.dur).buf;
}
/** to: a phone's video (phone-render.js): { progress(text, f), done(blob, name), fail(why) }, instead of saving it here. */
async function xhMake(s, rid, k = 'R', full = false, talk = null, to = null) {
  if (XH.busy || MT.busy) return; const c = career(), r = s.calendar.find(y => y.id === rid), key = reelKey(s, r, k, true); if (!key) { toast('This race has no recording, and no result to reconstruct it from'); return; } /* (a reconstructed race too) */
  XH.busy = true; XH.stop = false; let sent = false, why = '';
  modal(`<div class="modal-h"><h2>Making the ${full ? 'full race' : 'extended highlights'}${to ? ' for your phone' : ''}</h2><button class="btn sm ghost" data-act="xh-stop">Stop</button></div><div class="modal-b mt-making"><div class="r3 clip" data-r3mode="clip"></div><div class="mt-prog"><i></i></div><small class="muted mt-say">Getting it ready…</small></div>`, 'mt-modal');
  const say = (t, f) => { const e = document.querySelector('.mt-say'); if (e && t != null) e.textContent = t; const b = document.querySelector('.mt-prog i'); if (b && f != null) b.style.width = `${Math.round(f * 100)}%`; to?.progress(t, f); };
  let C = null;
  try {
    const T0 = await thLoad('race').catch(() => null), T1 = k === 'SPR' ? await thLoad(thFor(true)).catch(() => null) : T0; if (XH.stop) return;
    const B = await bcPrep(s, rid, k, (t) => say(t, 0.02)); if (!B || XH.stop) return; B.lens = bcLens(B, T0); /* (a Sprint: the theme's title sequence, its own song's intro; the intro as long as a Grand Prix's whatever the song) */
    say('Reading the race…', 0.04); const rp = await reelRace(s, r, k); if (!rp || XH.stop) return;
    const dl = Math.max(8, B.lens.title - BC.logo), SDp = B.decider ? await sdParts(s, dl, (t) => say(t, 0.04), { race: true }).catch(e => { console.warn('showdown', e); return null; }) : null, TS = SDp ? await thSdSong() : null; if (XH.stop) return;
    const head = dl + (SDp ? SDp.dur : BC.logo); B.head = head; B.dl = dl; B.lgFrom = SDp ? { D: SDp.D } : null; /* (a title decider: the showdown, its gantry fading to the intro all but its logo; the intro starts on that logo) */
    // the title sequence: its drivers as graphics, the season's racing between them (filmed once a season, see noir.js)
    try { const [vw, vh] = clipSize(); B.noirReel = typeof noirReel === 'function' ? await noirReel(s, vw, vh, (t, f) => say(t, 0.04 + (f || 0) * 0.02)) : null; } catch (e) { console.warn('noir', e); B.noirReel = null; } if (XH.stop) return;
    try { const [vw, vh] = clipSize(); B.lg = await op3Logo(vw, vh, (f) => say(`Making the logo… ${Math.round(f * 100)}%`, 0.05)); B.globe = await op3Globe(B, ...preShared(vw, vh), (f) => say(`Making the globe… ${Math.round(f * 100)}%`, 0.055)); } catch (e) { console.warn('opening 3D', e); } if (XH.stop) return; /* (the logo and the globe in 3D, made beforehand: see opening-3d.js) */
    B.noir = B.noirReel ? B.noirReel.shots.map((x, j) => ({ j, cam: x.cam })) : null; B.titlePlan = bcTitlePlan(B, dl); const tparts = [];
    for (const sh of B.titlePlan) tparts.push(sh.noir ? { gfx: 'bc-noir', shot: sh.noir.j, from: 0, to: sh.t1 - sh.t0, at: sh.t0, label: '' } : { gfx: 'bc-title', from: sh.t0, to: sh.t1, at: sh.t0, label: '' });
    const room = B.titlePlan.length ? B.titlePlan[B.titlePlan.length - 1].t1 : 0; if (room < dl - 0.01) tparts.push({ gfx: 'bc-title', from: room, to: dl, at: room, label: '' });
    const end = await reelEndPrep(s, rid, k).catch(() => null), open = head + B.lens.intro + B.lens.grid;
    say('Picking the moments…', 0.05); const plan = full ? (() => { let at = 0; return { parts: reelWith(rp, () => tbRaceParts(rp)).map(p => { const x = { ...p, at, label: '' }; at += p.to - p.from; return x; }) }; })() /* (the whole race, as Broadcast mode directs it) */ : reelWith(rp, () => reelPlanOf(rp, { len: Math.max(300, XH.len * hlShare(s, rid, k) - open - (end?.dur || 0)) }) /* (a short race's, and a Sprint's, in proportion) */);
    const parts = [...tparts, ...(SDp ? SDp.parts : [{ gfx: 'bc-logo', from: 0, to: BC.logo, at: head - BC.logo, label: '' }]), { gfx: 'bc-intro', from: 0, to: BCI.air, at: head, label: '' }, { key, si: s.index, rid, k, i: rp.data.samples[0]?.f.find(x => x[1] === 1)?.[0] ?? 0, from: 0, to: BCI.len - BCI.air, at: head + BCI.air, label: '', fly: { side: 1, air: true }, hold: true }, { gfx: 'bc-grid', from: 0, to: B.lens.grid, at: head + B.lens.intro, label: '' }]; /* (in a decider: the title showdown, its gantry's logo carrying on into the intro) */
    for (const p of plan.parts) parts.push({ ...p, key, si: s.index, rid, k, at: open + p.at });
    pfAddPart(parts); /* (the parc fermé after the race, before the results) */
    const z = parts[parts.length - 1]; let dur = z.at + z.to - z.from, endAt = null; if (end) { parts.push({ ...z, from: z.to, to: z.to, at: dur, end: true, label: '' }); end.at = endAt = dur; dur += end.dur; }
    clipEnd(); C = R3.clip = { talk: talk ?? undefined, bc: B, end, tf: SDp?.D || null, sd: SDp?.V || null, id: 'xh:' + key, reel: 'hl', si: s.index, k, rid, key, pairs: [], moves: null, parts, dur, tower: true, tb: true, view: ui.view, at: 0, playing: false, part: -1, idx: -1, poster: '', was: { RP, cam: R3.cam, names: R3.names, lines: R3.lines, focus: R3.focus, mode: TV.mode } };
    TV.mode = 0; R3.cam = { view: 'cast', ...R3_VIEWS.cast[1] }; R3.cast = null; R3.names = false; C.want = parts.findIndex(p => p.key); if (C.want < 0) C.want = null; say('Reading the track…', 0.06); await clipSwap(); r3Mount();
    { const fi = parts.findIndex(p => p.fly?.air); if (fi >= 0 && typeof tyPrep === 'function' && await clipReady(C) && !XH.stop) { clipTo(parts[fi].at); if (await clipReady(C) && !XH.stop) { clipTo(parts[fi].at); try { B.ty = await tyPrep(B, ...preShared(...clipSize()), (x) => say(x, 0.06), parts[fi].i); } catch (e) { console.warn('tyres', e); B.ty = null; } } } } if (XH.stop) return; /* (the tyres made beforehand, the Turn 1 shot behind their wheel nut on the grid as the next shot has it; on this race's own track: in a title decider the video starts on the showdown's first race) */
    say('Getting the parc fermé ready…', 0.06); await pfClipPrep(C); if (XH.stop) return; dur = C.dur; endAt = C.end ? C.end.at : null; /* (taken out where the track has none) */
    const song = (T0 || T1 || TS) ? bcSong(T0, T1, { ...B.lens, head, dl, sdT: TS }, { dur, end: endAt }) : null;
    const [vw, vh] = clipSize(), bits = (full ? 3e6 : 8e6) / Math.max(0.5, vw * vh / (1920 * 1080)); /* (the full race: 3 Mbit/s, so 90 minutes stays near 2 GB) */ /* (a long one: about 8 Mbit/s whatever the size, so half an hour stays under 2 GB) */
    const blob = await clipRecord(C, { sound: true, under: song, bits, progress: (f, t) => say(t || `Making it… ${Math.round(f * 100)}% (about ${reelClk(dur)} long)`, 0.06 + f * 0.94) });
    if (!blob || XH.stop) return; const name = `pitwall-${s.year}-${swSlug(gpTitle(r))}${k === 'SPR' ? '-sprint' : ''}-${full ? 'full-race' : 'extended-highlights'}.mp4`;
    if (to) { say('Handing it to your phone…', 1); await to.done(blob, name); sent = true; closeModal(); toast('The video is ready for your phone'); }
    else { clipDownload(blob, name); closeModal(); toast('Your extended highlights are saved'); }
  } catch (e) { console.error(e); why = e.message; toast('The extended highlights couldn’t be made: ' + e.message); }
  finally { if (to && !sent) to.fail(XH.stop ? '' : why || 'It couldn’t be made'); XH.busy = false; if (C && R3.clip === C) clipEnd(); if (document.querySelector('.mt-making')) closeModal(); }
}
const BC_ACTIONS = {
  'xh-make'(el) { if (prPhone()) return prAsk(el); /* (on a phone: made on the computer, then sent to it) */ const s = career().seasons[+el.dataset.si], full = el.dataset.full === '1'; if (!s || XH.busy) return; const go = (on) => xhMake(s, el.dataset.rid, el.dataset.k || 'R', full, on); if (typeof cmAsk === 'function') cmAsk(full ? 'Make the full race' : 'Make the extended highlights', 'Make it', cmVidPref(), go); else go(null); }, /* (with commentary or without: a tick box first, dev mode) */
  'xh-stop'() { XH.stop = true; if (R3.clip?.id?.startsWith('xh:')) clipEnd(); },
};
