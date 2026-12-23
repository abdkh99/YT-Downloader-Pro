export type DownloadStatus =
  | 'queued'
  | 'inspecting'
  | 'downloading'
  | 'processing'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted'

export const ACTIVE_STATUSES: DownloadStatus[] = ['queued', 'inspecting', 'downloading', 'processing']
export const RESUMABLE_STATUSES: DownloadStatus[] = ['paused', 'interrupted', 'failed', 'cancelled']

/** How the user wants the format chosen. The selector string itself is built in the main process. */
export type FormatSelection =
  | { type: 'auto' }
  | { type: 'height'; height: number }
  | { type: 'audio'; codec: 'best' | 'm4a' | 'mp3' }
  | { type: 'custom'; formatId: string }

export interface Download {
  id: string
  url: string
  title: string
  thumbnail?: string
  uploader?: string
  status: DownloadStatus
  selection: FormatSelection
  selectionLabel: string
  outputDir: string
  outputPath?: string
  totalBytes?: number
  downloadedBytes: number
  speed: number
  eta?: number
  progress: number
  errorMessage?: string
  createdAt: number
  updatedAt: number
}

export interface RawFormat {
  formatId: string
  ext: string
  kind: 'video' | 'audio' | 'muxed'
  height?: number
  fps?: number
  vcodec?: string
  acodec?: string
  filesize?: number
  tbr?: number
  note?: string
  protocol?: string
}

export interface MediaInfo {
  url: string
  id: string
  title: string
  thumbnail?: string
  uploader?: string
  duration?: number
  /** Distinct video heights actually offered by the source, highest first. */
  heights: number[]
  formats: RawFormat[]
}

export interface StartDownloadRequest {
  url: string
  title: string
  thumbnail?: string
  uploader?: string
  selection: FormatSelection
  selectionLabel: string
  outputDir?: string
}

export type EngineChannel = 'stable' | 'latest'

export interface AppSettings {
  downloadDir: string
  maxConcurrent: number
  speedLimitKBps: number
  theme: 'system' | 'dark' | 'light'
  checkFormats: boolean
  overwrite: boolean
  /** stable = official release, latest = newest build (yt-dlp nightly / FFmpeg master). */
  ytdlpChannel: EngineChannel
  ffmpegChannel: EngineChannel
}

export interface FileEntry {
  name: string
  path: string
  isDir: boolean
  size: number
  mtimeMs: number
  ext: string
}

export interface EngineInfo {
  name: 'yt-dlp' | 'ffmpeg' | 'deno'
  path: string | null
  source: 'user' | 'bundled' | 'system' | 'missing'
  version: string | null
}

export interface Places {
  home: string
  downloads: string
  videos: string
  music: string
  desktop: string
  documents: string
}

export interface EngineUpdateInfo {
  name: 'yt-dlp' | 'ffmpeg'
  channel: EngineChannel
  installed: string | null
  latest: string | null
  updateAvailable: boolean
  error?: string
}

export interface EngineProgress {
  name: 'yt-dlp' | 'ffmpeg'
  stage: 'downloading' | 'verifying' | 'installing'
  percent: number
}

export interface AppUpdateInfo {
  current: string
  available: boolean
  version?: string
  error?: string
}

export interface AppUpdateEvent {
  state: 'downloading' | 'ready' | 'error'
  percent?: number
  version?: string
  error?: string
}
