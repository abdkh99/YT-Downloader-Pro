import { ArrowUp, ExternalLink, File as FileIcon, FileAudio, FileVideo, Folder, FolderPlus, LayoutGrid, List, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, PageHeader } from '@renderer/components/ui'
import { formatBytes, formatDate, parentOf } from '@renderer/lib/format'
import { useSettings } from '@renderer/stores/settings'
import type { FileEntry, Places } from '@shared/types'

type Sort = 'name' | 'size' | 'date'
const VIDEO = new Set(['mp4', 'mkv', 'webm', 'mov', 'avi'])
const AUDIO = new Set(['mp3', 'm4a', 'opus', 'ogg', 'wav', 'flac', 'aac'])

function Icon({ e, size }: { e: FileEntry; size: number }): JSX.Element {
  if (e.isDir) return <Folder size={size} className="text-accent" />
  if (VIDEO.has(e.ext)) return <FileVideo size={size} className="text-muted" />
  if (AUDIO.has(e.ext)) return <FileAudio size={size} className="text-muted" />
  return <FileIcon size={size} className="text-muted" />
}

export default function FileManager(): JSX.Element {
  const downloadDir = useSettings((s) => s.settings?.downloadDir)
  const [dir, setDir] = useState<string | null>(null)
  const [pathInput, setPathInput] = useState('')
  const [places, setPlaces] = useState<Places | null>(null)
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('name')
  const [asc, setAsc] = useState(true)
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [confirmTrash, setConfirmTrash] = useState<string | null>(null)

  const load = useCallback(async (target: string): Promise<boolean> => {
    try {
      setEntries(await window.api.files.list(target))
      setDir(target)
      setPathInput(target)
      setError(null)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return false
    }
  }, [])

  // First open: the download folder, else the system Downloads folder.
  useEffect(() => {
    void (async () => {
      const p = await window.api.system.places()
      setPlaces(p)
      if (!downloadDir || !(await load(downloadDir))) await load(p.downloads)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = entries.filter((e) => !q || e.name.toLowerCase().includes(q))
    const dirn = asc ? 1 : -1
    return list.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
      const c = sort === 'name' ? a.name.localeCompare(b.name, undefined, { numeric: true }) : sort === 'size' ? a.size - b.size : a.mtimeMs - b.mtimeMs
      return c * dirn
    })
  }, [entries, query, sort, asc])

  const guard = async (fn: () => Promise<unknown>): Promise<void> => {
    try {
      await fn()
      if (dir) await load(dir)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const activate = (e: FileEntry): void => {
    if (e.isDir) void load(e.path)
    else void guard(() => window.api.files.open(e.path))
  }

  const placeButtons: Array<[string, string | undefined]> = [
    ['Downloads', places?.downloads],
    ['Videos', places?.videos],
    ['Music', places?.music],
    ['Desktop', places?.desktop],
    ['Documents', places?.documents]
  ]

  return (
    <>
      <PageHeader title="Files">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter this folder"
          className="h-8 w-52 rounded border border-line bg-surface px-3"
        />
        <select
          value={`${sort}`}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="h-8 rounded border border-line bg-surface px-2"
          aria-label="Sort by"
        >
          <option value="name">Name</option>
          <option value="size">Size</option>
          <option value="date">Date</option>
        </select>
        <Button variant="ghost" onClick={() => setAsc((v) => !v)} title="Toggle order">{asc ? 'A→Z' : 'Z→A'}</Button>
        <Button variant="ghost" onClick={() => setView(view === 'list' ? 'grid' : 'list')} title="Switch view" aria-label="Switch view">
          {view === 'list' ? <LayoutGrid size={16} /> : <List size={16} />}
        </Button>
      </PageHeader>

      <div className="flex items-center gap-2 px-6 py-3 border-b border-line">
        <Button variant="ghost" aria-label="Up one folder" title="Up" disabled={!dir} onClick={() => dir && void load(parentOf(dir))}><ArrowUp size={16} /></Button>
        <input
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void load(pathInput)}
          spellCheck={false}
          className="flex-1 h-8 rounded border border-line bg-surface px-3 font-mono text-[12.5px]"
          aria-label="Current folder"
        />
        <Button onClick={() => { setCreating(true); setNewName('') }}><FolderPlus size={15} /> New folder</Button>
      </div>

      <div className="flex-1 flex min-h-0">
        <aside className="w-40 shrink-0 border-r border-line p-3 flex flex-col gap-1">
          {placeButtons.map(([label, p]) => (
            <button key={label} disabled={!p} onClick={() => p && void load(p)} className="text-left rounded px-2.5 h-8 text-muted hover:bg-raised hover:text-fg">
              {label}
            </button>
          ))}
        </aside>

        <div className="flex-1 overflow-auto p-4">
          {error && <div className="mb-3 rounded-lg border border-bad/40 bg-bad/10 text-bad px-4 py-2">{error}</div>}

          {creating && (
            <form
              className="flex gap-2 mb-3"
              onSubmit={(ev) => {
                ev.preventDefault()
                const parent = dir
                if (parent) void guard(() => window.api.files.mkdir(parent, newName)).then(() => setCreating(false))
              }}
            >
              <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Folder name" className="h-8 rounded border border-line bg-surface px-3" />
              <Button variant="primary" type="submit">Create</Button>
              <Button type="button" onClick={() => setCreating(false)}>Cancel</Button>
            </form>
          )}

          <div className={view === 'grid' ? 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3' : 'flex flex-col'}>
            {shown.map((e) => (
              <div
                key={e.path}
                onDoubleClick={() => renaming !== e.path && activate(e)}
                className={`group rounded hover:bg-raised ${view === 'grid' ? 'flex flex-col items-center gap-2 p-3 text-center border border-line' : 'flex items-center gap-3 px-3 h-10'}`}
              >
                <Icon e={e} size={view === 'grid' ? 34 : 18} />
                {renaming === e.path ? (
                  <form
                    className="flex-1 flex gap-2"
                    onSubmit={(ev) => {
                      ev.preventDefault()
                      void guard(() => window.api.files.rename(e.path, renameValue)).then(() => setRenaming(null))
                    }}
                  >
                    <input autoFocus value={renameValue} onChange={(x) => setRenameValue(x.target.value)} onKeyDown={(k) => k.key === 'Escape' && setRenaming(null)} className="flex-1 h-7 rounded border border-line bg-surface px-2" />
                  </form>
                ) : (
                  <span className={`truncate ${view === 'grid' ? 'w-full' : 'flex-1'}`} title={e.name}>{e.name}</span>
                )}
                {view === 'list' && (
                  <>
                    <span className="num text-muted w-20 text-right">{e.isDir ? '' : formatBytes(e.size)}</span>
                    <span className="num text-muted w-40 text-right">{formatDate(e.mtimeMs)}</span>
                  </>
                )}
                <span className="flex gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                  <Button variant="ghost" className="!px-2" title="Show in Explorer" aria-label="Show in Explorer" onClick={() => void guard(() => window.api.files.reveal(e.path))}><ExternalLink size={14} /></Button>
                  <Button variant="ghost" className="!px-2" title="Rename" aria-label="Rename" onClick={() => { setRenaming(e.path); setRenameValue(e.name) }}><Pencil size={14} /></Button>
                  {confirmTrash === e.path ? (
                    <Button variant="danger" className="!px-2" onClick={() => void guard(() => window.api.files.trash(e.path)).then(() => setConfirmTrash(null))}>Move to Recycle Bin?</Button>
                  ) : (
                    <Button variant="ghost" className="!px-2" title="Delete" aria-label="Delete" onClick={() => setConfirmTrash(e.path)}><Trash2 size={14} /></Button>
                  )}
                </span>
              </div>
            ))}
          </div>
          {shown.length === 0 && !error && <p className="text-muted">This folder is empty.</p>}
        </div>
      </div>
    </>
  )
}
