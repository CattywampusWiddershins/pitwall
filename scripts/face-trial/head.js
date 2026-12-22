/* a game head read for the face mod trial: its draw calls (vertex buffers, triangles) and its colour texture */
const fs = require('fs'), path = require('path'), L = require('./lib.js');
const GAME = process.env.F1_GAME || 'E:/Xbox/F1 25', HEADS = '2025_asset_groups/animation_package/scenes/cinematics/drivers/heads';
const frag = (A, r, i) => L.fragOf(A.b, A.E, r.frags[i]);
function readHead(who, base = GAME) {
  const file = path.join(base, HEADS, who + '.erp'), b = Buffer.from(fs.readFileSync(file)), E = L.readErp(b), A = { b, E, file, who, base };
  const idf = E.res.find(x => x.type === 'GfxMeshRes' && /_rig_head_morph_v1(_malerig)?\.idf\?lod=0&mesh$/.test(x.id)).id.split('?')[0];
  A.idf = idf; A.vb = {};
  A.vbOf = (k) => A.vb[k] ||= (() => { const r = E.res.find(x => x.id === idf + '?lod=all&vb=' + k); const h = frag(A, r, 0); return { r, k, st: h.readUInt32LE(4), d: Buffer.from(frag(A, r, 1)) }; })();
  const ir = E.res.find(x => x.id === idf + '?lod=all&ib=0'), ib = frag(A, ir, 1), i4 = frag(A, ir, 0).readUInt32LE(4) === 4;
  A.calls = [];
  for (let lod = 0; lod < 6; lod++) {
    const r = E.res.find(x => x.id === idf + `?lod=${lod}&mesh`); if (!r) continue;
    const m = frag(A, r, 0), n = m.readUInt32LE(0), txt = m.toString('latin1'), nb = txt.indexOf('&ib=0\0') + 6, list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
    for (let k = 0; k < n; k++) { const u = (i) => m.readUInt32LE(76 + k * 88 + i * 4), s = nb + u(12), name = txt.slice(s, txt.indexOf('\0', s)), vbs = Array.from({ length: u(0) }, (_, i) => list[u(14 + i)]);
      const tri = new Uint32Array(u(4)); for (let i = 0; i < u(4); i++) tri[i] = (i4 ? ib.readUInt32LE((u(3) + i) * 4) : ib.readUInt16LE((u(3) + i) * 2)) + u(5);
      A.calls.push({ lod, name, vbs, tri }); }
  }
  /* a buffer's numbers: positions float3, the others half floats */
  A.pos = (k) => { const B = A.vbOf(k), n = B.d.length / 12, P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = B.d.readFloatLE(i * 4); return P; };
  A.halves = (k, c) => { const B = A.vbOf(k), n = B.d.length / B.st, O = new Float32Array(n * c); for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) O[i * c + j] = L.half2float(B.d.readUInt16LE(i * B.st + j * 2)); return O; };
  return A;
}
/** A texture of the head's archive at full size: { w, h, px RGBA, name, r (the resource), meta (its record), loose (file) }. */
function readTex(A, name) {
  const r = A.E.res.find(x => x.type === 'GfxSurfaceRes' && x.id.endsWith('/' + name + '.tif.image')); if (!r) throw new Error('no texture ' + name);
  const h = frag(A, r, 0), fmt = h.readUInt32LE(8), w0 = h.readUInt32LE(12), h0 = h.readUInt32LE(16), meta = frag(A, r, 2), m0 = 1 + meta[0], n = meta[m0 + 1], loose = meta.toString('latin1', 1, m0);
  const mm = fs.readFileSync(fs.existsSync(path.join(A.base, loose)) ? path.join(A.base, loose) : path.join(GAME, loose)), e = m0 + 6, of = Number(meta.readBigUInt64LE(e + 1)), pk = Number(meta.readBigUInt64LE(e + 9)), sz = Number(meta.readBigUInt64LE(e + 17)), ty = meta[e];
  const W = w0 << n, H = h0 << n, raw = ty === 0 ? mm.subarray(of, of + sz) : L.lz4Block(mm.subarray(of, of + pk), 0, sz)[0];
  if (fmt !== 54 && fmt !== 52) throw new Error('texture ' + name + ' is format ' + fmt);
  return { w: W, h: H, px: L.bc1Decode(raw, W, H), name, r, fmt, levels: n, loose };
}
module.exports = { readHead, readTex, GAME, HEADS };
if (require.main === module) {
  const A = readHead(process.argv[2] || 'male_ls766'); console.log(A.idf, A.calls.filter(c => c.lod === 0).map(c => c.name + ':' + c.vbs[0] + ' ' + c.tri.length / 3).join(', '));
  for (const k of [0, 6, 12, 20, 26, 33]) { const B = A.vbOf(k); console.log('vb', k, 'st', B.st, 'n', B.d.length / B.st); }
  for (const k of [13, 14, 15, 27, 28, 29]) { const B = A.vbOf(k); console.log('vb', k, 'st', B.st); }
  const t0 = Date.now(), T = readTex(A, A.who + '_head_d'); console.log('tex', T.w, T.h, Date.now() - t0, 'ms'); fs.writeFileSync('tex-' + A.who + '.png', L.pngEncode(T.px, T.w, T.h));
}
