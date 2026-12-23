import { spawn, type ChildProcess } from 'node:child_process'
import type { Readable } from 'node:stream'
import type { FormatSelection, MediaInfo, RawFormat } from '@shared/types'
import { resolveBinary } from '../paths'

const ENV = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }

/** Ported 1:1 from the original BAT script: H.264 MP4 + M4A first, anything else as fallback. */
export const AUTO_SELECTOR = 'bv[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b'

export function buildSelectorArgs(sel: FormatSelection): string[] {
  const merge = ['--merge-output-format', 'mp4/mkv']
  switch (sel.type) {
    case 'auto':
      return ['--format', AUTO_SELECTOR, '--format-sort', 'res,proto', ...merge]
    case 'height': {
      const h = sel.height
      return [
        '--format',
        `bv[height=${h}][ext=mp4][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=${h}]+ba/b[height<=${h}]`,
        '--format-sort', 'res,proto',
        ...merge
      ]
    }
    case 'audio':
      if (sel.codec === 'mp3')
        return ['--format', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0']
      if (sel.codec === 'm4a')
        return ['--format', 'ba[ext=m4a]/ba/b', '-x', '--audio-format', 'm4a']
      return ['--format', 'ba/b', '-x']
    case 'custom':
      return ['--format', sel.formatId, ...merge]
  }
}

export interface DownloadArgsOptions {
  url: string
  selection: FormatSelection
  outputDir: string
  overwrite: boolean
  checkFormats: boolean
  speedLimitKBps: number
  ffmpegPath: string | null
  denoPath: string | null
  /** yt-dlp writes "<id>\t<final path>" here (always UTF-8, unlike stdout). */
  reportFile: string
}

export function buildDownloadArgs(o: DownloadArgsOptions): string[] {
  return [
    '--ignore-config',
    '--no-playlist',
    '--windows-filenames',
    ...(o.checkFormats ? ['--check-formats'] : []),
    ...buildSelectorArgs(o.selection),
    '--retries', '10',
    '--fragment-retries', '10',
    '--file-access-retries', '3',
    '--retry-sleep', 'exp=1:30', '--retry-sleep', 'fragment:exp=1:30',
    '--continue',
    o.overwrite ? '--force-overwrites' : '--no-overwrites',
    ...(o.speedLimitKBps > 0 ? ['--limit-rate', `${o.speedLimitKBps}K`] : []),
    ...(o.ffmpegPath ? ['--ffmpeg-location', o.ffmpegPath] : []),
    // YouTube needs an external JS runtime for full support (yt-dlp >= 2025.11.12).
    ...(o.denoPath ? ['--js-runtimes', `deno:${o.denoPath}`] : []),
    '--paths', o.outputDir,
    '--output', '%(title)s [%(id)s].%(ext)s',
    // Machine-readable output for the UI:
    '--quiet', '--no-simulate', '--newline', '--progress', '--no-color',
    '--progress-template',
    'download:@@DL@@%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s',
    '--progress-template',
    'postprocess:@@PP@@%(progress.postprocessor)s|%(progress.status)s',
    // "137+140" -> 2 streams (video + audio); lets the UI show one continuous progress bar.
    '--print', 'before_dl:@@FMT@@%(format_id)s',
    '--print-to-file', 'after_move:%(id)s\t%(filepath)s', o.reportFile,
    '--',
    o.url
  ]
}

// ---------- output parsing ----------

export type YtEvent =
  | { type: 'progress'; downloaded: number; total?: number; speed?: number; eta?: number; finished: boolean }
  | { type: 'streams'; count: number }
  | { type: 'post'; name: string; status: string }
  | { type: 'file'; path: string }

const num = (s: string | undefined): number | undefined => {
  if (!s || s === 'NA' || s === 'None') return undefined
  const v = Number(s)
  return Number.isFinite(v) ? v : undefined
}

export function parseLine(line: string): YtEvent | null {
  let i = line.indexOf('@@DL@@')
  if (i >= 0) {
    const [status, dl, total, est, speed, eta] = line.slice(i + 6).split('|')
    return {
      type: 'progress',
      finished: status === 'finished',
      downloaded: num(dl) ?? 0,
      total: num(total) ?? num(est),
      speed: num(speed),
      eta: num(eta)
    }
  }
  i = line.indexOf('@@FMT@@')
  if (i >= 0) return { type: 'streams', count: Math.max(1, line.slice(i + 7).trim().split('+').length) }
  i = line.indexOf('@@PP@@')
  if (i >= 0) {
    const [name, status] = line.slice(i + 6).split('|')
    return { type: 'post', name: name ?? '', status: status ?? '' }
  }
  i = line.indexOf('@@FILE@@')
  if (i >= 0) {
    const path = line.slice(i + 8).trim()
    return path ? { type: 'file', path } : null
  }
  return null
}

export function onLines(stream: Readable | null, cb: (line: string) => void): void {
  if (!stream) return
  let buf = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk: string) => {
    buf += chunk
    const parts = buf.split(/\r\n|\n|\r/)
    buf = parts.pop() ?? ''
    for (const p of parts) if (p) cb(p)
  })
  stream.on('end', () => {
    if (buf) cb(buf)
  })
}

const FRIENDLY: Array<[RegExp, string]> = [
  [/Requested format is not available/i, 'That quality or format is not available for this link. Pick another one.'],
  [/Sign in to confirm|not a bot/i, 'The site is asking for sign-in or a bot check. Update yt-dlp and try again later.'],
  [/Private video|members-only|Join this channel/i, 'This video is private or members-only.'],
  [/Video unavailable|This video is not available|has been removed/i, 'This video is unavailable.'],
  [/HTTP Error 403/i, 'The server refused the request (403). Update yt-dlp and retry.'],
  [/HTTP Error 429|Too Many Requests/i, 'Too many requests (429). Wait a few minutes and retry.'],
  [/ffmpeg|ffprobe/i, 'FFmpeg is missing or failed. Check Settings > Engines.'],
  [/Unsupported URL/i, 'This link is not supported.'],
  [/JavaScript runtime|js-runtime/i, 'No JavaScript runtime found (Deno). Run "npm run fetch-binaries".'],
  [/getaddrinfo|timed out|Connection|Network is unreachable|Unable to download/i, 'Network problem. Check your connection and resume.']
]

export function friendlyError(lines: string[]): string {
  const errors = lines.filter((l) => /^ERROR:/i.test(l))
  const text = (errors.length ? errors[errors.length - 1] : lines[lines.length - 1] ?? '').replace(/^ERROR:\s*/i, '')
  const joined = errors.join('\n') || text
  for (const [re, msg] of FRIENDLY) if (re.test(joined)) return msg
  return text ? text.slice(0, 300) : 'yt-dlp failed without an error message.'
}

export function killTree(child: ChildProcess): void {
  if (!child.pid) return
  const k = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
  k.on('error', () => child.kill())
}

export function spawnYtDlp(path: string, args: string[]): ChildProcess {
  return spawn(path, args, { windowsHide: true, env: ENV, stdio: ['ignore', 'pipe', 'pipe'] })
}

// ---------- inspect ----------

interface YtFormat {
  format_id?: string
  ext?: string
  vcodec?: string
  acodec?: string
  height?: number | null
  fps?: number | null
  filesize?: number | null
  filesize_approx?: number | null
  tbr?: number | null
  format_note?: string
  protocol?: string
}
interface YtInfo {
  id?: string
  title?: string
  thumbnail?: string
  uploader?: string
  channel?: string
  duration?: number
  formats?: YtFormat[]
}

const has = (c?: string): boolean => !!c && c !== 'none'

function toMediaInfo(url: string, j: YtInfo): MediaInfo {
  const formats: RawFormat[] = []
  for (const f of j.formats ?? []) {
    if (!f.format_id || (!has(f.vcodec) && !has(f.acodec))) continue // storyboards etc.
    formats.push({
      formatId: f.format_id,
      ext: f.ext ?? '',
      kind: has(f.vcodec) ? (has(f.acodec) ? 'muxed' : 'video') : 'audio',
      height: f.height ?? undefined,
      fps: f.fps ?? undefined,
      vcodec: has(f.vcodec) ? f.vcodec : undefined,
      acodec: has(f.acodec) ? f.acodec : undefined,
      filesize: f.filesize ?? f.filesize_approx ?? undefined,
      tbr: f.tbr ?? undefined,
      note: f.format_note,
      protocol: f.protocol
    })
  }
  const heights = [
    ...new Set(formats.filter((f) => f.kind !== 'audio' && f.height && f.height > 0).map((f) => f.height as number))
  ].sort((a, b) => b - a)
  return {
    url,
    id: j.id ?? '',
    title: j.title ?? url,
    thumbnail: j.thumbnail,
    uploader: j.uploader ?? j.channel,
    duration: j.duration,
    heights,
    formats
  }
}

export function inspectUrl(url: string): Promise<MediaInfo> {
  const yt = resolveBinary('yt-dlp')
  if (!yt.path) return Promise.reject(new Error('yt-dlp not found. Run "npm run fetch-binaries".'))
  const deno = resolveBinary('deno')
  const args = [
    '--ignore-config',
    '--no-playlist',
    '--no-warnings',
    '--dump-single-json',
    ...(deno.path ? ['--js-runtimes', `deno:${deno.path}`] : []),
    '--',
    url
  ]
  return new Promise((resolve, reject) => {
    const child = spawnYtDlp(yt.path as string, args)
    const out: Buffer[] = []
    const err: string[] = []
    const timer = setTimeout(() => {
      killTree(child)
      reject(new Error('Timed out while reading the link (60 s).'))
    }, 60_000)
    child.stdout?.on('data', (b: Buffer) => out.push(b))
    onLines(child.stderr, (l) => err.push(l))
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) return reject(new Error(friendlyError(err)))
      try {
        resolve(toMediaInfo(url, JSON.parse(Buffer.concat(out).toString('utf8')) as YtInfo))
      } catch {
        reject(new Error('Could not read the information returned for this link.'))
      }
    })
  })
}
