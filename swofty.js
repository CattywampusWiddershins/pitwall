// Pitwall — F1 25 add-ons installed with the SWOFTY launcher, read where they are (never copied, never changed).
//
// An add-on lists what it puts in the game (assets/*.json): "file.put" (its own file, and where in the game it goes) and
// "group.register" (a game archive with the add-on's laid over it: the add-on's pieces win, the game's fill the rest).
// A season add-on's database (db/season.json) says what each driver wore that year: their helmet and suit by name, and
// each team's logo. Classic Seasons (2016–2024, with its core add-on) and msyeett's 2014–2015 are laid out this way.
// Main process and its workers; no Electron.
'use strict';
const fs = require('fs');
const path = require('path');

const norm = (p) => String(p).replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
/** The folders add-ons are kept in: SWOFTY at a drive's root (or the game's drive), or in the user's folders. */
function roots(game) {
  const out = new Set(); for (const d of 'CDEFGHIJ') out.add(d + ':\\SWOFTY\\addons'); if (game) out.add(path.join(path.parse(game).root, 'SWOFTY', 'addons'));
  for (const v of ['LOCALAPPDATA', 'APPDATA', 'USERPROFILE']) if (process.env[v]) out.add(path.join(process.env[v], 'SWOFTY', 'addons'));
  return [...out];
}
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** A driver's name as a key: "Carlos Sainz" and "carlos_sainz-jr" alike. */
const nameKey = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').toLowerCase().replace(/^ms\d\d_/, '').replace(/[^a-z]/g, '').replace(/jr$/, '');

// the kinds of team logo the add-ons have: the team's logo (272 x 156), its square badge for the TV grid (180 x 180), its
// card in the online menus (700 x 640, on a background) — [kind, where the names are, the pictures' archive piece]
const LOGO_KINDS = [['wide', 'overrides.Contents.team_logos.Contents.f1_2023.Contents', 'team_logos.f1_2023.texarray.image'], ['badge', 'overrides.Contents.broadcast_ui_generic.Contents.grid_team_logos.Contents', 'broadcast_ui_generic.grid_team_logos.texarray.image'], ['card', 'overrides.Contents.teams.Contents.mp_team_select_logos.Contents', 'teams.mp_team_select_logos.texarray.image']];
let IDX = null;
/**
 * Everything the add-ons on this PC say, read once: { put: Map(game path → file), groups: Map(the add-on's archive →
 * the group's archives, game's first), kits: { year: [{ team, driver, key, helmet, suit }] }, teams: { year: { slot: logo } },
 * logos: Map(logo name → { file, res, at }), faces: [{ who, head, a }] (whose face a season add-on says a head is; a: the
 * add-on's folder), names: Map(add-on folder → its name) }.
 */
function index(game) {
  if (IDX && IDX.game === game) return IDX; const put = new Map(), groups = new Map(), kits = {}, teams = {}, logos = new Map(), faces = [], names = new Map();
  for (const root of roots(game)) {
    let A = []; try { A = fs.readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name); } catch { continue; }
    for (const a of A) {
      const dir = path.join(root, a); let L = []; try { L = fs.readdirSync(path.join(dir, 'assets')).filter(f => f.endsWith('.json')); } catch { /* none */ }
      for (const f of L) for (const o of readJson(path.join(dir, 'assets', f))?.ops || []) {
        if (o.op === 'file.put' && typeof o.source === 'string' && typeof o.target === 'string' && !o.source.includes('..')) { const k = norm(o.target); if (!put.has(k)) put.set(k, path.join(dir, o.source)); }
        else if (o.op === 'group.register' && Array.isArray(o.erps) && o.erps.length > 1) groups.set(norm(o.erps[o.erps.length - 1]), o.erps.map(norm));
      }
      // what each driver wore, and each team's logo, by season
      for (const o of readJson(path.join(dir, 'db', 'season.json'))?.ops || []) {
        if (o.op !== 'add-row' || !o.set) continue; const S = o.set;
        if (/driver_customisations/.test(o.table) && S.linked_driver_stat_id) {
          const m = /^(\d{4})-[a-z]+_(.+)$/.exec(S._metadata_ || ''); if (!m || !m[2].endsWith('_' + S.linked_driver_stat_id)) continue; const y = +m[1];
          (kits[y] ||= []).push({ team: m[2].slice(0, -S.linked_driver_stat_id.length - 1), driver: S.linked_driver_stat_id, key: nameKey(S.linked_driver_stat_id), helmet: S.helmet || null, suit: S.suit || null });
        } else if (o.table === 'entrants.teams' && S.timing_tower_texture_path) {
          const m = /^[a-z]+(\d\d)_(.+)$/.exec(S._metadata_ || ''); if (m) (teams[2000 + +m[1]] ||= {})[m[2]] = S.timing_tower_texture_path;
        }
      }
      // whose face each of its heads is: a driver's row that has one, or a change to an existing driver's
      let B = []; try { B = fs.readdirSync(path.join(dir, 'db')).filter(f => f.endsWith('.json')); } catch { /* none */ }
      for (const f of B) { let s = ''; try { s = fs.readFileSync(path.join(dir, 'db', f), 'utf8'); } catch { continue; } if (!s.includes('"head"')) continue; let J = null; try { J = JSON.parse(s); } catch { continue; }
        for (const o of J?.ops || []) {
          if (o.op === 'add-row' && /entrants\.drivers/.test(o.table || '') && typeof o.set?.head === 'string') faces.push({ who: String(o.set._metadata_ || ''), head: o.set.head, a });
          else if (o.op === 'set' && o.field === 'head' && /entrants\.drivers/.test(o.select || '') && typeof o.value === 'string') faces.push({ who: (/_metadata_=([^\]]+)/.exec(o.select) || [])[1] || '', head: o.value, a });
        } }
      { const m = readJson(path.join(dir, 'swofty.json')); if (typeof m?.name === 'string') names.set(a, m.name.slice(0, 60)); }
      // the team logos for the game's menus and TV graphics: each kind a texture array of pictures, the add-on's own after
      // the game's (the whole array put in its place) or alone (slices added to the game's)
      let E = []; try { E = fs.readdirSync(path.join(dir, 'erp')).filter(f => f.endsWith('.json')); } catch { /* none */ }
      for (const f of E) { const ops = readJson(path.join(dir, 'erp', f))?.ops || [];
        for (const [kind, at, res] of LOGO_KINDS) {
          const src = ops.find(o => (o.op === 'put-resource' || o.op === 'append-slices') && (o.resource || '').endsWith(res) && typeof o.source === 'string' && !o.source.includes('..')); if (!src) continue;
          const names = ops.filter(o => o.op === 'patch-pkg').flatMap(o => o.edits || []).filter(e => e.op === 'clone-entry' && e.at === at && e.as).map(e => e.as);
          names.forEach((n, i) => { const k = kind + ':' + n; if (!logos.has(k)) logos.set(k, { file: path.join(dir, src.source), res: src.resource, at: i, of: names.length }); });
        } }
    }
  }
  return IDX = { game, put, groups, kits, teams, logos, faces, names };
}

/** Where a file the game reads is: an add-on's, or the game's own. rel is from the game's folder ('2025_asset_groups/…' or a loose file). */
function where(game, rel) { const X = index(game); const k = norm(rel); return X.put.get(k) || X.put.get('2025_asset_groups/' + k) || path.join(game, rel); }
/** Whether the game, or an add-on, has a file. */
const has = (game, rel) => { try { return fs.statSync(where(game, rel)).isFile(); } catch { return false; } };

/**
 * An archive as the game would read it, with what add-ons lay over it: the archives of its group, the add-on's first
 * (rel under 2025_asset_groups). [] when there's none.
 */
function layered(game, rel) {
  const X = index(game), k = '2025_asset_groups/' + norm(rel), list = X.groups.get(k) || [k];
  return list.slice().reverse().map(p => { try { return fs.readFileSync(where(game, p)); } catch { return null; } }).filter(Boolean);
}

/** The helmet archive for a helmet's name ('cs16-mercedes_lewis_hamilton'), rel under 2025_asset_groups, or null. */
function helmetFile(game, name) {
  if (!/^[\w-]{1,80}$/.test(name)) return null; const X = index(game), pre = `2025_asset_groups/character_package/drivers/`;
  for (const g of ['male', 'female']) {
    const k = [...X.put.keys()].find(p => p.startsWith(`${pre}${g}/${name.toLowerCase()}/`) && p.endsWith('_helmet.erp')); if (k) return k.slice('2025_asset_groups/'.length);
    const d = path.join(game, '2025_asset_groups', 'character_package', 'drivers', g, name); try { const f = fs.readdirSync(d).find(x => x.endsWith('_helmet.erp')); if (f) return `character_package/drivers/${g}/${name}/${f}`; } catch { /* not the game's */ }
  }
  return null;
}
/** A suit's archives by its name: the team's ('cs16-mercedes') and, for a driver's own ('cs22-ferrari_charles_leclerc'), theirs. */
function suitFiles(name) {
  const m = /^([a-z0-9]+-[a-z0-9-]+?_?)(?:_([a-z][\w-]*))?$/.exec(name || ''); if (!m) return null;
  const team = m[2] ? m[1] : name; return { team, own: m[2] ? `character_package/drivers/male/${name}/${m[2]}.erp` : null, who: m[2] || null, base: `character_package/team_livery/${team}/${team}.erp` };
}

/**
 * What each season's drivers wore, for the renderer: { year: { drivers: { key: { team, helmet, suit } }, teams: { slot:
 * suit } } }, only what's on this PC. key is the driver's name as nameKey has it; slot the game's team slot (toro_rosso…).
 */
function kits(game) {
  const X = index(game), out = {};
  for (const [y, L] of Object.entries(X.kits)) {
    const D = {}, T = {}; const ok = (s) => { const f = s && suitFiles(s); return !!f && has(game, '2025_asset_groups/' + f.base) && (!f.own || has(game, '2025_asset_groups/' + f.own)); };
    for (const k of L) { const suit = ok(k.suit) ? k.suit : null, helmet = k.helmet && helmetFile(game, k.helmet) ? k.helmet : null; if (suit || helmet) D[k.key] ||= { team: k.team, suit, helmet };
      const ts = suit && suitFiles(suit).team; if (ts && !T[k.team] && ok(ts)) T[k.team] = ts; }
    out[y] = { drivers: D, teams: T };
  }
  return out;
}
/**
 * The faces add-ons bring that the game hasn't: { head: { k: [driver's name as nameKey has it], y: the season it's theirs
 * in or null, r: rank, n: a name for people } }. A season add-on's database says whose face it is (an 'ms14_' driver, or one
 * from a season add-on like 'f1-2010-season', is that year's: r 0); any other is known by its file's name (r 1), and one a
 * database names for no season after those (r 2: Classic Seasons' copies of More Driver Models' faces, one of them spoilt). One that also comes fitted to the suit's body ('_malerig') stands for both.
 */
function heads(game) {
  const X = index(game), pre = '2025_asset_groups/animation_package/scenes/cinematics/drivers/heads/', out = {}, from = new Map();
  for (const [k, f] of X.put) if (k.startsWith(pre) && k.endsWith('.erp') && !k.slice(pre.length).includes('/')) from.set(k.slice(pre.length, -4), f);
  const gameHas = (h) => { try { return fs.statSync(path.join(game, pre, h + '.erp')).isFile(); } catch { return false; } };
  const addon = (f) => { const p = String(f).replace(/\\/g, '/').split('/'), i = p.lastIndexOf('addons'); return i >= 0 ? p[i + 1] : ''; };
  const yearOf = (a) => { const m = /(?:^|\D)((?:19|20)\d\d)(?:\D|$)/.exec(a || ''); return m ? +m[1] : null; };
  const words = (s) => s.split(/[_-]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  for (const [h, f] of from) {
    if (gameHas(h) || h === 'mannequin' || (from.has(h + '_malerig') && !h.endsWith('_malerig'))) continue;
    const base = h.replace(/_malerig$/, '').replace(/^cs_/, '').replace(/_?(?:20)?\d\d$/, '');
    out[h] = { k: [nameKey(base)], y: null, r: 1, n: words(base), a: addon(f) };
  }
  for (const { who, head, a } of X.faces) {
    const h = out[head] ? head : out[head + '_malerig'] ? head + '_malerig' : null; if (!h || !who) continue; const o = out[h];
    const m = /^ms(\d\d)_/.exec(who), y = m ? 2000 + +m[1] : yearOf(a), bare = who.replace(/^.*?_driver_/, '').replace(/^ms\d\d_/, '');
    if (!o.k.includes(nameKey(bare))) o.k.unshift(nameKey(bare)); o.n = words(bare); if (y) { o.y = y; o.r = 0; } else if (!o.y) o.r = 2;
  }
  // the same driver twice (a Classic Seasons face and another add-on's): the add-on's name after it
  const seen = {}; for (const o of Object.values(out)) { if (o.y) o.n += ` (${o.y})`; (seen[o.n] ||= []).push(o); }
  for (const L of Object.values(seen)) if (L.length > 1) for (const o of L) o.n += ` · ${X.names.get(o.a) || o.a}`;
  for (const o of Object.values(out)) delete o.a;
  return out;
}
/** Each season's team logos the add-ons have: { year: { slot: logo name } }. */
function teamLogos(game) { const X = index(game), out = {}; for (const [y, T] of Object.entries(X.teams)) for (const [slot, n] of Object.entries(T)) if (X.logos.has('wide:' + n) || X.logos.has('badge:' + n)) (out[y] ||= {})[slot] = n; return out; }

/** A team logo by its name: { fmt: 'bc7', w, h, data } (one layer of the menus' texture array), or null. */
const LAYERS = new Map(); let lastBig = null;
/** A whole texture array of logos (L: where, from the index), its pictures one after another: { fmt, w, h, n, data }, or null. */
function bigArray(L, readErp, fragOf) {
  if (lastBig?.file === L.file && lastBig.res === L.res) return lastBig;
  const b = fs.readFileSync(L.file), E = readErp(b), R = E.res.find(x => x.id === L.res); if (!R) return null; const h = fragOf(b, E, R.frags[0]);
  const fmt = { 69: 'bc7', 70: 'bc7' }[h.readUInt32LE(8)]; if (!fmt) return null; const big = lastBig = { file: L.file, res: L.res, fmt, w: h.readUInt32LE(12), h: h.readUInt32LE(16), n: h.readUInt32LE(28), data: fragOf(b, E, R.frags[1]) };
  setTimeout(() => { if (lastBig === big) lastBig = null; }, 20000).unref?.(); return big; // (the whole array is big: let go of it soon)
}
function logo(game, name, readErp, fragOf, kind = 'wide') {
  const X = index(game), L = X.logos.get(kind + ':' + name); if (!L) return null; const key = L.file + '|' + kind + ':' + name; if (LAYERS.has(key)) return LAYERS.get(key);
  const big = bigArray(L, readErp, fragOf); if (!big) return null;
  const per = big.w * big.h, i = big.n - L.of + L.at; if (i < 0 || (i + 1) * per > big.data.length) return null; // (BC7: one byte a pixel)
  const t = { fmt: big.fmt, w: big.w, h: big.h, data: Buffer.from(big.data.subarray(i * per, (i + 1) * per)) }; LAYERS.set(key, t); return t;
}
/**
 * The add-ons' badges that are a season's own: many are the game's own for today's team, copied (Ferrari's with its
 * sponsor's, every year), and Pitwall has those already. A set of names, worked out once.
 */
let OWN = null;
function ownBadges(game) {
  if (OWN?.game === game && OWN.idx === index(game)) return OWN.set;
  const { readErp, fragOf } = require('./helmet-editor').lib, md5 = (b) => require('crypto').createHash('md5').update(b).digest('hex');
  const arrays = new Map(); for (const [k, L] of index(game).logos) if (k.startsWith('badge:')) { const a = L.file + '|' + L.res; if (!arrays.has(a)) arrays.set(a, { L, names: [] }); arrays.get(a).names.push([k.slice(6), L]); }
  const theirs = new Set(), mine = [];
  for (const { L, names } of arrays.values()) { let A; try { A = bigArray(L, readErp, fragOf); } catch { A = null; } if (!A) continue; const per = A.w * A.h;
    for (let i = 0; i < A.n - L.of; i++) theirs.add(md5(A.data.subarray(i * per, (i + 1) * per))); // (the game's own, before the add-on's)
    for (const [n, M] of names) { const i = A.n - M.of + M.at; if (i >= 0 && (i + 1) * per <= A.data.length) mine.push([n, md5(A.data.subarray(i * per, (i + 1) * per))]); } }
  const set = new Set(mine.filter(([, h]) => !theirs.has(h)).map(([n]) => n)); OWN = { game, idx: index(game), set }; return set;
}
/** A season's own team badges (180 x 180, BC7), by the game's team slot: { slot: { fmt, w, h, data } }. */
function seasonLogos(game, year) {
  const { readErp, fragOf } = require('./helmet-editor').lib, T = teamLogos(game)[year] || {}, own = ownBadges(game), out = {};
  for (const [slot, n] of Object.entries(T)) if (own.has(n)) { const t = logo(game, n, readErp, fragOf, 'badge'); if (t) out[slot] = t; }
  return out;
}

module.exports = { index, where, has, layered, helmetFile, suitFiles, kits, heads, teamLogos, logo, seasonLogos, nameKey, _reset: () => { IDX = null; LAYERS.clear(); } };
