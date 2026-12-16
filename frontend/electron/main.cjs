const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron')
const path = require('path')
const { autoUpdater } = require('electron-updater')

let mainWindow = null
let downloadedUpdateReady = false

function sendUpdateEvent(type, data = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cakue:update-event', { type, ...data })
  }
}

function setupAutoUpdater() {
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    sendUpdateEvent('checking')
  })

  autoUpdater.on('update-available', (info) => {
    sendUpdateEvent('available', {
      version: info?.version,
      releaseNotes: typeof info?.releaseNotes === 'string' ? info.releaseNotes : 'Pembaruan patch CAKUE tersedia dan sedang diunduh otomatis.'
    })
  })

  autoUpdater.on('update-not-available', (info) => {
    sendUpdateEvent('not-available', { version: info?.version || app.getVersion() })
  })

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateEvent('progress', {
      percent: Math.round(progress?.percent || 0),
      bytesPerSecond: progress?.bytesPerSecond || 0
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    downloadedUpdateReady = true
    sendUpdateEvent('downloaded', {
      version: info?.version,
      releaseNotes: typeof info?.releaseNotes === 'string' ? info.releaseNotes : 'Update siap dipasang otomatis.'
    })
  })

  autoUpdater.on('error', (err) => {
    sendUpdateEvent('error', { message: err?.message || 'Gagal memeriksa pembaruan desktop' })
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    title: `CAKUE v${app.getVersion()} - Catatan Keuangan & Usaha`,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  })

  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))

  mainWindow.webContents.on('did-finish-load', () => {
    if (app.isPackaged) {
      autoUpdater.checkForUpdates().catch(() => {})
    }
  })
}

ipcMain.handle('cakue:get-version', () => app.getVersion())

ipcMain.handle('cakue:check-updates', async () => {
  if (!app.isPackaged) {
    return { ok: true, packaged: false, version: app.getVersion() }
  }
  try {
    const res = await autoUpdater.checkForUpdates()
    return { ok: true, packaged: true, version: res?.updateInfo?.version || app.getVersion() }
  } catch (err) {
    return { ok: false, message: err.message }
  }
})

ipcMain.handle('cakue:install-update', async () => {
  if (!app.isPackaged) {
    return { ok: false, message: 'Mode pengembangan lokal' }
  }
  if (downloadedUpdateReady) {
    setImmediate(() => autoUpdater.quitAndInstall(false, true))
    return { ok: true, installing: true }
  }
  try {
    await autoUpdater.downloadUpdate()
    return { ok: true, downloading: true }
  } catch (err) {
    return { ok: false, message: err.message }
  }
})

app.whenReady().then(() => {
  setupAutoUpdater()
  createWindow()

  globalShortcut.register('CommandOrControl+Shift+U', () => {
    if (downloadedUpdateReady && app.isPackaged) {
      autoUpdater.quitAndInstall(false, true)
    } else {
      sendUpdateEvent('shortcut-triggered')
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
