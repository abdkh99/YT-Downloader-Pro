import { app } from 'electron'
import { join } from 'node:path'
import { settingsPatchSchema } from '@shared/schemas'
import type { AppSettings } from '@shared/types'
import { getDb } from './db'

const defaults = (): AppSettings => ({
  downloadDir: join(app.getPath('downloads'), 'MediaDock'),
  maxConcurrent: 3,
  speedLimitKBps: 0,
  theme: 'system',
  checkFormats: true,
  overwrite: false,
  ytdlpChannel: 'stable',
  ffmpegChannel: 'stable'
})

export function getSettings(): AppSettings {
  const rows = getDb().prepare('SELECT key, value FROM settings').all() as Array<{
    key: string
    value: string
  }>
  const stored: Record<string, unknown> = {}
  for (const r of rows) {
    try {
      stored[r.key] = JSON.parse(r.value)
    } catch {
      /* ignore corrupt row, default wins */
    }
  }
  const parsed = settingsPatchSchema.safeParse(stored)
  return { ...defaults(), ...(parsed.success ? parsed.data : {}) }
}

export function updateSettings(patch: unknown): AppSettings {
  const clean = settingsPatchSchema.parse(patch)
  const db = getDb()
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )
  db.transaction(() => {
    for (const [k, v] of Object.entries(clean)) if (v !== undefined) upsert.run(k, JSON.stringify(v))
  })()
  return getSettings()
}
