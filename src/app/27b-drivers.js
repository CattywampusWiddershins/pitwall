/* Pitwall — Drivers' pictures from F1 25: a head, a team's race suit and a stance from the game on this PC, drawn as a full-body picture and a chest-up one, and the Editor's Driver tab. Part of the renderer. */
'use strict';
/*
  driver-models.js (the main process) reads the models and puts them in their stance; this draws them. Every picture is
  made the first time it is needed and kept as a file in the data folder, so the save only holds the choices:
  state.driverModels = { on, pose, list: { driver: { head, pose, off } } }.

  The suit is never picked: it comes from the career. A driver wears the team they drove for in the season (and at the
  race) being shown, in that year's suit: the game has 2024, 2025 and 2026, so earlier years wear 2024's and later ones
  2026's. Teams the game has no suit for (My Team, yours, the old names) get the game's plain suit in their colours.
  wearing() says when, or which move is being announced: a driver announced by a new team wears its colours in the
  announcement, and goes on in their own until they have actually moved.

  A driver the game has no face for wears a black helmet.
*/
const DM = { opt: null, optWait: null, pics: new Map(), q: [], busy: false, R: null, env: null, tab: null, cur: null, wait: null, jobs: 0 };
const DM_V = 1; // the look of the pictures: raised, they're made again
const dmApi = () => window.api?.drivers || window.__dmStub || null; // (__dmStub: the browser copy's stand-in, for testing)
const dmCfg = () => state.driverModels || {};
const dmSet = () => { const d = (state.driverModels ||= { on: false }); d.list ||= {}; return d; };
const DM_POSES = [['happy_pose03_idle01', 'Hands crossed'], ['happy_pose02_idle01', 'Hands on hips'], ['happy_pose05_idle01', 'Hands behind the back'], ['happy_pose07_idle01', 'Turned, hands together'], ['happy_pose01_idle01', 'Arms by the side'], ['happy_pose04_idle01', 'Arms folded'], ['happy_pose06_idle01', 'Turned, rubbing hands'], ['happy_pose08_idle01', 'Thinking']];
const DM_POSE = DM_POSES[0][0];

// ---- who looks like whom
const dmPlain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z]/g, '');
const DM_SAME = { carlossainz: 'carlos_sainz-jr', kimiantonelli: 'andrea-kimi_antonelli', alexanderalbon: 'alex_albon', zhouguanyu: 'guanyu_zhou', emersonfittipaldijr: 'emmo_fittipaldi-jr', calliemayer: 'callie_mayer_malerig', alexanderdunne: 'alex_dunne', andreakimiantonelli: 'andrea-kimi_antonelli', josepmariamarti: 'pepe_marti', nyckdevries: null };
const dmName = (c, id) => id === PLAYER_ID ? `${c?.profile.first || ''} ${c?.profile.last || ''}` : anyName(id);
/** The game's own head for a driver, by name, or null. */
function dmHeadOf(name) { const k = dmPlain(name); if (!k || !DM.opt) return null; const h = k in DM_SAME ? DM_SAME[k] : DM.opt.byName[k]; return h && DM.opt.heads.includes(h) ? h : null; }
const dmIsMade = (h) => /^(male|female)_ls/.test(h);
/** A head's name for people: "Lando Norris", "Face 12". */
function dmHeadName(h) {
  if (!h) return 'Black helmet'; if (dmIsMade(h)) return `${h.startsWith('f') ? 'Woman' : 'Man'} ${DM.opt.heads.filter(x => dmIsMade(x) && x[0] === h[0]).indexOf(h) + 1}`;
  return h.replace(/_malerig$/, '').replace(/-jr$/, '').split(/[_-]/).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

// ---- which team, when
/**
 * A season as it was at one race (ri: the round's index, -1 before the first) or as a transfer announces it (tr): for
 * the picture lookups only (bodyFor, headOf, portrait, avatar…), which then dress each driver for that moment.
 */
const _wear = new WeakMap();
function wearing(s, ri = null, tr = null) {
  if (!s || (ri == null && !tr)) return s; let m = _wear.get(s); if (!m || m.gen !== renderGen) _wear.set(s, m = { gen: renderGen, of: new Map() });
  const k = tr ? 't' + tr.id : ri; if (m.of.has(k)) return m.of.get(k);
  const o = Object.create(s); if (ri != null) o._ri = ri;
  if (tr) { o._ri = tr.at - 1; o._wear = {}; for (const st of tr.steps) if (st.kind === 'move' && st.to && !['free', 'retire', 'pending'].includes(st.to)) o._wear[st.driver] = st.to; }
  m.of.set(k, o); return o;
}
/** A season with another line-up's seats (next year's grid): everyone in the team they'll drive for. */
function wearingTeams(s, teams, year) { const o = Object.create(s); o._wear = {}; o._wearTeams = teams; o._year = year; for (const t of teams) for (const d of t.drivers || []) if (d) o._wear[d] = t.id; return o; }
/** The team a driver wears in a season, and its year: { t, year }. Without a seat then: the last team they had, else their next. */
function dmTeam(c, s, id) {
  const w = s._wear?.[id]; if (w) return { t: s._wearTeams?.find(t => t.id === w) || s.teams.find(t => t.id === w) || teamMeta(c, w), year: s._year || s.year };
  const t = (s._ri != null ? teamAt(s, id, s._ri) : null) || teamOf(s, id); if (t) return { t, year: s.year };
  const i = s.index ?? c.seasons.length - 1;
  for (let j = i - 1; j >= 0; j--) { const x = teamOf(c.seasons[j], id); if (x) return { t: x, year: c.seasons[j].year }; }
  for (let j = i + 1; j < c.seasons.length; j++) { const x = teamOf(c.seasons[j], id); if (x) return { t: x, year: c.seasons[j].year }; }
  return null;
}
const DM_SUITS = { redbull: 'redbull', mclaren: 'mclaren', ferrari: 'ferrari', mercedes: 'mercedes', williams: 'williams', haas: 'haas', alpine: 'renault', aston: 'forceindia', rb: 'tororosso', sauber: 'sauber', audi: 'sauber', cadillac: 'cadillac', konnersport: 'konnersport' };
const DM_SECOND = { renault: '#15151E', forceindia: '#FFFFFF', racingpoint: '#FFFFFF', manor: '#1F4FA3' };
/** A team's suit that year: { suit } (the game's) or { design, colors, logo } (the plain one, painted). */
function dmSuit(c, t, year) {
  const f = DM_SUITS[t.id]; const old = year < 2024 && ((t.id === 'rb' && /toro|tauri/i.test(t.name)) || (t.id === 'sauber' && !/kick|stake/i.test(t.name)));
  if (f && !old) {
    const y = Math.max(2024, Math.min(2026, year)); const have = [2024, 2025, 2026].filter(n => DM.opt.suits.includes(`${n}-${f}`)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
    if (have.length) return { suit: `${have[0]}-${f}` };
  }
  const mine = t.id === MYTEAM, own = mine || !!c?.customTeams?.[t.id]; const c1 = (mine && c.myTeam?.color) || t.color || '#5E6A82';
  const c2 = (mine ? c.myTeam?.color2 : c?.customTeams?.[t.id]?.color2) || DM_SECOND[t.id] || (old ? (/toro/i.test(t.name) ? '#C8102E' : '#FFFFFF') : D.TEAM_BIO[t.id]?.color2) || '#FFFFFF';
  return { suit: null, design: (mine && DM.opt.designs.includes(c.myTeam?.suit) && c.myTeam.suit) || DM_DESIGN, colors: [c1, c2], logo: own || !f ? teamLogoUrl(c, t.id) : null };
}
const DM_DESIGN = 'tier01_livery76';
const dmHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const _dmLogo = new Map(); const dmLogoKey = (u) => { if (!u) return ''; if (!_dmLogo.has(u)) _dmLogo.set(u, dmHash(u)); return _dmLogo.get(u); };
/** What a driver's picture is made of: { head, suit | design, colors, logo, pose, key }, or null. */
function dmSpec(c, id, s, with_ = null) {
  if (!DM.opt) return null; const T = dmTeam(c, s, id); if (!T) return null;
  const L = with_ || dmCfg().list?.[bodyKey(c, id)] || {}; if (L.off) return null;
  const head = L.head === 'helmet' ? null : L.head && DM.opt.heads.includes(L.head) ? L.head : dmHeadOf(dmName(c, id));
  return dmKeyed({ head, ...dmSuit(c, T.t, T.year), pose: L.pose || dmCfg().pose || DM_POSE });
}
function dmKeyed(sp) { sp.key = [sp.head || 'helmet', sp.suit || `${sp.design}-${dmHash(sp.colors.join() + dmLogoKey(sp.logo))}`, sp.pose.replace('_idle01', ''), 'v' + DM_V].join('~'); return sp; }

// ---- the pictures
/** Reads once what the game (or, on a phone, the computer) has. */
function dmOptions() {
  if (DM.opt || !dmApi()) return Promise.resolve(DM.opt);
  return DM.optWait ||= dmApi().options().then(r => {
    DM.optWait = null; if (!r?.ok) { DM.err = r; return null; }
    r.byName = {}; for (const h of r.heads) if (!dmIsMade(h)) r.byName[dmPlain(h.replace(/_malerig$/, '').replace(/-jr$/, 'jr'))] = h;
    DM.opt = r; DM.err = null; return r;
  }).catch(() => { setTimeout(() => { DM.optWait = null; }, 15000); return null; });
}
/**
 * A driver's picture from the game for a season (see wearing): { url, head, look } — the full body and the chest-up — or
 * null when this is off, or still being made: the page is drawn again when it's there.
 */
function modelPic(c, id, s) {
  if (!dmCfg().on || !c || !id || !dmApi()) return null; s ||= curSeason(); if (!s) return null;
  if (!DM.opt) { dmOptions().then(o => { if (o) dmRefresh(); }); return null; }
  const sp = dmSpec(c, id, s); return sp && dmGet(sp);
}
/** The same, waited for (the graphics and videos). */
async function modelPicReady(c, id, s) {
  if (!dmCfg().on || !c || !id || !dmApi()) return null; s ||= curSeason(); if (!s || !await dmOptions()) return null;
  const sp = dmSpec(c, id, s); if (!sp) return null; dmGet(sp); const e = DM.pics.get(sp.key); return (await e.done) || null;
}
function dmGet(sp) {
  let e = DM.pics.get(sp.key); if (e && !(e.failed && Date.now() - e.failed > 60000)) return e.pic || null;
  DM.pics.set(sp.key, e = { pic: null }); e.done = (async () => {
    try {
      const [a, b] = await Promise.all([dmApi().picture(sp.key), dmApi().picture(sp.key + '~h')]);
      if (a?.length && b?.length) e.pic = dmPic(a, b); else if (dmApi().model) e.pic = await dmMake(sp);
    } catch (err) { console.warn('driver picture', sp.key, err); }
    if (e.pic) dmRefresh(); else e.failed = Date.now(); return e.pic;
  })(); return null;
}
const dmUrl = (b) => URL.createObjectURL(b instanceof Blob ? b : new Blob([b], { type: 'image/webp' }));
const dmPic = (a, b) => ({ url: dmUrl(a), head: dmUrl(b), look: 'center', model: true });
/** Redraws the page once a few have come in (not under your hands while you type, nor the editor). */
function dmRefresh() {
  if (DM.wait) return; DM.wait = setTimeout(() => {
    DM.wait = null; if (ui.view === 'editor') return; const a = document.activeElement;
    if ((a && a.matches('input, textarea, select')) || $('#modal-root').innerHTML) { dmRefresh(); return; } render();
  }, DM.jobs ? 2500 : 120);
}
/** Makes one, after the ones before it. Not while a session is being driven: the game needs the computer. */
function dmMake(sp) {
  DM.jobs++; const run = (DM.chain || Promise.resolve()).then(async () => { while (typeof isLive === 'function' && isLive()) await new Promise(r => setTimeout(r, 10000)); return dmShoot(sp); }).finally(() => { DM.jobs--; });
  DM.chain = run.catch(() => { }).then(() => new Promise(r => setTimeout(r, 60))); return run;
}
async function dmShoot(sp) {
  const M = await dmModel(sp); try {
    const full = dmStill(M, 'full'), head = dmStill(M, 'head'); const blob = (cv) => new Promise(r => cv.toBlob(r, 'image/webp', 0.9)); const [a, b] = [await blob(full), await blob(head)];
    await Promise.all([dmApi().keep(sp.key, new Uint8Array(await a.arrayBuffer())), dmApi().keep(sp.key + '~h', new Uint8Array(await b.arrayBuffer()))]);
    return dmPic(a, b);
  } finally { if (M !== DM.cur) M.dispose(); }
}

// ---- drawing
function dmRenderer() {
  if (DM.R) return DM.R; const R = DM.R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.setPixelRatio(1);
  for (const x of ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc']) R.extensions.get(x);
  // a photo studio's soft boxes, for what the visor and the eyes reflect
  const pm = new THREE.PMREMGenerator(R), rs = new THREE.Scene(); rs.background = new THREE.Color(0.25, 0.26, 0.28);
  const box = (x, y, z, w, h, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); rs.add(m); };
  box(-5, 3, 4, 4, 5, 4); box(5, 2, 3, 3, 5, 2); box(0, 6, 0, 6, 6, 2.5); box(3, 2, -6, 3, 5, 3); DM.env = pm.fromScene(rs, 0.03).texture; pm.dispose(); return R;
}
const dmTurn = (pose) => (/pose0[67]/.test(pose) ? 30 : -20) * Math.PI / 180; // tilted to one side, like the official pictures (two of the stances are already turned: back towards us)
/** Reads a driver and builds the scene: { scene, G (what turns), top, dispose }. */
async function dmModel(sp) {
  const R = dmRenderer(); const J = await dmApi().model({ head: sp.head, suit: sp.suit, design: sp.design, pose: sp.pose }); if (!J?.ok) throw new Error(J?.error || 'Couldn’t read the driver from F1 25.');
  const bin = J.bin.byteOffset % 4 ? J.bin.slice() : J.bin, B = bin.buffer, o0 = bin.byteOffset; const gone = [], tx = {}; const at = (T, q) => new T(B, o0 + q[0], q[1] / T.BYTES_PER_ELEMENT);
  const CT = { bc1: THREE.RGBA_S3TC_DXT1_Format, bc3: THREE.RGBA_S3TC_DXT5_Format, bc7: THREE.RGBA_BPTC_Format };
  const T = (n, srgb = false) => {
    const t = J.tex[n]; if (!t) return null; if (tx[n]) return tx[n]; const d = at(Uint8Array, t.b); let o;
    if (t.fmt === 'rgba') { o = new THREE.DataTexture(d, t.w, t.h, THREE.RGBAFormat); o.generateMipmaps = true; o.minFilter = THREE.LinearMipmapLinearFilter; } else { o = new THREE.CompressedTexture([{ data: d, width: t.w, height: t.h }], t.w, t.h, CT[t.fmt]); o.minFilter = THREE.LinearFilter; }
    o.magFilter = THREE.LinearFilter; o.wrapS = o.wrapT = THREE.RepeatWrapping; o.anisotropy = 8; if (srgb) o.encoding = THREE.sRGBEncoding; o.needsUpdate = true; gone.push(o); return tx[n] = o;
  };
  const pick = (k, e) => (J.mats[k] || []).find(x => x.endsWith(e) && J.tex[x]); const side = THREE.DoubleSide;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexTangents: !!o.normalMap, side, ...o });
  const vec = (v) => v.map(x => (+x).toFixed(5)).join(); const lin = (h) => { const q = new THREE.Color(h).convertSRGBToLinear(); return vec([q.r, q.g, q.b]); };
  // hair: three colours laid out by a mask, drawn as a solid core and then its soft ends, with a shine of its own colour
  const hair = (soft) => {
    const v = (k) => vec(Array.isArray(J.hair?.[k]) ? J.hair[k] : [0.05, 0.03, 0.02]); const m = new THREE.MeshStandardMaterial({ side, map: T(pick('hair', '_d'), true), roughness: 0.62, envMapIntensity: 0.7, ...(soft ? { transparent: true, depthWrite: false } : {}) });
    const col = [v('me_MatBaseColour'), v('me_MatBaseColour1'), v('me_MatBaseColour2')]; m.customProgramCacheKey = () => 'hair' + soft + col.join();
    m.onBeforeCompile = (q) => {
      q.uniforms.hm = { value: T(pick('hair', '_m')) };
      q.fragmentShader = q.fragmentShader.replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;uniform sampler2D hm;')
        .replace('#include <map_fragment>', `vec4 hd=mapTexelToLinear(texture2D(map,vUv));vec3 hk=texture2D(hm,vUv).rgb;float ha=hd.a;${soft ? 'ha=smoothstep(.04,.6,ha);if(ha<.02)discard;' : 'if(ha<.38)discard;ha=1.;'}diffuseColor.rgb=mix(mix(vec3(${col[0]}),vec3(${col[1]}),hk.r),vec3(${col[2]}),hk.g)*.62;diffuseColor.a=ha;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor=min(vec3(.04),diffuseColor.rgb*.35);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=diffuseColor.rgb*2.5;reflectedLight.indirectSpecular*=diffuseColor.rgb*2.5;');
    }; return m;
  };
  // eyes: the iris (the middle of the texture) deeper and fuller, as the game lights it, or brown eyes look grey
  const eyes = () => { const m = std({ map: T(pick('eye', '_d'), true), color: 0xb8b0aa, roughness: 0.12, envMapIntensity: 0.18 }); m.customProgramCacheKey = () => 'eyes';
    m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat ir=1.-smoothstep(.115,.14,distance(vUv,vec2(.5)));vec3 ic=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,1.7));diffuseColor.rgb=mix(diffuseColor.rgb,ic*vec3(.48,.4,.31),ir);'); }; return m; };
  // the plain suit: its pattern's map says where each of the team's colours goes
  const painted = () => {
    const m = std({ map: T(`${sp.design}_livery_v2_m`), normalMap: T(`${sp.design}_livery_v2_n`), roughness: 0.8 }); const [a, b] = sp.colors; const col = [lin('#121318'), lin(a), lin(b), lin(dmThird(a, b))];
    m.customProgramCacheKey = () => 'suit' + col.join(); m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `vec3 sk=texture2D(map,vUv).rgb;diffuseColor.rgb=mix(mix(mix(vec3(${col[0]}),vec3(${col[1]}),sk.r),vec3(${col[2]}),sk.g),vec3(${col[3]}),sk.b);`); }; return m;
  };
  const decal = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  let badge = null; if (!sp.suit && sp.logo) { const im = await loadImg(sp.logo); if (im) { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const w = im.naturalWidth || 512, h = im.naturalHeight || 512, k = Math.min(480 / w, 480 / h); cv.getContext('2d').drawImage(im, 256 - w * k / 2, 256 - h * k / 2, w * k, h * k); badge = new THREE.CanvasTexture(cv); badge.flipY = false; badge.encoding = THREE.sRGBEncoding; badge.anisotropy = 8; gone.push(badge); } }
  const mat = (n) => n === 'eye_shadow' ? new THREE.MeshBasicMaterial({ color: 0, map: T((J.mats.eye_shadow || [])[0]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    : n === 'livery_v2_badge' ? badge && std({ map: badge, roughness: 0.7, ...decal })
    : /logo/.test(n) ? std({ map: T(pick('livery_v2_logo', '_d'), true), roughness: 0.7, ...decal })
    : n === 'livery_v2' ? (sp.suit ? std({ map: T(pick(n, '_d'), true), normalMap: T(pick(n, '_n')), roughness: 0.8 }) : painted())
    : n === 'head_cutscene' ? std({ map: T(pick(n, '_head_d'), true), normalMap: T(pick(n, '_head_n')), normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.62, envMapIntensity: 0.7 })
    : n === 'hair' ? hair(false) : n === 'lashes' ? std({ color: 0x120c08, map: T('charname_lashes_v2_da', true), alphaTest: 0.3 })
    : n === 'eyes' ? eyes()
    : n === 'mouth' ? std({ map: T('charname_teeth_d', true), roughness: 0.3 })
    : n === 'arm' ? std({ map: T('male_arm_d', true), normalMap: T('male_arm_n'), roughness: 0.55 })
    : n === 'balaclava' ? std({ color: 0x0b0b0d, roughness: 0.95 })
    : n === 'helmet' ? new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: 0.4, reflectivity: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.12, envMapIntensity: 0.4, side })
    : n === 'visor' ? new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.1, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.45, side })
    : n === 'boots' && !sp.suit ? std({ color: 0x020203, roughness: 0.7 })
    : std({ map: T(pick(n, '_d'), true), normalMap: T(pick(n, '_n')), roughness: 0.75 });
  const scene = new THREE.Scene(), G = new THREE.Group(); scene.add(G); scene.environment = DM.env;
  const key = new THREE.DirectionalLight(0xfff4ea, 1.5); key.position.set(-2, 3.2, 3.5); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.1, far: 10 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xdfeaff, 1.2); rim.position.set(2.5, 2.5, -2.5); scene.add(key, key.target, rim);
  let top = 0, hx = 0, hz = 0; const box = {};
  for (const p of J.parts) {
    const m = mat(p.name); if (!m) continue; const g = new THREE.BufferGeometry(); const F = (q, n) => new THREE.BufferAttribute(at(Float32Array, q), n); gone.push(m, g);
    g.setAttribute('position', F(p.pos, 3)); g.setAttribute('normal', F(p.nor, 3)); g.setAttribute('tangent', F(p.tan, 4)); g.setAttribute('uv', F(/logo|badge/.test(p.name) && p.uv2 ? p.uv2 : p.uv, 2)); g.setIndex(new THREE.BufferAttribute(at(Uint32Array, p.idx), 1));
    const o = new THREE.Mesh(g, m); o.castShadow = !/lash|logo|badge|eye_sh/.test(p.name); o.receiveShadow = true; G.add(o);
    if (p.name === 'hair') { const m2 = hair(true); gone.push(m2); const o2 = new THREE.Mesh(g, m2); o2.receiveShadow = true; o2.renderOrder = 5; G.add(o2); }
    if (sp.head && /^(eyes|hair|head_cutscene)$/.test(p.name)) { g.computeBoundingBox(); box[p.name] = (box[p.name] || new THREE.Box3()).union(g.boundingBox); }
    if (p.name === (sp.head ? 'head_cutscene' : 'helmet')) { g.computeBoundingBox(); const b = g.boundingBox; top = b.max.y + (sp.head ? 0.015 : 0); hx = (b.min.x + b.max.x) / 2; hz = (b.min.z + b.max.z) / 2; }
  }
  // a plain head (Sainz, most of the legends) stops at the hairline: measured from the eyes, with the hair, instead
  const eye = box.eyes && (box.eyes.min.y + box.eyes.max.y) / 2; if (eye && top < eye + 0.1) { top = eye + 0.137; const b = box.head_cutscene.clone(); if (box.hair) b.union(box.hair); hx = (b.min.x + b.max.x) / 2; hz = (b.min.z + b.max.z) / 2; }
  return { scene, G, key: sp.key, top, hx, hz, turn: dmTurn(sp.pose), dispose() { key.shadow.map?.dispose(); for (const x of gone) x.dispose(); } };
}
/** The pattern's third colour: white or near black, whichever stands off the other two. */
function dmThird(a, b) { const l = (h) => { const q = new THREE.Color(h); return 0.3 * q.r + 0.59 * q.g + 0.11 * q.b; }; return (l(a) + l(b)) / 2 > 0.55 ? '#17181E' : '#F4F4F2'; }
/** Draws a model on the renderer's canvas: what's in view is h metres tall around (x, y), at w x ht pixels. */
function dmDraw(M, w, ht, { h, y, x = 0, turn = M.turn }) {
  const R = DM.R; R.setSize(w, ht, false); R.setClearColor(0, 0); M.G.rotation.y = turn; const d = h / 2 / Math.tan(12 * Math.PI / 180), cam = new THREE.PerspectiveCamera(24, w / ht, 0.05, 50); cam.position.set(x, y + 0.05, d); cam.lookAt(x, y, 0); R.render(M.scene, cam);
}
const dmHeadX = (M, turn = M.turn) => M.hx * Math.cos(turn) + M.hz * Math.sin(turn);
const DM_VIEW = { full: [760, 1400], head: [512, 512] };
/** A still on a canvas: 'full' (head to boots) or 'head' (chest up), drawn at twice the size and brought down. */
function dmStill(M, kind, turn = M.turn) {
  const [w, h] = DM_VIEW[kind]; dmDraw(M, w * 2, h * 2, kind === 'full' ? { h: M.top + 0.16, y: (M.top - 0.04) / 2, turn } : { h: 0.5, y: M.top - 0.225, x: dmHeadX(M, turn), turn });
  const step = document.createElement('canvas'); step.width = w; step.height = h; const g = step.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(DM.R.domElement, 0, 0, w, h); if (DM.tab?.isConnected) dmPaint(); return step;
}

// ---- the Editor's Driver tab
const DMT = { id: null, year: null, turn: 0, zoom: 'full', find: '', faces: '', busy: 0, n: 0 };
/** Everyone you can dress: you, the grid, then everyone else who has raced or been added. */
function dmPeople(c) {
  const s = latestSeason(); const seen = new Set(); const add = (ids) => ids.filter(d => d && !seen.has(d) && seen.add(d)); const me = add([PLAYER]);
  const grid = add(s.teams.flatMap(t => t.drivers)); const rest = add([...(c.customDrivers || []).map(d => d.id), ...c.seasons.slice().reverse().flatMap(x => Object.keys(x.drivers || {}))].filter(d => dmTeam(c, s, d)));
  return [['You', me], [`${s.year} grid`, grid], ['Raced before', rest]];
}
/** The different suits a driver has worn in the career, latest first: [{ year, t }]. */
function dmWore(c, id) { const out = []; for (const s of c.seasons.slice().reverse()) { const t = teamOf(s, id); if (t) out.push({ year: s.year, t, s }); } return out; }
function dmTabMount(root) {
  let el = DM.tab; if (!el) {
    el = DM.tab = document.createElement('div'); el.className = 'dm';
    el.addEventListener('click', dmClick); el.addEventListener('change', dmChange); el.addEventListener('input', (e) => { if (e.target.id === 'dm-find') { DMT.find = e.target.value; dmList(); } if (e.target.id === 'dm-ffind') { DMT.faces = e.target.value; dmFaces(); } });
  }
  if (el.parentElement !== root) root.appendChild(el); if (!career()) { el.innerHTML = '<div class="panel"><div class="panel-b muted">Start a career first: the suits come from it.</div></div>'; return; }
  if (!DM.opt) {
    el.innerHTML = '<div class="panel"><div class="panel-b muted"><span class="spinner"></span> Looking in F1 25…</div></div>';
    dmOptions().then(o => { if (ED.tab !== 'driver') return; if (o) dmBuild(); else el.innerHTML = `<div class="panel"><div class="panel-b"><p>Pitwall couldn’t find F1 25 on this computer.</p><button class="btn" data-dm="game">Pick the F1 25 folder…</button></div></div>`; }); return;
  }
  dmBuild();
}
function dmBuild() {
  const c = career(); if (DMT.career !== c.id) { DMT.career = c.id; DMT.id = PLAYER; DMT.year = null; }
  DM.tab.innerHTML = `<div class="dm-ed">
    <section class="panel he-panel"><div class="he-ph"><span class="label">Driver</span></div><div class="he-pb"><input class="he-search" id="dm-find" placeholder="Find a driver" value="${esc(DMT.find)}"><div id="dm-list"></div></div></section>
    <section class="panel he-view dm-view" id="dm-view"><canvas id="dm-cv"></canvas>
      <div class="he-vbar"><div class="he-row" id="dm-years"></div><div class="he-row"><div class="seg he-seg"><button data-dmzoom="full">Full body</button><button data-dmzoom="head">Chest up</button></div><button class="btn sm" data-dm="straight" title="Back to the angle the pictures use">Reset angle</button></div></div>
      <div class="he-msg" id="dm-msg"></div><div class="he-foot"><span class="he-hint">Drag to turn · the suit comes from your career, so it changes with the team</span></div></section>
    <section class="panel he-panel"><div class="he-ph"><span class="label">Face</span><span class="muted he-small" id="dm-face"></span></div><div class="he-pb"><div class="he-row"><button class="btn sm" data-dm="prev" title="Previous face">‹</button><button class="btn sm" data-dm="next" title="Next face">›</button><button class="btn sm ghost" data-dm="auto" id="dm-auto">Automatic</button></div><input class="he-search" id="dm-ffind" placeholder="Find a face" value="${esc(DMT.faces)}"><div id="dm-faces"></div></div>
      <div class="he-ph he-bt"><span class="label">Stance</span></div><div class="he-pb" style="flex:0 0 auto"><select id="dm-pose"></select><label class="he-chk" style="margin-top:8px"><input type="checkbox" id="dm-poseall"> Use it for every driver</label><div id="dm-design"></div></div></section></div>
    <div class="he-bottom"><label class="he-chk"><input type="checkbox" id="dm-on"> <b>Show these in Pitwall</b> <span class="muted he-small">in place of the drivers’ own pictures</span></label>
      <div class="he-row"><span class="muted he-small" id="dm-status"></span><label class="he-chk he-small" title="Keep this driver’s own pictures"><input type="checkbox" id="dm-off"> Not for this driver</label><button class="btn" data-dm="save-head">Save chest-up PNG</button><button class="btn" data-dm="save-full">Save full-body PNG</button><button class="btn primary" data-dm="grid">Make the whole grid</button></div></div>`;
  const v = DM.tab.querySelector('#dm-view'); let from = null;
  v.addEventListener('pointerdown', (e) => { if (e.target.closest('button, select, input')) return; from = [e.clientX, DMT.turn]; v.setPointerCapture(e.pointerId); });
  v.addEventListener('pointermove', (e) => { if (from) { DMT.turn = from[1] + (e.clientX - from[0]) * 0.01; dmPaint(); } }); v.addEventListener('pointerup', () => { from = null; });
  if (DMT.ro) DMT.ro.disconnect(); DMT.ro = new ResizeObserver(() => dmPaint()); DMT.ro.observe(v); dmPanels(); dmShow();
}
const dmChoice = () => dmCfg().list?.[bodyKey(career(), DMT.id)] || {};
/** Changes a choice for the driver being dressed (undefined takes it away). */
function dmChoose(patch) { const L = dmSet().list, k = bodyKey(career(), DMT.id); const o = { ...L[k], ...patch }; for (const x of Object.keys(o)) if (o[x] === undefined) delete o[x]; if (Object.keys(o).length) L[k] = o; else delete L[k]; store.save(); dmPanels(); dmShow(); }
function dmSeasonShown() { const c = career(); return c.seasons.find(s => s.year === DMT.year && teamOf(s, DMT.id)) || latestSeason(); }
function dmPanels() {
  const c = career(), q = (x) => DM.tab.querySelector(x), L = dmChoice(); dmList(); dmFaces();
  const sp = dmSpec(c, DMT.id, dmSeasonShown(), { ...L, off: false }); q('#dm-face').textContent = sp ? dmHeadName(sp.head) : '';
  q('#dm-auto').classList.toggle('on', !L.head); q('#dm-auto').title = dmHeadOf(dmName(c, DMT.id)) ? 'Their own face' : 'The game has no face for this driver: a black helmet';
  q('#dm-pose').innerHTML = DM_POSES.map(([v, n]) => `<option value="${v}" ${(sp?.pose || DM_POSE) === v ? 'selected' : ''}>${n}</option>`).join('');
  q('#dm-poseall').checked = !L.pose; q('#dm-on').checked = !!dmCfg().on; q('#dm-off').checked = !!L.off;
  // the seasons they've raced: each in that year's suit
  const wore = dmWore(c, DMT.id), now = dmSeasonShown(); q('#dm-years').innerHTML = wore.length > 1 ? `<select class="he-mini" id="dm-year" title="The suit follows the team they drove for that year">${wore.map(w => `<option value="${w.year}" ${w.s === now ? 'selected' : ''}>${w.year} · ${esc(w.t.name)}</option>`).join('')}</select>` : sp ? `<span class="muted he-small">${esc(dmTeam(c, now, DMT.id).t.name)}</span>` : '';
  // My Team's suit: one of the game's patterns, in its colours
  const T = dmTeam(c, now, DMT.id)?.t; q('#dm-design').innerHTML = T?.id === MYTEAM ? `<div class="he-row" style="margin-top:10px"><span class="muted he-small">Your team’s suit</span><select id="dm-pattern">${DM.opt.designs.map((d, i) => `<option value="${d}" ${sp?.design === d ? 'selected' : ''}>Pattern ${i + 1}</option>`).join('')}</select></div>` : '';
  DM.tab.querySelectorAll('[data-dmzoom]').forEach(b => b.classList.toggle('on', b.dataset.dmzoom === DMT.zoom));
}
function dmList() {
  const c = career(), s = latestSeason(), f = dmPlain(DMT.find);
  DM.tab.querySelector('#dm-list').innerHTML = dmPeople(c).map(([h, ids]) => { const L = ids.filter(d => !f || dmPlain(dmName(c, d)).includes(f)).slice(0, f ? 60 : 200); if (!L.length) return '';
    return `<div class="he-group"><span class="label">${esc(h)}</span></div>${L.map(d => { const t = dmTeam(c, s, d)?.t; const own = dmCfg().list?.[bodyKey(c, d)]?.head; const face = own ? own !== 'helmet' : !!dmHeadOf(dmName(c, d)); return `<button class="dm-who ${d === DMT.id ? 'on' : ''}" data-who="${esc(d)}"><i style="background:${esc(t?.color || '#5E6A82')}"></i><span>${esc(dmName(c, d))}</span>${face ? '' : '<small title="No face in the game: a black helmet, or pick a face">helmet</small>'}</button>`; }).join('')}`; }).join('');
}
const dmFaceList = () => ['helmet', ...DM.opt.heads.filter(h => !dmIsMade(h)).sort(), ...DM.opt.heads.filter(dmIsMade)];
function dmFaces() {
  const cur = dmChoice().head || dmHeadOf(dmName(career(), DMT.id)) || 'helmet', f = dmPlain(DMT.faces);
  const row = (h) => `<button class="dm-who ${h === cur ? 'on' : ''}" data-face="${h}"><span>${esc(dmHeadName(h === 'helmet' ? null : h))}</span></button>`; const all = dmFaceList().filter(h => !f || dmPlain(dmHeadName(h === 'helmet' ? null : h)).includes(f));
  const part = (n, L) => L.length ? `<div class="he-group"><span class="label">${n}</span></div>${L.map(row).join('')}` : '';
  const el = DM.tab.querySelector('#dm-faces'), top = el.scrollTop; el.innerHTML = (all.includes('helmet') ? row('helmet') : '') + part('Made-up faces', all.filter(dmIsMade)) + part('Real drivers', all.filter(h => h !== 'helmet' && !dmIsMade(h))); el.scrollTop = top;
}
/** Reads and shows the driver being dressed (the last one asked for wins). */
async function dmShow() {
  const n = ++DMT.n, c = career(), msg = (t) => { const m = DM.tab.querySelector('#dm-msg'); if (m) { m.innerHTML = t; m.style.display = t ? '' : 'none'; } };
  const sp = dmSpec(c, DMT.id, dmSeasonShown(), { ...dmChoice(), off: false }); if (!sp) { msg('This driver hasn’t raced for a team in your career yet.'); return; }
  if (DM.cur?.key === sp.key) { msg(''); dmPaint(); return; } msg('<span class="spinner"></span>');
  await (DMT.run = (DMT.run || Promise.resolve()).then(async () => { // (one at a time; the ones passed over while it read are skipped)
    if (n !== DMT.n) return; try { const M = await dmModel(sp); DM.cur?.dispose(); DM.cur = M; if (n === DMT.n) { msg(''); dmPaint(); } } catch (e) { if (n === DMT.n) msg(esc(e.message)); }
  }));
}
function dmPaint() {
  const cv = DM.tab?.querySelector('#dm-cv'), v = DM.tab?.querySelector('#dm-view'); if (!DM.cur || !cv || !v.clientWidth || ED.tab !== 'driver') return; const M = DM.cur, k = Math.min(2, (window.devicePixelRatio || 1) * 1.5), w = Math.round(v.clientWidth * k), h = Math.round(v.clientHeight * k), turn = M.turn + DMT.turn;
  dmDraw(M, w, h, DMT.zoom === 'full' ? { h: M.top + 0.35, y: M.top / 2, turn } : { h: 0.62, y: M.top - 0.24, x: dmHeadX(M, turn), turn });
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(DM.R.domElement, 0, 0);
}
async function dmClick(e) {
  const t = e.target.closest('[data-dm],[data-who],[data-face],[data-dmzoom]'); if (!t) return;
  if (t.dataset.who) { DMT.id = t.dataset.who; DMT.year = null; dmPanels(); dmShow(); return; }
  if (t.dataset.face) { const f = t.dataset.face; dmChoose({ head: f === (dmHeadOf(dmName(career(), DMT.id)) || 'helmet') ? undefined : f }); return; }
  if (t.dataset.dmzoom) { DMT.zoom = t.dataset.dmzoom; dmPanels(); dmPaint(); return; }
  const a = t.dataset.dm;
  if (a === 'prev' || a === 'next') { const L = dmFaceList(), cur = dmChoice().head || dmHeadOf(dmName(career(), DMT.id)) || 'helmet'; dmChoose({ head: L[(L.indexOf(cur) + (a === 'next' ? 1 : L.length - 1)) % L.length] }); DM.tab.querySelector('#dm-faces .on')?.scrollIntoView({ block: 'nearest' }); }
  if (a === 'auto') dmChoose({ head: undefined });
  if (a === 'straight') { DMT.turn = 0; dmPaint(); }
  if (a === 'game') { const r = await edApi().pickGame(); if (r?.ok) { DM.opt = null; dmTabMount(ED.root); } else if (r?.error) toast(r.error); }
  if ((a === 'save-full' || a === 'save-head') && DM.cur) { const cv = dmStill(DM.cur, a.slice(5), DM.cur.turn + DMT.turn); const b = await new Promise(r => cv.toBlob(r, 'image/png')); if (await edApi().savePng(new Uint8Array(await b.arrayBuffer()), dmName(career(), DMT.id) + (a === 'save-head' ? ' chest' : ''))) toast('Picture saved'); }
  if (a === 'grid') dmGrid();
}
function dmChange(e) {
  const t = e.target, c = career();
  if (t.id === 'dm-year') { DMT.year = +t.value; dmPanels(); dmShow(); }
  if (t.id === 'dm-pose') { if (DM.tab.querySelector('#dm-poseall').checked) { dmSet().pose = t.value; dmChoose({ pose: undefined }); } else dmChoose({ pose: t.value }); }
  if (t.id === 'dm-poseall') { const p = DM.tab.querySelector('#dm-pose').value; if (t.checked) { dmSet().pose = p; dmChoose({ pose: undefined }); } else dmChoose({ pose: p }); }
  if (t.id === 'dm-on') { dmSet().on = t.checked; store.save(); toast(t.checked ? 'Drivers now wear their team’s suit across Pitwall' : 'Back to the drivers’ own pictures'); }
  if (t.id === 'dm-off') dmChoose({ off: t.checked || undefined });
  if (t.id === 'dm-pattern') { c.myTeam.suit = t.value; store.save(); dmPanels(); dmShow(); }
}
/** Makes the latest season's whole grid, so every page has its pictures ready, and turns them on. */
async function dmGrid() {
  if (DMT.busy) return; DMT.busy = 1; const c = career(), s = latestSeason(), ids = gridIds(s), st = (t) => { const x = DM.tab.querySelector('#dm-status'); if (x) x.textContent = t; }; dmSet().on = true; store.save(); dmPanels(); let bad = 0;
  for (const [i, d] of ids.entries()) { st(`${dmName(c, d)} (${i + 1} of ${ids.length})`); if (!await modelPicReady(c, d, s) && !dmCfg().list?.[bodyKey(c, d)]?.off) bad++; }
  DMT.busy = 0; st(''); toast(bad ? `The grid is ready, except ${plural(bad, 'driver')}` : 'The whole grid is ready');
}
