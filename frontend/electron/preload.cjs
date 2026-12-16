const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('cakueDesktop', {
  isElectron: true,
  getVersion: () => ipcRenderer.invoke('cakue:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('cakue:check-updates'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('cakue:install-update'),
  onUpdateEvent: (callback) => {
    const handler = (_event, payload) => callback(payload)
    ipcRenderer.on('cakue:update-event', handler)
    return () => ipcRenderer.removeListener('cakue:update-event', handler)
  }
})
