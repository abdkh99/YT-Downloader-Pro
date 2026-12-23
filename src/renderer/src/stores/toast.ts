import { create } from 'zustand'

export interface Toast {
  id: number
  kind: 'error' | 'info'
  text: string
}

interface ToastState {
  toasts: Toast[]
  push: (text: string, kind?: Toast['kind']) => void
  dismiss: (id: number) => void
}

let counter = 0

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (text, kind = 'info') => {
    const id = ++counter
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }))
    setTimeout(() => get().dismiss(id), kind === 'error' ? 7000 : 4000)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}))

export const toastError = (e: unknown): void => useToasts.getState().push(e instanceof Error ? e.message : String(e), 'error')
export const toastInfo = (text: string): void => useToasts.getState().push(text, 'info')
