import { app } from 'electron'
import { readFile } from 'node:fs/promises'
import { arch, release } from 'node:os'
import { join } from 'node:path'
import type { AppSettings } from '@shared/types'
import { getEngines } from './engines'
import { logsDir } from './log'

/** Plain text a user can paste into a chat when something fails. */
export async function buildDiagnostics(s: AppSettings): Promise<string> {
  const engines = await getEngines()
  let log = '(no log yet)'
  try {
    log = (await readFile(join(logsDir(), 'mediadock.log'), 'utf8')).split(/\r?\n/).filter(Boolean).slice(-80).map((l) => l.slice(0, 400)).join('\n')
  } catch {
    /* no log */
  }
  return [
    `MediaDock ${app.getVersion()}`,
    `Electron ${process.versions.electron} / Node ${process.versions.node} / Windows ${release()} ${arch()}`,
    `Data folder: ${app.getPath('userData')}`,
    `Update channels: yt-dlp=${s.ytdlpChannel}, ffmpeg=${s.ffmpegChannel}`,
    '',
    'Engines:',
    ...engines.map((e) => `  ${e.name}: ${e.version ?? '-'} [${e.source}] ${e.path ?? 'NOT FOUND'}`),
    '',
    'Recent log:',
    log
  ].join('\n')
}
