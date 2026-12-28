import { useEffect, useMemo, useState } from 'react'

import { useStoredText } from '@/hooks/useStoredChoice'
import { parseAnalogFont } from '@/lib/font/analog'
import type { GlyphSet } from '@/lib/font/types'
import type { Firmware } from '@/lib/symbols'

interface OwnFont {
  name: string
  /** Base64 of the file. */
  data: string
}

function readOwnFont(stored: string | null) {
  if (stored === null) {
    return null
  }

  try {
    const { name, data } = JSON.parse(stored) as OwnFont
    const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0))

    return { name, font: parseAnalogFont(bytes) }
  } catch {
    return null
  }
}

async function packFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())

  parseAnalogFont(bytes)

  const data = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))

  return JSON.stringify({ name: file.name, data } satisfies OwnFont)
}

/** The font of the OSD chip. A file of the user goes before the one from the parameters. */
export function useAnalogFont(
  id: number,
  load: (id: number) => Promise<GlyphSet>,
  firmware: Firmware,
) {
  const [stored, setStored] = useStoredText(
    firmware === 'ardupilot' ? 'analog-font' : `analog-font-${firmware}`,
  )

  const [loaded, setLoaded] = useState<{ id: number; font: GlyphSet } | null>(null)
  const own = useMemo(() => readOwnFont(stored), [stored])

  useEffect(() => {
    let isCurrent = true

    load(id)
      .then((font) => isCurrent && setLoaded({ id, font }))
      .catch(() => null)

    return () => {
      isCurrent = false
    }
  }, [id, load])

  return {
    font: own?.font ?? (loaded?.id === id ? loaded.font : null),
    /** Only of a file. */
    name: own?.name ?? null,
    open: async (file: File) => setStored(await packFile(file)),
    close: () => setStored(null),
  }
}

export type AnalogFont = ReturnType<typeof useAnalogFont>
