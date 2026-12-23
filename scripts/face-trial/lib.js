/* the helmet editor's archive and texture helpers (its top part, before the editor itself), for the face mod trial */
const fs = require('fs');
const W = require('path').join(__dirname, '..', '..');
const src = fs.readFileSync(W + '/helmet-editor.js', 'utf8'), top = src.slice(0, src.indexOf('module.exports = function createHelmetEditor'));
const names = ['readErp', 'zstdRead', 'zstdWrite', 'zipFolder', 'fragOf', 'lz4Block', 'lz4Compress', 'bc1Decode', 'bc1Encode', 'halve', 'bc3Decode', 'pngEncode', 'half2float', 'crc32'];
const L = new Function('require', top + '\nreturn {' + names.filter(n => new RegExp('(function|const) ' + n + '\\b').test(top)).join(',') + '};')((m) => require(m.startsWith('./') ? require('path').join(W, m) : m)); /* (its own files: beside it, at the top) */
if (!L.half2float) L.half2float = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024); };
L.float2half = (v) => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 127 + 15, m = x & 0x7fffff; if (e <= 0) { if (e < -10) return s; m |= 0x800000; const t = 14 - e; return s | ((m >> t) + ((m >> (t - 1)) & 1)); } if (e >= 31) return s | 0x7c00; return s | (e << 10) | ((m >> 13) + ((m >> 12) & 1)); };
/* a PNG read (8-bit RGB or RGBA, not interlaced): { w, h, px RGBA } */
L.pngDecode = (b) => {
  const zlib = require('zlib'); let o = 8, w = 0, h = 0, ct = 0, depth = 0; const idat = [];
  while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; } else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; o += 12 + n; }
  if (depth !== 8 || ![2, 6].includes(ct)) throw new Error('PNG must be 8-bit RGB or RGBA');
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * 4), row = Buffer.alloc(w * bpp), prev = Buffer.alloc(w * bpp);
  for (let y = 0, p = 0; y < h; y++) { const f = raw[p++]; for (let x = 0; x < w * bpp; x++) { const a = x >= bpp ? row[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0, v = raw[p++]; let r; if (f === 0) r = v; else if (f === 1) r = v + a; else if (f === 2) r = v + up; else if (f === 3) r = v + ((a + up) >> 1); else { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); } row[x] = r & 255; }
    for (let x = 0; x < w; x++) { const q = (y * w + x) * 4; px[q] = row[x * bpp]; px[q + 1] = row[x * bpp + 1]; px[q + 2] = row[x * bpp + 2]; px[q + 3] = bpp === 4 ? row[x * bpp + 3] : 255; } row.copy(prev); }
  return { w, h, px };
};
module.exports = L;
