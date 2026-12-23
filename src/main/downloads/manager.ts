import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdirSync } from 'node:fs'
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import { app } from 'electron'
import { join } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import type { AppSettings, Download, DownloadStatus, FormatSelection, StartDownloadRequest } from '@shared/types'
import { RESUMABLE_STATUSES } from '@shared/types'
import { getDb } from '../database/db'
import { resolveBinary } from '../paths'
import { logError, logInfo } from '../system/log'
import { buildDownloadArgs, friendlyError, killTree, onLines, parseLine, spawnYtDlp, type YtEvent } from './ytdlp'

type Intent = 'pause' | 'cancel' | 'shutdown'
interface Running {
  child: ChildProcess
  intent?: Intent
  stderrTail: string[]
  /** Streams yt-dlp downloads for this job (video + audio = 2) and how many are finished. */
  streams: number
  done: number
  /** Resume/retry was clicked while the old process was still shutting down. */
  resumeAfter?: boolean
}

interface Row {
  id: string
  url: string
  title: string
  thumbnail: string | null
  uploader: string | null
  status: DownloadStatus
  selection_json: string
  selection_label: string
  output_dir: string
  output_path: string | null
  total_bytes: number | null
  downloaded_bytes: number
  speed: number
  eta: number | null
  progress: number
  error_message: string | null
  created_at: number
  updated_at: number
}

const fromRow = (r: Row): Download => ({
  id: r.id,
  url: r.url,
  title: r.title,
  thumbnail: r.thumbnail ?? undefined,
  uploader: r.uploader ?? undefined,
  status: r.status,
  selection: JSON.parse(r.selection_json) as FormatSelection,
  selectionLabel: r.selection_label,
  outputDir: r.output_dir,
  outputPath: r.output_path ?? undefined,
  totalBytes: r.total_bytes ?? undefined,
  downloadedBytes: r.downloaded_bytes,
  speed: r.speed,
  eta: r.eta ?? undefined,
  progress: r.progress,
  errorMessage: r.error_message ?? undefined,
  createdAt: r.created_at,
  updatedAt: r.updated_at
})

const toRow = (d: Download): Row => ({
  id: d.id,
  url: d.url,
  title: d.title,
  thumbnail: d.thumbnail ?? null,
  uploader: d.uploader ?? null,
  status: d.status,
  selection_json: JSON.stringify(d.selection),
  selection_label: d.selectionLabel,
  output_dir: d.outputDir,
  output_path: d.outputPath ?? null,
  total_bytes: d.totalBytes ?? null,
  downloaded_bytes: Math.round(d.downloadedBytes),
  speed: d.speed,
  eta: d.eta !== undefined ? Math.round(d.eta) : null,
  progress: d.progress,
  error_message: d.errorMessage ?? null,
  created_at: d.createdAt,
  updated_at: d.updatedAt
})

const UNFINISHED: DownloadStatus[] = ['queued', 'inspecting', 'downloading', 'processing', 'paused', 'interrupted']
const EMIT_EVERY_MS = 250
const PERSIST_EVERY_MS = 2000

/**
 * Owns the download lifecycle. The renderer only sends commands and receives events;
 * every state transition happens here and is persisted to SQLite.
 */
export class DownloadManager extends EventEmitter {
  private items = new Map<string, Download>()
  private running = new Map<string, Running>()
  private lastEmit = new Map<string, number>()
  private lastPersist = new Map<string, number>()
  private closing = false

  constructor(private readonly getSettings: () => AppSettings) {
    super()
  }

  init(): void {
    const rows = getDb().prepare('SELECT * FROM downloads').all() as Row[]
    for (const r of rows) this.items.set(r.id, fromRow(r))
    // Anything that was mid-flight when the app died simply continues (yt-dlp --continue).
    for (const d of this.items.values()) {
      if (d.status === 'downloading' || d.status === 'processing' || d.status === 'inspecting') {
        d.status = 'queued'
        d.speed = 0
        this.save(d)
      }
    }
    this.pump()
  }

  /** Number of yt-dlp processes currently running. */
  activeCount(): number {
    return this.running.size
  }

  list(): Download[] {
    return [...this.items.values()].sort((a, b) => b.createdAt - a.createdAt)
  }

  add(req: StartDownloadRequest): Download {
    const outputDir = req.outputDir ?? this.getSettings().downloadDir
    const sel = JSON.stringify(req.selection)
    for (const d of this.items.values()) {
      if (UNFINISHED.includes(d.status) && d.url === req.url && d.outputDir === outputDir && JSON.stringify(d.selection) === sel)
        throw new Error('This download is already in the list.')
    }
    mkdirSync(outputDir, { recursive: true })
    const now = Date.now()
    const d: Download = {
      id: randomUUID(),
      url: req.url,
      title: req.title || req.url,
      thumbnail: req.thumbnail,
      uploader: req.uploader,
      status: 'queued',
      selection: req.selection,
      selectionLabel: req.selectionLabel,
      outputDir,
      downloadedBytes: 0,
      speed: 0,
      progress: 0,
      createdAt: now,
      updatedAt: now
    }
    this.items.set(d.id, d)
    this.save(d)
    this.publish(d, true)
    this.pump()
    return d
  }

  pause(id: string): void {
    const d = this.must(id)
    const run = this.running.get(id)
    logInfo('download', `pause ${id.slice(0, 8)} (was ${d.status}, process ${run ? 'running' : 'none'})`)
    if (run) {
      run.intent = 'pause'
      d.speed = 0
      d.eta = undefined
      this.setStatus(d, 'paused') // instant feedback; the process may need a moment to die
      this.kill(d, run)
    } else if (d.status === 'queued') {
      this.setStatus(d, 'paused')
    }
  }

  /** Also used as "retry" for failed / cancelled items. */
  resume(id: string): void {
    const d = this.must(id)
    if (!RESUMABLE_STATUSES.includes(d.status)) return
    const run = this.running.get(id)
    logInfo('download', `resume ${id.slice(0, 8)} (was ${d.status}, old process ${run ? 'still exiting' : 'gone'})`)
    d.errorMessage = undefined
    if (run) run.resumeAfter = true // never start a second yt-dlp on the same .part file
    this.setStatus(d, 'queued')
    this.pump()
  }

  cancel(id: string): void {
    const d = this.must(id)
    const run = this.running.get(id)
    logInfo('download', `cancel ${id.slice(0, 8)} (was ${d.status})`)
    if (run) {
      run.intent = 'cancel'
      d.speed = 0
      d.eta = undefined
      this.setStatus(d, 'cancelled')
      this.kill(d, run)
    } else if (d.status !== 'completed' && d.status !== 'cancelled') {
      this.setStatus(d, 'cancelled')
    }
  }

  remove(id: string): void {
    this.must(id)
    if (this.running.has(id)) throw new Error('Pause or cancel the download before removing it.')
    getDb().prepare('DELETE FROM downloads WHERE id = ?').run(id)
    this.items.delete(id)
    this.emit('removed', id)
  }

  /** Windows shutdown/logoff: yt-dlp may die before we do; don't record that as a failure. */
  sessionEnding(): void {
    if (this.closing) return
    this.closing = true
    for (const run of this.running.values()) run.intent ||= 'shutdown'
    setTimeout(() => { this.closing = false; this.pump() }, 30000)
  }

  /** Called on app quit: stop children, persist as "queued" so they continue next launch. */
  async shutdown(): Promise<void> {
    this.closing = true
    for (const run of this.running.values()) {
      run.intent ||= 'shutdown'
      killTree(run.child)
    }
    const deadline = Date.now() + 4000
    while (this.running.size > 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50))
  }

  // ---------- internals ----------

  /** Kill the process tree; if Windows is slow to let go, escalate instead of getting stuck. */
  private kill(d: Download, run: Running): void {
    killTree(run.child)
    setTimeout(() => {
      if (this.running.get(d.id) !== run) return
      logInfo('download', `${d.id.slice(0, 8)}: process still alive after 5 s, force-killing`)
      try {
        run.child.kill('SIGKILL')
      } catch {
        /* already gone */
      }
    }, 5000)
    setTimeout(() => {
      if (this.running.get(d.id) !== run) return
      logError('download', `${d.id.slice(0, 8)}: process did not exit after 12 s, releasing it`)
      void this.finish(d, null)
    }, 12000)
  }

  private must(id: string): Download {
    const d = this.items.get(id)
    if (!d) throw new Error('Download not found.')
    return d
  }

  pump(): void {
    if (this.closing) return
    const max = this.getSettings().maxConcurrent
    const queued = [...this.items.values()].filter((d) => d.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)
    for (const d of queued) {
      if (this.running.size >= max) break
      if (!this.running.has(d.id)) this.start(d)
    }
  }

  private start(d: Download): void {
    const yt = resolveBinary('yt-dlp')
    const ff = resolveBinary('ffmpeg')
    if (!yt.path) return this.fail(d, 'yt-dlp not found. Run "npm run fetch-binaries" or install it with winget.')
    if (!ff.path) return this.fail(d, 'FFmpeg not found. Run "npm run fetch-binaries" or install it with winget.')

    const s = this.getSettings()
    d.errorMessage = undefined
    d.speed = 0
    d.outputPath = undefined // progress is kept: yt-dlp continues from the .part file
    this.setStatus(d, 'downloading')
    logInfo('download', `start ${d.id.slice(0, 8)} "${d.title.slice(0, 60)}" ${d.selectionLabel}`)

    const reportFile = join(app.getPath('temp'), `mediadock-${d.id}.txt`)
    void rm(reportFile, { force: true })
    const args = buildDownloadArgs({
      url: d.url,
      selection: d.selection,
      outputDir: d.outputDir,
      overwrite: s.overwrite && d.downloadedBytes === 0, // --force-overwrites implies --no-continue
      checkFormats: s.checkFormats,
      speedLimitKBps: s.speedLimitKBps,
      ffmpegPath: ff.path,
      denoPath: resolveBinary('deno').path,
      reportFile
    })
    const child = spawnYtDlp(yt.path, args)
    const run: Running = { child, stderrTail: [], streams: 1, done: 0 }
    this.running.set(d.id, run)

    onLines(child.stdout, (line) => {
      const ev = parseLine(line)
      if (ev) this.apply(d, ev, run)
    })
    onLines(child.stderr, (line) => {
      run.stderrTail.push(line)
      if (run.stderrTail.length > 30) run.stderrTail.shift()
    })
    child.on('error', (e) => void this.finish(d, null, e.message))
    child.on('close', (code) => void this.finish(d, code))
  }

  private apply(d: Download, ev: YtEvent, run: Running): void {
    if (run.intent) return // pausing/cancelling: ignore late output
    if (ev.type === 'streams') {
      run.streams = ev.count
    } else if (ev.type === 'progress') {
      if (d.status !== 'downloading') d.status = 'downloading'
      d.downloadedBytes = ev.downloaded
      d.totalBytes = ev.total ?? d.totalBytes
      d.speed = ev.speed ?? 0
      d.eta = ev.eta
      const frac = ev.finished ? 1 : ev.total && ev.total > 0 ? Math.min(1, ev.downloaded / ev.total) : 0
      // Never move backwards: size estimates of fragmented (HLS/DASH) streams fluctuate.
      d.progress = Math.max(d.progress, Math.min(99.9, ((Math.min(run.done, run.streams - 1) + frac) / run.streams) * 100))
      if (ev.finished) run.done += 1
      this.touch(d, ev.finished)
    } else if (ev.type === 'post') {
      if (ev.status === 'started' || ev.status === 'processing') {
        d.speed = 0
        d.eta = undefined
        this.setStatus(d, 'processing')
      }
    } else if (ev.type === 'file') {
      d.outputPath = ev.path
      this.touch(d, true)
    }
  }

  private async finish(d: Download, code: number | null, spawnError?: string): Promise<void> {
    const run = this.running.get(d.id)
    if (!run) return // already handled (error + close both fire)
    this.running.delete(d.id)
    d.speed = 0
    d.eta = undefined

    logInfo('download', `exit ${d.id.slice(0, 8)} code=${code} intent=${run.intent ?? 'none'}${spawnError ? ` error=${spawnError}` : ''}`)
    if (run.intent === 'pause') this.setStatus(d, run.resumeAfter ? 'queued' : 'paused')
    else if (run.intent === 'cancel') this.setStatus(d, run.resumeAfter ? 'queued' : 'cancelled')
    else if (run.intent === 'shutdown') this.setStatus(d, 'queued')
    else if (spawnError) this.fail(d, spawnError)
    else if (code === 0) {
      // Never trust the exit code alone: verify the final file really exists.
      const found = await this.locateOutput(d)
      if (found) d.outputPath = found
      const size = d.outputPath ? await stat(d.outputPath).then((s) => s.size).catch(() => 0) : 0
      if (size > 0 && d.outputPath) {
        d.progress = 100
        d.totalBytes = size
        d.downloadedBytes = size
        getDb()
          .prepare('INSERT OR REPLACE INTO library_items (id, download_id, path, title, size_bytes, added_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(randomUUID(), d.id, d.outputPath, d.title, size, Date.now())
        this.setStatus(d, 'completed')
      } else {
        this.fail(d, 'yt-dlp finished but the final file was not found. Check the save folder.')
      }
    } else if (code === null) {
      this.setStatus(d, 'interrupted')
    } else {
      logError('download', `${d.id.slice(0, 8)} yt-dlp stderr: ${run.stderrTail.slice(-6).join(' | ')}`)
      this.fail(d, friendlyError(run.stderrTail))
    }
    this.pump()
  }

  /**
   * Final file = path reported by yt-dlp (read from a UTF-8 file). If that path does not exist,
   * fall back to the newest file in the save folder that contains the video id in brackets.
   */
  private async locateOutput(d: Download): Promise<string | undefined> {
    const reportFile = join(app.getPath('temp'), `mediadock-${d.id}.txt`)
    let id = ''
    let reported = ''
    try {
      const lines = (await readFile(reportFile, 'utf8')).split(/\r?\n/).filter(Boolean)
      const last = lines[lines.length - 1] ?? ''
      const tab = last.indexOf('\t')
      id = tab >= 0 ? last.slice(0, tab) : ''
      reported = tab >= 0 ? last.slice(tab + 1) : last
    } catch {
      /* no report file */
    } finally {
      void rm(reportFile, { force: true })
    }
    if (reported && (await stat(reported).then((s) => s.size > 0).catch(() => false))) return reported
    if (!id) return undefined
    try {
      const names = (await readdir(d.outputDir)).filter((n) => n.includes(`[${id}]`) && !/\.(part|ytdl|temp)$/i.test(n))
      const withTime = await Promise.all(
        names.map(async (n) => ({ p: join(d.outputDir, n), t: await stat(join(d.outputDir, n)).then((s) => s.mtimeMs).catch(() => 0) }))
      )
      return withTime.sort((a, b) => b.t - a.t)[0]?.p
    } catch {
      return undefined
    }
  }

  private fail(d: Download, message: string): void {
    logError('download', `${d.id.slice(0, 8)} failed: ${message}`)
    d.errorMessage = message
    this.setStatus(d, 'failed')
  }

  private setStatus(d: Download, status: DownloadStatus): void {
    d.status = status
    this.save(d)
    this.publish(d, true)
  }

  /** High-frequency progress: throttled emit + occasional persist. */
  private touch(d: Download, force = false): void {
    const now = Date.now()
    if (force || now - (this.lastPersist.get(d.id) ?? 0) > PERSIST_EVERY_MS) {
      this.save(d)
      this.lastPersist.set(d.id, now)
    }
    this.publish(d, force)
  }

  private publish(d: Download, force: boolean): void {
    const now = Date.now()
    if (!force && now - (this.lastEmit.get(d.id) ?? 0) < EMIT_EVERY_MS) return
    this.lastEmit.set(d.id, now)
    this.emit('updated', { ...d })
  }

  private save(d: Download): void {
    d.updatedAt = Date.now()
    getDb()
      .prepare(
        `INSERT OR REPLACE INTO downloads
        (id, url, title, thumbnail, uploader, status, selection_json, selection_label, output_dir, output_path,
         total_bytes, downloaded_bytes, speed, eta, progress, error_message, created_at, updated_at)
        VALUES (@id, @url, @title, @thumbnail, @uploader, @status, @selection_json, @selection_label, @output_dir, @output_path,
         @total_bytes, @downloaded_bytes, @speed, @eta, @progress, @error_message, @created_at, @updated_at)`
      )
      .run(toRow(d))
  }
}
