const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('daylo', {
  isDesktop: true,
  platform: process.platform,
  info: () => ipcRenderer.invoke('app:info'),
  setPrefs: (p) => ipcRenderer.invoke('app:setPrefs', p),
  setTheme: (dark, glass) => ipcRenderer.invoke('app:setTheme', dark, glass),
  notify: (title, body) => ipcRenderer.invoke('app:notify', { title, body }),
  exportData: (json, name) => ipcRenderer.invoke('data:export', { json, name }),
  importData: () => ipcRenderer.invoke('data:import'),
  ai: {
    setKey: (k) => ipcRenderer.invoke('ai:setKey', k),
    hasKey: () => ipcRenderer.invoke('ai:hasKey'),
    send: (payload) => ipcRenderer.invoke('ai:send', payload),
  },
  agents: {
    status: (customs) => ipcRenderer.invoke('ag:status', customs),
    statusOne: (id, custom) => ipcRenderer.invoke('ag:statusOne', id, custom),
    action: (id, kind, opts) => ipcRenderer.invoke('ag:action', id, kind, opts),
    ask: (payload) => ipcRenderer.invoke('ag:ask', payload),
  },
  stt: {
    status: (model) => ipcRenderer.invoke('stt:status', model),
    install: (model) => ipcRenderer.invoke('stt:install', model),
    remove: (model) => ipcRenderer.invoke('stt:remove', model),
    transcribe: (model, samples) => ipcRenderer.invoke('stt:transcribe', { model, samples }),
    micAccess: () => ipcRenderer.invoke('stt:micAccess'),
    warm: (model) => ipcRenderer.invoke('stt:warm', model),
    liveStart: () => ipcRenderer.invoke('stt:liveStart'),
    liveChunk: (samples) => ipcRenderer.send('stt:liveChunk', samples),
    liveStop: () => ipcRenderer.send('stt:liveStop'),
    onLive: (cb) => { const h = (_e, t) => cb(t); ipcRenderer.on('stt:live', h); return () => ipcRenderer.removeListener('stt:live', h); },
    onProgress: (cb) => {
      const h = (_e, st) => cb(st);
      ipcRenderer.on('stt:progress', h);
      return () => ipcRenderer.removeListener('stt:progress', h);
    },
  },
  onAction: (cb) => {
    const h = (_e, a) => cb(a);
    ipcRenderer.on('app:action', h);
    return () => ipcRenderer.removeListener('app:action', h);
  },
});
