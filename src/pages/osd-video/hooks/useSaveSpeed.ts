import { useEffect, useEffectEvent, useState } from 'react'

import { measureSpeed, type Speed } from '@/lib/video/measure'
import type { SavedFile } from '@/lib/video/savedFile'

/** Settings can change several times in a row. */
const DELAY_MS = 300

/**
 * Tries the settings on a short sample. The settings are a key that changes with them, or null when
 * there is nothing to measure. Gives undefined while it measures.
 */
export function useSaveSpeed(settings: string | null, describeSample: () => SavedFile) {
  const [measured, setMeasured] = useState<{ settings: string; speed: Speed | null } | null>(null)
  const getSample = useEffectEvent(describeSample)

  useEffect(() => {
    if (settings === null) {
      return
    }

    const controller = new AbortController()
    let isCurrent = true

    const measure = async () => {
      const { duration, write } = getSample()
      const speed = await measureSpeed(duration, write, controller).catch(() => null)

      if (isCurrent) {
        setMeasured({ settings, speed })
      }
    }

    const timer = setTimeout(() => void measure(), DELAY_MS)

    return () => {
      isCurrent = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [settings])

  return measured?.settings === settings ? measured?.speed : undefined
}
