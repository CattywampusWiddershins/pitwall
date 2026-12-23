const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (state, baseRev) => ipcRenderer.invoke('data:save', { state, baseRev }),
  location: () => ipcRenderer.invoke('data:location'),
  exportData: (state) => ipcRenderer.invoke('data:export', state),
  importData: () => ipcRenderer.invoke('data:import'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  ai: (req) => ipcRenderer.invoke('ai:generate', req),
  saveImage: (dataUrl, name) => ipcRenderer.invoke('image:save', { dataUrl, name }),
  // the real season's results (the Jolpica F1 API, fetched by the main process)
  real: { get: (path) => ipcRenderer.invoke('real:get', path), race: (year, round, date) => ipcRenderer.invoke('real:race', year, round, date) },
  // new versions, from the GitHub releases
  updates: {
    check: () => ipcRenderer.invoke('update:check'),
    open: (url) => ipcRenderer.invoke('update:open', url),
    download: () => ipcRenderer.invoke('update:download'),
    apply: () => ipcRenderer.invoke('update:apply'),
    onProgress: (cb) => ipcRenderer.on('update:progress', (_e, p) => cb(p)),
  },
  // edits made on a paired phone or tablet
  onRemote: (cb) => ipcRenderer.on('data:remote', (_e, msg) => cb(msg)),
  // F1 25 telemetry (desktop only)
  telemetry: {
    status: () => ipcRenderer.invoke('telemetry:status'),
    configure: (cfg) => ipcRenderer.invoke('telemetry:configure', cfg),
    pending: () => ipcRenderer.invoke('telemetry:pending'),
    ack: (key) => ipcRenderer.invoke('telemetry:ack', key),
    onStatus: (cb) => ipcRenderer.on('telemetry:status', (_e, st) => cb(st)),
    onResult: (cb) => ipcRenderer.on('telemetry:result', (_e, r) => cb(r)),
    live: () => ipcRenderer.invoke('telemetry:live'),
    traces: (uid, idxs) => ipcRenderer.invoke('telemetry:traces', uid, idxs),
    onLive: (cb) => ipcRenderer.on('telemetry:live', (_e, m) => cb(m)),
  },
  // backups kept on this PC
  backups: {
    list: () => ipcRenderer.invoke('backup:list'),
    now: (kind) => ipcRenderer.invoke('backup:now', kind),
    read: (file) => ipcRenderer.invoke('backup:read', file),
    folder: () => ipcRenderer.invoke('backup:folder'),
  },
  // recorded races (Race Replay)
  replays: {
    list: () => ipcRenderer.invoke('replay:list'),
    load: (key) => ipcRenderer.invoke('replay:load', key),
    remove: (key) => ipcRenderer.invoke('replay:remove', key),
  },
  // dev mode (features being tried out) and the race engineer in it
  dev: () => ipcRenderer.invoke('app:dev'),
  // the interface's size (Settings → Look): 0.8 to 1.6, or null to read it
  uiZoom: (z) => ipcRenderer.invoke('ui:zoom', z ?? null),
  setAppIcon: (png) => ipcRenderer.invoke('app:icon', png ?? null),
  // a team's car number as the game draws it (a PNG data URL), or null
  carNumber: (team, n, year) => ipcRenderer.invoke('game:car-number', team, n, year),
  // the 3D replay (read from F1 25 on this PC)
  replay3d: {
    ready: () => ipcRenderer.invoke('r3d:ready'), // is F1 25 on this PC?
    track: (id, name, full) => ipcRenderer.invoke('r3d:track', id, name, full),
    engine: (name) => ipcRenderer.invoke('r3d:engine', name), // an engine's recordings (dev mode)
    car: (team, year) => ipcRenderer.invoke('r3d:car', team, year),
    classic: () => ipcRenderer.invoke('r3d:classic'), // older seasons' cars from add-ons
    number: (team, n, year) => ipcRenderer.invoke('r3d:number', team, n, year),
    helmet: (who, team, year, kit) => ipcRenderer.invoke('r3d:helmet', who, team, year, kit), // (kit: an older season's helmet from an add-on, by name)
    crew: (year) => ipcRenderer.invoke('r3d:crew', year), // the pit crews: their model, a team's kit, a part of a stop
    crewKit: (year, team) => ipcRenderer.invoke('r3d:crew-kit', year, team),
    crewClip: (year, name) => ipcRenderer.invoke('r3d:crew-clip', year, name),
    parcScene: (nn) => ipcRenderer.invoke('r3d:parc-scene', nn), // parc ferme: the game's scene, its people and railings, and a team's kit
    parcKit: (year, team) => ipcRenderer.invoke('r3d:parc-kit', year, team),
    safetyCar: () => ipcRenderer.invoke('r3d:safety-car'), // the safety car
    driver: () => ipcRenderer.invoke('r3d:driver'), // the drivers in the cars: their body, a team's suit, their moves
    driverKit: (suit) => ipcRenderer.invoke('r3d:driver-kit', suit),
    driverClips: (year, team) => ipcRenderer.invoke('r3d:driver-clips', year, team),
  },
  // the drivers' pictures from the game (27b-drivers.js)
  drivers: {
    options: () => ipcRenderer.invoke('drivers:options'),
    model: (spec) => ipcRenderer.invoke('drivers:model', spec),
    picture: (key) => ipcRenderer.invoke('drivers:picture', key),
    face: (which) => ipcRenderer.invoke('drivers:face', which),
    faceSet: (patch, which) => ipcRenderer.invoke('drivers:face-set', patch, which),
    maker: {
      state: () => ipcRenderer.invoke('face:state'),
      begin: () => ipcRenderer.invoke('face:begin'),
      frame: (name, bytes) => ipcRenderer.invoke('face:frame', name, bytes),
      points: (v) => ipcRenderer.invoke('face:points', v),
      model: () => ipcRenderer.invoke('face:model'),
      modelPic: (file) => ipcRenderer.invoke('face:model-pic', file),
      modelPoints: (found) => ipcRenderer.invoke('face:model-points', found),
      make: (o) => ipcRenderer.invoke('face:make', o),
      keep: () => ipcRenderer.invoke('face:keep'),
      drop: () => ipcRenderer.invoke('face:drop'),
      stop: () => ipcRenderer.invoke('face:stop'),
      onProgress: (cb) => ipcRenderer.on('face:progress', (_e, p) => cb(p)),
    },
    faceRemove: () => ipcRenderer.invoke('drivers:face-remove'),
    keep: (key, bytes) => ipcRenderer.invoke('drivers:keep', key, bytes),
    tidy: (ends) => ipcRenderer.invoke('drivers:tidy', ends),
  },
  seasonLogos: (year) => ipcRenderer.invoke('swofty:logos', year), // older seasons' own team badges, from add-ons: { slot: { w, h, data (BC7) } }
  // the editor
  editor: {
    load: () => ipcRenderer.invoke('editor:load'),
    pickGame: () => ipcRenderer.invoke('editor:pick-game'),
    exportMod: (rgba, name, kind, res, wing) => ipcRenderer.invoke('editor:export', rgba, name, kind, res, wing),
    setTarget: (id) => ipcRenderer.invoke('editor:target', id),
    carLoad: (year) => ipcRenderer.invoke('editor:car-load', year),
    carModel: (year) => ipcRenderer.invoke('editor:car-model', year),
    teamCar: (team, year) => ipcRenderer.invoke('editor:team-car', team, year),
    teamCars: () => ipcRenderer.invoke('editor:team-cars'),
    carExport: (rgba, name, year) => ipcRenderer.invoke('editor:car-export', rgba, name, year),
    show: (dir) => ipcRenderer.invoke('editor:show', dir),
    savePng: (bytes, name) => ipcRenderer.invoke('editor:save-png', bytes, name),
    list: () => ipcRenderer.invoke('editor:list'),
    save: (d) => ipcRenderer.invoke('editor:save', d),
    open: (id) => ipcRenderer.invoke('editor:open', id),
    remove: (id) => ipcRenderer.invoke('editor:remove', id),
    exportDesign: (id, name) => ipcRenderer.invoke('editor:export-design', id, name),
    importDesign: () => ipcRenderer.invoke('editor:import-design'),
  },
  engineer: {
    status: () => ipcRenderer.invoke('engineer:status'),
    install: (kind, id) => ipcRenderer.invoke('engineer:install', kind, id),
    remove: (kind, id) => ipcRenderer.invoke('engineer:remove', kind, id),
    speak: (text, voice, opts) => ipcRenderer.invoke('engineer:speak', text, voice, opts),
    say: (text, voice, opts) => ipcRenderer.invoke('engineer:say', text, voice, opts),
    hear: (bytes, prompt, mode) => ipcRenderer.invoke('engineer:hear', bytes, prompt, mode),
    warm: (mode) => ipcRenderer.invoke('engineer:warm', mode),
    record: (x) => ipcRenderer.invoke('engineer:record', x),
    setKey: (acc) => ipcRenderer.invoke('engineer:key', acc),
    onButtons: (cb) => ipcRenderer.on('engineer:buttons', (_e, m) => cb(m)),
    onKey: (cb) => ipcRenderer.on('engineer:key', () => cb()),
    // the radio overlay over the game
    overlay: {
      set: (on) => ipcRenderer.invoke('overlay:set', on),
      edit: (on) => ipcRenderer.invoke('overlay:edit', on),
      reset: () => ipcRenderer.invoke('overlay:reset'),
      show: (payload) => ipcRenderer.send('overlay:show', payload),
      style: (st) => ipcRenderer.send('overlay:style', st),
      onEdited: (cb) => ipcRenderer.on('overlay:edited', () => cb()),
    },
  },
  // a video a phone or tablet asked this computer to make: the job, a stop, and the progress and file handed back
  phoneRender: {
    onJob: (cb) => ipcRenderer.on('phone:render', (_e, job) => cb(job)),
    onStop: (cb) => ipcRenderer.on('phone:render-stop', (_e, id) => cb(id)),
    progress: (id, patch) => ipcRenderer.invoke('phone:render-progress', id, patch),
    write: (id, at, bytes) => ipcRenderer.invoke('phone:render-write', id, at, bytes),
  },
  companion: {
    status: () => ipcRenderer.invoke('companion:status'),
    enable: (on) => ipcRenderer.invoke('companion:enable', on),
    newPin: () => ipcRenderer.invoke('companion:new-pin'),
    forget: (id) => ipcRenderer.invoke('companion:forget', id),
    onStatus: (cb) => ipcRenderer.on('companion:status', (_e, st) => cb(st)),
  },
});
