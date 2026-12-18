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
  cc: {
    status: (custom) => ipcRenderer.invoke('cc:status', custom),
    login: (custom) => ipcRenderer.invoke('cc:login', custom),
    install: () => ipcRenderer.invoke('cc:install'),
    ask: (payload) => ipcRenderer.invoke('cc:ask', payload),
  },
  stt: {
    status: (model) => ipcRenderer.invoke('stt:status', model),
    install: (model) => ipcRenderer.invoke('stt:install', model),
    remove: (model) => ipcRenderer.invoke('stt:remove', model),
    transcribe: (model, samples) => ipcRenderer.invoke('stt:transcribe', { model, samples }),
    micAccess: () => ipcRenderer.invoke('stt:micAccess'),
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
