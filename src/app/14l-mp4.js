/* Pitwall — MP4 files from encoded video and sound. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  The saved videos are drawn a picture at a time and encoded with the browser's own encoders (WebCodecs: H.264 pictures,
  AAC sound); this puts what they make into an MP4 file. The pictures and sound are kept as they come (the browser keeps
  big ones on disk), and the file is put together at the end: the header, the pictures, the sound, then the index of
  where each one is.
*/
/** An MP4 file being made. v: { w, h, fps, desc (the encoder's avcC) }; a: { rate, ch, desc (AAC's AudioSpecificConfig) } or null. */
function mp4Writer(v, a) {
  const V = { sizes: [], keys: [], blobs: [] }, A = { sizes: [], durs: [], blobs: [] };
  return {
    /** A picture: its bytes, and whether it starts a new run (a key picture). In the order they're shown. */
    video(bytes, key) { V.blobs.push(new Blob([bytes])); V.sizes.push(bytes.byteLength); if (key) V.keys.push(V.sizes.length); },
    /** A piece of the sound and how many samples it holds. */
    audio(bytes, n) { A.blobs.push(new Blob([bytes])); A.sizes.push(bytes.byteLength); A.durs.push(n); },
    get frames() { return V.sizes.length; },
    /** The file. */
    finish() {
      const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], u16 = (n) => [(n >> 8) & 255, n & 255], u64 = (n) => [...u32(Math.floor(n / 2 ** 32)), ...u32(n >>> 0)], str = (s) => [...s].map(c => c.charCodeAt(0));
      const box = (t, ...b) => { const body = b.flat(Infinity); return [...u32(body.length + 8), ...str(t), ...body]; }, full = (t, ver, fl, ...b) => box(t, ver, (fl >> 16) & 255, (fl >> 8) & 255, fl & 255, ...b);
      const mat = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].flatMap(u32);
      const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
      const vBytes = V.sizes.reduce((x, y) => x + y, 0), aBytes = A.sizes.reduce((x, y) => x + y, 0), head = ftyp.length + 16; let at = head;
      const vOff = V.sizes.map(s => { const o = at; at += s; return o; }), aOff = A.sizes.map(s => { const o = at; at += s; return o; });
      const vDur = V.sizes.length * 1000, vScale = v.fps * 1000, msV = Math.round(V.sizes.length / v.fps * 1000), aN = A.durs.reduce((x, y) => x + y, 0), msA = a ? Math.round(aN / a.rate * 1000) : 0, ms = Math.max(msV, msA);
      const tkhd = (id, dur, vol, w, h) => full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(dur), u32(0), u32(0), u16(0), u16(0), u16(vol), u16(0), mat, u32(w << 16), u32(h << 16));
      const mdhd = (scale, dur) => full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(dur), u16(0x55c4), u16(0));
      const hdlr = (t, name) => full('hdlr', 0, 0, u32(0), str(t), u32(0), u32(0), u32(0), str(name), 0);
      const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1)));
      const runs = (L) => { const out = []; for (const d of L) { const r = out[out.length - 1]; if (r && r[1] === d) r[0]++; else out.push([1, d]); } return out; };
      const table = (sizes, offs, stts, extra = []) => box('stbl', ...extra.slice(0, 1), full('stts', 0, 0, u32(stts.length), stts.map(([n, d]) => [u32(n), u32(d)])), ...extra.slice(1), full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)), full('stsz', 0, 0, u32(0), u32(sizes.length), sizes.map(u32)), full('co64', 0, 0, u32(offs.length), offs.map(u64)));
      const desc = (tag, body) => [tag, body.length, ...body];
      const vTrak = box('trak', tkhd(1, msV, 0, v.w, v.h), box('mdia', mdhd(vScale, vDur), hdlr('vide', 'VideoHandler'), box('minf', full('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)), dinf,
        table(V.sizes, vOff, [[V.sizes.length, 1000]], [full('stsd', 0, 0, u32(1), box('avc1', [0, 0, 0, 0, 0, 0], u16(1), new Array(16).fill(0), u16(v.w), u16(v.h), u32(0x00480000), u32(0x00480000), u32(0), u16(1), new Array(32).fill(0), u16(0x18), u16(0xffff), box('avcC', [...new Uint8Array(v.desc)]))), full('stss', 0, 0, u32(V.keys.length), V.keys.map(u32))]))));
      const asc = a ? [...new Uint8Array(a.desc)] : [];
      const aTrak = a && A.sizes.length ? box('trak', tkhd(2, msA, 0x0100, 0, 0), box('mdia', mdhd(a.rate, aN), hdlr('soun', 'SoundHandler'), box('minf', full('smhd', 0, 0, u16(0), u16(0)), dinf,
        table(A.sizes, aOff, runs(A.durs), [full('stsd', 0, 0, u32(1), box('mp4a', [0, 0, 0, 0, 0, 0], u16(1), u32(0), u32(0), u16(a.ch), u16(16), u16(0), u16(0), u32(a.rate << 16),
          full('esds', 0, 0, desc(3, [...u16(2), 0, ...desc(4, [0x40, 0x15, 0, 0, 0, ...u32(256000), ...u32(192000), ...desc(5, asc)]), ...desc(6, [2])]))))])))) : [];
      const moov = box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0), mat, new Array(24).fill(0), u32(3)), vTrak, aTrak);
      const mdat = [...u32(1), ...str('mdat'), ...u64(16 + vBytes + aBytes)];
      return new Blob([new Uint8Array(ftyp), new Uint8Array(mdat), ...V.blobs, ...A.blobs, new Uint8Array(moov)], { type: 'video/mp4' });
    },
  };
}
