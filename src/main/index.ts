import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { closeDb, openDb } from './database/db'
import { getSettings } from './database/settings'
import { DownloadManager } from './downloads/manager'
import { registerIpc } from './ipc/register'

let manager: DownloadManager | null = null
let quitting = false

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f111d',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  win.once('ready-to-show', () => win.show())
  for (const ev of ['query-session-end', 'session-end']) win.on(ev as 'session-end', () => manager?.sessionEnding())

  // Links open in the default browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) void win.loadURL(devUrl)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0]
    if (w) {
      if (w.isMinimized()) w.restore()
      w.focus()
    }
  })

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.personal.mediadock')
    openDb()
    manager = new DownloadManager(getSettings)
    registerIpc(manager)
    manager.init()
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('before-quit', (e) => {
    if (quitting || !manager) return
    e.preventDefault()
    quitting = true
    void manager.shutdown().finally(() => {
      closeDb()
      app.quit()
    })
  })

  app.on('window-all-closed', () => app.quit())
}
