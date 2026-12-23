import { Search } from 'lucide-react'
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Button, PageHeader, Panel } from '@renderer/components/ui'
import { formatBytes, formatDuration } from '@renderer/lib/format'
import { useApp } from '@renderer/stores/app'
import { useSettings } from '@renderer/stores/settings'
import type { FormatSelection, MediaInfo, RawFormat } from '@shared/types'

type Mode = 'video' | 'audio'
type AudioCodec = 'best' | 'm4a' | 'mp3'

const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }): JSX.Element => (
  <button
    onClick={onClick}
    className={`h-8 px-3 rounded border transition-colors ${active ? 'border-accent bg-accent/12 text-accent font-medium' : 'border-line hover:bg-raised'}`}
  >
    {children}
  </button>
)

function describe(f: RawFormat): string {
  const res = f.height ? `${f.height}p${f.fps && f.fps > 30 ? Math.round(f.fps) : ''}` : 'audio'
  const codec = (f.kind === 'audio' ? f.acodec : f.vcodec)?.split('.')[0] ?? ''
  return `${res} · ${f.ext} · ${codec}`
}

function FormatList({ title, rows, value, onChange }: { title: string; rows: RawFormat[]; value: string | null; onChange: (id: string | null) => void }): JSX.Element {
  return (
    <div className="min-w-0">
      <div className="text-muted mb-1.5">{title}</div>
      <div className="max-h-56 overflow-auto rounded border border-line divide-y divide-line">
        {rows.map((f) => (
          <button
            key={f.formatId}
            onClick={() => onChange(value === f.formatId ? null : f.formatId)}
            className={`w-full flex items-center gap-2 px-2.5 h-8 text-left ${value === f.formatId ? 'bg-accent/12 text-accent' : 'hover:bg-raised'}`}
          >
            <span className="font-mono w-16 shrink-0 truncate">{f.formatId}</span>
            <span className="flex-1 truncate">{describe(f)}</span>
            <span className="num text-muted">{formatBytes(f.filesize)}</span>
          </button>
        ))}
        {rows.length === 0 && <div className="px-2.5 py-2 text-muted">None offered</div>}
      </div>
    </div>
  )
}

export default function Downloader(): JSX.Element {
  const settings = useSettings((s) => s.settings)
  const setPage = useApp((s) => s.setPage)

  const [url, setUrl] = useState('')
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [mode, setMode] = useState<Mode>('video')
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [codec, setCodec] = useState<AudioCodec>('best')
  const [advanced, setAdvanced] = useState(false)
  const [customV, setCustomV] = useState<string | null>(null)
  const [customA, setCustomA] = useState<string | null>(null)
  const [dir, setDir] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const outDir = dir ?? settings?.downloadDir ?? ''
  const videoRows = useMemo(() => info?.formats.filter((f) => f.kind !== 'audio').sort((a, b) => (b.height ?? 0) - (a.height ?? 0)) ?? [], [info])
  const audioRows = useMemo(() => info?.formats.filter((f) => f.kind === 'audio').sort((a, b) => (b.tbr ?? 0) - (a.tbr ?? 0)) ?? [], [info])

  const customId = useMemo(() => {
    if (!advanced) return null
    const v = videoRows.find((f) => f.formatId === customV)
    if (v) return v.kind === 'video' ? `${v.formatId}+${customA || 'ba'}` : v.formatId
    return customA
  }, [advanced, customV, customA, videoRows])

  const selection: { value: FormatSelection; label: string } = useMemo(() => {
    if (customId) return { value: { type: 'custom', formatId: customId }, label: `Custom · ${customId}` }
    if (mode === 'audio') return { value: { type: 'audio', codec }, label: `Audio · ${codec === 'best' ? 'best' : codec.toUpperCase()}` }
    if (height === 'auto') return { value: { type: 'auto' }, label: 'Stable · H.264 MP4' }
    return { value: { type: 'height', height }, label: `Video · up to ${height}p` }
  }, [customId, mode, codec, height])

  async function analyze(link?: string): Promise<void> {
    const target = (link ?? url).trim()
    if (!target || loading) return
    setUrl(target)
    setLoading(true)
    setError(null)
    setInfo(null)
    setCustomV(null)
    setCustomA(null)
    setHeight('auto')
    try {
      setInfo(await window.api.media.inspect(target))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function add(): Promise<void> {
    if (!info) return
    setAdding(true)
    setError(null)
    try {
      await window.api.downloads.start({
        url: info.url,
        title: info.title,
        thumbnail: info.thumbnail,
        uploader: info.uploader,
        selection: selection.value,
        selectionLabel: selection.label,
        outputDir: outDir || undefined
      })
      setUrl('')
      setInfo(null)
      setCustomV(null)
      setCustomA(null)
      setPage('downloads')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setAdding(false)
    }
  }

  async function pickDir(): Promise<void> {
    const p = await window.api.system.pickFolder()
    if (p) setDir(p)
  }

  // Paste or drop a link anywhere to analyze it.
  useEffect(() => {
    const take = (e: Event, data: DataTransfer | null): void => {
      const text = data?.getData('text')?.trim() ?? ''
      const otherField = e.target instanceof HTMLInputElement && !e.target.placeholder.startsWith('Paste')
      if (!/^https?:\/\/\S+$/i.test(text) || otherField) return
      e.preventDefault()
      setPage('downloader')
      void analyze(text)
    }
    const paste = (e: ClipboardEvent): void => take(e, e.clipboardData)
    const drop = (e: DragEvent): void => take(e, e.dataTransfer)
    const over = (e: DragEvent): void => e.preventDefault()
    window.addEventListener('paste', paste)
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
    }
  })

  const onEnter = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') void analyze()
  }

  return (
    <>
      <PageHeader title="New download" />
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-3xl flex flex-col gap-5">
          <div className="flex gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={onEnter}
              placeholder="Paste a video or audio link"
              spellCheck={false}
              className="flex-1 h-9 rounded border border-line bg-surface px-3"
            />
            <Button variant="primary" onClick={() => void analyze()} disabled={loading || !url.trim()}>
              <Search size={15} /> {loading ? 'Reading…' : 'Analyze'}
            </Button>
          </div>
          <p className="text-muted -mt-3">One video per link. Playlists are ignored for now.</p>

          {loading && <div className="md-skel" />}
          {!loading && !info && !error && (
            <div className="md-drop">
              <strong>Paste a link anywhere</strong>
              <span>Press Ctrl + V on any page, or drag a link onto the window.</span>
            </div>
          )}
          {error && <div className="rounded-lg border border-bad/40 bg-bad/10 text-bad px-4 py-3">{error}</div>}

          {info && (
            <>
              <div className="flex gap-4 rounded-lg border border-line bg-surface p-3">
                <div className="w-44 h-24 rounded bg-raised overflow-hidden shrink-0">
                  {info.thumbnail && <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
                </div>
                <div className="min-w-0 flex flex-col justify-center gap-1">
                  <div className="font-semibold text-[15px] line-clamp-2">{info.title}</div>
                  <div className="text-muted">{[info.uploader, info.duration ? formatDuration(info.duration) : null].filter(Boolean).join(' · ')}</div>
                </div>
              </div>

              <Panel title="Format">
                <div className="flex flex-col gap-4">
                  <div className="flex gap-2">
                    <Chip active={mode === 'video'} onClick={() => { setMode('video'); setCustomV(null); setCustomA(null) }}>Video</Chip>
                    <Chip active={mode === 'audio'} onClick={() => { setMode('audio'); setCustomV(null); setCustomA(null) }}>Audio only</Chip>
                  </div>

                  {mode === 'video' ? (
                    <div className="flex flex-wrap gap-2">
                      <Chip active={height === 'auto'} onClick={() => setHeight('auto')}>Stable · H.264</Chip>
                      {info.heights.map((h) => (
                        <Chip key={h} active={height === h} onClick={() => setHeight(h)}>{h > 1080 && h === info.heights[0] ? `Max quality · ${h}p` : `${h}p`}</Chip>
                      ))}
                      {info.heights.length === 0 && <span className="text-muted">No video qualities reported for this link.</span>}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Chip active={codec === 'best'} onClick={() => setCodec('best')}>Best (original)</Chip>
                      <Chip active={codec === 'm4a'} onClick={() => setCodec('m4a')}>M4A</Chip>
                      <Chip active={codec === 'mp3'} onClick={() => setCodec('mp3')}>MP3</Chip>
                    </div>
                  )}
                  <p className="text-muted">
                    Qualities shown are the ones this link really offers. “Stable” prefers H.264 MP4 + M4A and falls back to whatever is available.
                  </p>

                  <button className="text-accent self-start" onClick={() => setAdvanced((v) => !v)}>
                    {advanced ? 'Hide all formats' : 'Choose from all formats'}
                  </button>
                  {advanced && (
                    <div className="grid grid-cols-2 gap-4">
                      <FormatList title="Video (pick one)" rows={videoRows} value={customV} onChange={setCustomV} />
                      <FormatList title="Audio (merged with video-only picks)" rows={audioRows} value={customA} onChange={setCustomA} />
                    </div>
                  )}
                </div>
              </Panel>

              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0 text-muted truncate" title={outDir}>Save to: <span className="text-fg">{outDir}</span></div>
                <Button onClick={() => void pickDir()}>Change folder</Button>
                <Button variant="primary" onClick={() => void add()} disabled={adding}>Add to queue</Button>
              </div>
              <div className="text-muted -mt-2">Selected: {selection.label}</div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
