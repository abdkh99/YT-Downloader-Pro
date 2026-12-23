import { create } from 'zustand'
import type { AppUpdateEvent, AppUpdateInfo, EngineProgress, EngineUpdateInfo } from '@shared/types'
import { toastError, toastInfo } from './toast'

type EngineName = 'yt-dlp' | 'ffmpeg'
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

interface UpdatesState {
  version: string
  checking: boolean
  checkedAt: number | null
  app: AppUpdateInfo | null
  engines: EngineUpdateInfo[] | null
  appEvent: AppUpdateEvent | null
  engineBusy: EngineName | null
  engineProgress: EngineProgress | null
  /** Bumped after an engine changes so version labels reload. */
  engineRev: number
  /** Last failure per engine. Stays visible until the next attempt (a toast alone disappears too fast). */
  engineErrors: Partial<Record<EngineName, string>>

  init: () => () => void
  checkAll: () => Promise<void>
  forgetEngines: () => void
  downloadApp: () => Promise<void>
  installApp: () => Promise<void>
  updateEngine: (name: EngineName) => Promise<void>
}

export const useUpdates = create<UpdatesState>((set, get) => ({
  version: '',
  checking: false,
  checkedAt: null,
  app: null,
  engines: null,
  appEvent: null,
  engineBusy: null,
  engineProgress: null,
  engineRev: 0,
  engineErrors: {},

  init: () => {
    void window.api.updates.version().then((version) => set({ version }))
    const offApp = window.api.updates.onEvent((appEvent) => set({ appEvent }))
    const offEng = window.api.system.onEngineProgress((engineProgress) => set({ engineProgress }))
    return () => {
      offApp()
      offEng()
    }
  },

  checkAll: async () => {
    if (get().checking) return
    set({ checking: true })
    const [a, e] = await Promise.allSettled([window.api.updates.check(), window.api.system.checkEngineUpdates()])
    set({
      checking: false,
      checkedAt: Date.now(),
      app: a.status === 'fulfilled' ? a.value : { current: get().version, available: false, error: msg(a.reason) },
      engines: e.status === 'fulfilled' ? e.value : null
    })
  },

  forgetEngines: () => set({ engines: null }),

  downloadApp: async () => {
    set({ appEvent: { state: 'downloading', percent: 0 } })
    try {
      await window.api.updates.download()
    } catch (e) {
      set({ appEvent: { state: 'error', error: msg(e) } })
    }
  },

  installApp: async () => {
    try {
      await window.api.updates.install()
    } catch (e) {
      toastError(e)
    }
  },

  updateEngine: async (name) => {
    set((s) => ({ engineBusy: name, engineProgress: null, engineErrors: { ...s.engineErrors, [name]: undefined } }))
    try {
      await window.api.system.updateEngine(name)
      toastInfo(`${name} updated.`)
      set((s) => ({ engineRev: s.engineRev + 1, engines: null }))
      set({ engines: await window.api.system.checkEngineUpdates() })
    } catch (e) {
      set((s) => ({ engineErrors: { ...s.engineErrors, [name]: msg(e) } }))
      toastError(new Error(`${name}: ${msg(e)}`))
    } finally {
      set({ engineBusy: null, engineProgress: null })
    }
  }
}))

/** True when something can be updated: drives the dot on "Settings". */
export const selectHasUpdate = (s: UpdatesState): boolean =>
  !!s.app?.available || s.appEvent?.state === 'ready' || !!s.engines?.some((e) => e.updateAvailable)
