import { useMemo, useState } from 'react'

import { openSource, type ParamFile } from '@/lib/paramFiles'

import type { OpenedLog } from './useVideoFiles'

/** Tells whether the current layout has something that is not saved. */
export interface SavedLayout {
  /** Its place in the recent list. */
  id: string | null
  name: string
  /** Null for a file, which is not in the list. */
  text: string | null
}

/** The layout is in the log, but another one can be opened instead. */
export function useOpenedLayout({ name, flight: { source } }: OpenedLog) {
  const initial = useMemo(() => openSource(name, source), [name, source])

  const [opened, setOpened] = useState({
    id: 0,
    layout: initial,
    /** Null when it is not from the recent list. */
    recentId: null as string | null,
    shift: 0,
  })

  return {
    ...opened,
    setShift: (shift: number) => setOpened((current) => ({ ...current, shift })),
    isFromLog: opened.layout === initial,
    /** Without a layout opens the one from the log. */
    open: (layout: ParamFile | null, recentId: string | null, shift: number) =>
      setOpened(({ id }) => ({ id: id + 1, layout: layout ?? initial, recentId, shift })),
  }
}

export type OpenedLayout = ReturnType<typeof useOpenedLayout>
