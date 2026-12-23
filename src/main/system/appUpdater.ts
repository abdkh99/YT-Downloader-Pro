import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { AppUpdateEvent, AppUpdateInfo } from '@shared/types'
import { logError, logInfo } from './log'

/** Updates are always user-triggered: check -> download -> restart. Nothing happens silently. */
export function initAppUpdater(send: (e: AppUpdateEvent) => void): void {
  autoUpdater.autoDownload = false
  autoUpdater.allowPrerelease = false // stable releases only
  autoUpdater.allowDowngrade = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: p.percent }))
  autoUpdater.on('update-downloaded', (i) => send({ state: 'ready', version: i.version }))
  autoUpdater.on('error', (e) => {
    logError('app-update', 'updater error', e)
    send({ state: 'error', error: e.message.split('\n')[0] })
  })
}

export async function checkAppUpdate(): Promise<AppUpdateInfo> {
  const current = app.getVersion()
  if (!app.isPackaged) return { current, available: false, error: 'Updates only work in the installed app, not in dev mode.' }
  try {
    const r = await autoUpdater.checkForUpdates()
    logInfo('app-update', `check: current ${current}, latest ${r?.updateInfo.version}, available ${r?.isUpdateAvailable}`)
    return { current, available: !!r?.isUpdateAvailable, version: r?.updateInfo.version }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    logError('app-update', 'check failed', e)
    // A repo with no release yet just means "nothing newer", not a problem.
    if (/No published versions/i.test(msg)) return { current, available: false }
    return { current, available: false, error: /404|ENOTFOUND|latest\.yml/i.test(msg) ? 'Update server not reachable or no release published yet.' : msg.split('\n')[0] }
  }
}

export async function downloadAppUpdate(): Promise<void> {
  await autoUpdater.downloadUpdate()
}

export function installAppUpdate(): void {
  autoUpdater.quitAndInstall(false, true)
}
