/* the trial addon read back from its own files, as the game would, and drawn next to the original */
const fs = require('fs'), L = require('./lib.js'), { readHead, readTex } = require('./head.js'), G = require('./geo.js');
const who = process.argv[2] || 'male_ls766', base = process.argv[3] || 'out/pack/files';
const draw = (A) => { const tex = readTex(A, who + '_head_d'), parts = []; for (const c of A.calls.filter(c => c.lod === 0 && /^(head_cutscene|eyes|lashes)$/.test(c.name))) { const P = A.pos(c.vbs[0]), N = A.halves(c.vbs[1], 4), N3 = new Float32Array(P.length); for (let i = 0; i < N3.length / 3; i++) for (let k = 0; k < 3; k++) N3[i * 3 + k] = N[i * 4 + k]; parts.push({ P, T: c.tri, U: A.halves(c.vbs[3], 2), N: N3, tex: c.name === 'head_cutscene' ? tex : null, col: c.name === 'eyes' ? [235, 235, 230] : [40, 30, 25] }); } return parts; };
const A0 = readHead(who), A1 = readHead(who, base), p0 = draw(A0), p1 = draw(A1);
const rows = [0, 0.7, 1.45].map(a => G.sideBySide([G.render(p0, { a, w: 400, h: 500 }), G.render(p1, { a, w: 400, h: 500 })]));
const w = rows[0].w, h = rows[0].h; const px = Buffer.alloc(w * (h * 3 + 16) * 4, 255); let o = 0; for (const R of rows) { R.px.copy(px, o); o += R.px.length + 8 * w * 4; }
fs.writeFileSync('verify.png', L.pngEncode(px, w, h * 3 + 16)); console.log('ok');
