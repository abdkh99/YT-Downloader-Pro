import { useMemo } from 'react'
import { Panel, PageHeader, StatusBadge } from '@renderer/components/ui'
import { formatBytes, formatSpeed } from '@renderer/lib/format'
import { useEngines } from '@renderer/lib/useEngines'
import { useApp } from '@renderer/stores/app'
import { useDownloads } from '@renderer/stores/downloads'
import { ACTIVE_STATUSES } from '@shared/types'

function Stat({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <div className="text-muted">{label}</div>
      <div className="num text-[22px] font-semibold mt-0.5">{value}</div>
    </div>
  )
}

export default function Dashboard(): JSX.Element {
  const items = useDownloads((s) => s.items)
  const setPage = useApp((s) => s.setPage)
  const { engines } = useEngines()

  const stats = useMemo(() => {
    const active = items.filter((d) => ACTIVE_STATUSES.includes(d.status))
    const done = items.filter((d) => d.status === 'completed')
    return {
      active: active.length,
      speed: active.reduce((a, d) => a + (d.status === 'downloading' ? d.speed : 0), 0),
      done: done.length,
      size: done.reduce((a, d) => a + (d.totalBytes ?? 0), 0),
      recent: done.slice(0, 5)
    }
  }, [items])

  const missing = engines?.filter((e) => e.path === null && e.name !== 'deno') ?? []

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="flex-1 overflow-auto p-6 flex flex-col gap-5">
        {missing.length > 0 && (
          <div className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3">
            Missing: {missing.map((m) => m.name).join(', ')}.{' '}
            <button className="text-accent underline" onClick={() => setPage('settings')}>Install it from Settings</button>
          </div>
        )}
        <div className="grid grid-cols-4 gap-3">
          <Stat label="Active" value={String(stats.active)} />
          <Stat label="Speed" value={formatSpeed(stats.speed)} />
          <Stat label="Completed" value={String(stats.done)} />
          <Stat label="Downloaded" value={formatBytes(stats.size)} />
        </div>
        <div className="grid grid-cols-3 gap-5">
          <div className="col-span-2">
            <Panel title="Recent downloads">
              {stats.recent.length === 0 ? (
                <p className="text-muted">
                  No downloads yet.{' '}
                  <button className="text-accent underline" onClick={() => setPage('downloader')}>Add your first link</button>
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {stats.recent.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 py-2">
                      <span className="truncate flex-1">{d.title}</span>
                      <span className="num text-muted">{formatBytes(d.totalBytes)}</span>
                      <StatusBadge status={d.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <Panel title="Engines">
            <ul className="flex flex-col gap-2">
              {(engines ?? []).map((e) => (
                <li key={e.name} className="flex items-center justify-between">
                  <span>{e.name}</span>
                  <span className={`num ${e.path ? 'text-ok' : 'text-bad'}`}>{e.path ? (e.version ?? 'found') : 'missing'}</span>
                </li>
              ))}
              {engines === null && <li className="text-muted">Checking…</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}
