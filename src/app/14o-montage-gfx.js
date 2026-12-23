/* ---- Season Montage graphics: the opening over the season's circuits, and the driver banners ---- */
// (the montage's own parts and an overlay drawn over its race pictures)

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
async function moPrep(s, pool, parts, op = null) {
  const c = career(), img = (svg) => svg ? loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)) : null, rounds = activeRounds(s), O = { s, year: s.year, banners: [], open: null };
  const rnd = seeded('mo' + s.index + ':' + pool.length);
  // the opening: up to three circuits, then the words; it ends on the first cut near 9 s
  const firstGfx = parts.findIndex(p => p.gfx || p.tfs), cutAt = op?.end ?? parts.map(p => p.at).find(a => a >= MO.len - 0.6 && a <= MO.len + 2.5) ?? MO.len; /* (op: the opening section, its end and the beats: { end, beats } or { none }) */
  const ok = !op?.none && parts.length > 1 && (firstGfx < 0 || parts[firstGfx].at >= cutAt + 1);
  if (ok) {
    const by = new Map(); for (const m of pool) if (!by.has(m.rid) || m.kind === 'pass' && by.get(m.rid).kind !== 'pass') by.set(m.rid, m);
    const L = [...by.values()].map(m => [rnd(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 3);
    if (L.length) {
      for (let k = parts.length - 1; k >= 0; k--) { const p = parts[k], e = p.at + p.to - p.from; if (e <= cutAt + 1e-3) parts.splice(k, 1); else if (p.at < cutAt) { p.from += cutAt - p.at; p.at = cutAt; } }
      const n = L.length, seg = Math.min(MO.gap + 0.3, (cutAt - 2.6) / Math.max(1, n - 1 + 0.6)), fly = [];
      // on a section's beats: the words on its two hardest hits near the end, each circuit changing on the hardest beat near its even share of the rest
      let hits = null, B = null; if (op?.beats) { const bt = op.beats.filter(b => b.t > 0.6 && b.t < cutAt - 0.05), H2 = bt.filter(b => b.t >= cutAt - 3.8 && b.t <= cutAt - 1.1).sort((a, b) => b.v - a.v); const h0 = H2[0], h1 = h0 && H2.find(b => Math.abs(b.t - h0.t) >= 0.45 && Math.abs(b.t - h0.t) <= 1.6); if (h0 && h1) hits = [Math.min(h0.t, h1.t), Math.max(h0.t, h1.t)];
        const span = (hits ? hits[0] : cutAt - 3.0) - 0.3; B = [0]; for (let k = 1; k < n; k++) { const want = span * k / n, c0 = bt.filter(b => b.t > B[k - 1] + 1.5 && b.t < span - (n - k) * 1.5 && Math.abs(b.t - want) < span / n / 2).sort((a, b) => b.v - a.v)[0]; B.push(c0 ? c0.t : want); } }
      L.forEach((m, k) => { const at = B ? B[k] : k * seg, to = k === n - 1 ? cutAt : B ? B[k + 1] : (k + 1) * seg, from = Math.max(0, Math.min(m.dur - (to - at) - 1, m.t - 2.5)); fly.push({ key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, i: m.i, t: m.t, from, to: from + to - at, at, label: '', fly: { side: k % 2 ? -1 : 1 } }); });
      parts.unshift(...fly); const tr = (rid) => rounds.find(r => r.id === rid);
      const lines = [[`${gridIds(s).length} DRIVERS.`, '1 TITLE.'], [`${rounds.length} RACES.`, '1 CHAMPION.'], ['ONE SEASON.', 'NO SECOND CHANCES.'], [`THE ${s.year} SEASON.`, 'EVERY LAP COUNTED.']];
      O.open = { end: cutAt, hits, cuts: fly.map(p => p.at).concat(cutAt), caps: L.map(m => (D.TRACKS[trackOf(tr(m.rid))]?.city || tr(m.rid)?.venue || tr(m.rid)?.name || '').toUpperCase()), words: lines[Math.floor(rnd() * lines.length)] };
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
    const e = P.end, w0 = (P.hits?.[0] ?? e - 3.0) - 0.3, dk = cl((at - w0) / 0.5); /* (w0: the dark comes in, just before the words) */
    // between circuits: a dip through black
    for (const c0 of P.cuts.slice(1, -1)) { const v = 1 - cl(Math.abs(at - c0) / 0.28); if (v > 0) { g.fillStyle = `rgba(0,0,0,${v})`; g.fillRect(0, 0, W, H); } }
    if (at < 0.3) { g.fillStyle = `rgba(0,0,0,${1 - at / 0.3})`; g.fillRect(0, 0, W, H); }
    { const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,.08)'); vg.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
    // the circuit's name, small, bottom left, until the words
    const k = P.cuts.findIndex((c0, j) => at >= c0 && at < P.cuts[j + 1]); if (k >= 0 && P.caps[k] && dk < 1) { g.globalAlpha = (1 - dk) * cl((at - P.cuts[k]) / 0.4) * 0.6; g.fillStyle = '#fff'; g.font = `600 ${1.1 * q}px ${font}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; try { g.letterSpacing = `${0.1 * 1.1 * q}px`; } catch { } g.fillText(P.caps[k], 2 * q, H - 1.6 * q); try { g.letterSpacing = '0px'; } catch { } g.globalAlpha = 1; }
    if (dk > 0) {
      g.fillStyle = `rgba(7,8,11,${0.82 * dk})`; g.fillRect(0, 0, W, H);
      // the texture: drifting red and white bars, a fine dot grid
      g.save(); g.globalAlpha = dk; g.translate(-(at - w0) * 1.1 * q, 0); g.transform(1, 0, -Math.tan(25 * Math.PI / 180), 1, 0, 0); for (let x = -W * 0.2; x < W * 2; x += 13 * q) { g.fillStyle = 'rgba(225,6,0,.16)'; g.fillRect(x + 6 * q, -H, 1.2 * q, H * 3); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 13 * q, -H, 0.6 * q, H * 3); } g.restore();
      g.globalAlpha = dk; g.fillStyle = 'rgba(255,255,255,.13)'; const st = 0.7 * q, r0 = Math.max(0.6, q * 0.05); for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) g.fillRect(x - r0 / 2, y - r0 / 2, r0, r0); g.globalAlpha = 1;
      // the words, slammed in on the beat: white, then red
      const W2 = P.words, ts = P.hits || [e - 3.0, e - 2.3]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 ${9 * q}px ${font}`; const fit = Math.min(1, ...W2.map(w => W * 0.9 / g.measureText(w).width)); g.font = `italic 900 ${9 * q * fit}px ${font}`;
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
    await oldLogosLoad(s.year); for (const x of rows) if (x.tid && !logo.has(x.tid)) logo.set(x.tid, await img(teamLogoUrl(c, x.tid, s.year)));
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

/* ---- the title showdown's title scene, shot by shot (after F1's 2021 showdown) ---- */
/*
  Cut as F1's is: the gantry first, the hashtag's words across it and the contenders' cars on the line under it (the
  light cars: plain gloss black, their colours streaming out behind them). Then, in turn: big screens in a dark, wet
  night, each a contender's win (the WINNER panel, the race playing beside it), the light trails flying past in front;
  the points graph on its own, its lines growing race by race (a value by each point, the POINTS box at their ends, the
  race numbers big along the floor); the light cars racing down a wet road past the screens, the leader a little ahead.
  Every race a contender won has its screen, playing its moment. The last graph has the names, up to the decider; then
  the road, empty (the post's), or, before the race itself, the gantry again: the lights go out and the light cars race
  away under it.
*/
const TFX = { open: 1.9, scr: 3, scrMany: 2.6, pic: 2, light: 2.2, end: 3.2, road: 1.8, gend: 3.8, gap: 6 }; // s: the cars under the gantry, a screen with its race (with many of them), a screen with a picture, a light-car shot, the last graph, the empty road, the gantry at the end; m between races on the graph
const tfWords = (tag) => String(tag || '').replace(/^#/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase(); // (#HistoryAwaits: HISTORY AWAITS)
/** A colour as [r, g, b], mixed toward white by k. */
function tfMix(c, k = 0) {
  let r = 128, gg = 128, b = 128; const h = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim()), m = /rgba?\(([^)]+)\)/.exec(c || '');
  if (h) { const s = h[1].length === 3 ? h[1].split('').map(x => x + x).join('') : h[1], n = parseInt(s, 16); r = n >> 16; gg = (n >> 8) & 255; b = n & 255; } else if (m) [r, gg, b] = m[1].split(',').map(Number);
  return [r, gg, b].map(v => Math.round(v + (255 - v) * k));
}
const tfCss = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
/** The lines' colours: the team's; a second driver of the same team's lighter. */
function tfLineCols(D) { const seen = new Map(), out = {}; for (const id of D.ids) { const c = D.col[id] || '#888', n = seen.get(c) || 0; seen.set(c, n + 1); out[id] = n ? tfCss(tfMix(c, Math.min(0.7, 0.5 * n))) : c; } return out; }
/** Points after x races (between races: on the way). */
const tfAt = (D, id, x) => { const L = D.pts[id], N = D.plan.N, i = Math.floor(x), f = x - i; if (i >= N) return L[N - 1]; const a = i <= 0 ? 0 : L[i - 1]; return a + (L[i] - a) * f; };
const tfIsOut = (D, id, x) => D.out[id] != null && x >= D.out[id] + 1 - 1e-6; // (out once the race that put them out is in: grey from there on)
/** A camera at cp looking at ct (focal length FL px): P(x, y, z) is [px, py, depth] or null (behind it); P.seg(a, b) and P.poly(points) cut at the near plane. */
function tfCam(W, H, cp, ct, FL) {
  const nv = (v) => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const fw = nv([ct[0] - cp[0], ct[1] - cp[1], ct[2] - cp[2]]), rt = nv(cr([0, 1, 0], fw)), up = cr(fw, rt), NR = 0.3;
  const V = (x3, y3, z3) => { const d = [x3 - cp[0], y3 - cp[1], z3 - cp[2]]; return [dt(d, rt), dt(d, up), dt(d, fw)]; }, Pv = (v) => [W / 2 + v[0] * FL / v[2], H / 2 - v[1] * FL / v[2], v[2]];
  const P = (x3, y3, z3) => { const v = V(x3, y3, z3); return v[2] < NR ? null : Pv(v); };
  P.seg = (a, b) => { let va = V(...a), vb = V(...b), fa = 0, fb = 1; if (va[2] < NR && vb[2] < NR) return null; if (va[2] < NR) { const f = (NR - va[2]) / (vb[2] - va[2]); va = va.map((v, i) => v + (vb[i] - v) * f); fa = f; } else if (vb[2] < NR) { const f = (NR - va[2]) / (vb[2] - va[2]); vb = va.map((v, i) => v + (vb[i] - v) * f); fb = f; } return [Pv(va), Pv(vb), fa, fb]; };
  P.poly = (pts) => { const v = pts.map(p => V(...p)), out = []; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length], ia = a[2] >= NR, ib = b[2] >= NR; if (ia) out.push(a); if (ia !== ib) { const f = (NR - a[2]) / (b[2] - a[2]); out.push(a.map((x, k) => x + (b[k] - x) * f)); } } return out.length >= 3 ? out.map(Pv) : null; };
  const hf = nv([fw[0], 0, fw[2]]), hp = Pv(V(cp[0] + hf[0] * 1e5, cp[1], cp[2] + hf[2] * 1e5)); P.hz = hp[1]; P.cp = cp; P.ct = ct; P.FL = FL; P.W = W; P.H = H; P.v = V; P.NR = NR; return P;
}
function tfPolyD(g, P, pts, fill, a = 1) { const v = P.poly(pts); if (!v) return; g.globalAlpha = a; g.beginPath(); v.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); g.globalAlpha = 1; }
/**
 * A picture on a flat rectangle in the scene (its corners TL, TR, BL, BR), in true perspective: drawn whole by a small WebGL
 * canvas of its own (the strips it was drawn in before showed their seams, and stepped edges where the far side narrows).
 * The strips are kept for where there's no WebGL.
 */
const TFGL = { gl: undefined, cv: null, tex: null, w: 0, h: 0 };
function tfGl() {
  if (TFGL.gl !== undefined) return TFGL.gl; TFGL.gl = null;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, depth: false, stencil: false }); if (!gl) return null;
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec4 p;in vec2 t;out vec2 v;void main(){v=t;gl_Position=p;}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 v;uniform sampler2D m;out vec4 o;void main(){o=texture(m,v);}'));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); const lp = gl.getAttribLocation(pr, 'p'), lt = gl.getAttribLocation(pr, 't');
  gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(lt); gl.vertexAttribPointer(lt, 2, gl.FLOAT, false, 24, 16);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); TFGL.gl = undefined; }); Object.assign(TFGL, { cv, tex, w: 0, h: 0 }); return (TFGL.gl = gl);
}
function tfQuad(g, P, TL, TR, BL, BR, cv, a = 1, n = 14) {
  if (!(cv?.width > 0 && cv.height > 0)) return; const gl = P.v ? tfGl() : null;
  if (gl) {
    const v = P.poly([TL, TR, BR, BL]); if (!v) return; const W = P.W, H = P.H, m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1; // (the corners, cut where they're behind the camera, say what of the picture can show)
    const x0 = Math.max(0, Math.floor(Math.min(...v.map(p => p[0]))) - 2), y0 = Math.max(0, Math.floor(Math.min(...v.map(p => p[1]))) - 2), x1 = Math.min(W, Math.ceil(Math.max(...v.map(p => p[0]))) + 2), y1 = Math.min(H, Math.ceil(Math.max(...v.map(p => p[1]))) + 2); if (x1 - x0 < 1 || y1 - y0 < 1) return;
    const cw = Math.ceil(W * k), ch = Math.ceil(H * k); if (TFGL.cv.width !== cw || TFGL.cv.height !== ch) { TFGL.cv.width = cw; TFGL.cv.height = ch; }
    const sx = P.FL / (W / 2), sy = P.FL / (H / 2), at = (p, s0, t0) => { const q = P.v(...p); return [q[0] * sx, q[1] * sy, q[2] - P.NR, q[2], s0, t0]; }; // (the corners as the GPU takes them: it divides by the depth itself, so the picture's spaced as it is in the scene)
    gl.viewport(0, 0, cw, ch); const bx = Math.floor(x0 * k), by = Math.floor(y0 * k), bw = Math.min(cw - bx, Math.ceil((x1 - x0) * k) + 1), bh = Math.min(ch - by, Math.ceil((y1 - y0) * k) + 1); gl.scissor(bx, ch - by - bh, bw, bh); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...at(TL, 0, 0), ...at(TR, 1, 0), ...at(BR, 1, 1), ...at(BL, 0, 1)]), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    g.save(); g.globalAlpha = a; g.drawImage(TFGL.cv, bx, by, bw, bh, bx / k, by / k, bw / k, bh / k); g.restore(); return;
  }
  const L = (p, q2, f) => p.map((v, i) => v + (q2[i] - v) * f), w = cv.width, h = cv.height;
  for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n, a0 = P(...L(TL, TR, u0)), a1 = P(...L(TL, TR, u1)), b0 = P(...L(BL, BR, u0)); if (!a0 || !a1 || !b0) continue; const sx = Math.floor(u0 * w), sw0 = (u1 - u0) * w, sw = Math.min(w - sx, Math.ceil(sw0) + 1);
    g.save(); g.globalAlpha = a; g.setTransform((a1[0] - a0[0]) / sw0, (a1[1] - a0[1]) / sw0, (b0[0] - a0[0]) / h, (b0[1] - a0[1]) / h, a0[0], a0[1]); g.drawImage(cv, sx, 0, sw, h, 0, 0, sw, h); g.restore(); }
}
function tfGlow(g, x, y, r, c, a = 1) { if (!(r > 0.5)) return; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, tfCss(c, a)); rg.addColorStop(0.25, tfCss(c, a * 0.35)); rg.addColorStop(1, tfCss(c, 0)); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
/** The night they're all in: a deep blue sky with clouds lit from below, the town dark along the horizon, the wet ground. */
function tfNight(g, W, H, P, o = {}) {
  const hz = Math.max(-H, Math.min(2 * H, P.hz));
  if (hz > 0) { const sky = g.createLinearGradient(0, hz - H * 1.2, 0, hz); sky.addColorStop(0, '#071020'); sky.addColorStop(0.55, '#14305a'); sky.addColorStop(0.88, '#2b5285'); sky.addColorStop(1, '#3d6593'); g.fillStyle = sky; g.fillRect(0, 0, W, hz + 1);
    g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip(); for (let k = 0; k < 9; k++) { const p = P(-3000 + k * 760, 380 + (k * 137 % 5) * 120, 3200); if (!p) continue; const rx = W * (0.3 + (k % 3) * 0.1); g.save(); g.translate(p[0], p[1]); g.scale(1, 0.2); tfGlow(g, 0, 0, rx, [110, 150, 205], 0.32); g.restore(); } g.restore(); }
  if (hz < H) { const gr = g.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, '#0d1729'); gr.addColorStop(0.1, '#070b13'); gr.addColorStop(1, '#020304'); g.fillStyle = gr; g.fillRect(0, Math.max(0, hz), W, H - Math.max(0, hz)); }
  for (let k = 0; k < 46; k++) { const x0 = -1400 + k * 62 + (k * 53 % 17), h = 10 + (k * 97 % 41), w = 30 + (k * 31 % 25); tfPolyD(g, P, [[x0, 0, 1400], [x0 + w, 0, 1400], [x0 + w, h, 1400], [x0, h, 1400]], '#04070c'); } // (the town, far off)
  if (o.lamps !== false) for (let k = 0; k < 16; k++) { const p = P(-420 + k * 56, 13 + (k % 3) * 3, 520 + (k % 4) * 70); if (!p) continue; const r = Math.min(W * 0.016, W * 5 / p[2]); tfGlow(g, p[0], p[1], r, [235, 242, 255], 0.9); }
}
/** The gantry's words in lights, the logo and the start lights: drawn once. */
function tfGateCv(D, words) {
  if (D.gateCv?.words !== words) { const font = bcFont(), a = document.createElement('canvas'); a.width = 1200; a.height = 140; const g = a.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 112px ${font}`; g.shadowColor = 'rgba(205,222,255,.85)'; g.shadowBlur = 16; g.fillText(words, 600, 74, 1150);
    const b = document.createElement('canvas'); b.width = 600; b.height = 280; const h = b.getContext('2d'); h.fillStyle = '#060607'; h.fillRect(0, 0, 600, 280); if (D.mark) { const mh = 78, mw = Math.min(300, mh * D.mark.width / D.mark.height), mh2 = mw * D.mark.height / D.mark.width; h.drawImage(D.mark, 300 - mw / 2, 18 + (mh - mh2) / 2, mw, mh2); }
    const b0 = document.createElement('canvas'); b0.width = 600; b0.height = 280; b0.getContext('2d').drawImage(b, 0, 0); /* (the lights out: drawn before they're lit) */ const h0 = b0.getContext('2d'); for (let j = 0; j < 5; j++) for (let r = 0; r < 2; r++) { h0.fillStyle = '#1a1b20'; h0.beginPath(); h0.arc(100 + j * 100, 152 + r * 72, 26, 0, Math.PI * 2); h0.fill(); }
    for (let j = 0; j < 5; j++) for (let r = 0; r < 2; r++) { h.fillStyle = '#ff2a12'; h.shadowColor = '#ff2000'; h.shadowBlur = 24; h.beginPath(); h.arc(100 + j * 100, 152 + r * 72, 26, 0, Math.PI * 2); h.fill(); }
    D.gateCv = { words, a, b, b0 }; }
  return D.gateCv;
}
/** The gantry across the road at z = GZ (refl: its reflection in the wet road; out: its start lights out). */
function tfGantry(g, P, D, GZ, words, refl, out = false) {
  const s = refl ? -1 : 1, A = refl ? 0.2 : 1, q = (x0, x1, y0, y1, z, fill) => tfPolyD(g, P, [[x0, y0 * s, z], [x1, y0 * s, z], [x1, y1 * s, z], [x0, y1 * s, z]], fill, A), C = tfGateCv(D, words);
  q(-13.8, -12.9, 0, 10.8, GZ, '#171a21'); q(12.9, 13.8, 0, 10.8, GZ, '#171a21'); q(-13.8, 13.8, 9.5, 10.9, GZ, '#1e2129');
  { const ar = (x) => 10.9 + 1.5 * (1 - (x / 13.8) ** 2), pts = []; for (let i = 0; i <= 24; i++) { const x = -13.8 + i * 27.6 / 24; pts.push([x, ar(x)]); } /* (the arch over it, a truss) */
    g.save(); g.globalAlpha = A; g.strokeStyle = '#1b1e25'; g.lineCap = 'round'; const ln = (L, w) => { const v = L.map(([x, y]) => P(x, y * s, GZ + 0.1)); if (v.some(p => !p)) return; g.lineWidth = Math.max(1, w * P.FL / v[0][2]); g.beginPath(); v.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
    ln(pts, 0.32); for (const x of [-9.2, 0, 9.2]) ln([[x - 1.4, 10.9], [x, ar(x)], [x + 1.4, 10.9]], 0.2); g.restore(); } q(-12.6, 12.6, 6.3, 9.5, GZ - 0.05, '#0a0b0f');
  tfQuad(g, P, [-12.2, 9.4 * s, GZ - 0.1], [12.2, 9.4 * s, GZ - 0.1], [-12.2, 6.4 * s, GZ - 0.1], [12.2, 6.4 * s, GZ - 0.1], C.a, A, 12);
  q(-12.6, 12.6, 6.08, 6.26, GZ - 0.1, 'rgba(235,240,255,.85)'); q(-3.05, 3.05, 3.2, 6.05, GZ - 0.05, '#050506');
  tfQuad(g, P, [-2.9, 5.95 * s, GZ - 0.1], [2.9, 5.95 * s, GZ - 0.1], [-2.9, 3.3 * s, GZ - 0.1], [2.9, 3.3 * s, GZ - 0.1], out ? C.b0 : C.b, A, 4);
  g.save(); g.globalCompositeOperation = 'lighter'; for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const p = P(sx * (4.3 + i * 1.45), (5.7 - i * 0.16) * s, GZ - 0.2); if (p) tfGlow(g, p[0], p[1], Math.min(P.FL * 0.6 / p[2], 60), [255, 255, 255], A); } g.restore();
}
/** A light car where it is (x, z: heading down the road), in 3D with the shot's camera, with its reflection and the glow of its colour under it. */
function tfCarDraw(g, P, D, c, col) {
  const cp = P.cp, p = P(c.x, 0.45, c.z), p0 = P(c.x, 0, c.z); if (!p || !p0 || p[2] < 1.2) return;
  if (typeof tfCarLive === 'function' && D.cars?.[c.id]) { const cw = 7.2 * P.FL / p[2]; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(p0[0], p0[1]); g.scale(1, 0.25); tfGlow(g, 0, 0, cw * 0.42, tfMix(col), 0.5); g.restore(); tfCarLive(g, P, D, c, 0.16, true); tfCarLive(g, P, D, c, 1); return; }
  const rel = Math.atan2(cp[0] - c.x, -(cp[2] - c.z)) - Math.PI, el = Math.atan2(cp[1] - 0.45, Math.hypot(cp[0] - c.x, cp[2] - c.z)) * 180 / Math.PI, az = ((Math.round(rel / (Math.PI * 2) * 64) % 64) + 64) % 64, ev = Math.max(5, Math.min(75, Math.round(el / 10) * 10)), cw = 7.2 * P.FL / p[2];
  g.save(); g.globalCompositeOperation = 'lighter'; g.translate(p0[0], p0[1]); g.scale(1, 0.25); tfGlow(g, 0, 0, cw * 0.42, tfMix(col), 0.5); g.restore();
  const im = typeof tfCarPic === 'function' ? tfCarPic(D, c.id, az, ev, cw > 560 ? 1024 : 512) : null; if (!im) return;
  g.save(); g.globalAlpha = 0.16; g.translate(0, p0[1] * 2); g.scale(1, -1); g.drawImage(im, p[0] - cw / 2, p[1] - cw / 4, cw, cw / 2); g.restore(); /* (in the wet road) */
  g.drawImage(im, p[0] - cw / 2, p[1] - cw / 4, cw, cw / 2);
}
/** A light car's trails, as F1's: a stack of lines close together straight up the middle of its back, from just above the road to the top of its rear wing, streaming straight back in its colours (its team's, their second colour, lighter), mirrored in the road. */
function tfTrails(g, P, c, col, len = 60, col2 = null) {
  const T = [0, 1, 0, 2, 0, 1, 0, 3, 0].map((w, i) => [(i % 2 ? 0.03 : -0.03), 0.12 + i * 0.1, w]), c2 = col2 && String(col2).toLowerCase() !== String(col).toLowerCase() ? tfMix(col2, 0.15) : tfMix(col, 0.5), cs = [tfMix(col), c2, tfMix(col, 0.82), tfMix(col, 0.35)], H = P.FL;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const refl of [1, 0]) for (const [dx, hy, w] of T) { const y = refl ? -hy : hy, sg = P.seg([c.x + dx, y, c.z - 1.9], [c.x + dx, y, c.z - 1.9 - len]); if (!sg) continue; const [a, b, fa, fb] = sg, A = refl ? 0.28 : 1, lw = Math.min(H * 0.0055, Math.max(1, 0.035 * H / a[2]));
    for (const [k, al] of [[3.2, 0.14], [1, 0.95]]) { const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); gr.addColorStop(0, tfCss(cs[w], A * al * (1 - fa) ** 1.5)); gr.addColorStop(1, tfCss(cs[w], A * al * (1 - fb) ** 1.5)); g.strokeStyle = gr; g.lineWidth = lw * k; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
  g.restore();
}
/** The title scene's plan, from at (s): its shots in D.plan; the video's parts (a screen's race read in its part). [part] */
function tfShotPlan(D, at) {
  const N = D.last + 1, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const F = D.screens.slice().sort((a, b) => a.j - b.j), nF = F.length, gs = nF <= 3 ? 1 : nF <= 8 ? 2 : 3, G = []; /* (every win, each with its moment: a few screens, then the graph on to the next one's race) */
  for (let i = 0; i < nF; i += gs) G.push(F.slice(i, i + gs));
  const S = []; let t = 0, ns = 0, nl = 0, xa = 0; const add = (o) => { o.t0 = t; t += o.len; o.t1 = t; S.push(o); };
  add({ type: 'light', cam: 0, len: TFX.open, x: 0 });
  G.forEach((grp, gi) => {
    for (const sc of grp) add({ type: 'scr', sc, cam: ns++ % 3, len: sc.m ? (nF > 8 ? TFX.scrMany : TFX.scr) : TFX.pic });
    if (gi === G.length - 1) return; const xb = cl(G[gi + 1][0].j, xa + 1, N); add({ type: 'graph', xa, xb, len: cl(1.5 + (xb - xa) * 0.14, 1.9, 3) }); xa = xb;
    if (gi % 2 === 0) add({ type: 'light', cam: 1 + nl++ % 4, len: TFX.light, x: xa });
  });
  add({ type: 'graph', xa, xb: N, len: TFX.end, fin: true }); if (D.race) add({ type: 'gend', len: TFX.gend }); else add({ type: 'road', len: TFX.road }); /* (before the race itself: back to the gantry, the lights going out) */
  D.plan = { t0: at, len: t, N, shots: S }; D.snap = new Map(); D.faces = new Map();
  const out = []; let tp = 0; const gap = (t1) => { if (t1 - tp > 1e-3) out.push({ gfx: 'tfs', from: 0, to: t1 - tp, at: at + tp, label: '' }); tp = t1; };
  for (const sh of S) { const m = sh.type === 'scr' && sh.sc.m; if (!m) continue; gap(sh.t0); const from = Math.max(0, Math.min(m.dur - sh.len, m.t - sh.len * (m.kind === 'finish' ? 0.75 : 0.6))); out.push({ key: m.key, si: m.si, rid: m.rid, k: 'R', ri: m.ri, from, to: from + sh.len, t: m.t, i: m.i, at: at + sh.t0, label: '', tfs: true, scr: sh.sc }); tp = sh.t1; }
  gap(t); return out;
}
/** The title scene at a moment of the video (at, in s); src: the race playing on the screen in shot, if any. */
function tfSceneDraw(g, W, H, D, at, src) {
  const P0 = D.plan; if (!P0?.shots) return; const t = Math.max(0, Math.min(P0.len - 1e-3, at - P0.t0)), sh = P0.shots.find(x => t < x.t1) || P0.shots[P0.shots.length - 1], u = t - sh.t0;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (sh.type === 'scr') tfScreenDraw(g, W, H, D, sh, u, src); else if (sh.type === 'graph') tfGraphDraw(g, W, H, D, sh, u); else if (sh.type === 'light') tfLightDraw(g, W, H, D, sh, u); else if (sh.type === 'gend') tfGateEndDraw(g, W, H, D, sh, u); else tfRoadDraw(g, W, H, D, sh, u);
  g.restore();
}
/** A screen's face, its frame round it: the WINNER panel (the race, the winner's colour, their picture), the race beside it (live, or as it was last seen, or the winner's picture). Kept until it changes. */
function tfFace(D, sc, src) {
  D.faces ||= new Map(); let F = D.faces.get(sc.j); if (!F) { const cv = document.createElement('canvas'); cv.width = 1068; cv.height = 668; F = { cv, v: null }; D.faces.set(sc.j, F); }
  if (src) { let c2 = D.snap.get(sc.j); if (!c2) { c2 = document.createElement('canvas'); c2.width = 768; c2.height = 432; D.snap.set(sc.j, c2); } c2.getContext('2d').drawImage(src, 0, 0, 768, 432); }
  const snap = D.snap.get(sc.j), v = src ? (F.n = (F.n || 0) + 1) : snap ? 'snap' : 'pic'; if (F.v === v) return F.cv; F.v = v;
  const g = F.cv.getContext('2d'), font = bcFont(), im = src || snap, rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1068, 668); rr(0, 0, 1068, 668, 30); g.fillStyle = '#09090b'; g.fill(); rr(2, 2, 1064, 664, 28); g.strokeStyle = 'rgba(125,130,145,.35)'; g.lineWidth = 3; g.stroke();
  g.translate(34, 34); g.save(); g.beginPath(); g.rect(0, 0, 1000, 600); g.clip();
  g.fillStyle = '#0e1015'; g.fillRect(0, 0, 236, 600); g.fillStyle = sc.col || '#555'; g.globalAlpha = 0.95; for (const P2 of [[[236, 300], [236, 400], [118, 600], [52, 600]], [[236, 452], [236, 486], [190, 600], [168, 600]]]) { g.beginPath(); P2.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); } g.globalAlpha = 1;
  if (sc.face) { const f = sc.face, sh2 = f.height * 0.42, w2 = 300, h2 = w2 * sh2 / f.width; g.drawImage(f, 0, 0, f.width, sh2, 118 - w2 / 2, 600 - h2, w2, h2); }
  const sd = g.createLinearGradient(0, 0, 0, 230); sd.addColorStop(0, 'rgba(14,16,21,1)'); sd.addColorStop(0.6, 'rgba(14,16,21,.85)'); sd.addColorStop(1, 'rgba(14,16,21,0)'); g.fillStyle = sd; g.fillRect(0, 0, 236, 230);
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `600 21px ${font}`; g.fillText(sc.name, 16, 46, 206); g.font = `900 48px ${font}`; g.fillText('WINNER', 14, 98, 210);
  if (im) { const iw = im.width, ih = im.height, s2 = Math.max(764 / iw, 600 / ih), sw = 764 / s2, sh3 = 600 / s2; g.drawImage(im, (iw - sw) / 2, (ih - sh3) / 2, sw, sh3, 236, 0, 764, 600); }
  else { const bg = g.createRadialGradient(618, 300, 0, 618, 300, 520); bg.addColorStop(0, '#2a2e3a'); bg.addColorStop(1, '#0c0d12'); g.fillStyle = bg; g.fillRect(236, 0, 764, 600); const p2 = sc.pic || sc.face; if (p2) { const k2 = Math.min(560 / p2.height, 700 / p2.width); g.drawImage(p2, 618 - p2.width * k2 / 2, 590 - p2.height * k2, p2.width * k2, p2.height * k2); } }
  g.fillStyle = '#e10600'; g.fillRect(0, 0, 1000, 5); g.restore(); return F.cv;
}
/** A screen standing in the night (centre x, z; turned by a; its bottom 2.2 m up on two legs), mirrored in the wet ground. */
function tfScreenPut(g, P, cx, cz, a, cv, sz = 1) {
  const SW = 16.6 * sz, SH = 10.4 * sz, BY = 2.2 * sz, ca = Math.cos(a), sa = Math.sin(a), TL = [cx - ca * SW / 2, BY + SH, cz - sa * SW / 2], TR = [cx + ca * SW / 2, BY + SH, cz + sa * SW / 2], BL = [TL[0], BY, TL[2]], BR = [TR[0], BY, TR[2]], m = (p) => [p[0], -p[1], p[2]];
  const nrm = [sa, 0, -ca], toCam = [P.cp[0] - cx, 0, P.cp[2] - cz]; if (nrm[0] * toCam[0] + nrm[2] * toCam[2] < 0) { tfPolyD(g, P, [TL, TR, BR, BL], '#0b0c0f'); return; } // (from behind: its back)
  tfQuad(g, P, m(TL), m(TR), m(BL), m(BR), cv, 0.17, 10);
  for (const s of [-0.28, 0.28]) { const lx = cx + ca * SW * s, lz = cz + sa * SW * s, w = 0.32 * sz; tfPolyD(g, P, [[lx - ca * w, 0, lz - sa * w], [lx + ca * w, 0, lz + sa * w], [lx + ca * w, BY, lz + sa * w], [lx - ca * w, BY, lz - sa * w]], '#08090b'); }
  tfQuad(g, P, TL, TR, BL, BR, cv, 1, 16);
}
/** Light trails flying past low in front of the camera (at depth z), one bundle a contender. */
function tfFlyBy(g, P, D, u, z, x) {
  const ids = D.ids.filter(id => !tfIsOut(D, id, x)).slice(0, 5); g.save(); g.globalCompositeOperation = 'lighter';
  ids.forEach((id, k) => { const hx = 90 - (u - 0.15 - k * 0.12) * 120, cs = [tfMix(D.lc[id]), tfMix(D.lc[id], 0.45), tfMix(D.lc[id], 0.85)]; if (hx < -150 || hx > 95) return;
    for (let i = 0; i < 8; i++) { const y = 0.12 + i * 0.1, zz = z + k * 2.6, sg = P.seg([hx, y, zz], [hx + 70, y, zz]); if (!sg) continue; const [a, b] = sg, c = cs[i % 3], lw = Math.max(1, Math.min(P.FL * 0.012, 0.05 * P.FL / a[2]));
      const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); gr.addColorStop(0, tfCss(c, 0.95)); gr.addColorStop(1, tfCss(c, 0)); g.strokeStyle = gr; g.lineWidth = lw; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } });
  g.restore();
}
/** A contender's win on a big screen: a row of them (the wins before it further along), one turned to the camera, or close on it; the light trails flying past. */
function tfScreenDraw(g, W, H, D, sh, u, src) {
  const sc = sh.sc, S = D.screens, i0 = S.indexOf(sc), cv = tfFace(D, sc, src), cam = sh.cam % 3, x = sc.j + 1; let cp, ct, list;
  if (cam === 0) { cp = [-10.5 + u * 1.4, 3.2, 11]; ct = [7, 6.6, 36]; list = [[0, 30, -0.42, sc], [19.5, 38.8, -0.42, S[i0 - 1]], [39, 47.6, -0.42, S[i0 - 2]]]; }
  else if (cam === 1) { cp = [-10.5 + u * 1.4, 2.5, 9 + u * 0.9]; ct = [1.8, 6.8, 30]; list = [[0, 30, -0.62, sc], [-38, 80, 0.3, S[i0 - 1]]]; }
  else { cp = [-1.4 + u * 0.5, 7.4, 13.2 - u * 1.1]; ct = [0.4, 7.4, 30]; list = [[0, 30, -0.1, sc]]; }
  const P = tfCam(W, H, cp, ct, H * 1.05); tfNight(g, W, H, P);
  list.filter(o => o[3]).sort((a, b) => Math.hypot(b[0] - cp[0], b[1] - cp[2]) - Math.hypot(a[0] - cp[0], a[1] - cp[2])).forEach(([x3, z3, a, s2]) => tfScreenPut(g, P, x3, z3, a, s2 === sc ? cv : tfFace(D, s2, null)));
  if (cam !== 2) tfFlyBy(g, P, D, u, cam === 0 ? 11 : 15, x);
}
/** The points graph on its own, in the dark: the lines growing race by race to the shot's last, a value by each point (the top line's above, the bottom's below), the POINTS box at the ends, the race numbers big along the floor; the last one with the names. */
function tfGraphDraw(g, W, H, D, sh, u) {
  const N = D.plan.N, cl = (v) => Math.max(0, Math.min(1, v)), k = cl(u / Math.max(0.5, sh.len - (sh.fin ? 1.4 : 0.35))), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, x = sh.xa + (sh.xb - sh.xa) * e, font = bcFont();
  const GP = TFX.gap, maxP = Math.max(1, ...D.ids.map(id => D.pts[id][N - 1] || 0)), HG = N * GP * 0.3, X = (j) => j * GP, Y = (p) => 0.8 + p / maxP * HG, ids = D.ids.slice(0, 5);
  const v = Object.fromEntries(ids.map(id => [id, tfAt(D, id, x)])), ys = ids.map(id => Y(v[id])), top = Math.max(...ys), bot = Math.min(...ys), tx = X(x), ty = (top + bot) / 2;
  const cp = sh.fin ? [tx - 24 + u * 1.2, ty + 6.5, -34] : [tx - 15 + u * 1.2, ty + 3.6, -25], ct = sh.fin ? [tx - 5, ty - 2.5, 0] : [tx - 1.5, ty - 1.2, 0], P = tfCam(W, H, cp, ct, H * 1.3), sc = (d) => P.FL / d;
  g.fillStyle = '#111215'; g.fillRect(0, 0, W, H); { const rg = g.createRadialGradient(W * 0.55, H * 0.4, 0, W * 0.55, H * 0.4, W * 0.75); rg.addColorStop(0, 'rgba(68,70,78,.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
  tfPolyD(g, P, [[-80, 0, -60], [X(N) + 80, 0, -60], [X(N) + 80, 0, 50], [-80, 0, 50]], 'rgba(34,35,40,.7)');
  // the race numbers, big along the floor in front
  g.textAlign = 'center'; g.textBaseline = 'bottom'; for (let j = 1; j <= N; j++) { const p = P(X(j), 0.05, -6.5); if (!p) continue; const s2 = 2.6 * sc(p[2]); if (s2 < 5 || p[0] < -s2 || p[0] > W + s2) continue; g.fillStyle = 'rgba(232,233,238,.9)'; g.font = `700 ${s2}px ${font}`; g.fillText(String(j), p[0], p[1]); }
  // the lines: those out of it grey, under the others; the leader's on top
  const out = (id) => tfIsOut(D, id, x), ord = ids.slice().sort((a, b) => (out(a) ? 0 : 1) - (out(b) ? 0 : 1) || v[a] - v[b]), xs = []; for (let j = 0; j <= Math.floor(x); j++) xs.push(j); if (x > Math.floor(x) + 1e-3) xs.push(x);
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const id of ord) { const col = out(id) ? '#5d5f66' : D.lc[id], pp = xs.map(xx => P(X(xx), Y(tfAt(D, id, xx)), 0));
    g.beginPath(); let st = false; for (const p of pp) { if (!p) continue; st ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); st = true; } g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = out(id) ? 0 : H * 0.008; g.lineWidth = Math.max(1.5, H * 0.003); g.stroke(); g.shadowBlur = 0;
    pp.forEach((p, j) => { if (!p || !j || xs[j] % 1) return; g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], Math.max(2, 0.2 * sc(p[2])), 0, Math.PI * 2); g.fill(); });
    const tp = pp[pp.length - 1]; if (tp && x > 0) { g.fillStyle = '#fff'; g.beginPath(); g.arc(tp[0], tp[1], Math.max(2.5, 0.27 * sc(tp[2])), 0, Math.PI * 2); g.fill(); } }
  // the values: the top line's above its points, the bottom line's below
  g.textBaseline = 'middle'; for (let j = 1; j <= Math.floor(x); j++) { const live = ids.filter(id => !tfIsOut(D, id, j)); if (!live.length) continue; const vs = live.map(id => [id, D.pts[id][j - 1]]).sort((a, b) => b[1] - a[1]), L = vs.length > 1 ? [[vs[0], 1.15], [vs[vs.length - 1], -1.25]] : [[vs[0], 1.15]];
    for (const [[, val], dy] of L) { const p = P(X(j), Y(val) + dy, 0); if (!p) continue; const s2 = 0.85 * sc(p[2]); if (s2 < 6) continue; g.fillStyle = 'rgba(190,192,200,.5)'; g.font = `600 ${s2}px ${font}`; g.fillText(String(val), p[0], p[1]); } }
  // the POINTS box, at the lines' ends, standing in the graph
  const rows = ids.map(id => [id, Math.round(v[id])]).sort((a, b) => b[1] - a[1]), bh = 78 + rows.length * 62, bc = D.boxCv ||= document.createElement('canvas'); bc.width = 300; bc.height = bh; const h = bc.getContext('2d');
  h.clearRect(0, 0, 300, bh); h.fillStyle = 'rgba(17,18,22,.94)'; h.fillRect(0, 0, 300, bh); h.strokeStyle = 'rgba(255,255,255,.12)'; h.lineWidth = 3; h.strokeRect(1.5, 1.5, 297, bh - 3); h.fillStyle = '#fff'; h.textAlign = 'left'; h.textBaseline = 'middle'; h.font = `700 28px ${font}`; h.fillText('POINTS', 20, 40);
  rows.forEach(([id, val], r) => { const y = 78 + r * 62 + 26, grey = out(id); h.fillStyle = grey ? '#5d5f66' : D.lc[id]; h.fillRect(20, y - 14, 28, 28); h.fillStyle = grey ? '#8a8c92' : '#fff'; h.font = `700 36px ${font}`; h.fillText(String(val), 64, y + 1); });
  const bx = tx + 1.8, by = top + 4.4, bw = 300 / 50, bhh = bh / 50; tfQuad(g, P, [bx, by, -0.2], [bx + bw, by, -0.2], [bx, by - bhh, -0.2], [bx + bw, by - bhh, -0.2], bc, 1, 4);
  // the names (the last graph only), top left
  if (sh.fin) { const a = cl(u / 0.5); g.save(); g.globalAlpha = a; g.translate(W * 0.07, H * 0.075); g.transform(1, -0.03, -0.18, 1, 0, 0); g.textAlign = 'left'; g.textBaseline = 'middle';
    ids.slice().sort((p2, q2) => v[q2] - v[p2]).forEach((id, r) => { const y = r * H * 0.045, grey = out(id); g.fillStyle = grey ? '#5d5f66' : D.lc[id]; g.fillRect(0, y - H * 0.004, H * 0.045, H * 0.008); g.fillStyle = grey ? '#8a8c92' : '#fff'; g.font = `italic 800 ${H * 0.028}px ${font}`; g.fillText(String(D.nm[id] || '').toUpperCase(), H * 0.066, y); });
    g.restore(); }
}
/** The light cars racing down a wet road at night, past the screens of the wins so far: one a contender still in it (five at most), the leader a little ahead, the others back by how far behind they are. */
function tfLightDraw(g, W, H, D, sh, u) {
  const x = Math.min(sh.x, D.plan.N), ids = D.ids.filter(id => !tfIsOut(D, id, x)).slice(0, 5); if (!ids.length) return;
  const v = Object.fromEntries(ids.map(id => [id, tfAt(D, id, x)])), ord = ids.slice().sort((a, b) => v[b] - v[a]), n = ord.length, lead = v[ord[0]], lanes = n === 1 ? [0] : n === 2 ? [1.6, -1.6] : [0, -2.8, 2.8, -5.6, 5.6];
  const cars = ord.map((id, r) => ({ id, x: lanes[r], z: r && lead > 0 ? -(1.4 + Math.min(6, (lead - v[id]) * 0.06)) : 0 })), L0 = cars[0], Lo = cars.reduce((a, c) => c.x < a.x ? c : a, cars[0]), sp = (sh.t0 + u) * 70;
  const C = [[[7.4, 1.3, -7 + u * 1.6], [-0.6, 1.1, 8]], [[Lo.x - 2.4, 0.8, Lo.z - 5.2 + u * 0.5], [Lo.x + 0.8, 0.72, Lo.z + 4]], [[0.9, 0.75, 13.5 - u * 1.4], [0, 0.7, -4]], [[-10, 16, -16 + u * 2.4], [0, 0, 7]], [[-8.5, 1.4, 10 - u * 9], [1, 0.8, 2 - u * 9]]][sh.cam % 5];
  const P = tfCam(W, H, C[0], C[1], H * 1.05), cp = C[0], back = sh.cam % 5 === 2; tfNight(g, W, H, P, { lamps: false });
  // the road: wet and dark, white along its edges, its lane lines rushing by
  tfPolyD(g, P, [[-10, 0, -300], [10, 0, -300], [10, 0, 1200], [-10, 0, 1200]], '#06080c'); for (const sx of [-8.7, 8.7]) { const s2 = P.seg([sx, 0.01, -300], [sx, 0.01, 1200]); if (s2) { g.strokeStyle = 'rgba(235,238,245,.5)'; g.lineWidth = Math.max(1, H * 0.002); g.beginPath(); g.moveTo(s2[0][0], s2[0][1]); g.lineTo(s2[1][0], s2[1][1]); g.stroke(); } }
  for (let k = 0; k < 60; k++) { const z = ((k * 14 - sp) % 840 + 840) % 840 - 120; for (const sx of [-4.2, 4.2]) { const s2 = P.seg([sx, 0.01, z], [sx, 0.01, z + 4]); if (!s2) continue; g.strokeStyle = 'rgba(220,225,235,.22)'; g.lineWidth = Math.max(1, 0.1 * P.FL / s2[0][2]); g.beginPath(); g.moveTo(s2[0][0], s2[0][1]); g.lineTo(s2[1][0], s2[1][1]); g.stroke(); } }
  // the lamps along it, each in the wet road too; the screens of the wins so far, at its sides
  g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 24; k++) { const z = ((k * 36 - sp) % 864 + 864) % 864 - 100; for (const sx of [-12.5, 12.5]) { const hx = sx - Math.sign(sx), p = P(hx, 8.6, z); if (!p) continue; const r = Math.min(H * 0.05, 1.6 * P.FL / p[2]); tfGlow(g, p[0], p[1], r, [235, 242, 255], 0.9); const a2 = P(hx, 0, z), b2 = P(hx, -6, z); if (a2 && b2) { const gr = g.createLinearGradient(a2[0], a2[1], b2[0], b2[1]); gr.addColorStop(0, 'rgba(200,215,240,.35)'); gr.addColorStop(1, 'rgba(200,215,240,0)'); g.strokeStyle = gr; g.lineWidth = Math.max(1, 0.25 * P.FL / a2[2]); g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke(); } } } g.restore();
  const wins = D.screens.filter(sc => sc.j < Math.max(1, x)); if (wins.length) for (let k = 0; k < 8; k++) { const z = ((k * 105 + 60 - sp) % 840 + 840) % 840 - 100, side = k % 2 ? 1 : -1, sc = wins[(wins.length * 8 - 1 - k) % wins.length]; tfScreenPut(g, P, side * 19, z, -side * 0.64 + (back ? Math.PI : 0), tfFace(D, sc, null), 0.8); }
  if (sh.cam === 0) { const gz = 34 - u * 26; tfGantry(g, P, D, gz, D.words || '', true); tfGantry(g, P, D, gz, D.words || '', false); } // (under the gantry, as the race starts)
  // the cars, the farthest first: their trails behind them (in front of the camera when it's behind them)
  for (const c of cars.slice().sort((a, b) => Math.hypot(b.x - cp[0], b.z - cp[2]) - Math.hypot(a.x - cp[0], a.z - cp[2]))) { const col = D.lc[c.id] || D.col[c.id], after = cp[2] < c.z - 1.5; if (!after) tfTrails(g, P, c, col, 60, D.col2?.[c.id]); tfCarDraw(g, P, D, c, col); if (after) tfTrails(g, P, c, col, 60, D.col2?.[c.id]); }
  if (sh.cam === 0 && u < 0.3) { const w = u / 0.3; g.fillStyle = '#020203'; g.beginPath(); g.moveTo(-W * 0.2, 0); g.lineTo(W * (1 - w * 1.4), 0); g.lineTo(W * (0.8 - w * 1.4), H); g.lineTo(-W * 0.2, H); g.fill(); } // (the car that went by the camera, going)
}
/** The road, empty: lamps in two rows meeting far off, each long in the wet road; into black. */
function tfRoadDraw(g, W, H, D, sh, u) {
  const P = tfCam(W, H, [0, 1.25, u * 5], [0, 1.9, 300 + u * 5], H * 1.1); tfNight(g, W, H, P, { lamps: false });
  tfPolyD(g, P, [[-9, 0, -10], [9, 0, -10], [9, 0, 1200], [-9, 0, 1200]], '#05070a');
  for (const sx of [-7.6, 7.6]) { const s2 = P.seg([sx, 0.01, 1], [sx, 0.01, 1200]); if (s2) { g.strokeStyle = 'rgba(230,235,245,.3)'; g.lineWidth = Math.max(1, H * 0.0016); g.beginPath(); g.moveTo(s2[0][0], s2[0][1]); g.lineTo(s2[1][0], s2[1][1]); g.stroke(); } }
  g.save(); g.globalCompositeOperation = 'lighter'; for (let z = 14; z < 900; z += 24) for (const sx of [-7, 7]) { const p = P(sx, 8.2, z); if (!p) continue; const r = Math.min(H * 0.04, 1.4 * P.FL / p[2]); tfGlow(g, p[0], p[1], r, [240, 245, 255], 0.95);
    const a2 = P(sx * 0.92, 0, z - 3), b2 = P(sx * 0.92, -9, z - 3); if (a2 && b2) { const gr = g.createLinearGradient(a2[0], a2[1], b2[0], b2[1]); gr.addColorStop(0, 'rgba(215,225,245,.55)'); gr.addColorStop(1, 'rgba(215,225,245,0)'); g.strokeStyle = gr; g.lineWidth = Math.max(1, 0.3 * P.FL / a2[2]); g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke(); } } g.restore();
  const f = Math.max(0, Math.min(1, (u - sh.len + 0.35) / 0.35)); if (f > 0) { g.fillStyle = `rgba(0,0,0,${f})`; g.fillRect(0, 0, W, H); }
}
/** The gantry, first: the camera low behind the contenders' cars on the line under it, the hashtag's words across it; it rises up to the start lights, and a car goes by close, into the title scene. */
function sdGateDraw(g, W, H, V, u) {
  const D = V.D, L = SD.gate, cl = (v) => Math.max(0, Math.min(1, v)), GZ = 40, words = tfWords(V.tag), k1 = cl(u / 1.9), k2 = cl((u - 1.9) / (L - 2.2)), e2 = k2 * k2 * (3 - 2 * k2), lp = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
  const ids = D.ids.slice(0, 5).sort((a, b) => (D.pts[b]?.[D.plan.N - 1] || 0) - (D.pts[a]?.[D.plan.N - 1] || 0)), n0 = ids.length, dz = n0 <= 2 ? 6.2 : n0 <= 3 ? 7.4 : 8.8; /* (behind the cars: near enough for two to fill the picture, back far enough for five) */
  const c0 = [0, 1.3, GZ - 4.6 - dz - 1.6 + k1 * 1.6], d0 = GZ - c0[2], pit = Math.atan(11.3 / d0) - Math.atan(0.45 / 0.85); /* (looking up just enough for the gantry's top to be in the picture) */
  const cp = lp(c0, [0, 4.9, GZ - 6.5], e2), ct = lp([0, c0[1] + Math.tan(pit) * (d0 + 20), GZ + 20], [0, 4.75, GZ], e2), P = tfCam(W, H, cp, ct, H * 0.85);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); tfStraight(g, W, H, P, GZ);
  tfGantry(g, P, D, GZ, words, true); tfGantry(g, P, D, GZ, words, false);
  // the contenders' cars on the line, side by side: the leader in the middle
  const n = ids.length, lanes = n === 2 ? [-2, 2] : [0, -2.9, 2.9, -5.8, 5.8];
  ids.map((id, r) => ({ id, x: lanes[r], z: GZ - 4.6 })).sort((a, b) => Math.abs(a.x) - Math.abs(b.x)).reverse().forEach(c => tfCarDraw(g, P, D, c, D.lc?.[c.id] || D.col?.[c.id] || '#e10600'));
  // in from black; at the end a car goes by right in front of the camera, dark: the cut is under it
  if (u < 0.4) { g.fillStyle = `rgba(0,0,0,${1 - u / 0.4})`; g.fillRect(0, 0, W, H); }
  if (u > L - 0.3) { const w = cl((u - L + 0.3) / 0.3); g.fillStyle = '#020203'; g.beginPath(); g.moveTo(W * (1.2 - w * 1.4), 0); g.lineTo(W * 1.3, 0); g.lineTo(W * 1.3, H); g.lineTo(W * (1.0 - w * 1.4), H); g.fill(); }
  g.restore();
}
/** The night round the gantry at z = GZ: the straight beyond it, the pit buildings each side, low, their garages lit, the start line, lamps along it, each a long upright bar of light in the wet road. */
function tfStraight(g, W, H, P, GZ) {
  tfNight(g, W, H, P, { lamps: false });
  tfPolyD(g, P, [[-11.5, 0, GZ - 80], [11.5, 0, GZ - 80], [11.5, 0, GZ + 500], [-11.5, 0, GZ + 500]], '#07090d');
  for (const s of [-1, 1]) { tfPolyD(g, P, [[s * 14, 0, GZ - 80], [s * 14, 0, GZ + 500], [s * 14, 3.4, GZ + 500], [s * 14, 3.4, GZ - 80]], '#0a0c11'); tfPolyD(g, P, [[s * 11.6, 0, GZ - 80], [s * 11.6, 0, GZ + 500], [s * 11.6, 1.1, GZ + 500], [s * 11.6, 1.1, GZ - 80]], '#10131a'); /* (the pit wall, low, and the garages behind it) */
    for (let z = GZ + 6; z < GZ + 320; z += 9) tfPolyD(g, P, [[s * 13.95, 0.5, z], [s * 13.95, 0.5, z + 5.5], [s * 13.95, 2.6, z + 5.5], [s * 13.95, 2.6, z]], 'rgba(170,190,225,.1)'); }
  for (const sx of [-9, 9]) { const s2 = P.seg([sx, 0.01, GZ - 80], [sx, 0.01, GZ + 500]); if (s2) { g.strokeStyle = 'rgba(235,238,245,.45)'; g.lineWidth = Math.max(1, H * 0.002); g.beginPath(); g.moveTo(s2[0][0], s2[0][1]); g.lineTo(s2[1][0], s2[1][1]); g.stroke(); } }
  tfPolyD(g, P, [[-9, 0.01, GZ - 1.6], [9, 0.01, GZ - 1.6], [9, 0.01, GZ - 1.2], [-9, 0.01, GZ - 1.2]], 'rgba(235,238,245,.6)'); // (the start line)
  g.save(); g.globalCompositeOperation = 'lighter'; for (let z = GZ + 8; z < GZ + 240; z += 11) for (const sx of [-4.6, 4.6]) { const p = P(sx, 2.6, z), a2 = P(sx, 0, z), b2 = P(sx, -5.5, z); if (!p || !a2 || !b2) continue; tfGlow(g, p[0], p[1], Math.min(H * 0.03, 0.9 * P.FL / p[2]), [240, 245, 255], 0.75);
    const gr = g.createLinearGradient(a2[0], a2[1], b2[0], b2[1]); gr.addColorStop(0, 'rgba(225,232,250,.55)'); gr.addColorStop(1, 'rgba(225,232,250,0)'); g.strokeStyle = gr; g.lineWidth = Math.max(1.5, 0.55 * P.FL / a2[2]); g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke(); } g.restore();
}
/**
  The race version's last shot: back at the gantry, low on the grid, the words across it and its lights on. The lights go
  out, and the light cars (the contenders still in it, five at most, the leader a little ahead) come flying past the
  camera and race away under it, their trails streaming back; it goes dark for the logo.
*/
/** The gantry's ending shot's camera at u (s into it). */
const tfGateCam = (W, H, u) => tfCam(W, H, [1.3, 1.7, 16 + u * 1.2], [0, 5.2, 52], H * 0.95);
/** Where the logo on the gantry's light box is on the screen at u (s into the ending shot): [x, y, its height], or null. */
function tfGateLogo(D, W, H, u = TFX.gend) {
  const m = D.mark; if (!m?.width) return null; const P = tfGateCam(W, H, u), mw = Math.min(300, 78 * m.width / m.height), mh = mw * m.height / m.width, p = P(0, 5.95 - 57 / 280 * 2.65, 39.9); /* (as tfGateCv draws it on the box: 78 high at most, its middle 57 down the 280) */
  return p && p[2] > 0.5 ? [p[0], p[1], mh / 280 * 2.65 * P.FL / p[2]] : null;
}
function tfGateEndDraw(g, W, H, D, sh, u) {
  const GZ = 40, N = D.plan.N, ids = D.ids.filter(id => !tfIsOut(D, id, N)).slice(0, 5), v = Object.fromEntries(ids.map(id => [id, D.pts[id][N - 1] || 0])), ord = ids.slice().sort((a, b) => v[b] - v[a]), n = ord.length, lead = v[ord[0]] || 0;
  const lanes = n === 1 ? [0] : n === 2 ? [1.6, -1.6] : [0, -2.8, 2.8, -5.6, 5.6], P = tfGateCam(W, H, u), cp = P.cp, out = u > 0.75; /* (lights out, and away they go) */
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); tfStraight(g, W, H, P, GZ); tfGantry(g, P, D, GZ, D.words || '', true, out); tfGantry(g, P, D, GZ, D.words || '', false, out);
  const T = u - 1, zl = GZ - 22.8 + 55 * T + 12.5 * T * T; /* (the leader by the camera a second in, under the gantry by about 1.4 s, then far away) */
  const cars = ord.map((id, r) => ({ id, x: lanes[r], z: zl - (r && lead > 0 ? 1.4 + Math.min(6, (lead - v[id]) * 0.06) : r ? 1.4 : 0) }));
  const drop = D.ids.filter(id => D.out[id] === N - 1 && !ids.includes(id)).slice(0, Math.max(0, 5 - n)), far = [0, -2.8, 2.8, -5.6, 5.6];
  drop.forEach((id, k) => { const p = D.pts[id][N - 1] || 0; cars.push({ id, x: far[n + k] ?? (k % 2 ? 1 : -1) * 8.4, z: zl - 1.4 - Math.min(6, (lead - p) * 0.06) - 9 * Math.max(0, T + 0.6) ** 2, grey: true }); });
  for (const c of cars.slice().sort((a, b) => Math.hypot(b.x - cp[0], b.z - cp[2]) - Math.hypot(a.x - cp[0], a.z - cp[2]))) { if (c.z < cp[2] - 2) continue; const col = c.grey ? '#5d5f66' : D.lc[c.id] || D.col[c.id]; tfCarDraw(g, P, D, c, col); tfTrails(g, P, c, col, 60, c.grey ? null : D.col2?.[c.id]); }
  if (u < 0.3) { g.fillStyle = `rgba(0,0,0,${1 - u / 0.3})`; g.fillRect(0, 0, W, H); }
  const f = Math.max(0, Math.min(1, (u - sh.len + 1.1) / 0.95)); if (f > 0) { const e = f * f * (3 - 2 * f), r = tfGateLogo(D, W, H, u); g.fillStyle = `rgba(13,14,19,${e})`; g.fillRect(0, 0, W, H); /* (all of it but the logo fades to the race intro's background: the intro starts on the logo where it is here) */
    if (r) { const w = D.mark.width * r[2] / D.mark.height; g.globalAlpha = Math.min(1, f * 4); g.drawImage(D.mark, r[0] - w / 2, r[1] - r[2] / 2, w, r[2]); g.globalAlpha = 1; } }
  g.restore();
}
