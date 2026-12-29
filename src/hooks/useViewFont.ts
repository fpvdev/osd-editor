import { useEffect, useRef, useState } from 'react'

import { useDefaultFont } from '@/hooks/useDefaultFont'
import { keyFor, readStored, writeStored } from '@/hooks/useStoredChoice'
import type { LoadedFont } from '@/lib/font/load'
import { addRecent, loadRecent } from '@/lib/font/recent'
import { guessFirmware, type Firmware } from '@/lib/symbols'

/** Null is the default font. Until a font is chosen here, it is undefined. */
export type ChosenFont = LoadedFont | null | undefined

/** The font from the last time. It is undefined while it is loading. */
function readLast(key: string): { key: string; id: string | null; font: ChosenFont } {
  const id = readStored(key)

  return { key, id, font: id === null ? null : undefined }
}

/**
 * The font that shows the screens. Without a chosen one it is the font from the last time, and
 * layouts of another firmware have another one.
 */
export function useViewFont(firmware: Firmware, layoutFirmware: Firmware, chosen: ChosenFont) {
  const key = keyFor('view-font', layoutFirmware)
  const [last, setLast] = useState(() => readLast(key))
  /** A file gets its place in the recent list after it is shown. */
  const [added, setAdded] = useState<{ font: LoadedFont; id: string | null } | null>(null)
  const newest = useRef(chosen)
  const storedKey = useRef(key)
  const initial = useDefaultFont(firmware)
  const shown = chosen === undefined ? last.font : chosen
  const lastId = last.id

  // Another recording can be of another firmware.
  if (last.key !== key) {
    setLast(readLast(key))
  }

  useEffect(() => {
    if (lastId !== null) {
      void loadRecent(lastId)
        .catch(() => null)
        .then((font) =>
          setLast((current) => (current.key === key ? { ...current, font } : current)),
        )
    }
  }, [key, lastId])

  useEffect(() => {
    const isChosenBefore = storedKey.current !== key && newest.current === chosen

    newest.current = chosen
    storedKey.current = key

    // It was chosen for another firmware.
    if (isChosenBefore) {
      return
    }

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
