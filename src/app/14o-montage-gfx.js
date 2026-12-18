/* ---- Season Montage graphics: the opening over the season's circuits, and the driver banners ---- */
// (dev mode, as the Highlights Maker: the montage's own parts and an overlay drawn over its race pictures)

const MO = { len: 9, gap: 2.0, speed: 18, up: 16, side: 26, banner: 5.4, minShot: 3.0, flags: 12 };

/** The camera of an opening fly-over: gliding along the track ahead of the cars, high and to one side. null: not one. */
function moFly(W, f) {
  const C = R3.clip, p = C?.parts?.[C.part]; if (!p?.fly || !W?.lap) return null; const u = Math.max(0, (C.at ?? 0) - p.at);
  if (p.fly.s0 == null) { if (!f?.p) return null; p.fly.s0 = f.p.s + (p.fly.air ? -260 : 90); } /* (ahead of the car the shot is about: it comes through under the camera) */
  if (p.fly.air) return bcT1(W, p.fly.s0 + 260, u); /* (the race intro's last shot: from Turn 1, looking back at the grid) */
  const s = p.fly.s0 + u * MO.speed, a = r3At(W, W.lap, s - 30, p.fly.side * MO.side), b = r3At(W, W.lap, s + 45, 0);
  return { x: a.x, y: a.y + MO.up, z: a.z, l: new THREE.Vector3(b.x, b.y, b.z) };
}

/** The opening and the banners for a season montage: changes parts (the opening's fly-overs in place of the first shots) and returns what the overlay draws, or null. */
async function moPrep(s, pool, parts) {
  const c = career(), img = (svg) => svg ? loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)) : null, rounds = activeRounds(s), O = { s, year: s.year, banners: [], open: null };
  const rnd = seeded('mo' + s.index + ':' + pool.length);
  // the opening: up to three circuits, then the words; it ends on the first cut near 9 s
  const firstGfx = parts.findIndex(p => p.gfx || p.tfs), cutAt = parts.map(p => p.at).find(a => a >= MO.len - 0.6 && a <= MO.len + 2.5) ?? MO.len;
  const ok = parts.length > 1 && (firstGfx < 0 || parts[firstGfx].at >= cutAt + 1);
  if (ok) {
    const by = new Map(); for (const m of pool) if (!by.has(m.rid) || m.kind === 'pass' && by.get(m.rid).kind !== 'pass') by.set(m.rid, m);
    const L = [...by.values()].map(m => [rnd(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 3);
    if (L.length) {
      for (let k = parts.length - 1; k >= 0; k--) { const p = parts[k], e = p.at + p.to - p.from; if (e <= cutAt + 1e-3) parts.splice(k, 1); else if (p.at < cutAt) { p.from += cutAt - p.at; p.at = cutAt; } }
      const n = L.length, seg = Math.min(MO.gap + 0.3, (cutAt - 2.6) / Math.max(1, n - 1 + 0.6)), fly = [];
      L.forEach((m, k) => { const at = k * seg, to = k === n - 1 ? cutAt : (k + 1) * seg, from = Math.max(0, Math.min(m.dur - (to - at) - 1, m.t - 2.5)); fly.push({ key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, i: m.i, t: m.t, from, to: from + to - at, at, label: '', fly: { side: k % 2 ? -1 : 1 } }); });
      parts.unshift(...fly); const tr = (rid) => rounds.find(r => r.id === rid);
      const lines = [[`${gridIds(s).length} DRIVERS.`, '1 TITLE.'], [`${rounds.length} RACES.`, '1 CHAMPION.'], ['ONE SEASON.', 'NO SECOND CHANCES.'], [`THE ${s.year} SEASON.`, 'EVERY LAP COUNTED.']];
      O.open = { end: cutAt, cuts: fly.map(p => p.at).concat(cutAt), caps: L.map(m => (D.TRACKS[trackOf(tr(m.rid))]?.city || tr(m.rid)?.venue || tr(m.rid)?.name || '').toUpperCase()), words: lines[Math.floor(rnd() * lines.length)] };
    }
  }
  // the banners: on a shot of a race's winner or a podium finisher, long enough for one
  const fin = pool.filter(m => m.kind === 'finish' && m.pos <= 3), flags = new Map(), flagOf = async (r) => { const code = roundFlagCode(r); if (!code) return null; if (!flags.has(code)) flags.set(code, await img(A.flags[code])); return flags.get(code); };
  for (const p of parts) {
    if (p.fly || p.gfx || p.tfs || p.ts || !p.key) continue; /* (not in the title section: the standings go there) */ const m = fin.find(x => x.rid === p.rid && x.t === p.t && x.i === p.i); if (!m || p.to - p.from < MO.minShot) continue;
    const d = m.dIds?.[0]; if (!d) continue; const ri = rounds.findIndex(r => r.id === p.rid), win = m.pos === 1, got = [];
    for (let j = 0; j <= ri; j++) { const res = s.weekends[rounds[j].id]?.sessions?.R?.results || [], at = res.findIndex(x => x.d === d); if (at >= 0 && (win ? at === 0 : at <= 2)) got.push(rounds[j]); }
    if (!got.length) continue; const n = dName(s, d), last = lastName(n), first = n.slice(0, Math.max(0, n.length - last.length)).trim(), tc = teamColor(s, d) || '#e10600';
    const shown = got.slice(-MO.flags), fl = []; for (const r of shown) fl.push(await flagOf(r));
    const len = Math.min(MO.banner, p.to - p.from - 0.25), r2 = seeded(p.key + ':' + p.t);
    O.banners.push({ at: p.at + 0.1, len, first, last: last.toUpperCase(), tc, fc: moTint(tc, 0.8), k: win ? 'RACE WINS' : 'PODIUMS', v: String(got.length), flags: fl, top: r2() < 0.5, right: r2() < 0.5 });
  }
  return O.open || O.banners.length ? O : null;
}
/** A colour taken towards white by f (0-1). */
function moTint(hex, f) { const h = (hex || '#888').replace('#', ''), v = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16), ch = (k) => Math.round(((v >> k) & 255) * (1 - f) + 255 * f); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; }

/** Over a frame of the montage at at (s): the opening's words and texture, or a banner. */
function moDraw(g, W, H, O, at) {
  if (!O) return; const q = W / 100, cl = (v) => Math.max(0, Math.min(1, v)), font = bcFont();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const P = O.open; if (P && at < P.end) {
    const e = P.end, dk = cl((at - (e - 3.3)) / 0.5);
    // between circuits: a dip through black
    for (const c0 of P.cuts.slice(1, -1)) { const v = 1 - cl(Math.abs(at - c0) / 0.28); if (v > 0) { g.fillStyle = `rgba(0,0,0,${v})`; g.fillRect(0, 0, W, H); } }
    if (at < 0.3) { g.fillStyle = `rgba(0,0,0,${1 - at / 0.3})`; g.fillRect(0, 0, W, H); }
    { const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,.08)'); vg.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
    // the circuit's name, small, bottom left, until the words
    const k = P.cuts.findIndex((c0, j) => at >= c0 && at < P.cuts[j + 1]); if (k >= 0 && P.caps[k] && dk < 1) { g.globalAlpha = (1 - dk) * cl((at - P.cuts[k]) / 0.4) * 0.6; g.fillStyle = '#fff'; g.font = `600 ${1.1 * q}px ${font}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; try { g.letterSpacing = `${0.1 * 1.1 * q}px`; } catch { } g.fillText(P.caps[k], 2 * q, H - 1.6 * q); try { g.letterSpacing = '0px'; } catch { } g.globalAlpha = 1; }
    if (dk > 0) {
      g.fillStyle = `rgba(7,8,11,${0.82 * dk})`; g.fillRect(0, 0, W, H);
      // the texture: drifting red and white bars, a fine dot grid
      g.save(); g.globalAlpha = dk; g.translate(-(at - (e - 3.3)) * 1.1 * q, 0); g.transform(1, 0, -Math.tan(25 * Math.PI / 180), 1, 0, 0); for (let x = -W * 0.2; x < W * 2; x += 13 * q) { g.fillStyle = 'rgba(225,6,0,.16)'; g.fillRect(x + 6 * q, -H, 1.2 * q, H * 3); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 13 * q, -H, 0.6 * q, H * 3); } g.restore();
      g.globalAlpha = dk; g.fillStyle = 'rgba(255,255,255,.13)'; const st = 0.7 * q, r0 = Math.max(0.6, q * 0.05); for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) g.fillRect(x - r0 / 2, y - r0 / 2, r0, r0); g.globalAlpha = 1;
      // the words, slammed in on the beat: white, then red
      const W2 = P.words, ts = [e - 3.0, e - 2.3]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 ${9 * q}px ${font}`; const fit = Math.min(1, ...W2.map(w => W * 0.9 / g.measureText(w).width)); g.font = `italic 900 ${9 * q * fit}px ${font}`;
      W2.forEach((w, j) => { const u = cl((at - ts[j]) / 0.35); if (u <= 0) return; const sc = 1.35 - 0.35 * (1 - (1 - u) ** 3); g.save(); g.globalAlpha = u; g.translate(W / 2, H / 2 + (j - 0.5) * 8.6 * q * fit); g.scale(sc, sc); g.fillStyle = j ? '#e10600' : '#fff'; g.fillText(w, 0, 0); g.restore(); });
      const fu = (at - (e - 0.5)) / 0.5; if (fu > 0) { g.fillStyle = `rgba(255,255,255,${fu < 0.25 ? fu / 0.25 : 1 - (fu - 0.25) / 0.75})`; g.fillRect(0, 0, W, H); }
    }
  }
  const B = O.banners.find(b => at >= b.at && at < b.at + b.len); if (B) moBanner(g, W, H, B, at - B.at, q, font);
  g.restore();
}

/** A driver banner, u s in: the dotted team-colour band, red stripes, the first name handwritten over the last, then what they did and the flags of those races. */
function moBanner(g, W, H, B, u, q, font) {
  const L = B.len, z = Math.min(1, L / MO.banner), cl = (v) => Math.max(0, Math.min(1, v)), eo = (v) => 1 - (1 - cl(v)) ** 3, ei = (v) => cl(v) ** 3, out = (d) => 1 - cl((u - (L - 0.45 + d)) / 0.3), R = B.right;
  const h = 15 * q, Y = B.top ? 3 * q : H - 3 * q - h, X = (x) => R ? W - x : x;
  // the band: in, and out again before the shot ends
  const bi = eo((u - 0.1 * z) / 0.55) - ei((u - (L - 0.45)) / 0.45), bw = 74 * q, bx = R ? W - bw * bi : -bw + bw * bi;
  if (bi > 0) {
    g.save(); g.beginPath(); if (!R) { g.moveTo(bx, Y); g.lineTo(bx + bw, Y); g.lineTo(bx + bw * 0.94, Y + h); g.lineTo(bx, Y + h); } else { g.moveTo(bx + bw * 0.06, Y); g.lineTo(bx + bw, Y); g.lineTo(bx + bw, Y + h); g.lineTo(bx, Y + h); } g.closePath(); g.clip();
    g.fillStyle = B.tc; g.fillRect(bx, Y, bw, h); const gr = g.createLinearGradient(R ? bx + bw : bx, 0, R ? bx : bx + bw, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = gr; g.fillRect(bx, Y, bw, h);
    g.fillStyle = 'rgba(255,255,255,.16)'; const st = 0.55 * q, r0 = Math.max(0.7, q * 0.07); for (let y = Y + st / 2; y < Y + h; y += st) for (let x = bx + st / 2; x < bx + bw; x += st) g.fillRect(x - r0 / 2, y - r0 / 2, r0, r0);
    g.restore();
  }
  // the red stripes, growing from the far side
  g.font = `italic 900 ${6.6 * q}px ${font}`; const nameEnd = 5 * q + g.measureText(B.last).width + 2.2 * q, sx0 = Math.max(34 * q, nameEnd), sw = W - sx0; /* (the stripes start past the name) */
  const sy = Y + h / 2 - 1.55 * q; [[0, 0.35], [1.85, 0.45]].forEach(([dy, d]) => { const w = eo((u - d * z) / 0.6) * sw, a = out(-0.05); if (w <= 0 || a <= 0) return; g.globalAlpha = a; g.fillStyle = '#e10600'; const y = sy + dy * q, hh = 1.25 * q; g.beginPath(); if (!R) { g.moveTo(W - w + 0.03 * w, y); g.lineTo(W, y); g.lineTo(W, y + hh); g.lineTo(W - w, y + hh); } else { g.moveTo(0, y); g.lineTo(w * 0.97, y); g.lineTo(w, y + hh); g.lineTo(0, y + hh); } g.closePath(); g.fill(); g.globalAlpha = 1; });
  // the white chevron
  { const a = cl((u - 0.5 * z) / 0.3) * out(-0.1); if (a > 0) { g.globalAlpha = a; g.fillStyle = '#fff'; const cx = R ? W - 1.4 * q - 2.6 * q : 1.4 * q, cw = 2.6 * q, hh = 1.25 * q; for (const dy of [0, 1.85]) { const y = sy + dy * q; g.beginPath(); if (!R) { g.moveTo(cx + cw * 0.3, y); g.lineTo(cx + cw, y); g.lineTo(cx + cw * 0.7, y + hh); g.lineTo(cx, y + hh); } else { g.moveTo(cx, y); g.lineTo(cx + cw * 0.7, y); g.lineTo(cx + cw, y + hh); g.lineTo(cx + cw * 0.3, y + hh); } g.closePath(); g.fill(); } g.globalAlpha = 1; } }
  // the names
  const ly = Y + h * 0.44; { const a = cl((u - 0.55 * z) / 0.45) * out(-0.15), dx = (1 - eo((u - 0.55 * z) / 0.45)) * 3 * q * (R ? 1 : -1); if (a > 0) { g.globalAlpha = a; g.fillStyle = '#fff'; g.font = `italic 900 ${6.6 * q}px ${font}`; g.textAlign = R ? 'right' : 'left'; g.textBaseline = 'middle'; g.fillText(B.last, X(5 * q) + dx, ly); } }
  { const a = cl((u - 0.85 * z) / 0.5) * out(-0.15); if (a > 0) { const [ff, fs] = bcFirst(); g.save(); g.globalAlpha = a; g.translate(R ? W - 9 * q : 7.5 * q, ly - 4.4 * q); g.rotate(-6 * Math.PI / 180); g.font = `400 ${4.2 * q * fs}px ${ff}`; g.textAlign = R ? 'right' : 'left'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 0.4 * q; g.shadowOffsetY = 0.15 * q; g.fillStyle = B.fc; g.fillText(B.first, 0, 0); g.restore(); } }
  // what they did: the count, then the flags one after another
  { const a = cl((u - 1.15 * z) / 0.4) * out(-0.2); if (a > 0) {
    g.globalAlpha = a; g.font = `700 ${0.9 * q}px ${font}`; const kw = g.measureText(B.k).width; g.font = `900 ${2.1 * q}px ${font}`; const vw = g.measureText(B.v).width, bw2 = Math.max(kw, vw) + 1.8 * q, bh = 3.5 * q, by = Y + h - 0.9 * q - bh, bx2 = R ? W - 5.2 * q - bw2 : 5.2 * q;
    g.fillStyle = 'rgba(8,12,30,.55)'; g.beginPath(); g.roundRect ? g.roundRect(bx2, by, bw2, bh, 0.5 * q) : g.rect(bx2, by, bw2, bh); g.fill(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(255,255,255,.7)'; g.font = `700 ${0.9 * q}px ${font}`; g.fillText(B.k, bx2 + bw2 / 2, by + 1.25 * q); g.fillStyle = '#fff'; g.font = `900 ${2.1 * q}px ${font}`; g.fillText(B.v, bx2 + bw2 / 2, by + 3.1 * q);
    const fw = 2.6 * q, fh = 1.75 * q; B.flags.forEach((im, j) => { const t0 = (1.3 + j * 0.12) * z, v = cl((u - t0) / 0.3) * out(-0.25 + j * 0) ; if (v <= 0 || !im) return; const x = R ? bx2 - 0.8 * q - (j + 1) * (fw + 0.45 * q) + 0.45 * q : bx2 + bw2 + 0.8 * q + j * (fw + 0.45 * q), y = by + (bh - fh) / 2 + (1 - eo((u - t0) / 0.3)) * 0.6 * q; g.globalAlpha = v; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 0.3 * q; g.drawImage(im, x, y, fw, fh); g.shadowBlur = 0; });
    g.globalAlpha = 1;
  } }
}

/* ---- the title fight in a Season Montage: the contenders' races in order, the standings after each one ---- */
/*
  (After the user's own design.) The title section plays the title fight race by race, in order. When a race
  finishes, the drivers' standings come up top right in the dashboard's look (the place; the team's colour with its
  logo, the driver's picture and name; the points in red; the move), at the points and places before the race; then
  they count up to those after it, fast and then slowing, the rows leapfrogging as they pass. Everyone still able to
  win it is on it, five at most: one who drops out goes grey, and is left off the next time. A race where none of
  them scored isn't shown. In the decider the champion's points turn gold, and the champion's screen follows.
*/
const TS = { max: 5, min: 4.6, lead: 1.2, box: 3.4, inA: 0.3, hold: 0.3, count: 1.6, outA: 0.3, swap: 0.14 }; // contenders at most; s a race takes at least; s of the finish shot before the box; s the box needs; its parts (in, still, counting, out); how long a pass takes (of the count)
/** The contenders and their races: { ids, races: [{ j, fin, ms, rows, score }], face, logo } or null (no fight). last: the last race (the decider, if it has a recording); o: { dec, champ }. */
async function tsPrep(s, last, pool, o = {}) {
  const c = career(); if (last < 0 || !pool.length) return null;
  const st = []; for (let j = 0; j <= last + 1; j++) { let L = []; try { L = j ? driverStandings(s, seasonStats(s, j)) : []; } catch { } st.push(L); }
  // when each driver could no longer win it (looking back over the season)
  const out = {}; for (let j = 0; j <= last; j++) { let m = null; try { m = titleMath(s, 'driver', j + 1); } catch { } for (const row of m?.rows || []) if (!row.alive && out[row.id] == null) out[row.id] = j; }
  const fin = st[last + 1], ptsOf = (id) => fin.find(x => x.id === id)?.pts || 0, outAt = (id) => out[id] ?? 1e9;
  const ids = fin.map(x => x.id).sort((a, b) => outAt(b) - outAt(a) || ptsOf(b) - ptsOf(a)).slice(0, TS.max); if (ids.length < 2) return null;
  const races = [], img = async (u) => u ? await loadImg(u) : null, logo = new Map(), face = new Map();
  for (let j = 0; j <= last; j++) {
    const act = ids.filter(id => outAt(id) >= j); if (act.length < 2) break; /* (the title already won) */
    const pre = (id) => st[j].find(x => x.id === id), post = (id) => st[j + 1].find(x => x.id === id);
    if (!act.some(id => (post(id)?.pts || 0) > (pre(id)?.pts || 0))) continue; /* (none of them scored) */
    const P = pool.filter(m => m.ri === j), fins = P.filter(m => m.kind === 'finish').sort((a, b) => a.pos - b.pos);
    const f = (j === o.dec && o.champ && fins.find(m => m.dIds[0] === o.champ)) || fins.find(m => m.pos === 1 && act.includes(m.dIds[0])) || fins.find(m => act.includes(m.dIds[0])) || fins[0]; if (!f) continue;
    const val = (q) => q.kind === 'finish' || q.kind === 'restart' ? 0 : q.dIds.filter(d => act.includes(d)).length >= 2 ? 300 + q.score : q.kind === 'pass' && act.includes(q.dIds[0]) ? 200 + q.score : q.kind === 'out' && act.includes(q.dIds[0]) ? 250 : q.dIds.some(d => act.includes(d)) && q.kind !== 'out' ? 100 + q.score : 0;
    const ms = P.filter(q => val(q) > 0 && q.t < f.t - 3).sort((a, b) => val(b) - val(a)).slice(0, j === last ? 6 : 4);
    const alive = Object.keys(Object.fromEntries(st[j + 1].map(x => [x.id, 1]))).filter(id => outAt(id) > j), won = alive.length === 1 ? alive[0] : null; /* (the title decided in this race: the champion) */
    const rows = act.map(id => { const tm = teamAt(s, id, j) || teamOf(s, id), col = tm?.color || '#5E6A82'; return { id, tid: tm?.id, col, ink: contrastInk(col), nm: lastName(dName(s, id)).toUpperCase(), a: pre(id)?.pts || 0, b: post(id)?.pts || 0, pa: pre(id)?.pos ?? null, pb: post(id)?.pos ?? 99, grey: outAt(id) === j && id !== won, gold: id === won }; });
    rows.sort((x, y) => (x.pa ?? 99) - (y.pa ?? 99) || x.pb - y.pb); /* (in the order before the race) */
    const order = (L) => L.slice().sort((x, y) => x.pb - y.pb).map(x => x.id).join(), swaps = rows.filter((x, k) => order(rows).split(',')[k] !== x.id).length;
    races.push({ j, fin: f, ms, rows, score: (j === last ? 1e3 : 0) + swaps * 3 + (f.pos === 1 && act.includes(f.dIds[0]) ? 2 : 0) + rows.reduce((a, x) => a + x.b - x.a, 0) / 25 + rows.filter(x => x.grey).length * 4 });
    for (const x of rows) if (x.tid && !logo.has(x.tid)) logo.set(x.tid, await img(teamLogoUrl(c, x.tid)));
  }
  if (!races.length) return null;
  for (const id of ids) { let u = null; try { u = await headOfAsync(c, id, s); } catch { } face.set(id, await img(u || headOf(c, id, s))); }
  return { si: s.index, year: s.year, ids, races, face, logo, boxes: [], t0: null };
}
/** The title section's shots, from cut n0 to the last cut: each race's best moments of the contenders, then the race's finish with the standings over it. [part] */
function tsPlan(D, cu, n0) {
  const t0 = cu[n0], T = cu[cu.length - 1], len = T - t0; D.t0 = t0; D.boxes = []; if (len < TS.min) return [];
  // as many races as there's time for: the closest fought kept (and always the last), shown in order
  let L = D.races.slice(); const K = Math.max(1, Math.floor(len / TS.min));
  if (L.length > K) { const keep = new Set([L[L.length - 1], ...L.slice(0, -1).sort((a, b) => b.score - a.score).slice(0, K - 1)]); L = L.filter(r => keep.has(r)); }
  // the time each race gets (the last twice as much), each change of race on a beat where there's one near
  const w = L.map((r, k) => k === L.length - 1 && L.length > 2 ? 2 : 1), W0 = w.reduce((a, b) => a + b, 0), inner = cu.slice(n0 + 1, -1), B = [t0]; let acc = 0;
  for (let k = 0; k < L.length - 1; k++) { acc += w[k]; const want = t0 + len * acc / W0, lo = B[k] + TS.min, hi = T - (L.length - 1 - k) * TS.min; const c0 = inner.filter(x => x >= lo && x <= hi).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]; B.push(c0 ?? Math.max(lo, Math.min(hi, want))); }
  B.push(T);
  const shot = (m, at, d, off) => { const from = Math.max(0, Math.min(m.dur - d, m.t - off)); return { key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, from, to: from + d, t: m.t, i: m.i, at, label: '', ts: true }; };
  const AT = { pass: 0.62, battle: 0.5, contact: 0.45, out: 0.4 }, parts = [];
  L.forEach((r, k) => {
    const a = B[k], b = B[k + 1], need = TS.lead + TS.box; let fs = a;
    // the finish shot starts on the last beat that leaves it room (when there are moments to show before it)
    if (r.ms.length && b - a >= need + 1.3) { const c0 = inner.filter(x => x > a + 1.2 && x <= b - need).pop(); fs = c0 ?? b - need; }
    // the moments before it, one a shot, in race order: the shortest shots joined until there are no more than moments
    if (fs > a) { let C = [a, ...inner.filter(x => x > a + 0.05 && x < fs - 0.05), fs]; const n = () => C.length - 1;
      const join = () => { let kk = 1, best = 1e9; for (let j = 1; j < C.length - 1; j++) { const d = C[j + 1] - C[j - 1]; if (d < best) { best = d; kk = j; } } C.splice(kk, 1); };
      while (n() > 1 && (n() > r.ms.length || C.some((x, j) => j && x - C[j - 1] < 1.3))) join();
      const M = r.ms.slice(0, n()).sort((x, y) => x.t - y.t); M.forEach((m, j) => { const d = C[j + 1] - C[j]; parts.push(shot(m, C[j], d, d * (AT[m.kind] ?? 0.55))); }); }
    // the finish: over the line, and the standings come up over the rest of it
    const box = Math.min(b - fs - TS.lead, TS.box + 1.2), cross = b - box - 0.2;
    parts.push(shot(r.fin, fs, b - fs, cross - fs)); D.boxes.push({ at: cross + 0.2, len: box, r });
  });
  return parts.sort((x, y) => x.at - y.at);
}
/** The standings over the race when one is over, and THE FIGHT FOR THE TITLE as the section starts. */
function tsDraw(g, W, H, D, at) {
  if (!D?.boxes) return; const font = bcFont(), cl = (v) => Math.max(0, Math.min(1, v)), sm = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
  if (D.t0 != null && at >= D.t0 && at < D.t0 + TFS.inTitle + 0.3) { const q = Math.min(W, H * 16 / 9) / 100; tfEntryDraw(g, W, H, D, at - D.t0, q, (W - q * 100) / 2, font); }
  const Bx = D.boxes.find(b => at >= b.at && at < b.at + b.len); if (!Bx) return;
  const r = Bx.r, u = at - Bx.at, h = H / 100, rh = 4.4 * h, gap = 0.45 * h, cP = 4.4 * h, cB = 33 * h, cT = 6.8 * h, cM = 4.6 * h, wAll = cP + cB + cT + cM, x0 = W - 2.4 * h - wAll, y0 = 2.4 * h;
  const tc = TS.inA + TS.hold, k = (u - tc) / TS.count, kk = k, kv = cl(k), e = 1 - (1 - kv) ** 3, done = cl((u - tc - TS.count) / 0.3), outK = cl((u - (Bx.len - TS.outA)) / TS.outA);
  const pre = r.rows, post = pre.slice().sort((x, y) => x.pb - y.pb);
  // where a row is (in rows from the top): the others above it, each pass made where the two counts cross
  const posOf = (row, k = kk) => { let p = 0; const i = pre.indexOf(row), i2 = post.indexOf(row); for (const o2 of pre) { if (o2 === row) continue; const ab = pre.indexOf(o2) < i, aa = post.indexOf(o2) < i2; if (ab === aa) { p += ab ? 1 : 0; continue; } let ks = 1; const dd = (row.b - row.a) - (o2.b - o2.a); if (Math.abs(dd) > 1e-6) { const es = (o2.a - row.a) / dd; ks = es <= 0 ? 0 : es >= 1 ? 1 : 1 - Math.cbrt(1 - es); } /* (level to start with: the faster one goes by at once; level at the end: the tie-break, last) */ ks = Math.max(TS.swap / 2, Math.min(1 - TS.swap / 2, ks)); const s2 = sm((k - ks) / TS.swap + 0.5); p += ab ? 1 - s2 : s2; } return p; };
  const mix = (a, b2, f) => { const P = (x) => { const v = x.replace('#', ''); const n = parseInt(v.length === 3 ? v.split('').map(y => y + y).join('') : v, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }; const A2 = P(a), B2 = P(b2); return `rgb(${A2.map((v, j) => Math.round(v + (B2[j] - v) * f)).join(',')})`; };
  const slide = (idx) => { const ein = sm((u - idx * 0.05) / TS.inA); return { dx: (1 - ein) * wAll * 0.35 + outK * outK * wAll * 0.35, a: ein * (1 - outK) }; };
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'middle';
  // the places: they stay put; the numbers turn to the new ones once the count is done
  pre.forEach((row, idx) => { const S = slide(idx), y = y0 + idx * (rh + gap); if (S.a <= 0) return; g.globalAlpha = S.a; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 0.6 * h; g.fillStyle = '#1F1F27'; g.fillRect(x0 + S.dx, y, cP, rh); g.shadowBlur = 0;
    const lb = (v) => v == null || v === 99 ? '–' : String(v), f2 = cl((k - 1) / 0.12 + 1); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `700 ${1.9 * h}px ${font}`;
    if (f2 < 1) { g.globalAlpha = S.a * (1 - f2); g.fillText(lb(pre[idx].pa), x0 + S.dx + cP / 2, y + rh / 2); } if (f2 > 0) { g.globalAlpha = S.a * f2; g.fillText(lb(post[idx].pb), x0 + S.dx + cP / 2, y + rh / 2); } });
  // the rows, the ones passing drawn last (over the others)
  const L = pre.map((row, idx) => ({ row, idx, p: posOf(row) })).map(o2 => ({ ...o2, mv: Math.abs(o2.p - Math.round(o2.p)), up: posOf(o2.row, k + 0.02) < o2.p - 1e-4 })).sort((a, b) => a.mv - b.mv);
  for (const { row, idx, p, mv, up } of L) {
    const S = slide(idx); if (S.a <= 0) continue; const x = x0 + cP + S.dx - (up ? Math.sin(Math.min(1, mv * 2) * Math.PI / 2) * 1.6 * h : 0), /* (one going up steps out over the other) */ y = y0 + p * (rh + gap), grey = row.grey ? sm(done) : 0, gold = row.gold ? cl((u - tc - TS.count - 0.25) / 0.35) : 0;
    g.globalAlpha = S.a; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = (0.6 + mv * 3) * h; g.fillStyle = grey ? mix(row.col, '#3A3A42', grey) : row.col; g.fillRect(x, y, cB, rh); g.shadowBlur = 0;
    g.save(); g.beginPath(); g.rect(x, y, cB, rh); g.clip(); if (grey) g.filter = `grayscale(${grey})`;
    const lg = D.logo.get(row.tid); if (lg) { const sz = rh * 0.6, sc = Math.min(sz / lg.width, sz / lg.height); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 0.3 * h; g.drawImage(lg, x + 1.6 * h + (sz - lg.width * sc) / 2, y + (rh - lg.height * sc) / 2, lg.width * sc, lg.height * sc); g.shadowBlur = 0; }
    const fc = D.face.get(row.id), px = x + 1.6 * h + rh * 0.6 + 1.2 * h, pw = rh * 0.86; if (fc) { const sh = Math.min(fc.height, fc.width * rh / pw); g.drawImage(fc, 0, 0, fc.width, sh, px, y, pw, rh); }
    g.filter = 'none'; g.textAlign = 'left'; g.fillStyle = grey ? mix(row.ink, '#C8C8CC', grey) : row.ink; g.font = `800 ${2.05 * h}px ${font}`; g.fillText(row.nm, px + pw + 1.2 * h, y + rh / 2 + 0.1 * h); g.restore();
    // the points: counting from before to after; gold for the new champion
    const tx = x + cB; g.fillStyle = grey ? mix('#E10600', '#55555D', grey) : '#E10600'; g.fillRect(tx, y, cT, rh);
    if (gold) { const gr = g.createLinearGradient(0, y, 0, y + rh); gr.addColorStop(0, '#F3D98B'); gr.addColorStop(0.5, '#D4AF37'); gr.addColorStop(1, '#B8901E'); g.globalAlpha = S.a * gold; g.fillStyle = gr; g.fillRect(tx, y, cT, rh); g.globalAlpha = S.a * Math.sin(gold * Math.PI) * 0.6; g.fillStyle = '#fff'; g.fillRect(tx, y, cT, rh); g.globalAlpha = S.a; }
    const v = kv <= 0 ? row.a : kv >= 1 ? row.b : Math.round(row.a + (row.b - row.a) * e); g.textAlign = 'center'; g.fillStyle = gold > 0.5 ? '#1a1405' : '#fff'; g.font = `800 ${2.25 * h}px ${font}`; g.fillText(fmtPts(v), tx + cT / 2, y + rh / 2 + 0.1 * h);
    // the move, once it's made
    const mx = tx + cT; g.fillStyle = '#1F1F27'; g.fillRect(mx, y, cM, rh); if (done > 0) { const d = (row.pa ?? row.pb) - row.pb; g.globalAlpha = S.a * done; g.fillStyle = d > 0 ? '#2FD07A' : d < 0 ? '#FF5A5F' : '#cfcfd6'; g.font = `700 ${1.6 * h}px ${font}`; g.fillText(d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '–', mx + cM / 2, y + rh / 2); }
  }
  g.restore();
}
