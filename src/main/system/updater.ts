import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { copyFile, mkdir, stat, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebStream } from 'node:stream/web'
import type { AppSettings, EngineChannel, EngineProgress, EngineUpdateInfo } from '@shared/types'
import { resolveBinary, userBinDir } from '../paths'
import { logError, logInfo } from './log'

type Name = 'yt-dlp' | 'ffmpeg'
interface GhAsset {
  name: string
  browser_download_url: string
  updated_at: string
  size?: number
  /** API URL of this exact asset (by id). Immune to the "latest" release being re-uploaded. */
  url?: string
  /** "sha256:<hex>" computed by GitHub itself. */
  digest?: string | null
}
interface GhRelease { tag_name: string; assets: GhAsset[] }
interface Latest {
  label: string
  asset: GhAsset
  checksums?: GhAsset
}

const HEADERS = { 'User-Agent': 'MediaDock', Accept: 'application/vnd.github+json' }
let busy = false

async function gh(url: string): Promise<GhRelease> {
  const r = await fetch(url, { headers: HEADERS })
  if (r.status === 403 || r.status === 429) throw new Error('GitHub is limiting requests from your network. Try again in a few minutes.')
  if (!r.ok) throw new Error(`GitHub returned ${r.status}. Try again in a few minutes.`)
  return (await r.json()) as GhRelease
}

/** "2026.11.30" < "2026.11.30.232845" < "2026.12.01" */
export function compareVersions(a: string, b: string): number {
  const pa = a.match(/\d+/g)?.map(Number) ?? []
  const pb = b.match(/\d+/g)?.map(Number) ?? []
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

// ---------- what is the newest build? ----------

export async function latestYtdlp(channel: EngineChannel): Promise<Latest> {
  const repo = channel === 'stable' ? 'yt-dlp/yt-dlp' : 'yt-dlp/yt-dlp-nightly-builds'
  const rel = await gh(`https://api.github.com/repos/${repo}/releases/latest`)
  const asset = rel.assets.find((a) => a.name === 'yt-dlp.exe')
  if (!asset) throw new Error('yt-dlp.exe was not found in the latest release.')
  return { label: rel.tag_name, asset, checksums: rel.assets.find((a) => a.name === 'SHA2-256SUMS') }
}

/** Highest numbered release-branch build (n9.1 > n8.1), GPL, non-shared. Pure, so it can be tested. */
export function pickStableFfmpeg(assets: GhAsset[]): { asset: GhAsset; version: string } | null {
  let best: { v: [number, number]; asset: GhAsset } | null = null
  for (const a of assets) {
    const m = a.name.match(/^ffmpeg-n(\d+)\.(\d+)-latest-win64-gpl-\d+\.\d+\.zip$/)
    if (!m) continue
    const v: [number, number] = [Number(m[1]), Number(m[2])]
    if (!best || v[0] > best.v[0] || (v[0] === best.v[0] && v[1] > best.v[1])) best = { v, asset: a }
  }
  return best ? { asset: best.asset, version: `${best.v[0]}.${best.v[1]}` } : null
}

/**
 * stable -> numbered release builds. Only the upstream BtbN repo publishes those
 * (yt-dlp's fork now ships master builds only).
 * latest -> master build from yt-dlp's fork (the one `npm run fetch-binaries` installs).
 */
export async function latestFfmpeg(channel: EngineChannel): Promise<Latest> {
  const repo = channel === 'stable' ? 'BtbN/FFmpeg-Builds' : 'yt-dlp/FFmpeg-Builds'
  const rel = await gh(`https://api.github.com/repos/${repo}/releases/tags/latest`)
  const checksums = rel.assets.find((a) => a.name === 'checksums.sha256')
  if (channel === 'latest') {
    const asset = rel.assets.find((a) => a.name === 'ffmpeg-master-latest-win64-gpl.zip')
    if (!asset) throw new Error('FFmpeg master build not found.')
    return { label: `master ${asset.updated_at.slice(0, 10)}`, asset, checksums }
  }
  const stable = pickStableFfmpeg(rel.assets)
  if (!stable) throw new Error('No stable FFmpeg release build found.')
  return { label: `${stable.version} (${stable.asset.updated_at.slice(0, 10)})`, asset: stable.asset, checksums }
}

// ---------- installed-engine bookkeeping ----------

interface Meta { ffmpeg?: { asset: string; updatedAt: string } }
const metaPath = (): string => join(userBinDir(), 'engines.json')
async function readMeta(): Promise<Meta> {
  try {
    return JSON.parse(await readFile(metaPath(), 'utf8')) as Meta
  } catch {
    return {}
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * Starts a program and returns its stdout. The timeout is generous because a freshly
 * downloaded PyInstaller exe is scanned by Windows Defender and unpacks itself on first run.
 */
export function run(path: string, args: string[], timeoutMs = 90_000): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile(path, args, { timeout: timeoutMs, windowsHide: true }, (e, out, stderr) => {
      if (!e) return resolve(out.trim())
      const code = (e as NodeJS.ErrnoException).code
      const why = e.killed ? `it did not answer within ${Math.round(timeoutMs / 1000)} s` : `${code ?? 'error'}: ${(stderr || e.message).toString().trim().split('\n')[0]}`
      reject(new Error(`The downloaded file could not be started (${why}). Antivirus or Windows security may be blocking it.`))
    })
  )
}

async function installedVersion(name: Name): Promise<string | null> {
  const p = resolveBinary(name).path
  if (!p) return null
  try {
    const out = await run(p, name === 'yt-dlp' ? ['--version'] : ['-version'])
    return name === 'yt-dlp' ? out : (out.split(/\r?\n/)[0]?.replace(/^ffmpeg version\s+/i, '').split(' ')[0] ?? null)
  } catch {
    return null
  }
}

// ---------- check ----------

export async function checkEngineUpdates(s: AppSettings): Promise<EngineUpdateInfo[]> {
  const meta = await readMeta()
  const one = async (name: Name, channel: EngineChannel): Promise<EngineUpdateInfo> => {
    const installed = await installedVersion(name)
    try {
      const latest = await (name === 'yt-dlp' ? latestYtdlp(channel) : latestFfmpeg(channel))
      const updateAvailable =
        name === 'yt-dlp'
          ? !installed || compareVersions(latest.label, installed) > 0
          : !meta.ffmpeg || meta.ffmpeg.asset !== latest.asset.name || meta.ffmpeg.updatedAt < latest.asset.updated_at
      return { name, channel, installed, latest: latest.label, updateAvailable }
    } catch (e) {
      return { name, channel, installed, latest: null, updateAvailable: false, error: e instanceof Error ? e.message : String(e) }
    }
  }
  return Promise.all([one('yt-dlp', s.ytdlpChannel), one('ffmpeg', s.ffmpegChannel)])
}

// ---------- install ----------

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

export async function downloadTo(url: string, dest: string, onPct: (p: number) => void, headers: Record<string, string> = {}): Promise<void> {
  const res = await fetch(url, { headers: { 'User-Agent': 'MediaDock', ...headers }, redirect: 'follow' })
  if (!res.ok || !res.body) throw new HttpError(res.status, `Download failed (HTTP ${res.status}).`)
  const total = Number(res.headers.get('content-length')) || 0
  let got = 0
  const src = Readable.fromWeb(res.body as unknown as WebStream)
  src.on('data', (c: Buffer) => {
    got += c.length
    if (total) onPct(Math.min(100, (got / total) * 100))
  })
  await pipeline(src, createWriteStream(dest))
}

/**
 * Download exactly the asset that was listed (by id), so a re-upload of the "latest" release
 * during our download cannot hand us a different file than the digest we hold.
 * 404 = that asset was replaced meanwhile (caller re-lists); other API trouble falls back to the public URL.
 */
export async function downloadAsset(a: GhAsset, dest: string, onPct: (p: number) => void): Promise<void> {
  if (a.url) {
    try {
      await downloadTo(a.url, dest, onPct, { Accept: 'application/octet-stream' })
      return
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) throw e
      logError('engines', `${a.name}: download by id failed, using the public URL`, e)
    }
  }
  await downloadTo(a.browser_download_url, dest, onPct)
}

async function sha256(path: string): Promise<string> {
  const h = createHash('sha256')
  await pipeline(createReadStream(path), h)
  return h.digest('hex')
}

export class ChecksumError extends Error {}

export async function verifyChecksum(
  file: string,
  assetName: string,
  sums?: GhAsset,
  expectedSize?: number,
  digest?: string | null
): Promise<void> {
  const size = (await stat(file)).size
  if (expectedSize && size !== expectedSize) {
    logError('engines', `${assetName}: size ${size} != published ${expectedSize}`)
    throw new ChecksumError(`The downloaded ${assetName} is incomplete (${size} of ${expectedSize} bytes).`)
  }
  // 1) GitHub's own digest from the same listing as the file we asked for. 2) the release's checksum file.
  let expected = digest?.toLowerCase().startsWith('sha256:') ? digest.slice(7).toLowerCase() : undefined
  if (!expected && sums) {
    const res = await fetch(sums.browser_download_url, { headers: { 'User-Agent': 'MediaDock' } })
    if (res.ok) {
      const line = (await res.text()).split(/\r?\n/).find((l) => l.trim().endsWith(assetName))
      expected = line?.trim().split(/\s+/)[0]?.toLowerCase()
    }
  }
  if (!expected) return // nothing published to compare with; the run-test afterwards still protects us
  const actual = await sha256(file)
  if (actual === expected) return
  logError('engines', `${assetName}: checksum mismatch. expected ${expected} got ${actual}. size ${size}${expectedSize ? ` (published ${expectedSize})` : ''}`)
  throw new ChecksumError(
    `The downloaded ${assetName} does not match its published checksum. ` +
      'Something between you and GitHub (antivirus, proxy, VPN) may be altering downloads. Nothing was installed.'
  )
}

function exec(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr?.on('data', (b: Buffer) => (err += b.toString()))
    p.on('error', reject)
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(err.trim().split('\n')[0] || `exit code ${c}`))))
  })
}

/** Windows' own bsdtar (not whatever "tar" is first on PATH, e.g. Git's GNU tar which cannot read zips), then PowerShell. */
export async function extract(zip: string, to: string): Promise<void> {
  const sys = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32')
  try {
    await exec(join(sys, 'tar.exe'), ['-xf', zip, '-C', to])
  } catch (e1) {
    logError('engines', 'tar extraction failed, trying PowerShell', e1)
    try {
      await exec(join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${to.replace(/'/g, "''")}' -Force`])
    } catch (e2) {
      throw new Error(`Could not extract the FFmpeg archive (${e2 instanceof Error ? e2.message : String(e2)}).`)
    }
  }
}

async function findFile(dir: string, name: string): Promise<string | null> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      const hit = await findFile(p, name)
      if (hit) return hit
    } else if (e.name.toLowerCase() === name) return p
  }
  return null
}

/** Swap a verified file into place. Fails cleanly (and keeps the old one) if Windows has it locked. */
export async function swapIn(from: string, to: string): Promise<void> {
  const staged = `${to}.new`
  await copyFile(from, staged)
  let last: unknown
  // Antivirus often holds a just-written exe for a moment: retry before giving up.
  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      await rename(staged, to)
      return
    } catch (e) {
      last = e
      await sleep(700)
    }
  }
  await rm(staged, { force: true }).catch(() => undefined)
  const code = (last as NodeJS.ErrnoException)?.code ?? 'error'
  throw new Error(`Could not replace ${to} (${code}). Something is using the file; close other programs using it and try again.`)
}

export async function updateEngine(
  name: Name,
  s: AppSettings,
  onProgress: (p: EngineProgress) => void
): Promise<void> {
  if (busy) throw new Error('Another engine update is already running.')
  busy = true
  let tmp: string | null = null
  const emit = (stage: EngineProgress['stage'], percent = 0): void => onProgress({ name, stage, percent })
  const step = (m: string): void => logInfo('engines', `${name}: ${m}`)
  try {
    tmp = await mkdtemp(join(tmpdir(), 'mediadock-upd-'))
    await mkdir(userBinDir(), { recursive: true })
    const channel = name === 'yt-dlp' ? s.ytdlpChannel : s.ffmpegChannel
    step(`update started (channel ${channel})`)
    // The "latest" release is re-uploaded regularly, so every attempt re-lists it (fresh id + digest).
    let latest!: Latest
    let file = ''
    for (let attempt = 1; attempt <= 3; attempt++) {
      latest = await (name === 'yt-dlp' ? latestYtdlp(channel) : latestFfmpeg(channel))
      step(`target ${latest.label} -> ${latest.asset.name} (attempt ${attempt})`)
      file = join(tmp, latest.asset.name)
      emit('downloading')
      try {
        await downloadAsset(latest.asset, file, (p) => emit('downloading', p))
      } catch (e) {
        if (e instanceof HttpError && e.status === 404 && attempt < 3) {
          step('the file was replaced on GitHub while downloading, retrying')
          await sleep(3000)
          continue
        }
        throw e
      }
      emit('verifying', 100)
      try {
        await verifyChecksum(file, latest.asset.name, latest.checksums, latest.asset.size, latest.asset.digest)
        step(latest.asset.digest ? 'verified with GitHub digest' : latest.checksums ? 'verified with checksum file' : 'no checksum published, skipped')
        break
      } catch (e) {
        if (!(e instanceof ChecksumError) || attempt === 3) throw e
        step('verification failed, retrying in 5 s')
        await sleep(5000)
      }
    }

    if (name === 'yt-dlp') {
      await run(file, ['--version']) // must really run before it replaces the working copy
      step('new binary starts correctly')
      emit('installing', 100)
      await swapIn(file, join(userBinDir(), 'yt-dlp.exe'))
    } else {
      const ex = join(tmp, 'x')
      await mkdir(ex)
      await extract(file, ex)
      step('archive extracted')
      const ff = await findFile(ex, 'ffmpeg.exe')
      const fp = await findFile(ex, 'ffprobe.exe')
      if (!ff || !fp) throw new Error('ffmpeg.exe was not found in the archive.')
      await run(ff, ['-version'])
      step('new binary starts correctly')
      emit('installing', 100)
      await swapIn(ff, join(userBinDir(), 'ffmpeg.exe'))
      await swapIn(fp, join(userBinDir(), 'ffprobe.exe'))
      const meta = await readMeta()
      meta.ffmpeg = { asset: latest.asset.name, updatedAt: latest.asset.updated_at }
      await writeFile(metaPath(), JSON.stringify(meta, null, 2))
    }
    step('installed OK')
  } catch (e) {
    logError('engines', `${name}: update FAILED`, e)
    throw e
  } finally {
    busy = false
    // Cleanup must never turn a successful update into an error (Windows may still hold the exe for a moment).
    if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }).catch(() => undefined)
  }
}
