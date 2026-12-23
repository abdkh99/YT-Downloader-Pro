import { app, BrowserWindow, clipboard, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { IPC, type Result } from '@shared/ipc'
import { absPathSchema, engineNameSchema, fileNameSchema, idSchema, settingsPatchSchema, startDownloadSchema, urlSchema } from '@shared/schemas'
import type { Download, Places } from '@shared/types'
import { getSettings, updateSettings } from '../database/settings'
import type { DownloadManager } from '../downloads/manager'
import { inspectUrl } from '../downloads/ytdlp'
import { listDirectory, makeFolder, openPath, renamePath, reveal, trashPath } from '../files/files'
import { getEngines } from '../system/engines'
import { logsDir } from '../system/log'
import { buildDiagnostics } from '../system/diagnostics'
import { mkdirSync } from 'node:fs'
import { checkEngineUpdates, updateEngine } from '../system/updater'
import { checkAppUpdate, downloadAppUpdate, initAppUpdater, installAppUpdate } from '../system/appUpdater'

const isDev = !app.isPackaged

/** Only our own renderer may call into main. */
function trusted(e: IpcMainInvokeEvent): boolean {
  const url = e.senderFrame?.url ?? ''
  if (url.startsWith('file://')) return true
  const dev = process.env['ELECTRON_RENDERER_URL']
  return isDev && !!dev && url.startsWith(dev)
}

function handle(channel: string, fn: (e: IpcMainInvokeEvent, ...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, async (e, ...args): Promise<Result<unknown>> => {
    if (!trusted(e)) return { ok: false, error: 'Untrusted sender' }
    try {
      return { ok: true, data: await fn(e, ...args) }
    } catch (err) {
      if (err instanceof z.ZodError) return { ok: false, error: 'Invalid request: ' + err.issues[0]?.message }
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}

export function registerIpc(manager: DownloadManager): void {
  handle(IPC.mediaInspect, (_e, url) => inspectUrl(urlSchema.parse(url)))

  handle(IPC.dlList, () => manager.list())
  handle(IPC.dlStart, (_e, req) => manager.add(startDownloadSchema.parse(req)))
  handle(IPC.dlPause, (_e, id) => manager.pause(idSchema.parse(id)))
  handle(IPC.dlResume, (_e, id) => manager.resume(idSchema.parse(id)))
  handle(IPC.dlCancel, (_e, id) => manager.cancel(idSchema.parse(id)))
  handle(IPC.dlRemove, (_e, id) => manager.remove(idSchema.parse(id)))

  handle(IPC.filesList, (_e, dir) => listDirectory(absPathSchema.parse(dir)))
  handle(IPC.filesOpen, (_e, p) => openPath(absPathSchema.parse(p)))
  handle(IPC.filesReveal, (_e, p) => reveal(absPathSchema.parse(p)))
  handle(IPC.filesRename, (_e, p, name) => renamePath(absPathSchema.parse(p), fileNameSchema.parse(name)))
  handle(IPC.filesTrash, (_e, p) => trashPath(absPathSchema.parse(p)))
  handle(IPC.filesMkdir, (_e, parent, name) => makeFolder(absPathSchema.parse(parent), fileNameSchema.parse(name)))

  handle(IPC.settingsGet, () => getSettings())
  handle(IPC.settingsSet, (_e, patch) => {
    const saved = updateSettings(settingsPatchSchema.parse(patch))
    manager.pump()
    return saved
  })

  handle(IPC.pickFolder, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'> }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })
  initAppUpdater((e) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.appEvent, e)
  })
  handle(IPC.appVersion, () => app.getVersion())
  handle(IPC.appCheck, () => checkAppUpdate())
  handle(IPC.appDownload, () => downloadAppUpdate())
  handle(IPC.appInstall, async () => {
    await manager.shutdown() // running downloads are saved as queued and continue after the update
    installAppUpdate()
  })
  handle(IPC.openLogs, async () => {
    mkdirSync(logsDir(), { recursive: true })
    await shell.openPath(logsDir())
  })
  handle(IPC.copyDiagnostics, async () => clipboard.writeText(await buildDiagnostics(getSettings())))
  handle(IPC.engines, () => getEngines())
  handle(IPC.enginesCheck, () => checkEngineUpdates(getSettings()))
  handle(IPC.enginesUpdate, (_e, name) => {
    if (manager.activeCount() > 0) throw new Error('Pause or finish the active downloads before updating an engine.')
    return updateEngine(engineNameSchema.parse(name), getSettings(), (p) => {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.enginesProgress, p)
    })
  })
  handle(IPC.places, (): Places => ({
    home: app.getPath('home'),
    downloads: app.getPath('downloads'),
    videos: app.getPath('videos'),
    music: app.getPath('music'),
    desktop: app.getPath('desktop'),
    documents: app.getPath('documents')
  }))

  // main -> renderer events
  manager.on('updated', (d: Download) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.dlUpdated, d)
  })
  manager.on('removed', (id: string) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.dlRemoved, id)
  })
}
