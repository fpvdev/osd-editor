import { useEffect, useState } from 'react'

import { useDefaultFont } from '@/hooks/useDefaultFont'
import { useStoredText } from '@/hooks/useStoredChoice'
import type { LoadedFont } from '@/lib/font/load'
import { addRecent, loadRecent } from '@/lib/font/recent'
import { guessFirmware, type Firmware } from '@/lib/symbols'

/**
 * The font that shows the screens. It is one of the recent fonts or the default one, and layouts of
 * another firmware have another one.
 */
export function useViewFont(firmware: Firmware, layoutFirmware: Firmware) {
  const [id, setId] = useStoredText(
    layoutFirmware === 'ardupilot' ? 'view-font' : `view-font-${layoutFirmware}`,
  )

  const [chosen, setChosen] = useState<LoadedFont | null>(null)
  const [isLoading, setIsLoading] = useState(id !== null)
  const initial = useDefaultFont(firmware)

  useEffect(() => {
    if (id === null || !isLoading) {
      return
    }

    let isCurrent = true

    loadRecent(id)
      .catch(() => null)
      .then((font) => {
        if (!isCurrent) {
          return
        }

        setChosen(font)
        setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [id, isLoading])

  const choose = async (font: LoadedFont | null) => {
    setChosen(font)
    setIsLoading(false)
    setId(font && (await addRecent(font)))
  }

  return {
    font: chosen?.font ?? (isLoading ? null : initial),
    name: chosen?.name ?? null,
    /** The symbols of the chosen font. */
    firmware: chosen && (chosen.firmware ?? guessFirmware(chosen.name, chosen.font)),
    choose,
  }
}
