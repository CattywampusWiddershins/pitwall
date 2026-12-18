/* ---- Season Montage graphics: the opening over the season's circuits, and the driver banners ---- */
// (dev mode, as the Highlights Maker: the montage's own parts and an overlay drawn over its race pictures)

const MO = { len: 9, gap: 2.0, speed: 18, up: 16, side: 26, banner: 5.4, minShot: 3.0, flags: 12 };

/** The camera of an opening fly-over: gliding along the track ahead of the cars, high and to one side. null: not one. */
function moFly(W, f) {
  const C = R3.clip, p = C?.parts?.[C.part]; if (!p?.fly || !W?.lap) return null; const u = Math.max(0, (C.at ?? 0) - p.at);
  if (p.fly.s0 == null) { if (!f?.p) return null; p.fly.s0 = f.p.s + (p.fly.air ? -260 : 90); } /* (ahead of the car the shot is about: it comes through under the camera) */
  if (p.fly.air) { const s = p.fly.s0 + u * 26, a = r3At(W, W.lap, s - 60, p.fly.side * 70), b = r3At(W, W.lap, s + 140, 0); return { x: a.x, y: a.y + 58 - u * 2, z: a.z, l: new THREE.Vector3(b.x, b.y, b.z) }; } /* (the race intro's last shot: high over the grid, the way the broadcast's goes over the city) */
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
    if (p.fly || p.gfx || p.tfs || !p.key) continue; const m = fin.find(x => x.rid === p.rid && x.t === p.t && x.i === p.i); if (!m || p.to - p.from < MO.minShot) continue;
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
