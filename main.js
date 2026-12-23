const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, globalShortcut, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const createCompanion = require('./companion');
const createTelemetry = require('./telemetry');
const createReplays = require('./replays');
const createEngineer = require('./engineer');

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'career-data.json');
const settingsFile = () => path.join(dataDir(), 'settings.json');
const telemetryFile = () => path.join(dataDir(), 'telemetry.json');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return fallback; }
}

function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function backupOnce() {
  // Keep a rolling daily backup next to the data file.
  try {
    if (!fs.existsSync(dataFile())) return;
    const day = new Date().toISOString().slice(0, 10);
    const dir = path.join(dataDir(), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `career-data-${day}.json`);
    if (!fs.existsSync(target)) fs.copyFileSync(dataFile(), target);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();
    while (files.length > 14) fs.unlinkSync(path.join(dir, files.shift()));
  } catch (e) { console.error('backup failed', e); }
}
// Backups made on an event (a race logged, before an import, a new season or a restore, or by hand): the last 20.
const EVENT_KEEP = 20;
function backupEvent(kind) {
  try {
    if (!fs.existsSync(dataFile())) return false;
    const dir = path.join(dataDir(), 'backups'); fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    fs.copyFileSync(dataFile(), path.join(dir, `career-data-${stamp}-${String(kind).replace(/[^a-z]/g, '') || 'manual'}.json`));
    const events = fs.readdirSync(dir).filter(f => /^career-data-\d{4}-\d\d-\d\dT.*\.json$/.test(f)).sort();
    while (events.length > EVENT_KEEP) fs.unlinkSync(path.join(dir, events.shift()));
    return true;
  } catch (e) { console.error('backup failed', e); return false; }
}
function listBackups() {
  const dir = path.join(dataDir(), 'backups');
  try {
    return fs.readdirSync(dir).filter(f => /^career-data-.*\.json$/.test(f)).map(f => {
      const st = fs.statSync(path.join(dir, f)); const m = f.match(/T[\d-]+-([a-z]+)\.json$/);
      return { file: f, at: st.mtime.toISOString(), kind: m ? m[1] : 'daily', bytes: st.size };
    }).sort((a, b) => b.at.localeCompare(a.at));
  } catch { return []; }
}

function getSettings() {
  const s = readJson(settingsFile(), {});
  let apiKey = '';
  if (s.apiKeyEnc && safeStorage.isEncryptionAvailable()) {
    try { apiKey = safeStorage.decryptString(Buffer.from(s.apiKeyEnc, 'base64')); } catch { apiKey = ''; }
  } else if (s.apiKeyPlain) {
    apiKey = s.apiKeyPlain;
  }
  return { apiKey, model: s.model || 'claude-sonnet-5-5' };
}

function saveSettings({ apiKey, model }) {
  const out = { model: model || 'claude-sonnet-5-5' };
  if (apiKey) {
    if (safeStorage.isEncryptionAvailable()) out.apiKeyEnc = safeStorage.encryptString(apiKey).toString('base64');
    else out.apiKeyPlain = apiKey;
  }
  writeJsonAtomic(settingsFile(), out);
  return true;
}

let win = null;
const uiFile = () => path.join(dataDir(), 'ui.json');
const uiZoom = () => { const z = +readJson(uiFile(), {}).zoom; return z >= 0.8 && z <= 1.6 ? z : 1; };
ipcMain.handle('ui:zoom', (_e, z) => { if (z != null) { const v = Math.min(1.6, Math.max(0.8, +z || 1)); writeJsonAtomic(uiFile(), { ...readJson(uiFile(), {}), zoom: v }); if (win && !win.isDestroyed()) win.webContents.setZoomFactor(v); } return uiZoom(); });
/*
  The app's icon from your logo (drawn by the window: 256 x 256 PNG, or null for Pitwall's own). The window's icon
  (the taskbar while it runs) is set straight away. On Windows it's also saved as an icon file in the data folder
  (app-icon-<hash>.ico, 256/48/32/16 PNG entries) and the Pitwall shortcuts that open this copy of Pitwall point at it: the
  desktop, the Start menu and a pinned taskbar button. The installer's own icon is the .exe's, which can't change per
  user. Shortcuts to anything else (running from source: electron.exe) are left alone.
*/
const APP_ICON_DEFAULT = path.join(__dirname, 'build', 'icon.png');
function icoFrom(img) {
  const sizes = [256, 48, 32, 16]; const pngs = sizes.map(s => img.resize({ width: s, height: s, quality: 'best' }).toPNG());
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length; sizes.forEach((s, i) => { const e = 6 + 16 * i; head[e] = s >= 256 ? 0 : s; head[e + 1] = s >= 256 ? 0 : s; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(pngs[i].length, e + 8); head.writeUInt32LE(off, e + 12); off += pngs[i].length; });
  return Buffer.concat([head, ...pngs]);
}
function appShortcuts() {
  const ad = app.getPath('appData');
  return [path.join(app.getPath('desktop'), 'Pitwall.lnk'), path.join(ad, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Pitwall.lnk'), path.join(ad, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar', 'Pitwall.lnk')];
}
/*
  The taskbar button: Windows draws it from the app's ID (the same one the installer gives the shortcuts) and the
  window's relaunch icon, not from the window's own icon, so without these it showed the .exe's icon (Electron's: the
  build doesn't write Pitwall's into the .exe). Running from source gets its own ID, so it isn't grouped with the
  installed Pitwall.
*/
const APP_ID = app.isPackaged ? 'app.pitwall.f1career' : 'app.pitwall.f1career.dev';
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);
const savedAppIcon = () => { try { const x = fs.readdirSync(dataDir()).find(f => /^app-icon-[0-9a-f]{10}\.ico$/.test(f)); return x ? path.join(dataDir(), x) : null; } catch { return null; } };
function taskbarIcon(ico) {
  if (process.platform !== 'win32' || !win || win.isDestroyed() || !ico) return;
  try {
    win.setAppDetails({ appId: APP_ID, appIconPath: ico, appIconIndex: 0, relaunchDisplayName: 'Pitwall',
      relaunchCommand: app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${app.getAppPath()}"` });
  } catch { /* the window's own icon stays */ }
}
ipcMain.handle('app:icon', (_e, png) => {
  try {
    const img = png ? nativeImage.createFromDataURL(png) : nativeImage.createFromPath(APP_ICON_DEFAULT); if (img.isEmpty()) return { ok: false };
    if (win && !win.isDestroyed()) win.setIcon(img);
    if (process.platform !== 'win32') return { ok: true };
    // (a new name for each picture: Windows keeps a shortcut's icon by its file's path, so a file changed in place could go on showing the old one)
    const data = icoFrom(img); const ico = path.join(dataDir(), `app-icon-${require('crypto').createHash('sha1').update(data).digest('hex').slice(0, 10)}.ico`);
    if (!fs.existsSync(ico)) fs.writeFileSync(ico, data);
    taskbarIcon(ico);
    let changed = 0;
    for (const lnk of appShortcuts()) {
      try { if (!fs.existsSync(lnk)) continue; const L = shell.readShortcutLink(lnk); if (path.resolve(L.target || '').toLowerCase() !== path.resolve(process.execPath).toLowerCase()) continue;
        if (path.resolve(L.icon || '').toLowerCase() === ico.toLowerCase()) continue;
        if (shell.writeShortcutLink(lnk, 'update', { icon: ico, iconIndex: 0 })) changed++; } catch { /* that one stays as it was */ }
    }
    for (const x of fs.readdirSync(dataDir())) if (/^app-icon-[0-9a-f]{10}\.ico$/.test(x) && path.join(dataDir(), x) !== ico) try { fs.unlinkSync(path.join(dataDir(), x)); } catch { }
    return { ok: true, changed };
  } catch (e) { return { ok: false, error: e.message }; }
});
const toWindow = (channel, payload) => { if (win && !win.isDestroyed()) win.webContents.send(channel, payload); };

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0B0F17',
    title: 'Pitwall',
    // the logo's icon from last time, so the taskbar shows it before the window has drawn it again
    icon: savedAppIcon() || path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  taskbarIcon(savedAppIcon());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  // the interface's size: what's picked in Settings (100% unless changed). Text and controls keep their size in a
  // bigger window, and the parts that can grow (pages, the helmet editor's view) take the extra room, as in other apps.
  // (It used to grow everything with the window's width, so a 1440p screen showed no more than a 1080p one.)
  const fit = () => { if (win && !win.isDestroyed()) win.webContents.setZoomFactor(uiZoom()); };
  win.on('resize', fit); win.webContents.on('did-finish-load', fit);
  win.on('closed', () => { if (overlay && !overlay.isDestroyed()) overlay.destroy(); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

/*
  Updates: on start (and from Settings) Pitwall asks GitHub for the repository's latest release. A newer version is
  offered in the app with its notes. Installed Pitwall downloads the release's installer, runs it quietly over itself
  and opens again on the new version (careers and settings stay in the user folder); a copy that wasn't installed (the
  old portable one, or run from the source) opens the download instead. The repository is "pitwall.updateRepo" in
  package.json (owner/name); left empty, there's no check.
*/
const installed = () => app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE;
const UPDATE_REPO = (() => { try { return require('./package.json').pitwall?.updateRepo || ''; } catch { return ''; } })();
const newer = (a, b) => { const p = (v) => String(v).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function checkUpdate() {
  const current = app.getVersion();
  if (!UPDATE_REPO) return { current, configured: false };
  try {
    const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Pitwall' } });
    if (res.status === 404) return { current, configured: true, latest: null };
    if (!res.ok) return await checkUpdatePage(current, res.status);
    const r = await res.json(); const latest = String(r.tag_name || '').replace(/^v/, '');
    const exe = (r.assets || []).find(a => /setup.*\.exe$/i.test(a.name)) || (r.assets || []).find(a => /\.exe$/i.test(a.name));
    return { current, configured: true, latest, newer: newer(latest, current), notes: String(r.body || '').slice(0, 4000), page: r.html_url, download: exe?.browser_download_url || r.html_url, size: exe?.size || null,
      canInstall: installed() && !!exe && /setup/i.test(exe.name) };
  } catch (e) { return { current, configured: true, error: 'No connection to GitHub' }; }
}
/*
  When GitHub's API won't answer (it allows 60 questions an hour from one internet connection, shared by everything on
  it), the release page itself still says which version is the latest: it sends you on to that version's page. The
  installer's address follows from the version, as every release names it the same way.
*/
async function checkUpdatePage(current, said) {
  const busy = { current, configured: true, error: said === 403 || said === 429 ? 'GitHub is limiting checks from this connection for a while. Try again in an hour.' : `GitHub said ${said}` };
  try {
    const res = await fetch(`https://github.com/${UPDATE_REPO}/releases/latest`, { redirect: 'manual', headers: { 'User-Agent': 'Pitwall' } });
    const tag = ((res.headers.get('location') || '').match(/\/releases\/tag\/(v?[\d.]+)$/) || [])[1]; if (!tag) return busy;
    const latest = tag.replace(/^v/, ''), page = `https://github.com/${UPDATE_REPO}/releases/tag/${tag}`, url = `https://github.com/${UPDATE_REPO}/releases/download/${tag}/Pitwall-Setup-${latest}.exe`;
    let size = null; if (newer(latest, current)) { const h = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'Pitwall' } }).catch(() => null); size = h?.ok ? +h.headers.get('content-length') || null : null; if (!h?.ok) return { current, configured: true, latest, newer: true, notes: '', page, download: page, size: null, canInstall: false }; }
    return { current, configured: true, latest, newer: newer(latest, current), notes: '', page, download: url, size, canInstall: installed() };
  } catch { return busy; }
}
ipcMain.handle('update:check', () => checkUpdate());
// The real season's results, from the Jolpica F1 API (the page itself may only talk to Pitwall): a path under
// /ergast/f1/ only, the JSON text back; a refusal (too many requests, say) as { __status, retry } so it isn't taken for
// "no results yet"; null when it can't be reached
// a real race lap by lap, for its reconstruction (real-laps.js: kept on disk once it's in)
const realLaps = require('./real-laps')({ dataDir });
ipcMain.handle('real:race', (_e, year, round, date) => realLaps.race(year, round, date));
ipcMain.handle('real:get', async (_e, p) => {
  if (typeof p !== 'string' || !/^[\w/.-]+\.json(\?[\w=&]+)?$/.test(p) || p.includes('..')) return null;
  try { const res = await fetch(`https://api.jolpi.ca/ergast/f1/${p}`, { headers: { 'User-Agent': 'Pitwall' } }); return res.ok ? await res.text() : JSON.stringify({ __status: res.status, retry: +res.headers.get('retry-after') || 0 }); } catch { return null; }
});
/**
 * The new version, downloaded in the background (reporting progress) as soon as it's found. It goes in when you
 * restart Pitwall from the app, or by itself when you close Pitwall: the installer runs quietly over this version.
 */
/*
  The download comes in four pieces at once, each written into its place in the file. A file just published comes
  slowly from GitHub's servers until they have a copy (a fraction of a megabyte a second on one connection), and four
  connections are four times that. A server that won't send pieces gets it in one go.
*/
const DL_PARTS = 4;
async function readInto(res, fh, pos, onBytes) {
  const reader = res.body.getReader(); let at = pos;
  for (;;) { const { done, value } = await reader.read(); if (done) break; await fh.write(value, 0, value.length, at); at += value.length; onBytes(value.length); }
  return at - pos;
}
async function downloadFile(url, file, size, progress) {
  const H = { 'User-Agent': 'Pitwall' }; let got = 0; const count = (n) => { got += n; progress(got, size || 0); };
  const fh = await fs.promises.open(file, 'w');
  try {
    if (size > 4e6) {
      const step = Math.ceil(size / DL_PARTS); const parts = Array.from({ length: DL_PARTS }, (_, k) => [k * step, Math.min(size, (k + 1) * step) - 1]).filter(([a, b]) => a <= b);
      const first = await fetch(url, { headers: { ...H, Range: `bytes=${parts[0][0]}-${parts[0][1]}` } });
      if (first.status === 206) {
        const whole = +(first.headers.get('content-range') || '').split('/')[1]; if (whole && whole !== size) throw new Error('The download wasn’t the size GitHub listed');
        const sizes = await Promise.all(parts.map(async ([a, b], k) => {
          const res = k === 0 ? first : await fetch(url, { headers: { ...H, Range: `bytes=${a}-${b}` } });
          if (res.status !== 206 || !res.body) throw new Error(`GitHub said ${res.status}`);
          const n = await readInto(res, fh, a, count); if (n !== b - a + 1) throw new Error('The download was incomplete'); return n;
        }));
        if (sizes.reduce((x, y) => x + y, 0) !== size) throw new Error('The download was incomplete');
        return;
      }
      if (!first.ok || !first.body) throw new Error(`GitHub said ${first.status}`);
      await first.body.cancel().catch(() => {});
    }
    // one piece
    const res = await fetch(url, { headers: H }); if (!res.ok || !res.body) throw new Error(`GitHub said ${res.status}`);
    const n = await readInto(res, fh, 0, count); if (size && n !== size) throw new Error('The download was incomplete');
  } catch (err) { await fh.close().catch(() => {}); fs.rmSync(file, { force: true }); throw err; }
  finally { await fh.close().catch(() => {}); }
}
let downloading = null; let ready = null; let applying = false;
ipcMain.handle('update:download', (e) => {
  if (ready) return { ok: true, version: ready.version };
  if (downloading) return downloading;
  downloading = (async () => {
    if (!installed()) return { ok: false };
    const U = await checkUpdate(); if (!U.newer || !U.canInstall) return { ok: false, error: 'No installer in the latest release' };
    const file = path.join(app.getPath('temp'), `Pitwall-Setup-${U.latest}.exe`);
    try {
      if (!(U.size && fs.existsSync(file) && fs.statSync(file).size === U.size)) {
        let last = 0; const progress = (got, total) => { const now = Date.now(); if (now - last > 500 && !e.sender.isDestroyed()) { last = now; e.sender.send('update:progress', { got, total }); } };
        await downloadFile(U.download, file, U.size, progress);
      }
      ready = { file, version: U.latest };
      return { ok: true, version: U.latest };
    } catch (err) { return { ok: false, error: err.message || 'The download failed' }; }
  })().finally(() => { downloading = null; });
  return downloading;
});
const runInstaller = (reopen) => { require('child_process').spawn(ready.file, ['/S', '--updated', ...(reopen ? ['--force-run'] : [])], { detached: true, stdio: 'ignore' }).unref(); };
// Restart now: install and open again on the new version
ipcMain.handle('update:apply', () => { if (!ready) return { ok: false }; applying = true; runInstaller(true); setTimeout(() => app.quit(), 300); return { ok: true }; });
// closing Pitwall with an update downloaded: it goes in quietly, ready for next time
app.on('will-quit', () => { if (ready && !applying) { applying = true; try { runInstaller(false); } catch { } } });
ipcMain.handle('update:open', (_e, url) => { if (/^https:\/\/github\.com\//.test(String(url))) shell.openExternal(url); });
ipcMain.handle('data:load', () => { backupOnce(); return { state: readJson(dataFile(), null), rev: companion.rev() }; });
ipcMain.handle('data:save', (_e, { state, baseRev }) => companion.commit(state, baseRev));
ipcMain.handle('data:location', () => dataFile());
ipcMain.handle('backup:list', () => listBackups());
ipcMain.handle('backup:now', (_e, kind) => backupEvent(kind));
ipcMain.handle('backup:read', (_e, file) => { const f = path.basename(String(file || '')); return /^career-data-.*\.json$/.test(f) ? readJson(path.join(dataDir(), 'backups', f), null) : null; });
ipcMain.handle('backup:folder', () => shell.openPath(path.join(dataDir(), 'backups')));

ipcMain.handle('data:export', async (_e, state) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export career backup',
    defaultPath: `pitwall-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return false;
  writeJsonAtomic(filePath, state);
  return true;
});

ipcMain.handle('data:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Import career backup',
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths[0]) return null;
  return readJson(filePaths[0], null);
});

ipcMain.handle('image:save', async (_e, { dataUrl, name }) => {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return false;
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Save weekend card',
    defaultPath: path.join(app.getPath('pictures'), String(name || 'pitwall-weekend.png').replace(/[^\w.-]+/g, '-')),
    filters: [{ name: 'PNG image', extensions: ['png'] }],
  });
  if (canceled || !filePath) return false;
  fs.writeFileSync(filePath, Buffer.from(m[1], 'base64'));
  return true;
});

ipcMain.handle('settings:get', () => {
  const s = getSettings();
  return { hasKey: !!s.apiKey, model: s.model };
});
ipcMain.handle('settings:set', (_e, payload) => applySettings(payload));

ipcMain.handle('ai:generate', (_e, req) => generate(req));
async function generate({ system, prompt, maxTokens } = {}) {
  const { apiKey, model } = getSettings();
  if (!apiKey) return { ok: false, error: 'no_key' };
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens || 1500,
        system,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error?.message || `HTTP ${res.status}`;
      return { ok: false, error: msg, status: res.status };
    }
    const text = (body.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

const applySettings = (payload = {}) => {
  const cur = getSettings();
  return saveSettings({
    apiKey: payload.clearKey ? '' : (payload.apiKey || cur.apiKey),
    model: payload.model || cur.model,
  });
};

/*
  Dev mode: features still being tried out before they reach everyone. On when Pitwall runs from the source, or when a
  file named "dev-mode" (any content) is in the user folder. The race engineer is the first.
*/
const devMode = () => !app.isPackaged || fs.existsSync(path.join(dataDir(), 'dev-mode'));
ipcMain.handle('app:dev', () => devMode());
const engineer = createEngineer({ dir: dataDir });
// the race engineer was dev mode only while it was built; it's in the public release now (marked BETA in the app)
const devOnly = (fn) => fn;
ipcMain.handle('engineer:status', devOnly(() => engineer.status()));
ipcMain.handle('engineer:install', devOnly((_e, kind, id) => engineer.install(kind, id)));
ipcMain.handle('engineer:remove', devOnly((_e, kind, id) => engineer.remove(kind, id)));
ipcMain.handle('engineer:speak', devOnly((_e, text, voice, opts) => engineer.speak(text, voice, opts)));
ipcMain.handle('engineer:say', devOnly((_e, text, voice, opts) => engineer.say(text, voice, opts))); /* (the commentators) */
ipcMain.handle('engineer:hear', devOnly((_e, bytes, prompt, mode) => engineer.hear(bytes, prompt, mode)));
ipcMain.handle('engineer:warm', (_e, mode) => { engineer.warm(mode); return true; });
ipcMain.handle('engineer:record', devOnly((_e, x) => { try { replays.radio(x); } catch { /* not kept */ } return true; }));
/*
  The helmet editor (dev mode only, 7.0): F1 25's helmet read from the game on this PC, a design exported as a mod for
  SWOFTY's Helmet Exchange. See helmet-editor.js.
*/
const helmetEd = require('./helmet-editor')({ dataDir });
const driverModels = require('./driver-models')({ dataDir, findGame: () => helmetEd.findGame() });
const faceMaker = require('./face-maker')({ dataDir, findGame: () => helmetEd.findGame(), send: (ch, x) => toWindow(ch, x) });
const trackModels = require('./replay-3d')({ dataDir, findGame: () => helmetEd.findGame() });
// the editor, for everyone (BETA): helmets, the Sticker maker and My Team car liveries
const edOpen = (fn) => fn;
ipcMain.handle('editor:load', edOpen(() => helmetEd.load()));
ipcMain.handle('editor:pick-game', edOpen(async () => { const { canceled, filePaths } = await dialog.showOpenDialog({ title: 'Pick the F1 25 folder (the one with F1_25.exe)', properties: ['openDirectory'] }); return canceled ? { ok: false, canceled: true } : helmetEd.setGame(filePaths[0]); }));
ipcMain.handle('editor:export', edOpen((_e, rgba, name, kind, res, wing) => helmetEd.exportMod(rgba, name, kind, res, wing)));
ipcMain.handle('editor:target', edOpen((_e, id) => helmetEd.setTarget(id)));
ipcMain.handle('editor:car-load', edOpen((_e, year) => helmetEd.carLoad(year)));
ipcMain.handle('editor:car-model', edOpen((_e, year) => helmetEd.carModel(year)));
ipcMain.handle('editor:team-car', edOpen((_e, team, year) => helmetEd.teamCar(String(team || ''), +year)));
ipcMain.handle('editor:team-cars', edOpen(() => helmetEd.teamCars()));
ipcMain.handle('editor:car-export', edOpen((_e, rgba, name, year) => helmetEd.carExport(rgba, name, year)));
ipcMain.handle('editor:show', edOpen((_e, file) => { if (typeof file === 'string' && path.resolve(file).startsWith(path.join(dataDir(), 'editor'))) shell.showItemInFolder(path.resolve(file)); return true; }));
ipcMain.handle('editor:save-png', edOpen(async (_e, bytes, name) => { const { canceled, filePath } = await dialog.showSaveDialog({ title: 'Save the helmet texture', defaultPath: (String(name || 'helmet').replace(/[^\w\- ]+/g, '') || 'helmet') + '.png', filters: [{ name: 'PNG', extensions: ['png'] }] }); if (canceled) return false; fs.writeFileSync(filePath, Buffer.from(bytes)); return true; }));
ipcMain.handle('editor:list', edOpen(() => helmetEd.list()));
// each team's car numbers as the game draws them (for everyone: read from F1 25 on this PC, cut out once)
ipcMain.handle('game:car-number', (_e, team, n, year) => helmetEd.carNumber(String(team || ''), n, year));
// the 3D replay (for everyone since 8.3): a track and the cars, read from F1 25 on this PC
ipcMain.handle('r3d:ready', () => { try { return !!helmetEd.findGame(); } catch { return false; } });
ipcMain.handle('r3d:track', (_e, id, name, full) => trackModels.track(id, name, !!full)); // (full: with the scenery)
ipcMain.handle('r3d:engine', (_e, name) => trackModels.engine(String(name)));
ipcMain.handle('r3d:car', (_e, team, year) => trackModels.car(team, year));
ipcMain.handle('r3d:classic', () => { try { return helmetEd.classicSlots(); } catch { return {}; } }); // older seasons' cars from add-ons: { year: [team slot] }
ipcMain.handle('r3d:number', (_e, team, n, year) => trackModels.number(team, n, year));
ipcMain.handle('r3d:helmet', (_e, who, team, year, kit) => trackModels.helmet(who, team, year, kit));
ipcMain.handle('r3d:crew', (_e, year) => trackModels.crew(year));
ipcMain.handle('r3d:crew-kit', (_e, year, team) => trackModels.crewKit(year, team));
ipcMain.handle('r3d:crew-clip', (_e, year, name) => trackModels.crewClip(year, name));
ipcMain.handle('r3d:parc-scene', (_e, nn) => trackModels.parcScene(String(nn || '01')));
ipcMain.handle('r3d:parc-kit', (_e, year, team) => trackModels.parcKit(year, team));
ipcMain.handle('r3d:safety-car', () => trackModels.safetyCar());
ipcMain.handle('r3d:driver', () => trackModels.driver());
ipcMain.handle('r3d:driver-kit', (_e, suit) => trackModels.driverKit(suit));
ipcMain.handle('r3d:driver-clips', (_e, year, team) => trackModels.driverClips(year, team));
// the drivers' models: what the game has, one put together, and the finished pictures
ipcMain.handle('drivers:options', () => driverModels.options());
// an older season's own team badges, from add-ons installed with the SWOFTY launcher (read from the user's install, never kept)
ipcMain.handle('swofty:logos', (_e, year) => { const y = Math.trunc(+year); if (!(y >= 2010 && y <= 2024)) return {}; try { const game = helmetEd.findGame(); return game ? require('./swofty').seasonLogos(game, y) : {}; } catch { return {}; } });
ipcMain.handle('drivers:model', (_e, spec) => driverModels.model(spec));
ipcMain.handle('drivers:picture', (_e, key) => driverModels.picture(key));
ipcMain.handle('drivers:face', (_e, which) => driverModels.face(which === 'new' ? 'new' : null));
ipcMain.handle('drivers:face-set', (_e, patch, which) => driverModels.faceSet(patch, which === 'new' ? 'new' : null));
// making your face from a video (see face-maker.js)
ipcMain.handle('face:state', () => faceMaker.state());
ipcMain.handle('face:begin', () => faceMaker.begin());
ipcMain.handle('face:frame', (_e, name, bytes) => faceMaker.frame(name, bytes));
ipcMain.handle('face:points', (_e, v) => faceMaker.points(v));
ipcMain.handle('face:model', () => faceMaker.model());
ipcMain.handle('face:model-pic', (_e, file) => faceMaker.modelPic(file));
ipcMain.handle('face:model-points', (_e, found) => faceMaker.modelPoints(found));
ipcMain.handle('face:make', (_e, o) => faceMaker.make(o));
ipcMain.handle('face:keep', () => faceMaker.keep());
ipcMain.handle('face:drop', () => faceMaker.drop());
ipcMain.handle('face:stop', () => faceMaker.stop());
ipcMain.handle('drivers:face-remove', () => driverModels.faceRemove());
ipcMain.handle('drivers:keep', (_e, key, bytes) => driverModels.keep(key, bytes));
ipcMain.handle('drivers:tidy', (_e, ends) => Array.isArray(ends) && ends.length > 0 && driverModels.tidy(ends.map(String)));
ipcMain.handle('editor:save', edOpen((_e, d) => helmetEd.save(d)));
ipcMain.handle('editor:open', edOpen((_e, id) => helmetEd.open(id)));
ipcMain.handle('editor:remove', edOpen((_e, id) => helmetEd.remove(id)));
ipcMain.handle('editor:export-design', edOpen(async (_e, id, name) => { const { canceled, filePath } = await dialog.showSaveDialog({ title: 'Save the design as a file', defaultPath: (String(name || 'design').replace(/[^\w\- ]+/g, '') || 'design') + '.pitwall-design', filters: [{ name: 'Pitwall design', extensions: ['pitwall-design'] }] }); if (canceled) return { ok: false, canceled: true }; return helmetEd.exportDesign(id, filePath); }));
ipcMain.handle('editor:import-design', edOpen(async () => { const { canceled, filePaths } = await dialog.showOpenDialog({ title: 'Open a Pitwall design file', properties: ['openFile'], filters: [{ name: 'Pitwall design', extensions: ['pitwall-design', 'json'] }] }); if (canceled || !filePaths[0]) return { ok: false, canceled: true }; return helmetEd.importDesign(filePaths[0]); }));

// push to talk on a key: Windows hands it to Pitwall even while the game is in front (a press, not a hold)
let pttKey = '';
ipcMain.handle('engineer:key', devOnly((_e, acc) => {
  if (pttKey) { try { globalShortcut.unregister(pttKey); } catch { } pttKey = ''; }
  if (!acc) return true;
  try { if (globalShortcut.register(acc, () => toWindow('engineer:key', 1))) { pttKey = acc; return true; } } catch { }
  return false;
}));

/*
  The radio overlay (dev mode, with the race engineer): the radio graphic in its own see-through window, always on top,
  so it shows over F1 25 (in borderless or windowed mode: nothing draws over exclusive fullscreen). Clicks go straight
  through it to the game. "Move and resize" in Settings makes it a frame you can drag and size; where it sits is kept.
*/
let overlay = null;
const overlayFile = () => path.join(dataDir(), 'overlay.json');
function overlayDefault() { const wa = screen.getPrimaryDisplay().workArea; return { width: 360, height: 320, x: wa.x + wa.width - 380, y: wa.y + wa.height - 360 }; }
function overlayBounds() {
  const b = readJson(overlayFile(), null)?.bounds;
  // still on a screen (a monitor unplugged since): or back to the default corner
  const on = b && screen.getAllDisplays().some(d => { const a = d.workArea; return b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y < a.y + a.height - 40 && b.y + b.height > a.y + 40; });
  return on ? b : overlayDefault();
}
function overlayOpen() {
  if (overlay && !overlay.isDestroyed()) return overlay;
  overlay = new BrowserWindow({ ...overlayBounds(), transparent: true, frame: false, resizable: true, movable: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, show: false,
    backgroundColor: '#00000000', minWidth: 200, minHeight: 150, title: 'Pitwall radio',
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  overlay.setAlwaysOnTop(true, 'screen-saver'); overlay.setIgnoreMouseEvents(true);
  overlay.loadFile(path.join(__dirname, 'src', 'overlay.html'));
  const save = () => { if (overlay && !overlay.isDestroyed()) writeJsonAtomic(overlayFile(), { bounds: overlay.getBounds() }); };
  overlay.on('moved', save); overlay.on('resized', save);
  overlay.on('closed', () => { overlay = null; });
  overlay.once('ready-to-show', () => overlay && overlay.showInactive());
  return overlay;
}
function overlayEdit(on) {
  if (!overlay || overlay.isDestroyed()) return false;
  overlay.setIgnoreMouseEvents(!on); overlay.setFocusable(!!on); if (on) overlay.focus();
  overlay.webContents.send('overlay:edit', !!on); return true;
}
ipcMain.handle('overlay:set', devOnly((_e, on) => { if (on) overlayOpen(); else if (overlay && !overlay.isDestroyed()) overlay.destroy(); return true; }));
ipcMain.handle('overlay:edit', devOnly((_e, on) => overlayEdit(on)));
ipcMain.handle('overlay:reset', devOnly(() => { if (overlay && !overlay.isDestroyed()) overlay.setBounds(overlayDefault()); try { fs.unlinkSync(overlayFile()); } catch { } return true; }));
ipcMain.on('overlay:show', (_e, payload) => { if (overlay && !overlay.isDestroyed()) overlay.webContents.send('overlay:show', payload); });
ipcMain.on('overlay:style', (_e, st) => { if (overlay && !overlay.isDestroyed()) overlay.webContents.send('overlay:style', st); });
// "Done" on the overlay itself
ipcMain.on('overlay:done', () => { overlayEdit(false); toWindow('overlay:edited', 1); });

// Phone/tablet companion: same interface over the local network, synced through the career file here.
let companion = null;
function setupCompanion() {
  companion = createCompanion({
    root: __dirname,
    configFile: path.join(dataDir(), 'companion.json'),
    readState: () => readJson(dataFile(), null),
    writeState: (state) => writeJsonAtomic(dataFile(), state),
    getSettings,
    setSettings: applySettings,
    ai: generate,
    onRemoteState: (state) => toWindow('data:remote', state),
    onStatus: (st) => toWindow('companion:status', st),
    getLive: () => liveRace,
    carNumber: (team, n, year) => helmetEd.carNumber(team, n, year),
    drivers: driverModels,
    // a video a device asked for: made in the window (see phone-render.js), which hands the file back below
    render: {
      caps: () => ({ dev: !!devMode(), game: (() => { try { return !!helmetEd.findGame(); } catch { return false; } })(), live: !!liveRace && Date.now() - liveAt < 20000 }),
      start: (job) => { if (!win || win.isDestroyed()) return false; win.webContents.send('phone:render', job); return true; },
      stop: (id) => toWindow('phone:render-stop', id),
    },
  });
  companion.autostart();
}
ipcMain.handle('phone:render-progress', (_e, id, patch) => companion.render.update(id, patch));
// the finished video, in pieces (a whole race can be 2 GB): the first piece starts the file
ipcMain.handle('phone:render-write', (_e, id, at, bytes) => {
  const f = companion.render.file(id); if (!f) return false;
  if (at === 0) fs.writeFileSync(f, Buffer.from(bytes)); else { if (fs.statSync(f).size !== at) return false; fs.appendFileSync(f, Buffer.from(bytes)); }
  return true;
});
ipcMain.handle('companion:status', () => companion.status());
ipcMain.handle('companion:enable', (_e, on) => companion.setEnabled(on));
ipcMain.handle('companion:new-pin', () => companion.newPin());
ipcMain.handle('companion:forget', (_e, id) => companion.forget(id));

// F1 25 telemetry: finished sessions wait here until the window has logged them (so none is lost while it loads)
// (kept on disk too, so a result that came in just before Pitwall was closed is logged when it opens again)
const pendingFile = () => path.join(dataDir(), 'pending-results.json');
let telemetry = null; let pendingResults = [];
const savePending = () => { try { if (pendingResults.length) writeJsonAtomic(pendingFile(), pendingResults); else fs.unlinkSync(pendingFile()); } catch { /* nothing to remove */ } };
const replays = createReplays(dataDir); // every race driven with telemetry on, recorded for Race Replay
let liveRace = null, liveAt = 0; // the race being driven: its last full ERS profile and your battery now, for a window that (re)loads mid-race (liveAt: when the game last sent it)
function setupTelemetry() {
  pendingResults = readJson(pendingFile(), []) || [];
  const stashFile = () => path.join(dataDir(), 'telemetry-session.json');
  telemetry = createTelemetry({
    stash: { save: (o) => writeJsonAtomic(stashFile(), o), load: () => readJson(stashFile(), null), clear: () => { try { fs.unlinkSync(stashFile()); } catch { /* none */ } } },
    setLog: { save: (o) => writeJsonAtomic(path.join(dataDir(), 'tyre-set-laps.json'), o), load: () => readJson(path.join(dataDir(), 'tyre-set-laps.json'), null) }, // the laps on each tyre set, across the weekend
    onResult: (r) => { pendingResults = [...pendingResults.filter(x => x.key !== r.key), r].slice(-20); savePending(); toWindow('telemetry:result', r); },
    onStatus: (st) => toWindow('telemetry:status', st),
    onButtons: (mask) => toWindow('engineer:buttons', mask),
    onLive: ({ mot, ...m }) => { try { if (m.done || (m.sessionType >= 15 && m.sessionType <= 17)) replays.onLive({ ...m, mot }); } // (mot: where every car is, for the 3D replay, only ever recorded)
      catch { /* a recording problem never stops the live feed */ } liveAt = Date.now(); liveRace = m.done ? null : { ...(liveRace?.uid === m.uid ? liveRace : {}), ...m, pack: m.pack || (liveRace?.uid === m.uid ? liveRace.pack : null) }; toWindow('telemetry:live', m); try { companion?.live(m); } catch { /* a phone that's gone never stops the window's feed */ } },
  });
  telemetry.configure(readJson(telemetryFile(), { enabled: false, port: 20778 }));
}
ipcMain.handle('telemetry:status', () => telemetry.status());
ipcMain.handle('replay:list', () => replays.list());
ipcMain.handle('replay:load', (_e, key) => replays.load(key));
ipcMain.handle('replay:remove', (_e, key) => replays.remove(key));
ipcMain.handle('telemetry:configure', (_e, cfg) => { writeJsonAtomic(telemetryFile(), { enabled: !!cfg.enabled, port: +cfg.port || 20778 }); return telemetry.configure(cfg); });
ipcMain.handle('telemetry:pending', () => pendingResults);
ipcMain.handle('telemetry:live', () => liveRace);
ipcMain.handle('telemetry:traces', (_e, uid, idxs) => telemetry.traces(uid, idxs));
ipcMain.handle('telemetry:ack', (_e, key) => { pendingResults = pendingResults.filter(x => x.key !== key); savePending(); return true; });

app.whenReady().then(() => {
  setupCompanion();
  setupTelemetry();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('before-quit', () => {
  // a race saved and quit just before is kept as it stands, so it carries on from that moment when it's resumed
  try { telemetry?.flush(); } catch { /* kept as last saved */ } try { replays.flush(); } catch { /* kept as last written */ }
  companion && companion.stop(); telemetry && telemetry.stop(); try { engineer.stop(); globalShortcut.unregisterAll(); } catch { }
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
