/* a stand-in for a head made from photos: a game head written out as OBJ + PNG, in centimetres, turned and moved (so lining it up is tested) */
const fs = require('fs'), L = require('./lib.js'), { readHead, readTex } = require('./head.js');
const who = process.argv[2] || 'lewis_hamilton', A = readHead(who), c = A.calls.find(x => x.lod === 0 && x.name === 'head_cutscene'), P = A.pos(c.vbs[0]), U = A.halves(c.vbs[3], 2), T = readTex(A, who + '_head_d');
const yaw = 0.35, cs = Math.cos(yaw), sn = Math.sin(yaw), out = ['# stand-in head'];
const used = [...new Set(c.tri)].sort((a, b) => a - b), at = new Map(used.map((v, i) => [v, i + 1]));
for (const v of used) { const x = P[v * 3], y = P[v * 3 + 1] - 1.55, z = P[v * 3 + 2]; out.push(`v ${((x * cs + z * sn) * 100 + 3).toFixed(4)} ${(y * 100 - 7).toFixed(4)} ${((-x * sn + z * cs) * 100 + 12).toFixed(4)}`); }
for (const v of used) out.push(`vt ${U[v * 2].toFixed(5)} ${(1 - U[v * 2 + 1]).toFixed(5)}`);
for (let i = 0; i < c.tri.length; i += 3) { const [a, b, d] = [c.tri[i], c.tri[i + 1], c.tri[i + 2]].map(v => at.get(v)); out.push(`f ${a}/${a} ${b}/${b} ${d}/${d}`); }
fs.writeFileSync('stand.obj', out.join('\n')); fs.writeFileSync('stand.png', L.pngEncode(T.px, T.w, T.h)); console.log('stand-in', who, used.length, 'vertices');
