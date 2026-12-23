/* Where MediaPipe's face points are on a game head: game heads drawn from many sides, the points found in those pictures (by the app,
   face-worker.js), each traced back to the place on the head it shows, in the texture layout every head shares.
   node points.js render <dir>            pictures + list.json (then the app finds the points: points-<dir>.json)
   node points.js embed <dir> <found.json> <out.json>   each point's place (u, v) in the layout, by how far the head is turned */
const fs = require('fs'), path = require('path'), F = require('./face-lib.js'), H = require('./head.js'), L = require('./lib.js');
const [, , cmd, dir] = process.argv;
const HEADS = ['male_ls766', 'george_russell', 'pierre_gasly', 'yuki_tsunoda', 'alex_albon', 'lewis_hamilton', 'oscar_piastri', 'sergio_perez'];
const YAWS = [-70, -55, -40, -25, -12, 0, 12, 25, 40, 55, 70], PITCHES = [-12, 0, 8], CAM = { w: 640, h: 800, dist: 0.6, fov: 24 };
const views = []; for (const who of HEADS) for (const yaw of YAWS) for (const pitch of PITCHES) views.push({ who, yaw, pitch, file: `${who}_${yaw}_${pitch}.png` });
const parts = (who) => { const B = F.getHead(who), tex = H.readTex(B.A, who + '_head_d'); return { B, list: [{ P: B.P, T: B.T, U: B.U, tex }, { P: B.E, T: B.ET, VC: F.eyeColours(B.E) }] }; };
const cam = (v) => F.camera({ ...CAM, yaw: v.yaw * Math.PI / 180, pitch: v.pitch * Math.PI / 180 });
if (cmd === 'render') {
  fs.mkdirSync(dir, { recursive: true }); const t0 = Date.now(); let cur = null;
  for (const v of views) { if (cur?.who !== v.who) cur = { who: v.who, ...parts(v.who) }; const im = F.draw(cur.list, cam(v)); fs.writeFileSync(path.join(dir, v.file), L.pngEncode(im.px, im.w, im.h)); }
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(views)); console.log(views.length, 'pictures', ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
if (cmd === 'embed') {
  const found = JSON.parse(fs.readFileSync(process.argv[4], 'utf8')), byFile = new Map(found.map(f => [f.file, f])); const obs = Array.from({ length: 478 }, () => []); let cur = null, used = 0;
  for (const v of views) { const f = byFile.get(v.file); if (!f?.pts) continue; if (cur?.who !== v.who) cur = { who: v.who, ...parts(v.who) }; const im = F.draw(cur.list, cam(v), { ids: true }); used++;
    for (let j = 0; j < 478; j++) { const x = Math.floor(f.pts[j * 3]), y = Math.floor(f.pts[j * 3 + 1]); if (x < 0 || y < 0 || x >= im.w || y >= im.h) continue; const k = y * im.w + x; if (im.part[k] !== 0) continue;
      const t = im.tri[k] * 3, B = cur.B, a = B.T[t], b = B.T[t + 1], c = B.T[t + 2], l0 = im.b0[k], l1 = im.b1[k], l2 = 1 - l0 - l1;
      obs[j].push([v.yaw, v.pitch, l0 * B.U[a * 2] + l1 * B.U[b * 2] + l2 * B.U[c * 2], l0 * B.U[a * 2 + 1] + l1 * B.U[b * 2 + 1] + l2 * B.U[c * 2 + 1]]); } }
  /* each point: its place at each turn (the median of the heads and pitches), and how much that moves with the turn */
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const out = obs.map((o, j) => { const by = YAWS.map(y => { const q = o.filter(r => r[0] === y); return q.length >= 3 ? [+med(q.map(r => r[2])).toFixed(5), +med(q.map(r => r[3])).toFixed(5), q.length] : null; });
    const ok = by.filter(Boolean), spread = ok.length ? Math.max(...ok.map(a => Math.hypot(a[0] - ok[0][0], a[1] - ok[0][1]))) : 1;
    const sd = ok.length ? med(o.map(r => { const a = by[YAWS.indexOf(r[0])]; return a ? Math.hypot(r[2] - a[0], r[3] - a[1]) : 0; })) : 1; return { j, by, spread: +spread.toFixed(4), sd: +sd.toFixed(4), oval: F.OVAL.includes(j) }; });
  fs.writeFileSync(process.argv[5], JSON.stringify({ yaws: YAWS, heads: HEADS, points: out })); console.log(used, 'pictures used');
  const sorted = out.slice(0, 468).sort((a, b) => b.spread - a.spread); console.log('moves most with the turn:', sorted.slice(0, 12).map(p => p.j + (p.oval ? '*' : '') + ':' + p.spread).join(' ')); console.log('steady (median spread)', med(out.slice(0, 468).map(p => p.spread)), 'scatter between heads (median)', med(out.slice(0, 468).map(p => p.sd)));
}
