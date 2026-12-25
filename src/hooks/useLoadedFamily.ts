import { useEffect, useState } from 'react'

import { loadTypeface, type Typeface } from '@/lib/edit/typefaces'

/**
 * Returns the family name once the typeface can be drawn on a canvas.
 * The previous family stays until then, so that a preview does not blink.
 */
export function useLoadedFamily(typeface: Typeface) {
  const [family, setFamily] = useState<string | null>(null)
  const [failed, setFailed] = useState<Typeface | null>(null)

  useEffect(() => {
    let isCurrent = true

    loadTypeface(typeface).then(
      () => isCurrent && setFamily(typeface.family),
      () => isCurrent && setFailed(typeface),
    )

    return () => {
      isCurrent = false
    }
  }, [typeface])

  return { family, isReady: family === typeface.family, failed: failed === typeface }
}
