import { FolderSearch, Pause, Play, RotateCcw, Trash2, X, ExternalLink } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, PageHeader, StatusBadge } from '@renderer/components/ui'
import { formatBytes, formatDuration, formatSpeed } from '@renderer/lib/format'
import { useDownloads } from '@renderer/stores/downloads'
import { toastError } from '@renderer/stores/toast'
import { ACTIVE_STATUSES, type Download } from '@shared/types'

type Filter = 'all' | 'active' | 'done' | 'problem'

const matches: Record<Filter, (d: Download) => boolean> = {
  all: () => true,
  active: (d) => ACTIVE_STATUSES.includes(d.status) || d.status === 'paused',
  done: (d) => d.status === 'completed',
  problem: (d) => d.status === 'failed' || d.status === 'cancelled' || d.status === 'interrupted'
}
const filterLabel: Record<Filter, string> = { all: 'All', active: 'Active', done: 'Completed', problem: 'Failed' }

async function run(fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
  } catch (e) {
    toastError(e)
  }
}

function Row({ d }: { d: Download }): JSX.Element {
  const api = window.api
  const live = d.status === 'downloading' || d.status === 'processing'
  return (
    <li className="flex gap-3 p-3 rounded-lg border border-line bg-surface">
      <div className="w-28 h-16 rounded bg-raised overflow-hidden shrink-0">
        {d.thumbnail && <img src={d.thumbnail} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium" title={d.title}>{d.title}</span>
          <StatusBadge status={d.status} />
        </div>
        <div className="text-muted text-[12.5px] truncate">
          {d.selectionLabel}
          {d.uploader ? ` · ${d.uploader}` : ''}
        </div>
        {(live || d.status === 'paused') && (
          <div className="h-1.5 rounded-full bg-raised overflow-hidden" role="progressbar" aria-valuenow={Math.round(d.progress)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${d.status === 'processing' ? 'bg-warn' : 'bg-accent'} ${d.status === 'downloading' ? 'md-live' : ''}`} style={{ width: `${d.status === 'processing' ? 100 : d.progress}%` }} />
          </div>
        )}
        {d.status === 'queued' && <div className="text-muted text-[12.5px]">Waiting in queue</div>}
        {d.status === 'processing' && <div className="text-muted text-[12.5px]">Merging / converting…</div>}
        {d.status === 'downloading' && (
          <div className="num text-muted text-[12.5px]">
            {`${d.progress.toFixed(1)}%  ·  ${formatSpeed(d.speed)}  ·  ${formatDuration(d.eta)} left`}
            {d.totalBytes ? `  ·  ${formatBytes(d.downloadedBytes)} of ${formatBytes(d.totalBytes)}` : ''}
          </div>
        )}
        {d.status === 'paused' && <div className="num text-muted text-[12.5px]">{`${d.progress.toFixed(1)}%  ·  Paused`}</div>}
        {d.status === 'completed' && <div className="num text-muted text-[12.5px]">{formatBytes(d.totalBytes)}</div>}
        {d.errorMessage && d.status === 'failed' && <div className="text-bad text-[12.5px]">{d.errorMessage}</div>}
      </div>
      <div className="flex items-center justify-end gap-1 shrink-0 w-[140px]">
        {(d.status === 'downloading' || d.status === 'queued') && (
          <Button variant="ghost" title="Pause" aria-label="Pause" onClick={() => void run(() => api.downloads.pause(d.id))}><Pause size={16} /></Button>
        )}
        {(d.status === 'paused' || d.status === 'interrupted') && (
          <Button variant="ghost" title="Resume" aria-label="Resume" onClick={() => void run(() => api.downloads.resume(d.id))}><Play size={16} /></Button>
        )}
        {(d.status === 'failed' || d.status === 'cancelled') && (
          <Button variant="ghost" title="Retry" aria-label="Retry" onClick={() => void run(() => api.downloads.resume(d.id))}><RotateCcw size={16} /></Button>
        )}
        {(live || d.status === 'queued' || d.status === 'paused') && (
          <Button variant="ghost" title="Cancel" aria-label="Cancel" onClick={() => void run(() => api.downloads.cancel(d.id))}><X size={16} /></Button>
        )}
        {d.status === 'completed' && d.outputPath && (
          <>
            <Button variant="ghost" title="Open file" aria-label="Open file" onClick={() => void run(() => api.files.open(d.outputPath as string))}><ExternalLink size={16} /></Button>
            <Button variant="ghost" title="Show in Explorer" aria-label="Show in Explorer" onClick={() => void run(() => api.files.reveal(d.outputPath as string))}><FolderSearch size={16} /></Button>
          </>
        )}
        {!live && (
          <Button variant="ghost" title="Remove from list" aria-label="Remove from list" onClick={() => void run(() => api.downloads.remove(d.id))}><Trash2 size={16} /></Button>
        )}
      </div>
    </li>
  )
}

function Bulk({ items }: { items: Download[] }): JSX.Element | null {
  const api = window.api.downloads
  const pick = (...st: Download['status'][]): Download[] => items.filter((d) => st.includes(d.status))
  const acts = [
    { label: 'Pause all', list: [...pick('queued'), ...pick('downloading')], fn: api.pause },
    { label: 'Resume all', list: pick('paused', 'interrupted', 'failed'), fn: api.resume },
    { label: 'Clear completed', list: pick('completed'), fn: api.remove }
  ].filter((a) => a.list.length > 0)
  if (acts.length === 0) return null
  return (
    <div className="md-dock">
      {acts.map(({ label, list, fn }) => (
        <Button key={label} variant="ghost" onClick={() => void run(async () => { await Promise.all(list.map((d) => fn(d.id))) })}>
          {label} ({list.length})
        </Button>
      ))}
    </div>
  )
}

export default function DownloadsPage(): JSX.Element {
  const items = useDownloads((s) => s.items)
  const [filter, setFilter] = useState<Filter>('all')
  const shown = useMemo(() => items.filter(matches[filter]), [items, filter])

  return (
    <>
      <Bulk items={items} />
      <PageHeader title="Downloads">
        <div className="flex rounded border border-line overflow-hidden">
          {(Object.keys(filterLabel) as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 h-8 ${filter === f ? 'bg-accent/12 text-accent font-medium' : 'text-muted hover:bg-raised'}`}>
              {filterLabel[f]} <span className="num opacity-70">{items.filter(matches[f]).length}</span>
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="flex-1 overflow-auto p-6">
        {shown.length === 0 ? (
          <p className="text-muted">Nothing here yet. Add a link from “New download”.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">{shown.map((d) => <Row key={d.id} d={d} />)}</ul>
        )}
      </div>
    </>
  )
}
