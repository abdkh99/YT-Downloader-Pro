import type { MediaDockApi } from '@shared/ipc'

declare global {
  interface Window {
    api: MediaDockApi
  }
}
export {}
