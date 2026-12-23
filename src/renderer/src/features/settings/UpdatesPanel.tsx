import { RefreshCw } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Button, Panel } from '@renderer/components/ui'
import { useEngines } from '@renderer/lib/useEngines'
import { useSettings } from '@renderer/stores/settings'
import { toastError, toastInfo } from '@renderer/stores/toast'
import { useUpdates } from '@renderer/stores/updates'
import type { AppSettings, EngineChannel, EngineProgress } from '@shared/types'

const stage: Record<EngineProgress['stage'], string> = { downloading: 'Downloading', verifying: 'Verifying', installing: 'Installing' }

function Row({ name, version, status, children }: { name: string; version?: string | null; status: ReactNode; children?: ReactNode }): JSX.Element {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="font-medium">
          {name} <span className="num font-normal text-muted">{version ?? ''}</span>
        </div>
        <div className="text-[12.5px] text-muted">{status}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </li>
  )
}

const Ok = ({ children }: { children: string }): JSX.Element => <span className="text-ok">{children}</span>
const Bad = ({ children }: { children: string }): JSX.Element => <span className="text-bad">{children}</span>

export default function UpdatesPanel(): JSX.Element {
  const u = useUpdates()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const { engines: local, refresh } = useEngines()

  // Reload installed versions after an engine was replaced.
  useEffect(() => {
    if (u.engineRev > 0) refresh()
  }, [u.engineRev, refresh])

  if (!settings) return <></>

  const setChannel = (name: 'yt-dlp' | 'ffmpeg', channel: EngineChannel): void => {
    const patch: Partial<AppSettings> = name === 'yt-dlp' ? { ytdlpChannel: channel } : { ffmpegChannel: channel }
    update(patch).then(u.forgetEngines).catch(toastError) // different channel = different "latest"
  }

  // ---- app row ----
  const ev = u.appEvent
  let appStatus: ReactNode = 'Not checked yet'
  if (u.checking && !u.app) appStatus = 'Checking…'
  else if (ev?.state === 'downloading') appStatus = `Downloading update… ${Math.round(ev.percent ?? 0)}%`
  else if (ev?.state === 'ready') appStatus = <Ok>{`Version ${ev.version} is ready. Active downloads pause and continue after the restart.`}</Ok>
  else if (ev?.state === 'error') appStatus = <Bad>{ev.error ?? 'Update failed.'}</Bad>
  else if (u.app?.error) appStatus = <span>{u.app.error}</span>
  else if (u.app) appStatus = u.app.available ? <span className="text-accent">{`Version ${u.app.version} is available`}</span> : <Ok>Up to date</Ok>

  return (
    <Panel
      title="Updates"
      action={
        <Button onClick={() => void u.checkAll()} disabled={u.checking || u.engineBusy !== null || ev?.state === 'downloading'}>
          <RefreshCw size={14} className={u.checking ? 'animate-spin' : ''} /> {u.checking ? 'Checking…' : 'Check for updates'}
        </Button>
      }
    >
      <ul className="divide-y divide-line -my-3">
        <Row name="MediaDock" version={u.version} status={appStatus}>
          {ev?.state === 'ready' ? (
            <Button variant="primary" onClick={() => void u.installApp()}>Restart and install</Button>
          ) : (
            u.app?.available &&
            ev?.state !== 'downloading' && <Button variant="primary" onClick={() => void u.downloadApp()}>Download {u.app.version}</Button>
          )}
        </Row>

        {(['yt-dlp', 'ffmpeg'] as const).map((name) => {
          const info = u.engines?.find((e) => e.name === name)
          const here = local?.find((e) => e.name === name)
          const busy = u.engineBusy === name
          const channel = name === 'yt-dlp' ? settings.ytdlpChannel : settings.ffmpegChannel
          let status: ReactNode = here?.path ? <span>{`${here.source} copy`}</span> : <Bad>Not installed</Bad>
          if (busy) status = u.engineProgress ? `${stage[u.engineProgress.stage]}… ${Math.round(u.engineProgress.percent)}%` : 'Starting…'
          else if (u.engineErrors[name]) status = <Bad>{`Update failed: ${u.engineErrors[name]}`}</Bad>
          else if (info?.error) status = <Bad>{info.error}</Bad>
          else if (info) status = info.updateAvailable ? <span className="text-accent">{`${info.latest} available`}</span> : <Ok>Up to date</Ok>

          return (
            <Row key={name} name={name} version={here?.version} status={status}>
              <select
                value={channel}
                onChange={(e) => setChannel(name, e.target.value as EngineChannel)}
                disabled={u.engineBusy !== null}
                aria-label={`${name} channel`}
                title={name === 'yt-dlp' ? 'Stable: official release. Latest: nightly build with the newest site fixes.' : 'Stable: newest numbered release. Latest: master build.'}
                className="h-8 rounded border border-line bg-surface px-2"
              >
                <option value="stable">Stable</option>
                <option value="latest">Latest</option>
              </select>
              {(info?.updateAvailable || (!here?.path && !info)) && !busy && (
                <Button variant="primary" disabled={u.engineBusy !== null} onClick={() => void u.updateEngine(name)}>
                  {here?.path ? 'Update' : 'Install'}
                </Button>
              )}
            </Row>
          )
        })}
      </ul>

      <p className="text-muted text-[12.5px] mt-5">
        {u.checkedAt ? `Last checked ${new Date(u.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. ` : ''}
        MediaDock itself only updates to stable releases. Engines are saved in your user folder and survive app updates.
        They cannot be updated while a download is running.{' '}
        <button className="text-accent underline" onClick={() => void window.api.system.openLogs().catch(toastError)}>Open log folder</button>{' · '}
        <button className="text-accent underline" onClick={() => window.api.system.copyDiagnostics().then(() => toastInfo('Diagnostics copied. Paste them in the chat.')).catch(toastError)}>Copy diagnostics</button>
      </p>
    </Panel>
  )
}
