import { X } from 'lucide-react'
import { useToasts } from '@renderer/stores/toast'

export default function Toasts(): JSX.Element {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-lg border bg-surface px-3.5 py-3 shadow-lg ${t.kind === 'error' ? 'border-bad/50' : 'border-line'}`}
        >
          <span className={`mt-1 h-2 w-2 rounded-full shrink-0 ${t.kind === 'error' ? 'bg-bad' : 'bg-accent'}`} />
          <span className="flex-1 min-w-0 break-words">{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-muted hover:text-fg"><X size={15} /></button>
        </div>
      ))}
    </div>
  )
}
