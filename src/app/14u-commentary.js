/* Pitwall — the commentators (dev mode). Part of the renderer, split into files that load in order (see index.html). */
'use strict';
/*
  Commentary in Broadcast mode and in the race videos: up to three commentators, one for each of the race engineer's
  voices that's downloaded (Piper, on this PC). The lead calls the action as it happens; the experts beside them dig a
  little deeper and reflect, and in the quiet spells they talk among themselves. With one voice, it's the lead alone.

  They say what's on the screen, as it's shown: the opening (the Grand Prix, where it is, the circuit's numbers and its
  history, the tyres, the grid as it's called up), then the car the camera's on and the fight it's in, the graphics as
  they come up (Race Control, the fastest lap, a retirement, a pit stop, the battle), the replays, the flag, the parc
  fermé and the results. Only in a quiet spell, with no fight on screen, do they look elsewhere (someone catching someone).
  Nothing is said before it has happened: everything they know comes from the race up to that moment.

  The lines are built from pieces (see CM_T and CM_W), so a moment is rarely put the same way twice, and the choices
  last used are kept on this PC (cmMem) so the next race doesn't sound like the last one.
*/
const CM_DEF = { on: false, n: 3, lead: null, col: null, third: null, vol: 0.9 };
const cmCfg = () => ({ ...CM_DEF, ...(state.commentary || {}) });
const cmSet = (p) => { state.commentary = { ...cmCfg(), ...p }; store.save(); CM.scripts.clear(); };
const CM = { scripts: new Map(), synth: new Map(), ctx: null, out: null, cur: null, run: null, busy: null };
/* each level of excitement: Piper's pace, then played a little quicker (and so higher), and how loud */
const CM_LVL = [{ ls: 1.0, rate: 1, g: 0.85 }, { ls: 0.95, rate: 1, g: 0.92 }, { ls: 0.89, rate: 1.025, g: 1 }, { ls: 0.83, rate: 1.05, g: 1.06 }];
const CM_SEATS = ['lead', 'col', 'third'];
const CM_ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first', 'twenty-second'];
const CM_NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const CM_TYRE = { 16: 'soft', 17: 'medium', 18: 'hard', 7: 'intermediate', 8: 'wet' };
const cmTeamName = (t) => (t?.name || '').replace(/ (F1 Team|Formula One Team|Racing|Team)$/i, '').replace(/^Scuderia /, '');
/* what the commentators call the circuits */
const CM_CIRCUIT = { bra: 'Interlagos', ita: 'Monza', gbr: 'Silverstone', bel: 'Spa', mon: 'Monaco', jpn: 'Suzuka', aus: 'Albert Park', can: 'the Circuit Gilles Villeneuve', hun: 'the Hungaroring', aut: 'the Red Bull Ring', ned: 'Zandvoort', esp: 'Barcelona', mex: 'the Autódromo Hermanos Rodríguez', usa: 'the Circuit of the Americas', sgp: 'Marina Bay', abu: 'Yas Marina', bhr: 'Sakhir', sau: 'Jeddah', mia: 'Miami', chn: 'Shanghai', aze: 'Baku', lvg: 'Las Vegas', qat: 'Lusail', mad: 'the Madring', emi: 'Imola' };
/* what they know about each circuit: which way round it goes, how much it climbs and falls, a few things they'd say about it */
const CM_TRACK = {
  aus: { dir: 'clockwise', up: 'hardly any elevation change', bits: ['A lap around the lake in Albert Park, a street circuit that flows like a permanent one.', 'The walls are close here, and the grass is never far off the racing line.', 'Quick changes of direction through the middle of the lap.'] },
  chn: { dir: 'clockwise', up: 'very little elevation change', bits: ['That first corner just keeps on tightening, and it punishes the front tyres.', 'One of the longest back straights of the year, so overtaking is very much on.', 'Front left tyre wear is always the story here.'] },
  jpn: { dir: 'a figure of eight', up: 'around forty metres of elevation change', bits: ['The Esses in the first sector are as good as it gets for a driver.', 'One of the few circuits that crosses over itself.', 'Spoon and 130R, two of the great corners in the world.'] },
  bhr: { dir: 'clockwise', up: 'only a little elevation change', bits: ['Heavy braking zones and an abrasive surface, so the rear tyres take a beating.', 'The wind can blow sand onto the track here.', 'Several overtaking spots, so we should see some racing.'] },
  sau: { dir: 'anti-clockwise', up: 'barely any elevation change', bits: ['The fastest street circuit on the calendar, with walls everywhere.', 'Blind, sweeping corners along the Red Sea coast.', 'No room for error at all. Touch the wall here and it is over.'] },
  mia: { dir: 'anti-clockwise', up: 'very little elevation change', bits: ['A circuit built around the stadium, with long straights and a tight, twisty section.', 'The heat can be brutal on the drivers and the tyres.', 'Good overtaking chances at the end of the long straights.'] },
  emi: { dir: 'anti-clockwise', up: 'around thirty metres of elevation change', bits: ['An old-school circuit, narrow and fast, with gravel waiting at every corner.', 'Tamburello, Acque Minerali, Rivazza. Famous names, every one of them.', 'Overtaking is difficult here, so track position counts for a lot.'] },
  mon: { dir: 'clockwise', up: 'around forty metres of elevation change, up the hill to Casino Square', bits: ['Overtaking is close to impossible here, so qualifying was everything.', 'Through the tunnel, along the harbour. There is nowhere quite like it.', 'The hairpin is the slowest corner of the year.'] },
  esp: { dir: 'clockwise', up: 'around thirty metres of elevation change', bits: ['Every team knows this place inside out from testing.', 'A real test of a car, with every kind of corner.', 'The long main straight is the best place to pass.'] },
  can: { dir: 'clockwise', up: 'hardly any elevation change', bits: ['Long straights and heavy braking, on an island in the river.', 'The Wall of Champions waits at the final chicane.', 'Hard on the brakes, and the walls are right there.'] },
  aut: { dir: 'clockwise', up: 'more than sixty metres of elevation change', bits: ['A short lap with only ten corners, up in the hills of Styria.', 'Three big braking zones, and every one of them is an overtaking chance.', 'Track limits are always a talking point here.'] },
  gbr: { dir: 'clockwise', up: 'very little elevation change', bits: ['Maggotts, Becketts and Chapel. One of the great sequences of corners in the world.', 'The very first world championship race was held here, in 1950.', 'Fast and flowing, and the weather can change in minutes.'] },
  bel: { dir: 'clockwise', up: 'around a hundred metres of elevation change', bits: ['The longest lap of the year, through the Ardennes forest.', 'Eau Rouge and Raidillon, flat out and uphill.', 'It can be raining at one end of the circuit and dry at the other.'] },
  hun: { dir: 'clockwise', up: 'around thirty-five metres of elevation change', bits: ["Twisty and tight. People call it Monaco without the walls.", 'Very hard to overtake, so strategy decides a lot of races here.', 'It is usually very hot, and the drivers barely get a breather.'] },
  ned: { dir: 'clockwise', up: 'some elevation change through the dunes', bits: ['Banked corners, the steepest of them at the final turn.', 'A narrow, old-school track in the sand dunes by the sea.', 'Overtaking is tough, so the start matters a great deal.'] },
  ita: { dir: 'clockwise', up: 'very little elevation change', bits: ['The Temple of Speed. The lowest downforce of the year.', 'Long straights, big slipstreams and heavy braking into the chicanes.', 'The fastest lap of the season, by a long way.'] },
  aze: { dir: 'anti-clockwise', up: 'a climb up through the old town', bits: ['A huge straight along the seafront, and a castle section barely wider than a car.', 'Street circuit chaos is never far away here.', 'The slipstream on that straight is enormous.'] },
  sgp: { dir: 'anti-clockwise', up: 'hardly any elevation change', bits: ['A night race under the lights, and one of the toughest of the year.', 'Hot, humid and long. The drivers lose kilos in this one.', 'Walls everywhere, and very little room to pass.'] },
  usa: { dir: 'anti-clockwise', up: 'around forty metres of elevation change, most of it up to Turn 1', bits: ['That steep climb up to the first corner is one of the great sights of the season.', 'Fast esses in the first sector, a long straight, then a tight stadium section.', 'A bumpy surface that the drivers always talk about.'] },
  mex: { dir: 'clockwise', up: 'very little elevation change, but it is more than two thousand metres above sea level', bits: ['The thin air means less downforce and less cooling, whatever the wing.', 'A long run down to the first corner, and a stadium section with a huge crowd.', 'The engines and the brakes have to work hard to keep cool up here.'] },
  bra: { dir: 'anti-clockwise', up: 'around forty metres of elevation change', bits: ['A short lap, full of history, and that run up the hill to the line.', 'The Senna S at the first corner is the place to watch.', 'Rain and drama are part of the tradition here.'] },
  lvg: { dir: 'anti-clockwise', up: 'hardly any elevation change', bits: ['Down the Strip at night, one of the fastest straights of the year.', 'Cold track temperatures, so getting heat into the tyres is the challenge.', 'Long straights and slow corners: overtaking is very much possible.'] },
  qat: { dir: 'clockwise', up: 'very little elevation change', bits: ['Fast, flowing corners, one after another, under the lights.', 'Very tough on the tyres, and on the drivers.', 'It rarely lets the drivers rest on this lap.'] },
  abu: { dir: 'anti-clockwise', up: 'hardly any elevation change', bits: ['Day turns to night during this race.', 'A long straight and a twisty final sector around the hotel.', 'This place has decided more than a few championships.'] },
  mad: { up: null, bits: ['A brand new circuit for Formula 1, part street, part permanent.', 'Nobody has much experience here, so the teams are learning as they go.'] },
};

const cmApi = () => window.api?.engineer?.say ? window.api.engineer : null;
const cmHave = () => (engStatus?.voices || []).filter(v => v.installed).map(v => v.id);
/** Each commentator's voice: { lead, col?, third? }, one voice each, as many as are downloaded (and turned on). */
function cmVoices() {
  const E = cmCfg(), have = cmHave(); if (!have.length) return null; const out = {}, used = new Set(), n = Math.min(E.n >= 3 ? 3 : E.n >= 2 ? 2 : 1, have.length);
  for (const k of CM_SEATS.slice(0, n)) { let v = have.includes(E[k]) && !used.has(E[k]) ? E[k] : null; v ||= k === 'lead' && have.includes('gb-north') ? 'gb-north' : have.find(x => !used.has(x)); if (!v) break; out[k] = v; used.add(v); }
  return out;
}
const cmSeats = () => Object.keys(cmVoices() || {});
/** Commentary can be had: dev mode, a voice downloaded. */
function cmCan() { if (!DEV_MODE || !cmApi()) return false; if (!engStatus) { engRefresh(); return false; } return !!cmVoices(); }
/** Commentary is on (Broadcast mode's): it can be had, and it's turned on. */
function cmOn() { return !!cmCfg().on && cmCan(); }

/* ---- the words: pieces put together ---- */
/*
  A line is a template: (a|b|c) one of them, [a] sometimes, <name> one of CM_W's, {name} a fact (a template whose fact
  isn't known is passed over). Of the choices, those used least lately are the likeliest (kept on this PC, see cmMem).
*/
const CM_SKIP = { skip: true };
const cmHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const CMP = new Map();
function cmParse(s) {
  let t = CMP.get(s); if (t) return t; let i = 0;
  const seq = (stop) => { const out = []; let txt = ''; const flush = () => { if (txt) out.push(txt); txt = ''; };
    while (i < s.length && !stop.includes(s[i])) { const c = s[i];
      if (c === '(') { flush(); const a = i++; const alts = [seq('|)')]; while (s[i] === '|') { i++; alts.push(seq('|)')); } i++; const id = cmHash(s.slice(a, i)); out.push({ alt: alts, keys: alts.map((_, k) => id + '.' + k) }); }
      else if (c === '[') { flush(); i++; const q = seq(']'); i++; out.push({ opt: q }); }
      else if (c === '<') { flush(); const j = s.indexOf('>', i); out.push({ ref: s.slice(i + 1, j) }); i = j + 1; }
      else if (c === '{') { flush(); const j = s.indexOf('}', i); out.push({ slot: s.slice(i + 1, j) }); i = j + 1; }
      else { txt += c; i++; } }
    flush(); return out; };
  t = seq(''); CMP.set(s, t); return t;
}
const CM_MEM = { m: null, n: 0 };
function cmMem() { if (!CM_MEM.m) { CM_MEM.m = new Map(); try { const o = JSON.parse(localStorage.getItem('pw-cm-mem') || '{}'); CM_MEM.m = new Map(Object.entries(o.m || {})); CM_MEM.n = o.n || 0; } catch { /* none yet */ } } return CM_MEM.m; }
function cmMemSave() { const m = cmMem(); if (m.size > 9000) CM_MEM.m = new Map([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6000)); try { localStorage.setItem('pw-cm-mem', JSON.stringify({ n: CM_MEM.n, m: Object.fromEntries(CM_MEM.m) })); } catch { /* full: never mind */ } }
/** One of the choices (keys): the ones used least lately likeliest, those in `no` never. */
function cmChoose(X, keys, no) {
  const m = cmMem(), w = keys.map(k => { if (no?.has(k)) return 0; const at = m.get(k), age = at == null ? Infinity : CM_MEM.n - at; return age === Infinity ? 1 : Math.max(0.004, Math.min(1, (age / 1800) ** 1.5)); });
  const sum = w.reduce((a, b) => a + b, 0); if (sum <= 0) return -1; let r = X.rnd() * sum, k = 0; for (; k < keys.length - 1; k++) { r -= w[k]; if (r <= 0 && w[k] > 0) break; } while (w[k] === 0 && k > 0) k--;
  X.cur.push(keys[k]); return k;
}
function cmEx(nodes, o, X) {
  let s = ''; for (const n of nodes) {
    if (typeof n === 'string') s += n;
    else if (n.alt) s += cmEx(n.alt[cmChoose(X, n.keys)], o, X);
    else if (n.opt) { if (X.rnd() < 0.45) { const mk = X.cur.length; try { s += cmEx(n.opt, o, X); } catch (e) { if (e !== CM_SKIP) throw e; X.cur.length = mk; } } }
    else if (n.ref) { const W = CM_W[n.ref], L = typeof W === 'function' ? W(o) : W; if (!L?.length) throw CM_SKIP; const k = cmChoose(X, L.map(t => 'w' + cmHash(n.ref + t))); s += cmEx(cmParse(L[k]), o, X); }
    else if (n.slot && n.slot[0] === '?') { const v = o[n.slot.slice(1)]; if (v == null || v === '' || v === false) throw CM_SKIP; }
    else if (n.slot) { const v = o[n.slot]; if (v == null || v === '' || v === false || Number.isNaN(v)) throw CM_SKIP; s += v; }
  }
  return s;
}
const cmNumWord = (n) => { const o = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']; return n < 20 ? o[n] : t[n / 10 | 0] + (n % 10 ? '-' + o[n % 10] : ''); };
/** The words tidied: spaces, stops, capitals. */
function cmTidy(t) {
  t = t.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/([,.!?])(?=[A-Za-z])/g, '$1 ').replace(/,\s*([.!?])/g, '$1').replace(/\.{4,}/g, '...').replace(/([!?])\.(?!\.)/g, '$1').replace(/\b([aA]) (?=[aei]|o(?!ne)|u(?!ni|s)|8|11\b|18\b)/g, (m, a) => a === 'A' ? 'An ' : 'an ').trim();
  t = t.replace(/(\b\w+ tenths?|half a second|just over a second|\ba second|\d+(?:\.\d)? seconds)(.*?)(?:, (?:just |with )?\1 (?:in it|apart|between them|the gap)|\. \1 is the gap)/i, '$1$2'); /* (the same gap twice in a line: once) */
  t = t.replace(/(?<![\d.])\b(1|one) (lap|point|place|race|win|podium|second|year|season|pole|corner|stop)s\b/gi, '$1 $2'); /* ("1 laps" is "1 lap") */
  t = t.replace(/(^|[.!?:] )(\d{1,2})(?= [a-z])/g, (m, a, n) => a + cmNumWord(+n)); /* (a number starting a sentence written as words: "Two wins", not "2 wins") */
  t = t.charAt(0).toUpperCase() + t.slice(1); if (!/[.!?]$/.test(t)) t += '.'; return t.replace(/(?<!\.)([.!?]) ([a-z])/g, (m, a, b) => `${a} ${b.toUpperCase()}`);
}
/*
  Every sentence said (four words or more) is kept, as a short hash, so it isn't heard again: a line with one is passed
  over while there's another to say (the oldest go first once there are too many).
*/
const CM_HEARD = { s: null, list: null, dirty: false, max: 60000 };
const cmSentences = (t) => t.split(/(?<=[.!?])\s+/).map(x => x.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.split(' ').length >= 4);
function cmHeard() { if (!CM_HEARD.s) { let L = []; try { L = JSON.parse(localStorage.getItem('pw-cm-heard') || '[]'); } catch { /* none yet */ } CM_HEARD.list = Array.isArray(L) ? L : []; CM_HEARD.s = new Set(CM_HEARD.list); } return CM_HEARD.s; }
function cmHear(text) { const S = cmHeard(); for (const x of cmSentences(text)) { const h = cmHash(x); if (S.has(h)) continue; S.add(h); CM_HEARD.list.push(h); } if (CM_HEARD.list.length > CM_HEARD.max) { for (const h of CM_HEARD.list.splice(0, CM_HEARD.list.length - CM_HEARD.max)) S.delete(h); } if (!CM_HEARD.dirty) { CM_HEARD.dirty = true; setTimeout(cmHeardSave, 4000); } }
function cmHeardSave() { CM_HEARD.dirty = false; try { localStorage.setItem('pw-cm-heard', JSON.stringify(CM_HEARD.list || [])); } catch { /* full */ } }
/** Whether a line can be said: no sentence of it said in this script, nor (unless `old`) heard before. */
function cmFresh(X, text, old) { const H = cmHeard(); for (const x of cmSentences(text)) { const h = cmHash(x); if (X.saidS.has(h) || (!old && H.has(h))) return false; } return !X.said.has(text.toLowerCase()); }
/** A line from a bank of templates (CM_T's name, or a list): { text, uses } or null. */
function cmLine(X, bank, o) {
  const L = typeof bank === 'string' ? CM_T[bank] : bank; if (!L?.length) return null; const keys = L.map(t => 't' + cmHash(t)), no = new Set();
  const miss = {}; let old = null;
  for (let n = 0; n < Math.min(48, L.length * 3 + 4); n++) {
    X.cur = []; const k = cmChoose(X, keys, no); if (k < 0) break; if (L[k].includes('<')) X.cur[0] += '~';
    try { const text = cmTidy(cmEx(cmParse(L[k]), o, X)); if (cmFresh(X, text)) return { text, uses: X.cur }; if (!old && cmFresh(X, text, true)) old = { text, uses: X.cur }; if ((miss[k] = (miss[k] || 0) + 1) >= 3) no.add(keys[k]); }
    catch (e) { if (e !== CM_SKIP) throw e; no.add(keys[k]); }
  }
  return old && { ...old, old: true };
}
function cmCommit(X, ln) { const m = cmMem(); for (const k of ln.uses) { if (k.endsWith('~')) m.set(k.slice(0, -1), ++CM_MEM.n - 900); else m.set(k, ++CM_MEM.n); } X.said.add(ln.text.toLowerCase()); for (const x of cmSentences(ln.text)) X.saidS.add(cmHash(x)); }
/** How long a line takes to say (s), roughly, before it's been said. */
function cmEst(text, lvl) { const w = text.split(/\s+/).length, p = (text.match(/\.\.\.|[.!?,;:]/g) || []).length; return (0.2 + w * 0.29 + p * 0.1) * CM_LVL[lvl].ls / CM_LVL[lvl].rate; }
/** A script's maker: its random numbers, what it's said, which commentators there are. */
function cmMaker(seed) { const seats = cmSeats(); return { rnd: seeded(seed + ':' + CM_MEM.n), said: new Set(), saidS: new Set(), cur: [], seats, has: (w) => seats.includes(w), ex() { const e = seats.filter(x => x !== 'lead'); return e.length ? e[Math.floor(this.rnd() * e.length)] : null; } }; }

/* the shared pieces */
const CM_W = {
  excl: ['Oh!', 'Yes!', 'Look at this!', 'Here we go!', 'Oh, I say!', 'There it is!', 'Wow!', 'Oh, wonderful!', 'Brilliant!', 'Oh, yes!', 'Now then!'],
  good: ['lovely', 'superb', 'brilliant', 'neat', 'clinical', 'textbook', 'tidy', 'decisive', 'clean', 'gutsy', 'bold', 'well-judged', 'smart'],
  passv: ['is past', 'gets by', 'goes by', 'slips past', 'sweeps past', 'muscles past', 'gets the better of', 'picks off', 'makes the move on', 'gets the job done on', 'finds a way past', 'pounces on', 'nips past', 'is through on', 'gets ahead of', 'deals with'],
  stick: ['and makes it stick', 'and that is done', 'and it is clean', 'no messing about', 'and that is that', 'job done', 'and holds it'],
  close: ['right on the tail of', 'all over the back of', 'glued to the gearbox of', 'filling the mirrors of', 'right with', 'breathing down the neck of', 'sitting right behind', 'within touching distance of', 'tucked in behind', 'hounding'],
  closing: ['closing in, closing in', 'reeling in {b}', 'right on the gearbox', 'getting a run', 'all over the back of {b}', 'looking for a way through', 'lining it up', 'with a great exit', 'in the slipstream'],
  lunge: ['goes for it', 'dives for the gap', 'lunges', 'puts the nose in', 'pulls out of the slipstream', 'commits', 'has a look', 'sends it'],
  brakes: ['late on the brakes', 'very late on the brakes', 'right on the limit', 'deep into the corner', 'on the very edge', 'brave on the brakes'],
  makes: ['but makes the corner', 'and makes it stick', 'and gets it done', 'and holds on', 'and it is done', 'and it works', 'and it is clean'],
  fight: ['the fight for <place>', 'the battle for <place>', 'the scrap over <place>', 'a lovely duel for <place>', 'a proper fight over <place>'],
  place: (o) => o.pos === 1 ? ['the lead', 'the lead of the race'] : [`P${o.pos}`, `${CM_ORD[o.pos]}`, `${CM_ORD[o.pos]} place`],
  watch: ['Let us have a look at', 'Here is', 'Have a look at', 'Look at', 'We join', 'Focus now on', 'Over to', 'Keep an eye on', 'Now to'],
  craft: ['Incredible racecraft', 'Superb racecraft', 'Brilliant driving', 'Wonderful stuff', 'Proper racing', 'Lovely driving', 'Top drawer'],
  yes: ['Absolutely.', 'Yes.', 'Exactly.', 'Quite right.', 'For sure.', 'Without a doubt.', 'Definitely.', 'Agreed.', 'Indeed.', 'I think so, yes.'],
  hmm: ['Well,', 'I mean,', 'You know,', 'Honestly,', 'To be fair,', 'Look,', 'I have to say,', 'For me,', 'Mind you,'],
};
/* the templates, by what's being said ("lead" lines call it; "ex" lines are the experts' reflections) */
const CM_T = {
  /* ---- the opening ---- */
  welcome: ['(Hello, and|Hello again, and|Hello everyone, and) welcome to the {year} {gp}.', 'Welcome (along |)to {city}, (and|for) the {gp}.', 'It is race day (here |)(in|at) {circuit}. (Welcome to the {gp}.|This is the {gp}.)', '(Hello and welcome.|Welcome, everyone.) It is the {gp}, (and we are live from|coming to you from) {city}.', 'Good to have you with us for the {gp}.', 'This is the {gp}, and you join us (live |)(from|at) {circuit}.', 'Welcome to {city}! (The {gp} is about to begin.|It is time for the {gp}.)'],
  welcomeEx: ['(And what a place to be|Great to be here|Always a special one, this).', "I've been looking forward to this one (all week|for a while).", '(It is a lovely day for it|The atmosphere is building already|The grandstands are filling up nicely).', 'One of my favourite weekends of the year.', 'There is a real buzz around the place today.'],
  place: ['(Round {round} of {rounds}|Round {round}) (brings us|takes us) to {country}(.|, and {city}.)', 'Round {round} of {rounds}, and we are in {country}.', 'We are in {city}, {country}, for round {round} (of {rounds}|).', '(From the {prev} last time out|After the {prev}), (we head to|it is on to|the circus moves to) {country}.', '{country} hosts round {round} (of the championship|of the season|of {rounds}).'],
  champIn: ['{l1} (comes into this one|arrives here|goes into the weekend) (leading the championship|top of the standings), {pts} points (clear of|ahead of) {l2}.', '{l1} leads the (championship|title race|standings) by {pts} (points |)over {l2} (going into this one|coming into today|before the start).', 'In the championship, it is {l1} (ahead|in front|on top), {pts} points clear of {l2}.', '{pts} points is the gap at the top: {l1} ahead of {l2}.'],
  champInLevel: ['{l1} and {l2} are (level on points|tied) at the top of the championship.', 'It could not be closer: {l1} and {l2} level on points.'],
  champInEx: ['With {left} races left, (every point|every position) (counts|matters) from here.', '{left} races to go, and (that gap can swing|anything can happen) (in a hurry|quickly).', 'A big day for both of them.', 'It is all to play for.', "That is not a big gap. A bad day for {l1} and it's gone.", 'Momentum matters at this stage of the year.'],
  champInFirst: ['(It is|And it is) the (first|opening) race of the season. (Everyone starts on zero.|A clean sheet for everyone.)', 'Round one. (Nobody knows who has the quickest car yet.|This is where we find out who has done the best job over the winter.)'],
  decider: ['(And|Today,) the championship (will be decided|is decided) here. (It is the final race.|One race left.)', 'This is it. The final round, and the title (is on the line|goes to the wire).', 'Everything comes down to this race.'],
  trackStats: ['{laps} laps of {circuit} today, (each one|each lap) {km} kilometres(.|, a race distance of {dist} kilometres.)', '{circuit}: {km} kilometres (a lap|around), {laps} laps, {dist} kilometres in all.', 'The lap is {km} kilometres long, and there are {laps} of them to do today.', '(Here is|This is) {circuit}. {km} kilometres, {laps} laps.', '{laps} laps (to go|lie ahead), (over|around) {km} kilometres of {circuit}.'],
  trackShape: ['{corners} corners, (run|and it runs) {dir}(.|, with {up}.)', 'It runs {dir}, {corners} corners in all(.|, and {up}.)', 'There are {corners} corners, and {up}.', '{corners} (corners|turns) in a lap, {dir}.', '{corners} corners to deal with, and {up}.'],
  trackShapeNoDir: ['{corners} corners, and {up}.', 'There are {corners} corners to a lap here.'],
  trackBit: ['{bit}'],
  trackRecord: ['The lap record is a {rec}, set by {recBy} (back |)in {recYear}.', '{recBy} holds the lap record here, (a|with a) {rec} from {recYear}.', '(That lap record|The record) still belongs to {recBy}: {rec}, in {recYear}.'],
  lastWin: ['(Last time out here|The last time we were here|Last year), {w1} (won|took the win|was the winner).', '{w1} (won here last time|is the most recent winner here|won the last race here).', 'The last winner here? {w1}.'],
  winners: ['(Recent winners here|The last few winners here|The recent roll of honour): {wl}.', '{wl}. (Those are|That is) the last few winners here.'],
  most: ['{mw} has won here {mn} times in the last {mm} visits. (Nobody has done better.|The most of anyone on the grid.)', '(The most successful driver here lately is {mw}|Nobody has won here more often lately than {mw}), with {mn} wins in the last {mm} (races|visits).', '{mw} loves this place: {mn} wins in the last {mm} (races|years).'],
  mostEx: ['(A good record to bring here|That will give {mw} some confidence).', 'Some drivers just click with a circuit.', 'Form like that counts for something.'],
  tyres: ['(The tyres|The compounds) this weekend: the C{c1} is the hard, the C{c2} the medium, and the C{c3} the soft.', '(We have|They have brought|The selection is) the C{c1}, C{c2} and C{c3} (this weekend|for this race|here).', 'Hard, medium and soft this weekend are the C{c1}, the C{c2} and the C{c3}.', 'The (selected|nominated) compounds: C{c1}, C{c2} and C{c3}.'],
  tyresSoft: ['The softest tyres in the range here.', 'Soft tyres all round for this one, and that means plenty of degradation.', 'That is an aggressive choice. Expect the softs to struggle over a long run.'],
  tyresHard: ['The hardest compounds of the lot. This place is tough on tyres.', 'A conservative selection, because this track takes a lot out of the rubber.', 'They have brought the hard end of the range, and you can see why.'],
  tyresMid: ['(A middle of the range selection|The usual sort of selection for here).', 'Nothing too extreme on the tyre front.'],
  tyrePace: ['In practice, the medium was about {mp} slower than the soft, the hard about {hp} off.', 'Practice suggested the medium is {mp} slower than the soft over a lap(.|, and the hard {hp}.)', 'On the long runs, the medium was {mp} down on the soft.'],
  tyrePaceEx: ['So the soft is the quick tyre, but how long will it last?', 'That gap will shape the strategy.', 'It is all about the balance between pace and life.', 'Not a huge difference, so the medium could be the race tyre.'],
  air: ['(And there is the grid.|There is the grid, all set.|The grid is formed.) {pole} (on pole|at the front|leads them off) for {tpole}.', '{pole} starts from pole (position |)(today|for this one).', '(Up at the front|Right at the front), {pole}, in the {tpole}.', 'The cars are (in place|lined up), {pole} (at the front|on pole).'],
  airEx: ['(Twenty cars, twenty dreams.|Now the nerves kick in.|This is the moment the drivers live for.)', '(The run to the first corner|That first corner) (really matters here|could change everything).', 'The most dangerous part of the race is coming up.', 'You can feel the tension.', 'Heart rates going up all along the grid.'],
  airWet: ['And it is wet. (A tricky start ahead.|This could be chaotic.|Visibility will be poor at the start.)'],
  gridIn: ['(Here is how they line up.|Here is the starting grid.|Let us run through the grid.|The starting order, then.|This is how they will start.)', 'The grid for the {gp}.', '(Let us go through the grid|Here is the grid), from the back.'],
  gridRowShort: ['{x}, {y}.', '{x} and {y}.', '{x}, then {y}.'],
  gridOneShort: ['{x}.', 'And {x}.'],
  gridRow: ['{x}, {y}.', '{x} and {y}.', 'Row {row}: {x} and {y}.', '{x}, alongside {y}.', '{?later}Then {x} and {y}.', 'Row {row}, {x} with {y}.', '{x} in {ox}, {y} {oy}.', '{x}, then {y}.', 'In {ox}, {x}. {y} {oy}.', '{x} and {y} on row {row}.'],
  gridRowMates: ['An all-{team} row {row}: {x} and {y}.', 'Both {team} cars on row {row}, {x} ahead of {y}.', '{x} and {y}, the {team} team-mates, side by side.', 'Row {row}, {team} and {team}: {x}, {y}.'],
  gridOne: ['{x} (in {ox}|on row {row}).', 'Row {row}, {x}.'],
  gridSecond: ['(On the second row|Row two), {x} and {y}.', 'Third and fourth, {x} and {y}.', '{x} in third, {y} fourth.'],
  gridFront: ['(And on the front row|The front row), {y}... (and on pole|alongside the pole sitter), {x}!', '{y} second... and on pole, {x}!', 'And on pole position, {x}! {y} alongside.', 'Pole position: {x}! (With|And) {y} on the front row.'],
  /* ---- the start ---- */
  lights: ['(The lights are coming on|Lights coming on)...', '(Here we go.|Here we go then.) The lights...', 'Five red lights...', 'The lights are on...'],
  go: ['(And|Lights out and) away they go!', 'Lights out, and away (we go|they go)!', 'And it is lights out! The {gp} is (under way|on)!', 'Go, go, go!', 'They are away!', 'And we are racing!', 'Away they go (at|in) {city}!'],
  t1: ['{a} (leads|is in front) (into|through) the first corner!', '{a} (keeps|holds) the lead (into|through) Turn 1.', '{a} (gets|makes) a (great|good|clean|strong) start and leads.', 'It is {a} (in front|ahead|leading) (after the start|as they settle).', '{a} (holds on|keeps the lead) (as they go through|through) the opening corners.'],
  t1new: ['{a} (takes|has taken) the lead (from {b}|off the line)!', '{a} has (jumped|beaten) {b} (off the line|into the first corner)!', 'What a start from {a}! (In front|Ahead|Into the lead)!', '{b} (has lost|loses) the lead to {a}!'],
  t1Ex: ['(That is exactly what|Just what) {a} (needed|wanted).', '{a} (got that|nailed that start|timed that) (perfectly|beautifully|just right).', 'The start can make or break a race here.', 'Clean at the front, (at least|which is a good start).', 'Plenty of jostling behind.', "{bl} won't be happy with that getaway."],
  /* ---- a shot: what we're looking at ---- */
  frameLead: ['<watch> the leader, {a}(.|, in the {ta}.)', '{a} (leads|is leading) the {gp}(.|, {gap} ahead of {b}.)', '{a} (in front|out in front|at the head of the field), {gap} (clear|ahead) of {b}.', 'The leader, {a}, (on lap {lap}|with {left} laps to go).', '(Out front|At the front), {a} (has|holds) a {gap} lead over {b}.', '{a} (still leads|is still in front)(.|, {b} {gap} behind.)'],
  frameLeadEx: ['{a} (looks|seems) (in control|very calm) out there.', 'The (gap|lead) is {trendw}.', '{a} (just|simply) has to (bring it home|keep it tidy|manage this).', "{b} is going to need (something special|a mistake from {a}|a different strategy).", '(Lovely|Very smooth|Very tidy) (driving|from {a}), (no mistakes|nothing wasted).', '{a} is on {tyre}s, {age} laps old, and the lap times are (still good|holding up).'],
  frameFight: ['<watch> <fight>: {a} (and|with) {b}.', '{b} is <close> {a} in <fight>.', '(Here is|This is|Look at this,) <fight>(, {b} and {a}|. {b} chasing {a}).', '{gap} between {a} and {b} in <fight>.', '{b} (has caught|is on|has closed up on) {a}. (This is <fight>.|<fight>.)', '{b} and {a}, (nose to tail|close together), (for|fighting over) <place>.', '{b} is {gap} (behind|off the back of) {a}. (This is|It is) <fight>.'],
  frameFightEx: ['{b} (has the|is on) (fresher|younger) tyres: {agb} laps old, to {aga} on the car of {a}. (That could tell.|That matters.)', '{b} (is|has been) taking {rate} a lap out of {a}. (It is coming.|Something will happen here.)', 'The gap (was|has come down from) {was} a lap ago.', "{a} (has|has got) {b} (in the mirrors now|all over the back of the car), and {a} knows it.", 'Within a second, so {b} has {drs}. (That helps.|Big help on the straight.)', '{b} is on {tb2}s, {a} on {ta2}s. (Different strategies.|An interesting tyre battle.)', '(It is|This is) {ta} against {tb}, (and both teams need it|and neither will back down).', '{a} has to (be careful|place the car just right|get the exits right) here.', 'This could (go on for a while|get interesting|be the fight of the race).', '{b} looks (quicker|faster|stronger) (through the slow corners|on the exits|right now).'],
  frameMates: ['Team-mates fighting. The pit wall will be watching this one (nervously|closely).', '{a} and {b}, team-mates, and neither will give an inch.', 'The {ta} pit wall (must be|will be) (nervous|holding its breath) here.'],
  frameRun: ['<watch> {a}, (running|in) P{pos}(.|, {gapa} behind {c}.)', '{a}, in the {ta}, (running|currently) P{pos}.', '(Here is|There is) {a}, P{pos} (at the moment|right now).', '{a} (is|runs) P{pos}, (on|with) {tyre}s, {age} laps old.', 'P{pos} for {a} (at the moment|for now).'],
  frameRunEx: ['{a} started {sta}, so (that is|it is) {gainw}.', '{a} (has been|is) on a {tyre} tyre for {age} laps now.', '(A|It is a) (quiet|steady|solid|lonely) race for {a}(.|, so far.)', '{a} is {gapa} (behind|off) {c}, and {gapb} clear of {d}.', 'Clean air for {a}, which helps the tyres.'],
  frameMe: ['(Let us check on|Here is|Over to) {a}, (running|in) P{pos}.', '{a}, P{pos} (at the moment|right now)(.|, in the {ta}.)'],
  framePit: ['{a} is in the pit lane.', '(And |){a} (is in|comes in|peels into the pits)(.|, from P{pos}.)', 'Pit stop for {a}(.|, from P{pos}.)'],
  /* ---- moves: the lead calls them as they happen ---- */
  passLead: ['{a}, <closing>... and {a} <lunge>! <brakes>... <makes>! {a} (leads the {gp}|is the new leader|takes the lead)!', '(<excl> |){a} (has done it|is through|gets it done)! {a} (leads|leads the {gp}|is the new leader)!', '(Here it comes|Here we go)... {a} (alongside|right there with) {b}... (and|and yes,) {a} (takes the lead|leads the race|is in front)!', '(Into the lead|To the front) goes {a}! (Past|Ahead of) {b}(!|, and {b} can do nothing about it!)', '{b} (cannot|cannot) hold on! {a} (leads|is in front)!', '(The lead changes hands!|We have a new leader!) {a} <passv> {b}!', '{a} <lunge>... <brakes>... and {a} (takes the lead|leads)! (What a move!|Brilliant!)'],
  passTop: ['{a}, <closing>... and {a} <lunge>! <brakes>, <makes>! {a} (moves up to|takes|is up to) <place>.', '(<excl> |){a} <passv> {b}! (That is|Up to) <place>!', '{a} (is through|goes by|gets by)! <place> for {a}!', '{b} (loses|gives up|has to give up) <place> to {a}!', '{a} <passv> {b}, <stick>. <place>!', '{a} (has a look|goes for it)... (and|yes,) {a} is (through|past|by)! <place> for {a}!', '{a} <lunge>... (and|and yes,) {a} (has|gets) <place>!', 'There (it is|is the move)! {a} on {b}, (for|and that is) <place>!', '{a}, <closing>... (and|and now) alongside {b}... (and|yes,) through! <place>!'],
  pass: ['{a} <passv> {b}(.|, for P{pos}.)', '{a} (is up to|moves up to) P{pos}, (past|ahead of) {b}.', '{b} (loses|drops) a place to {a}.', 'P{pos} (goes|now goes) to {a}, (at the expense of|from) {b}.', '{a} (gets|takes) P{pos} (from|off) {b}.', '{a} is (past|by|through on) {b}.', 'And {a} <passv> {b}.', '(That is|There is) a move from {a}, (past|on) {b}.', '{a}, <closing>... and through. P{pos}.'],
  lost: ['{b} (has lost|loses|drops) <place> to {a}.', '{a} (is past|gets by) {b}. {b} (drops to|is down to) P{posb}.', '(Bad news for|Not good for) {b}: {a} (is through|is past|has gone by).'],
  passBack: ['(And |){a} (comes straight back|goes straight back past|fights back)! {a} (is back ahead|retakes the place|is back in front)!', '{a} (hits back|strikes back)! (Back past|Straight back past) {b}!', 'And {a} (retakes|takes back) <place>! (What a fight!|They are at it!)'],
  /* ---- moves: the experts look deeper ---- */
  passLeadEx: ["I don't think {b} (expected that|saw that coming|was ready for that). {a} was so late on the brakes. <craft>!", "<hmm> that has been coming for a few laps. {a} has been (quicker|faster) (everywhere|in every sector), and {b} (just|simply) ran out of (answers|options).", "That is (huge|massive|the big one). Clean air for {a} now, and that is worth (a lot|so much) here.", "(Now|And now) {a} has to (pull away|make it stick|manage the gap). {b} won't (give up|go away) (easily|quietly).", "{a} set that up (beautifully|perfectly) out of the corner before. It is all about the exit.", "Look at the tyres. {a} is on {tyrea}s, {agea} laps old, and {b} has {ageb} laps on those {tyreb}s. That is the difference.", "That could be the moment that decides the race. (Committed, decisive, and fair.|Brave, and totally fair.)"],
  passTopEx: ["I don't think {b} (expected that|saw that coming|was ready for that). {a} was so late on the brakes. <craft>!", "{b} tried to cover it, but {a} was (already|) committed by then. Nothing {b} could do.", "(That had been coming|You could see that coming) for a while. {a} has (real|serious) pace (today|right now).", "{b} left the door open, just a fraction, and {a} (pounced|was straight in there). <craft>.", "Look at the tyres. {a} on {tyrea}s, {agea} laps old, {b} {ageb} laps into a stint on {tyreb}s.", "With {drs}, {b} was always going to be vulnerable on that straight.", "{a} (judged|placed) that (perfectly|beautifully). Not too early, not too late.", "Big points for {ta}, that. (They needed it.|Every place counts.)", "(Now|And now), can {a} pull away? {b} will be (right there|looking for the switchback)."],
  passEx: ['(Neat|Tidy|Clean|Simple) (enough|stuff).', '{b} could not (fight it|hold on|hold on to it).', 'That was coming.', '{a} has the pace, no question.', 'Points on the line there.', '{b} will be (disappointed|frustrated) with that.'],
  passThird: ["From a strategy point of view, (that is|it is) (huge|important) for {ta}.", 'And that puts {a} into clean air, (which is|and that is) where the tyres work best.', '{b} might want to think about the strategy now.', 'The {ta} pit wall will be (happy|delighted) with that.'],
  passBackEx: ['(What a fight|They are not giving an inch|This is brilliant racing)! Neither (of them|one) is backing down.', '(Back and forth|Ding dong)! (I love it.|This is great.) Proper wheel to wheel racing.', "{b} thought that was done. Not a chance! <craft>."],
  contact: ['(Oh|Oh no), contact! {a} and {b} (have touched|touch|have made contact)!', '(They have made contact!|Contact!) {a} and {b}!', '(Oh! |)(Wheel to wheel|Side by side), and {a} and {b} (touch|make contact)!', 'Contact between {a} and {b}! (That could be costly!|Is there damage?)'],
  contactEx: ['(We will see if|I wonder if) the stewards (want a look at that|will be interested in that).', 'Hard to say whose fault that was (from here|at first look). (Let us see the replay.|We need another angle.)', '(Let us hope|Fingers crossed) there is no damage there.', 'Very (close|near) to the limit, that. Neither (wanted|was going) to give way.', 'That was (tight|very tight|a bit too close). (Racing incident, for me.|Hard racing.)'],
  outSeen: ['{a} is (slowing|in trouble|stopping)! (Something is wrong!|Oh no!)', '(Oh no, |){a} (is stopping|has stopped|is coming to a halt)!', '(Oh, and|And) {a} (is out|is in trouble|has a problem)!'],
  /* ---- the pits ---- */
  pitIn: ['{a} (is in|comes in|dives in|peels into the pit lane)(.|, from P{pos}.)', 'Pit stop for {a}(.|, from P{pos}.)', '{a} (heads|turns) into the pits.', 'In (comes|goes) {a}(.|, for a stop.)', 'And {a} (pits|stops)(.|, from P{pos}.)'],
  pitInEx: ['(That is the stop we expected|Right on schedule|About when we thought).', '(A little|Slightly) (earlier|sooner) than I (expected|thought).', '{a} has done {age} laps on those {tyre}s.', 'Let us see where {a} (comes out|rejoins).', '(The team needs|They need) a good stop here.'],
  pitOut: ['{a} (is out|rejoins|is back out), (on|with) {tyre}s, (in|and it is) P{pos}.', '{a} (comes|is) out in P{pos}, on (fresh |new |){tyre}s.', 'Back out goes {a}, {tyre} tyres, P{pos}.', '{a} (rejoins|is back on track) in P{pos}.'],
  pitGfx: ['{lane} (seconds |)in the pit lane for {a}(.|, {tyre}s fitted.)', '(A|That is a) {lane} (second |)stop for {a}(.|, and {a} rejoins P{pos}.)', '{a} rejoins in P{pos}, {tyre}s on.', '(Good|Decent|Solid) stop for {a}: {lane} in the pit lane.'],
  pitGfxEx: ['(A good|A tidy|A decent) job from the crew.', 'That (should|could) work out (nicely|well).', 'Now we see (how quickly|if) {a} can get the tyres working.', 'Fresh tyres, and plenty of laps to use them.'],
  ucMade: ['And the undercut (has worked|works|pays off)! {a} (is ahead of|comes out ahead of|has jumped) {b}!', '{a} (jumps|leapfrogs) {b} (in the stops|through the stops)!', '(The undercut|That early stop) (works|has worked) for {a}. (Ahead of|In front of) {b} now.'],
  ucMadeEx: ['That is the power of (fresh|new) tyres. The out lap made all the difference.', '(Great|Good|Clever) call from the pit wall. They saw the chance and took it.', '{b} stayed out (too long|a lap too long), and paid for it.'],
  ucCov: ['{b} (covers it off|stays ahead)! The undercut (did not work|has not worked).', '{b} (comes out|rejoins) (just |)(ahead of|in front of) {a}. (Covered.|Not this time.)'],
  ucCovEx: ['(Close|So close), but not (close|quite) enough for {a}.', '{tb} got that (one |)right. They reacted at exactly the right time.'],
  /* ---- the graphics ---- */
  drs: ['{drs} (is enabled|is now enabled|is on)(.|, the racing can really begin.)', 'Race Control (have|has) enabled {drs}.', '{drs} (enabled|available) (now|from here).'],
  rcNoted: ['(Race Control|The stewards) (have noted|are looking at) an incident between {a} and {b}.', '(An incident|That incident) between {a} and {b} (has been|is) noted.', '(The stewards have noticed|They have noted) {a} and {b} (there|on lap {lap}).'],
  rcNoted1: ['(An incident involving|The stewards have noted) {a}(.|, on lap {lap}.)', 'Race Control (have|has) noted {a}.'],
  rcInv: ['(That is|And that is) (now |)under investigation(.|: {a} and {b}.)', 'The stewards (are investigating|will look into) (it|that|the incident).', 'Under investigation (now|: {a} and {b}).'],
  rcPen: ['(And|So,) {a} (gets|has been given|is given) {says}.', '{says} for {a}.', 'The stewards have (decided|ruled): {says} for {a}.'],
  rcNfa: ['No further action. (A sensible call.|That is the right decision.|Racing incident.){?first}', 'The stewards (will take no further action|are happy with it).{?first}', 'No further action for {a}, say the stewards.', '{a} (is cleared|gets no penalty) (by|from) the stewards.', 'And nothing for {a} either. (No further action.|A racing incident.){?again}'],
  rcPenEx: ['(That seems fair|I think that is right|Harsh, maybe|That is about right).', 'That (will|could) hurt {a} later on.', '(Not ideal|Bad news) for {ta}.'],
  flGfx: ['(Fastest lap|The fastest lap|A new fastest lap) for {a}(.|, a {lapt}.)', '{a} sets the fastest lap (of the race |)(so far|now): {lapt}.', '{a} (goes|is) (purple|quickest of all)! (Fastest lap.|{lapt}.)', '{lapt}! (The fastest lap|Quickest lap of the race) (now belongs to|goes to) {a}.'],
  flGfxEx: ['(Showing|That shows) what (that car|the {ta}) can do.', 'Still (plenty of|a lot of) pace in those tyres.', 'On {tyre}s, {age} laps old. Impressive.', '{a} (means business|is flying) (now|today).'],
  outGfx: ['(And |)(news of a retirement|that is a retirement): {a} is out(.|, on lap {lap}.)', '{a} (is out of the race|has retired|is out)(.|, on lap {lap}.)', '(Bad news for|Heartbreak for) {ta}: {a} (is out|has retired).', '{a}: (out|retired), lap {lap}.'],
  qScBunch: ['The field is (bunched up|all lined up) behind the safety car now.', '{a} leads them round behind the safety car, (with {b} right there in second|{b} tucked in behind).', 'Everyone is queued up behind the safety car. {b} (is|sits) right on the back of {a}.', 'A slow few laps now, the cars (nose to tail|lined up) behind the safety car.', 'Behind the safety car, it is {a}, then {b}, then the rest.'],
  qScBunchB: ['It will all come down to the restart.', '{b} will be looking forward to the restart.', 'Concentration is everything at a time like this.', 'Keeping the tyres warm is the hard part now.', 'You cannot switch off for a second, even at this pace.'],
  qScGone: ['{a} had {was} in hand before the safety car. All of it gone now.', 'A lead of {was}, wiped out by the safety car.', 'That is hard on {a}: {was} of a lead, and now {b} is right there.', 'All that work from {a}, {was} of a lead, gone in a moment.'],
  qScGoneB: ['That is the luck of the safety car.', '{b} will not complain.', 'Painful for {a}, but there is nothing to be done.', 'It works both ways. Sometimes it helps you.'],
  qScPit: ['{n} cars have come in for tyres under the safety car.', 'Some took the chance to pit: {n} of them.', '{n} cars have pitted under the safety car. A cheap stop.', '{pa} is the only one to pit under the safety car so far.', '{pa} took the chance to pit under the safety car.'],
  qScPitB: ['A stop now costs a lot less time.', 'Fresh tyres for the restart could make a big difference.', 'We will see at the restart if that pays off.', 'It is a gamble on track position against new tyres.'],
  qScRestart: ['The restart will be the big moment now.', '{a} has to get the restart right. {b} will pounce on any mistake.', 'Who will have the best restart? That is what everyone is thinking.', 'Watch {b} at the restart. Second is the best place to attack from.', 'The leader picks the moment to go at the restart. A big advantage for {a}.'],
  qScRestartB: ['Getting heat into the tyres is the hard part.', '{a} will want to choose the moment and go early.', 'Expect a few moves at the restart.', 'A good restart is worth a place or two.', 'Everyone will be watching the leader for that first move.'],
  qScOrder: ['Behind the safety car, the order is {a}, {b}, {c}, then {d}.', 'So: {a} leads, {b} is second, {c} third and {d} fourth.', 'The top four as we wait: {a}, {b}, {c} and {d}.'],
  qScOrderB: ['All of them within a few car lengths now.', 'Plenty can change from here.', 'And they will all be right together at the restart.'],
  qScRun: ['Further back, {c} is P{pos}, on {tyre}s.', '{c} is running P{pos}, {gw} places up on the start.', '{c} is P{pos}, {lw} places down from the start.', 'Look at {c}, in P{pos} behind the safety car.', '{c} sits P{pos}, and the gap behind is gone too.'],
  qScRunB: ['The restart could be good for {c}.', 'A chance for {c} to make up ground when we go green.', '{c} will be ready for it.', 'Everything to play for, for {c}.'],
  qScTyre: ['The tyres will be cooling down at this pace.', 'Tyre temperatures drop fast behind the safety car. That makes the restart tricky.', 'The brakes and the tyres are cooling down. Grip will be low at first.'],
  qScTyreB: ['You see them weaving, trying to keep some heat in.', 'The first lap after the restart will be slippery.', 'That is why the restart catches people out.'],
  outSeenEx: ['And that was the leader! (What a turn of events.|That changes everything.){?ldr}', '(That|This) (could be|looks like) the end of the race for {a}.', '(Heartbreak|Disaster) for {a}, and for {ta}.', '{a} was running P{pos}. (That hurts.|So many points gone.){?inpts}', '(Oh, that is|That is) (cruel|so cruel) for {a}.', 'Nothing {a} could do about that, I think.', 'We will find out what happened, but (that looks bad|it does not look good).'],
  outGfxEx: ['(Such a shame|A real shame|What a pity). {a} was running (well|in P{pos}|in the points), too.', '(That hurts|That is painful|That is a blow) for {ta}.', 'Nothing {a} can do now.'],
  outFoe: ['And that is a (big|huge) blow in the championship for {a}.', 'That (could|might) cost {a} the (title|championship).'],
  champGfxSame: ['(As it stands|On the road), (nothing changes at the top|the gap at the top stays the same): {a} {pts} points clear of {b}.', '{a} and {b} are both out of the points (as it stands|for now), so the gap stays at {pts}.', '(The championship as it stands|Live championship): no change. {a} still {pts} (ahead|clear).'],
  champGfx: ['(As it stands|On the road), {a} would be {pts} points clear of {b}{?chg}, (from|instead of) {was} before the start.', '(If it finishes like this|As it stands|On the road), {a} would (lead|be ahead) by {pts} points (from|over) {b}.', '(As it stands|On the road), {a} would be {pts} points clear of {b}.', '(The championship as it stands|Live championship): {a} {pts} points ahead of {b}.'],
  champGfxEx: ['(A long way to go|Lots of laps left), but (that|it) (is|would be) (huge|big).', 'That is the picture (right now|for now).', 'It can change (in a lap|quickly).'],
  battleGfx: ['{gap} between them, and {b} is {trendb}.', 'The gap is {gap}(.|, and {b} is {trendb}.)', 'The gap: {gap}. {b} is {trendb}.'],
  /* ---- the race around it ---- */
  sc: ['(The safety car|Safety car)! The safety car (is out|has been deployed)!', 'Safety car! (Everyone slows down.|The field will bunch up.)', '(And |)we have a safety car.', 'Safety car deployed!'],
  scEx: ['That changes everything (strategically|for the strategy).', 'A (cheap|free) pit stop for anyone who has not stopped yet.', 'All the gaps are gone (now|in an instant).', '(Good news|Great news) for anyone (behind|chasing).', "The leader won't like this."],
  vsc: ['(Virtual safety car.|We have a virtual safety car.) (Everybody has to slow down.|Speeds right down.)', 'Virtual safety car (deployed|on track).'],
  vscEx: ['(Watch for|Look out for) anyone diving into the pits now.', '(Hopefully|With luck) (just a short one|it will not last long).'],
  scIn: ['The safety car is coming in (at the end of this lap|this lap).', 'Safety car in this lap. (The restart is coming.|Get ready for the restart.)'],
  scInEx: ['The leader (controls|decides) the pace now. Timing is everything.', 'Cold tyres (for the restart|at the restart). Anything can happen.', 'Who has the best restart?'],
  vscEnd: ['The virtual safety car is (ending|over). (Back to racing.|Green flag.)', 'Green flag. (The virtual safety car is in.|Racing again.)'],
  restart: ['And we are racing again! {a} (leads them away|gets the restart done|is away cleanly)!', 'Green flag! {a} (gets the jump|leads|gets away well)!', '(Back to racing|Racing again)! {a} (in front|leads)!'],
  restartEx: ['{a} (timed that|got that) (perfectly|just right).', 'Everyone bunched up behind. (Lots of action to come.|Watch the midfield.)'],
  rainStart: ['(And it is starting to rain|The rain is here|Here comes the rain)(!|, here at {circuit}!)', 'We have rain! (The first drops are falling.|Spots of rain on the visors.)', 'Rain! (It is starting to rain.|It has started to rain.)'],
  rainStartEx: ['(Now|And now) it gets interesting. (Who blinks first?|Who will pit first?)', 'This (could|might) turn the race on its head.', 'The drivers will be asking about the radar.', 'Intermediates or stay out? The big question.'],
  rainHeavy: ['The rain is getting heavier (now|and heavier)!', 'It is really (coming down|pouring) now!', 'This is (proper|heavy) rain now.'],
  rainHeavyEx: ['Visibility will be terrible in the spray.', 'Slicks will be useless in this.', 'Keeping it on the track is the job now.'],
  rainEase: ['The rain is easing (off|a little).', 'It (seems to be|looks to be) easing.'],
  rainEaseEx: ['That will make the tyre call even harder.'],
  rainStop: ['The rain has stopped(.|, and the track will start to dry.)', 'No more rain. A dry line will (appear|come) soon.'],
  rainStopEx: ['(The big question now|Now the question) is when to go back to slicks.', 'Whoever times the switch to slicks (best|right) wins (this|big).'],
  lapHalf: ['(We are at|It is) half distance(.|, {a} leading.)', 'Half distance (here at {circuit}|in the {gp}), and {a} (leads|is in front).'],
  lapTen: ['Ten laps to go(.|, and {a} leads by {gap}.)', 'Ten laps (remaining|left)(.|, {a} in front.)', 'Ten laps to go, and {a} leads behind the safety car.{?scon}'],
  lapFive: ['Five laps to go(.|, {a} leads by {gap}.)', '(Five laps|Five) (remaining|left) (in the {gp}|here).'],
  lapTwo: ['Two laps to go.', 'Two laps (remaining|left)(.|, {a} still in front.)'],
  lapLast: ['(It is|And it is|Here we go,) the final lap! {a} leads {b} by {gap}.', 'Final lap (of the {gp}|at {circuit})! {a} (in front|leads).', '{a} starts the last lap. (One lap from victory.|One more lap.)', 'The last lap! (Can {a} hold on?|{a} is nearly there.)'],
  /* ---- the finish ---- */
  win: ['(<excl> |){a} wins the {gp}!', 'And it is {a}! {a} (takes the chequered flag|takes the win) (in|at) {city}!', '(Victory|A win) for {a} (at|in) {circuit}!', '{a} crosses the line to win the {gp}!', 'The chequered flag (falls|comes out) (for|and it is) {a}! (What a drive!|Victory!)', '{a}! Winner of the {gp}!'],
  winEx: ['{winsay}', '(What a drive|What a race|Brilliant). {winsay}', 'Thoroughly deserved. (What a drive.|Faultless.)', '{ta} will be (celebrating|partying) tonight.', 'That is a (special|big|huge) win.'],
  winThird: ['{wins2}', 'And {ta} (get|take) the points.'],
  flagRun: ['{a} takes the flag in P{pos}.', 'P{pos} for {a}(.|, across the line.)', '{a} (crosses the line|comes home) in P{pos}.'],
  flagFight: ['{a} (holds on|keeps {b} behind) to the line! P{pos}!', '{a} (and|with) {b} to the line... {a} (has it|holds on)!', '(Right to the line|To the flag), and {a} (keeps|holds) P{pos}!'],
  cool: ['{a} on the (cool-down|in) lap, (enjoying|savouring) (this one|the moment).', 'The (cool-down|slowing-down) lap for {a}(.|, and the team on the radio.)', '(A|The) lap of honour for {a}.'],
  coolEx: ['{a} (leads|now leads) the championship by {pts}(.|, as things stand.)', 'What a (weekend|day) for {ta}.', 'A (dominant|commanding|well-judged|patient|clever) drive (from start to finish|all race long).', 'That will (do wonders for|boost) the confidence.'],
  /* ---- the replays: with hindsight ---- */
  rplIn: ['(Let us have another look at|Let us see that again,|Here it is again,|Here is a look back at|Replay now:) {a} (and|on) {b}.', '(Let us look back at|Have a look at) how {a} (got past|passed|dealt with) {b}.', '(Here is|This is) the move from {a} on {b}, (a little earlier|from earlier|a few moments ago).', '(Look at this from earlier|A replay now|We missed this earlier): {a} and {b}.', 'Another look at {a} (and|with) {b}.'],
  rplMove: ['(Watch|Look at) {a} (here|now)... (and there it is|and through|and done).', '{a} (gets the run|has the momentum|is alongside) (here|now)... (and that is it|and through|done).', '(Here it comes|Watch this)... {a} (goes for it|commits)... (and gets it done|and makes it).', '(See how|Look how) {a} (sets it up|lines it up)... (and through|and past).'],
  rplAfter: ['(<good> stuff|That was <good>) from {a}. {b} (had no chance|could do nothing about it).', '{a} (judged|timed) that (perfectly|beautifully). Look at the exit before it.', '(Patient|Committed|Brave) driving from {a}. That is how you (do it|overtake).', "{b} didn't see it coming. <craft>."],
  rplGen: ['(Another look at|Here is) {a}, (from earlier|a little earlier).', 'A (look back|replay) now, with {a}.'],
  rplContact: ['(Here is|Let us look at) that contact again, {a} and {b}.', '(Have a look|Another look) at {a} and {b}.'],
  rplContactEx: ['(You can see|See how) they (just|) touch there.', 'Very close. (Racing incident, for me.|The stewards might take a look.)', '(Not much in it|Very little in it), but enough to make contact.'],
  /* ---- the parc fermé and the results ---- */
  pf: ['(And |)(there is|here is) {a}, (climbing out of the car|out of the car|stepping out of the car).', '{a} (is out of the car|climbs out|is out), (and what a moment|to the cheers|and it is time to celebrate).', '(Here is|There is) {a}, the winner of the {gp}.', '{a} (stands|jumps up) on the car. (The winner!|Victory!)'],
  pfEx: ['{ta} will be celebrating (tonight|for a while).', 'A day {a} will remember.', 'Thoroughly deserved.', 'Look at (the crew|the team), (going wild|loving it).', 'What a (feeling|moment) that must be.'],
  pfThird: ['{p2} and {p3} (come over to congratulate|are there to congratulate|join the celebrations).', '{p2} second, {p3} third. A good podium.'],
  resRace: ['(So, the result:|The result, then:|Here is the result:) {a} wins (the {gp}|), ahead of {p2} and {p3}.', '{a} (wins|takes the win), {p2} (is second|second), {p3} (third|completes the podium).', 'The (podium|top three): {a}, {p2} and {p3}.'],
  resRace2: ['(Behind them|Then|Next up), {p4}, {p5} and {p6}.', '{p4} (was|came home|finished) fourth, {p5} fifth, {p6} sixth.', '(Fourth|P4) for {p4}, (then|with) {p5} and {p6}.'],
  resPts: ['{p10} (takes|picks up|gets) the final point(.|, in tenth.)', 'The points go down to {p10} in tenth.'],
  resMe: ['{me} (finishes|ends up|comes home) P{pos}.', '(And|For) {me}, P{pos}.'],
  resDrv: ['(In the championship|The championship now), {l1} leads by {pts} from {l2}.', "{l1} (now leads|leads) the (drivers' championship|standings) by {pts}(.|, from {l2}.)", '{l1} is {pts} clear of {l2} (now|after today).'],
  resDrvChamp: ['(And|So) {l1} is the world champion!', '{l1}! World champion!', 'The (title|championship) goes to {l1}!'],
  resDrvEx: ['{left} races to go.', 'That gap was {was} before today.', 'Still all to play for.', 'A big swing today.'],
  resTeam: ["(In the constructors',|And in the constructors',) {tl} (lead|are ahead) by {pts} from {t2}.", '{tl} (lead|top) the constructors by {pts} (over|from) {t2}.'],
  resTeamChamp: ["(And|With that,) {tl} are the constructors' champions!"],
  /* ---- the quiet spells ---- */
  qAsk: ["(How are you seeing|What do you make of|What do you think of) {a}'s (race|pace|afternoon) (so far|today)?", '<hmm> {a} (is|looks) (quick|strong|really solid) (out there|today).', "Talk me through {a}'s race (so far|then)."],
  qGapA: ['{gapsay}', '{a} is {gapa} (behind|off) {c}, (and|with) {d} {gapb} back.'],
  qTyreA: ['{tyresay}', 'The {tyre}s on the car of {a} are {age} laps old (now|already).', '{a} has (done|run) {age} laps on (this set|these {tyre}s).'],
  qTyreB: ['They (must|will) be (starting to go off|getting tired|past their best) (now|by now).{?old}', 'Tyre management is going to be key.', 'The question is how long (they|those tyres) can last.', 'Plenty of (life|grip) left, I think.{?fresh}', 'They seem to be (holding up|lasting) (well|nicely).{?mid}'],
  qRaceA: ['{a} started {sta}, (now|and is now) P{pos}.', '{a}, from {gridp} on the grid to P{pos} now.', 'P{pos} now for {a}, from {gridp} at the start.'],
  qRaceB: ['(That is|A) (good|great|solid|decent) (recovery|progress|work){?gw}.', '(Not|Hardly) the race {a} (wanted|hoped for){?lw}.', 'Steady stuff{?gw}.', 'Exactly where {a} (needs to be|wanted to be){?gw}.'],
  qChampA: ['{a} (came into this|arrived) P{cpos} in the championship(.|, {cpts} points.)', 'In the standings, {a} is P{cpos} before today.'],
  qChampB: ['(A good result here|Points here) (would|could) (help|make a difference).', 'Every point counts.', 'This is about consistency now.'],
  qMate: ["{a}'s team-mate {m} is P{mp}.", 'And the other {ta}, {m}, is (running|in) P{mp}.', '{m}, in the sister car, is P{mp}.'],
  qMateB: ['(The team-mate battle matters|Beating your team-mate is the first job).', 'Bragging rights in the garage.', 'That says a lot about the car.'],
  qForm: ['{a} has won {n} races (already |)this season.', '{a} (came into this one|arrived here) with {n} wins (this year|already).'],
  qFormB: ['(And on this evidence|On this form), (it will not be the last|more will come).', 'Remarkable consistency.', 'A (very |)good season, (whatever happens|so far).'],
  qHome: ['A home race for {a}, (with|and) (the crowd behind|plenty of support).', "This is {a}'s home race. (The crowd love it.|Listen to them.)"],
  qLeader: ['(At the front|Up front), {l} leads by {gap}.', '{l} still leads, {gap} (ahead of|clear of) {l2}.', 'The leader, {l}, is {gap} ahead.'],
  qLeaderB: ['That (is|looks) (comfortable|under control).', '(Close|Tight) enough to (keep it interesting|be a race).', 'Nobody (is|seems) able to (catch|live with) {l} today.'],
  qCatch: ['(Look at the gap between|Keep an eye on|Interesting one:) {a} and {b}. {a} (is catching|has been catching|is taking time out of) {b}.', '{a} is (closing in|reeling in|catching) {b}, (taking|by) {rate} a lap.', '{a} (has|is) {gap} behind {b} and (closing|catching up fast).'],
  qCatchB: ["(At that rate|Like that), it won't take long.", '{b} (needs to|will have to) respond.', 'That could be (a fight soon|one to watch).', 'Fresher tyres, I think.'],
  qFast: ['{a} (has|set) the fastest last lap of anyone(.|, a {lapt}.)', 'Quickest on track right now? {a}, with a {lapt}.', '{a} is the fastest car on track (at the moment|right now).'],
  qFastB: ['Something is working for {a}.', 'That is a statement.', 'Pace like that will (come in handy|make a difference) later.'],
  qLap: ['Lap {lap} of {total}.', '(We are on|It is) lap {lap} of {total}.', '{left} laps to go.', '{left} laps (remaining|left) (here|in the {gp}).'],
  qWet: ['Conditions are still tricky out there.', 'Still (very |)wet in places.', 'A lot of water about.'],
  qWetB: ['One mistake and you are in the gravel.', 'Keeping it on the track is the (job|challenge) now.', 'Every lap is a test in this.'],
  qTrack: ['{bit}'],
  qBanter: ['The (fans|crowd) here (are|have been) (brilliant|wonderful|amazing) (all weekend|today).', "(Great|Lovely|Proper) racing (today|so far), (isn't it|wouldn't you say)?", 'The teams will be (busy|working hard) on the strategy (right now|at the moment).', 'I could watch this all day.', 'There is always something happening here.'],
  qBanterCity: ['(I tell you what,|You know what,|Honestly,) {city} (never disappoints|always puts on a show).', '{city} (always delivers|never fails to deliver) a good race.'],
  qBanterCityB: ['Every single time.', '(Every time|Always), (honestly|doesn\'t it).', '<yes>'],
  qBanterLap: ['I would love a few laps out there (myself|today).', 'How would you fancy a lap out there right now?', '(Imagine|Just imagine) (driving|a lap of) this place in one of these cars.'],
  qBanterLapB: ["You wouldn't get me in one!", '(Ha!|Ha,) (not likely|no thanks)!', '(Any day|Always)!', '(Ha!|Ha.) Maybe next year.', 'I would need a bigger seat these days!'],
  qBanterJob: ['This is the best job in the world, (isn\'t it|you know).', 'What a job this is.', 'We are lucky to do this for a living, you know.'],
  qBanterJobB: ['Not a bad (office|place to work), is it?', '(Not|Never) (a bad|a dull) (day|moment) (at the office|in this job).', '<yes> (Lucky us.|We are spoiled.)'],
  qBanterFood: ['(Have you tried|Did you try) the food (here|in {city}) (this weekend|yet)?'],
  qBanterFoodB: ['Not yet. (Later, maybe.|After the race!)', 'Too much of it, (probably|if I am honest)!', '(Ha!|Ha.) Every single day this weekend.'],
  qBanterB: ['<yes>', '(Ha!|Ha, yes!) <yes>', "Couldn't agree more.", 'You (said|have said) it.', '(That is|It is) (true|so true).', '(Absolutely|Definitely).'],
};

/* more of the commonest ones: they come up the most, so they need the most ways to be said */
const CM_T_MORE = {
  frameFight: ['{b} (is|has been) (stuck|sat) behind {a} for {stuck} laps now. (This is|It is) <fight>.', 'Now this is (a good one|one to watch|interesting): {b} (hunting down|chasing|stalking) {a} for <place>.', '{a} (leads|is ahead of) {b} by {gap}, and they are (fighting over|racing for) <place>.', '(Close racing|Tight racing) (here|now), {a} and {b}, with <place> (at stake|on the line).', '{b} (wants|is after) <place>, and {a} (is not giving it up|will not make it easy|is defending hard).', '{a}, under (pressure|real pressure|huge pressure) from {b}. (This is|It is) <fight>.', '{a} (is defending|has to defend) <place> (from|against) {b}.', '{gap}. That is all that separates {a} and {b} (in|for) <place>.', '{b} is looming large in the mirrors of {a}, (for|in) <fight>.', 'Lap {lap}, and {b} is still (looking for a way past|hunting) {a}.', '(And here is|Now we see) {b}, (all over|right behind|hassling) {a}, (for|in) <fight>.'],
  frameFightEx: ['{b} has been stuck there for {stuck} laps. (Patience is key.|Something has to give.|It must be frustrating for {b}.)', "{b}'s last lap was {quick} quicker than {a}'s.", '(Look at|Watch) how close {b} gets through the (slow|quick) corners.', '{a} has been (very|really) (good|disciplined|clever) (in defence|on the defensive) so far.', '{a} is (placing|positioning) the car (perfectly|well) to (cover|protect) the inside.', 'The dirty air (makes|is making) it hard for {b} to (follow|get close) through the quick stuff.', '{b} needs a (good|great|clean) exit out of the last corner to get a run.', '{a} (cannot afford|cannot afford) (a mistake|to get it wrong|to lock up) here.', '{b} will be (looking at|thinking about) the braking zones.', 'Who blinks first? (That is the question.|That is what it comes down to.)', '(Both|The two of them) are (on the limit|right on it|pushing hard). (Great to watch.|Terrific stuff.)', 'If {b} gets close enough, {drs} will do the rest.', "{a}'s tyres are {aga} laps old. {b}'s are only {agb}."],
  frameRun: ['{a} (is|sits) P{pos}, {gapa} (adrift of|behind) {c}.', '(Quietly|Steadily), {a} (is|runs) P{pos}.', '(Here is|Let us look at|A look at) {a}, in the {ta}, P{pos}.', '{a}, (holding|keeping) P{pos} (for now|at the moment).', 'Lap {lap}, and {a} (is|sits) P{pos}.', 'P{pos}: {a}, on {tyre}s.', '{a}, the {ta}, (running|circulating) in P{pos}.'],
  frameRunEx: ["{a}'s last lap: {lapt}.", '{gapa} to {c} ahead, and the gap is {trendw}.', '{a} is not under (any|much) pressure from behind: {d} is {gapb} back.', '(Nothing much|Not a lot) happening around {a} (right now|at the moment).', '{a} will be (hoping|looking) to (get on|catch) {c} (later on|in the closing laps).', '{a} is {inpts}, and that is what (matters|counts).', '(Consistent|Steady|Tidy) laps from {a}. (No drama.|Nothing wasted.)'],
  frameLead: ['{a} (continues to lead|is still leading|leads on), (lap {lap}|{left} laps to go).', '(Up front|At the head of the field|Leading the way), {a}(.|, {gap} clear.)', '{a} (has|enjoys) {gap} (in hand|of breathing space) over {b}.', 'Here is the leader. {a}, in the {ta}.', 'The race leader, {a}, on {tyre}s.'],
  frameLeadEx: ['The gap to {b} is {trendw} (lap by lap|now).', '{a} only needs to (avoid mistakes|keep it clean|bring it home) from here.', '(Smooth|Calm|Unflustered), (precise|clinical) driving from {a}.', "{a}'s last lap: {lapt}. (Consistent.|Very consistent.|Strong.)", 'Can anyone (stop|catch|challenge) {a} today? (It does not look like it.|We will see.)', '{b} will need (the tyres to come good|a safety car|something special) to (catch|get on terms with) {a}.'],
  pass: ['{a} (moves|goes) (ahead of|past) {b} for P{pos}.', 'A (place|position) (gained|won) for {a}: P{pos}.', '{a} (takes|grabs|snatches) P{pos}.', '(Down goes|And there goes) {b}: {a} (is through|passes).', '{a} (completes|finishes off) the (move|pass) on {b}.', 'Another place for {a}, up to P{pos}.', '{a} (squeezes|slips|edges) (by|past) {b}.', '{b} (has no answer|can do nothing) as {a} goes by. P{pos}.'],
  passEx: ['{a} (made|makes) that look (easy|simple).', "{b} (just|simply) didn't have the (pace|grip) to (fight back|resist).", 'Good overtaking from {a}.', '(No|Not much) (resistance|fight) from {b} there.', '(That|It) (could|might) matter at the end.', '{a} is (on a charge|making progress|moving forward) (now|today).', '{b} will be looking in the mirrors again (soon|before long).'],
  passTop: ['{a} (is alongside|draws alongside)... (and|yes,) {a} (has it|is ahead|gets the place)! <place>!', '{a}! (Brilliant|Superb|Lovely) move (on {b}|to take <place>)!', '(And|Now) {a} <passv> {b}! <place> (for|goes to) {a}!', '<excl> {a} (makes the move|gets it done|completes the pass)! <place>!', '{b} (defends|tries to defend)... but {a} (goes around the outside|goes the other way|switches back)! <place> for {a}!', '{a} (outbrakes|out-brakes) {b}! (Up to|Into) <place>!', '{a}, side by side with {b}... (and|and now) {a} (edges ahead|nudges in front)! <place>!'],
  passTopEx: ['{b} (defended|covered) the inside, but {a} (just|simply) had the better exit. <craft>.', 'The switchback from {a} was (perfect|perfectly timed). {b} left the room.', 'It was all about the exit out of the corner before. {a} (got it right|nailed it).', 'That was always going to happen. {a} has had the (pace|tyres|speed) for (laps|a while).', 'Brave from {a}. (Get that wrong and it is in the gravel.|One mistake there and it is over.)', '{b} tried (everything|to hang on), but {a} (wanted it more|was just quicker).', '(Watch|Look at) the (traction|exit) {a} (got|had) there. (That is the move.|That made it.)', '{a} (picked|chose) the moment (perfectly|so well). {b} (could do nothing|had nowhere to go).'],
  passLead: ['{a} (has taken|takes) the lead of the {gp}! <excl>', '{a} (alongside|goes alongside)... (into the braking zone|side by side)... and {a} (has the lead|takes it|leads)!', '{a} (makes the move|goes for the lead)... and (it works|gets it done)! {a} leads!', '{a}, <closing>... (and|now) {a} (goes around the outside|goes the other way)! {a} (leads|is in front)!'],
  passLeadEx: ['The lead has changed hands! {b} will have to (respond|regroup) (now|quickly).', '{a} was (lining that up|waiting for that) for (a while|a few laps). (Perfectly timed.|Patience pays.)', 'That shows why {a} has been so (good|strong) today.', 'Clean air is (worth so much|massive) here. {a} can (push|look after the tyres) now.', "{b} won't (like|enjoy) that one bit. Now the hunter becomes the hunted."],
  frameMates: ['{ta} will want a clean fight here.', 'Nobody wants to lose to their team-mate. (Nobody.|Ever.)'],
  pitIn: ['{a} is (called|brought) in (by the team|for fresh tyres).', '(Into the pit lane|Pit lane) (goes|for) {a}.', '{a} (stops|pits) (at the end of lap {lap}|now).', '{a} (heads into|turns into) the pit lane (from|in) P{pos}.'],
  pitInEx: ['Those {tyre}s were (done|finished|past their best), I think.', 'Will {a} (rejoin|come out) in (clean air|traffic)? That is the question.', '(A|The) (big|key) (moment|stop) for {a}.', 'Let us see (what|which tyres) {a} (goes for|gets).'],
  pitOut: ['{a} (back out|rejoins|is back in the race), P{pos}, (on|with) {tyre}s.', '(Out|Out of the pits) (comes|goes) {a}, (now|) P{pos}.', '{a} (emerges|comes out) in P{pos}, (with|on) (fresh|new) {tyre}s.'],
  pitGfx: ['{lane} (seconds |)in the lane, and {a} (is back out|rejoins) in P{pos}.', 'The stop for {a}: {lane} (seconds |)in the pit lane.'],
  flGfx: ['Fastest lap: {a}, {lapt}.', '{a} (has|takes) the fastest lap (now|of the race), {lapt}.', '(Purple|A purple lap) for {a}! {lapt}.'],
  flGfxEx: ['The tyres seem to be (working|in the window) for {a} (now|right now).', '(Quick|Fast) lap, that.', '{a} is (pushing|on a charge|attacking) (now|here).'],
  battleGfx: ['(The gap|Between them): {gap}(.|, and {b} is {trendb}.)', '{b} is {gap} (back|behind) and {trendb}.'],
  qAsk: ['What (is|has been) (impressing you|catching your eye) about {a} (today|so far)?', 'Has {a} got the pace (for more|to go further) today, do you think?', 'Where (does|can) {a} (go|end up) from here?', '{a} has been (busy|working hard) out there. (Your thoughts?|What do you see?)', '(What would you do|How would you play it) from here with {a}?'],
  qGapA: ['{a} is {gapa} (behind|off) {c}. {d} is {gapb} (back|behind).', '(The gaps|Gaps) around {a}: {gapa} to {c}, {gapb} to {d}.'],
  qTyreA: ['{a} is on {tyre}s, {age} laps (in|into the stint|old).', '{age} laps on these {tyre}s for {a} (now|).'],
  qTyreB: ['The {tyre} (should|can) (go|last) (a lot|quite a bit) longer.{?fresh}', 'The (rears|fronts) might start to (go|fade) before long.{?mid}', 'Managing the tyres is (everything|the key) (now|here).'],
  qRaceA: ['{a} has (gained|made up) {gw} places since the start.', '{a} (has lost|is down) {lw} places since the start.'],
  qLeader: ['(Meanwhile|Elsewhere), {l} (still leads|is still in front), {gap} ahead of {l2}.', '(At the head of the race|Leading), {l}, with {l2} {gap} (behind|back).', '(A quick look at|A word on) the leader: {l}, {gap} (clear|in front).'],
  qCatch: ['(Further back|Elsewhere|Meanwhile), {a} (is closing on|is catching|is chasing down) {b}: {gap} (now|the gap), (down|coming down) {rate} a lap.', '(Watch out|Look out) for {a}, (closing in on|catching) {b} (fast|quickly).'],
  qBanter: ['Have you seen the grandstands today? (Packed!|Full!)', 'You can hear the crowd (from up here|over the engines).'],
  qBanterB: ['(Amazing|Incredible), (isn\'t it|really).'],
  qMover: ['{a} has gained {n} places (since the start|from {st} on the grid), (the most of anyone|more than anyone) (so far|today).', '(The big mover|The biggest mover) (so far|today|of the race): {a}, {n} places (up|gained), now P{pos}.', '{a} started {st} and is now P{pos}. {n} places (gained|made up).'],
  qMoverB: ['(Quietly|Steadily) (impressive|getting the job done).', '(That is|What) a (charge|recovery).', 'The strategy (seems to be|looks to be) working for {a}.', 'Very (quietly|impressively) done.'],
  qPits: ['(So far|Already), {n} cars have (stopped|made a stop|been in for tyres).', '{n} (drivers|cars) have (pitted|stopped) (so far|already), with {yet} still to stop.', '{yet} cars are (still|yet) to (stop|pit).'],
  qPitsB: ['(The strategies are|Strategy is) (starting to|beginning to) (split|play out).', 'It will be interesting to see (how the stops shake out|who comes out on top).', 'The (undercut|overcut) (could|might) (be key|decide a few battles).'],
  qMemory: ['I (remember|always remember) (racing|driving) here. (It is|It was) (always|) (a special one|a tough one|so physical).', 'I (loved|always loved) (driving|racing) this place.', 'When I raced here, (the first corner|the last sector) was (my favourite|the hardest) part.', 'I can tell you, it is (a lot|much) harder (out there|in the car) than it looks.'],
  qMemoryB: ['(Ha!|Ha,) (I bet|I can imagine|I believe you).', 'I will take your word for it!', '(Rather you than me!|Ha! Rather you than me.)', 'I can only imagine.'],
};
for (const [k, v] of Object.entries(CM_T_MORE)) (CM_T[k] ||= []).push(...v);
/* lines made of parts: the commonest moments said a different way nearly every time */
Object.assign(CM_W, {
  ffOpen: ['', 'Now, ', 'And now, ', 'Here, ', 'Look at this. ', 'Right, ', 'Have a look here. ', 'This is good. ', 'Over to this one. '],
  ffB: ['{b} is <close> {a}', '{b} (is|has been) hunting {a}', '{b} keeps (pressing|pushing|probing|harrying) {a}', '{b} has (closed|caught up) on {a}', '{b} is (looking for|trying to find) a way past {a}', '{b} (sits|is tucked) right behind {a}', '{b} has {a} (in the sights|firmly in view|in range)', '{b} is (all over|swarming all over) {a}', '{b} is (stalking|shadowing) {a}'],
  ffA: ['{a} is under (pressure|attack|real pressure|siege) from {b}', '{a} is (defending from|holding off|fending off|keeping out) {b}', '{a} has {b} (right there|all over the back|filling the mirrors)', '{a} (cannot shake|cannot get rid of) {b}', '{a} is (doing everything|working hard) to keep {b} behind', '{a} (leads|heads) {b} by {gap}'],
  ffFor: ['', ' for <place>', ' in <fight>', ', and it is <fight>', ' over <place>', ', {gap} in it', ', with {gap} between them', ', just {gap} apart', ' for <place>, {gap} the gap', '. <fight>', '. {gap} is the gap'],
  passFor: ['', ' for P{pos}', ', and that is P{pos}', ' to take P{pos}', ', up to P{pos}', ', P{pos} now', ' into P{pos}'],
  passFor2: ['! That is <place>', ' for <place>', ', and takes <place>', '! Up to <place>', '! <place> for {a}', ', and <place> changes hands'],
  runTail: [', P{pos}', ', running P{pos}', ' in P{pos}', ', P{pos} on {tyre}s', ', {gapa} behind {c}', ', P{pos}, {gapa} off {c}', ', P{pos} on lap {lap}', ', who is P{pos}'],
  ageTail: ['{age} laps old', '{age} laps (into|in) the stint', 'now {age} laps on them', 'with {age} laps on them', 'on lap {age} of the stint'],
  gapOpen: ['The gap is ', 'Gap: ', 'Just ', 'Only ', 'It is ', 'Still '],
  gapTail: [' between them', ', and {b} is {trendb}', ' now', ', {b} {trendb}', ' to {a}', ' and {b} is {trendb}'],
});
Object.assign(CM_T, { frameFightAgain: ['Still {b} (on the back of|right behind|with) {a}.', '{b} (is|is still) there, {gap} (behind|back).', 'Back to {b} and {a}. (Still|Now) {gap}.', 'And {b} is still (looking|trying|pressing).', '{a} (still|is still) (holding on|keeping {b} behind|in front).', 'These two again: {gap} between them now.{?same}', '{b} has not gone away. {gap}.', 'Still nothing between them. {gap}.{?same}'],
  frameFightAgainEx: ['{b} is (being patient|biding the time|waiting for the moment).', '{a} is (doing a great job|defending brilliantly|not giving an inch).', 'This one will go (to the wire|on for a while), I think.', 'Something has to give (eventually|soon).', 'Lovely to watch, (this|these two).'],
  passThirdMore: [] });
for (const [k, v] of Object.entries({
  frameFight: ['<ffOpen><ffB><ffFor>.', '<ffB><ffFor>.', '<ffOpen><ffA><ffFor>.', '<ffA><ffFor>.'],
  pass: ['{a} <passv> {b}<passFor>.', '(There goes {a}, past|And so {a} is past|So {a} gets past) {b}<passFor>.'],
  passTop: ['(<excl> |){a} <passv> {b}<passFor2>!', '{a} <lunge>... <makes>! {a} <passv> {b}<passFor2>!'],
  frameRun: ['<watch> {a}<runTail>.', '(Here is|There is|Over to) {a}<runTail>.'],
  qTyreA: ['{a} (is on|has|is running) {tyre}s, <ageTail>.', 'The {tyre}s on the car of {a}: <ageTail>.'],
  qTyreB: ['(It is|That is) a (long|decent|big) stint on {tyre}s (already|so far).{?old}', '(Those|The) {tyre}s (look|seem) (fine|good|healthy) (still|for now).', 'The degradation (here|today) (seems|looks) (manageable|quite high|low).', '(Somewhere around|About) half of the (life|stint) (gone|done), I would say.{?mid}', 'Still (new|fresh), those {tyre}s. (Plenty to come.|A long way to go on them.){?young}'],
  qAsk: ["How (do you see|are you seeing|would you rate) {a}'s (race|afternoon|pace|drive) (so far|today|at the moment)?", '(So, |)(what do you make of|how about|thoughts on) {a} (so far|today|right now)?'],
  battleGfx: ['<gapOpen>{gap}<gapTail>.'],
  qMate: ['(The other|The sister) {ta}, {m}, is (running|in|up in|down in) P{mp}.', '{m}, (the team-mate of {a}|{a}\'s team-mate), is (running|in) P{mp}.'],
  qMateB: ['(Interesting|Very interesting) (comparison|to compare them).', 'The team (will|must) be (pleased|happy) with (that|both).', 'Not a lot (in it|between them) (today|this year).'],
  qChampA: ['{a} (is|sits) P{cpos} in the (championship|standings)(.|, on {cpts} points.)', '(Coming into today|Before the start), {a} was P{cpos} (overall|in the title race).'],
  qChampB: ['(Big|Valuable|Important) points (on offer|to play for) (here|today).', '(A|One) (good|strong) (result|finish) (here|today) (would|could) (change things|move things on).'],
  qGapA: ['{gapsay} (And|With) {d} {gapb} (behind|back).', '(Ahead|In front) of {a}, {c}, {gapa} (up the road|away). (Behind|Back), {d}, {gapb}.'],
  qRaceA: ['{a} (has climbed|is up|has risen) {gw} places (since the start|from {sta}).', '(From|Starting) {sta}, {a} is (now|) P{pos}.'],
  qRaceB: ['(Good|Solid|Steady) (work|stuff|progress) (from {a}|so far){?gw}.', '(That is|It is) about (right|where {a} should be), (I think|for the car){?gw}.'],
  pitIn: ['(And|So) {a} (is in|pits|stops), (from|in) P{pos}.'],
  passThird: ['That (could|might) (shape|decide) the (strategy|race) for {ta}.', 'The pit wall (will be|is) (watching|recalculating) (now|after that).', '{b} (needs|will need) to (regroup|reset) (now|quickly).', 'Every place (matters|counts) for {ta} (today|right now).'],
  frameRunEx: ['(It is|This is) {a}, {inpts}, (on|with) {tyre}s, {age} laps old.', '{a} (is|has been) (lapping|running) (consistently|steadily) (today|this afternoon).'],
  frameLead: ['{a}, (out in front|leading|in the lead), (lap {lap}|{left} laps to go)(.|, {gap} ahead.)'],
})) CM_T[k].push(...v);


/* ---- what they know: the race up to now ---- */
const cmSay = {
  /** A gap as they'd say it (ms). */
  gap(ms) { const s = ms / 1000; if (!(s >= 0)) return null; if (s < 0.95) { const t = Math.max(1, Math.round(s * 10)); return t === 5 ? 'half a second' : `${CM_NUM[t] || t} tenth${t > 1 ? 's' : ''}`; } if (s < 1.05) return 'a second'; if (s < 1.25) return 'just over a second'; if (s < 10) return `${s.toFixed(1).replace(/\.0$/, '')} seconds`; return `${Math.round(s)} seconds`; },
  /** A lap time: "1 minute 12.3". */
  lap(ms) { if (!ms) return null; const m = Math.floor(ms / 60000), s = (ms - m * 60000) / 1000; return `${m ? `${m} minute${m > 1 ? 's' : ''} ` : ''}${s.toFixed(1)}`; },
  /** Where on the grid: "on pole", "third". */
  grid: (n) => n === 1 ? 'on pole' : CM_ORD[n] || `P${n}`,
};
/** "1:10.540" as ms. */
function lapMsOf(s) { const m = String(s || '').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+(m[1] || 0) * 60 + +m[2]) * 1000 : null; }
/** What a race's commentary can know about it (worked out once a race). Anything at a moment is from the race up to it. */
function cmFacts(rp) {
  if (rp.cmF) return rp.cmF;
  const s = rp.s, c = career(), RD = rp.data, smp = RD.samples, idOf = rp.idOf, r = rp.r, tid = trackOf(r), T = D.TRACKS?.[tid] || {}, rounds = activeRounds(s), ri = Math.max(0, rounds.findIndex(x => x.id === r.id));
  const name = (i) => lastName(dName(s, idOf(i)) || '?'), tm = (i) => teamOf(s, idOf(i)), team = (i) => cmTeamName(tm(i));
  const at = (t) => smp[smpIdx(smp, Math.max(0, t))], row = (i, t) => at(t)?.f.find(x => x[0] === i), byPos = (t) => (at(t)?.f || []).filter(x => x[1] > 0 && x[7] === 2).sort((a, b) => a[1] - b[1]);
  const total = RD.meta.totalLaps || Math.max(1, ...smp[smp.length - 1].f.map(x => x[2] || 0)), lapT = (rp.dur || smp[smp.length - 1].t) / Math.max(1, total);
  const lap = (t) => Math.max(1, ...((at(t)?.f || []).map(x => x[1] === 1 ? x[2] : 0)));
  const grid = {}, idx = {}; for (const x of smp[0].f) { grid[x[0]] = x[1]; const d = idOf(x[0]); if (d) idx[d] = x[0]; }
  /* every lap finished, when: [t, i, lap, ms, valid], in time order */
  const laps = []; { const was = {}; for (const S of smp) for (const x of S.f) { const w = was[x[0]]; if (w != null && x[2] > w) for (let L = w; L < x[2]; L++) { const l = RD.laps?.[x[0]]?.[L - 1]; if (L >= 1) laps.push([S.t, x[0], L, l?.[0] || null, !!(l && (l[1] & 1))]); } was[x[0]] = x[2]; } }
  let st = [], stats = {}; try { stats = seasonStats(s, ri); st = driverStandings(s, stats); } catch { /* no standings */ }
  const left = rounds.length - ri, foes = st.filter(x => x.pts >= (st[0]?.pts || 0) - left * 26).slice(0, 3).map(x => x.id);
  const mate = (i) => { const t = tm(i)?.id; if (!t) return null; for (const x of smp[0].f) if (x[0] !== i && tm(x[0])?.id === t) return x[0]; return null; };
  const cc = A.country?.[T.country]; const home = (i) => { try { return !!cc && natCode(gfxNat(c, idOf(i))) === cc; } catch { return false; } };
  /* the circuit's winners before this race, newest first (never this one, nor any after it) */
  const hist = [], histP = []; try { const nm = (d, s0) => s0?.drivers?.[d] ? lastName(dName(s0, d)) : s.drivers[d] ? lastName(dName(s, d)) : HIST_DRIVERS?.[d] ? lastName(HIST_DRIVERS[d]) : d; const si = c.seasons.indexOf(s);
    for (const e of trackEditions(c, tid)) { if (e.career) { const sj = c.seasons.indexOf(e.s); if (sj > si || (sj === si && activeRounds(e.s).findIndex(x => x.id === e.r.id) >= ri)) continue; } else if (e.year >= s.year) continue; const w = e.podium?.[0]; if (w) { hist.push({ year: e.year, d: w, name: nm(w, e.s) }); histP.push({ year: e.year, pod: (e.podium || []).slice(0, 3) }); } } } catch (e) { console.warn('commentary history', e); }
  let wet = null; try { wet = rnPlan(RD) || null; } catch { /* no weather */ }
  const F = { rp, s, c, RD, smp, r, tid, T, ri, round: ri + 1, rounds: rounds.length, left, name, team, tm, at, row, byPos, total, lapT, lap, grid, idx, laps, st, stats, foes, mate, home, hist, wet, idOf,
    gp: gpTitle(r) || r.name, circuit: CM_CIRCUIT[tid] || T.circuit || r.name, city: T.city || r.venue || r.name, country: T.country || r.venue || '', year: s.year, drs: s.year >= 2026 ? 'overtake mode' : 'DRS', player: idx[PLAYER_ID] ?? null };
  F.ahead = (i, t) => { const x = row(i, t); return x && x[1] > 1 ? byPos(t).find(y => y[1] === x[1] - 1) || null : null; };
  F.behind = (i, t) => { const x = row(i, t); return x ? byPos(t).find(y => y[1] === x[1] + 1) || null : null; };
  /** How the gap to the car ahead changed over the last lap (s; less than 0: closing), or null (a different car then, or no gap). */
  F.trend = (i, t) => { const x = row(i, t), a = F.ahead(i, t), p = row(i, t - lapT), pa = p && F.ahead(i, t - lapT); if (!x || !a || !p || !pa || pa[0] !== a[0] || !(x[5] > 0) || !(p[5] > 0)) return null; const d = (x[5] - p[5]) / 1000; return Math.abs(d) > 2 ? null : d; /* (more than 2 seconds in a lap is a stop or trouble, not pace) */ };
  /** The car with the quickest last lap of all at t: [t, i, lap, ms, valid]. */
  F.fastest = (t) => { const last = {}; for (const L of laps) { if (L[0] > t) break; if (L[0] > t - lapT * 1.2) last[L[1]] = L; } let o = null; for (const L of Object.values(last)) if (L[4] && L[3] && (!o || L[3] < o[3])) o = L; return o; };
  /** A car's last lap finished by t: [t, i, lap, ms, valid], or null. */
  F.lastLap = (i, t) => { let o = null; for (const L of laps) { if (L[0] > t) break; if (L[1] === i) o = L; } return o; };
  /** For how many laps (whole) a car has been within a second and a half of the same car ahead. */
  F.stuck = (i, t) => { const a = F.ahead(i, t); if (!a) return 0; let n = 0; for (let k = 1; k <= 30; k++) { const u = t - k * lapT; if (u < 0) break; const x = row(i, u), pa = F.ahead(i, u); if (!x || !pa || pa[0] !== a[0] || !(x[5] > 0 && x[5] < 1500)) break; n = k; } return n; };
  F.wetAt = (t) => { const P = F.wet; if (!P) return 0; return P.wet[Math.max(0, Math.min(P.n - 1, Math.floor(t - P.t0)))] || 0; };
  /** The points as they'd be if it finished as it is at t: [{ id, pts }] in order. */
  F.champStart = () => st.map(x => ({ id: x.id, pts: x.pts || 0 })).sort((a, b) => b.pts - a.pts);
  F.liveChamp = (t) => { const pts = {}; for (const x of st) pts[x.id] = x.pts; for (const x of byPos(t)) { const d = idOf(x[0]); if (d) pts[d] = (pts[d] || 0) + (D.RACE_POINTS[x[1] - 1] || 0); } return Object.entries(pts).map(([id, p]) => ({ id, pts: p })).sort((a, b) => b.pts - a.pts); };
  F.histP = histP; try { F.mem = raceMemory(c, s, ri); } catch { F.mem = null; } try { F.riv = rivalsAt(c, s, ri - 1); } catch { F.riv = null; } try { F.duels = ri > 0 ? duelsAt(s, ri - 1) : []; } catch { F.duels = []; } try { F.date = roundDate(s, r); } catch { F.date = null; }
  rp.cmF = F; return F;
}
/* ---- what they know before the race: careers, form, streaks, this circuit, rivalries ---- */
const cmWord = (n) => n == null ? null : CM_NUM[n] || String(n);
const cmTimes = (n) => n === 1 ? 'once' : n === 2 ? 'twice' : n > 2 ? `${cmWord(n)} times` : null;
const cmOrd = (n) => { if (n == null) return null; if (n < 21 && CM_ORD[n]) return CM_ORD[n]; const t = n % 100, u = n % 10; return `${n}${t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'}`; };
/** A round's place, as they'd say it: "Mexico City". */
const CM_PLACE = { aus: 'Melbourne', chn: 'Shanghai', jpn: 'Suzuka', bhr: 'Bahrain', sau: 'Jeddah', mia: 'Miami', emi: 'Imola', mon: 'Monaco', esp: 'Barcelona', can: 'Montreal', aut: 'Austria', gbr: 'Silverstone', bel: 'Spa', hun: 'Hungary', ned: 'Zandvoort', ita: 'Monza', aze: 'Baku', sgp: 'Singapore', usa: 'Austin', mex: 'Mexico City', bra: 'Brazil', lvg: 'Las Vegas', qat: 'Qatar', abu: 'Abu Dhabi', mad: 'Madrid', por: 'Portugal', tur: 'Turkey', fra: 'France', ger: 'Germany', rus: 'Sochi', mal: 'Malaysia', kor: 'Korea', ind: 'India', vie: 'Vietnam' };
const cmPlaceOf = (r) => { const id = trackOf(r), T = D.TRACKS?.[id]; return CM_PLACE[id] || T?.city || (r?.name || '').replace(/ Grand Prix$/, '') || null; };
/** A driver's teams from the reference ("Renault (2003–06, 2008–09)"): [{ team, y0, y1 }]. */
function cmTeamsOf(str) {
  const out = [];
  for (const m of String(str || '').matchAll(/([^,(]+?)\s*\(([^)]*)\)/g)) {
    const team = m[1].replace(/^[\s,]+/, '').trim();
    for (const sp of m[2].split(',')) { const y = sp.match(/(\d{4})(?:\s*[–-]\s*(\d{2,4})?)?/); if (!y) continue; const y0 = +y[1]; let y1 = y[2] ? +y[2] : /[–-]/.test(sp) ? 2025 : y0; if (y1 < 100) y1 += Math.floor(y0 / 100) * 100; out.push({ team, y0, y1 }); }
  }
  return out;
}
/** When two drivers were team-mates before (real careers, then this career's past seasons): { team, y0, y1 } or null. */
function cmExMates(F, a, b) {
  const k = a < b ? a + '|' + b : b + '|' + a; F.exm ||= {}; if (k in F.exm) return F.exm[k]; let got = null;
  const base = (t) => t.split('/')[0].trim().toLowerCase(), A = cmTeamsOf(D.DRIVER_BIO?.[a]?.teams), B = cmTeamsOf(D.DRIVER_BIO?.[b]?.teams);
  for (const x of A) for (const y of B) if (base(x.team) === base(y.team) && x.y0 <= y.y1 && y.y0 <= x.y1 && !/stand-in/.test(x.team + y.team)) { const y0 = Math.max(x.y0, y.y0), y1 = Math.min(x.y1, y.y1); if (!got || y1 > got.y1) got = { team: x.team.split('/').pop().trim(), y0, y1 }; }
  for (const s0 of F.c.seasons) { if (s0.index >= F.s.index) break; if (isHist(s0)) continue; for (const t of s0.teams || []) if (t.drivers?.includes(a) && t.drivers.includes(b)) { const nmT = cmTeamName(t); if (!nmT || /^[a-z_]+$/.test(nmT) || (got && s0.year <= got.y1)) continue; /* (a season the bios cover, or a team known only by its id) */ got = { team: nmT, y0: got && got.team === nmT ? Math.min(got.y0, s0.year) : s0.year, y1: s0.year }; } }
  if (got && (got.y1 >= F.s.year || (F.idx[a] != null && F.tm(F.idx[a])?.id && F.tm(F.idx[a])?.id === F.tm(F.idx[b])?.id))) got = null;
  return F.exm[k] = got;
}
/** Famous rivalries from the real world, and something they'd say about each (facts from before 2025 only). */
const CM_RIVALS = {
  'HAM|VER': ['Twenty twenty-one went down to the very last lap in Abu Dhabi between these two.', 'Silverstone, Monza, Jeddah, Abu Dhabi. These two have history.', 'There has been no rivalry quite like this one in the modern era.', 'Every time these two go wheel to wheel, you think of twenty twenty-one.'],
  'LEC|VER': ['These two have been racing each other since they were children in karts.', 'Leclerc and Verstappen go all the way back to karting. Some things never change.', 'Austria, twenty nineteen. These two have never given each other an inch.'],
  'GAS|OCO': ['Gasly and Ocon grew up racing each other in Normandy. Not always the best of friends.', 'Childhood friends, then rivals, then team-mates at Alpine. Quite a story, these two.', 'These two have known each other since they were kids, and they still do not like losing to each other.'],
  'ALO|HAM': ['Twenty oh seven. Team-mates at McLaren, level on points at the end of the year. They both remember it.', 'These two have been fighting each other since Hamilton\'s rookie year.', 'Two of the greatest of all time, and their story goes back to McLaren in twenty oh seven.'],
  'NOR|VER': ['Good friends off the track, but on it? Austria in twenty twenty-four says otherwise.', 'Verstappen and Norris. Friends, until the lights go out.', 'They play games together online, but there are no favours out here.'],
  'NOR|PIA': ['Team-mates, and both want the same thing. McLaren have had to manage this one carefully.', 'The papaya rules get tested every time these two meet.', 'Two McLaren drivers, one piece of tarmac. The team will be watching this closely.'],
  'HAM|RUS': ['Team-mates at Mercedes for three years. Russell learned plenty from Hamilton in that time.', 'The old master and the driver who took over the lead at Mercedes.'],
  'LEC|SAI': ['Four years together at Ferrari. They know each other inside out.', 'Leclerc and Sainz. There was plenty of friendly fire at Ferrari over the years.'],
  'BOT|HAM': ['Five years as team-mates at Mercedes, and five titles in that time.'],
  'PER|VER': ['Four years side by side at Red Bull, these two.'],
  'ALO|STR': ['Alonso has been showing Stroll the ropes at Aston Martin for a while now.'],
  'ALB|VER': ['Albon and Verstappen were karting rivals long before Red Bull put them together.'],
  'HAM|LEC': ['Team-mates at Ferrari now, and both of them want to be the one who brings the title back to Maranello.'],
  'ALB|NOR': ['Albon and Norris go back a long way, to their karting days in Britain.'],
  'ALB|RUS': ['Albon and Russell came through the junior ranks together. They know each other very well.'],
  'NOR|RUS': ['Russell and Norris came up through the junior categories together. Plenty of history there.'],
  'HUL|PER': ['Team-mates at Force India for three seasons. Two of the most underrated drivers of their era.'],
};
const cmRival = (a, b) => CM_RIVALS[a < b ? a + '|' + b : b + '|' + a] || null;
/** What's known about one driver before this race (cached). */
function cmLore(F, d) {
  if (!d) return null; F.lore ||= {}; if (F.lore[d]) return F.lore[d];
  const c = F.c, s = F.s, o = { d }, bio = d === PLAYER_ID ? null : D.DRIVER_BIO?.[d] || null, st = F.stats[d] || {};
  let R = null; try { F.ctx ||= careerCtxTo(c, s, F.ri); R = driverRecord(c, d, F.ctx).tot; } catch { /* none */ }
  o.wins = R?.wins || 0; o.pods = R?.podiums || 0; o.poles = R?.poles || 0; o.starts = R?.starts || 0; o.titles = (R?.titles || []).filter(y => y < s.year); o.pts = R?.pts || 0;
  const run = F.mem?.run?.(d) || {}; o.sW = run.wins || 0; o.sP = run.podiums || 0; o.sPt = run.points || 0; o.sPole = run.poles || 0;
  o.yW = st.wins || 0; o.yP = st.podiums || 0; o.yPole = st.poles || 0; o.yDnf = st.dnfs || 0; o.yStarts = st.starts || 0; o.yBest = st.best ?? null;
  /* the races since the last win, back through this career's seasons */
  { let n = 0, found = null; const seasons = c.seasons.filter(x => x.index <= s.index).reverse();
    outer: for (const x of seasons) { const rs = activeRounds(x), upto = x === s ? F.ri : rs.length; let S2 = st; if (x !== s) { try { S2 = seasonStatsCache(x)[d] || {}; } catch { S2 = {}; } } for (let k = upto - 1; k >= 0; k--) { const v = S2.byRound?.[rs[k].id]?.r; if (v == null) continue; if (v === 1) { found = { s: x, r: rs[k] }; break outer; } if (++n > 80) break outer; } }
    o.dry = found ? n : null; o.lastWin = found ? { place: cmPlaceOf(found.r), year: found.s.year, same: found.s === s } : null; }
  { const pr = activeRounds(s)[F.ri - 1], v = pr ? st.byRound?.[pr.id]?.r : null; o.prev = v ?? null; o.prevPlace = pr ? cmPlaceOf(pr) : null; }
  { const P = F.histP || []; o.hereW = P.filter(e => e.pod[0] === d).length; o.hereP = P.filter(e => e.pod.includes(d)).length; const L = P.find(e => e.pod.includes(d)); o.hereLast = L ? { year: L.year, pos: L.pod.indexOf(d) + 1 } : null; o.defHere = P[0]?.pod?.[0] === d; }
  o.nat = bio?.nat || null; o.note = bio?.note && !/\b(he|she|his|her|him|himself|herself)\b/i.test(bio.note) && !/Fictional|Rookie|your career/.test(bio.note) ? bio.note.replace(/\.$/, '').replace(/\s*\((\d{4})\)/g, ' in $1').replace(/\(([^)]*)\)/g, '$1').replace(/^(?!Red |F\d)([A-Z])(?=[a-z])/, (m) => m.toLowerCase()) : null;
  o.firstWin = bio?.firstWin ? bio.firstWin.replace(/ GP$/, ' Grand Prix') : null;
  try { o.age = ageParts(bornOf(c, d), F.date)?.y ?? null; } catch { o.age = null; }
  o.rookie = !(bio?.starts > 0) && o.starts - (st.starts || 0) <= 0;
  o.defending = F.mem?.defending === d; o.arch = F.riv?.arch?.driver?.[d] || null;
  return F.lore[d] = o;
}
/** A driver's lore as template facts, each named with k on the end ("a": cwa, stWa…). */
function cmLoreSlots(F, i, k = 'a') {
  const d = F.idOf(i), L = cmLore(F, d); if (!L) return {}; const o = {}, set = (n, v) => { if (v != null && v !== '' && v !== false) o[n + k] = v; };
  set('cw', L.wins > 1 ? String(L.wins) : null); set('cwt', L.wins > 1 ? cmTimes(L.wins) : null); set('many', L.wins >= 5 ? 'yes' : null); set('cw1', L.wins === 1 ? 'yes' : null); set('cwn', cmOrd(L.wins + 1)); set('cp', L.pods > 1 ? String(L.pods) : null); set('cpn', cmOrd(L.pods + 1)); set('cpole', L.poles >= 5 ? String(L.poles) : null); set('cpolen', cmOrd(L.poles + 1)); set('cst', L.starts >= 20 ? String(L.starts) : null);
  { const n = L.starts + 1; set('mst', n >= 50 && n % 50 === 0 ? cmOrd(n) : null); } set('mw', L.wins >= 4 && (L.wins + 1) % 5 === 0 ? cmOrd(L.wins + 1) : null); set('mp', L.pods >= 9 && (L.pods + 1) % 10 === 0 ? cmOrd(L.pods + 1) : null);
  set('tit', L.titles.length ? (L.titles.length === 1 ? 'a world champion' : `a ${cmWord(L.titles.length)}-time world champion`) : null); set('titY', L.titles.length ? String(L.titles[L.titles.length - 1]) : null); set('titN', L.titles.length > 1 ? cmWord(L.titles.length) : null);
  set('stW', L.sW >= 2 ? cmWord(L.sW) : null); set('stP', L.sP >= 3 ? cmWord(L.sP) : null); set('stPt', L.sPt >= 5 ? cmWord(L.sPt) : null); set('stPole', L.sPole >= 2 ? cmWord(L.sPole) : null);
  set('yw', L.yW >= 2 ? cmWord(L.yW) : null); set('yw1', L.yW === 1 ? 'yes' : null); set('yp', L.yP >= 2 ? cmWord(L.yP) : null); set('ypole', L.yPole >= 2 ? cmWord(L.yPole) : null); set('ydnf', L.yDnf >= 2 ? cmWord(L.yDnf) : null); set('yno', F.round >= 4 && L.yW === 0 && L.yP === 0 && L.wins > 0 ? 'yes' : null);
  set('dry', L.dry != null && L.dry >= 6 ? cmWord(L.dry) : null); set('lwp', L.lastWin ? L.lastWin.place : null); set('lwy', L.lastWin && !L.lastWin.same ? String(L.lastWin.year) : null); set('nowin', L.wins === 0 && L.starts >= 3 ? 'yes' : null); set('nopod', L.pods === 0 && L.starts >= 3 ? 'yes' : null);
  set('prev', L.prev == null ? null : L.prev === 1 ? `won in ${L.prevPlace}` : typeof L.prev === 'number' ? `finished ${cmOrd(L.prev)} in ${L.prevPlace}` : `retired in ${L.prevPlace}`); set('prevWon', L.prev === 1 ? L.prevPlace : null); set('prevOut', typeof L.prev === 'string' ? L.prevPlace : null); set('prevPod', typeof L.prev === 'number' && L.prev <= 3 && L.prev > 1 ? L.prevPlace : null);
  set('hw', L.hereW ? cmTimes(L.hereW) : null); set('hp', L.hereP >= 2 ? cmWord(L.hereP) : null); set('hl', L.hereLast ? (L.hereLast.pos === 1 ? `won here in ${L.hereLast.year}` : `finished ${cmOrd(L.hereLast.pos)} here in ${L.hereLast.year}`) : null); set('defh', L.defHere ? 'yes' : null);
  set('age', L.age ? cmWord(L.age) : null); set('young', L.age && L.age <= 21 ? cmWord(L.age) : null); set('early', L.wins === 0 && (L.age ? L.age <= 30 : L.starts < 120) ? 'yes' : null); set('late', L.wins === 0 && (L.age ? L.age >= 33 : L.starts >= 150) ? 'yes' : null); set('old', L.age && L.age >= 38 ? cmWord(L.age) : null); set('nat', L.nat); set('note', L.note); set('fw', L.firstWin); set('rook', L.rookie ? 'yes' : null); set('defc', L.defending ? 'yes' : null);
  if (L.arch) { set('arch', lastName(dName(F.s, L.arch.rival) || '') || null); set('archY', String(L.arch.year)); }
  return o;
}
/** Two drivers together (a and b): a rivalry, their past as team-mates, how they stand. */
function cmPairSlots(F, ia, ib) {
  const a = F.idOf(ia), b = F.idOf(ib), o = {}; if (!a || !b) return o; const nm = (x) => lastName(dName(F.s, x) || x);
  const ex = cmExMates(F, a, b); if (ex) { o.exT = ex.team; o.exY = ex.y0 === ex.y1 ? `in ${ex.y0}` : `from ${ex.y0} to ${ex.y1}`; o.exN = ex.y1 > ex.y0 ? cmWord(ex.y1 - ex.y0 + 1) : null; }
  const tr = (F.riv?.active || []).find(x => x.kind === 'driver' && ((x.a === a && x.b === b) || (x.a === b && x.b === a))); if (tr) { o.rivG = `${tr.gap} point${tr.gap === 1 ? '' : 's'}`; o.rivL = nm(tr.a); o.rivC = nm(tr.a === a ? b : a); }
  if (F.riv?.arch?.driver?.[a]?.rival === b) o.archY = String(F.riv.arch.driver[a].year);
  const du = (F.duels || []).find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); if (du && du.battles.length >= 2) { const sc = duelScore(du); o.duN = cmWord(du.battles.length); o.duA = cmWord(sc[a] || 0); o.duB = cmWord(sc[b] || 0); }
  const ca = F.st.find(x => x.id === a), cb = F.st.find(x => x.id === b); if (ca && cb && Math.abs(ca.pos - cb.pos) === 1 && Math.min(ca.pos, cb.pos) <= 10 && Math.abs(ca.pts - cb.pts) <= 15 && F.round > 2) { const g = Math.abs(ca.pts - cb.pts); o.nbG = g === 0 ? null : `${cmWord(g)} point${g === 1 ? '' : 's'}`; o.nbLv = g === 0 ? 'yes' : null; o.nbP = cmOrd(Math.min(ca.pos, cb.pos)); o.nbA = nm(ca.pos < cb.pos ? a : b); }
  const fl = cmRival(a, b); if (fl) o.flav = fl[Math.floor(seeded(a + b + F.r.id)() * fl.length)]; if (o.flav && o.exT && /team-?mates/i.test(o.flav)) o.exT = o.exY = o.exN = null; /* (said once, not twice in other words) */
  if (F.tm(ia)?.id && F.tm(ia)?.id === F.tm(ib)?.id && F.ri >= 3) {
    const h = [0, 0]; try { const rs = activeRounds(F.s); for (let k = 0; k < F.ri; k++) { const A1 = F.stats[a]?.byRound?.[rs[k].id]?.r, B1 = F.stats[b]?.byRound?.[rs[k].id]?.r; if (A1 == null || B1 == null) continue; const na = typeof A1 === 'number' ? A1 : 99, nb = typeof B1 === 'number' ? B1 : 99; if (na < nb) h[0]++; else if (nb < na) h[1]++; } } catch { /* none */ }
    if (h[0] + h[1] >= 3 && h[0] === h[1]) { o.h2hEq = cmWord(h[0]); o.h2hA = nm(a); o.h2hB = nm(b); } else if (h[0] + h[1] >= 3) { o.h2hL = h[0] >= h[1] ? nm(a) : nm(b); o.h2hT = h[0] >= h[1] ? nm(b) : nm(a); o.h2hM = cmWord(Math.max(...h)); o.h2hm = Math.min(...h) ? cmWord(Math.min(...h)) : 'zero'; }
  }
  return o;
}
/** The quiet-spell stories about one driver: [bank, the fact it needs (or any of a list), weight, group (said once a race)]. */
const CM_LORE_Q = [
  ['lStreakW', 'stWa', 2.2], ['lStreakP', 'stPa', 1.5], ['lStreakPt', 'stPta', 0.8], ['lCareer', ['cwa', 'cpa'], 1, 'career'], ['lCareer1', 'cw1a', 1.1, 'career'],
  ['lTitles', 'tita', 1], ['lDefC', 'defca', 1.2], ['lNoWin', 'nowina', 0.9, 'career'], ['lNoPod', 'nopoda', 0.8, 'career'], ['lDry', 'drya', 1.3],
  ['lHere', ['hwa', 'hpa', 'hla'], 1.4, 'here'], ['lDefH', 'defha', 1.6, 'here'], ['lPrev', 'preva', 0.7, 'prev'], ['lPrevWon', 'prevWona', 1.2, 'prev'], ['lPrevOut', 'prevOuta', 1.1, 'prev'],
  ['lYoung', 'younga', 0.8, 'age'], ['lOld', 'olda', 0.9, 'age'], ['lNote', 'notea', 0.7], ['lFirstWin', 'fwa', 0.5], ['lRook', 'rooka', 0.9],
  ['lYear', ['ywa', 'yw1a', 'ypa'], 0.8, 'year'], ['lYearDnf', 'ydnfa', 0.8, 'year'], ['lYearNo', 'ynoa', 1, 'year'], ['lMile', ['msta', 'mwa', 'mpa'], 1.5, 'career'], ['lArch', 'archa', 1.2], ['lPoles', 'cpolea', 0.5], ['lH2H', ['h2hL', 'h2hEq'], 0.9],
];
/** What links two cars, for a fight (kind 'f') or a pass ('p'): [bank, facts, done key] or null. Each link once a race. */
function cmPairPick(F, X, ia, ib, kind, mates, done) {
  const k = ia < ib ? ia + '|' + ib : ib + '|' + ia, P = cmPairSlots(F, ia, ib), L = [], w = [];
  const may = (n, wt, ok) => { if (ok && !done.has(k + ':' + n)) { L.push(n); w.push(wt); } };
  may('Title', 3, !!P.rivG); may('Arch', 2, !!P.archY); may('Flav', 2, !!P.flav); may('ExMates', 2, !!P.exT); may('Nb', 1, !!P.nbG); may('Duel', 1, !!P.duN); may('H2H', 1.5, mates && (kind === 'p' || !!P.h2hL || !!P.h2hEq));
  if (!L.length) return null; let r = X.rnd() * w.reduce((a, b) => a + b, 0), j = 0; for (; j < L.length - 1; j++) { r -= w[j]; if (r <= 0) break; }
  return [kind + L[j], P, k + ':' + L[j]];
}
/** The leader, late on: what a win would mean. [bank, facts] or null. */
function cmLeadLore(F, X, i, done) {
  const d = F.idOf(i), L = cmLore(F, d); if (!L) return null; const lo = cmLoreSlots(F, i, 'a'), n = [...done].filter(x => x.startsWith(d + ':')).length; if (n >= 2) return null;
  Object.assign(lo, { nstWa: L.sW >= 2 ? cmWord(L.sW + 1) : null, nstWo: L.sW >= 2 ? cmOrd(L.sW + 1) : null, cwnum: L.wins >= 1 ? String(L.wins + 1) : null, nowina: L.wins === 0 ? 'yes' : null });
  const can = [];
  if (L.wins === 0) can.push(L.rookie && X.rnd() < 0.5 ? 'llRook' : 'llFirst'); if (F.home(i)) can.push('llHome'); if (lo.nstWa) can.push('llStreak'); if (lo.drya) can.push('llDry');
  if (lo.hwa) can.push('llHere'); if (lo.mwa) can.push('llMile'); if (L.wins >= 1) can.push('llCount');
  { const rc = cmRecChase(F, d); if (rc && Object.keys(rc).length) { Object.assign(lo, rc); can.unshift('llRec'); } }
  const fresh = can.filter(b => !done.has(d + ':' + b)); if (!fresh.length) return null;
  const b = X.rnd() < 0.75 ? fresh[0] : fresh[Math.floor(X.rnd() * fresh.length)]; return [b, lo, d + ':' + b];
}
/** The win: the call, and what it means (up to two banks for the experts). */
function cmWinLore(F, X, i, t) {
  const d = F.idOf(i), L = cmLore(F, d) || {}, lo = cmLoreSlots(F, i, 'a'), home = F.home(i);
  let title = false; try { if (!titleMath(F.s, 'driver', F.ri)?.decided) { const C = F.liveChamp(t + 1); if (C[0]?.id === d && C[1] && C[0].pts - C[1].pts > (F.left - 1) * 34) title = true; } } catch { /* no standings */ }
  const o = { ...lo, nstWa: L.sW >= 1 ? cmWord(L.sW + 1) : null, nhwa: L.hereW >= 1 ? cmTimes(L.hereW + 1) : null, cwnum: L.wins >= 1 ? String(L.wins + 1) : null, cwna: L.wins >= 1 ? cmOrd(L.wins + 1) : null, wgr: F.grid[i] >= 5 ? cmSay.grid(F.grid[i]) : null };
  const rd = cmRecDay(F, d), ex = []; if (rd.win) { Object.assign(o, rd.win); ex.push('wRec'); } if (title) ex.push('wTitle'); if (L.wins === 0) ex.push(L.rookie && X.rnd() < 0.5 ? 'wRook' : 'wFirst'); if (home) ex.push('wHome'); if (L.sW >= 1) ex.push('wStreak'); if (L.dry >= 6) ex.push('wDry');
  if (L.defHere) ex.push('wDef'); else if (L.hereW >= 1) ex.push('wHere'); if (lo.mwa) ex.push('wMile'); if (o.wgr) ex.push('wGrid'); if (L.wins >= 1 && ex.length < 2) ex.push('wCount');
  const call = title ? 'winTitle' : L.wins === 0 && X.rnd() < 0.85 ? 'winFirst' : home && X.rnd() < 0.7 ? 'winHome' : 'win';
  if (ex.length > 2 && X.rnd() < 0.4) ex.splice(1, 1); /* (now and then, the second thing that's true, not the first two) */
  return { call, ex, o };
}
/** The results: a streak that goes on, a first win or podium. [bank, facts] or null. */
function cmResLore(F, X, fins) {
  const nm = (d) => lastName(dName(F.s, d)), W = fins[0] && cmLore(F, fins[0].d); if (!W) return null;
  const can = []; if (W.wins === 0) can.push(['resFirst', {}]); if (W.sW >= 1) can.push(['resStreak', { nstWa: cmWord(W.sW + 1) }]);
  for (const x of fins.slice(1, 3)) { const L = cmLore(F, x.d); if (L && L.pods === 0) can.push(['resFirstPod', { pf: nm(x.d) }]); }
  { const L = fins[1] && cmLore(F, fins[1].d); if (L && L.sP >= 2) can.push(['resPodStreak', { np2: cmWord(L.sP + 1) }]); }
  return can.length ? can[Math.floor(X.rnd() * Math.min(2, can.length))] : null;
}
/**
 * The record book at this round (Pitwall's own, the Records page's): what was set at it (records broken or equalled,
 * milestones), only for the Grand Prix (a Sprint's replay mustn't know the race), and a record as it stood before it.
 */
function cmRecs(F) {
  if (F.rec !== undefined) return F.rec; F.rec = null;
  try {
    const tl = careerTimeline(F.c), si = F.s.index, ri = F.ri, gp = (F.rp?.k || 'R') === 'R';
    const here = gp ? tl.events.filter(e => e.seasonIdx === si && e.ri === ri) : [];
    const before = (rid) => { let v = tl.recs[rid]?.start?.value ?? null, who = (tl.recs[rid]?.start?.holders || []).map(h => h.id); for (const e of tl.events) { if (e.seasonIdx > si || (e.seasonIdx === si && e.ri >= ri)) break; if (e.type === 'record' && e.rid === rid) { v = e.value; who = e.kind === 'equalled' ? [...who, e.id] : [e.id]; } } return { v, who }; };
    F.rec = { tl, here, before, recs: tl.recs, nameOf: (id) => String(tl.nameOf(id)).replace(/^Andrea Kimi /, 'Kimi ') };
  } catch (e) { console.warn('commentary records', e); }
  return F.rec;
}
/* a record said: "the most wins in a season", its number said ("20", "512 points") */
const cmRecLabel = (R) => R.group === 'age' ? R.label : 'the ' + R.label;
const cmRecVal = (rid, v) => v == null ? null : /^(pts|seasonPts|titleMargin)$/.test(rid) ? `${fmtPts(v)} points` : rid === 'winless' ? `${v} starts` : String(v);
/** A record as template slots under k: recb (to break), rece (to equal), recy (an age record), recn (its number), recw (who holds it). */
function cmRecSlots(F, rid, kind, value, k, holders) {
  const R = F.rec?.recs?.[rid]; if (!R || R.pct) return {}; const o = {};
  if (R.group === 'age') o['recy' + k] = R.label; else if (kind === 'equalled') o['rece' + k] = cmRecLabel(R); else o['recb' + k] = cmRecLabel(R);
  if (R.group !== 'age') o['recn' + k] = cmRecVal(rid, value);
  const w = (holders || []).filter(Boolean).map(h => lastName(F.rec.nameOf(h))); if (w.length) o['recw' + k] = w.length > 2 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w.join(' and ');
  return o;
}
/** What the leader would set by winning: [bank, slots] or null. */
function cmRecChase(F, d) {
  const RB = cmRecs(F), L = cmLore(F, d); if (!RB || !L) return null; const out = [];
  const tryMax = (rid, now) => { const b = RB.before(rid); if (b.v == null || now == null) return; if (now + 1 > b.v) out.push(cmRecSlots(F, rid, 'broken', now + 1, 'a', b.who)); else if (now + 1 === b.v) out.push(cmRecSlots(F, rid, 'equalled', now + 1, 'a', b.who)); };
  tryMax('seasonWins', L.yW); tryMax('winStreak', L.sW); tryMax('wins', L.wins);
  try { const a = ageParts(bornOf(F.c, d), F.date)?.days; if (a) { if (L.wins === 0) { const b = RB.before('youngWin'); if (b.v != null && a < b.v) out.push(cmRecSlots(F, 'youngWin', 'broken', a, 'a', b.who)); } const o = RB.before('oldWin'); if (o.v != null && a > o.v) out.push(cmRecSlots(F, 'oldWin', 'broken', a, 'a', o.who)); } } catch { /* no birthday */ }
  return out[0] || null;
}
/** The records the winner set by winning (slots under a), and the rest of the day's records and milestones as sentences. */
function cmRecDay(F, win) {
  const RB = cmRecs(F); if (!RB) return { win: null, more: [] }; const WR = ['youngWin', 'oldWin', 'seasonWins', 'winStreak', 'wins'];
  const nameOf = (id) => RB.nameOf(id), more = [], win1 = [];
  for (const e of RB.here) {
    if (e.type === 'record') { const R = RB.recs[e.rid]; if (!R || R.pct || e.team) continue; const prev = (e.prev?.holders || []).map(h => h.id).filter(x => x !== e.id);
      if (e.id === win && WR.includes(e.rid)) { win1.push(cmRecSlots(F, e.rid, e.kind, e.value, 'a', prev)); continue; }
      if (/^youngTitle|^oldTitle|^titles|^titleStreak/.test(e.rid)) continue; /* (the title is called as the title) */
      const nm = nameOf(e.id), v = cmRecVal(e.rid, e.value);
      more.push(R.group === 'age' ? `${nm} becomes the ${R.label} in Formula 1 history` : e.rid === 'winless' ? `a record nobody wants for ${nm}: the most starts without a win, now ${v}` : e.kind === 'equalled' ? `${nm} equals the record for ${cmRecLabel(R)}, ${v}` : `${nm} now holds the record for ${cmRecLabel(R)}, ${v}`);
    } else if (e.type === 'milestones') for (const m of e.items) {
      if (m.rank < 2 || /debut|first F1 point|podium for the first time|wins a Grand Prix for the first time|\bpole\b|world (title|champion)/.test(m.text)) continue; /* (pole is the opening's to say) */
      if (m.id === win && /Grand Prix win$/.test(m.text)) continue; /* (the win call says it) */ more.push(m.text);
    }
  }
  return { win: win1[0] || null, more: [...new Set(more)].slice(0, 3) };
}
/** One thing to say about the circuit that this race's opening and race haven't said (peek: don't keep it yet). */
function cmBit(F, X, peek) { const L = (CM_TRACK[F.tid]?.bits || []).filter(b => !(F.bits ||= new Set()).has(b)); if (!L.length) return null; const b = L[Math.floor(X.rnd() * L.length)]; if (!peek) F.bits.add(b); return b; }
/** The facts about one car at t for the templates, under k ("a": a, ta, posa, tyrea, agea…). */
function cmCar(F, i, t, k = 'a') {
  const x = F.row(i, t); if (!x) return {}; const o = {}, d = F.idOf(i), sn = F.stats[d] || {}, cs = F.st.find(y => y.id === d);
  o[k] = F.name(i); o['t' + k] = F.team(i); o['pos' + k] = x[1]; o['tyre' + k] = CM_TYRE[x[9]] || null; o['age' + k] = x[10] >= 0 ? x[10] : null; o['grid' + k] = F.grid[i] ? (F.grid[i] === 1 ? 'pole' : CM_ORD[F.grid[i]]) : null; o['st' + k] = F.grid[i] ? cmSay.grid(F.grid[i]) : null; if (o['age' + k] === 0) o['age' + k] = null;
  o['cpos' + k] = cs?.pos || null; o['cpts' + k] = cs?.pts ?? null; o['wins' + k] = sn.wins || 0; o['pods' + k] = sn.podiums || 0;
  return o;
}

/* ---- the opening ---- */
/** What's said over the opening (its race intro and the grid): { lines: [{ t, end, who, text, lvl, pri }] }, t from the intro's start (BCI). */
function cmOpenScript(rp, B) {
  const X = cmMaker('cmo:' + rp?.data?.meta?.key), key = `open:${rp?.data?.meta?.key}:${B?.drivers?.length}:${X.seats.join()}`; const have = CM.scripts.get(key); if (have) return have;
  const F = cmFacts(rp), lines = [], fits = (a, b) => !lines.some(l => a < l.end + 0.3 && b > l.t - 0.3);
  /** A line put between a and b (as soon after a as there's room), or none (nor where that commentator isn't there). */
  const put = (who, lvl, bank, o, a, b, pri = 50) => { if (!who || !X.has(who) || a == null) return null; const ln = cmLine(X, bank, o); if (!ln || (ln.old && pri < 60)) return null; const d = cmEst(ln.text, lvl); for (let t = a; t + d <= b; t += 0.25) if (fits(t, t + d)) { cmCommit(X, ln); const l = { t, end: t + d, who, text: ln.text, lvl, pri, bank }; lines.push(l); return l; } return null; };
  const after = (l, gap = 0.45) => l ? l.end + gap + X.rnd() * 0.4 : null, ex = () => X.ex(), exOr = () => X.ex() || 'lead';
  const T = F.T, tk = CM_TRACK[F.tid] || {}, prev = activeRounds(F.s)[F.ri - 1], ld = F.st[0], l2 = F.st[1];
  const o = { year: F.year, gp: F.gp, city: F.city, country: F.country, circuit: F.circuit, round: F.round, rounds: F.rounds, prev: prev ? (gpTitle(prev) || prev.name) : null, left: F.left };
  /* the title card, then the globe: where we are, the championship */
  let l = put('lead', 1, 'welcome', o, 0.4, 5.4, 90); put(ex(), 1, 'welcomeEx', o, after(l) ?? 3, 5.4, 40);
  l = put('lead', 1, 'place', o, 5.8, 11, 70);
  if (B?.decider) l = put('lead', 2, 'decider', o, after(l) ?? 9, 17.2, 80) || l;
  if (F.round === 1) put(exOr(), 1, 'champInFirst', o, after(l) ?? 10, 17.2, 60);
  else if (ld && l2) { const oc = { ...o, l1: lastName(dName(F.s, ld.id)), l2: lastName(dName(F.s, l2.id)), pts: ld.pts - l2.pts }; const w1 = exOr(), c1 = put(w1, 1, ld.pts === l2.pts ? 'champInLevel' : 'champIn', oc, after(l) ?? 10, 17.2, 60); if (c1) put(X.seats.find(x => x !== w1 && x !== 'lead') || null, 1, 'champInEx', oc, after(c1), 17.3, 30); }
  { const pr = activeRounds(F.s)[F.ri - 1], pw = pr && Object.entries(F.stats).find(([, v]) => v.byRound?.[pr.id]?.r === 1)?.[0]; if (pw) { const L = cmLore(F, pw) || {}, op = { ...o, pw: lastName(dName(F.s, pw)), pplace: cmPlaceOf(pr), pst: L.sW >= 2 ? cmWord(L.sW) : null, pfirstw: L.wins === 1 && L.sW === 1 ? 'yes' : null };
    const end = lines.reduce((m, x) => Math.max(m, x.end), 0), p1 = put(X.rnd() < 0.6 ? 'lead' : exOr(), 1, 'prevRace', op, Math.max(end + 0.4, 9), 17.2, 45); if (p1 && (op.pst || op.pfirstw)) put(exOr(), 1, 'prevRaceEx', op, after(p1), 17.2, 30); } }
  /* the circuit: its numbers (along the bottom), its sectors, its corners; then its history */
  const ot = { ...o, laps: B?.laps || T.laps, km: T.km ? String(T.km) : null, dist: B?.laps && T.km ? Math.round(B.laps * T.km) : null, corners: T.corners, dir: tk.dir, up: tk.up, rec: T.record?.[0] ? cmSay.lap(lapMsOf(T.record[0])) : null, recBy: T.record?.[1], recYear: T.record?.[2] };
  l = put('lead', 1, 'trackStats', ot, 17.9, 23, 70);
  { const bit = cmBit(F, X); if (bit) put(exOr(), 1, 'trackBit', { bit }, after(l) ?? 23, 29.4, 40); }
  const sh = put(X.rnd() < 0.5 ? exOr() : 'lead', 1, tk.dir ? 'trackShape' : 'trackShapeNoDir', ot, Math.max(after(l) ?? 22, 29.6), 35, 55);
  if (ot.rec && ot.recBy) put('lead', 1, 'trackRecord', ot, after(sh) ?? 31, 37.5, 45);
  { const H = F.hist, w1 = H[0]?.name, recent = [...new Set(H.slice(0, 4).map(h => h.name))], cnt = {}; for (const h of H.slice(0, 8)) cnt[h.d] = (cnt[h.d] || 0) + 1; const top = Object.entries(cnt).filter(([d]) => F.idx[d] != null).sort((a, b) => b[1] - a[1])[0];
    const late = lines.filter(x => x.t > 29).reduce((m, x) => Math.max(m, x.end), 30), oh = { ...o, w1, wl: recent.length >= 3 ? recent.slice(0, -1).join(', ') + ' and ' + recent[recent.length - 1] : null, mw: top && top[1] >= 2 ? lastName(dName(F.s, top[0])) : null, mn: top ? CM_NUM[top[1]] || top[1] : null, mm: CM_NUM[Math.min(8, H.length)] || null };
    const w = exOr(), hb = oh.mw ? 'most' : (oh.wl && X.rnd() < 0.5 ? 'winners' : 'lastWin'), h = put(w, 1, hb, oh, late + 0.5, 39.3, 40), wi = H[0] ? F.idx[H[0].d] : null;
    if (h && hb === 'lastWin' && wi != null && F.grid[wi]) put(w === 'lead' ? ex() || 'lead' : 'lead', 1, 'lastWinGrid', { ...oh, wgrid: cmSay.grid(F.grid[wi]) }, after(h), 39.3, 20); if (h && oh.mw) put(w === 'lead' ? ex() : 'lead', 1, 'mostEx', oh, after(h), 39.3, 20); }
  /* the tyres, as their graphic comes up */
  if (B?.tyres?.length === 3) { const [c3, c2, c1] = B.tyres, oy = { ...o, c1, c2, c3 }, ty = put('lead', 1, 'tyres', oy, 39.5 + 3.8, 48, 60), pc = B.tyPace || [];
    if (pc[1] != null && pc[1] > 0.05) { const tn = (v) => v == null ? null : v < 0.95 ? `${CM_NUM[Math.max(1, Math.round(v * 10))]} tenths` : `${v.toFixed(1)} seconds`; const w = exOr(), p = put(w, 1, 'tyrePace', { ...oy, mp: tn(pc[1]), hp: tn(pc[2]) }, after(ty) ?? 46, 53.4, 45); if (p) put(w === 'lead' ? ex() : 'lead', 1, 'tyrePaceEx', oy, after(p), 53.6, 20); }
    else put(exOr(), 1, c3 >= 5 ? 'tyresSoft' : c1 <= 1 ? 'tyresHard' : 'tyresMid', oy, after(ty) ?? 46, 53.6, 40); }
  /* high over the grid, then the grid called up a row at a time, from the back */
  const pole = B?.drivers?.[0]; if (pole) { const op = { ...o, pole: lastName(dName(F.s, pole.d)), tpole: cmTeamName(teamOf(F.s, pole.d)) }; const a1 = put('lead', 1, 'air', op, 54.1, 58.5, 60); const Lp = cmLore(F, pole.d) || {}, opl = { ...op, cpolen: Lp.poles >= 1 ? cmOrd(Lp.poles + 1) : null, cpolenum: Lp.poles >= 1 ? String(Lp.poles + 1) : null, cpolebig: Lp.poles >= 9 ? String(Lp.poles + 1) : null, pfirst: Lp.poles === 0 ? 'yes' : null, stPole: Lp.sPole >= 1 ? cmWord(Lp.sPole + 1) : null };
    put(ex() || (X.rnd() < 0.5 ? 'lead' : null), 1, F.wetAt(0) > 0.3 ? 'airWet' : X.rnd() < 0.6 ? 'poleLore' : 'airEx', opl, after(a1) ?? 57, 62.8, 35); }
  const G0 = BCI.len, N = B?.drivers?.length || 0, pairs = Math.ceil(N / 2); put('lead', 1, 'gridIn', o, G0 + 0.25, G0 + BC.pair, 50);
  for (let j = 0; j < pairs; j++) {
    const p = pairs - 1 - j, A0 = B.drivers[p * 2], B0 = B.drivers[p * 2 + 1], a = G0 + BC.pair * (j + 1) + 0.12, b = a + BC.pair - 0.1 + (p === 0 ? 2.2 : 0);
    const nm = (x) => x ? lastName(dName(F.s, x.d)) : null, tA = A0 && teamOf(F.s, A0.d), tB = B0 && teamOf(F.s, B0.d);
    const og = { later: j > 0 ? 1 : null, x: nm(A0), y: nm(B0), row: CM_NUM[p + 1] || p + 1, ox: CM_ORD[p * 2 + 1], oy: CM_ORD[p * 2 + 2], team: cmTeamName(tA) };
    const bk = p === 0 ? 'gridFront' : !B0 ? 'gridOne' : p === 1 ? 'gridSecond' : tA && tB && tA.id === tB.id ? 'gridRowMates' : 'gridRow'; /* (a row is never missed: if its line runs too long for the graphic, a shorter one) */
    put('lead', p === 0 ? 2 : 1, bk, og, a, b, 50) || (B0 && bk !== 'gridRow' && put('lead', 1, 'gridRow', og, a, b, 50)) || put('lead', 1, B0 ? 'gridRowShort' : 'gridOneShort', og, a, b + (p === 0 ? 0 : 0.3), 60);
  }
  const out = { lines: lines.sort((x, y) => x.t - y.t), key }; cmMemSave(); CM.scripts.set(key, out); return out;
}

/* ---- the race ---- */
/*
  What's on the screen, shot by shot: { from, to, i (the car the camera's on), why, m (the moment it's for, if any),
  lim (no line may run past it: where a video cuts away) }; replays: { key, from, to, i } (each line's t from its start).
  o.excl: spells of the race that are never seen (in Broadcast mode the race goes on under a replay). o.P: Broadcast's plan,
  for its graphics.
*/
/** The kind of remark a line is, for not saying the same about a driver twice in a row: places, tyres, the gap, a question (or null). */
function cmFam(bank, text) { if (typeof bank !== 'string') return null; if (/^qRace/.test(bank)) return 'race'; if (/^qTyre|^qAskTyre/.test(bank)) return 'tyre'; if (/^qGap|^battleGfx$/.test(bank) || (/^frameRun$|^frameMe$|^frameFight/.test(bank) && /\b(seconds?|tenths?)\b/.test(text))) return 'gap'; if (/^qAsk/.test(bank)) return 'ask'; return null; }
function cmRaceScript(rp, shots, rpls, o = {}) {
  const F = cmFacts(rp), X = cmMaker(`cmr:${rp.data.meta.key}:${o.tag || ''}`), lines = [], excl = o.excl || [], nm = F.name;
  const ok = (a, b) => !excl.some(([x, y]) => a < y + 0.3 && b > x - 0.3) && !lines.some(l => a < l.end + 0.35 && b > l.t - 0.35);
  const shotAt = (t) => shots.find(s => t >= s.from && t < s.to) || null;
  /**
   * A moment's lines: turns [[who, lvl, bank, facts, chance]]: the first between t and t + slack (starting `back` of its
   * length before t: a call that builds up to the moment), each after the one before; none past lim. Turns for a
   * commentator who isn't there are passed over.
   */
  const put = (t, turns, pri, slack = 2.5, lim = Infinity, back = 0) => {
    let at = t, first = null, prev = null;
    const n0 = lines.length; let fail = false;
    for (let [who, lvl, bank, f, chance = 1, must] of turns) {
      if (!bank || !who || !X.has(who)) continue; if (first && X.rnd() > chance) break; if (who !== 'lead' && who === prev) who = X.seats.find(z => z !== 'lead' && z !== who) || who; prev = who;
      const ln = cmLine(X, bank, f); if (!ln || (ln.old && (first || pri < 60))) { if (!first) return null; fail = must; break; } const fm = cmFam(bank, ln.text);
      const ab = bank === 'battleGfx' ? f?.b : f?.a; /* (a gap graphic is about the car chasing) */
      const ab2 = /^frameFight/.test(bank) ? f?.b : null; /* (a fight is about both cars) */
      if (fm && ab && lines.some((l, k) => k < n0 && (l.ab === ab || l.ab2 === ab) && l.fam === fm && Math.abs(l.t - at) < 150)) { if (!first) return null; fail = must; break; } /* (said about this driver a moment ago) */
      const d = cmEst(ln.text, lvl), a0 = first ? at : at - d * back, sl = first ? 2 : slack; let got = null;
      for (let k = 0; k <= sl * 4; k++) { const a = Math.max(0, a0 + k / 4); if (a + d > lim) break; if (ok(a, a + d)) { got = a; break; } }
      if (got == null) { if (!first) return null; fail = must; break; }
      cmCommit(X, ln); const l = { t: got, end: got + d, who, text: ln.text, lvl, pri, bank: typeof bank === 'string' ? bank : '', ab, ab2, fam: fm }; lines.push(l); first ||= l; at = got + d + 0.3 + X.rnd() * 0.5;
    }
    if (fail) { lines.length = n0; return null; }
    return first;
  };
  let lastFr = null, lastNfa = -1e9; const stops = [], framed = new Map(), pairDone = new Set(), leadDone = new Set(), items = [], add = (t, pri, fn) => { const it = [t, pri, fn]; items.push(it); return it; }, ex = () => X.ex(), base = { gp: F.gp, circuit: F.circuit, city: F.city, drs: F.drs, total: F.total };
  let M = { start: 0, list: [], finish: [] }; try { M = reelWith(rp, () => reelMoments(rp)); } catch (e) { console.warn('commentary', e); }
  let RM = []; try { RM = reelWith(rp, () => replayMoments()); } catch (e) { console.warn('commentary', e); }
  const SCP = []; { let from = null; for (const e of RM.filter(e => e.kind === 'sc').sort((a, b) => a.t - b.t)) { if (/^Safety car$/i.test(e.label)) from = e.t; else if (/^Safety car in$/i.test(e.label) && from != null) { const g = F.smp.find(Sm => Sm.t > e.t && !Sm.sc), to = g && g.t - e.t < 120 ? g.t : e.t + 20, B = F.byPos(from - 3); SCP.push({ from, to, lead0: B[0]?.[0], gap0: B[1]?.[5] || 0 }); from = null; } } }
  const scP = (t) => SCP.find(p => t >= p.from && t < p.to); /* (a full safety car out at t, until the green flag) */
  const start = M.start || 0, fin = (M.finish || []).find(f => f.pos === 1), finT = fin?.t ?? Infinity, seen = (t) => !!shotAt(t) && !excl.some(([x, y]) => t >= x && t < y);
  /* the start */
  if (seen(start)) {
    if (start > 4.5) add(start - 4.2, 95, () => put(start - 4.2, [['lead', 2, 'lights', base]], 95, 1, start - 0.2));
    add(start - 0.15, 100, () => put(Math.max(0, start - 0.15), [['lead', 3, 'go', base]], 100, 0.8));
    const t1 = start + 8; add(t1, 93, () => { const L = F.byPos(t1)[0]; if (!L) return; const was = Object.entries(F.grid).find(([, p]) => p === 1)?.[0], a = L[0], b = was != null ? +was : null, o2 = { ...base, a: nm(a), b: b != null ? nm(b) : null, bl: b != null && b !== a ? nm(b) : null }; /* (bl: the pole-sitter, only when beaten into the first corner) */ put(t1, [['lead', 2, a !== b && b != null ? 't1new' : 't1', o2], [ex(), 1, 't1Ex', o2, 0.7]], 93, 12); });
  }
  /* each shot: what it's about, then what happens to its car */
  for (const S of shots) {
    const i = S.i, len = S.to - S.from, lim = S.lim ?? Infinity; if (i == null) continue;
    const frame = (t) => {
      if (t < start + 25 || t > finT - 4) return; const x = F.row(i, t); if (!x || x[7] !== 2) return; const A = F.ahead(i, t), Bh = F.behind(i, t), me = cmCar(F, i, t, 'a');
      if (x[6]) { put(t, [['lead', 1, 'framePit', { ...base, ...me, pos: x[1] }]], 40, 3, lim); return; }
      const gA = A && x[5] > 0 && x[5] < 1200, gB = Bh && Bh[5] > 0 && Bh[5] < 1200;
      if ((gA || gB) && !scP(t)) { /* a fight: a is in front, b chasing (none behind a safety car: no racing) */
        const [a, b] = gA ? [A[0], i] : [i, Bh[0]], ra = F.row(a, t), rb = F.row(b, t), tr = F.trend(b, t), was = rb && tr != null ? rb[5] / 1000 - tr : null;
        const fo = { ...base, ...cmCar(F, a, t, 'a'), ...cmCar(F, b, t, 'b'), pos: ra[1], gap: cmSay.gap(rb[5]), rate: tr != null && tr < -0.08 ? cmSay.gap(-tr * 1000) : null, was: was != null && tr < -0.1 ? cmSay.gap(was * 1000) : null, agb: rb[10] >= 1 && ra[10] >= 0 && rb[10] < ra[10] - 3 ? rb[10] : null, aga: ra[10] };
        const pk = a + '|' + b, again = framed.has(pk) && t - framed.get(pk) < 150; if (again && t - framed.get(pk) < 30) return; framed.set(pk, t); fo.same = lastFr === pk ? 1 : null; lastFr = pk; if (again && X.rnd() < 0.45) return; if (ra[9] !== rb[9]) { fo.ta2 = CM_TYRE[ra[9]]; fo.tb2 = CM_TYRE[rb[9]]; } if (rb[5] >= 1000 || F.lap(t) < 3) fo.drs = null; { const sk = F.stuck(b, t), la = F.lastLap(a, t), lb = F.lastLap(b, t); fo.stuck = sk >= 2 ? CM_NUM[sk] || sk : null; fo.quick = la?.[4] && lb?.[4] && la[3] - lb[3] >= 100 && la[3] - lb[3] < 2000 ? cmSay.gap(la[3] - lb[3]) : null; fo.lap = F.lap(t); } const mates = !!F.tm(a)?.id && F.tm(a)?.id === F.tm(b)?.id;
        if (again) { put(t, [['lead', 1, 'frameFightAgain', fo], [ex(), 1, X.rnd() < 0.5 ? 'frameFightAgainEx' : 'frameFightEx', fo, 0.5]], 42, 3, lim); return; }
        { const pl = X.rnd() < 0.75 ? cmPairPick(F, X, a, b, 'f', mates, pairDone) : null; if (pl) { const o3 = { ...fo, ...pl[1] }; put(t, [['lead', 1, 'frameFight', fo], [ex() || 'lead', 1, pl[0], o3, 0.9], [ex(), 1, pl[0] + 'B', o3, 0.4]], 45, 3, lim); if (lines.some(l => l.bank === pl[0] && l.t >= t)) pairDone.add(pl[2]); return; } }
        put(t, [['lead', 1, 'frameFight', fo], [ex(), 1, mates && X.rnd() < 0.6 ? 'frameMates' : 'frameFightEx', fo, 0.8], [ex(), 1, 'frameFightEx', fo, 0.3]], 45, 3, lim); return;
      }
      if (x[1] === 1) { const scx = !!scP(t), b = Bh, tr = b && !scx ? F.trend(b[0], t) : null, fo = { ...base, ...me, b: b ? nm(b[0]) : null, gap: b && !scx ? cmSay.gap(b[5]) : null, green: scx ? null : 1, /* (behind a safety car: no gap, no trend) */ lap: F.lap(t), left: F.total - F.lap(t) + 1, trendw: tr == null ? null : tr < -0.15 ? 'coming down' : tr > 0.15 ? 'growing' : 'holding steady', tyre: me.tyrea, age: me.agea, lapt: (l => l?.[4] ? cmSay.lap(l[3]) : null)(F.lastLap(i, t)) };
        { const ll = fo.left <= 12 && t > start + 60 ? cmLeadLore(F, X, i, leadDone) : null; if (ll) { const o3 = { ...fo, ...ll[1] }; put(t, [['lead', 1, 'frameLead', fo], [ex() || 'lead', 1, ll[0], o3, 0.95], [ex(), 1, ll[0] + 'B', o3, 0.4]], 40, 3, lim); if (lines.some(l => l.bank === ll[0] && l.t >= t)) leadDone.add(ll[2]); return; } }
        put(t, [['lead', 1, 'frameLead', fo], [ex(), 1, 'frameLeadEx', fo, 0.7]], 40, 3, lim); return; }
      const gn = F.grid[i] ? F.grid[i] - x[1] : 0, fo = { ...base, ...me, pos: x[1], c: A ? nm(A[0]) : null, d: Bh ? nm(Bh[0]) : null, gapa: A ? cmSay.gap(x[5]) : null, gapb: Bh ? cmSay.gap(Bh[5]) : null, tyre: me.tyrea, age: me.agea, gridp: me.grida, sta: me.sta, gainw: gn > 1 ? `${CM_NUM[gn] || gn} places gained` : gn < -1 ? `${CM_NUM[-gn] || -gn} places lost` : 'about where it started', lap: F.lap(t), lapt: (l => l?.[4] ? cmSay.lap(l[3]) : null)(F.lastLap(i, t)), inpts: x[1] <= 10 ? 'in the points' : null };
      { const tr = F.trend(i, t); fo.trendw = tr == null ? null : tr < -0.15 ? 'coming down' : tr > 0.15 ? 'growing' : 'holding steady'; if (!(Bh && Bh[5] > 2000)) fo.d = null; } fo.ptop = x[1] <= 10 ? 1 : null; fo.green = scP(t) ? null : 1;
      put(t, [['lead', 1, i === F.player && X.rnd() < 0.6 ? 'frameMe' : 'frameRun', fo], [ex(), 1, 'frameRunEx', fo, 0.6]], 30, 3, lim);
    };
    if (len >= 6 && !['start', 'finish', 'after', 'cool'].includes(S.why)) add(S.from + 0.4, S.why === 'lead' ? 32 : 38, () => frame(S.from + 0.4));
    /* the shot's car: places won and lost, the pits, stopping, the flag */
    let pp = null, pend = null;
    for (let k = smpIdx(F.smp, Math.max(0, S.from)); k < F.smp.length && F.smp[k].t < S.to; k++) {
      const Sm = F.smp[k], x = Sm.f.find(y => y[0] === i); if (!x) continue; const t = Sm.t;
      if (pp) {
        if (x[6] && !pp[6]) { const o2 = { ...base, ...cmCar(F, i, t), pos: pp[1], tyre: CM_TYRE[pp[9]], age: pp[10] }; add(t, 55, () => put(t, [['lead', 1, 'pitIn', o2], [ex(), 1, 'pitInEx', o2, 0.6]], 55, 2, lim)); }
        if (!x[6] && pp[6] && x[7] === 2) { const o2 = { ...base, ...cmCar(F, i, t), pos: x[1], tyre: CM_TYRE[x[9]] }; add(t + 0.5, 50, () => put(t + 0.5, [['lead', 1, 'pitOut', o2]], 50, 3, lim)); }
        if (pp[7] === 2 && x[7] !== 2 && x[7] !== 3) { const o2 = { ...base, ...cmCar(F, i, t), pos: pp[1], ldr: pp[1] === 1 ? 1 : null, inpts: pp[1] <= 10 ? 1 : null }; stops.push({ t, o2 }); add(t, 80, () => put(t, [['lead', 2, 'outSeen', o2], [ex(), 1, 'outSeenEx', o2, 0.8]], 80, 2, lim)); }
        if (x[7] === 3 && pp[7] === 2 && x[1] > 1) { const near = F.behind(i, t - 1), fight = !!near && near[5] > 0 && near[5] < 1000, o2 = { ...base, ...cmCar(F, i, t), pos: x[1], b: fight ? nm(near[0]) : null }; add(t - 0.3, 70, () => put(t - 0.3, [['lead', 2, fight ? 'flagFight' : 'flagRun', o2]], 70, 2, lim)); }
        if (t > start + 22 && x[1] !== pp[1] && x[1] > 0 && pp[1] > 0 && x[7] === 2 && !x[6] && !pp[6] && !Sm.sc && Math.abs(x[1] - pp[1]) === 1) { /* (off the line: the start's own call) */
          const up = x[1] < pp[1], other = Sm.f.find(y => y[1] === (up ? x[1] + 1 : x[1] - 1)), was = other && F.row(other[0], t - 1.5);
          const pitNow = (id) => [1.5, 3, 5].some(d => F.row(id, t - d)?.[6]); /* (just out of the pits: the stops, not a pass) */
          if (other && was && !other[6] && other[7] === 2 && was[1] === pp[1] + (up ? -1 : 1) && !pitNow(i) && !pitNow(other[0])) {
            if (pend && pend.o === other[0] && t - pend.t < 2) { pend.cancel = true; pend = null; } /* (side by side, back and forth: not called until it's settled) */
            else {
              const a = up ? i : other[0], b = up ? other[0] : i, pos = up ? x[1] : x[1] - 1, ev = { t, a, b, pos, o: other[0] }; pend = ev; const back = items.some(z => z.pass && z.pass.a === b && z.pass.b === a && t - z.pass.t < 12 && !z.pass.cancel);
              const it = add(t, pos === 1 ? 92 : pos <= 3 ? 85 : pos <= 10 ? 72 : 60, () => { if (ev.cancel) return; const pr = F.row(b, t - 5), o2 = { ...base, ...cmCar(F, a, t, 'a'), ...cmCar(F, b, t, 'b'), pos, posb: pos + 1 }; if (!(pr && pr[5] > 0 && pr[5] < 1000 && F.lap(t) >= 3)) o2.drs = null; if (!(o2.ageb > (o2.agea ?? 99) + 4)) { o2.ageb = null; }
                if (back) { put(t - 0.6, [['lead', 2, 'passBack', o2], [ex(), 1, 'passBackEx', o2, 0.8]], 88, 2, lim); return; }
                const k3 = pos === 1 ? ['passLead', 'passLeadEx', 3] : pos <= 6 ? ['passTop', 'passTopEx', 2] : ['pass', 'passEx', 1];
                const mt = !!F.tm(a)?.id && F.tm(a)?.id === F.tm(b)?.id, pl = X.rnd() < 0.7 ? cmPairPick(F, X, a, b, 'p', mt, pairDone) : null, o3 = pl ? { ...o2, ...pl[1] } : o2;
                put(t, [['lead', k3[2], up || X.rnd() < 0.6 ? k3[0] : 'lost', o2], [pl ? ex() || 'lead' : ex(), 1, pl ? pl[0] : k3[1], o3, pl ? 0.9 : pos <= 6 ? 0.85 : 0.35], [ex(), 1, pos <= 10 ? 'passThird' : null, o2, 0.22]], 80, 2.2, lim, pos <= 6 ? 0.5 : 0.3); if (pl && lines.some(l => l.bank === pl[0] && l.t >= t - 1)) pairDone.add(pl[2]); });
              it.pass = ev;
            }
          }
        }
      }
      pp = x;
    }
    if (S.m?.kind === 'contact' && S.m.t >= S.from && S.m.t < S.to) { const m = S.m, o2 = { ...base, a: nm(m.ids[0]), b: nm(m.ids[1]) }; add(m.t - 0.2, 90, () => put(m.t - 0.2, [['lead', 3, 'contact', o2], [ex(), 1, 'contactEx', o2, 0.85]], 90, 2, lim)); }
  }
  /* the race around them: safety cars, the restarts, the rain, the laps counting down, the flag */
  for (const e0 of RM) if (e0.kind === 'sc') { let te = e0.t; if (!seen(te)) { te = null; for (let u = e0.t + 0.5; u < e0.t + 40; u += 0.5) if (seen(u)) { te = u; break; } } if (te == null) continue; const e = { ...e0, t: te }; /* (out during a replay: said as the replay ends) */ const k = /Virtual/.test(e.label) ? 'vsc' : /VSC ends/.test(e.label) ? 'vscEnd' : /in$/i.test(e.label) ? 'scIn' : 'sc'; if (k === 'scIn' && SCP.some(p => Math.abs(p.to - e.t) < 4)) continue; /* (in, and green at once: the restart call says it) */ const st = (k === 'sc' || k === 'vsc') && stops.find(s => e.t - s.t >= -1 && e.t - s.t < 15); add(e.t, 86, () => put(e.t, [['lead', k === 'sc' ? 2 : 1, k, base], st ? [ex(), 1, 'outSeenEx', st.o2, 0.9] : [ex(), 1, k === 'vscEnd' ? null : k + 'Ex', base, 0.7]], 86, k === 'sc' || k === 'vsc' ? 10 : 4)); } /* (for a car seen to stop, the reply is about that car) */
  for (const m of M.list) if (m.kind === 'restart' && seen(m.t + 1) && !RM.some(e => e.kind === 'sc' && /VSC ends/.test(e.label) && Math.abs(e.t - m.t) < 3)) { /* (after a virtual safety car the call is the green flag, already said) */ const p = SCP.find(q => Math.abs(q.to - m.t) < 130 && q.to >= m.t - 2), tg = p ? p.to + 0.5 : m.t + 1, L = F.byPos(tg)[0]; if (L && seen(tg)) { const o2 = { ...base, a: nm(L[0]) }; add(tg, 84, () => put(tg, [['lead', 3, 'restart', o2], [ex(), 1, 'restartEx', o2, 0.5]], 84, 4)); } } /* (at the green flag) */
  if (F.wet) { const P = F.wet; let was = P.rain[0] > 0.05 ? (P.rain[0] > 0.7 ? 2 : 1) : 0; for (let j = 30; j < P.n; j += 5) { const r = P.rain[j], lv = r > 0.7 ? 2 : r > 0.05 ? 1 : 0; if (lv === was) continue; const t = P.t0 + j, k = lv > was ? (was === 0 ? 'rainStart' : 'rainHeavy') : (lv === 0 ? 'rainStop' : 'rainEase'); was = lv; if (t > finT || !seen(t)) continue; add(t, 65, () => put(t, [['lead', lv > 0 ? 2 : 1, k, base], [ex(), 1, k + 'Ex', base, 0.7]], 65, 8)); } }
  { const half = Math.ceil(F.total / 2) + 1; let was = 0; for (const Sm of F.smp) { const x = Sm.f.find(y => y[1] === 1); if (!x || x[2] <= was) continue; was = x[2]; const L = x[2], togo = F.total - L + 1, t = Sm.t + 1.5;
    if (Sm.t < start + 30 || !seen(t)) continue; const k = togo === 1 ? 'lapLast' : togo === 2 ? 'lapTwo' : togo === 5 ? 'lapFive' : togo === 10 ? 'lapTen' : L === half && F.total >= 20 ? 'lapHalf' : null; if (!k) continue;
    const b = F.byPos(t)[1], scOn = !!F.at(t)?.sc, o2 = { ...base, a: nm(x[0]), b: b ? nm(b[0]) : null, gap: b && !scOn ? cmSay.gap(b[5]) : null, scon: scOn ? 1 : null }; /* (behind a safety car the lead in seconds means nothing) */ add(t, k === 'lapLast' ? 83 : 45, () => put(t, [['lead', k === 'lapLast' ? 2 : 1, k, o2]], 45, 8)); } }
  if (fin && seen(fin.t - 1)) { const a = fin.i, d = F.idOf(a), n = (F.stats[d]?.wins || 0) + 1, cs = (() => { try { const L = F.liveChamp(fin.t + 1); return L[0]?.id === d && L[1] ? L[0].pts - L[1].pts : null; } catch { return null; } })();
    const o2 = { ...base, ...cmCar(F, a, fin.t), winsay: n === 1 ? `That is the first win of the season for ${nm(a)}.` : `That is win number ${n} this season for ${nm(a)}.`, wins2: n > 1 ? `${n} wins this year for ${nm(a)}.` : null, pts: cs != null ? `${cs} points` : null };
    const wl = cmWinLore(F, X, a, fin.t), o3 = { ...o2, ...wl.o };
    add(fin.t - 1.6, 100, () => put(fin.t - 1.6, [['lead', 3, wl.call, o3], [X.has('col') ? 'col' : 'lead', 1, wl.ex[0] || 'winEx', o3, 0.9], ['third', 1, wl.ex[1] || 'winThird', o3, 0.6]], 100, 1.5));
    const cool = shots.find(s => s.why === 'cool'); if (cool) { const t = cool.from + 2; add(t, 60, () => put(t, [['lead', 1, 'cool', o2], [ex(), 1, 'coolEx', o2, 0.9]], 60, 6, cool.lim ?? Infinity));
      cmRecDay(F, d).more.slice(0, 2).forEach((m, j) => { const t2 = cool.from + 9 + j * 7; add(t2, 58 - j, () => put(t2, [[j ? 'lead' : X.ex() || 'lead', 1, 'recMile', { ...base, mtext: m }], [ex(), 1, 'recMileB', base, 0.5]], 58 - j, 6, cool.lim ?? Infinity)); }); } }
  /* the graphics, as they come up (only over what's shown) */
  const P = o.P; if (P) {
    for (const g of P.top || []) { const t = g.t + 0.4; if (!seen(t)) continue;
      if (g.kind === 'fl') { const o2 = { ...base, ...cmCar(F, g.i, g.t), lapt: cmSay.lap(g.ms), tyre: CM_TYRE[g.c], age: F.row(g.i, g.t)?.[10] }; add(t, 50, () => put(t, [['lead', 1, 'flGfx', o2], [ex(), 1, 'flGfxEx', o2, 0.5]], 50, 3)); }
      else if (g.kind === 'out') { const pr = F.row(g.i, g.t - 6), o2 = { ...base, ...cmCar(F, g.i, g.t - 6), lap: g.lap, pos: pr?.[1] }, foe = F.foes.includes(F.idOf(g.i)); add(t, 78, () => put(t, [['lead', 2, 'outGfx', o2], [ex(), 1, foe ? 'outFoe' : 'outGfxEx', o2, 0.75]], 78, 3)); }
      else if (g.kind === 'rc') { const who = (g.l1.match(/RACE CONTROL: (.+) INCIDENT/) || [])[1], ns = who ? who.split(' / ').map(w => w.charAt(0) + w.slice(1).toLowerCase()) : [], lap = +(g.l2.match(/LAP (\d+)/) || [])[1] || null;
        let bank = null, o2 = { ...base, a: ns[0], b: ns[1], lap };
        if (/ENABLED/.test(g.l2)) bank = 'drs'; else if (g.st === 'NOTED') bank = ns[1] ? 'rcNoted' : 'rcNoted1'; else if (g.st === 'UNDER INVESTIGATION') bank = 'rcInv';
        else if (g.p) { const says = /no further/i.test(g.st || '') ? '' : String(g.st || '').toLowerCase(); o2 = { ...o2, a: nm(g.p.i), says: says || null, ta: F.team(g.p.i) }; bank = says ? 'rcPen' : 'rcNfa'; }
        if (bank) add(t, bank === 'drs' ? 42 : 58, () => { if (bank === 'rcNfa') { o2.first = t - lastNfa > 40 ? 1 : null; o2.again = o2.first ? null : 1; lastNfa = t; } return put(t, [['lead', 1, bank, o2], [ex(), 1, bank === 'rcPen' ? 'rcPenEx' : null, o2, 0.6]], 55, 3); }); }
    }
    for (const g of P.low || []) { const t = g.t + 0.4; if (!seen(t)) continue;
      if (g.kind === 'pit') { const o2 = { ...base, a: nm(g.i), lane: g.lane ? g.lane.toFixed(1).replace(/\.0$/, '') : null, tyre: CM_TYRE[g.c], pos: g.pos }; add(t, 48, () => put(t, [[ex() || 'lead', 1, 'pitGfx', o2], [ex(), 1, 'pitGfxEx', o2, 0.4]], 48, 3)); }
      else if (g.kind === 'uc') { if (scP(g.t) || SCP.some(p => g.t >= p.from - 30 && g.t < p.to + 60)) continue; /* (under a safety car the stops swap places for other reasons) */ const o2 = { ...base, a: nm(g.a), b: nm(g.b), ta: F.team(g.a), tb: F.team(g.b) }; add(t, 70, () => put(t, [['lead', 2, g.made ? 'ucMade' : 'ucCov', o2], [ex(), 1, g.made ? 'ucMadeEx' : 'ucCovEx', o2, 0.75]], 70, 3)); }
      else if (g.kind === 'chase') { const o2 = { ...base, a: nm(g.a), b: nm(g.b), gap: cmSay.gap(g.gap * 1000), trendb: `closing by ${cmSay.gap(g.rate * 1000)} a lap`, laps: g.laps === 1 ? 'a lap' : `${g.laps} laps` }; if (X.rnd() < 0.6) add(t + 1, 44, () => put(t + 1, [[ex() || 'lead', 1, 'battleGfx', o2]], 44, 3)); } /* (the battle to come: a car catching from seconds back) */
    }
    for (const [a] of P.champ || []) { const t = a + 1; if (!seen(t)) continue; add(t, 46, () => { const L = F.liveChamp(t); if (L.length < 2 || L[0].pts <= L[1].pts) return; const o2 = { ...base, a: lastName(dName(F.s, L[0].id)), b: lastName(dName(F.s, L[1].id)), pts: L[0].pts - L[1].pts }, S0 = F.champStart(), was = S0[0]?.id === L[0].id && S0[1]?.id === L[1].id ? S0[0].pts - S0[1].pts : null; /* (the same two, and the same gap as before the start: said as such) */ if (was === o2.pts) { put(t, [['lead', 1, 'champGfxSame', o2], [ex(), 1, 'champGfxEx', o2, 0.4]], 46, 4); return; } if (was != null) o2.chg = o2.pts > was ? 'up' : 'down', o2.was = was; put(t, [['lead', 1, 'champGfx', o2], [ex(), 1, 'champGfxEx', o2, 0.4]], 46, 4); }); }
  }
  items.sort((a, b) => b[1] - a[1] || a[0] - b[0]); for (const [, , fn] of items) try { fn(); } catch (e) { console.warn('commentary', e); }
  /* the quiet spells: the commentators among themselves (with no fight on screen, about the race elsewhere too) */
  const QGAP = { qTyre: 150, qRace: 240, qChamp: 700, qMate: 600, qForm: 900, qHome: 900, qAsk: 200, qFast: 120, qLeader: 180, qCatch: 90, qLap: 300, qWet: 240, qTrack: 500, qBanter: 400, qMover: 600, qPits: 420, qMemory: 1200, qScBunch: 300, qScGone: 99999, qScPit: 240, qScRestart: 200, qScTyre: 400, qScOrder: 360, qScRun: 100 }, last = {}, two = X.seats.length > 1; const loreDone = new Set(), loreN = {}, loreD = {}, bantDone = new Set(); let loreT = -1e9; /* (loreD: when each driver's last story was told) */
  const quiet = (t, lim) => {
    const S = shotAt(t); if (!S) return false; const i = S.i, x = F.row(i, t), Bh = F.behind(i, t), A = F.ahead(i, t), SP = scP(t), busy = !SP && !!x && ((x[5] > 0 && x[5] < 1500) || (Bh?.[5] > 0 && Bh[5] < 1500));
    const me = x ? cmCar(F, i, t, 'a') : {}, L = F.byPos(t), sc = F.at(t)?.sc, opts = [], tw = (k, turns, w) => { if (w > 0) opts.push([k, turns, w]); };
    const pile = x ? lines.filter(l => l.ab === nm(i) && Math.abs(l.t - t) < 90 && /^[ql]/.test(l.bank)).length : 0; /* (enough said about this driver for now) */
    if (x && x[7] === 2 && !x[6] && pile < 5) {
      const gn = F.grid[i] ? F.grid[i] - x[1] : 0, fo = { ...base, ...me, pos: x[1], c: A ? nm(A[0]) : null, d: Bh ? nm(Bh[0]) : null, gapa: A ? cmSay.gap(x[5]) : null, gapb: Bh ? cmSay.gap(Bh[5]) : null, tyre: me.tyrea, age: me.agea, gridp: me.grida, cpos: me.cposa, cpts: me.cptsa };
      fo.young = fo.age != null && fo.age <= 6 ? 1 : null; fo.fresh = fo.age != null && fo.age < 12 ? 1 : null; fo.mid = fo.age >= 8 ? 1 : null; fo.old = fo.age >= 12 ? 1 : null; fo.gapsay = A && x[5] > 0 && x[5] < 30000 ? `${nm(i)} is ${cmSay.gap(x[5])} behind ${nm(A[0])}.` : null; fo.sta = me.sta; fo.gw = gn >= 2 ? CM_NUM[gn] || gn : null; fo.lw = gn <= -2 ? CM_NUM[-gn] || -gn : null; fo.lap = F.lap(t); fo.tyresay = fo.tyre && fo.age != null ? `${nm(i)} is on ${fo.tyre}s, ${fo.age} laps old.` : null;
      tw('qTyre', [['lead', 1, 'qTyreA', fo], [ex(), 1, 'qTyreB', fo, 0.85]], fo.tyre && fo.age >= 3 ? 1.4 : 0);
      if (Math.abs(gn) >= 2 && t > start + 120) tw('qRace', [['lead', 1, 'qRaceA', fo], [ex(), 1, 'qRaceB', fo, 0.8]], 1.3);
      if (fo.cpos && F.round > 1) tw('qChamp', [[ex() || 'lead', 1, 'qChampA', fo], ['lead', 1, two ? 'qChampB' : null, fo, 0.6]], 0.9);
      const m = F.mate(i), mr = m != null && F.row(m, t); if (mr && mr[7] === 2 && mr[1] > 1) tw('qMate', [[ex() || 'lead', 1, 'qMate', { ...fo, m: nm(m), mp: mr[1] }], [ex(), 1, 'qMateB', fo, 0.5]], 0.8);
      if (me.winsa >= 2) tw('qForm', [['lead', 1, 'qForm', { ...fo, n: CM_NUM[me.winsa] || me.winsa }], [ex(), 1, 'qFormB', fo, 0.7]], 0.8);
      if (F.home(i)) tw('qHome', [['lead', 1, 'qHome', fo]], 1.2);
      if (two) { const ty = fo.age >= 3 && fo.tyre && X.rnd() < 0.3; /* (now and then the question is the tyres, and so is the answer) */ if (ty) tw('qTyre', [['lead', 1, 'qAskTyre', fo], [ex(), 1, 'qTyreA', fo, 1, true], [ex(), 1, 'qTyreB', fo, 0.5]], 1); /* (as a tyre line: kept apart from the other tyre lines about this car) */ else { const rr = Math.abs(gn) >= 2 && X.rnd() < 0.5; tw(rr ? 'qRace' : 'qAsk', [['lead', 1, 'qAsk', fo], [ex(), 1, rr ? 'qRaceA' : 'qGapA', fo, 1, true], [ex(), 1, fo.age >= 3 ? 'qTyreC' : null, fo, 0.5]], 1); } }
      const fl = F.fastest(t); if (fl && fl[1] === i && fl[3] && !sc) tw('qFast', [['lead', 1, 'qFast', { ...fo, lapt: cmSay.lap(fl[3]) }], [ex(), 1, 'qFastB', fo, 0.7]], 1.6);
      { const d = F.idOf(i), lo = { ...fo, ...cmLoreSlots(F, i, 'a') }, mt = F.mate(i); if (mt != null) Object.assign(lo, cmPairSlots(F, i, mt)); if (!(fo.pos <= 4)) lo.mwa = lo.cwna = lo.cwnum = null; if (!(fo.pos <= 6)) lo.mpa = null; /* (the next win talked of only for a driver who could take it today) */
        if (t - loreT > 40 && t > start + 60 && !(t - (loreD[d] ?? -1e9) < 150)) for (const [bk, need, w, grp] of CM_LORE_Q) { const who = bk === 'lH2H' ? 'team:' + (F.tm(i)?.id || d) : bk === 'lArch' && lo.archa ? 'arch:' + [lo.a, lo.archa].sort().join('|') : d; if (loreDone.has(who + ':' + (grp || bk)) || (loreN[bk] || 0) >= (bk === 'lPoles' || bk === 'lH2H' ? 2 : 3) || !(Array.isArray(need) ? need.some(n => lo[n]) : lo[need])) continue; const w1 = X.rnd() < 0.45 ? 'lead' : ex() || 'lead'; let lq = lo; if (bk === 'lMile') { const ks = ['msta', 'mwa', 'mpa'].filter(k => lo[k]), k = ks[Math.floor(X.rnd() * ks.length)]; lq = { ...lo, msta: null, mwa: null, mpa: null, [k]: lo[k] }; } /* (one milestone per mention, so the reply fits it) */ tw('lore:' + (grp || bk) + ':' + bk, [[w1, 1, bk, lq], [w1 === 'lead' ? ex() : (X.rnd() < 0.5 ? 'lead' : ex()), 1, bk + 'B', lq, 0.7]], w); } }
    }
    if (!busy) {
      if (SP && L[1]) { /* (behind the safety car: the field, the lead gone, who pitted, the restart, the tyres) */ const so = { ...base, a: nm(L[0][0]), b: nm(L[1][0]) };
        tw('qScBunch', [['lead', 1, 'qScBunch', so], [ex(), 1, 'qScBunchB', so, 0.7]], 1.4);
        if (SP.gap0 > 3000 && SP.lead0 === L[0][0]) tw('qScGone', [[X.rnd() < 0.5 ? 'lead' : ex() || 'lead', 1, 'qScGone', { ...so, was: cmSay.gap(SP.gap0) }], [ex(), 1, 'qScGoneB', so, 0.7]], 2);
        { const pit = new Set(); for (const Sm of F.smp) { if (Sm.t < SP.from) continue; if (Sm.t > t) break; for (const y of Sm.f) if (y[6]) pit.add(y[0]); } const ids = [...pit]; if (ids.length > (SP.pitN || 0)) tw('qScPit', [['lead', 1, 'qScPit', { ...so, cnt: ids.length, n: ids.length > 1 ? CM_NUM[ids.length] || ids.length : null, pa: ids.length === 1 ? nm(ids[0]) : null }], [ex(), 1, 'qScPitB', so, 0.7]], 1.3); }
        tw('qScRestart', [['lead', 1, 'qScRestart', so], [ex(), 1, 'qScRestartB', so, 0.7]], t - SP.from > 120 ? 1.4 : 0.3);
        if (L[3]) tw('qScOrder', [['lead', 1, 'qScOrder', { ...so, c: nm(L[2][0]), d: nm(L[3][0]) }], [ex(), 1, 'qScOrderB', so, 0.5]], 1);
        { const mid = L.slice(3, 14).filter(y => !(SP.run ||= new Set()).has(y[0])), y = mid[Math.floor(X.rnd() * mid.length)]; if (y) { const g = (F.grid[y[0]] || 0) - y[1]; tw('qScRun', [['lead', 1, 'qScRun', { ...base, id: y[0], c: nm(y[0]), pos: y[1], tyre: CM_TYRE[y[9]], gw: g >= 2 ? CM_NUM[g] || g : null, lw: g <= -2 ? CM_NUM[-g] || -g : null }], [ex(), 1, 'qScRunB', { ...base, c: nm(y[0]) }, 0.6]], 1.2); } }
        tw('qScTyre', [[ex() || 'lead', 1, 'qScTyre', so], ['lead', 1, two ? 'qScTyreB' : null, so, 0.6]], 0.8); }
      if (L[1] && !sc && (x?.[1] || 0) !== 1) tw('qLeader', [['lead', 1, 'qLeader', { ...base, l: nm(L[0][0]), l2: nm(L[1][0]), gap: cmSay.gap(L[1][5]) }], [ex(), 1, 'qLeaderB', { ...base, l: nm(L[0][0]) }, 0.6]], 0.9);
      let best = null; for (const y of L.slice(1, 16)) { if (y[0] === i || y[6]) continue; const tr = F.trend(y[0], t); if (tr != null && tr < -0.35 && y[5] > 1200 && y[5] < 6000 && (!best || tr < best[1])) best = [y, tr]; }
      if (best && !sc && !(t - (last['qc' + best[0][0]] ?? -1e9) < 300)) { const y = best[0], a2 = F.ahead(y[0], t); if (a2) tw('qCatch', [['lead', 1, 'qCatch', { ...base, id: y[0], a: nm(y[0]), b: nm(a2[0]), rate: cmSay.gap(-best[1] * 1000), gap: cmSay.gap(y[5]) }], [ex(), 1, 'qCatchB', { ...base, a: nm(y[0]), b: nm(a2[0]) }, 0.7]], 2); }
      { let mv = null; for (const y of L) { const g = (F.grid[y[0]] || 0) - y[1]; if (y[0] !== i && g >= 4 && (!mv || g > mv[1])) mv = [y, g]; } if (mv && t > start + 300) tw('qMover', [['lead', 1, 'qMover', { ...base, a: nm(mv[0][0]), n: CM_NUM[mv[1]] || mv[1], pos: mv[0][1], st: cmSay.grid(F.grid[mv[0][0]]) }], [ex(), 1, 'qMoverB', { ...base, a: nm(mv[0][0]) }, 0.7]], 0.8); }
      { const cars = (F.at(t)?.f || []).filter(y => y[7] === 2), n = cars.filter(y => y[8] > 0).length; if (n >= 3 && n <= cars.length - 3 && !sc) tw('qPits', [['lead', 1, 'qPits', { ...base, n: CM_NUM[n] || n, yet: CM_NUM[cars.length - n] || cars.length - n }], [ex(), 1, 'qPitsB', base, 0.6]], 0.7); }
      if (F.lap(t) >= 3) if (F.total - F.lap(t) >= 2) tw('qLap', [['lead', 1, 'qLap', { ...base, lap: F.lap(t), left: F.total - F.lap(t) + 1, after: F.total - F.lap(t) }]], 0.5);
      if (F.wetAt(t) > 0.3) tw('qWet', [['lead', 1, 'qWet', base], [ex(), 1, 'qWetB', base, 0.7]], 1);
      { const bit = two && cmBit(F, X, true); if (bit) tw('qTrack', [[ex(), 1, 'qTrack', { bit, trackBit: bit }]], 0.5); }
      if (two) { const w1 = X.rnd() < 0.5 ? ex() : 'lead', w2 = w1 === 'lead' ? ex() : X.seats.find(z => z !== w1 && z !== 'lead') || 'lead'; { const bks = ['qBanter', 'qBanter', 'qBanter', 'qBanterCity', 'qBanterLap', 'qBanterJob', 'qBanterFood'].filter(k => k === 'qBanter' || !bantDone.has(k)), bk = bks[Math.floor(X.rnd() * bks.length)]; /* (each kind of remark with its own kind of reply) */ tw('qBanter', [[w1, 1, bk, base], [w2, 1, bk + 'B', base, 0.85, true]], 0.5); } tw('qMemory', [[ex(), 1, 'qMemory', base], ['lead', 1, 'qMemoryB', base, 0.8]], 0.3); }
    }
    const dk = (k) => k + '@' + i, gen = (k) => /^q(Sc|Banter|Memory|Track|Lap|Wet|Leader|Catch|Mover|Pits)/.test(k), fresh = opts.filter(([k]) => !(last[k] != null && t - last[k] < (QGAP[k] || 200)) && (gen(k) || !(last[dk(k)] != null && t - last[dk(k)] < (QGAP[k] || 200) * 2.5 + 200))); /* (gen: about the race, not the car on screen) */ if (!fresh.length) return false;
    let r = X.rnd() * fresh.reduce((q, z) => q + z[2], 0), ch = fresh[0]; for (const z of fresh) { r -= z[2]; if (r <= 0) { ch = z; break; } }
    if (put(t, ch[1], 10, 1, lim)) { last[ch[0]] = t; last[dk(ch[0])] = t; for (const z of ch[1]) { const kk = /^qAsk/.test(z[2] || '') ? 'qAsk' : /^qRace/.test(z[2] || '') ? 'qRace' : /^qTyre/.test(z[2] || '') ? 'qTyre' : null; if (kk) { last[kk] = t; last[dk(kk)] = t; } } if (ch[0] === 'qBanter') bantDone.add(ch[1][0][2]); if (ch[0] === 'qCatch') last['qc' + ch[1][0][3].id] = t; /* (the same car catching: not again for five minutes) */ if (SP && ch[0] === 'qScPit') SP.pitN = ch[1][0][3].cnt; if (SP && ch[0] === 'qScRun') (SP.run ||= new Set()).add(ch[1][0][3].id); /* (said once: the count of stops until it grows, each car further back once) */ if (ch[0] === 'qTrack') (F.bits ||= new Set()).add(ch[1][0][3].bit); if (ch[0].startsWith('lore:')) { const [, g, bk] = ch[0].split(':'); loreDone.add((bk === 'lH2H' ? 'team:' + (F.tm(i)?.id || F.idOf(i)) : F.idOf(i)) + ':' + g); loreN[bk] = (loreN[bk] || 0) + 1; loreT = t; loreD[F.idOf(i)] = t; } return true; } last[ch[0]] = t - (QGAP[ch[0]] || 200) + 30; return false;
  };
  lines.sort((a, b) => a.t - b.t);
  for (const S of shots) {
    const lim = S.lim ?? Infinity, a0 = Math.max(S.from, start + 25), b0 = Math.min(S.to, finT - 5, lim); if (S.why === 'cool' || S.why === 'after' || b0 - a0 < 6) continue;
    for (let t = a0, n = 0; t < b0 - 4 && n < 200; n++) {
      let prev = null, nx = null; for (const l of lines) { if (l.t <= t) prev = l; else { nx = l; break; } }
      const from = Math.max(t, (prev?.end || 0) + (X.seats.length > 1 ? 1.1 : 2.2) + X.rnd() * 2.6);
      if (nx && nx.t - from < 6) { t = nx.end + 0.3; continue; } if (from >= b0 - 3) break;
      if (quiet(from, Math.min(lim, nx ? nx.t - 0.4 : Infinity))) { lines.sort((a, b) => a.t - b.t); t = from + 0.5; } else t = from + 5;
    }
  }
  /* the replays: told with hindsight (it's already happened) */
  const rpl = {}; for (const R of rpls || []) {
    const L2 = [], len = R.to - R.from, m = M.list.filter(q => (q.kind === 'pass' || q.kind === 'contact') && q.t >= R.from && q.t <= R.to + 1 && (q.i === R.i || q.ids?.includes(R.i))).sort((a, b) => b.score - a.score)[0];
    const said = (bank, who, lvl, o2, a, b) => { if (!who || !X.has(who)) return null; const ln = cmLine(X, bank, o2); if (!ln) return null; const d = cmEst(ln.text, lvl); if (a + d > b || L2.some(l => a < l.end + 0.3 && a + d > l.t - 0.3)) return null; cmCommit(X, ln); const l = { t: a, end: a + d, who, text: ln.text, lvl, pri: 40 }; L2.push(l); return l; };
    if (m) { const a = m.kind === 'contact' ? m.ids[0] : m.i, b = m.kind === 'contact' ? m.ids[1] : m.ids.find(y => y !== m.i), o2 = { ...base, a: nm(a), b: b != null ? nm(b) : null }, u = m.t - R.from;
      const l1 = said(m.kind === 'contact' ? 'rplContact' : 'rplIn', 'lead', 1, o2, 0.6, Math.max(2.5, u - 0.8));
      if (m.kind !== 'contact') { const mv = said('rplMove', 'lead', 2, o2, Math.max(l1 ? l1.end + 0.3 : 0.6, u - 1.6), len + 0.5); said('rplAfter', ex(), 1, o2, (mv?.end ?? u + 1) + 0.4, len + 3); }
      else said('rplContactEx', ex(), 1, o2, Math.max(l1 ? l1.end + 0.4 : 1, u + 0.5), len + 3); }
    else said('rplGen', 'lead', 1, { ...base, a: nm(R.i) }, 0.6, len);
    rpl[R.key] = L2.sort((a, b) => a.t - b.t);
  }
  cmMemSave(); return { lines: lines.sort((a, b) => a.t - b.t), rpl };
}

/* ---- after the flag: the parc fermé, the results ---- */
function cmPfScript(rp) {
  const F = cmFacts(rp), X = cmMaker('cmp:' + rp.data.meta.key), out = []; let fin = []; try { fin = reelWith(rp, () => reelMoments(rp)).finish || []; } catch { /* none */ }
  const w = fin.find(f => f.pos === 1); if (!w) return out; const p2 = fin.find(f => f.pos === 2), p3 = fin.find(f => f.pos === 3), o = { gp: F.gp, a: F.name(w.i), ta: F.team(w.i), p2: p2 ? F.name(p2.i) : null, p3: p3 ? F.name(p3.i) : null };
  let u = 1.0; for (const [who, lvl, bank, at] of [['lead', 1, 'pf', 1.0], [X.ex(), 1, 'pfEx', 6.9], [X.ex() || 'lead', 1, 'pfThird', 10.4]]) { if (!who) continue; const ln = cmLine(X, bank, o); if (!ln || (ln.old && bank !== 'pf')) continue; u = Math.max(u, at); const d = cmEst(ln.text, lvl); cmCommit(X, ln); out.push({ t: u, end: u + d, who, text: ln.text, lvl, pri: 50 }); u += d + 0.5; }
  return out;
}
/** Over the results pages (E: reelEndPrep's), from their start. */
function cmResScript(rp, E) {
  const out = []; if (!E?.secs?.length) return out; const F = cmFacts(rp), s = F.s, k = rp.k || 'R', res = s.weekends[F.r.id]?.sessions?.[k]?.results || []; if (!res.length) return out;
  const X = cmMaker('cmx:' + rp.data.meta.key), ln = (d) => lastName(dName(s, d)), exOr = () => X.ex() || 'lead';
  const put = (who, lvl, bank, o, a, b) => { if (!who || !X.has(who)) return null; const L = cmLine(X, bank, o); if (!L || (L.old && !/^res(Race|Drv|Team)/.test(bank))) return null; const d = cmEst(L.text, lvl), t = Math.max(a, (out[out.length - 1]?.end ?? -1) + 0.4); if (t + d > b) return null; cmCommit(X, L); const l = { t, end: t + d, who, text: L.text, lvl, pri: 50 }; out.push(l); return l; };
  const fins = res.filter(x => !OUT.includes(x.st)), me = res.findIndex(x => x.d === PLAYER_ID);
  const o = { gp: F.gp, a: ln(res[0].d), p2: fins[1] && ln(fins[1].d), p3: fins[2] && ln(fins[2].d), p4: fins[3] && ln(fins[3].d), p5: fins[4] && ln(fins[4].d), p6: fins[5] && ln(fins[5].d), p10: fins[9] && ln(fins[9].d), me: me >= 0 ? ln(PLAYER_ID) : null, pos: me + 1 };
  for (const x of E.secs) {
    if (x.kind === 'race') { put('lead', 1, 'resRace', o, x.t0 + 0.4, x.t0 + 4.4); put('lead', 1, 'resRace2', o, x.t0 + 4.6, x.t1); { const rl = cmResLore(F, X, fins); if (rl) put(exOr(), 1, rl[0], { ...o, ...rl[1] }, x.t0 + 6, x.t1 + 0.3); } put(exOr(), 1, me > 3 ? 'resMe' : 'resPts', o, x.t0 + 6, x.t1 + 0.3); }
    else if (x.kind === 'drv') { let st = [], dec = false; try { st = driverStandings(s, seasonStats(s, F.ri + 1)); dec = !!titleMath(s, 'driver', F.ri + 1).decided; } catch { /* none */ } if (st.length < 2) continue; const ob = F.st.find(y => y.id === st[0].id), b2 = F.st.find(y => y.id === st[1].id);
      const pl = (n) => n > 0 ? `${n} point${n === 1 ? '' : 's'}` : null, od = { l1: ln(st[0].id), l2: ln(st[1].id), pts: pl(st[0].pts - st[1].pts), left: F.left - 1 > 0 ? CM_NUM[F.left - 1] || F.left - 1 : null, was: ob && b2 && ob.pts - b2.pts !== st[0].pts - st[1].pts ? pl(ob.pts - b2.pts) : null };
      put('lead', dec ? 3 : 1, dec ? 'resDrvChamp' : 'resDrv', od, x.t0 + 0.4, x.t1); put(X.ex(), 1, 'resDrvEx', od, x.t0 + 4, x.t1 + 0.4); }
    else if (x.kind === 'cons') { let T = [], dec = false; try { T = constructorStandings(s, seasonStats(s, F.ri + 1)); dec = !!titleMath(s, 'team', F.ri + 1).decided; } catch { /* none */ } if (T.length < 2) continue; put(exOr(), dec ? 2 : 1, dec ? 'resTeamChamp' : 'resTeam', { tl: cmTeamName(T[0].team), t2: cmTeamName(T[1].team), pts: T[0].pts > T[1].pts ? `${T[0].pts - T[1].pts} point${T[0].pts - T[1].pts === 1 ? '' : 's'}` : null }, x.t0 + 0.4, x.t1 + 1.5); }
  }
  return out;
}

/* ---- Broadcast mode's: its shots and replays, then the parc fermé and the results ---- */
function cmTbScript(rp) {
  let P; try { P = reelWith(rp, () => tbPlan(rp)); } catch (e) { console.warn('commentary', e); return null; } if (!P) return null;
  const key = `tb:${rp.data.meta.key}:${cmSeats().join()}`, have = CM.scripts.get(key); if (have && have.P === P && have.end === !!P.end) return have;
  const base = have?.P === P ? have.base : cmRaceScript(rp, P.shots, P.replays, { P, excl: P.replays.map(r => [r.at, r.at + (r.to - r.from) + 0.5]), tag: 'tb' });
  const pfAt = P.pf?.at ?? null, endAt = P.fin ? tbEndAt(P) : null, pf = pfAt != null && pfCan() ? cmPfScript(rp).map(l => ({ ...l, t: pfAt + l.t, end: pfAt + l.end })) : [];
  const res = endAt != null && P.end ? cmResScript(rp, P.end).map(l => ({ ...l, t: endAt + l.t, end: endAt + l.end })) : [];
  const race = [...base.lines.filter(l => pfAt == null || l.end < pfAt - 0.3), ...pf, ...res].sort((a, b) => a.t - b.t);
  const out = { P, base, end: !!P.end, race, rpl: base.rpl }; CM.scripts.set(key, out); return out;
}

/* ---- the voices ---- */
/** A line said: { pcm, rate } (kept for the next time it's asked for), or null. */
function cmSynth(l) {
  const v = cmVoices()?.[l.who]; if (!v) return Promise.resolve(null); const ls = CM_LVL[l.lvl].ls, k = `${v}|${ls}|${l.text}`;
  let p = CM.synth.get(k); if (p) { CM.synth.delete(k); CM.synth.set(k, p); return p; }
  p = cmApi().say(l.text, v, { ls }).then(r => { if (!r?.ok) { console.warn('commentary voice', r?.error); return null; } const u8 = r.pcm instanceof Uint8Array ? r.pcm : new Uint8Array(r.pcm); const pcm = new Float32Array(u8.slice().buffer); let pk = 0; for (const x of pcm) pk = Math.max(pk, Math.abs(x)); if (pk > 0) for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.7 / pk; return { pcm, rate: r.rate }; }).catch(() => null);
  CM.synth.set(k, p); if (CM.synth.size > 600) CM.synth.delete(CM.synth.keys().next().value); return p;
}
/** How long a line lasts once said (s). */
const cmDur = (l, a) => a ? a.pcm.length / a.rate / CM_LVL[l.lvl].rate : cmEst(l.text, l.lvl);

/* ---- playing it ---- */
/** How much what's under the commentary is turned down while they talk (1: not at all). */
function cmDuck() { return CM.cur && CM.ctx && CM.ctx.currentTime < CM.cur.end + 0.2 ? 0.55 : 1; }
function cmStop() { if (CM.cur) { try { CM.cur.src.stop(); } catch { } CM.cur = null; } }
function cmPlay(l, a) {
  if (!CM.ctx) { CM.ctx = new AudioContext(); CM.out = CM.ctx.createGain(); CM.out.connect(CM.ctx.destination); }
  const C = CM.ctx; if (C.state === 'suspended') C.resume(); cmStop(); const L = CM_LVL[l.lvl], b = C.createBuffer(1, a.pcm.length, a.rate); b.copyToChannel(a.pcm, 0);
  const src = C.createBufferSource(), g = C.createGain(); src.buffer = b; src.playbackRate.value = L.rate; g.gain.value = L.g * cmCfg().vol; src.connect(g).connect(CM.out); src.start();
  cmHear(l.text); CM.cur = { src, l, end: C.currentTime + cmDur(l, a) }; src.onended = () => { if (CM.cur?.src === src) CM.cur = null; };
}
/**
 * The lines L (in order of t) on a clock (dom names it: the opening, the race, a replay), now at `now`: the one due is
 * said (unless it's too late), the next few made ahead of time. A jump on the clock starts from the next line on.
 */
function cmRun(dom, L, now, playing) {
  let R = CM.run; if (!playing) { if (CM.ctx?.state === 'running') CM.ctx.suspend(); if (R) R.lastT = null; return; } if (CM.ctx?.state === 'suspended') CM.ctx.resume();
  const from = () => { const k = L.findIndex(l => l.t >= now - 0.3); return k < 0 ? L.length : k; };
  if (!R || R.dom !== dom || R.L !== L) R = CM.run = { dom, L, i: from(), lastT: now };
  else if (R.lastT == null || now < R.lastT - 0.3 || now > R.lastT + 2) { cmStop(); R.i = from(); }
  R.lastT = now;
  for (let k = R.i, n = 0; k < L.length && L[k].t < now + 40 && n < 8; k++, n++) cmSynth(L[k]);
  if (CM.cur && CM.ctx.currentTime < CM.cur.end + 0.2) return;
  while (R.i < L.length && now > L[R.i].t + (L[R.i].pri >= 60 ? 3 : 1.5)) R.i++;
  const l = L[R.i]; if (!l || now < l.t || CM.busy === l) return; CM.busy = l;
  cmSynth(l).then(a => { if (CM.busy === l) CM.busy = null; if (CM.run !== R || R.L[R.i] !== l) return; R.i++; if (a && R.lastT != null && Math.abs(R.lastT - l.t) < 4) cmPlay(l, a); });
}
/** Each tick in Broadcast mode (tbTick): the race's lines, or a replay's while one's shown. on: the race is on screen. */
function cmTick(on) {
  if (TB.open) return; if (!on || !RP || !cmOn()) { if (CM.run && !String(CM.run.dom).startsWith('clip:')) { cmStop(); CM.run = null; } return; } /* (a video playing on the page has its own: see cmClipTick) */
  const S = cmTbScript(RP); if (!S) return; const sp = R3.src?.speed?.() ?? RP.speed ?? 1, play = RP.playing && sp === 1; if (RP.playing && sp !== 1) cmStop();
  if (TB.rpl) { if (TB.rpl.live) cmRun('r:' + TB.rpl.key, S.rpl[TB.rpl.key] || [], RP.T - TB.rpl.from, play); return; }
  cmRun('race', S.race, RP.T + (TB.tail || 0), play || !!TB.tailGo);
  const E = TB.endSong; if (E?.gn && E.ctx) { const want = E.g0 * (cmDuck() < 1 ? 0.6 : 1); if (Math.abs((E.gW ?? E.g0) - want) > 1e-4) { E.gW = want; E.gn.gain.setTargetAtTime(want, E.ctx.currentTime, 0.15); } } /* (the results' music turned down under them) */
}
/** Each frame of Broadcast mode's opening (tbOpenFrame): its lines, the song turned down under them. */
function cmOpenTick(O, t) {
  if (!O?.B || !cmOn()) return; const S = O.cm || (O.cm = cmOpenScript(O.rp, O.B)); cmRun('open', S.lines, t - O.B.head, O.paused == null && !O.wait && !O.loading);
  if (O.gn && O.ctx) { O.gn0 ??= O.gn.gain.value; const want = O.gn0 * (cmDuck() < 1 ? 0.6 : 1); if (Math.abs((O.gnW ?? O.gn0) - want) > 1e-4) { O.gnW = want; O.gn.gain.setTargetAtTime(want, O.ctx.currentTime, 0.15); } }
}
/** Made ahead while the opening's pre-rendered (tbOpenStart): its lines said, ready to play. */
async function cmOpenPrep(O) { if (!cmOn() || !O?.B) return; const S = O.cm = cmOpenScript(O.rp, O.B); for (let k = 0; k < S.lines.length; k += 3) await Promise.all(S.lines.slice(k, k + 3).map(cmSynth)); }

/* ---- in a video ---- */
/*
  Each video has its own say (the user's rule): a tick box as it's saved (the highlights, the extended highlights, the
  full race), and a Commentary button on it as it plays on the page (a story's highlights), said live. A new one starts
  as the last choice made, or, before any, as Broadcast mode's (Settings).
*/
const CM_VID = 'pw-cm-video';
function cmVidPref() { const v = localStorage.getItem(CM_VID); return v == null ? !!cmCfg().on : v === '1'; }
function cmVidPrefSet(on) { try { localStorage.setItem(CM_VID, on ? '1' : '0'); } catch { /* full */ } }
/** Whether this video (clipRecord's C) has commentary: its own choice, else the last one made. */
const cmClipTalk = (C) => !!(C?.talk ?? cmVidPref());
/** A kind of video commentary goes with (one race's, not a montage, the champions' or a title showdown): its Commentary button and tick box. */
const cmClipKind = (C) => !!C && !C.mo && !C.wc && !C.ts && C.reel !== 'mt';
/** The parts of video C commentary is said over (one race's), or null. */
function cmClipRace(C) {
  if (!C?.parts?.length || !cmClipKind(C)) return null; const rp = C.rp || RP, key = rp?.data?.meta?.key; if (!key) return null;
  const race = C.parts.filter(p => (p.key ?? key) === key && !p.gfx && !p.pf && !p.end && !p.fly?.air); if (!race.length) return null; /* (a part with no race of its own is the video's: the highlights') */
  if (!C.bc && C.parts.some(p => p.key && p.key !== key && !p.gfx)) return null; /* (a video of several races: not for now) */
  return race;
}
/** Before a video's saved: whether with commentary, a tick box (title, ok: the dialog's), then go(on). Where it can't be had, go(null) at once (as it stands). */
function cmAsk(title, ok, on, go) {
  if (!cmCan()) return go(null); CM.ask = go;
  modal(`<div class="modal-h"><h2>${esc(title)}</h2></div><div class="modal-b"><label class="check"><input type="checkbox" data-cm-tick ${on ? 'checked' : ''}> Commentary</label><p class="muted" style="font-size:12px;margin:8px 0 0">The commentators over the video, as in Broadcast mode (dev mode).</p></div>
    <div class="modal-f"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="cm-ask-go">${esc(ok)}</button></div>`);
}
/** Each frame of a video playing on the page (clipSource's tick): its lines said as it plays, when its commentary's on. */
function cmClipTick(C) {
  const dom = 'clip:' + C.id; if (C.saving || !cmClipTalk(C) || !cmClipRace(C) || !cmCan()) { if (CM.run?.dom === dom) { cmStop(); CM.run = null; } return; }
  const k = `${C.parts.length}:${C.dur}`; if (C.cmL?.k !== k) { const X = cmClipLines(C) || []; C.cmL = { k, L: X.map(x => ({ ...x.l, t: x.at })) }; } /* (the video's lines on its own clock) */
  cmRun(dom, C.cmL.L, C.at ?? 0, !!C.playing && !document.hidden);
}
/** A video's gone (or its commentary turned off): what it was saying stops. */
function cmClipStop() { if (String(CM.run?.dom).startsWith('clip:')) { cmStop(); CM.run = null; } }
/** The commentary for a video (clipRecord's C) of one race: [{ at, l, lim }] in the video's time, or null for videos it isn't for (or that have none). */
function cmClipLines(C) {
  const race = cmClipRace(C); if (!race || !cmClipTalk(C) || !cmCan()) return null; const rp = C.rp || RP;
  const ck = `clip:${C.id}:${C.parts.length}:${cmSeats().join()}`; let S = CM.scripts.get(ck);
  if (!S) { let P = null; try { P = reelWith(rp, () => tbPlan(rp)); } catch { /* no plan */ }
    const shots = [], rpls = []; race.forEach((p, j) => { const nx = race[j + 1], lim = nx && Math.abs(nx.from - p.to) < 0.05 && !nx.rpl ? Infinity : p.to - 0.2; if (p.rpl) { rpls.push({ key: 'v' + j, from: p.from, to: p.to, i: p.i }); return; } const sh = P?.shots.find(s => s.i === p.i && s.from <= p.from + 1 && s.to > p.from); shots.push({ from: p.from, to: p.to, i: p.i, why: sh?.why || 'clip', m: sh?.m || null, lim }); });
    S = { base: cmRaceScript(rp, shots, rpls, { P, tag: ck }), pf: cmPfScript(rp), res: C.end ? cmResScript(rp, C.end) : [], open: C.bc ? cmOpenScript(rp, C.bc) : null }; CM.scripts.set(ck, S); }
  const out = [];
  if (S.open) { const pi = C.parts.find(p => p.gfx === 'bc-intro'), pa = C.parts.find(p => p.fly?.air), pg = C.parts.find(p => p.gfx === 'bc-grid'); /* (the intro's graphics, its flight over the grid, the grid) */
    for (const l of S.open.lines) { const [p, u0] = l.t < BCI.air ? [pi, 0] : l.t < BCI.len ? [pa, BCI.air] : [pg, BCI.len]; if (p) out.push({ at: p.at + l.t - u0, l, lim: Infinity }); } }
  race.forEach((p, j) => { if (p.rpl) { for (const l of S.base.rpl['v' + j] || []) out.push({ at: p.at + l.t, l, lim: p.at + (p.to - p.from) + 2.5 }); return; } for (const l of S.base.lines) if (l.t >= p.from - 0.1 && l.t < p.to) out.push({ at: p.at + Math.max(0, l.t - p.from), l, lim: Infinity }); });
  const pfp = C.parts.find(p => p.pf); if (pfp) for (const l of S.pf) out.push({ at: pfp.at + l.t, l, lim: Infinity });
  if (C.end) for (const l of S.res) out.push({ at: C.end.at + l.t, l, lim: Infinity });
  return out.sort((a, b) => a.at - b.at);
}
/** Lays the commentary into a video's sound (B, an AudioBuffer): what's under it turned down while they talk. */
async function cmMix(C, B, say = () => { }) {
  const L = cmClipLines(C); if (!L?.length) return; const R = B.sampleRate, n = B.length, got = [];
  for (let k = 0; k < L.length; k += 3) { say(`Making the commentary… ${Math.round(k / L.length * 100)}%`); got.push(...await Promise.all(L.slice(k, k + 3).map(x => cmSynth(x.l)))); }
  /* never two at once: a line that would start over the one before waits for it (a little), or is left out */
  const keep = []; let free = 0; L.forEach((x, k) => { const a = got[k]; if (!a) return; const d = cmDur(x.l, a); let at = x.at; if (at < free + 0.25) { if (free + 0.25 - at > (x.l.pri >= 60 ? 2.5 : 1.5) || free + 0.25 + d > x.lim) return; at = free + 0.25; } keep.push({ at, d, l: x.l, a }); free = at + d; });
  for (const x of keep) cmHear(x.l.text);
  const duck = new Float32Array(n).fill(1); for (const x of keep) { const a = Math.max(0, Math.floor((x.at - 0.2) * R)), b = Math.min(n, Math.ceil((x.at + x.d + 0.35) * R)); for (let i = a; i < b; i++) duck[i] = 0.45; }
  { let v = 1; const k = 1 - Math.exp(-1 / (0.06 * R)); for (let i = 0; i < n; i++) { v += (duck[i] - v) * k; duck[i] = v; } } /* (eased in and out) */
  for (let c = 0; c < B.numberOfChannels; c++) { const d = B.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= duck[i]; }
  const vol = cmCfg().vol; for (const x of keep) { const Lv = CM_LVL[x.l.lvl], step = x.a.rate * Lv.rate / R, g = Lv.g * vol * 0.62, s0 = Math.floor(x.at * R), pcm = x.a.pcm;
    for (let c = 0; c < B.numberOfChannels; c++) { const d = B.getChannelData(c); for (let i = 0, p = 0; p < pcm.length - 1 && s0 + i < n; i++, p += step) { const j = Math.floor(p), f = p - j; d[s0 + i] += (pcm[j] * (1 - f) + pcm[j + 1] * f) * g; } } }
  return keep.length;
}

/* ---- Settings ---- */
function cmPanel() {
  if (!DEV_MODE || !cmApi()) return ''; const E = cmCfg(), have = cmHave(), V = engStatus?.voices || [], nm = (id) => V.find(v => v.id === id)?.name || id, Vs = cmVoices() || {};
  const sel = (k) => `<select data-ch="cm-${k}">${have.map(id => `<option value="${id}" ${Vs[k] === id ? 'selected' : ''}>${esc(nm(id))}</option>`).join('')}</select>`, seats = Object.keys(Vs);
  return `<div class="panel" id="cm-panel"><div class="panel-h"><h2>Commentary <span class="tag beta">DEV</span></h2><span class="muted" style="font-size:12px">Commentators over Broadcast mode and the race videos</span></div>
    <div class="panel-b stack"><label class="row" style="gap:8px"><input type="checkbox" data-ch="cm-on" ${E.on ? 'checked' : ''}> <b>Commentary on</b></label>
      ${have.length ? `<div class="form-grid">${have.length > 1 ? `<label class="field"><span>Commentators</span><select data-ch="cm-n"><option value="1" ${E.n < 2 ? 'selected' : ''}>One</option><option value="2" ${E.n === 2 ? 'selected' : ''}>Two</option>${have.length > 2 ? `<option value="3" ${E.n >= 3 ? 'selected' : ''}>Three</option>` : ''}</select></label>` : ''}
        <label class="field"><span>Lead (calls the action)</span>${sel('lead')}</label>${seats.includes('col') ? `<label class="field"><span>Expert</span>${sel('col')}</label>` : ''}${seats.includes('third') ? `<label class="field"><span>Second expert</span>${sel('third')}</label>` : ''}
        <label class="field"><span>Volume</span><input type="range" min="0.2" max="1.4" step="0.05" value="${E.vol}" data-ch="cm-vol"></label></div>
        <div class="row" style="gap:8px"><button class="btn sm" data-act="cm-sample">Play a sample</button><span class="muted" style="font-size:12px">${have.length < 3 ? `Each commentator needs a voice of their own: with ${have.length === 1 ? 'one voice it’s the lead alone' : 'two voices, the lead and one expert'}. Download more under Race engineer for up to three.` : 'The voices are the race engineer’s, downloaded above.'}</span></div>`
        : '<p class="muted" style="font-size:12px;margin:0">Download a voice under Race engineer above first.</p>'}
      <p class="muted" style="font-size:12px;margin:0">Heard in a race replay with Broadcast mode on, at normal speed. The highlights, extended highlights and full race videos ask as you save them, and a story’s highlights have a Commentary button.</p></div></div>`;
}
Object.assign(ENG_ACTIONS, {
  'cm-ask-go'() { const on = !!document.querySelector('[data-cm-tick]')?.checked, go = CM.ask; CM.ask = null; cmVidPrefSet(on); closeModal(); go?.(on); },
  async 'cm-sample'() {
    const S = [{ who: 'lead', lvl: 3, text: 'Norris, closing in, closing in... and Norris dives for the gap! Late on the brakes, but makes the corner! Norris moves up to third.' }, { who: 'col', lvl: 1, text: "I don't think Hamilton saw that coming. Norris was so late on the brakes. Incredible racecraft!" }, { who: 'third', lvl: 1, text: 'And from a strategy point of view, that puts Norris into clean air.' }];
    for (const l of S) { if (!cmVoices()?.[l.who]) continue; const a = await cmSynth(l); if (!a) { toast('The voice couldn’t speak'); return; } cmPlay(l, a); await new Promise(r => setTimeout(r, cmDur(l, a) * 1000 + 350)); }
  },
});
Object.assign(ENG_CHANGES, {
  'cm-on'(el) { cmSet({ on: el.checked }); if (!engStatus) engRefresh().then(render); else render(); },
  'cm-n'(el) { cmSet({ n: +el.value }); render(); },
  'cm-lead'(el) { cmSet({ lead: el.value }); render(); },
  'cm-col'(el) { cmSet({ col: el.value }); render(); },
  'cm-third'(el) { cmSet({ third: el.value }); render(); },
  'cm-vol'(el) { cmSet({ vol: +el.value }); },
});
