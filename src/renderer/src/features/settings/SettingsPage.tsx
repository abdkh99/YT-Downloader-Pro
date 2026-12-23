import type { ReactNode } from 'react'
import { Button, PageHeader, Panel, Toggle } from '@renderer/components/ui'
import { useSettings } from '@renderer/stores/settings'
import { toastError } from '@renderer/stores/toast'
import type { AppSettings } from '@shared/types'
import UpdatesPanel from './UpdatesPanel'

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 py-2.5">
      <div className="min-w-0">
        <div>{label}</div>
        {hint && <div className="text-muted text-[12.5px] truncate" title={hint}>{hint}</div>}
      </div>
      {children}
    </div>
  )
}

const control = 'h-8 rounded border border-line bg-surface px-2'

export default function SettingsPage(): JSX.Element {
  const { settings, update } = useSettings()
  if (!settings) return <PageHeader title="Settings" />

  const set = (patch: Partial<AppSettings>): void => void update(patch).catch(toastError)
  const pick = async (): Promise<void> => {
    const p = await window.api.system.pickFolder()
    if (p) set({ downloadDir: p })
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-2xl flex flex-col gap-5">
          <UpdatesPanel />

          <Panel title="Downloads">
            <div className="divide-y divide-line -my-2">
              <Row label="Save folder" hint={settings.downloadDir}>
                <Button onClick={() => void pick()}>Change</Button>
              </Row>
              <Row label="Simultaneous downloads">
                <select value={settings.maxConcurrent} onChange={(e) => set({ maxConcurrent: Number(e.target.value) })} className={control}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Row>
              <Row label="Speed limit (KB/s)" hint="0 means no limit">
                <input
                  type="number"
                  min={0}
                  value={settings.speedLimitKBps}
                  onChange={(e) => set({ speedLimitKBps: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                  className={`${control} w-28 num text-right`}
                />
              </Row>
              <Toggle label="Verify formats before downloading (slower, fewer broken files)" checked={settings.checkFormats} onChange={(v) => set({ checkFormats: v })} />
              <Toggle label="Overwrite existing files" checked={settings.overwrite} onChange={(v) => set({ overwrite: v })} />
            </div>
          </Panel>

          <Panel title="Appearance">
            <Row label="Theme">
              <select value={settings.theme} onChange={(e) => set({ theme: e.target.value as AppSettings['theme'] })} className={control}>
                <option value="system">Match Windows</option>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </Row>
          </Panel>
        </div>
      </div>
    </>
  )
}
