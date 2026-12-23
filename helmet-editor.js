// The helmet editor's main-process side (dev mode): F1 25's helmet read from the player's own game files, and a design
// written back out as a mod for SWOFTY's Helmet Exchange addon. Nothing from the game ships with Pitwall: the shell,
// its texture layout and the trim are read from the install on this PC and cached in the user folder.
//
// What the game keeps, as far as the editor needs it:
//  - Archives (.erp, "ERPK" v3): a table of resources, each in fragments. A fragment is stored (code 145) or zstd (17).
//  - A design's helmet: 2025_asset_groups/livery_package/unassigned/<design>/<design>_helmet.erp. Its mesh
//    helmet_arai_gp_6_01 (lod 0; positions float3 in vb0, texture coordinates half2 in vb3, 16-bit indices; the
//    painted shell is the first part) and the colour texture's header and small mip levels (<design>_helmet_d.tif.image).
//  - The colour texture itself: livery_package_shared/unassigned/<design>/textures/<design>_helmet_d.tif.mipmaps, BC1
//    at 2048 x 1024, its three biggest levels each one LZ4 block. 256 x 128 down to 8 x 4 sit in the archive (21840 bytes).
//  - The trim (the face seal, the rubber edge): the pixels that are the same in every design the game has.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// The designs a helmet can be put on with a SWOFTY addon: Lewis Hamilton's replicas on the same shell (the Arai GP-6,
// so one texture layout), picked in the game like any helmet. (His 2019, 2020 and 2025 ones are on the Bell HP7.)
const TARGETS = [
  { id: 'replica_hamilton08a', group: 'replica', name: 'Lewis Hamilton’s 2008 replica helmet' },
  { id: 'replica_hamilton14a', group: 'replica', name: 'Lewis Hamilton’s 2014 replica helmet' },
];
// a player design, for the Helmet Exchange addon (it makes a helmet of its own from one)
const HX_DESIGN = { id: 'unassigned_livery17', group: 'unassigned', name: 'player design 17' };
const W = 2048, H = 1024, SMALL = 21840;
const CACHE_V = 3; // (2: the underside and strap masked, and which pixels the shell covers; 3: the fin)
const WW = 2048, WH = 1024; // the fin's own texture

// ---- archives
function readErp(b) {
  let o = 0; const u32 = () => { const v = b.readUInt32LE(o); o += 4; return v; }, u64 = () => { const v = Number(b.readBigUInt64LE(o)); o += 8; return v; }, u16 = () => { const v = b.readUInt16LE(o); o += 2; return v; }, u8 = () => b[o++];
  if (b.toString('ascii', 0, 4) !== 'ERPK') throw new Error('Not a game archive');
  o = 4; const version = u32(); u32(); u32(); const infoOff = u64(); u64(); const dataOff = u64(); u64();
  o = infoOff; const nFiles = u32(); u32(); const res = [];
  for (let k = 0; k < nFiles; k++) {
    const start = o; const len = u32(); const idLen = u16(); const id = b.toString('latin1', o, o + idLen - 1); o += idLen; const type = b.toString('latin1', o, o + 16).replace(/\0.*$/, ''); o += 16; u32(); const nFrag = u8(); const frags = [];
    for (let f = 0; f < nFrag; f++) { o += 4; const at = o; const off = u64(), size = u64(); u32(); let comp = 0, packed = size, atPacked = null; if (version > 2) { comp = u8(); atPacked = o; packed = u64(); } frags.push({ off, size, comp, packed, at, atPacked }); }
    // (the archives some mod tools write count each entry one byte long: there the entry is its parts and a 16-byte hash)
    let end = start + 4 + len; if (k < nFiles - 1 && b.toString('latin1', end + 6, end + 10) !== 'eaid' && b.toString('latin1', o + 22, o + 26) === 'eaid') end = o + 16;
    res.push({ id, type, frags, entry: [start, end - start] }); o = end;
  }
  return { dataOff, res };
}
// zstd: Node's own where it has it (Node 22.15 and later), else fzstd (Electron 33's Node 20 has none). Written as
// stored blocks (no compression, a valid zstd frame any reader takes): the game's small mips are only 21840 bytes.
function zstdRead(buf) { if (zlib.zstdDecompressSync) return zlib.zstdDecompressSync(buf); return Buffer.from(require('./vendor-fzstd').decompress(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))); }
function zstdWrite(data) {
  // frame: magic, a descriptor (single segment, 4-byte content size), the size, then blocks of up to 128 KB (raw)
  const parts = [Buffer.from([0x28, 0xB5, 0x2F, 0xFD, 0xA0]), Buffer.alloc(4)]; parts[1].writeUInt32LE(data.length);
  for (let o = 0; o < data.length || o === 0; o += 131072) { const n = Math.min(131072, data.length - o); const last = o + n >= data.length ? 1 : 0; const h = (n << 3) | last; parts.push(Buffer.from([h & 255, (h >> 8) & 255, (h >> 16) & 255]), data.subarray(o, o + n)); if (!data.length) break; }
  return Buffer.concat(parts);
}
// ---- a zip of a folder (deflated; CRC-32 worked out here, as Node 20 has no zlib.crc32)
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (~c) >>> 0; };
/** Writes a zip of everything in `dir` (paths inside it, with forward slashes) to `file`. */
function zipFolder(dir, file) {
  const files = []; const walk = (d, rel) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), r = rel ? rel + '/' + f : f; if (fs.statSync(p).isDirectory()) walk(p, r); else files.push([p, r]); } }; walk(dir, '');
  const local = [], central = []; let off = 0; const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff, dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  for (const [p, r] of files) {
    const data = fs.readFileSync(p); const comp = zlib.deflateRawSync(data, { level: 6 }); const name = Buffer.from(r, 'utf8'); const crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    local.push(h, name, comp); central.push(c, name); off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  fs.writeFileSync(file + '.tmp', Buffer.concat([...local, cd, end])); fs.renameSync(file + '.tmp', file);
  return files.length;
}
const fragOf = (b, E, f) => { const raw = b.subarray(E.dataOff + f.off, E.dataOff + f.off + f.packed); return f.packed === f.size ? raw : zstdRead(raw); };

// ---- LZ4 (one block per mip level) and BC1
function lz4Block(src, i0, want) {
  const o = Buffer.alloc(want); let i = i0, p = 0;
  while (p < want) {
    const t = src[i++]; if (t === undefined) throw new Error('lz4'); let ll = t >> 4; if (ll === 15) { let b; do { b = src[i++]; ll += b; } while (b === 255); }
    if (p + ll > want) throw new Error('lz4'); src.copy(o, p, i, i + ll); p += ll; i += ll; if (p === want) break;
    const off = src[i] | (src[i + 1] << 8); i += 2; if (!off || off > p) throw new Error('lz4'); let ml = t & 15; if (ml === 15) { let b; do { b = src[i++]; ml += b; } while (b === 255); } ml += 4;
    if (p + ml > want) throw new Error('lz4'); for (let k = 0; k < ml; k++) { o[p] = o[p - off]; p++; }
  }
  return [o, i];
}
/** The top mip level of a BC1 .mipmaps file (2048 x 1024 unless said), or null if it isn't one. */
function topLevel(buf, size = W * H / 2) { try { return lz4Block(buf, 0, size)[0]; } catch { return null; } }
/**
 * An LZ4 block, compressed: greedy matching on 4-byte sequences (a hash table of where each was last seen), with the
 * format's rules kept (the last 5 bytes are literals; no match starts in the last 12). Textures with flat colours
 * shrink a lot; anything LZ4 reads, the game reads.
 */
function lz4Compress(src) {
  const n = src.length; if (n < 13) return lz4Literal(src);
  const out = Buffer.alloc(n + Math.ceil(n / 255) + 32); let op = 0; const HB = 16, table = new Int32Array(1 << HB).fill(-1);
  const hash = (i) => ((Math.imul(src.readUInt32LE(i), 2654435761) >>> 0) >>> (32 - HB));
  const len = (v) => { while (v >= 255) { out[op++] = 255; v -= 255; } out[op++] = v; };
  let anchor = 0, i = 0; const limit = n - 12;
  while (i < limit) {
    const h = hash(i); const ref = table[h]; table[h] = i;
    if (ref < 0 || i - ref > 65535 || src.readUInt32LE(ref) !== src.readUInt32LE(i)) { i++; continue; }
    let m = 4; const maxM = n - 5 - i; while (m < maxM && src[ref + m] === src[i + m]) m++;
    const lit = i - anchor; const tok = op++; out[tok] = (Math.min(lit, 15) << 4) | Math.min(m - 4, 15); if (lit >= 15) len(lit - 15);
    src.copy(out, op, anchor, i); op += lit; out[op++] = (i - ref) & 255; out[op++] = (i - ref) >> 8; if (m - 4 >= 15) len(m - 4 - 15);
    for (let k = i + 1; k < i + m && k < limit; k += 2) table[hash(k)] = k; // (a few of the matched spots, for later matches)
    i += m; anchor = i;
  }
  const lit = n - anchor; out[op++] = Math.min(lit, 15) << 4; if (lit >= 15) len(lit - 15); src.copy(out, op, anchor, n); op += lit;
  return out.subarray(0, op);
}
// an LZ4 block that's all literals: valid for any LZ4 reader
function lz4Literal(data) { const n = data.length; const ext = []; if (n >= 15) { let r = n - 15; while (r >= 255) { ext.push(255); r -= 255; } ext.push(r); } return Buffer.concat([Buffer.from([Math.min(n, 15) << 4]), Buffer.from(ext), data]); }
const c565 = (v) => [((v >> 11) & 31) * 255 / 31 | 0, ((v >> 5) & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0];
function bc1Decode(src, w, h) {
  const o = Buffer.alloc(w * h * 4); let p = 0;
  for (let by = 0; by < h / 4; by++) for (let bx = 0; bx < w / 4; bx++) {
    const a = src.readUInt16LE(p), b = src.readUInt16LE(p + 2), bits = src.readUInt32LE(p + 4); p += 8; const A = c565(a), B = c565(b);
    const C = a > b ? [A, B, A.map((x, i) => (2 * x + B[i]) / 3 | 0), A.map((x, i) => (x + 2 * B[i]) / 3 | 0)] : [A, B, A.map((x, i) => (x + B[i]) / 2 | 0), [0, 0, 0]];
    for (let k = 0; k < 16; k++) { const col = C[(bits >> (2 * k)) & 3]; const q = ((by * 4 + (k >> 2)) * w + bx * 4 + (k & 3)) * 4; o[q] = col[0]; o[q + 1] = col[1]; o[q + 2] = col[2]; o[q + 3] = 255; }
  }
  return o;
}
const to565 = (r, g, b) => ((Math.round(r * 31 / 255) & 31) << 11) | ((Math.round(g * 63 / 255) & 63) << 5) | (Math.round(b * 31 / 255) & 31);
/** BC1, each 4 x 4 block's end colours along its main colour axis (good for flat colours and hard edges). */
// a block's palette (4 colours when c0 > c1; else 3, the 4th being black, which is never picked) and each pixel's nearest
function bc1Pick(blk, c0, c1) {
  const A = c565(c0), B = c565(c1); const four = c0 > c1;
  const P = four ? [A, B, A.map((v, i) => (2 * v + B[i]) / 3), A.map((v, i) => (v + 2 * B[i]) / 3)] : [A, B, A.map((v, i) => (v + B[i]) / 2)];
  let bits = 0, err = 0; const sel = new Uint8Array(16);
  for (let k = 0; k < 16; k++) { let bj = 0, bd = 1e12; for (let j = 0; j < P.length; j++) { const d = (blk[k * 3] - P[j][0]) ** 2 + (blk[k * 3 + 1] - P[j][1]) ** 2 + (blk[k * 3 + 2] - P[j][2]) ** 2; if (d < bd) { bd = d; bj = j; } } bits |= bj << (2 * k); err += bd; sel[k] = bj; }
  if (c0 === c1) { bits = 0; err = 0; for (let k = 0; k < 16; k++) err += (blk[k * 3] - A[0]) ** 2 + (blk[k * 3 + 1] - A[1]) ** 2 + (blk[k * 3 + 2] - A[2]) ** 2; }
  return { c0, c1, bits, err, sel };
}
// the two end colours that best make the pixels from their palette places (least squares), or null if they can't be told apart
function bc1Fit(blk, sel, four) {
  const Wt = four ? [[1, 0], [0, 1], [2 / 3, 1 / 3], [1 / 3, 2 / 3]] : [[1, 0], [0, 1], [0.5, 0.5]];
  let aa = 0, ab = 0, bb = 0; const ax = [0, 0, 0], bx = [0, 0, 0];
  for (let k = 0; k < 16; k++) { const [a, b] = Wt[sel[k]]; aa += a * a; ab += a * b; bb += b * b; for (let c = 0; c < 3; c++) { ax[c] += a * blk[k * 3 + c]; bx[c] += b * blk[k * 3 + c]; } }
  const det = aa * bb - ab * ab; if (Math.abs(det) < 1e-6) return null; const cl = (v) => Math.max(0, Math.min(255, v));
  return [[0, 1, 2].map(c => cl((bb * ax[c] - ab * bx[c]) / det)), [0, 1, 2].map(c => cl((aa * bx[c] - ab * ax[c]) / det))];
}
function bc1Encode(px, w, h) {
  const bw = Math.max(1, w / 4), bh = Math.max(1, h / 4); const out = Buffer.alloc(bw * bh * 8); let o = 0; const blk = new Float32Array(48);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let mr = 0, mg = 0, mb = 0;
    for (let k = 0; k < 16; k++) { const x = Math.min(w - 1, bx * 4 + (k & 3)), y = Math.min(h - 1, by * 4 + (k >> 2)), q = (y * w + x) * 4; blk[k * 3] = px[q]; blk[k * 3 + 1] = px[q + 1]; blk[k * 3 + 2] = px[q + 2]; mr += px[q]; mg += px[q + 1]; mb += px[q + 2]; }
    mr /= 16; mg /= 16; mb /= 16;
    let cxx = 0, cxy = 0, cxz = 0, cyy = 0, cyz = 0, czz = 0;
    for (let k = 0; k < 16; k++) { const r = blk[k * 3] - mr, g = blk[k * 3 + 1] - mg, b = blk[k * 3 + 2] - mb; cxx += r * r; cxy += r * g; cxz += r * b; cyy += g * g; cyz += g * b; czz += b * b; }
    let ax = [0.577, 0.577, 0.577];
    for (let it = 0; it < 6; it++) { const nx = cxx * ax[0] + cxy * ax[1] + cxz * ax[2], ny = cxy * ax[0] + cyy * ax[1] + cyz * ax[2], nz = cxz * ax[0] + cyz * ax[1] + czz * ax[2]; const L = Math.hypot(nx, ny, nz); if (L < 1e-6) break; ax = [nx / L, ny / L, nz / L]; }
    let lo = 1e9, hi = -1e9; for (let k = 0; k < 16; k++) { const t = (blk[k * 3] - mr) * ax[0] + (blk[k * 3 + 1] - mg) * ax[1] + (blk[k * 3 + 2] - mb) * ax[2]; if (t < lo) lo = t; if (t > hi) hi = t; }
    const cl = (v) => Math.max(0, Math.min(255, v));
    const e0 = [cl(mr + ax[0] * hi), cl(mg + ax[1] * hi), cl(mb + ax[2] * hi)], e1 = [cl(mr + ax[0] * lo), cl(mg + ax[1] * lo), cl(mb + ax[2] * lo)];
    // the end colours from the main axis, then twice refitted to the pixels (least squares on the chosen palette
    // places); both the 4-colour and the 3-colour palette tried, the closer kept
    let best = null;
    for (const three of [false, true]) {
      let a = e0, b = e1;
      for (let it = 0; it < 3; it++) {
        let c0 = to565(a[0], a[1], a[2]), c1 = to565(b[0], b[1], b[2]);
        if (three ? c0 > c1 : c0 < c1) [c0, c1] = [c1, c0];
        const r = bc1Pick(blk, c0, c1); if (!best || r.err < best.err) best = r;
        if (r.err === 0 || c0 === c1 || it === 2) break;
        const fit = bc1Fit(blk, r.sel, c0 > c1); if (!fit) break; [a, b] = fit;
      }
    }
    // then each end colour's red, green and blue nudged a step either way, kept when it gets closer (the 16-bit colours'
    // rounding is most of what's left)
    if (best.err > 0 && best.c0 !== best.c1) {
      const sh = [[11, 31], [5, 63], [0, 31]];
      for (let pass = 0, better = true; pass < 2 && better; pass++) { better = false;
        for (const e of [0, 1]) for (const [s, mx] of sh) for (const dv of [-1, 1]) {
          const c = e ? best.c1 : best.c0; const v = ((c >> s) & mx) + dv; if (v < 0 || v > mx) continue; const nc = (c & ~(mx << s)) | (v << s);
          const c0 = e ? best.c0 : nc, c1 = e ? nc : best.c1; if (c0 === c1 || (c0 > c1) !== (best.c0 > best.c1)) continue;
          const r = bc1Pick(blk, c0, c1); if (r.err < best.err) { best = r; better = true; } } }
    }
    out.writeUInt16LE(best.c0, o); out.writeUInt16LE(best.c1, o + 2); out.writeUInt32LE(best.bits >>> 0, o + 4); o += 8;
  }
  return out;
}
const halve = (px, w, h) => { const w2 = w >> 1, h2 = h >> 1, o = Buffer.alloc(w2 * h2 * 4); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) { const q = (a, b) => px[((y * 2 + b) * w + x * 2 + a) * 4 + c]; o[(y * w2 + x) * 4 + c] = (q(0, 0) + q(1, 0) + q(0, 1) + q(1, 1) + 2) >> 2; } return o; };
const half2float = (h) => { const s = h >> 15, e = (h >> 10) & 31, f = h & 1023; return (s ? -1 : 1) * (e === 0 ? f / 1024 * 2 ** -14 : (1 + f / 1024) * 2 ** (e - 15)); };

// ---- car numbers: each team's numbers as the game draws them (teams/<team>/textures/<team>_driver_<n>.tif.mipmaps,
// 1 to 99). A picture is BC3 or BC1 with the driver's name and one to three copies of the number. Its size: the
// .tif.image header in the team's archive has the biggest level kept there (width and height at 12 and 16), doubled
// for each level in the .mipmaps file (the count after the file name in the mip table); the top level is one LZ4
// block at the start of the file. The number is the tallest band of rows; of its copies (groups of columns), the
// lightest is taken.
function bc3Decode(d, w, h) {
  const o = Buffer.alloc(w * h * 4); let p = 0;
  for (let by = 0; by < h / 4; by++) for (let bx = 0; bx < w / 4; bx++) {
    const a0 = d[p], a1 = d[p + 1]; const A = [a0, a1];
    if (a0 > a1) for (let i = 1; i < 7; i++) A.push(((7 - i) * a0 + i * a1) / 7 | 0); else { for (let i = 1; i < 5; i++) A.push(((5 - i) * a0 + i * a1) / 5 | 0); A.push(0, 255); }
    const lo = d.readUInt32LE(p + 2), hi = d.readUInt16LE(p + 6); const ai = (k) => k < 10 ? (lo >>> (3 * k)) & 7 : k === 10 ? ((lo >>> 30) | ((hi & 1) << 2)) & 7 : (hi >>> (3 * k - 32)) & 7;
    const ca = d.readUInt16LE(p + 8), cb = d.readUInt16LE(p + 10), bits = d.readUInt32LE(p + 12); const CA = c565(ca), CB = c565(cb);
    const C = [CA, CB, CA.map((x, i) => (2 * x + CB[i]) / 3 | 0), CA.map((x, i) => (x + 2 * CB[i]) / 3 | 0)]; p += 16;
    for (let k = 0; k < 16; k++) { const q = ((by * 4 + (k >> 2)) * w + bx * 4 + (k & 3)) * 4; const c = C[(bits >>> (2 * k)) & 3]; o[q] = c[0]; o[q + 1] = c[1]; o[q + 2] = c[2]; o[q + 3] = A[ai(k)]; }
  }
  return o;
}
/** BC1 with its one-bit transparency (colour 3 of a 3-colour block is clear). */
function bc1Alpha(d, w, h) {
  const o = Buffer.alloc(w * h * 4); let p = 0;
  for (let by = 0; by < h / 4; by++) for (let bx = 0; bx < w / 4; bx++) {
    const a = d.readUInt16LE(p), b = d.readUInt16LE(p + 2), bits = d.readUInt32LE(p + 4); p += 8; const A = c565(a), B = c565(b);
    const C = a > b ? [A, B, A.map((x, i) => (2 * x + B[i]) / 3 | 0), A.map((x, i) => (x + 2 * B[i]) / 3 | 0)] : [A, B, A.map((x, i) => (x + B[i]) / 2 | 0), null];
    for (let k = 0; k < 16; k++) { const col = C[(bits >>> (2 * k)) & 3]; const q = ((by * 4 + (k >> 2)) * w + bx * 4 + (k & 3)) * 4; if (col) { o[q] = col[0]; o[q + 1] = col[1]; o[q + 2] = col[2]; o[q + 3] = 255; } }
  }
  return o;
}
function pngEncode(rgba, w, h) {
  const chunk = (t, dt) => { const l = Buffer.alloc(4); l.writeUInt32BE(dt.length); const td = Buffer.concat([Buffer.from(t), dt]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function numberCrop(o, w, h) {
  const op = (x, y) => o[(y * w + x) * 4 + 3] > 40; const rowOn = (y) => { for (let x = 0; x < w; x++) if (op(x, y)) return true; return false; };
  const runs = []; let st = -1, gap = 0;
  for (let y = 0; y <= h; y++) { const on = y < h && rowOn(y); if (on) { if (st < 0) st = y; gap = 0; } else if (st >= 0 && (++gap > 3 || y === h)) { runs.push([st, y - gap]); st = -1; gap = 0; } }
  if (!runs.length) return null;
  const [top, bot] = runs.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
  const colOn = (x) => { for (let y = top; y <= bot; y++) if (op(x, y)) return true; return false; };
  const need = Math.max(8, (bot - top) * 0.25); const groups = []; let g0 = -1, last = -1;
  for (let x = 0; x <= w; x++) { const on = x < w && colOn(x); if (on) { if (g0 < 0) g0 = x; last = x; } else if (g0 >= 0 && (x - last > need || x === w)) { groups.push([g0, last]); g0 = -1; } }
  const light = ([a, b]) => { let s = 0, n = 0; for (let y = top; y <= bot; y += 2) for (let x = a; x <= b; x += 2) { const q = (y * w + x) * 4; if (o[q + 3] > 200) { s += o[q] + o[q + 1] + o[q + 2]; n++; } } return n ? s / n : 0; };
  const [x0, x1] = groups.reduce((m, g) => light(g) > light(m) + 30 ? g : m, groups[0]);
  const cw = x1 - x0 + 1, ch = bot - top + 1; const c = Buffer.alloc(cw * ch * 4);
  for (let r = 0; r < ch; r++) o.copy(c, r * cw * 4, ((top + r) * w + x0) * 4, ((top + r) * w + x1 + 1) * 4);
  return { rgba: c, w: cw, h: ch };
}
// Pitwall's teams by the game's folder names (some still the old team's)
const NUM_TEAMS = { redbull: 'redbull', mclaren: 'mclaren', ferrari: 'ferrari', mercedes: 'mercedes', williams: 'williams', haas: 'haas', alpine: 'lotus', aston: 'force_india', rb: 'toro_rosso', sauber: 'sauber', audi: 'sauber', cadillac: 'gm_cadillac', apxgp: 'zenith', konnersport: 'konnersport' };
// the two teams from the game's stories (APXGP is "zenith" in its files) have their cars in a package of their own, 2025 only
const STORY_TEAMS = new Set(['zenith', 'konnersport']);

module.exports = function createHelmetEditor({ dataDir }) {
  const root = () => path.join(dataDir(), 'editor');
  const cacheDir = () => path.join(root(), 'cache');
  const settingsFile = () => path.join(root(), 'settings.json');
  const readSettings = () => { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } };
  const saveSettings = (s) => { fs.mkdirSync(root(), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2)); };
  const target = () => TARGETS.find(t => t.id === readSettings().target) || TARGETS[0];
  const erpPath = (g, t) => path.join(g, '2025_asset_groups', 'livery_package', t.group, t.id, `${t.id}_helmet.erp`);
  const texDir = (g, t) => path.join(g, 'livery_package_shared', t.group, t.id, 'textures');
  const isGame = (dir) => { try { return !!dir && TARGETS.every(t => fs.existsSync(erpPath(dir, t)) && fs.existsSync(texDir(dir, t))); } catch { return false; } };
  /** The F1 25 install: the one picked, else the usual places on each drive (Xbox app, Steam, EA app). */
  function findGame() {
    const s = readSettings(); if (isGame(s.game)) return s.game;
    const tails = ['Xbox\\F1 25', 'XboxGames\\F1 25\\Content', 'XboxGames\\F1® 25\\Content', 'Program Files (x86)\\Steam\\steamapps\\common\\F1 25', 'Program Files\\Steam\\steamapps\\common\\F1 25', 'SteamLibrary\\steamapps\\common\\F1 25', 'Steam\\steamapps\\common\\F1 25', 'Program Files\\EA Games\\F1 25', 'EA Games\\F1 25'];
    for (const d of 'CDEFGHIJ') for (const t of tails) { const p = `${d}:\\${t}`; if (isGame(p)) { saveSettings({ ...s, game: p }); return p; } }
    return null;
  }
  function setGame(dir) { if (!isGame(dir)) return { ok: false, error: 'That folder doesn’t look like F1 25 (it needs livery_package_shared and 2025_asset_groups).' }; saveSettings({ ...readSettings(), game: dir }); return { ok: true, game: dir }; }
  function setTarget(id) { if (!TARGETS.some(t => t.id === id)) return { ok: false }; saveSettings({ ...readSettings(), target: id }); return { ok: true }; }

  /** Builds the cache from the game for a design: the shell's mesh, its own texture (for the parts inside the helmet) and the trim. */
  function buildCache(game, t) {
    const b = fs.readFileSync(erpPath(game, t)); const E = readErp(b);
    const get = (key) => { const r = E.res.find(x => x.id.includes(key)); if (!r) throw new Error('Missing ' + key); return fragOf(b, E, r.frags[1]); };
    const ib = get('gp_6_01.idf?lod=all&ib=0'), vb0 = get('gp_6_01.idf?lod=all&vb=0'), vb3 = get('gp_6_01.idf?lod=all&vb=3');
    const mesh = E.res.find(x => x.id.includes('gp_6_01.idf?lod=0&mesh')); const m = fragOf(b, E, mesh.frags[0]);
    const n = vb0.length / 12; const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pos[i * 3] = vb0.readFloatLE(i * 12); pos[i * 3 + 1] = vb0.readFloatLE(i * 12 + 4); pos[i * 3 + 2] = vb0.readFloatLE(i * 12 + 8); uv[i * 2] = half2float(vb3.readUInt16LE(i * 4)); uv[i * 2 + 1] = half2float(vb3.readUInt16LE(i * 4 + 2)); }
    // the shell is the first draw call: the first (start 0, count) pair in the mesh record that's a big run of
    // triangles; the Arai GP-6 is known to have 45156 indices there
    let count = 45156; { const idx = new Uint16Array(ib.buffer, ib.byteOffset, ib.length / 2); for (let o = 0; o + 8 <= m.length; o += 4) { const s = m.readUInt32LE(o), c = m.readUInt32LE(o + 4); if (s === 0 && c > 30000 && c < idx.length && c % 3 === 0) { count = c; break; } } }
    const idx = new Uint16Array(count); for (let i = 0; i < count; i++) idx[i] = ib.readUInt16LE(i * 2);
    const top = topLevel(fs.readFileSync(path.join(texDir(game, t), `${t.id}_helmet_d.tif.mipmaps`))); if (!top) throw new Error('The helmet texture isn’t in the expected format');
    const base = bc1Decode(top, W, H);
    // the trim: pixels that hardly change across the game's designs
    const shared = path.join(game, 'livery_package_shared'); const imgs = [];
    for (const g of fs.readdirSync(shared)) { let dirs = []; try { dirs = fs.readdirSync(path.join(shared, g)); } catch { continue; }
      for (const d of dirs) { const f = path.join(shared, g, d, 'textures', `${d}_helmet_d.tif.mipmaps`); if (!fs.existsSync(f)) continue; const tl = topLevel(fs.readFileSync(f)); if (tl) imgs.push(bc1Decode(tl, W, H)); if (imgs.length >= 14) break; }
      if (imgs.length >= 14) break; }
    const trim = Buffer.alloc(W * H); const trimCol = Buffer.alloc(W * H * 4);
    for (let p = 0; p < W * H; p++) { let spread = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const im of imgs) { const v = im[p * 4 + c]; if (v < lo) lo = v; if (v > hi) hi = v; } spread = Math.max(spread, hi - lo); }
      if (imgs.length >= 4 && spread < 40) { trim[p] = 255; for (let c = 0; c < 3; c++) { let s = 0; for (const im of imgs) s += im[p * 4 + c]; trimCol[p * 4 + c] = s / imgs.length; } trimCol[p * 4 + 3] = 255; } }
    for (let p = 0; p < W * H; p++) if (trim[p]) trimCol.copy(base, p * 4, p * 4, p * 4 + 3);
    // the underside (inside the bottom opening) and the strap: in the layout, everything below the bottom rubber edge.
    // They keep the design's own colours, like the trim. (Per column: the band's last trim row, below 70% down.)
    // (the band is the first run of at least 8 trim rows: the face seal's bottom and small marks above it are shorter)
    for (let x = 0; x < W; x++) {
      let y = Math.floor(H * 0.72), found = -1;
      while (y < H) { if (trim[y * W + x]) { let e = y; while (e < H && trim[e * W + x]) e++; if (e - y >= 8) { found = e; break; } y = e; } else y++; }
      if (found < 0) continue; for (y = found; y < H; y++) trim[y * W + x] = 255;
    }
    // which pixels the shell's pieces cover (the rest gets the pieces' own colours spread into it on export, so the
    // game's filtering doesn't bring the edge colour in along the seams)
    const cov = Buffer.alloc(W * H);
    for (let k = 0; k < idx.length; k += 3) {
      const tx = [0, 1, 2].map(j => uv[idx[k + j] * 2] * W), ty = [0, 1, 2].map(j => uv[idx[k + j] * 2 + 1] * H);
      const x0 = Math.max(0, Math.floor(Math.min(...tx))), x1 = Math.min(W - 1, Math.ceil(Math.max(...tx))), y0 = Math.max(0, Math.floor(Math.min(...ty))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ty)));
      const den = (ty[1] - ty[2]) * (tx[0] - tx[2]) + (tx[2] - tx[1]) * (ty[0] - ty[2]); if (Math.abs(den) < 1e-9) continue;
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) { const sx = px + 0.5, sy = py + 0.5;
        const a = ((ty[1] - ty[2]) * (sx - tx[2]) + (tx[2] - tx[1]) * (sy - ty[2])) / den, bb = ((ty[2] - ty[0]) * (sx - tx[2]) + (tx[0] - tx[2]) * (sy - ty[2])) / den;
        if (a >= -0.02 && bb >= -0.02 && 1 - a - bb >= -0.02) cov[py * W + px] = 1; }
    }
    const dir = cacheDir(); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'cov.bin'), cov);
    fs.writeFileSync(path.join(dir, 'pos.bin'), Buffer.from(pos.buffer)); fs.writeFileSync(path.join(dir, 'uv.bin'), Buffer.from(uv.buffer)); fs.writeFileSync(path.join(dir, 'idx.bin'), Buffer.from(idx.buffer));
    fs.writeFileSync(path.join(dir, 'base.bin'), base); fs.writeFileSync(path.join(dir, 'trim.bin'), trim);
    // the fin on the back: a draw call ("wing") of the design's attachments, in the shell's space, with a 2048 x 1024
    // texture of its own (its full-size levels in a loose file, read in order: no record)
    for (const f of ['wpos.bin', 'wuv.bin', 'widx.bin']) fs.rmSync(path.join(dir, f), { force: true });
    try {
      const key = `${t.id}_helmet_attachments.idf`; const am = E.res.find(x => x.id.includes(key + '?lod=0&mesh'));
      if (am) {
        const m2 = fragOf(b, E, am.frags[0]); const n2 = m2.readUInt32LE(0); const txt = m2.toString('latin1'); const ia = txt.indexOf('&ib=0\0'); const names = ia < 0 ? [] : txt.slice(ia + 6).split('\0').slice(0, n2);
        const k = names.indexOf('wing');
        if (k >= 0) {
          const o = 76 + k * 88; const start = m2.readUInt32LE(o + 12), cnt = m2.readUInt32LE(o + 16), bse = m2.readUInt32LE(o + 20);
          const aib = get(key + '?lod=all&ib=0'), avb0 = get(key + '?lod=all&vb=0'), avb3 = get(key + '?lod=all&vb=3');
          const map = new Map(); const wp = [], wu = [], wi = [];
          for (let i = 0; i < cnt; i++) { const v = aib.readUInt16LE((start + i) * 2) + bse; let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); wp.push(avb0.readFloatLE(v * 12), avb0.readFloatLE(v * 12 + 4), avb0.readFloatLE(v * 12 + 8)); wu.push(half2float(avb3.readUInt16LE(v * 4)), half2float(avb3.readUInt16LE(v * 4 + 2))); } wi.push(j); }
          fs.writeFileSync(path.join(dir, 'wpos.bin'), Buffer.from(new Float32Array(wp).buffer)); fs.writeFileSync(path.join(dir, 'wuv.bin'), Buffer.from(new Float32Array(wu).buffer)); fs.writeFileSync(path.join(dir, 'widx.bin'), Buffer.from(new Uint16Array(wi).buffer));
        }
      }
    } catch { } // (no fin: the shell alone)
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ v: CACHE_V, game, design: t.id, designs: imgs.length, at: new Date().toISOString() }));
  }
  /** The helmet for the editor: { ok, game, target, targets, pos, uv, idx, base (RGBA 2048 x 1024), trim (a byte a pixel) } or { ok: false, error, needGame }. */
  function load() {
    const game = findGame(); if (!game) return { ok: false, needGame: true, error: 'F1 25 wasn’t found. Pick its folder (the one with F1_25.exe).' };
    const t = target(); let meta = null; try { meta = JSON.parse(fs.readFileSync(path.join(cacheDir(), 'meta.json'), 'utf8')); } catch { }
    try { if (!meta || meta.v !== CACHE_V || meta.game !== game || meta.design !== t.id) buildCache(game, t); } catch (e) { return { ok: false, error: 'Couldn’t read the helmet from F1 25: ' + e.message }; }
    const r = (f) => fs.readFileSync(path.join(cacheDir(), f));
    const opt = (f) => { try { return r(f); } catch { return null; } }; const wpos = opt('wpos.bin');
    return { ok: true, game, target: t.id, targets: TARGETS.map(x => ({ id: x.id, name: x.name })), pos: r('pos.bin'), uv: r('uv.bin'), idx: r('idx.bin'), base: r('base.bin'), trim: r('trim.bin'), w: W, h: H,
      wing: wpos ? { pos: wpos, uv: opt('wuv.bin'), idx: opt('widx.bin'), w: WW, h: WH } : null };
  }
  /*
    A design's textures written for the game: the files go under `out` at their game paths, the design's archive (its
    records) beside them.
     - The colours of the shell (helmet_d) and of the fin on the back (helmet_wing_d): each a loose file of full-size
       levels plus small levels in the archive, and a record in the archive saying where the loose file's blocks are
       (its path, the number of levels, then per level from byte 6, 26 bytes each: compression (3: LZ4), offset, packed
       size, size). Without the new offsets the game can't read the file and shows the small levels only (blurry).
       The game's are 2048 x 1024 (three loose levels); a 4096 x 2048 shell has a fourth in front (the header only
       describes the small levels, so the full size follows from how many loose levels the record lists).
     - The shine maps (helmet_s, helmet_wing_s): some designs keep part of their artwork there (the 2014 replica's
       stripes and its big front panel, in the gloss), which showed through any design. Their records are pointed at
       the plain template helmet's (charname_helmet_s and _wing_s, in the same archive), whose files the game has.
  */
  function writeTexture(game, t, levels, out, wingLevels = null) {
    const erpRel = path.join('2025_asset_groups', 'livery_package', t.group, t.id, `${t.id}_helmet.erp`); const texDirRel = path.join('livery_package_shared', t.group, t.id, 'textures');
    const b = Buffer.from(fs.readFileSync(erpPath(game, t))); const E = readErp(b); const tail = []; let end = b.length;
    const append = (buf) => { const off = end - E.dataOff; tail.push(buf); end += buf.length; return off; };
    const resOf = (name) => E.res.find(x => x.id.endsWith(`/${name}.tif.image`));
    const written = []; const files = [];
    // a colour texture through its record
    const colour = (name, lv) => {
      const R = resOf(name); if (!R || R.frags.length < 3) return false;
      const nLoose = lv.length - 6; const small = Buffer.concat(lv.slice(nLoose)); if (small.length !== R.frags[1].size) throw new Error('Unexpected mip sizes.');
      const orig = Buffer.from(fragOf(b, E, R.frags[2])); const m0 = 1 + orig[0]; const n0 = orig[m0 + 1]; if (n0 < 1 || nLoose < n0) throw new Error('The texture’s mip record isn’t laid out as expected.');
      for (let k = 0; k < n0; k++) { const e = m0 + 6 + 26 * k; if (Number(orig.readBigUInt64LE(e + 17)) !== lv[nLoose - n0 + k].length) throw new Error('The texture’s mip record isn’t laid out as expected.'); }
      const types = [...Array(nLoose)].map((_, k) => k < nLoose - n0 ? 3 : orig[m0 + 6 + 26 * (k - (nLoose - n0))]); // (each level kept as the game keeps it: 3 LZ4, 0 stored)
      const blocks = lv.slice(0, nLoose).map((x, k) => types[k] === 0 ? x : lz4Compress(x));
      const entries = Buffer.alloc(26 * nLoose); let off = 0;
      blocks.forEach((blk, k) => { const e = 26 * k; entries[e] = types[k]; entries.writeBigUInt64LE(BigInt(off), e + 1); entries.writeBigUInt64LE(BigInt(blk.length), e + 9); entries.writeBigUInt64LE(BigInt(lv[k].length), e + 17); off += blk.length; });
      const head = Buffer.from(orig.subarray(0, m0 + 6)); head[m0 + 1] = nLoose; const meta = Buffer.concat([head, entries, orig.subarray(m0 + 6 + 26 * n0)]);
      const F = R.frags[1], FM = R.frags[2]; const packed = zstdWrite(small), packedMeta = zstdWrite(meta);
      b.writeBigUInt64LE(BigInt(append(packed)), F.at); b.writeBigUInt64LE(BigInt(packed.length), F.atPacked); b[F.atPacked - 1] = 17;
      b.writeBigUInt64LE(BigInt(append(packedMeta)), FM.at); b.writeBigUInt64LE(BigInt(meta.length), FM.at + 8); b.writeBigUInt64LE(BigInt(packedMeta.length), FM.atPacked); b[FM.atPacked - 1] = 17;
      const rel = path.join(texDirRel, `${name}.tif.mipmaps`); fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true }); fs.writeFileSync(path.join(out, rel), Buffer.concat(blocks));
      written.push({ name, lv, nLoose, types, small, meta, rel }); files.push(rel); return true;
    };
    // a resource's fragments taken from another in the same archive (as stored: compression and all)
    const borrow = (dstName, srcName) => {
      const Rd = resOf(dstName), Rs = resOf(srcName); if (!Rd || !Rs || Rd.frags.length !== Rs.frags.length) return false;
      Rd.frags.forEach((Fd, i) => { const Fs = Rs.frags[i]; const raw = Buffer.from(b.subarray(E.dataOff + Fs.off, E.dataOff + Fs.off + Fs.packed));
        b.writeBigUInt64LE(BigInt(append(raw)), Fd.at); b.writeBigUInt64LE(BigInt(Fs.size), Fd.at + 8); if (Fd.atPacked != null) { b.writeBigUInt64LE(BigInt(Fs.packed), Fd.atPacked); b[Fd.atPacked - 1] = b[Fs.atPacked - 1]; } });
      return true;
    };
    if (!colour(`${t.id}_helmet_d`, levels)) throw new Error('The game’s helmet archive isn’t laid out as expected.');
    if (wingLevels) colour(`${t.id}_helmet_wing_d`, wingLevels);
    borrow(`${t.id}_helmet_s`, 'charname_helmet_s'); borrow(`${t.id}_helmet_wing_s`, 'charname_helmet_wing_s');
    fs.mkdirSync(path.dirname(path.join(out, erpRel)), { recursive: true }); fs.writeFileSync(path.join(out, erpRel), Buffer.concat([b, ...tail]));
    // read back as the game will: each texture's small levels, its record, and every loose block where the record says
    const b2 = fs.readFileSync(path.join(out, erpRel)); const E2 = readErp(b2);
    for (const w of written) {
      const R2 = E2.res.find(x => x.id.endsWith(`/${w.name}.tif.image`)); const meta2 = fragOf(b2, E2, R2.frags[2]); const m0 = 1 + meta2[0]; const mm = fs.readFileSync(path.join(out, w.rel));
      const ok = fragOf(b2, E2, R2.frags[1]).equals(w.small) && meta2.equals(w.meta) && w.lv.slice(0, w.nLoose).every((x, k) => { const e = m0 + 6 + 26 * k; const o = Number(meta2.readBigUInt64LE(e + 1)), n = Number(meta2.readBigUInt64LE(e + 9)); try { return (w.types[k] === 0 ? mm.subarray(o, o + n) : lz4Block(mm.subarray(o, o + n), 0, x.length)[0]).equals(x); } catch { return false; } });
      if (!ok) throw new Error('The written files didn’t read back correctly.');
    }
    for (const [d, s] of [[`${t.id}_helmet_s`, 'charname_helmet_s'], [`${t.id}_helmet_wing_s`, 'charname_helmet_wing_s']]) { const Rd = E2.res.find(x => x.id.endsWith(`/${d}.tif.image`)), Rs = E2.res.find(x => x.id.endsWith(`/${s}.tif.image`)); if (Rd && Rs && !Rd.frags.every((F, i) => fragOf(b2, E2, F).equals(fragOf(b2, E2, Rs.frags[i])))) throw new Error('The written files didn’t read back correctly.'); }
    return [files[0], erpRel, ...files.slice(1)].map(p => p.split(path.sep).join('/'));
  }
  /**
   * A finished texture (RGBA, 4096 x 2048 or 2048 x 1024, rows top to bottom) as a zip named after the helmet, at 4K
   * (4096 x 2048) or 2K (the game's own size; a 4K one is halved):
   *  - 'addon': a SWOFTY addon that puts it on the chosen design (a Lewis Hamilton replica), picked in the game as that helmet;
   *  - 'hx': a player design for the Helmet Exchange addon (its own helmet, where its Helmets tab works in the game build).
   */
  function exportMod(rgba, name, kind = 'addon', res = '4k', wingRgba = null) {
    const game = findGame(); if (!game) return { ok: false, error: 'F1 25 wasn’t found.' };
    let px = Buffer.from(rgba.buffer ? Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength) : rgba); let TW, TH;
    if (px.length === W * H * 16) { TW = W * 2; TH = H * 2; if (res === '2k') { px = halve(px, TW, TH); TW = W; TH = H; } }
    else if (px.length === W * H * 4) { TW = W; TH = H; } else return { ok: false, error: 'The texture is the wrong size.' };
    const up = TW / W; // the coverage map is at the game's size
    const safe = String(name || 'Helmet').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'Helmet';
    const out = path.join(root(), 'exports', '.building', safe); fs.rmSync(out, { recursive: true, force: true }); // (zipped below, then removed)
    // the pieces' colours spread 12 pixels (at 2K; 24 at 4K) past their edges (each pass takes the nearest covered neighbour), so the
    // smaller levels and the game's filtering don't bring the colour outside them in along the seams
    { let cov = null; try { cov = new Uint8Array(fs.readFileSync(path.join(cacheDir(), 'cov.bin'))); } catch { }
      if (cov && cov.length === W * H) { if (up > 1) { const c2 = new Uint8Array(TW * TH); for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) c2[y * TW + x] = cov[(y / up | 0) * W + (x / up | 0)]; cov = c2; } const nxt = new Uint8Array(cov);
        for (let pass = 0; pass < 12 * up; pass++) { let any = false;
          for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const p = y * TW + x; if (cov[p]) continue;
            for (const q of [x > 0 ? p - 1 : -1, x < TW - 1 ? p + 1 : -1, y > 0 ? p - TW : -1, y < TH - 1 ? p + TW : -1]) if (q >= 0 && cov[q]) { px.copy(px, p * 4, q * 4, q * 4 + 4); nxt[p] = 1; any = true; break; } }
          cov.set(nxt); if (!any) break; } } }
    const nLev = up > 1 ? 10 : 9; const levels = []; let cur = px, w = TW, h = TH; for (let k = 0; k < nLev; k++) { levels.push(bc1Encode(cur, w, h)); if (k < nLev - 1) { cur = halve(cur, w, h); w >>= 1; h >>= 1; } }
    // the fin: its 2048 x 1024 texture, every level (three full-size, the rest in the archive)
    let wingLevels = null; if (wingRgba && wingRgba.byteLength === WW * WH * 4) { let wc = Buffer.from(wingRgba.buffer ? Buffer.from(wingRgba.buffer, wingRgba.byteOffset, wingRgba.byteLength) : wingRgba), ww = WW, wh = WH; wingLevels = []; for (let k = 0; k < 9; k++) { wingLevels.push(bc1Encode(wc, ww, wh)); if (k < 8) { wc = halve(wc, ww, wh); ww >>= 1; wh >>= 1; } } }
    const t = target(); const zip = path.join(root(), 'exports', kind === 'hx' ? `${safe} (Helmet Exchange).zip` : `${safe}.zip`);
    try {
      if (kind === 'hx') {
        const d = HX_DESIGN; const files = writeTexture(game, d, levels, out);
        // the design's other helmet textures as the game has them
        const td = path.join(out, path.dirname(files[0])); for (const f of fs.readdirSync(texDir(game, d))) if (/_(helmet|visor_attachments)/.test(f) && !f.endsWith('_helmet_d.tif.mipmaps')) fs.copyFileSync(path.join(texDir(game, d), f), path.join(td, f));
        fs.writeFileSync(path.join(out, 'README.txt'), `${safe}: a helmet made in Pitwall's editor, for the Helmet Exchange addon.\r\n\r\nIn SWOFTY Launcher, open Helmets, press "Import file..." and pick this zip. Set "Who can pick it" to Any driver,\r\npress Play, then in your career open Team HQ > Driver Details > Helmets and equip it ("(HX)" after its name).\r\nThis needs Helmet Exchange's Helmets tab to work in your game build.\r\n`);
      } else {
        // a SWOFTY addon: its manifest, and the two files under files/ copied onto the game's own
        const files = writeTexture(game, t, levels, path.join(out, 'files'), wingLevels);
        const slug = safe.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'helmet';
        const manifest = { schema_version: 1, id: `pitwall.helmet-${slug}`, name: `${safe} (Pitwall helmet)`, version: '1.0.0', author: 'Pitwall', category: 'helmets', kind: ['files'], compat: { game: 'f1_25' },
          description: `Puts "${safe}", made in Pitwall's helmet editor, on ${t.name}. Pick that helmet for your driver in the game. Turn this addon off to get the original back.`,
          operations: { files: files.map(f => ({ source: `files/${f}`, target: f })) } };
        fs.writeFileSync(path.join(out, 'swofty.json'), JSON.stringify(manifest, null, 2));
        fs.writeFileSync(path.join(out, 'README.txt'), `${safe}: a helmet made in Pitwall's editor, as a SWOFTY addon.\r\n\r\nIt replaces ${t.name}. Install it in SWOFTY Launcher, turn it on in your profile and press Play,\r\nthen pick ${t.name} for your driver in the game. Turn the addon off to get the original back.\r\n`);
      }
      zipFolder(out, zip);
    } catch (e) { return { ok: false, error: e.message }; } finally { fs.rmSync(out, { recursive: true, force: true }); }
    return { ok: true, file: zip, dir: path.dirname(zip), kind, target: t.name, size: `${TW} x ${TH}` };
  }
  /*
    Car liveries (My Team): the editor works on the Lewis Hamilton livery's colour texture, 4096 x 4096 (BC1), on the
    2025 and 2026 cars. Its team-colour mask is blank (all zero: the tier liveries' masks mark where the team colours
    go), so what's painted is what shows. Its full-size levels are a loose file; its
    smallest levels and the record saying where the loose file's blocks are sit in the car's archives, which are big
    (25 MB each, seven of them for 2026). So the export carries the loose file and a small overlay archive holding that
    one texture record, which SWOFTY lays over each of the car's archives ("overlay" operation).
  */
  const CAR = {
    2026: { ref: 'f1_2026_vehicle_package/teams/myteam_mercedes/wep/myteam_mercedes.erp', erps: ['fom_car/wep/fom_car', 'myteam_audi/wep/myteam_audi', 'myteam_ferrari/wep/myteam_ferrari', 'myteam_honda/wep/myteam_honda', 'myteam_mercedes/wep/myteam_mercedes', 'myteam_redbull_ford/wep/myteam_redbull_ford', 'myteam_renault/wep/myteam_renault'].map(p => `2025_asset_groups/f1_2026_vehicle_package/teams/${p}.erp`) },
    2025: { ref: 'f1_2025_vehicle_package/teams/common_fom.erp', erps: ['2025_asset_groups/f1_2025_vehicle_package/teams/common_fom.erp'] },
  };
  const LIVERY = 'livery_novelty_hamilton01_d';
  /** The livery's texture record from the game: { b, E, R (the resource), meta, loose (the file's path), levels: [{ off, packed, size }] }. */
  function carRecord(game, year, name = LIVERY) {
    const c = CAR[year]; if (!c) throw new Error('No car for ' + year);
    const b = fs.readFileSync(path.join(game, '2025_asset_groups', c.ref)); const E = readErp(b);
    const R = E.res.find(x => x.id.endsWith(`/${name}.tif.image`)); if (!R || R.frags.length < 3) throw new Error('The livery isn’t in the car’s archive');
    const meta = Buffer.from(fragOf(b, E, R.frags[2])); const m0 = 1 + meta[0]; const loose = meta.toString('latin1', 1, m0); const n = meta[m0 + 1]; const levels = [];
    for (let k = 0; k < n; k++) { const e = m0 + 6 + 26 * k; levels.push({ e, type: meta[e], off: Number(meta.readBigUInt64LE(e + 1)), packed: Number(meta.readBigUInt64LE(e + 9)), size: Number(meta.readBigUInt64LE(e + 17)) }); }
    return { b, E, R, meta, m0, loose, levels };
  }
  /** The livery as it is, at 1024 x 1024 (a guide to paint over): { ok, year, guide (RGBA), w, h }. */
  function carLoad(year = 2026) {
    const game = findGame(); if (!game) return { ok: false, needGame: true, error: 'F1 25 wasn’t found.' };
    try {
      const r = carRecord(game, year); const mm = fs.readFileSync(path.join(game, r.loose));
      const k = r.levels.findIndex(l => l.size === 1024 * 1024 / 2); if (k < 0) throw new Error('No 1024 level');
      const L = r.levels[k]; const data = lz4Block(mm.subarray(L.off, L.off + L.packed), 0, L.size)[0];
      return { ok: true, year, guide: bc1Decode(data, 1024, 1024), w: 4096, h: 4096 };
    } catch (e) { return { ok: false, error: 'Couldn’t read the car livery from F1 25: ' + e.message }; }
  }
  /*
    The 2026 car in 3D (a preview of the livery on it): the body's lod 0 draw calls. Its parts are stored in the car's
    own space (no transforms needed). Three draw calls carry the livery, each in its own buffer set with the livery's
    texture coordinates in a different stream: the 1st (set from vb0, layout in vb4.xy), the 5th (vb11, vb15.xy) and the
    14th (vb22, vb26.xy). The rest (carbon, cockpit, wheels' hubs, details) is shown plain, for the shape.
    A draw call (88 bytes from byte 76 of the mesh record): [streams][4][2][index start][count][base vertex]
    [bounding sphere x4][slot*8][1][layout][0][buffers (indices into the mesh's own buffer list)].
  */
  // the 2026 car: every part's lod 0 mesh (the body, sidepods, nose, engine cover, wings…, already placed in the car's
  // space). Each mesh names its draw calls' materials after its index buffer; the ones called "body" are the paint (the
  // livery), with their texture coordinates in the call's fourth stream. (floor_damage_l and _r are the floor's sides, whole.) Left out: the open DRS flap,
  // the rain-bead and shadow layers (copies of surfaces), and the steering wheel with its paddles and dials (they hang off
  // the driver's hand and are placed by the driver's animation: with no driver they sat at the car's origin, in the cockpit).
  const CAR3D = {
    2026: { tyres: 'f1_2026_vehicle_package/teams/common.erp', erp: 'f1_2026_vehicle_package/teams/myteam_mercedes/wep/myteam_mercedes.erp', skip: /^(rearwingmoving_top_2|steering_wheel|left_paddle|right_paddle|mix_dial|tyre_dial)$/ },
    2025: { tyres: 'f1_2025_vehicle_package/teams/common_fom.erp', erp: 'f1_2025_vehicle_package/teams/common_fom.erp', skip: /^(rearwingmoving_top_2|steering_wheel|left_paddle|right_paddle|mix_dial|tyre_dial)$/ },
  };
  const edBareKind = (name) => name === 'wheel' || name === 'disc' ? 'metal' : name === 'glass' || name === 'lcd' || name === 'digi revs' ? 'glass' : 'rest';
  /*
    The real teams' cars: each team has an archive with its own car (teams/<team>/wep/<team>.erp, the same kind of model as
    My Team's) and its own textures. The paint is two pictures: the colours (<team>_paint_d or _c; the paint material says
    which), and the logos over them (<team>_decal_da, with transparency), each with its own texture coordinates: the two
    pairs of the 4th stream. The carbon parts carry logos from the same picture.
  */
  const teamPkg = (year, folder) => STORY_TEAMS.has(folder) ? 'f1_2025_story_vehicle_package' : `f1_${year}_vehicle_package`;
  const teamCarErp = (year, folder) => `${teamPkg(year, folder)}/teams/${folder}/wep/${folder}.erp`;
  /** A texture as the graphics card takes it: { fmt ('bc1' | 'bc3' | 'bc7'), w, h, data }, its biggest level up to `most` wide; null when it can't be read. */
  function gameTexture(game, b, E, name, most = 2048, ext = '.tif') {
    const R = E.res.find(x => x.type === 'GfxSurfaceRes' && x.id.endsWith(`/${name}${ext}.image`)); if (!R) return null;
    const h = fragOf(b, E, R.frags[0]); const code = h.readUInt32LE(8); const fmt = { 52: 'bc1', 54: 'bc1', 57: 'bc3', 69: 'bc7', 70: 'bc7' }[code]; if (!fmt) return null;
    const bytes = (w, hh) => Math.max(1, w / 4) * Math.max(1, hh / 4) * (fmt === 'bc1' ? 8 : 16); const w0 = h.readUInt32LE(12), h0 = h.readUInt32LE(16);
    if (R.frags[2]) try { // the loose file's levels, the biggest first
      const meta = fragOf(b, E, R.frags[2]); const m0 = 1 + meta[0]; const loose = meta.toString('latin1', 1, m0); const n = meta[m0 + 1]; const mm = fs.readFileSync(typeof game === 'function' ? game(loose) : path.join(game, loose)); // (game: the install, or where an add-on's car keeps its loose files)
      for (let k = 0; k < n; k++) { const w = w0 << (n - k), hh = h0 << (n - k); if (w > most && k < n - 1) continue;
        const e = m0 + 6 + 26 * k, off = Number(meta.readBigUInt64LE(e + 1)), packed = Number(meta.readBigUInt64LE(e + 9)), size = Number(meta.readBigUInt64LE(e + 17)); if (size !== bytes(w, hh)) break;
        const raw = mm.subarray(off, off + packed); return { fmt, w, h: hh, data: Buffer.from(packed === size ? raw : lz4Block(raw, 0, size)[0]) }; }
    } catch { /* the archive's own levels */ }
    return { fmt, w: w0, h: h0, data: Buffer.from(fragOf(b, E, R.frags[1]).subarray(0, bytes(w0, h0))) };
  }
  /** The first texture a material uses for its colours. */
  function materialMap(b, E, name) { const R = E.res.find(x => x.type === 'GfxMaterialRes' && x.id.endsWith(`/${name}.material`)); if (!R) return null; const t = fragOf(b, E, R.frags[0]).toString('latin1'); return (t.match(/eaid:\/\/[^\0]+?\/([^\0\/]+)\.tif/) || [])[1] || null; }
  /** Which of Pitwall's teams have a car in this install: { 2025: [ids], 2026: [ids] }. */
  function teamCars() {
    const game = findGame(); const out = { 2025: [], 2026: [] }; if (!game) return out;
    for (const y of [2025, 2026]) for (const [id, folder] of Object.entries(NUM_TEAMS)) if (id !== (y === 2026 ? 'sauber' : 'audi') && !(y === 2026 && STORY_TEAMS.has(folder)) && fs.existsSync(path.join(game, '2025_asset_groups', teamCarErp(y, folder)))) out[y].push(id);
    return out;
  }
  /*
    Older seasons' cars, from add-ons for F1 25 installed with the SWOFTY launcher (Classic Seasons 2016–2024, and 2014–2015
    from others): each add-on lists the files it puts in the game (assets/*.json, "file.put": its own file, and where in
    the game it goes). A season's cars go to <xx>_<year>_vehicle_package/teams/<slot>/wep/<slot>.erp, in the game's own
    team slots (lotus for Renault and Alpine, force_india for Racing Point and Aston Martin, toro_rosso…; cx_ or mc_ for a
    team past the ten). Read where the add-on keeps them, never copied.
  */
  let classicIdx = null;
  function classicCars() {
    if (classicIdx) return classicIdx; const out = {}, game = findGame(), roots = new Set();
    for (const d of 'CDEFGHIJ') roots.add(d + ':\\SWOFTY\\addons'); if (game) roots.add(path.join(path.parse(game).root, 'SWOFTY', 'addons'));
    for (const v of ['LOCALAPPDATA', 'APPDATA', 'USERPROFILE']) if (process.env[v]) roots.add(path.join(process.env[v], 'SWOFTY', 'addons'));
    for (const root of roots) { let A = []; try { A = fs.readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name); } catch { continue; }
      for (const a of A) { const dir = path.join(root, a), put = {}, cars = []; let L = []; try { L = fs.readdirSync(path.join(dir, 'assets')).filter(f => f.endsWith('.json')); } catch { continue; }
        for (const f of L) { let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'assets', f), 'utf8')); } catch { continue; }
          for (const o of j.ops || []) { if (o.op !== 'file.put' || typeof o.source !== 'string' || typeof o.target !== 'string' || o.source.includes('..')) continue; put[o.target.replace(/\\/g, '/').toLowerCase()] = path.join(dir, o.source);
            const m = /^2025_asset_groups\/(cs|ms|cx|mc)_(\d{4})_vehicle_package\/teams\/([a-z_]+)\/wep\/\3\.erp$/.exec(o.target); if (m) cars.push([+m[2], (/^(cx|mc)$/.test(m[1]) ? 'x_' : '') + m[3], path.join(dir, o.source)]); } }
        const look = (loose) => put[loose.replace(/\\/g, '/').toLowerCase()] || put['2025_asset_groups/' + loose.replace(/\\/g, '/').toLowerCase()] || (game ? path.join(game, loose) : loose);
        for (const [y, slot, f] of cars) if (fs.existsSync(f)) ((out[y] ||= {})[slot] ||= { f, look }); } }
    return classicIdx = out;
  }
  /** Which team slots have an older season's car: { year: [slot] } (x_<slot> for a team past the ten). */
  function classicSlots() { return Object.fromEntries(Object.entries(classicCars()).map(([y, S]) => [y, Object.keys(S)])); }
  /** A real team's car with its livery: carModel's parts, and the pictures on them. (Before 2025, team is the season's team slot.) */
  function teamCar(team, year = 2026, full = false) {
    if (year < 2025) { const src = classicCars()[year]?.[team]; if (!src) return { ok: false, error: `No ${year} car for this team.` }; return carModel(2025, [3, 0], team.replace(/^x_/, ''), full, src); }
    const folder = NUM_TEAMS[team]; const game = findGame(); if (!game) return { ok: false, needGame: true, error: 'F1 25 wasn’t found.' };
    if (!folder || !fs.existsSync(path.join(game, '2025_asset_groups', teamCarErp(year, folder)))) return { ok: false, error: `F1 25 has no ${year} car for this team.` };
    return carModel(STORY_TEAMS.has(folder) ? 2025 : year, [3, 0], folder, full);
  }
  // (full, for the 3D replay: with the steering wheel, the tyres' own pictures, and the places the car's number goes)
  function carModel(year = 2026, uvSel = [3, 0], team = null, full = false, src = null) { // (uvSel: the stream and pair holding the livery's texture coordinates; the Hamilton livery's material reads the 4th stream's first pair, unique to each side, where the F1 75's read the 5th)
    const game = findGame(); if (!game) return { ok: false, error: 'F1 25 wasn’t found.' };
    const c = team && CAR3D[year] ? { ...CAR3D[year], erp: teamCarErp(year, team) } : CAR3D[year]; const idf = team ? `/${team}.idf` : 'fom_car.idf'; if (!c) return { ok: false, error: `The ${year} car can only be edited flat for now.` };
    try {
      const b = fs.readFileSync(src ? src.f : path.join(game, '2025_asset_groups', c.erp)); const E = readErp(b); const gx = src ? src.look : game; // (src: an add-on's car for an older season)
      const res = (key) => { const r = E.res.find(x => x.id.endsWith(key)); if (!r) throw new Error('Missing ' + key); return r; };
      const vbs = {}; const vb = (k) => vbs[k] ||= (() => { const r = res(`${idf}?lod=all&vb=${k}`); const h = fragOf(b, E, r.frags[0]); return { st: h.readUInt32LE(4), d: fragOf(b, E, r.frags[1]) }; })();
      const ibR = res(`${idf}?lod=all&ib=0`), ib = fragOf(b, E, ibR.frags[1]), ib4 = fragOf(b, E, ibR.frags[0]).readUInt32LE(4) === 4; // (some teams' lists have four bytes a number)
      // where each part sits: the car model's node list (from byte 236, 120 bytes each: index, name offset, parent,
      // position, rotation as a quaternion, scale), named from the string table that starts at "Scene Root". The
      // sidepods, nose, engine cover and front wings are modelled round their own middle; the body, halo and rear wing
      // are already in place (their nodes are at the origin).
      const place = {};
      { const md = fragOf(b, E, res(`${idf}?model`).frags[0]); const nt = md.toString('latin1'); const sb = nt.indexOf('Scene Root\0');
        for (let o = 236, i = 0; sb > 0 && o + 120 <= md.length && md.readUInt32LE(o) === i; o += 120, i++) {
          const s = sb + md.readUInt32LE(o + 4); const name = nt.slice(s, nt.indexOf('\0', s)); const parent = md.readUInt32LE(o + 8); if (parent !== 0 && parent !== i) continue;
          place[name] = { p: [0, 1, 2].map(k => md.readFloatLE(o + 12 + k * 4)), q: [0, 1, 2, 3].map(k => md.readFloatLE(o + 24 + k * 4)) }; } }
      const xf = (X) => { if (!X) return null; const [qx, qy, qz, qw] = X.q, [px, py, pz] = X.p; // the rotation as a matrix, then the move
        const m = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)];
        return (x, y, z) => [m[0] * x + m[1] * y + m[2] * z + px, m[3] * x + m[4] * y + m[5] * z + py, m[6] * x + m[7] * y + m[8] * z + pz]; };
      // (parts: each part's run of the index list, for showing one part alone; the rest of the car by what it's made of:
      // the tyres, the metal brake discs, glass and screens, and the carbon and details, each shown as such)
      const liv = { pos: [], uv: [], uv2: [], idx: [], parts: [] }; const bare = Object.fromEntries(['rest', 'tyre', 'metal', 'glass', ...(team ? ['carbon', 'detail', 'wheel'] : []), ...(full ? ['number', 'steer', 'steerC', 'screen', 'steerL', 'tread'] : [])].map(k => [k, { pos: [], idx: [], uv: [], uv2: [], parts: [] }]));
      const TEAM_UV = { liv: [[3, 0], [3, 1]], carbon: [null, [3, 1]], detail: [[3, 0], null], wheel: [[3, 0], null], number: [[3, 1], null], steer: [[3, 0], [3, 1]], screen: [[3, 0], null], steerL: [[3, 0], null] }; const extra = (nm, part) => full && (/^number(_|$)/.test(nm) ? 'number' : part === 'steering_wheel' ? (/carbon/.test(nm) ? 'steerC' : nm === 'lcd' ? 'screen' : /digi|flag/.test(nm) ? 'steerL' : 'steer') : nm === 'steering wheel' ? 'steer' : null); /* (the wheel's pieces, as every team names them: its body, the carbon, the screen, the rev and flag lights) */ const kindT = (nm) => /^carbon_tile/.test(nm) ? 'carbon' : nm === 'detail' ? 'detail' : nm === 'wheel' ? 'wheel' : edBareKind(nm);
      // (the unnamed lod 0 mesh is every part again, unplaced: the parts made round their own middle, like the sidepods,
      // the cockpit tub, the mirrors and the wheels, came out piled up at the car's origin, inside the cockpit. Some part
      // names are cut short of their node's: "driver_surroun" sits at "driver_surround", "hal" at "halo".)
      for (const mr of E.res.filter(x => x.type === 'GfxMeshRes' && x.id.includes(`${idf}?lod=0&`) && /\?lod=0&.+&mesh$/.test(x.id))) {
        const part = mr.id.match(/lod=0&(.*)&mesh$/)[1]; if (c.skip.test(part) && !(full && part === 'steering_wheel')) continue; const T = xf(place[part === 'steering_wheel' ? 'steer_master' : part] || Object.entries(place).find(([k]) => k.startsWith(part))?.[1]); const l0 = liv.idx.length, r0 = Object.fromEntries(Object.entries(bare).map(([k, B]) => [k, B.idx.length]));
        const m = fragOf(b, E, mr.frags[0]); const n = m.readUInt32LE(0); const txt = m.toString('latin1');
        const list = (txt.match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
        const ibAt = txt.indexOf('&ib=0\0'); const names = ibAt < 0 ? [] : [...Array(n)].map((_, k) => { const s0 = ibAt + 6 + m.readUInt32LE(76 + k * 88 + 48); return txt.slice(s0, txt.indexOf('\0', s0)); }); // (each piece's material by where its name is: an add-on's car lists each name once, not in the pieces' order)
        for (let k = 0; k < n; k++) {
          const o = 76 + k * 88; if (o + 88 > m.length) break; const u = (i) => m.readUInt32LE(o + i * 4);
          const ns = u(0), start = u(3), count = u(4), base = u(5); if (count < 3 || names[k] === 'rainbeads' || names[k] === 'shadow' || team && names[k] === 'number' && (!full || part === 'steering_wheel')) continue; const bufs = [...Array(ns)].map((_, i) => list[u(14 + i)]);
          const P = vb(bufs[0]); if (P.st !== 12) continue; const L = names[k] === 'body' && !(full && part === 'steering_wheel') && ns > uvSel[0] ? [bufs[uvSel[0]], uvSel[1]] : null; const kn = L ? 'liv' : extra(names[k], part) || (team ? kindT(names[k]) : edBareKind(names[k])); const into = L ? liv : bare[kn]; const UV = L ? vb(L[0]) : null;
          const TU = team || full && TEAM_UV[kn] && kn !== 'liv' ? (TEAM_UV[kn] || []).map(q => q && ns > q[0] ? [vb(bufs[q[0]]), q[1] * 4] : null) : null;
          const map = new Map(); const first = into.pos.length / 3;
          for (let i = 0; i < count; i++) { const v = (ib4 ? ib.readUInt32LE((start + i) * 4) : ib.readUInt16LE((start + i) * 2)) + base; let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); const x = P.d.readFloatLE(v * 12), y = P.d.readFloatLE(v * 12 + 4), z = P.d.readFloatLE(v * 12 + 8); into.pos.push(...(T ? T(x, y, z) : [x, y, z])); if (TU) TU.forEach((t, j2) => { if (!t) return; const q = v * t[0].st + t[1]; into[j2 ? 'uv2' : 'uv'].push(half2float(t[0].d.readUInt16LE(q)), half2float(t[0].d.readUInt16LE(q + 2))); }); else if (UV) { const q = v * UV.st + L[1] * 4; into.uv.push(half2float(UV.d.readUInt16LE(q)), half2float(UV.d.readUInt16LE(q + 2))); } } into.idx.push(first + j); }
        }
        if (liv.idx.length > l0) liv.parts.push({ name: part, start: l0, count: liv.idx.length - l0 }); for (const [k, B] of Object.entries(bare)) if (B.idx.length > r0[k]) B.parts.push({ name: part, start: r0[k], count: B.idx.length - r0[k] });
      }
      const f32 = (a) => Buffer.from(new Float32Array(a).buffer), u32 = (a) => Buffer.from(new Uint32Array(a).buffer);
      // the tyres: a model of their own (in the teams' common archive), four sidewall-and-tread pairs made round their own
      // middle, the rears first (wider), each put on its wheel where the car's model has it
      const more = {}; // (the pictures only the 3D replay wants)
      if (c.tyres) try {
        const tb = c.tyres === c.erp ? b : fs.readFileSync(path.join(game, '2025_asset_groups', c.tyres)); const TE = c.tyres === c.erp ? E : readErp(tb);
        const tres = (key) => { const r = TE.res.find(x => x.id.endsWith(key)); if (!r) throw new Error('Missing ' + key); return r; };
        const tvbs = {}; const tvb = (k) => tvbs[k] ||= (() => { const r = tres(`tyres.idf?lod=all&vb=${k}`); const h = fragOf(tb, TE, r.frags[0]); return { st: h.readUInt32LE(4), d: fragOf(tb, TE, r.frags[1]) }; })();
        const tib = fragOf(tb, TE, tres('tyres.idf?lod=all&ib=0').frags[1]); const tm = fragOf(tb, TE, tres('tyres.idf?lod=0&mesh').frags[0]); const tn = tm.readUInt32LE(0);
        const tlist = (tm.toString('latin1').match(/eaid:\/\/[^\0]+/g) || []).map(s => +((s.match(/vb=(\d+)/) || [])[1] ?? -1));
        for (let k = 0; k < tn && k < 8; k++) {
          const wheel = ['wheel_bl', 'wheel_br', 'wheel_fl', 'wheel_fr'][k >> 1]; const T = xf(place[wheel]); if (!T) continue; const into = full && k % 2 ? bare.tread : bare.tyre, r0t = into.idx.length;
          const o = 76 + k * 88; const u = (i) => tm.readUInt32LE(o + i * 4); const start = u(3), count = u(4), base = u(5); const P = tvb(tlist[u(14)]); if (P.st !== 12) continue; const UV = full && u(0) > 3 ? tvb(tlist[u(17)]) : null, uvAt = k % 2 ? 0 : 4; // (the wall's picture is in the second pair)
          const map = new Map(); const first = into.pos.length / 3;
          for (let i = 0; i < count; i++) { const v = tib.readUInt16LE((start + i) * 2) + base; let j = map.get(v); if (j == null) { j = map.size; map.set(v, j); into.pos.push(...T(P.d.readFloatLE(v * 12), P.d.readFloatLE(v * 12 + 4), P.d.readFloatLE(v * 12 + 8))); if (UV) into.uv.push(half2float(UV.d.readUInt16LE(v * UV.st + uvAt)), half2float(UV.d.readUInt16LE(v * UV.st + uvAt + 2))); } into.idx.push(first + j); }
          into.parts.push({ name: wheel, start: r0t, count: into.idx.length - r0t });
        }
        if (full) more.tyre = gameTexture(game, tb, TE, 'sidewall_logo_surface', 2048, '.texarray'); // (what's printed on the wall: P ZERO in the red, Cinturato in the green)
      } catch { } // (no tyres: the rims alone, as before)
      if (full) { const f = team || 'fom_car'; more.steer = gameTexture(gx, b, E, `${f}_steering_wheel_d`, 512); more.steerLogo = gameTexture(gx, b, E, `${f}_steering_wheel_decals_da`, 512) || gameTexture(gx, b, E, `${f}_steering_wheel_decal_da`, 512); /* (the writing on it: most teams' are "decals", Alpine's "decal") */ more.steerAt = place.steer_master || null;
        // the wings that move, and the line each turns round: the rear flap on its back edge, the front flaps along the game's own two markers (or, in 2025, where they sit; those don't move)
        more.wings = { rear: place.rearwingmoving_top?.p || null, ...Object.fromEntries(['fl', 'fr'].map(k => [k, ['1', '2'].map(n => place[`x0_frontwingmoving${n}_fixed_${k}`]?.p)]).filter(([, q]) => q[0] && q[1])) }; }
      const out = (B) => ({ pos: f32(B.pos), idx: u32(B.idx), parts: B.parts, ...(B.uv.length ? { uv: f32(B.uv) } : {}), ...(B.uv2.length ? { uv2: f32(B.uv2) } : {}) });
      if (team) {
        const tex = (name) => name ? gameTexture(gx, b, E, name) : null;
        return { ok: true, year, team, liv: out(liv), ...Object.fromEntries(Object.entries(bare).map(([k, B]) => [k, out(B)])),
          tex: { paint: tex(materialMap(b, E, `${team}_paint`) || `${team}_paint_d`), decal: tex(`${team}_decal_da`), detail: tex(`${team}_details_d`), wheel: tex(`${team}_wheel_d`), ...more } };
      }
      return { ok: true, year, ...(full ? { tex: more, number: out(bare.number), steer: out(bare.steer), steerC: out(bare.steerC), screen: out(bare.screen), steerL: out(bare.steerL), tread: out(bare.tread) } : {}), liv: { pos: f32(liv.pos), uv: f32(liv.uv), idx: u32(liv.idx), parts: liv.parts }, rest: out(bare.rest), tyre: out(bare.tyre), metal: out(bare.metal), glass: out(bare.glass) };
    } catch (e) { return { ok: false, error: 'Couldn’t read the car from F1 25: ' + e.message }; }
  }
  /** An archive holding resources copied from another, their fragments replaced: for SWOFTY's overlay. [{ R, payloads }] */
  function overlayErp(src, list) {
    const ents = list.map(({ R, payloads }) => { const ent = Buffer.from(src.subarray(R.entry[0], R.entry[0] + R.entry[1])); return { ent, R, payloads }; });
    const infoSize = 8 + ents.reduce((a, x) => a + x.ent.length, 0); const dataOff = 48 + infoSize;
    let off = 0; for (const { ent, R, payloads } of ents) R.frags.forEach((f, i) => { const p = payloads[i]; ent.writeBigUInt64LE(BigInt(off), f.at - R.entry[0]); if (f.atPacked != null) ent.writeBigUInt64LE(BigInt(p.length), f.atPacked - R.entry[0]); off += p.length; });
    const head = Buffer.alloc(48); head.write('ERPK', 0, 'ascii'); head.writeUInt32LE(3, 4); head.writeBigUInt64LE(48n, 16); head.writeBigUInt64LE(BigInt(infoSize), 24); head.writeBigUInt64LE(BigInt(dataOff), 32);
    const info = Buffer.alloc(8); info.writeUInt32LE(list.length, 0); info.writeUInt32LE(ents.reduce((a, x) => a + x.R.frags.length, 0), 4); // (the files, then all their fragments)
    return Buffer.concat([head, info, ...ents.map(x => x.ent), ...ents.flatMap(x => x.payloads)]);
  }
  /**
   * One texture of the livery replaced: its loose file (levels compressed) and its record's new payloads (the small
   * levels in the archive, the record saying where the loose file's blocks are). levels: every level, biggest first.
   */
  function carTexture(r, levels) {
    const nLoose = r.levels.length; if (r.levels.some((l, k) => l.size !== levels[k].length)) throw new Error('The livery’s levels aren’t as expected.');
    // (each level as the record says it's kept: type 3 LZ4-compressed, type 0 stored as it is; the Hamilton livery keeps
    // its smallest loose level stored, and a compressed one there made the game drop the whole loose file: blurry)
    const blocks = levels.slice(0, nLoose).map((lv, k) => r.levels[k].type === 0 ? lv : lz4Compress(lv)); const tail = Buffer.concat(levels.slice(nLoose)); if (tail.length !== r.R.frags[1].size) throw new Error('The livery’s small levels aren’t as expected.');
    let o = 0; const meta = Buffer.from(r.meta); blocks.forEach((blk, k) => { const e = r.levels[k].e; meta.writeBigUInt64LE(BigInt(o), e + 1); meta.writeBigUInt64LE(BigInt(blk.length), e + 9); o += blk.length; });
    const head = fragOf(r.b, r.E, r.R.frags[0]);
    return { r, levels, blocks, tail, loose: Buffer.concat(blocks), payloads: [r.R.frags[0].packed === r.R.frags[0].size ? head : zstdWrite(head), zstdWrite(tail), zstdWrite(meta)] };
  }
  /** A finished livery (RGBA 4096 x 4096, rows top to bottom) as a SWOFTY addon zip named after it, for the car of that year. */
  function carExport(rgba, name, year = 2026) {
    const game = findGame(); if (!game) return { ok: false, error: 'F1 25 wasn’t found.' };
    const S = 4096; const px = Buffer.from(rgba.buffer ? Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength) : rgba); if (px.length !== S * S * 4) return { ok: false, error: 'The livery is the wrong size.' };
    const safe = String(name || 'Livery').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'Livery';
    let texes;
    try {
      // the colours: every level, 4096 down to 4 x 4
      const r = carRecord(game, year); const levels = []; let cur = px, w = S, h = S; while (true) { levels.push(bc1Encode(cur, w, h)); if (w <= 4) break; cur = halve(cur, w, h); w >>= 1; h >>= 1; }
      // the shine: the Hamilton livery's own carries its artwork (a carbon weave, the signature, the 44) in the paint's
      // gloss, which showed through any design; replaced by one even value, that of a plain painted livery (the F1 75's)
      const rs = carRecord(game, year, LIVERY.replace(/_d$/, '_s')); const sl = rs.levels.map(l => l.size).concat([]); let sz = S; const sLevels = []; while (true) { const n = Math.max(1, sz / 4) ** 2; const blk = Buffer.alloc(n * 8); for (let i = 0; i < n; i++) { blk[i * 8] = 160; blk[i * 8 + 1] = 160; } sLevels.push(blk); if (sz <= 4) break; sz >>= 1; }
      texes = [carTexture(r, levels), carTexture(rs, sLevels)];
    } catch (e) { return { ok: false, error: e.message }; }
    const ov = overlayErp(texes[0].r.b, texes.map(x => ({ R: x.r.R, payloads: x.payloads })));
    // read back: each record in the overlay, and every block of each loose file where it says
    const E2 = readErp(ov);
    const ok = texes.every((x, i) => { const R2 = E2.res[i]; if (!R2 || R2.id !== x.r.R.id || !fragOf(ov, E2, R2.frags[1]).equals(x.tail)) return false; const meta2 = fragOf(ov, E2, R2.frags[2]);
      return x.blocks.every((blk, k) => { const e = x.r.levels[k].e; const s = Number(meta2.readBigUInt64LE(e + 1)), n = Number(meta2.readBigUInt64LE(e + 9)); try { const got = x.r.levels[k].type === 0 ? x.loose.subarray(s, s + n) : lz4Block(x.loose.subarray(s, s + n), 0, x.levels[k].length)[0]; return n === (x.r.levels[k].type === 0 ? x.levels[k].length : n) && got.equals(x.levels[k]); } catch { return false; } }); });
    if (!ok) return { ok: false, error: 'The written files didn’t read back correctly.' };
    const out = path.join(root(), 'exports', '.building', safe); fs.rmSync(out, { recursive: true, force: true });
    const zip = path.join(root(), 'exports', `${safe} (${year} car).zip`);
    try {
      for (const x of texes) { fs.mkdirSync(path.join(out, 'files', path.dirname(x.r.loose)), { recursive: true }); fs.writeFileSync(path.join(out, 'files', x.r.loose), x.loose); }
      fs.mkdirSync(path.join(out, 'erp'), { recursive: true }); fs.writeFileSync(path.join(out, 'erp', 'livery.erp'), ov);
      fs.mkdirSync(path.join(out, 'ops'), { recursive: true }); fs.writeFileSync(path.join(out, 'ops', 'erp.json'), JSON.stringify({ schema_version: 1, ops: [{ op: 'overlay', erps: CAR[year].erps, source: 'erp/livery.erp' }] }, null, 2));
      const slug = safe.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'livery';
      fs.writeFileSync(path.join(out, 'swofty.json'), JSON.stringify({ schema_version: 1, id: `pitwall.livery-${year}-${slug}`, name: `${safe} (Pitwall ${year} livery)`, version: '1.0.0', author: 'Pitwall', category: 'liveries', kind: ['files', 'erp'], compat: { game: 'f1_25' },
        description: `Puts "${safe}", made in Pitwall's livery editor, on the Lewis Hamilton livery of the ${year} My Team car. Pick that livery for your team in the game. Turn this addon off to get the original back.`,
        operations: { files: texes.map(x => ({ source: `files/${x.r.loose}`, target: x.r.loose })), erp: ['ops/erp.json'] } }, null, 2));
      fs.writeFileSync(path.join(out, 'README.txt'), `${safe}: a My Team livery made in Pitwall's editor, as a SWOFTY addon.\r\n\r\nIt replaces the Lewis Hamilton livery on the ${year} My Team car. Install it in SWOFTY Launcher, turn it on in your profile and press Play,\r\nthen pick the Lewis Hamilton livery for your team in the game. Turn the addon off to get the original back.\r\n`);
      zipFolder(out, zip);
    } catch (e) { return { ok: false, error: e.message }; } finally { fs.rmSync(out, { recursive: true, force: true }); }
    return { ok: true, file: zip, dir: path.dirname(zip), year };
  }
  // ---- designs, one file each (images inside can be big, so they stay out of the career data)
  const designsDir = () => path.join(root(), 'designs');
  const okId = (id) => /^[\w-]{1,64}$/.test(String(id));
  function list() { try { return fs.readdirSync(designsDir()).filter(f => f.endsWith('.json')).map(f => { try { const d = JSON.parse(fs.readFileSync(path.join(designsDir(), f), 'utf8')); return { id: d.id, name: d.name, at: d.at, thumb: d.thumb || null, kind: d.kind || 'helmet' }; } catch { return null; } }).filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at))); } catch { return []; } }
  // pictures (imported images, auto-masks) are kept once each in images/, named after their contents, and a design
  // holds "img:<name>" in their place: designs stay small and quick to save, and the same picture in ten designs is one
  // file. Opening a design puts the pictures back, so the editor never sees the difference.
  const imagesDir = () => path.join(root(), 'images');
  const okImg = (h) => /^[0-9a-f]{40}$/.test(h);
  function stash(url) {
    if (typeof url !== 'string' || !url.startsWith('data:') || url.length < 2048) return url;
    const h = require('crypto').createHash('sha1').update(url).digest('hex'); const f = path.join(imagesDir(), h + '.txt');
    if (!fs.existsSync(f)) { fs.mkdirSync(imagesDir(), { recursive: true }); fs.writeFileSync(f + '.tmp', url); fs.renameSync(f + '.tmp', f); }
    return 'img:' + h;
  }
  function unstash(v) { if (typeof v !== 'string' || !v.startsWith('img:') || !okImg(v.slice(4))) return v; try { return fs.readFileSync(path.join(imagesDir(), v.slice(4) + '.txt'), 'utf8'); } catch { return null; } }
  const mapPics = (d, fn) => { const o = { ...d }; if (d.images) o.images = Object.fromEntries(Object.entries(d.images).map(([k, v]) => [k, fn(v)])); if (Array.isArray(d.layers)) o.layers = d.layers.map(L => L && L.mask ? { ...L, mask: fn(L.mask) } : L); return o; };
  function save(d) { if (!d || !okId(d.id)) return { ok: false }; fs.mkdirSync(designsDir(), { recursive: true }); const f = path.join(designsDir(), d.id + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(mapPics(d, stash))); fs.renameSync(f + '.tmp', f); return { ok: true }; }
  function open(id) { if (!okId(id)) return null; try { return mapPics(JSON.parse(fs.readFileSync(path.join(designsDir(), id + '.json'), 'utf8')), unstash); } catch { return null; } }
  // a design as one file to share or keep (its pictures inside), and one read back in as a new design
  function exportDesign(id, file) { const d = open(id); if (!d) return { ok: false, error: 'Couldn’t open that design.' }; fs.writeFileSync(file, JSON.stringify({ pitwallDesign: 1, ...d })); return { ok: true, file }; }
  function importDesign(file) {
    let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return { ok: false, error: 'That isn’t a Pitwall design file.' }; }
    if (!d || !d.pitwallDesign || !Array.isArray(d.layers)) return { ok: false, error: 'That isn’t a Pitwall design file.' };
    delete d.pitwallDesign; d.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); d.at = new Date().toISOString(); d.kind = ['helmet', 'car', 'sticker'].includes(d.kind) ? d.kind : 'helmet';
    save(d); return { ok: true, id: d.id, kind: d.kind, name: d.name };
  }
  /**
   * A team's car number as the game draws it, as a PNG data URL (cut out once, then kept in the editor folder), or
   * null when there's no drawing (a team the game doesn't have, a number outside 1–99, or no game on this PC).
   * team: Pitwall's team id; year: the season (2026 on: the 2026 cars).
   */
  const numDir = () => path.join(root(), 'numbers');
  const numMiss = new Set();
  function carNumber(team, n, year) {
    const folder = NUM_TEAMS[team]; n = Math.round(+n);
    if (!folder || !(n >= 1 && n <= 99)) return null;
    const pkg = teamPkg(+year >= 2026 ? 2026 : 2025, folder);
    const file = path.join(numDir(), `${pkg}_${folder}_${n}.png`); const key = file;
    try { return 'data:image/png;base64,' + fs.readFileSync(file).toString('base64'); } catch { /* not cut out yet */ }
    if (numMiss.has(key)) return null;
    try {
      const game = findGame(); if (!game) { numMiss.add(key); return null; }
      const erp = path.join(game, '2025_asset_groups', pkg, 'teams', folder, 'wep', folder + '.erp');
      const b = fs.readFileSync(erp); const E = readErp(b);
      const r = E.res.find(x => x.id.endsWith(`/${folder}_driver_${n}.tif.image`)); if (!r) { numMiss.add(key); return null; }
      // the header has the size of the biggest level kept in the archive; each level in the .mipmaps file doubles it
      const hd = fragOf(b, E, r.frags[0]); const tb = fragOf(b, E, r.frags[2]); const z = tb.indexOf(0); const nBig = tb.readUInt32LE(z + 1);
      const w = hd.readUInt32LE(12) << nBig, h = hd.readUInt32LE(16) << nBig;
      if (!w || !h || w > 4096 || h > 4096) { numMiss.add(key); return null; }
      // the top level's size (the mip table after the file name): w × h is BC3, half that BC1
      const size = Number(tb.readBigUInt64LE(z + 1 + 4 + 2 + 16)); const bc1 = size === w * h / 2;
      const mm = fs.readFileSync(path.join(game, pkg, 'teams', folder, 'textures', `${folder}_driver_${n}.tif.mipmaps`));
      const top = lz4Block(mm, 0, bc1 ? w * h / 2 : w * h)[0]; const cut = numberCrop(bc1 ? bc1Alpha(top, w, h) : bc3Decode(top, w, h), w, h); if (!cut) { numMiss.add(key); return null; }
      const png = pngEncode(cut.rgba, cut.w, cut.h); fs.mkdirSync(numDir(), { recursive: true }); fs.writeFileSync(file, png);
      return 'data:image/png;base64,' + png.toString('base64');
    } catch { numMiss.add(key); return null; }
  }
  function remove(id) { if (!okId(id)) return false; try { fs.rmSync(path.join(designsDir(), id + '.json'), { force: true }); return true; } catch { return false; } }
  /** The picture of a car's number, for its places on the 3D car: as gameTexture gives it, or null. */
  function carNumberTex(team, n, year) {
    const game = findGame(), folder = team ? NUM_TEAMS[team] : 'fom_car'; n = Math.round(+n); if (!game || !folder || !(n >= 1 && n <= 99)) return null;
    for (const y of team ? [year, year === 2026 ? 2025 : 2026] : [year]) try { const f = path.join(game, '2025_asset_groups', team ? teamCarErp(y, folder) : CAR3D[y].erp); const b = fs.readFileSync(f), t = gameTexture(game, b, readErp(b), `${folder}_driver_${n}`, 512); if (t) return t; } catch { /* the other year's */ }
    return null;
  }
  return { gameTexture, carNumberTex, load, carLoad, carModel, teamCar, teamCars, classicSlots, carExport, carNumber, findGame, setGame, setTarget, exportMod, list, save, open, remove, exportDesign, importDesign, _bc1Encode: bc1Encode, _bc1Decode: bc1Decode };
};
// (the archive reading, for driver-models.js)
module.exports.lib = { readErp, fragOf, lz4Block, bc1Decode, bc3Decode, half2float, NUM_TEAMS };
