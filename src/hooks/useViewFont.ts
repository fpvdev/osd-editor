import { useEffect, useRef, useState } from 'react'

import { useDefaultFont } from '@/hooks/useDefaultFont'
import { keyFor, readStored, writeStored } from '@/hooks/useStoredChoice'
import type { LoadedFont } from '@/lib/font/load'
import { addRecent, loadRecent } from '@/lib/font/recent'
import { guessFirmware, type Firmware } from '@/lib/symbols'

/** Null is the default font. Until a font is chosen here, it is undefined. */
export type ChosenFont = LoadedFont | null | undefined

/**
 * The font that shows the screens. Without a chosen one it is the font from the last time, and
 * layouts of another firmware have another one.
 */
export function useViewFont(firmware: Firmware, layoutFirmware: Firmware, chosen: ChosenFont) {
  const key = keyFor('view-font', layoutFirmware)
  const [lastId] = useState(() => readStored(key))
  /** Undefined while it is loading. */
  const [last, setLast] = useState<ChosenFont>(lastId === null ? null : undefined)
  /** A file gets its place in the recent list after it is shown. */
  const [added, setAdded] = useState<{ font: LoadedFont; id: string | null } | null>(null)
  const newest = useRef(chosen)
  const initial = useDefaultFont(firmware)
  const shown = chosen === undefined ? last : chosen

  useEffect(() => {
    if (lastId !== null) {
      void loadRecent(lastId)
        .catch(() => null)
        .then(setLast)
    }
  }, [lastId])

  useEffect(() => {
    newest.current = chosen

    if (!chosen) {
      writeStored(key, chosen === undefined ? lastId : null)

      return
    }

    void addRecent(chosen).then((id) => {
      // Another font can be chosen while this one is being stored.
      if (newest.current === chosen) {
        writeStored(key, id)
        setAdded({ font: chosen, id })
      }
    })
  }, [key, lastId, chosen])

  /** Its place in the recent list. */
  const recentId = added && added.font === shown ? added.id : (shown?.recent?.id ?? null)

  return {
    font: shown?.font ?? (shown === undefined ? null : initial),
    name: shown?.name ?? null,
    /** The same font was chosen from the recent list again. */
    isShown: (next: LoadedFont | null) => Boolean(next?.recent && next.recent.id === recentId),
    /** The symbols of the font, unless it is the default one. */
    firmware: shown ? (shown.firmware ?? guessFirmware(shown.name, shown.font)) : null,
  }
}
