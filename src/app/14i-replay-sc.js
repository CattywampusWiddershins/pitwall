/*
  ---- The safety car in the 3D replay, the game's own (f1_safetycar_package/safety_car). It isn't in a recording, so it's put where it would be: out of the pit lane ahead of the leader when the
  safety car comes out (sample.sc 1), the field bunching up behind it, and back into the pit lane on its last lap. Its
  amber lamps on its roof flash in turn the whole time. In the replays and the Race Prediction both.
*/
const SC3 = { car: null, on: null };
/** The safety car, ready to draw (loaded once). */
function scModel() {
  return SC3.car ||= (async () => {
    const r = await window.api.replay3d.safetyCar(); if (!r?.ok) throw new Error(r?.error || 'No safety car'); const L = r3Read(r); const T = Object.fromEntries(Object.entries(r.tex).map(([k, t]) => [k, r3Tex(L, t)]));
    const std = (o) => new THREE.MeshStandardMaterial({ envMap: R3.env, side: THREE.DoubleSide, ...o });
    const M = { paint: new THREE.MeshPhysicalMaterial({ envMap: R3.env, side: THREE.DoubleSide, map: T.paint || null, color: T.paint ? 0xffffff : 0xb0b4b8, roughness: 0.35, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 }),
      details: std({ map: T.details || null, color: T.details ? 0xffffff : 0x202226, roughness: 0.5, metalness: 0.2 }), glass: std({ color: 0x0a0c0f, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8 }),
      carbon: std({ color: 0x0d0e10, roughness: 0.45, envMapIntensity: 0.6 }), wheel: std({ map: T.wheel || null, color: T.wheel ? 0xffffff : 0x1a1b1e, roughness: 0.45, metalness: 0.3 }),
      lights: std({ map: T.lights || null, color: 0xffffff, roughness: 0.3 }) };
    return { r, L, M };
  })();
}
/** A new copy of it: { g, spin: [pivots], lamps: the two amber lamps on the roof pod, which take turns }. */
function scBuild(m) {
  const g = new THREE.Group(), spin = []; const piv = {};
  for (const p of m.r.parts) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(m.L.f(p.pos), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(m.L.f(p.uv), 2)); geo.setIndex(new THREE.BufferAttribute(m.L.i(p.idx[0]), 1)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m.M[p.mat] || m.M.details); mesh.castShadow = true; const at = m.r.at?.[p.name];
    if (at) { const k = p.name.replace(/^(wheel|disc)_/, ''); let q = piv[k]; if (!q) { q = piv[k] = new THREE.Group(); q.position.set(...at); g.add(q); spin.push(q); } q.add(mesh); } else g.add(mesh);
  }
  const pod = [1.375, -0.65], lamps = [-1, 1].map((sd) => { const q = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.15), new THREE.MeshBasicMaterial({ color: 0xffa21a })); q.position.set(sd * 0.12, pod[0], pod[1]); g.add(q); return q; });
  g.visible = false; return { g, spin, lamps, r: 0.34 };
}
/** Where the safety car is at time t (seconds), or null: the periods come from the samples. */
function scPeriods(D) {
  if (SC3.D === D) return SC3.per; const out = []; let a = null; for (const s of D.samples) { if (s.sc === 1 && a == null) a = s.t; else if (s.sc !== 1 && a != null) { out.push([a, s.t]); a = null; } } if (a != null) out.push([a, D.samples[D.samples.length - 1].t]);
  SC3.D = D; SC3.per = out; return out;
}
/**
 * How a safety car period goes, worked out once with hindsight (the replay knows where everyone will be): it waits at
 * the end of the pit lane and pulls out just ahead of the leader as they come by (tJ, the gap then gJ); it holds 35 m
 * ahead; and on its last lap it goes into the pit lane just ahead of the leader (tI, gI), and down it at the speed limit.
 */
function scPlan(W, S, D, q) {
  const key = `${D.meta?.key}:${q[0]}:${W.len}`; if (SC3.plan?.key === key) return SC3.plan;
  const pl = W.pits?.[0]; const plan = { key, pl: null }; SC3.plan = plan; if (!pl || pl.n < 2) return plan;
  const len = pl.P[(pl.n - 1) * 5 + 4], m = (v) => ((v % W.len) + W.len) % W.len, sIn = m(pl.at[0]), sOut = m(pl.at[pl.n - 1]);
  const smp = D.samples; const leadAt = (t) => { let lo = 0, hi = smp.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (smp[k].t <= t) lo = k; else hi = k - 1; } return smp[lo].f.find(x => x[1] === 1)?.[0]; };
  const sOf = (t) => { const i = leadAt(t); const p = i == null ? null : S.poses(W, t).get(i); return p && p.line === W.lap ? p.s : null; }, ahead = (from, to) => m(to - from);
  let tJ = null, gJ = 0; for (let t = q[0] + 4; t < Math.min(q[1] - 30, q[0] + 240); t += 0.5) { const s = sOf(t); if (s == null) continue; const g = ahead(s, sOut); if (g > 40 && g < 160) { tJ = t; gJ = g; break; } }
  let tI = null, gI = 0; for (let t = q[1] - 1; t > (tJ ?? q[0]) + 30; t -= 0.5) { const s = sOf(t); if (s == null) continue; const g = ahead(s, sIn); if (g > 50 && g < 200) { tI = t; gI = g; break; } }
  return Object.assign(plan, { pl, len, sIn, sOut, tJ, gJ, tI, gI });
}
function scDraw(W, S, P, t, dt) {
  const D = RP?.data; const per = D ? scPeriods(D) : []; const q = per.find(([a, b]) => t >= a && t < b + 60);
  if (!q) { if (SC3.on?.g) SC3.on.g.visible = false; return false; }
  if (!SC3.on || SC3.on.W !== W) { if (SC3.on?.g) SC3.on.g.parent?.remove(SC3.on.g); SC3.on = { W, g: null }; const me = SC3.on; scModel().then((m) => { if (SC3.on !== me) return; Object.assign(me, scBuild(m)); W.S.add(me.g); R3.dirty = true; }).catch((e) => { console.warn('safety car', e); }); }
  const C = SC3.on; if (!C.g) return false; const Q = scPlan(W, S, D, q);
  let line = W.lap, s, o = 0;
  if (Q.pl && Q.tJ != null && t < Q.tJ) { line = Q.pl; s = Q.len - 30 + 30 * Math.max(0, 1 - (Q.tJ - t) / 3); } // (waiting at the end of the pit lane, then out)
  else if (Q.pl && Q.tI != null && t >= Q.tI) { line = Q.pl; s = Math.min(Q.len * 0.6, (t - Q.tI) * 22); } // (in, at the pit lane's speed limit; it stops part way down)
  else if (t >= q[1]) { C.g.visible = false; return false; }
  if (line === W.lap) {
    const lead = S.order().map(i => P.get(i)).find(p => p && p.line === W.lap); if (!lead) { C.g.visible = false; return false; }
    let gap = 35; if (Q.tJ != null) gap += Math.max(0, Q.gJ - 35) * Math.max(0, 1 - (t - Q.tJ) / 20); else gap += Math.max(0, 1 - (t - q[0]) / 30) * 105;
    if (Q.tI != null && t > Q.tI - 10) gap = Math.max(gap, 35 + (Q.gI - 35) * (1 - (Q.tI - t) / 10)); else if (Q.tI == null && q[1] - t < 25) gap = 35 + (25 - (q[1] - t)) / 25 * 185;
    s = lead.s + gap; o = lead.o * 0.4;
  }
  const p = r3At(W, line, s, o), on = { line, s, o }; const a = r3Ground(W, on, 1.3, 0), b = r3Ground(W, on, -1.3, 0);
  const fw = new THREE.Vector3(p.dx * 2.6, a - b, p.dz * 2.6).normalize(), up = new THREE.Vector3(0, 1, 0), rt = new THREE.Vector3().crossVectors(fw, up).normalize(); up.crossVectors(rt, fw);
  C.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt.clone().negate(), up, fw)); const was = C.g.visible ? C.g.position.clone() : null; C.g.position.set(p.x, (a + b) / 2, p.z); C.g.visible = true;
  const moved = was ? Math.min(30, was.distanceTo(C.g.position)) : 0; for (const w of C.spin) w.rotation.x += moved / C.r;
  const lit = Math.floor(performance.now() / 300) % 2; C.lamps.forEach((x, k) => x.material.color.setHex(k === lit ? 0xffb01a : 0x3a2405)); // (the lamps on the roof, in turn)
  return true;
}
function scClear() { if (SC3.on?.g) SC3.on.g.parent?.remove(SC3.on.g); SC3.on = null; }
