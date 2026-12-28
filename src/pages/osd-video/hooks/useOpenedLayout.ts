import { useMemo, useState } from 'react'

import { useNewGoggles } from '@/hooks/useGoggles'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { openSource, type ParamFile } from '@/lib/paramFiles'
import { NO_SHIFT, type Timing } from '@/lib/video/recording'

import type { OpenedLog } from './useVideoFiles'

/** Tells whether the current layout has something that is not saved. */
export interface SavedLayout {
  /** Its place in the recent list. */
  id: string | null
  name: string
  /** Null for a file, which is not in the list. */
  text: string | null
}

/** Begins with the layout of the log. Without it there is a standard one. */
export function useOpenedLayout({ name, flight: { firmware, layout } }: OpenedLog) {
  const { goggles, defaultGoggles, createSource } = OSD_FIRMWARES[firmware]
  const { chosen } = useNewGoggles(firmware, goggles, defaultGoggles)

  const initial = useMemo(
    () =>
      layout === null
        ? openSource('Standard layout', createSource(chosen))
        : openSource(name, layout),
    [name, layout, createSource, chosen],
  )

  const [opened, setOpened] = useState({
    id: 0,
    layout: initial,
    /** Null when it is not from the recent list. */
    recentId: null as string | null,
    timing: NO_SHIFT,
  })

  return {
    ...opened,
    setTiming: (timing: Timing) => setOpened((current) => ({ ...current, timing })),
    /** Nothing was chosen yet. */
    isInitial: opened.id === 0,
    isFromLog: opened.layout === initial,
    /** Without a layout opens the first one again. */
    open: (layout: ParamFile | null, recentId: string | null, timing: Timing) =>
      setOpened(({ id }) => ({ id: id + 1, layout: layout ?? initial, recentId, timing })),
  }
}

export type OpenedLayout = ReturnType<typeof useOpenedLayout>
