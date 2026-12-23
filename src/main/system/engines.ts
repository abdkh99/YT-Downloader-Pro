import { execFile } from 'node:child_process'
import type { EngineInfo } from '@shared/types'
import { resolveBinary, type BinaryName } from '../paths'

const VERSION_ARGS: Record<BinaryName, string[]> = {
  'yt-dlp': ['--version'],
  ffmpeg: ['-version'],
  deno: ['--version']
}

function version(path: string, name: BinaryName): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(path, VERSION_ARGS[name], { timeout: 10_000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve(null)
      const first = stdout.split(/\r?\n/)[0]?.trim() ?? ''
      resolve(first.replace(/^ffmpeg version\s+/i, '').replace(/^deno\s+/i, '').split(' ')[0] || null)
    })
  })
}

export async function getEngines(): Promise<EngineInfo[]> {
  const names: BinaryName[] = ['yt-dlp', 'ffmpeg', 'deno']
  return Promise.all(
    names.map(async (name) => {
      const r = resolveBinary(name)
      return { ...r, version: r.path ? await version(r.path, name) : null }
    })
  )
}
