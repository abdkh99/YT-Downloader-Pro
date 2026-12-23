import { useCallback, useEffect, useState } from 'react'
import type { EngineInfo } from '@shared/types'

export function useEngines(): { engines: EngineInfo[] | null; refresh: () => void } {
  const [engines, setEngines] = useState<EngineInfo[] | null>(null)
  const refresh = useCallback(() => {
    setEngines(null)
    window.api.system.engines().then(setEngines).catch(() => setEngines([]))
  }, [])
  useEffect(refresh, [refresh])
  return { engines, refresh }
}
