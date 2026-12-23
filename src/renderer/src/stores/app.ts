import { create } from 'zustand'

export type Page = 'dashboard' | 'downloader' | 'downloads' | 'files' | 'settings'

interface AppState {
  page: Page
  setPage: (p: Page) => void
}

export const useApp = create<AppState>((set) => ({
  page: 'dashboard',
  setPage: (page) => set({ page })
}))
