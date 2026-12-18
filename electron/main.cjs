// Daylo — processus principal Electron (Windows)
const { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut, nativeImage, shell, dialog, safeStorage, Notification, session, systemPreferences } = require('electron');
const stt = require('./stt.cjs');
const agents = require('./agents.cjs');
const path = require('path');
const fs = require('fs');

const isDev = !!process.env.VITE_DEV_SERVER_URL;
let win = null;
let tray = null;
let quitting = false;
let prefs = { closeToTray: true, launchAtLogin: false, hotkey: 'Alt+Space' };

const userDir = () => app.getPath('userData');
const prefsFile = () => path.join(userDir(), 'prefs.json');
const keyFile = () => path.join(userDir(), 'ai-key.bin');

function loadPrefs() {
  try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }; } catch {}
}
function savePrefs() {
  try { fs.mkdirSync(userDir(), { recursive: true }); fs.writeFileSync(prefsFile(), JSON.stringify(prefs, null, 2)); } catch {}
}

function iconPath() {
  const candidates = [
    path.join(__dirname, '..', 'dist', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(__dirname, '..', 'public', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#151517',
    title: 'Daylo',
    icon: iconPath(),
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'win32' ? { color: '#151517', symbolColor: '#e8e8ea', height: 44 } : undefined,
    trafficLightPosition: { x: 14, y: 15 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });

  if (isDev) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:') && !(isDev && url.startsWith(process.env.VITE_DEV_SERVER_URL))) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.on('close', (e) => {
    if (!quitting && prefs.closeToTray && tray) {
      e.preventDefault();
      win.hide();
    }
  });
}

function showWindow(action) {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (action) win.webContents.send('app:action', action);
}

function createTray() {
  const p = iconPath();
  if (!p) return;
  const img = nativeImage.createFromPath(p).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Daylo');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Ouvrir Daylo', click: () => showWindow() },
    { label: 'Ajout rapide…', click: () => showWindow('quick-add') },
    { label: "Aujourd'hui", click: () => showWindow('go-today') },
    { type: 'separator' },
    { label: 'Quitter', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', () => (win && win.isVisible() && win.isFocused() ? win.hide() : showWindow()));
}

function registerHotkey() {
  globalShortcut.unregisterAll();
  const tries = [prefs.hotkey, 'Control+Alt+Space', 'Control+Shift+Space'].filter(Boolean);
  for (const k of tries) {
    try {
      if (globalShortcut.register(k, () => showWindow('quick-add'))) { prefs.activeHotkey = k; return k; }
    } catch {}
  }
  return null;
}

// ---------- IPC ----------
ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, hotkey: prefs.activeHotkey, prefs }));
ipcMain.handle('app:setPrefs', (_e, next) => {
  prefs = { ...prefs, ...next };
  savePrefs();
  if ('launchAtLogin' in next) app.setLoginItemSettings({ openAtLogin: !!prefs.launchAtLogin });
  if ('hotkey' in next) registerHotkey();
  return { ...prefs };
});
ipcMain.handle('app:setTheme', (_e, dark, glass) => {
  if (win && process.platform === 'win32') {
    try { win.setTitleBarOverlay(glass ? { color: '#00000000', symbolColor: dark ? '#f2f2f7' : '#1d1d1f' } : dark ? { color: '#151517', symbolColor: '#e8e8ea' } : { color: '#ecebe8', symbolColor: '#2a2a2c' }); } catch {}
  }
});
ipcMain.handle('app:notify', (_e, { title, body }) => {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title, body, icon: iconPath() });
  n.on('click', () => showWindow());
  n.show();
  return true;
});

ipcMain.handle('data:export', async (_e, { json, name }) => {
  const r = await dialog.showSaveDialog(win, { title: 'Exporter mes données', defaultPath: name || 'daylo-sauvegarde.json', filters: [{ name: 'JSON', extensions: ['json'] }, { name: 'CSV', extensions: ['csv'] }, { name: 'Markdown', extensions: ['md'] }] });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, json, 'utf8');
  return r.filePath;
});
ipcMain.handle('data:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Importer', properties: ['openFile'], filters: [{ name: 'Sauvegarde Daylo', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
});

// Clé API stockée chiffrée (DPAPI sous Windows) dans le dossier utilisateur, jamais dans le rendu.
function readKey() {
  try {
    const buf = fs.readFileSync(keyFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
  } catch { return ''; }
}
ipcMain.handle('ai:setKey', (_e, key) => {
  fs.mkdirSync(userDir(), { recursive: true });
  if (!key) { try { fs.unlinkSync(keyFile()); } catch {} return false; }
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(key) : Buffer.from(key, 'utf8');
  fs.writeFileSync(keyFile(), data);
  return true;
});
ipcMain.handle('ai:hasKey', () => !!readKey());

ipcMain.handle('ai:send', async (_e, { model, system, messages, tools }) => {
  const apiKey = readKey();
  if (!apiKey) return { error: 'Aucune clé API Anthropic configurée (Réglages ▸ Assistant).' };
  const Anthropic = require('@anthropic-ai/sdk').default || require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });
  try {
    const response = await client.beta.messages.create({
      model: model || 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system,
      tools,
      messages,
    });
    return { response: JSON.parse(JSON.stringify(response)) };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return { error: 'Clé API invalide.' };
    if (err instanceof Anthropic.RateLimitError) return { error: 'Trop de requêtes, réessayez dans un instant.' };
    if (err instanceof Anthropic.APIError) return { error: `Erreur API ${err.status ?? ''} : ${err.message}` };
    return { error: String(err && err.message ? err.message : err) };
  }
});

// ---------- Agents IA installés (Claude, Codex, Antigravity, OpenCode) ----------
ipcMain.handle('ag:status', (_e, customs) => agents.status(customs || {}));
ipcMain.handle('ag:statusOne', (_e, id, custom) => agents.statusOne(id, custom));
ipcMain.handle('ag:action', (_e, id, kind, opts) => agents.action(id, kind, opts || {}));
ipcMain.handle('ag:ask', (_e, payload) => agents.ask(payload));

// ---------- Voix (reconnaissance locale) ----------
ipcMain.handle('stt:status', (_e, model) => stt.status(model || 'small'));
ipcMain.handle('stt:install', async (e, model) => {
  try { return { ok: true, status: await stt.install(model, (st) => { if (!e.sender.isDestroyed()) e.sender.send('stt:progress', st); }) }; }
  catch (err) { return { ok: false, error: String(err?.message || err) }; }
});
ipcMain.handle('stt:remove', (_e, model) => stt.remove(model));
ipcMain.handle('stt:warm', (_e, model) => { try { stt.warm(model); } catch {} return true; });
ipcMain.handle('stt:liveStart', (e) => stt.liveStart((text) => { if (!e.sender.isDestroyed()) e.sender.send('stt:live', text); }));
ipcMain.on('stt:liveChunk', (_e, samples) => stt.liveChunk(samples));
ipcMain.on('stt:liveStop', () => stt.liveStop());
ipcMain.handle('stt:transcribe', async (_e, { model, samples }) => {
  try { return { text: await stt.transcribe(model, samples instanceof Float32Array ? samples : new Float32Array(samples)) }; }
  catch (err) { return { error: String(err?.message || err) }; }
});
ipcMain.handle('stt:micAccess', async () => {
  if (process.platform === 'darwin') return systemPreferences.askForMediaAccess('microphone');
  return true;
});

// ---------- Cycle de vie ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.setAppUserModelId('app.daylo.desktop');
  app.whenReady().then(() => {
    loadPrefs();
    Menu.setApplicationMenu(null);
    // Micro autorisé pour la dictée vocale (uniquement pour notre propre page)
    const own = (wc) => !!wc && (wc.getURL().startsWith('file://') || (isDev && wc.getURL().startsWith(process.env.VITE_DEV_SERVER_URL)));
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(own(wc) && (perm !== 'media' || !(details?.mediaTypes || []).includes('video'))));
    session.defaultSession.setPermissionCheckHandler((wc) => own(wc));
    createWindow();
    createTray();
    registerHotkey();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); else showWindow(); });
}
