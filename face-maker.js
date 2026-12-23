/*
  Your face, made in Pitwall from a video of you turning round (Editor > Drivers). The window finds your face in the video
  (MediaPipe, src/face-worker.js) and hands over the frames it'll use with the points on them; this fits a head to them and
  paints it, each step a process of its own so Pitwall stays free:
  - once on each computer: the shape model of the game's heads, read from your F1 25 and kept in the data folder's
    face-model/ (where each face point lies on a head comes from the window too: it finds them on pictures of game heads)
  - the fit: the head's shape, and where the camera was in each frame
  - the painting: the skin, from the frames
  The new face waits in face-new/ until you keep it, and the frames go once it's made. Nothing leaves this computer: the
  video itself is never copied, only the frames Pitwall uses, while it works.
*/
const fs = require('fs'), path = require('path');

module.exports = ({ dataDir, findGame, send }) => {
  const S = path.join(__dirname, 'scripts', 'face-trial'), WORK = () => path.join(dataDir(), 'face-making'), MD = () => path.join(dataDir(), 'face-model');
  const NEW = () => path.join(dataDir(), 'face-new'), FACE = () => path.join(dataDir(), 'face');
  const REF = 'male_ls766', HEADS = '2025_asset_groups/animation_package/scenes/cinematics/drivers/heads';
  let proc = null, stopped = false, busy = false;
  const say = (step, pct, text) => send?.('face:progress', { step, pct: pct == null ? null : Math.max(0, Math.min(100, Math.round(pct))), text: text || '' });
  const rm = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* gone already */ } };
  const tail = (s) => { const L = s.trim().split(/\r?\n/).filter(l => l.trim() && !/^\s+at |^Node\.js v|^\s*\^+\s*$/.test(l)); return (L.find(l => /Error\b/.test(l)) || L.pop() || '').slice(0, 300); };
  const logTo = () => path.join(dataDir(), 'face-model', 'log.txt'); // (what the last steps printed, for when something goes wrong)

  /** Runs one of the face scripts as its own process (Pitwall's own Node); each line it prints goes to onLine. */
  function run(script, args, onLine) {
    return new Promise((ok, no) => {
      if (stopped) { no(new Error('Stopped')); return; }
      const log = (s) => { try { fs.mkdirSync(path.dirname(logTo()), { recursive: true }); fs.appendFileSync(logTo(), s); } catch { /* no log, then */ } }; log(`\n[${new Date().toISOString()}] ${script} ${args.join(' ')} (game: ${findGame()})\n`);
      const p = proc = require('child_process').fork(path.join(S, script), args.map(String), { stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', F1_GAME: findGame() || '' } });
      let out = ''; const line = (d) => { const s = String(d); out = (out + s).slice(-4000); log(s); for (const l of s.split(/\r?\n/)) if (l.trim()) onLine?.(l.trim()); };
      p.stdout?.on('data', line); p.stderr?.on('data', (d) => { out = (out + String(d)).slice(-4000); log(String(d)); });
      p.on('error', (e) => { out += '\n' + e.message; });
      p.on('exit', (code) => { if (proc === p) proc = null; if (code === 0 && !stopped) ok(out); else no(new Error(stopped ? 'Stopped' : tail(out) || 'It stopped part way')); });
    });
  }
  /** The shape model is made from this game, as it is now: made again when the game's own head changes (an update). */
  const stamp = () => { const g = findGame(); try { return g ? `${g}|${fs.statSync(path.join(g, HEADS, REF + '.erp')).mtimeMs}` : null; } catch { return null; } };
  const modelReady = () => { try { const J = JSON.parse(fs.readFileSync(path.join(MD(), 'info.json'), 'utf8')); return J.stamp === stamp() && fs.existsSync(path.join(MD(), 'model.bin')) && fs.existsSync(path.join(MD(), 'embed.json')); } catch { return false; } };
  const guard = async (work) => { if (busy) return { ok: false, error: 'Pitwall is already making a face' }; busy = true; stopped = false; try { return await work(); } catch (e) { return { ok: false, error: String(e.message || e), stopped }; } finally { busy = false; proc = null; } };

  return {
    /** Whether a face can be made here: { ok, can (the parts are in this copy of Pitwall), game, model (made already), face (one kept), waiting (one made, not kept) }. */
    state() {
      return { ok: true, can: fs.existsSync(path.join(S, 'bake.js')) && fs.existsSync(path.join(__dirname, 'src', 'lib', 'mediapipe', 'face_landmarker.task')), game: !!findGame(), model: modelReady(), face: fs.existsSync(path.join(FACE(), 'face.json')), waiting: fs.existsSync(path.join(NEW(), 'face.json')) };
    },
    /** Starts afresh: the frames of a video are about to come. */
    begin() { if (busy) return { ok: false, error: 'Pitwall is already making a face' }; rm(WORK()); fs.mkdirSync(path.join(WORK(), 'frames'), { recursive: true }); return { ok: true }; },
    /** One frame to use (name: its time, e.g. 12.4), as PNG bytes. */
    frame(name, bytes) {
      if (!/^\d{1,4}\.\d$/.test(String(name)) || !(bytes instanceof Uint8Array) || bytes.length > 40e6) return { ok: false, error: 'Bad request' };
      fs.writeFileSync(path.join(WORK(), 'frames', name + '.png'), bytes); return { ok: true };
    },
    /** What was found in the video: { W, H, frames: [{ t, sharp, box, pts }] }. */
    points(V) {
      if (!V || !Number.isFinite(V.W) || !Number.isFinite(V.H) || !Array.isArray(V.frames)) return { ok: false, error: 'Bad request' };
      fs.writeFileSync(path.join(WORK(), 'points.json'), JSON.stringify(V)); return { ok: true };
    },
    /** The shape model, made if it's not there yet: { ok, ready } or, for the window to find the points on, { ok, views: [file] }. */
    model() {
      return guard(async () => {
        if (modelReady()) return { ok: true, ready: true }; if (!findGame()) return { ok: false, error: 'Pitwall couldn’t find F1 25' };
        for (const x of ['model.bin', 'embed.json', 'info.json', 'views']) rm(path.join(MD(), x)); fs.mkdirSync(MD(), { recursive: true }); let n = 0;
        say('model', 2, 'Reading the game’s heads'); await run('model.js', [path.join(MD(), 'model.bin'), '--ref', REF], () => { n++; say('model', Math.min(70, 2 + n * 1.5), 'Reading the game’s heads'); });
        say('model', 72, 'Drawing the game’s heads from every side'); await run('points.js', ['render', path.join(MD(), 'views')]);
        const L = JSON.parse(fs.readFileSync(path.join(MD(), 'views', 'list.json'), 'utf8')); return { ok: true, ready: false, views: L.map(v => v.file) };
      });
    },
    /** A picture of a game head (above), for the window to find its face's points on. */
    modelPic(file) { if (!/^[\w-]+\.png$/.test(String(file))) return null; try { return fs.readFileSync(path.join(MD(), 'views', file)); } catch { return null; } },
    /** The points found on those pictures ([{ file, pts }]): where each lies on a head, kept. */
    modelPoints(found) {
      return guard(async () => {
        if (!Array.isArray(found)) return { ok: false, error: 'Bad request' }; const f = path.join(MD(), 'found.json'); fs.writeFileSync(f, JSON.stringify(found));
        say('model', 90, 'Learning where faces’ points lie'); await run('points.js', ['embed', path.join(MD(), 'views'), f, path.join(MD(), 'embed.json')]);
        rm(path.join(MD(), 'views')); rm(f); fs.writeFileSync(path.join(MD(), 'info.json'), JSON.stringify({ stamp: stamp(), made: new Date().toISOString() })); return { ok: true, ready: true };
      });
    },
    /** Fits and paints the face from the frames given: o { f (the lens to start from, px), wb [r, g, b], hairColour, eyeColour }. It waits in face-new/. */
    make(o = {}) {
      return guard(async () => {
        if (!modelReady()) return { ok: false, error: 'The shape model isn’t made yet' }; const W = WORK(), fit = path.join(W, 'fit.json'), out = NEW();
        const f0 = Number.isFinite(o.f) && o.f > 100 && o.f < 20000 ? o.f : 1000, wb = Array.isArray(o.wb) && o.wb.length === 3 && o.wb.every(x => Number.isFinite(x) && x > 0.5 && x < 2) ? o.wb : [1, 1, 1];
        const t0 = Date.now(), tick = setInterval(() => say('fit', Math.min(95, (Date.now() - t0) / 900), 'Shaping your head'), 1000);
        let rms = null; try { await run('fit-me.js', [path.join(W, 'points.json'), path.join(MD(), 'model.bin'), path.join(MD(), 'embed.json'), fit, f0, '--free-lens', '--from', 0, '--every', 1], (l) => { const m = /^rms median ([\d.]+)/.exec(l); if (m) rms = +m[1]; }); } finally { clearInterval(tick); }
        const FIT = JSON.parse(fs.readFileSync(fit, 'utf8')); if (FIT.frames.length < 8) return { ok: false, error: 'Too few frames fitted: film it again in softer light, turning more slowly' };
        rm(out); const t1 = Date.now(); say('paint', 1, 'Painting your skin');
        await run('bake.js', [fit, path.join(W, 'frames'), out, 2048, '--points', path.join(W, 'points.json'), '--wb', wb.map(x => x.toFixed(3)).join(','), '--level', 0.15, '--despec', 1, '--even', 0.3, '--sat', 0.95, '--beard', 1.5, '--strands', 1.5, '--tame', 0.75, '--neck', 0.74, '--no-scalp'],
          (l) => say('paint', Math.min(97, (Date.now() - t1) / 500), /hairs/.test(l) ? 'Drawing the beard' : 'Painting your skin'));
        const shape = Buffer.from(FIT.shape, 'base64'), nV = (shape.length / 4 - 6) / 3; fs.writeFileSync(path.join(out, 'face.bin'), shape);
        const col = (c) => Array.isArray(c) && c.length === 3 && c.every(x => Number.isFinite(x) && x >= 0 && x <= 1) ? c : null;
        fs.writeFileSync(path.join(out, 'face.json'), JSON.stringify({ v: 1, base: REF, nV, made: new Date().toISOString(), hair: REF, scalp: 'hair', ...(col(o.hairColour) ? { hairColour: [col(o.hairColour)] } : {}), ...(col(o.eyeColour) ? { eyeColour: col(o.eyeColour) } : {}), skinDetail: 1.5 }));
        for (const x of fs.readdirSync(out)) if (!/^(face\.json|face\.bin|head_d\.png|detail\.png)$/.test(x)) rm(path.join(out, x));
        say('done', 100, '');
        return { ok: true, lens: Math.round(FIT.f), rms, frames: FIT.frames.map(x => ({ t: x.t, yaw: Math.round(x.yaw), /* (degrees) */ R: x.R, t3: x.t3 })), W: FIT.W, H: FIT.H, f: FIT.f, c: FIT.c };
      });
    },
    /** Keeps the new face as yours (the one before put aside as face-before), and lets the frames go. */
    keep() {
      if (busy) return { ok: false, error: 'Pitwall is still making it' }; if (!fs.existsSync(path.join(NEW(), 'face.json'))) return { ok: false, error: 'No new face' };
      try { const before = FACE() + '-before'; if (fs.existsSync(FACE())) { rm(before); fs.renameSync(FACE(), before); } fs.renameSync(NEW(), FACE()); rm(WORK()); return { ok: true }; } catch (e) { return { ok: false, error: String(e.message || e) }; }
    },
    /** Lets the new face and the frames go. */
    drop() { if (busy) this.stop(); rm(NEW()); rm(WORK()); return { ok: true }; },
    /** Stops whatever is being worked out. */
    stop() { stopped = true; try { proc?.kill(); } catch { /* ended */ } return { ok: true }; },
  };
};
