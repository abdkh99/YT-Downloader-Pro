import { FolderOpen, LayoutDashboard, ListChecks, Settings as Cog, Link2, type LucideIcon } from 'lucide-react'
import { useApp, type Page } from '@renderer/stores/app'
import { useDownloads } from '@renderer/stores/downloads'
import { selectHasUpdate, useUpdates } from '@renderer/stores/updates'
import { ACTIVE_STATUSES } from '@shared/types'

const items: Array<{ page: Page; label: string; Icon: LucideIcon }> = [
  { page: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { page: 'downloader', label: 'New download', Icon: Link2 },
  { page: 'downloads', label: 'Downloads', Icon: ListChecks },
  { page: 'files', label: 'Files', Icon: FolderOpen },
  { page: 'settings', label: 'Settings', Icon: Cog }
]

export default function Sidebar(): JSX.Element {
  const { page, setPage } = useApp()
  const items_ = useDownloads((s) => s.items)
  const hasUpdate = useUpdates(selectHasUpdate)
  const active = items_.filter((d) => ACTIVE_STATUSES.includes(d.status)).length

  return (
    <nav className="w-52 shrink-0 border-r border-line bg-surface flex flex-col p-3 gap-1">
      <div className="px-2 h-10 flex items-center font-semibold text-[15px]">MediaDock</div>
      {items.map(({ page: p, label, Icon }) => (
        <button
          key={p}
          onClick={() => setPage(p)}
          aria-current={page === p ? 'page' : undefined}
          className={`flex items-center gap-2.5 rounded px-2.5 h-9 text-left transition-colors ${
            page === p ? 'bg-accent/12 text-accent font-medium' : 'text-muted hover:bg-raised hover:text-fg'
          }`}
        >
          <Icon size={17} />
          <span className="flex-1">{label}</span>
          {p === 'settings' && hasUpdate && <span className="h-2 w-2 rounded-full bg-accent" title="Update available" aria-label="Update available" />}
          {p === 'downloads' && active > 0 && <span className="num text-[12px] rounded bg-accent text-accent-fg px-1.5">{active}</span>}
        </button>
      ))}
    </nav>
  )
}
