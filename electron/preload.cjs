const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronApp', {
  isElectron: true,
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('desktop:getInfo'),
  getSettings: () => ipcRenderer.invoke('desktop:getSettings'),
  setSettings: (partial) => ipcRenderer.invoke('desktop:setSettings', partial),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  onUpdateProgress: (cb) => subscribe('updater:progress', cb),
  onUpdateDownloaded: (cb) => subscribe('updater:downloaded', cb),
  onUpdateError: (cb) => subscribe('updater:error', cb),
});
