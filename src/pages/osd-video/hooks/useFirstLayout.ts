import { useMemo } from 'react'

import { useNewGoggles } from '@/hooks/useGoggles'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { openSource } from '@/lib/paramFiles'

import type { OpenedLog } from './useVideoFiles'

/** The layout of the log. Without it there is a standard one. */
export function useFirstLayout({ name, flight: { firmware, layout } }: OpenedLog) {
  const { goggles, defaultGoggles, createSource } = OSD_FIRMWARES[firmware]
  const { chosen } = useNewGoggles(firmware, goggles, defaultGoggles)

  return useMemo(
    () =>
      layout === null
        ? openSource('Standard layout', createSource(chosen))
        : openSource(name, layout),
    [name, layout, createSource, chosen],
  )
}
