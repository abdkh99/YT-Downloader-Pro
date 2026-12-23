// Downloads yt-dlp, FFmpeg and Deno into resources/binaries (Windows x64).
// Usage: npm run fetch-binaries [-- --force]
import { createWriteStream } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'resources', 'binaries')
const force = process.argv.includes('--force')

const SOURCES = {
  ytdlp: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
  ffmpeg: 'https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip',
  deno: 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip'
}

const exists = (p) => stat(p).then(() => true, () => false)

async function download(url, dest) {
  console.log(`  downloading ${url}`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

async function findFile(dir, name) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      const hit = await findFile(p, name)
      if (hit) return hit
    } else if (e.name.toLowerCase() === name) return p
  }
  return null
}

// Windows 10/11 ship bsdtar as `tar`, which also extracts .zip.
function unzip(zip, to) {
  const r = spawnSync('tar', ['-xf', zip, '-C', to], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('tar failed to extract ' + zip)
}

async function fromZip(label, url, files) {
  if (!force && (await Promise.all(files.map((f) => exists(join(outDir, f))))).every(Boolean)) {
    console.log(`${label}: already present (use --force to re-download)`)
    return
  }
  console.log(`${label}:`)
  const tmp = await mkdtemp(join(tmpdir(), 'mediadock-'))
  try {
    const zip = join(tmp, 'pkg.zip')
    await download(url, zip)
    const ex = join(tmp, 'x')
    await mkdir(ex)
    unzip(zip, ex)
    for (const f of files) {
      const src = await findFile(ex, f)
      if (!src) throw new Error(`${f} not found in archive`)
      await copyFile(src, join(outDir, f))
      console.log(`  -> ${f}`)
    }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

await mkdir(outDir, { recursive: true })

const ytdlp = join(outDir, 'yt-dlp.exe')
if (force || !(await exists(ytdlp))) {
  console.log('yt-dlp:')
  await download(SOURCES.ytdlp, ytdlp)
  console.log('  -> yt-dlp.exe')
} else console.log('yt-dlp: already present (use --force to re-download)')

await fromZip('FFmpeg', SOURCES.ffmpeg, ['ffmpeg.exe', 'ffprobe.exe'])
await fromZip('Deno (JS runtime YouTube needs)', SOURCES.deno, ['deno.exe'])

console.log('\nDone. Binaries are in resources/binaries')
