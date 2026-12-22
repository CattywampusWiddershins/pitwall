/* The face mod trial's files: the game head's archive with its new vertices, normals and face texture, the texture's loose levels, a SWOFTY addon around them */
const fs = require('fs'), path = require('path'), L = require('./lib.js'), { HEADS, GAME } = require('./head.js');
module.exports = function write({ A, newPos, newNor, bake, TW, TH, T0, outDir, who }, name = 'Face trial') {
  const b = Buffer.from(A.b), E = L.readErp(b), tail = []; let end = b.length;
  const append = (buf) => { const off = end - E.dataOff; tail.push(buf); end += buf.length; return off; };
  const put = (F, data) => { if (data.length !== F.size) throw new Error('size changed'); const p = L.zstdWrite(data); b.writeBigUInt64LE(BigInt(append(p)), F.at); b.writeBigUInt64LE(BigInt(p.length), F.atPacked); b[F.atPacked - 1] = 17; };
  const vbRes = (k) => E.res.find(x => x.id === A.idf + '?lod=all&vb=' + k);
  const want = {};
  for (const [k, P] of Object.entries(newPos)) { const d = Buffer.from(A.vbOf(+k).d); for (let i = 0; i < P.length; i++) d.writeFloatLE(P[i], i * 4); put(vbRes(+k).frags[1], d); want[k] = d; }
  for (const [k, N] of Object.entries(newNor)) { const B = A.vbOf(+k), d = Buffer.from(B.d); for (let i = 0; i < N.length / 4; i++) for (let c = 0; c < 3; c++) d.writeUInt16LE(L.float2half(N[i * 4 + c]), i * B.st + c * 2); put(vbRes(+k).frags[1], d); want[k] = d; }
  /* the face texture: every level from 2048 down to 4 (BC1); the big ones loose, as the record keeps them (LZ4, or the last stored), the rest in the archive */
  const R = E.res.find(x => x.id === T0.r.id), meta = Buffer.from(L.fragOf(b, E, R.frags[2])), m0 = 1 + meta[0], nL = meta[m0 + 1], loose = meta.toString('latin1', 1, m0);
  const levels = []; let cur = Buffer.from(bake), w = TW, h = TH; while (w >= 4 && h >= 4) { levels.push(L.bc1Encode(cur, w, h)); if (w === 4 || h === 4) break; cur = L.halve(cur, w, h); w >>= 1; h >>= 1; }
  const small = Buffer.concat(levels.slice(nL)); if (small.length !== R.frags[1].size) throw new Error('small levels ' + small.length + ' vs ' + R.frags[1].size);
  const blocks = levels.slice(0, nL).map((lv, k) => { const e = m0 + 6 + 26 * k; if (Number(meta.readBigUInt64LE(e + 17)) !== lv.length) throw new Error('level ' + k + ' size'); return meta[e] === 0 ? lv : L.lz4Compress(lv); });
  let o = 0; blocks.forEach((blk, k) => { const e = m0 + 6 + 26 * k; meta.writeBigUInt64LE(BigInt(o), e + 1); meta.writeBigUInt64LE(BigInt(blk.length), e + 9); o += blk.length; });
  put(R.frags[1], small); put(R.frags[2], meta);
  const files = path.join(outDir, 'pack', 'files'), erpRel = HEADS + '/' + who + '.erp';
  fs.rmSync(path.join(outDir, 'pack'), { recursive: true, force: true });
  for (const [rel, data] of [[erpRel, Buffer.concat([b, ...tail])], [loose, Buffer.concat(blocks)]]) { fs.mkdirSync(path.dirname(path.join(files, rel)), { recursive: true }); fs.writeFileSync(path.join(files, rel), data); }
  /* read back as the game will */
  const b2 = fs.readFileSync(path.join(files, erpRel)), E2 = L.readErp(b2);
  for (const [k, d] of Object.entries(want)) { const r = E2.res.find(x => x.id === A.idf + '?lod=all&vb=' + k); if (!L.fragOf(b2, E2, r.frags[1]).equals(d)) throw new Error('vb ' + k + ' read back wrong'); }
  { const r = E2.res.find(x => x.id === T0.r.id), m2 = L.fragOf(b2, E2, r.frags[2]), mm = fs.readFileSync(path.join(files, loose)); if (!m2.equals(meta) || !L.fragOf(b2, E2, r.frags[1]).equals(small)) throw new Error('texture record read back wrong');
    levels.slice(0, nL).forEach((lv, k) => { const e = m0 + 6 + 26 * k, of = Number(m2.readBigUInt64LE(e + 1)), pk = Number(m2.readBigUInt64LE(e + 9)), got = m2[e] === 0 ? mm.subarray(of, of + pk) : L.lz4Block(mm.subarray(of, of + pk), 0, lv.length)[0]; if (!Buffer.from(got).equals(lv)) throw new Error('level ' + k + ' read back wrong'); }); }
  /* every other resource of the archive unchanged */
  let same = 0; for (const r of E.res) { const r2 = E2.res.find(x => x.id === r.id); if (r.frags.every((F, i) => L.fragOf(b2, E2, r2.frags[i]).equals(L.fragOf(A.b, A.E, F)))) same++; }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const manifest = { schema_version: 1, id: `pitwall.face-${slug}`, name: `${name} (Pitwall face, trial)`, version: '0.1.0', author: 'Pitwall', category: 'drivers', kind: ['files'], compat: { game: 'f1_25' },
    description: `A trial: the face of the player head ${who} replaced with a head made from photos. Seen in the podium and parc fermé scenes. Turn this addon off to get the original back.`,
    operations: { files: [erpRel, loose].map(f => ({ source: `files/${f}`, target: f })) } };
  fs.writeFileSync(path.join(outDir, 'pack', 'swofty.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(outDir, 'pack', 'README.txt'), `${name}: a trial face for the player head ${who}, made by Pitwall from a head made from photos.\r\n\r\nInstall it in SWOFTY Launcher, turn it on and press Play. Use a career driver with the face ${who}, then watch a podium or the parc ferme scene.\r\nTurn the addon off to get the original back.\r\n`);
  const zip = path.join(outDir, `${name}.zip`); L.zipFolder(path.join(outDir, 'pack'), zip);
  console.log('written', erpRel, (b2.length / 1e6).toFixed(1) + ' MB;', loose, (fs.statSync(path.join(files, loose)).size / 1e6).toFixed(1) + ' MB; unchanged resources', same, 'of', E.res.length, '; zip', (fs.statSync(zip).size / 1e6).toFixed(1), 'MB');
  return zip;
};
