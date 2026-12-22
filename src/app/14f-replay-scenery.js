/* Pitwall — the 3D replay's scenery. Part of the renderer, split into files that load in order (see index.html).
   Off until it's switched on: everything round the circuit (replay-3d.js reads it when it's asked to)
   under a daylight sky, or at night for the races run then. Each object is drawn with as much detail as its size in the
   picture calls for, and not at all when it's out of view or too small to see; far-off trees are flat pictures. Only
   what's near the cars throws a shadow. Nothing of this is read or drawn while it's off. */
'use strict';
const SCN_NIGHT = new Set(['bhr', 'sau', 'sgp', 'lvg', 'qat', 'abu']);
const SCN_PX = { solid: [300, 80, 26], tree: [1e9, 42], gone: 2.6 }; // how large (pixels, half across) something is for each level of detail, and when it's left out
const scnOn = () => localStorage.getItem('pw.r3scenery') === '1';

/** The sky: sunlight through the air worked out, with the game's own high cloud over it. (The game works its sky out too: there's no picture of it.) */
function scnSky(cloud, night) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: new THREE.Vector3(...R3_SUN).normalize() }, uCloud: { value: cloud }, uHas: { value: cloud ? 1 : 0 }, uNight: { value: night ? 1 : 0 }, uOv: rnU().uOv },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform sampler2D uCloud; uniform float uHas, uNight, uOv;
      const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const float BM = 12e-6;
      void main() { vec3 d = normalize(vD); float y = max(d.y, 0.0), mu = dot(d, uSun);
        float path = 1.0 / (y + 0.09 * pow(y + 0.035, 0.35) + 0.018); vec3 tR = BR * 8000.0 * path; float tM = BM * 1200.0 * path; float sp = 1.0 / (max(uSun.y, 0.0) + 0.1);
        vec3 ext = exp(-(tR + tM)), sunC = exp(-(BR * 8000.0 + BM * 1200.0) * sp); float pR = 0.0597 * (1.0 + mu * mu), gg = 0.76, pM = 0.1194 * ((1.0 - gg * gg) * (1.0 + mu * mu)) / ((2.0 + gg * gg) * pow(1.0 + gg * gg - 2.0 * gg * mu, 1.5));
        vec3 c = 17.0 * sunC * (tR * pR + tM * pM) / (tR + tM) * (1.0 - ext) + vec3(0.02, 0.045, 0.09) * ext + sunC * 60.0 * smoothstep(0.99985, 0.99993, mu);
        if (uHas > 0.5 && d.y > 0.01) { vec2 p = d.xz / (d.y + 0.16) * 0.21 + vec2(0.31, 0.12); vec4 q = texture2D(uCloud, p * vec2(0.5, 1.0)); float a = q.r * smoothstep(0.015, 0.2, d.y); c = mix(c, vec3(0.55 + 0.45 * q.a) * sunC * (1.05 + 2.2 * pow(max(mu, 0.0), 8.0)) + vec3(0.06, 0.08, 0.11), a * 0.75); }
        if (d.y < 0.0) c = mix(c, vec3(0.16, 0.17, 0.16), smoothstep(0.0, -0.06, d.y));
        if (uOv > 0.0) { float cv = uHas > 0.5 ? texture2D(uCloud, (d.xz / (abs(d.y) + 0.16) * 0.21 + vec2(0.31, 0.12)) * vec2(0.5, 1.0)).r : 0.5; vec3 gc = mix(vec3(0.20, 0.215, 0.235), vec3(0.42, 0.44, 0.47), smoothstep(-0.02, 0.6, d.y)) * (0.8 + 0.4 * cv); c = mix(c, gc, uOv * (1.0 - uNight)); } /* (clouded over, for the rain) */
        if (uNight > 0.5) c = mix(vec3(0.0075, 0.010, 0.018), vec3(0.0018, 0.0028, 0.0065), pow(y, 0.5)) * (1.0 + 0.6 * uOv);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
/** Before the world is put together: the sky, and what everything reflects under it. Puts R3.env back when there's no scenery. */
function scnStart(r, L, bin, tid) {
  R3.env0 ||= R3.env; R3.env = R3.env0; if (!r.env) return null; const V = { night: SCN_NIGHT.has(tid), models: [], land: [], was: -1 };
  let cl = null; if (r.cloud) { cl = new THREE.DataTexture(L.u(r.cloud.px), r.cloud.w, r.cloud.h, THREE.LuminanceAlphaFormat); cl.unpackAlignment = 1; cl.wrapS = cl.wrapT = THREE.RepeatWrapping; cl.magFilter = THREE.LinearFilter; cl.minFilter = THREE.LinearMipmapLinearFilter; cl.generateMipmaps = true; cl.anisotropy = 8; cl.needsUpdate = true; bin.push(cl); }
  V.sky = scnSky(cl, V.night); bin.push(V.sky.geometry, V.sky.material);
  if (!V.night) { const sc = new THREE.Scene(), s2 = scnSky(cl, false), R = R3.R, tm = R.toneMapping; s2.scale.setScalar(0.01); sc.add(s2); R.toneMapping = THREE.NoToneMapping; const gen = new THREE.PMREMGenerator(R); V.map = gen.fromScene(sc, 0.02, 0.1, 100).texture; gen.dispose(); R.toneMapping = tm; s2.geometry.dispose(); s2.material.dispose(); bin.push(V.map); R3.env = V.map; }
  return V;
}
/** The ground's look with the scenery on: its own colours out to the horizon, grass and gravel mixed as the game mixes them. q: the shader, after r3World has written it. */
function scnGround(q, kind, m, tex, night) {
  const sub = (a, b) => { const was = q.fragmentShader; q.fragmentShader = was.replace(a, b); if (q.fragmentShader === was) console.error('scenery: the ground’s shader has changed', String(a).slice(0, 40)); };
  const own = kind === 'grass' || kind === 'gravel' ? 'c * (0.78 + 0.3 * n2(vW * 0.013) + 0.2 * n2(vW * 0.09))' : kind === 'road' ? 'mix(plain * 2.1, c * 0.55 * worn, 0.5)' : kind === 'line' || kind === 'kerb' ? 'plain' : 'c * 0.9'; let four = '';
  const F = m?.four, T = F?.maps.map(tex), B = F && tex(F.bm); if (F && B && T.every(Boolean)) {
    T.forEach((t, i) => { q.uniforms['uL' + i] = { value: t }; }); q.uniforms.uBm = { value: B }; const v3 = (a) => 'vec3(' + a.map(x => (+x).toFixed(3)).join(',') + ')', at = (i) => `l4(uL${i}, ${F.sc[i].toFixed(4)}) * ${v3(F.tint[i])}`;
    q.vertexShader = q.vertexShader.replace('varying vec2 vW;', 'varying vec2 vW, vU0;').replace('vW = position.xz;', 'vW = position.xz; vU0 = uv;');
    sub('varying vec2 vW;', 'varying vec2 vW, vU0; uniform sampler2D uL0, uL1, uL2, uL3, uBm; vec3 l4(sampler2D t, float s) { return mix(sRGBToLinear(texture2D(t, vW * s)).rgb, sRGBToLinear(texture2D(t, vW.yx * s * 0.23)).rgb, 0.4); }');
    four = `vec4 w4 = texture2D(uBm, ${F.v[0] ? `vW * ${(+F.v[1]).toFixed(5)}` : 'vU0'}); vec3 g4 = ${at(0)}; ${[1, 2, 3].map(i => `g4 = mix(g4, ${at(i)}, w4.${'rgb'[i - 1]});`).join(' ')} c = g4 * vec3(0.66, 0.9, 0.62); g = dot(c, vec3(0.3, 0.55, 0.15));`; // (a little greener: the game grows blades of grass on it)
  }
  sub('if (mk < 0.06) discard;', ''); sub(/diffuseColor\.rgb = (max\(vec3\(0\.0\), [^;]*\));/, (_, look) => `${four} vec3 plain = ${look}; diffuseColor.rgb = ${own}${night ? ' * mix(0.13, 1.0, smoothstep(0.02, 0.6, mk))' : ''};`); sub(/gl_FragColor\.rgb = mix\(vec3\([^)]*\), gl_FragColor\.rgb, smoothstep\(0\.06, 0\.5, mk\)\);/, '');
}
const scnKey = (m) => m?.four ? JSON.stringify([m.four.sc, m.four.tint, m.four.v]) : '';
/** Everything past the barriers, put in the world; what's drawn of it is chosen for each picture (scnDraw). */
function scnBuild(V, S, r, L, tex, ground, geo, bin) {
  const night = V.night, mats = {};
  const mat = (id) => {
    if (mats[id] !== undefined) return mats[id]; const m = r.mats[id], n = id.split('/').pop(), fx = (m?.fx || '').split('/').pop(), v = m?.v || {}; if (!m || /shadow/.test(fx)) return (mats[id] = null); const map = tex(m.map);
    if (/^bulb|^neon|lights_(animated|scrolling|marshal|switch)/.test(fx)) { // what gives light: lamps, signs, lit windows
      const lit = /emissive|distant|highrise|window/.test(n), soft = /alpha/.test(fx), C = Object.entries(v).find(([q, x]) => Array.isArray(x) && /colour|color|tint/i.test(q) && Math.max(...x) > 0.01)?.[1]; const k = new THREE.MeshBasicMaterial({ map: lit || soft ? map : null, transparent: soft, depthWrite: !soft, blending: soft ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
      if (C) { const M = Math.max(...C); k.color.setRGB(...C.map(x => x / M)); } k.color.multiplyScalar(night ? 2.2 : 0.9); bin.push(k); return (mats[id] = k);
    }
    const flat = /billboard/.test(fx), leaf = flat || /leaves|foliage\.|ground_cover|^speedtree\./.test(fx), cut = leaf || /mask|fence/.test(fx), soft = /alpha|glass|wire/.test(fx) && !cut, glass = /glass|window/.test(fx + n), screen = /screen|jumbotron/.test(n + fx);
    const k = new THREE.MeshStandardMaterial({ map: screen ? null : map, roughness: glass ? 0.12 : /car|veh|metal/.test(n) ? 0.45 : 0.85, metalness: 0, envMap: R3.env, envMapIntensity: glass ? 1 : 0.5, side: THREE.DoubleSide, alphaTest: cut && map ? (flat ? 0.3 : 0.4) : soft ? 0.03 : 0, transparent: soft, depthWrite: !soft, alphaToCoverage: cut }); bin.push(k);
    if (!map || screen) k.color.set(screen ? 0x11161d : glass ? 0x1a2430 : 0x77797c).convertSRGBToLinear(); const t = v.me_diffuseTint || v.me_albedoTint; if (map && !screen && Array.isArray(t) && t.some(q => q < 0.99) && t.some(q => q > 0.01)) k.color.setRGB(...t); if (glass && !map) { k.transparent = true; k.opacity = 0.75; }
    if (night && /interior/.test(fx)) k.emissive.setRGB(0.5, 0.36, 0.2); if (night && /signbase|neon|sign_/.test(n) && map) { k.emissiveMap = map; k.emissive.setRGB(1.1, 1.1, 1.1); }
    if (leaf) { k.color.multiplyScalar(1.25); k.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.6));'); }; k.customProgramCacheKey = () => 'r3leaf'; } // (leaves are lit from above, whichever way each one faces)
    if (night && !/barrier|armco|fence|tecpro|tyre|rail|post|grandstand|stand_|seat|gantry|flag|veh|marshal|pit/.test(n)) { k.color.multiplyScalar(0.16); k.envMapIntensity *= 0.25; } // (the floodlights are on the track, not on the town)
    return (mats[id] = k);
  };
  let water = null; for (const t of r.env.land) {
    const wet = /water|vista/.test(t.mat.split('/').pop()); if (wet && !water) bin.push(water = new THREE.MeshStandardMaterial({ color: 0x0a2026, roughness: 0.22, envMap: R3.env, envMapIntensity: 0.3 })); const k = wet ? water : ground(t.mat); if (!k) continue;
    const x = new THREE.Mesh(geo(t), k); x.receiveShadow = true; x.matrixAutoUpdate = false; S.add(x); V.land.push(x); /* (kept: the broadcast cameras ask whether the ground's in their way) */
  }
  for (const I of r.env.inst) {
    const T = L.f(I.T), C = new Float32Array(I.n * 4), m = new THREE.Matrix4(), p = new THREE.Vector3(); for (let i = 0; i < I.n; i++) { m.fromArray(T, i * 16); p.set(I.s[0], I.s[1], I.s[2]).applyMatrix4(m); C[i * 4] = p.x; C[i * 4 + 1] = p.y; C[i * 4 + 2] = p.z; C[i * 4 + 3] = I.s[3] * m.getMaxScaleOnAxis(); }
    V.models.push({ n: I.n, T, C, tree: I.tree, lod: I.lods.map(q => q && { parts: q, x: null, at: null, pick: new Int32Array(I.n), far: new Int32Array(I.n), off: new Int32Array(I.n), a: 0, b: 0, c: 0 }), has: I.lods.map(Boolean) });
  }
  V.box = new THREE.Group(); V.box.matrixAutoUpdate = false; V.none = []; S.add(V.box, V.sky);
  V.make = (D, n) => { D.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); D.at.setUsage(THREE.DynamicDrawUsage); D.x = []; for (const q of D.parts) { const k = mat(q.mat); if (!k) continue; const x = new THREE.InstancedMesh(geo(q), k, 0); x.instanceMatrix = D.at; x.frustumCulled = false; x.matrixAutoUpdate = false; x.receiveShadow = true; x.solid = !k.transparent; x.onBeforeRender = () => { x.count = D.all; }; D.x.push(x); bin.push(x); } };
}
/** The light for the world in view: the day's, the night's, or the plain replay's. */
function scnLight(W) {
  const V = W.scn, day = V && !V.night, n = W.S.children.length; if (W.lit === n) return; W.lit = n; R3.R.toneMappingExposure = day ? 0.82 : 1; if (!V && !R3.scnWas) return; R3.scnWas = !!V;
  if (V) { W.S.background = null; W.S.fog.color.set(day ? 0xa9bccd : 0x05070b); if (day) W.S.fog.color.convertSRGBToLinear(); W.hemi.intensity = day ? 0.85 : 0.4; if (day) { W.hemi.color.set(0xb9d3f5); W.hemi.groundColor.set(0x6d6a5c); } W.sun.intensity = day ? 3.1 : 2.1; W.rim.intensity = day ? 0.12 : 0.55; }
  const seen = new Set(); for (const o of W.S.children) if (o !== V?.box) o.traverse(q => { for (const m of [].concat(q.material || [])) if (m.envMap && !seen.has(m)) { seen.add(m); if (m.envMap !== R3.env) { m.envMap = R3.env; m.needsUpdate = true; } } }); // (the cars' paint is kept from one track to the next)
}
/** What's drawn of the scenery in this picture: each object by its size and place, at its level of detail. sh: how far round the light's middle shadows reach; high: the picture's height. */
function scnDraw(W, cam, fr, zoom, sh, high = R3.el.clientHeight) {
  const V = W.scn; cam.far = 9000; cam.updateProjectionMatrix(); W.S.fog.near = 400; W.S.fog.far = V.night ? Math.max(4500, zoom * 5) : 7500; V.sky.position.copy(cam.position);
  const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z, H = high * cam.projectionMatrix.elements[5] / 2 * Math.sqrt(Math.min(2, R3.sharp ?? 2) / 2), P = fr.planes.slice(0, 4).map(p => [p.normal.x, p.normal.y, p.normal.z, p.constant]); // (a slow computer gets less detail along with less sharpness)
  const t = W.sun.target.position, l = new THREE.Vector3(...R3_SUN).normalize(), lx = l.x, ly = l.y, lz = l.z, cast = sh * 1.42, show = []; let drawn = 0;
  for (const M of V.models) {
    const { C, lod, has, tree } = M, px = tree ? SCN_PX.tree : SCN_PX.solid, top = lod.length - 1; for (const D of lod) if (D) D.a = D.b = D.c = 0;
    for (let i = 0; i < M.n; i++) {
      const j = i * 4, x = C[j], y = C[j + 1], z = C[j + 2], r = C[j + 3], dx = x - ex, dy = y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = H * r / Math.max(0.5, d - r * 0.5); if (s < SCN_PX.gone) continue;
      let see = true; for (let q = 0; q < 4; q++) { const p = P[q]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) { see = false; break; } }
      const ux = x - t.x, uy = y - t.y, uz = z - t.z, k = ux * lx + uy * ly + uz * lz, dark = r > 0.45 && ux * ux + uy * uy + uz * uz - k * k < (cast + r) * (cast + r); if (!see && !dark) continue;
      let q = 0; while (q < px.length && s < px[q]) q++; if (q > top) q = top; let w = q; while (w >= 0 && !has[w]) w--; if (w < 0) { w = q; while (!has[w]) w++; } const D = lod[w]; if (!see) D.off[D.a++] = i; else if (dark) D.pick[D.b++] = i; else D.far[D.c++] = i;
    }
    for (const D of lod) {
      if (!D || !(D.a + D.b + D.c)) continue; if (!D.x) V.make(D, M.n); if (!D.x.length) continue; const A = D.at.array, T = M.T; let o = 0; const put = (L, n) => { for (let i = 0; i < n; i++) { const b = L[i] * 16; for (let e = 0; e < 16; e++) A[o++] = T[b + e]; } }; put(D.off, D.a); put(D.pick, D.b); put(D.far, D.c);
      D.all = D.a + D.b + D.c; D.at.updateRange.offset = 0; D.at.updateRange.count = o; D.at.needsUpdate = true; const near = D.a + D.b > 0; for (const x of D.x) { x.count = D.a + D.b; x.castShadow = near && x.solid; if (x.castShadow || D.b + D.c) show.push(x); } drawn += D.b + D.c; // (the ones that throw a shadow come first: the shadows are drawn with those alone, then the picture with all)
    }
  }
  V.box.children = show; V.drawn = drawn;
}
