import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type MediaDockApi, type Result } from '../shared/ipc'
import type { AppUpdateEvent, Download, EngineProgress } from '../shared/types'

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const r = (await ipcRenderer.invoke(channel, ...args)) as Result<T>
  if (!r.ok) throw new Error(r.error)
  return r.data
}

function subscribe<T>(channel: string, cb: (v: T) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, v: T): void => cb(v)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: MediaDockApi = {
  media: { inspect: (url) => call(IPC.mediaInspect, url) },
  downloads: {
    list: () => call(IPC.dlList),
    start: (req) => call(IPC.dlStart, req),
    pause: (id) => call(IPC.dlPause, id),
    resume: (id) => call(IPC.dlResume, id),
    cancel: (id) => call(IPC.dlCancel, id),
    remove: (id) => call(IPC.dlRemove, id),
    onUpdated: (cb) => subscribe<Download>(IPC.dlUpdated, cb),
    onRemoved: (cb) => subscribe<string>(IPC.dlRemoved, cb)
  },
  files: {
    list: (dir) => call(IPC.filesList, dir),
    open: (p) => call(IPC.filesOpen, p),
    reveal: (p) => call(IPC.filesReveal, p),
    rename: (p, name) => call(IPC.filesRename, p, name),
    trash: (p) => call(IPC.filesTrash, p),
    mkdir: (parent, name) => call(IPC.filesMkdir, parent, name)
  },
  updates: {
    version: () => call(IPC.appVersion),
    check: () => call(IPC.appCheck),
    download: () => call(IPC.appDownload),
    install: () => call(IPC.appInstall),
    onEvent: (cb) => subscribe<AppUpdateEvent>(IPC.appEvent, cb)
  },
  settings: {
    get: () => call(IPC.settingsGet),
    set: (patch) => call(IPC.settingsSet, patch)
  },
  system: {
    pickFolder: () => call(IPC.pickFolder),
    engines: () => call(IPC.engines),
    checkEngineUpdates: () => call(IPC.enginesCheck),
    updateEngine: (name) => call(IPC.enginesUpdate, name),
    openLogs: () => call(IPC.openLogs),
    copyDiagnostics: () => call(IPC.copyDiagnostics),
    onEngineProgress: (cb) => subscribe<EngineProgress>(IPC.enginesProgress, cb),
    places: () => call(IPC.places)
  }
}

contextBridge.exposeInMainWorld('api', api)
