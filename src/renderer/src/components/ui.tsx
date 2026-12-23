import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { DownloadStatus } from '@shared/types'

type Variant = 'default' | 'primary' | 'ghost' | 'danger'

const variants: Record<Variant, string> = {
  default: 'bg-raised hover:bg-line/60 text-fg border border-line',
  primary: 'bg-accent text-accent-fg hover:opacity-90 border border-transparent',
  ghost: 'hover:bg-raised text-muted hover:text-fg border border-transparent',
  danger: 'bg-transparent text-bad hover:bg-bad/10 border border-bad/40'
}

export function Button({
  variant = 'default',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }): JSX.Element {
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-1.5 rounded px-3 h-8 text-[13px] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${variants[variant]} ${className}`}
    />
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }): JSX.Element {
  return (
    <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`h-5 w-9 rounded-full relative transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
    </label>
  )
}

export function Panel({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }): JSX.Element {
  return (
    <section className="rounded-lg border border-line bg-surface">
      {title && (
        <header className="flex items-center justify-between px-4 h-11 border-b border-line">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between h-14 px-6 border-b border-line shrink-0">
      <h1 className="text-[17px] font-semibold">{title}</h1>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

const statusStyle: Record<DownloadStatus, string> = {
  queued: 'text-muted bg-raised',
  inspecting: 'text-accent bg-accent/10',
  downloading: 'text-accent bg-accent/10',
  processing: 'text-warn bg-warn/10',
  paused: 'text-warn bg-warn/10',
  completed: 'text-ok bg-ok/10',
  failed: 'text-bad bg-bad/10',
  cancelled: 'text-muted bg-raised',
  interrupted: 'text-warn bg-warn/10'
}

const statusLabel: Record<DownloadStatus, string> = {
  queued: 'Queued',
  inspecting: 'Checking',
  downloading: 'Downloading',
  processing: 'Merging',
  paused: 'Paused',
  completed: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
  interrupted: 'Interrupted'
}

export function StatusBadge({ status }: { status: DownloadStatus }): JSX.Element {
  return <span className={`rounded px-1.5 py-0.5 text-[12px] font-medium ${statusStyle[status]}`}>{statusLabel[status]}</span>
}
