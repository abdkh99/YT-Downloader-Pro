import type {
  AppSettings,
  AppUpdateEvent,
  AppUpdateInfo,
  Download,
  EngineInfo,
  EngineProgress,
  EngineUpdateInfo,
  FileEntry,
  MediaInfo,
  Places,
  StartDownloadRequest
} from './types'

export const IPC = {
  mediaInspect: 'media:inspect',
  dlList: 'downloads:list',
  dlStart: 'downloads:start',
  dlPause: 'downloads:pause',
  dlResume: 'downloads:resume',
  dlCancel: 'downloads:cancel',
  dlRemove: 'downloads:remove',
  dlUpdated: 'downloads:updated',
  dlRemoved: 'downloads:removed',
  filesList: 'files:list',
  filesOpen: 'files:open',
  filesReveal: 'files:reveal',
  filesRename: 'files:rename',
  filesTrash: 'files:trash',
  filesMkdir: 'files:mkdir',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  pickFolder: 'system:pick-folder',
  engines: 'system:engines',
  enginesCheck: 'system:engines-check',
  enginesUpdate: 'system:engines-update',
  enginesProgress: 'system:engines-progress',
  openLogs: 'system:open-logs',
  copyDiagnostics: 'system:copy-diagnostics',
  appVersion: 'app:version',
  appCheck: 'app:update-check',
  appDownload: 'app:update-download',
  appInstall: 'app:update-install',
  appEvent: 'app:update-event',
  places: 'system:places'
} as const

export type Result<T> = { ok: true; data: T } | { ok: false; error: string }

/** The only surface the renderer can touch. Implemented in preload, handled in main/ipc. */
export interface MediaDockApi {
  media: {
    inspect(url: string): Promise<MediaInfo>
  }
  downloads: {
    list(): Promise<Download[]>
    start(req: StartDownloadRequest): Promise<Download>
    pause(id: string): Promise<void>
    resume(id: string): Promise<void>
    cancel(id: string): Promise<void>
    remove(id: string): Promise<void>
    onUpdated(cb: (d: Download) => void): () => void
    onRemoved(cb: (id: string) => void): () => void
  }
  files: {
    list(dir: string): Promise<FileEntry[]>
    open(path: string): Promise<void>
    reveal(path: string): Promise<void>
    rename(path: string, newName: string): Promise<string>
    trash(path: string): Promise<void>
    mkdir(parent: string, name: string): Promise<string>
  }
  updates: {
    version(): Promise<string>
    check(): Promise<AppUpdateInfo>
    download(): Promise<void>
    install(): Promise<void>
    onEvent(cb: (e: AppUpdateEvent) => void): () => void
  }
  settings: {
    get(): Promise<AppSettings>
    set(patch: Partial<AppSettings>): Promise<AppSettings>
  }
  system: {
    pickFolder(): Promise<string | null>
    engines(): Promise<EngineInfo[]>
    checkEngineUpdates(): Promise<EngineUpdateInfo[]>
    updateEngine(name: 'yt-dlp' | 'ffmpeg'): Promise<void>
    onEngineProgress(cb: (p: EngineProgress) => void): () => void
    openLogs(): Promise<void>
    copyDiagnostics(): Promise<void>
    places(): Promise<Places>
  }
}
