import { shell } from 'electron'
import { existsSync } from 'node:fs'
import { mkdir, readdir, rename, stat } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import type { FileEntry } from '@shared/types'

export async function listDirectory(dir: string): Promise<FileEntry[]> {
  const names = await readdir(dir, { withFileTypes: true })
  const out: FileEntry[] = []
  await Promise.all(
    names.map(async (e) => {
      const path = join(dir, e.name)
      try {
        const s = await stat(path)
        out.push({
          name: e.name,
          path,
          isDir: s.isDirectory(),
          size: s.isDirectory() ? 0 : s.size,
          mtimeMs: s.mtimeMs,
          ext: s.isDirectory() ? '' : extname(e.name).slice(1).toLowerCase()
        })
      } catch {
        /* locked / system entries: skip */
      }
    })
  )
  return out
}

export async function openPath(path: string): Promise<void> {
  const err = await shell.openPath(path)
  if (err) throw new Error(err)
}

export function reveal(path: string): void {
  shell.showItemInFolder(path)
}

export async function renamePath(path: string, newName: string): Promise<string> {
  const target = join(dirname(path), newName)
  if (target.toLowerCase() !== path.toLowerCase() && existsSync(target)) throw new Error('A file or folder with this name already exists.')
  await rename(path, target)
  return target
}

export async function trashPath(path: string): Promise<void> {
  await shell.trashItem(path) // Recycle Bin, never a hard delete
}

export async function makeFolder(parent: string, name: string): Promise<string> {
  const target = join(parent, name)
  await mkdir(target)
  return target
}
