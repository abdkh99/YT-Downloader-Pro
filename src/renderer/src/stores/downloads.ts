import { create } from 'zustand'
import type { Download } from '@shared/types'

interface DownloadsState {
  items: Download[]
  load: () => Promise<void>
  listen: () => () => void
}

const sorted = (a: Download[]): Download[] => [...a].sort((x, y) => y.createdAt - x.createdAt)

export const useDownloads = create<DownloadsState>((set) => ({
  items: [],
  load: async () => set({ items: sorted(await window.api.downloads.list()) }),
  listen: () => {
    const offU = window.api.downloads.onUpdated((d) =>
      set((s) => ({
        items: s.items.some((i) => i.id === d.id) ? s.items.map((i) => (i.id === d.id ? d : i)) : sorted([d, ...s.items])
      }))
    )
    const offR = window.api.downloads.onRemoved((id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })))
    return () => {
      offU()
      offR()
    }
  }
}))
