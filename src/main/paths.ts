import { app } from 'electron'
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import type { EngineInfo } from '@shared/types'

export type BinaryName = EngineInfo['name']
export interface ResolvedBinary {
  name: BinaryName
  path: string | null
  source: EngineInfo['source']
}

/** Engines updated at runtime live here (writable, survives app upgrades). */
export const userBinDir = (): string => join(app.getPath('userData'), 'binaries')

/** Engines shipped inside the installer (read-only). */
export const bundledBinDir = (): string =>
  app.isPackaged
    ? join(process.resourcesPath, 'binaries')
    : join(app.getAppPath(), 'resources', 'binaries')

/**
 * Lookup order: user-updated copy -> bundled copy -> PATH (e.g. installed with winget).
 * This is what lets "Engine Updates" be independent from "App Updates".
 */
export function resolveBinary(name: BinaryName): ResolvedBinary {
  const exe = `${name}.exe`
  const dirs: Array<[ResolvedBinary['source'], string]> = [
    ['user', userBinDir()],
    ['bundled', bundledBinDir()]
  ]
  for (const [source, dir] of dirs) {
    const p = join(dir, exe)
    if (existsSync(p)) return { name, path: p, source }
  }
  for (const raw of (process.env.PATH ?? '').split(delimiter)) {
    const dir = raw.replace(/"/g, '').trim()
    if (!dir) continue
    const p = join(dir, exe)
    if (existsSync(p)) return { name, path: p, source: 'system' }
  }
  return { name, path: null, source: 'missing' }
}
