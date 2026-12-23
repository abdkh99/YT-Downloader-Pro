import { useEffect } from 'react'
import Sidebar from './components/Sidebar'
import Dashboard from './features/dashboard/Dashboard'
import Downloader from './features/downloader/Downloader'
import DownloadsPage from './features/downloads/DownloadsPage'
import FileManager from './features/file-manager/FileManager'
import SettingsPage from './features/settings/SettingsPage'
import { useApp } from './stores/app'
import { useDownloads } from './stores/downloads'
import { useSettings } from './stores/settings'
import { useUpdates } from './stores/updates'
import Toasts from './components/Toasts'

function useTheme(): void {
  const theme = useSettings((s) => s.settings?.theme ?? 'system')
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export default function App(): JSX.Element {
  const page = useApp((s) => s.page)
  const loadSettings = useSettings((s) => s.load)
  const loadDownloads = useDownloads((s) => s.load)
  const listen = useDownloads((s) => s.listen)
  useTheme()

  useEffect(() => {
    void loadSettings()
    void loadDownloads()
    return listen()
  }, [loadSettings, loadDownloads, listen])

  // Updates: listen for events, then check quietly once after startup (nothing is installed without a click).
  useEffect(() => {
    const off = useUpdates.getState().init()
    const t = setTimeout(() => void useUpdates.getState().checkAll(), 4000)
    return () => {
      off()
      clearTimeout(t)
    }
  }, [])

  return (
    <div className="h-full flex">
      <Sidebar />
      <main className="flex-1 min-w-0 flex flex-col">
        {page === 'dashboard' && <Dashboard />}
        <div className={page === 'downloader' ? 'contents' : 'hidden'}><Downloader /></div>
        {page === 'downloads' && <DownloadsPage />}
        {page === 'files' && <FileManager />}
        {page === 'settings' && <SettingsPage />}
      </main>
      <Toasts />
    </div>
  )
}
