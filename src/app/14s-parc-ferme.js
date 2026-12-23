/* Pitwall — the parc fermé after the race. Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  The game's own parc fermé scene (read by parc-ferme.js: the people, their moves, the railings and boards, the
  cameras), put where this track has it and played after every car has crossed the line, in Broadcast mode and in the
  highlights, the extended highlights and the full race videos: the top three's cars and drivers, the next four rolling
  in, the team staff in their kit; the winner's card over it.
*/
const PF = { scenes: {}, kits: {}, hairK: 2.5, run: null, f: null };
/** The scene (nn '01' / '02'): its models, pictures, people (with their moves), things, cameras, cars, floor. Read once. */
function pfLoad(nn = '01') {
  return PF.scenes[nn] ||= (async () => {
    const r = await window.api.replay3d.parcScene(nn); if (!r?.ok) throw new Error(r?.error || 'No parc fermé');
    const L = r3Read(r), ab = r.bin.buffer, o = r.bin.byteOffset || 0;
    const geo = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.f(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.f(p.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(L.f(p.uv), 2)); if (p.sk) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(ab, o + p.sk[0], p.sk[1] / 2), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(L.u(p.wt), 4, true)); } g.setIndex(new THREE.BufferAttribute(L.i(p.idx), 1)); return g; };
    const models = {}; for (const [k, m] of Object.entries(r.models)) { const ib = m.rigid ? null : L.f(m.ib); models[k] = { k, bones: m.bones, rigid: !!m.rigid, inv: ib ? m.bones.map((_, n) => new THREE.Matrix4().fromArray(ib, n * 16)) : null, parts: m.parts.map(p => ({ name: p.name, g: geo(p), node: p.node })), mats: r.mats[k] || {} }; }
    const T = {}, tex = (n) => !n ? null : n in T ? T[n] : (T[n] = r.tex[n] ? r3Tex(L, r.tex[n]) : null);
    const moves = (mv) => ({ n: mv.n, still: mv.still, b: mv.b, q: new Int16Array(ab, o + mv.q[0], mv.q[1] / 2), pb: mv.pb, p: L.f(mv.p) });
    return { nn, models, tex, fmt: (n) => r.tex[n]?.fmt || null, mc: new Map(), people: r.people.map(p => ({ ...p, moves: moves(p.moves) })), things: r.things, cams: r.cams, cars: r.cars, floor: r.floor, n: r.n };
  })().catch(e => { delete PF.scenes[nn]; throw e; });
}
/** A team's kit pictures (team: the game's name for it, or null for the plain one): { own, t: { shirt, trousers, trainers, headphones } }. */
function pfKit(year, team) {
  const key = `${year}:${team || ''}`; return PF.kits[key] ||= (async () => {
    const r = await window.api.replay3d.parcKit(year, team || null); if (!r?.ok) throw new Error(r?.error || 'No kit'); const L = r3Read(r), t = {};
    for (const [k, x] of Object.entries(r.tex || {})) t[k] = r3Tex(L, x); return { own: !!r.own, t };
  })().catch(e => { delete PF.kits[key]; throw e; });
}
/** What a part of a model wears (kit: the team's, for the team kit's parts): a material, kept; null for a part with no picture (the lashes). */
function pfMat(S, mk, part, skin, kit) {
  const mt = S.models[mk].mats[part]; if (!mt) return null; const key = `${mk}|${part}|${skin}|${mt.kit ? kit?.key : ''}`; let m = S.mc.get(key); if (m) return m;
  const o = { skinning: skin, envMap: R3.env, envMapIntensity: 0.3, roughness: 0.8, metalness: 0 };
  if (mt.kit) { const slot = /headphone/.test(mt.kit) ? 'headphones' : mt.kit, t = kit?.t?.[slot] || null; o.map = t; o.color = new THREE.Color(t && kit.own ? 0xffffff : kit?.col || '#777'); if (!(t && kit.own)) o.color.convertSRGBToLinear(); }
  else {
    if (!mt.d) return null; o.map = S.tex(mt.d); if (!o.map) return null; if (mt.a) { o.alphaMap = S.tex(mt.a); o.alphaTest = 0.4; o.side = THREE.DoubleSide; }
    if (mt.col) { o.color = new THREE.Color(...mt.col.map(v => Math.min(1, v * PF.hairK))); o.roughness = 0.55; o.side = THREE.DoubleSide; if (!mt.a && /bc3|bc7/.test(S.fmt(mt.d) || '')) o.alphaTest = 0.4; } /* (hair: a grey picture tinted by the head's own colour; a picture with its own see-through where there's no other) */
  }
  m = new THREE.MeshStandardMaterial(o); S.mc.set(key, m); return m;
}
/** A model's nodes as groups, its parts on them: for things that don't bend (a phone, a cone, the floor). */
function pfRigid(S, mk) {
  const M = S.models[mk], g = new THREE.Group(), nodes = M.bones.map(b => { const x = new THREE.Group(); x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); return x; });
  M.bones.forEach((b, n) => (b.up >= 0 && b.up < n ? nodes[b.up] : g).add(nodes[n]));
  for (const p of M.parts) { const m = pfMat(S, mk, p.name, false, null); if (!m) continue; const x = new THREE.Mesh(p.g, m); x.castShadow = true; x.receiveShadow = true; (nodes[p.node] || g).add(x); }
  return g;
}
/** A person: everything they wear on one skeleton (the bones of all of it, matched by name), and what moves them. */
function pfPerson(S, P, kit) {
  const holder = new THREE.Group(), by = new Map(), up = new Map();
  for (const mk of P.wear) { const M = S.models[mk]; if (!M || M.rigid) continue; M.bones.forEach((b) => { if (by.has(b.n)) return; const x = new THREE.Bone(); x.name = b.n; x.position.fromArray(b.p); x.quaternion.fromArray(b.q); x.scale.fromArray(b.s); by.set(b.n, x); up.set(b.n, b.up >= 0 ? M.bones[b.up].n : null); }); }
  for (const [n, x] of by) { const u = up.get(n), p = u && by.get(u); (p && p !== x ? p : holder).add(x); }
  for (const mk of P.wear) {
    const M = S.models[mk]; if (!M) continue;
    if (M.rigid) { for (const p of M.parts) { const m = pfMat(S, mk, p.name, false, kit); if (!m) continue; const x = new THREE.Mesh(p.g, m); x.castShadow = true; (by.get(M.bones[p.node]?.n) || holder).add(x); } continue; }
    const sk = new THREE.Skeleton(M.bones.map(b => by.get(b.n)), M.inv);
    for (const p of M.parts) { const m = pfMat(S, mk, p.name, true, kit); if (!m) continue; const x = new THREE.SkinnedMesh(p.g, m); x.bind(sk, new THREE.Matrix4()); x.frustumCulled = false; x.castShadow = true; x.receiveShadow = true; holder.add(x); }
  }
  const mv = P.moves; return { P, g: holder, by, b: mv.b.map(n => by.get(n) || null), pb: mv.pb.map(n => by.get(n) || null), still: false };
}
/** A person as they are at picture f of the scene (30 a second). */
function pfPose(R, f) {
  const mv = R.P.moves, k = Math.max(0, Math.min(mv.n - 1, Math.round(f)));
  if (!R.still) { for (const [n, p, q] of mv.still) { const x = R.by.get(n); if (!x) continue; if (p) x.position.fromArray(p); if (q) x.quaternion.fromArray(q); } R.still = true; }
  const nb = R.b.length; for (let j = 0; j < nb; j++) { const x = R.b[j]; if (!x) continue; const i = (k * nb + j) * 4; x.quaternion.set(mv.q[i], mv.q[i + 1], mv.q[i + 2], mv.q[i + 3]).normalize(); }
  const np = R.pb.length; for (let j = 0; j < np; j++) { const x = R.pb[j]; if (!x) continue; const i = (k * np + j) * 3; x.position.set(mv.p[i], mv.p[i + 1], mv.p[i + 2]); }
}
/**
 * The whole scene, put where the game puts it at this track (place: its matrix), in the 3D view's world W.
 * o: { kits: { '1st', '2nd' } (each { own, t, col, key }), mix: [kits] for the other teams' people, cars: { '1st', '2nd', '3rd' } (groups),
 * arriving: [groups] (the next cars in, 4th to 7th) }. Returns { G, people, things, at(f) }.
 */
function pfStage(S, W, place, o) {
  const G = new THREE.Group(); G.matrixAutoUpdate = false; G.matrix.fromArray(place); W.S.add(G);
  const floor = pfRigid(S, S.floor); G.add(floor);
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const people = S.people.map(P => { const kit = P.side === '1st' ? o.kits['1st'] : P.side === '2nd' ? o.kits['2nd'] : P.side === '' ? o.mix[hash(P.id) % o.mix.length] : null; const R = pfPerson(S, P, kit); G.add(R.g); return R; });
  const things = S.things.map(T => { let g = null; if (!T.path?.length) return null; if (T.model) g = pfRigid(S, T.model); else if (T.car) { const c = o.arriving[T.car - 1]; if (c) g = c; } if (!g) return null; G.add(g); return { T, g }; }).filter(Boolean);
  for (const [k, g] of Object.entries(o.cars || {})) { const v = S.cars[k]; if (!g || !v) continue; g.position.set(v[0], v[1] - 0.28, v[2]); g.quaternion.set(v[3], v[4], v[5], v[6]); G.add(g); }
  const at = (f) => {
    for (const R of people) pfPose(R, f);
    for (const { T, g } of things) { const v = T.path[Math.max(0, Math.min(T.path.length - 1, Math.round(f)))]; g.position.set(v[0], v[1] - (T.car ? 0.28 : 0), v[2]); g.quaternion.set(v[3], v[4], v[5], v[6]); }
    G.updateMatrixWorld(true);
  };
  return { G, people, things, floor, at, dispose() { W.S.remove(G); } };
}
/** The camera of the scene (cam: 'cam01'...) at picture f, as a world matrix. */
function pfCam(S, place, cam, f) {
  const P = S.cams[cam], v = P[Math.max(0, Math.min(P.length - 1, Math.round(f)))];
  return new THREE.Matrix4().fromArray(place).multiply(new THREE.Matrix4().compose(new THREE.Vector3(v[0], v[1], v[2]), new THREE.Quaternion(v[3], v[4], v[5], v[6]), new THREE.Vector3(1, 1, 1))).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
}

/* ---- in the broadcast: put together for a race, played on a clock of its own ---- */
const PFX = { n: 449, fps: 30, cuts: [[0, 'cam01'], [200, 'cam02'], [290, 'cam01'], [370, 'cam03']], card: 0.8, bars: 0.45, roles: ['1st', '2nd', '3rd'] };
PFX.dur = PFX.n / PFX.fps;
/** Whether the parc fermé is being shown now (the race's graphics, names and engines off meanwhile). */
const pfOn = () => PF.f != null && (!!PF.film || (!!PF.run?.ok && PF.run.W === R3.world));
/**
 * The parc fermé of the race open in the 3D view (rp): the scene where this track puts it, the top three's cars and
 * drivers (in their own helmets, moving as the game's scene has them), the next four rolling in, the team staff in
 * their kit, and the winner's card. Made once a race; null where it can't be (no place for it at this track, or F1 25
 * not found).
 */
function pfPrep(rp) {
  const W = R3.world, key = `${rp?.data?.meta?.key || ''}:${W?.tid || ''}`; if (!rp || !W) return Promise.resolve(null);
  if (PF.run?.key === key) return PF.run.p; pfDrop();
  const run = PF.run = { key, W, ok: false }; run.p = (async () => {
    if (!W.parc) return null; const c = career(), s = rp.s, res = (s.weekends[rp.r.id]?.sessions?.[rp.k || 'R']?.results || []).filter(x => x.d).map(x => x.d); if (res.length < 3) return null;
    if (!DM_HQ.white) { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; DM_HQ.white = t; DM_HQ.ao.value = t; DM_HQ.res.value = new THREE.Vector2(1, 1); DM_HQ.w.value = new THREE.Vector3(); }
    DM_GRADE.value ||= new THREE.Vector4(0, 1.06, 1.22, 0.1);
    const S = await pfLoad('01'), year = s.year >= 2026 ? 2026 : 2025;
    const kitOf = async (d) => { const w = r3Who(c, s, d), game = w.root && w.root !== MYTEAM ? DM_SUITS[w.root] || null : null, col = teamColor(s, d) || '#888'; let k = null; try { k = await pfKit(year, game); } catch (e) { console.warn('parc fermé kit', e); } return { own: !!k?.own, t: k?.t || {}, col, key: (game || 'plain') + ':' + col }; };
    const kits = { '1st': await kitOf(res[0]), '2nd': await kitOf(res[1]) }, seen = new Set(), mix = []; for (const d of res) { const tid = teamOf(s, d)?.id; if (!tid || seen.has(tid)) continue; seen.add(tid); mix.push(await kitOf(d)); }
    if (PF.run !== run) return null;
    const clone = (d, helmet) => { const me = R3.drawn.find(q => q.c.id === d); if (!me) return null; const g = me.g.clone(true); g.visible = true; if (!helmet) g.traverse(o => { if (o.isMesh && Math.abs(o.position.y + 1.61) < 1e-4) o.visible = false; }); return g; };
    const ST = pfStage(S, W, W.parc, { kits, mix, cars: Object.fromEntries(PFX.roles.map((k, j) => [k, clone(res[j], false)])), arriving: [3, 4, 5, 6].map(j => res[j] && clone(res[j], true)) }); run.ST = ST; ST.G.visible = false;
    run.drv = []; for (let k = 0; k < 3; k++) { try { const M = await dmModel({ ...dmSpec(c, res[k], s), head: null, cap: false, pose: `pf01driver${PFX.roles[k]}-0`, anim: true }); if (PF.run !== run) { M.dispose(); return null; } await pfHelmet(M, res[k]); ST.G.add(M.G); run.drv.push(M); } catch (e) { console.warn('parc fermé driver', e); } }
    run.card = await pfCardFor(rp);
    if (PF.run !== run) return null; run.S = S; run.ok = true; R3.dirty = true; return run;
  })().catch(e => { console.warn('parc fermé', e); return null; }).finally(() => { run.done = true; R3.dirty = true; });
  return run.p;
}
/** Whether there'll be a parc fermé at this track: a place for it, and (once tried) the scene put together. */
function pfCan() { if (PF.film) return true; const W = R3.world, R = PF.run; return !!W?.parc && !(R && R.W === W && R.done && !R.ok); }
/** The winner's card for the race rp: made once (see pfCardPrep), null if it can't be. PF.card.P once it's ready. */
function pfCardFor(rp) {
  const key = rp?.data?.meta?.key; if (!key) return Promise.resolve(null); if (PF.card?.key === key) return PF.card.p; const me = PF.card = { key, P: null };
  me.p = (async () => { const s = rp.s, d = s.weekends[rp.r.id]?.sessions?.[rp.k || 'R']?.results?.[0]?.d; if (!d) return null; const P = await pfCardPrep(career(), s, d, activeRounds(s).findIndex(r => r.id === rp.r.id)); me.P = P; return P; })().catch(e => { console.warn('winner card', e); return null; });
  return me.p;
}
/**
 * The parc fermé filmed beforehand for the race rp (Broadcast mode's opening makes it, so it plays without a hitch
 * whatever the computer): { fps, w, h, frames }, or null where there's none. Kept on this PC; made again if the top
 * three's drivers are dressed differently.
 */
async function pfFilm(rp, w, h, say) {
  const s = rp.s, res = (s.weekends[rp.r.id]?.sessions?.[rp.k || 'R']?.results || []).slice(0, 3).map(x => x.d), c = career(); if (res.length < 3 || !R3.world?.parc) return null;
  const look = res.map(d => JSON.stringify(dmCfg().list?.[bodyKey(c, d)] || '')).join('|'); let hsh = 2166136261; for (const ch of look) { hsh ^= ch.charCodeAt(0); hsh = Math.imul(hsh, 16777619); }
  return op3Keep(`pf:1:${rp.data.meta.key}:${R3.world.tid}:${w}x${h}:${(hsh >>> 0).toString(36)}`, async () => {
    say?.('Getting the parc fermé ready…'); const R = await pfPrep(rp); if (!R?.ok) return null; const was = R3.R.getPixelRatio();
    try {
      R3.R.setPixelRatio(1); R3.R.setSize(w, h, false); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix();
      const frames = await op3Film(PFX.n, w, h, (g, f) => { PF.f = f; pfDraw(0); g.drawImage(R3.R.domElement, 0, 0, w, h); }, (f) => say?.(`Pre-rendering the parc fermé… ${Math.round(f * 100)}%`));
      return { fps: PFX.fps, w, h, frames };
    } finally { PF.f = null; R3.R.setPixelRatio(was); r3Size(); pfDrop(); R3.dirty = true; } /* (filmed: the scene itself isn't needed any more) */
  });
}
/** The parc fermé put away (another race, or the 3D view gone). */
function pfDrop() { const R = PF.run; PF.run = null; PF.f = null; if (!R) return; for (const M of R.drv || []) { R.ST?.G.remove(M.G); M.dispose(); } R.ST?.dispose(); R3.el?.classList.remove('pf-on'); }
/** A driver of the celebration (dmModel) in their own helmet: the one the replay gives them (r3Helmet), in place of the plain black one, on their head as it moves (see pfFrame). */
async function pfHelmet(M, d) {
  const me = R3.drawn.find(q => q.c.id === d); if (!me) return; let H; try { H = await r3Helmet(me.c); } catch (e) { console.warn('parc fermé helmet', e); return; }
  M.G.traverse(o => { if (o.isMesh && /^(helmet|visor)$/.test(o.name)) o.visible = false; });
  const g = new THREE.Group(); g.matrixAutoUpdate = false; for (const x of H) { const q = new THREE.Mesh(x.g[0], x.m); q.castShadow = true; q.receiveShadow = true; g.add(q); } M.G.add(g); M.helmet = g;
}
/** Everything in the scene as it is at frame f. */
function pfFrame(R, f) {
  R.ST.at(f); for (const M of R.drv) { dmPoseAt(M, f); const h = dmHeadAt(M, f); if (M.helmet && h) { M.helmet.matrix.fromArray(h); M.helmet.matrixWorldNeedsUpdate = true; } }
}
/** The 3D view's picture while the parc fermé is on (PF.f: the frame): the scene through the game's own cameras, cut where the game cuts. True if drawn. */
function pfDraw(dt) {
  const on = pfOn(); R3.el?.classList.toggle('pf-on', on); const R = PF.run; if (R?.ST) R.ST.G.visible = on && !PF.film; if (!on) return false;
  if (PF.film) { sndDraw(dt); return true; } /* (filmed beforehand: the pictures go over the view, see tbEndDraw) */
  const W = R3.world, cam = R3.camera, f = Math.max(0, Math.min(PFX.n - 1, PF.f)); let cn = PFX.cuts[0][1]; for (const [a, k] of PFX.cuts) if (f >= a) cn = k;
  for (const q of R3.drawn) { q.g.visible = false; if (q.trail) q.trail.visible = false; } for (const x of DRV.meshes.values()) x.mesh.visible = false; for (const r of CREW.rigs || []) r.g.visible = false; if (SC3.on?.g) SC3.on.g.visible = false;
  pfFrame(R, f); const M = pfCam(R.S, W.parc, cn, f); cam.matrixAutoUpdate = false; cam.matrixWorld.copy(M); cam.matrixWorldInverse.copy(M).invert(); cam.fov = 39; cam.zoom = 1; cam.near = 0.05; cam.far = 4000; cam.updateProjectionMatrix();
  const at = new THREE.Vector3().setFromMatrixPosition(M), sh = 40; r3Light(W, at, sh); if (W.sh !== sh) { W.sh = sh; Object.assign(W.sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh }); W.sun.shadow.camera.updateProjectionMatrix(); }
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const g of W.groups) g.x.visible = fr.intersectsSphere(g.b) && g.b.center.distanceTo(at) - g.b.radius < 900; if (W.scn) scnDraw(W, cam, fr, 30, sh);
  R3.R.render(W.S, cam); cam.matrixAutoUpdate = true; sndDraw(dt); return true;
}
/**
 * What goes over the picture around the parc fermé, on the video's clock at (s): Z { at (when it starts), dur, end
 * (when the results start, or null) }. The red bars across into it and out of it, and into the results; the winner's
 * card over the scene. True if anything was drawn.
 */
function pfOver(g, W, H, Z, at) {
  const card = PF.card?.P, X = PFX.bars, u = at - Z.at; let any = false;
  if (u >= -X && u < 0) { bcBars(g, W, H, (u + X) / X, '#e10600', '#e10600'); return true; }
  if (u >= 0 && u < Z.dur) { if (card) { pfCardDraw(g, W, H, card, u - PFX.card); any = true; } if (u < X) { bcBarsBack(g, W, H, u / X, '#e10600', '#e10600'); any = true; } if (Z.end != null && u > Z.dur - X) { bcBars(g, W, H, (u - (Z.dur - X)) / X, '#e10600', '#e10600'); any = true; } return any; }
  if (Z.end != null && at >= Z.end && at < Z.end + X) { bcBarsBack(g, W, H, (at - Z.end) / X, '#e10600', '#e10600'); return true; }
  return false;
}

/* ---- the race winner's card: bottom right, small and upright (copied from the broadcast's own) ---- */
/*
  In with a halftone wipe from the bottom left onto a dark red card; RACE WINNER between the branding's red bars; it
  settles to charcoal with faint bands, the words shrink and drop away, and the driver drops in over their own number in
  the team's colour and a faint chequered flag; their first name written on, the surname in the team's colour; then a
  white RACE WINNER header and the picture closer, head and shoulders; out with a quick fade.
*/
async function pfCardPrep(c, s, id, ri) {
  const b = await gfxBody(c, id, wearing(s, ri)); const box = b && await gfxBodyBox(b.url); if (!box) return null; const im = box.im;
  // the head's middle: the visible pixels in the top 7% of the figure
  const W0 = im.naturalWidth || im.width, H0 = im.naturalHeight || im.height, sc = Math.min(1, 400 / Math.max(W0, H0)), cv = document.createElement('canvas'); cv.width = Math.round(W0 * sc); cv.height = Math.round(H0 * sc);
  const x = cv.getContext('2d'); x.drawImage(im, 0, 0, cv.width, cv.height); const d = x.getImageData(0, 0, cv.width, cv.height).data; let sx = 0, n = 0;
  const ya = Math.round(box.y * sc), yb = Math.round((box.y + box.h * 0.07) * sc); for (let yy = ya; yy < yb; yy++) for (let xx = 0; xx < cv.width; xx++) if (d[(yy * cv.width + xx) * 4 + 3] > 100) { sx += xx; n++; }
  const nm = dName(s, id) || '', parts = nm.split(' '), num = R3.drawn?.find(q => q.c.id === id)?.c.num ?? s.drivers[id]?.number;
  return { im, box, headX: n ? sx / n / sc : box.x + box.w / 2, first: parts.slice(0, -1).join(' '), last: (lastName(nm) || parts[parts.length - 1] || '').toUpperCase(), tc: teamColor(s, id) || '#888', num: num != null ? String(num) : '' };
}
const pfE = (v) => { v = Math.max(0, Math.min(1, v)); return 1 - Math.pow(1 - v, 3); }, pfL = (v) => Math.max(0, Math.min(1, v));
function pfCardDraw(g, Wp, Hp, P, u) {
  if (!P || u < 0 || u > 10.4) return; const k = Math.min(Wp / 1280, Hp / 720), w = Math.round(170 * k), h = Math.round(286 * k), x0 = Math.round(Wp - 64 * k - w), y0 = Math.round(Hp - 36 * k - h);
  const CV = PF.cv ||= { L: document.createElement('canvas'), M: document.createElement('canvas') }; CV.L.width = w; CV.L.height = h; const L = CV.L.getContext('2d');
  const F = tbFont(), FF = tbFirstFont(), fit = (txt, size, weight, max, fam) => { let z = size; L.font = weight + ' ' + z + 'px ' + (fam || F); while (z > 6 && L.measureText(txt).width > max) { z -= 1; L.font = weight + ' ' + z + 'px ' + (fam || F); } return z; };
  // the card: dark red at first, then charcoal, with faint diagonal bands
  L.fillStyle = `rgba(27,28,36,${0.82 + 0.14 * pfL(u / 0.6)})`; L.fillRect(0, 0, w, h);
  const red = 1 - pfE((u - 0.2) / 0.5); if (red > 0) { const gr = L.createLinearGradient(0, 0, w, h); gr.addColorStop(0, `rgba(120,20,30,${0.85 * red})`); gr.addColorStop(1, `rgba(60,12,20,${0.7 * red})`); L.fillStyle = gr; L.fillRect(0, 0, w, h); }
  L.save(); L.fillStyle = 'rgba(255,255,255,0.025)'; for (let i = -2; i < 5; i++) { const bx = i * w * 0.42; L.beginPath(); L.moveTo(bx + w * 0.5, 0); L.lineTo(bx + w * 0.72, 0); L.lineTo(bx + w * 0.22 - w * 0.3, h); L.lineTo(bx - w * 0.3, h); L.fill(); } L.restore();
  // the chequered flag, waving, strongest at the top
  const ch = pfE((u - 1.6) / 0.8); if (ch > 0) { const q = w * 0.17; L.save(); L.globalAlpha = ch;
    for (let r = -1; r < 7; r++) for (let cc = -1; cc < 7; cc++) { if ((r + cc) % 2) continue; const wv = (px, py) => [px + Math.sin(py / h * 4 + 1) * q * 0.25, py + Math.sin(px / w * 3.5) * q * 0.35]; const xa = cc * q, ya = r * q;
      const p = [wv(xa, ya), wv(xa + q, ya), wv(xa + q, ya + q), wv(xa, ya + q)], fade = Math.max(0.12, 1 - (ya + q / 2) / (h * 0.8)); L.fillStyle = `rgba(255,255,255,${0.075 * fade})`; L.beginPath(); L.moveTo(p[0][0], p[0][1]); for (const v of p.slice(1)) L.lineTo(v[0], v[1]); L.fill(); }
    L.restore(); }
  // the branding's red bars of the opening, behind the driver (upright, their inner ends cut)
  const sl = 1 - pfE((u - 1.75) / 0.5); if (sl > 0) { const sh = pfE((u - 1.2) / 0.3), qc = w * 0.042, bar = (ya, yb) => { L.save(); L.globalAlpha = sl; bcBrandBars(L, w / 2, qc, [[ya, yb, ya > 0 ? 1 : 0, yb < h ? 1 : 0]]); L.restore(); };
    bar(0, h * (0.31 + 0.12 * sh)); bar(h * (0.66 + 0.1 * sh), h); }
  // the driver's own number, in the team's colour, dropping in with them
  const dr = pfE((u - 1.45) / 0.35); if (dr > 0 && P.num) { L.save(); L.globalAlpha = 0.8; L.fillStyle = P.tc; L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit(P.num, Math.round(h * 0.7), 900, w * 0.95); L.font = `900 ${z}px ${F}`; L.fillText(P.num, w * 0.5, h * 0.5 - (1 - dr) * h); L.restore(); }
  // the driver: full body first, then head and shoulders
  const sw = pfE((u - 5.25) / 0.3), B = P.box;
  if (dr > 0 && sw < 1) { const fh = h * 0.83, sc2 = fh / B.h, fw = B.w * sc2, fx = w * 0.5 - (P.headX - B.x) * sc2, fy = h * 0.065 - (1 - dr) * h * 1.05; L.save(); L.globalAlpha = 1 - sw; L.drawImage(P.im, B.x, B.y, B.w, B.h, fx, fy, fw, fh); L.restore(); }
  if (sw > 0) { const ih = B.h * 0.3, iw = ih * (w / (h * 0.66)), ix = P.headX - iw / 2, iy = B.y - B.h * 0.015; L.save(); L.globalAlpha = sw; L.drawImage(P.im, ix, iy, iw, ih, 0, h * 0.18, w, h * 0.66); L.restore(); }
  // the dark foot of the card under the name
  if (dr > 0) { const gr = L.createLinearGradient(0, h * 0.66, 0, h); gr.addColorStop(0, 'rgba(22,23,30,0)'); gr.addColorStop(0.55, 'rgba(22,23,30,.85)'); gr.addColorStop(1, 'rgba(22,23,30,.95)'); L.fillStyle = gr; L.fillRect(0, h * 0.66, w, h * 0.34); }
  // RACE WINNER of the opening: shrinks, then drops away
  if (sl > 0) { const sh = pfE((u - 1.2) / 0.3), out = pfE((u - 1.45) / 0.22), ty = h * (0.47 + 0.08 * sh) + out * h * 0.6, ts = 1 - 0.28 * sh;
    if (out < 1) { L.save(); L.translate(w / 2, ty); L.scale(ts, ts); L.fillStyle = '#fff'; L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit('WINNER', Math.round(w * 0.2), 900, w * 0.74); L.font = `900 ${z}px ${F}`; L.fillText('RACE', 0, -z * 0.48); L.fillText('WINNER', 0, z * 0.48); L.restore(); } }
  // the name: the surname rising from the foot, the first name written on in script
  const nu = pfE((u - 2.5) / 0.35); if (nu > 0) { L.save(); L.beginPath(); L.rect(0, 0, w, h); L.clip(); const zs = fit(P.last, Math.round(w * 0.17), 900, w * 0.7); L.font = `900 ${zs}px ${F}`; L.fillStyle = mixHex(P.tc, '#FFFFFF', 0.08); L.textAlign = 'center'; L.textBaseline = 'alphabetic'; L.fillText(P.last, w * 0.55, h * 0.945 + (1 - nu) * h * 0.12); L.restore();
    const wr = pfL((u - 2.65) / 0.45); if (wr > 0 && P.first) { L.save(); L.beginPath(); L.rect(0, 0, w * 0.1 + w * 0.9 * wr, h); L.clip(); L.translate(w * 0.17, h * 0.875); L.rotate(-0.12); const zf = fit(P.first, Math.round(w * 0.16), 400, w * 0.6, FF); L.font = `400 ${zf}px ${FF}`; L.fillStyle = '#fff'; L.shadowColor = 'rgba(0,0,0,.6)'; L.shadowBlur = 4 * k; L.textAlign = 'left'; L.fillText(P.first, 0, 0); L.restore(); } }
  // the white RACE WINNER header, dropping in from the top
  const hd = pfE((u - 5.3) / 0.25); if (hd > 0) { const hh = h * 0.155, hy = -hh + hd * hh; L.save(); L.beginPath(); L.rect(0, 0, w, h); L.clip(); L.fillStyle = '#f4f4f6'; L.fillRect(0, hy, w, hh); L.fillStyle = '#15151b'; L.textAlign = 'center'; L.textBaseline = 'middle'; const z = fit('WINNER', Math.round(hh * 0.4), 900, w * 0.8); L.font = `900 ${z}px ${F}`; L.fillText('RACE', w / 2, hy + hh * 0.3); L.fillText('WINNER', w / 2, hy + hh * 0.72); L.restore(); }
  // in: the halftone wipe
  if (u < 0.32) { CV.M.width = w; CV.M.height = h; const M = CV.M.getContext('2d'), sp = 5 * k, f = u / 0.27 * 1.35; M.fillStyle = '#000';
    for (let yy = sp / 2; yy < h + sp; yy += sp) for (let xx = sp / 2; xx < w + sp; xx += sp) { const d = (xx / w + (1 - yy / h)) / 2, a = (f - d) / 0.35; if (a <= 0) continue; if (a >= 1) { M.fillRect(xx - sp / 2, yy - sp / 2, sp + 0.5, sp + 0.5); continue; } M.beginPath(); M.arc(xx, yy, sp * 0.72 * a, 0, Math.PI * 2); M.fill(); }
    L.globalCompositeOperation = 'destination-in'; L.drawImage(CV.M, 0, 0); L.globalCompositeOperation = 'source-over'; }
  g.save(); g.globalAlpha = 1 - pfL((u - 10.2) / 0.15); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10 * k; g.drawImage(CV.L, x0, y0); g.restore();
}

/* ---- in a video: a part of its own after the race, before the results ---- */
/** Adds the parc fermé to a video's parts (after the race's last, whose race clock it holds). */
function pfAddPart(parts, extra = {}) {
  const z = parts[parts.length - 1]; if (!z || z.gfx) return; parts.push({ ...extra, key: z.key, si: z.si, rid: z.rid, k: z.k, i: z.i, from: z.to, to: z.to + PFX.dur, at: z.at + z.to - z.from, pf: true, hold: true, label: '' });
}
/** Where a video's parc fermé is: { at, dur, end } (see pfOver), or null. */
function pfZone(C) { const p = C?.parts?.find(x => x.pf); return p ? { at: p.at, dur: PFX.dur, end: C.end?.at ?? null } : null; }
/** Gets a video's parc fermé ready, its race in view; where there can't be one (no place for it at the track), its part is taken out. */
async function pfClipPrep(C) {
  const k = C.parts.findIndex(x => x.pf); if (k < 0) return; const p = C.parts[k]; if (p.key && p.key !== RP?.data?.meta?.key) clipTo(p.at); if (!await clipReady(C)) return;
  if (typeof tbPlan === 'function' && typeof tbChampPrep === 'function' && !RP.data.meta.lapByLap) await tbChampPrep(tbPlan(RP) && RP); /* (a race that decides the title: the world champion's card ready too) */
  const R = await pfPrep(RP); if (R || R3.clip !== C) return;
  C.parts.splice(k, 1); for (const q of C.parts.slice(k)) q.at -= PFX.dur; C.dur -= PFX.dur; if (C.end) C.end.at -= PFX.dur;
}
