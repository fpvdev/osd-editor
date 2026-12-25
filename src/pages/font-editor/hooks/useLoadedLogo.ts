import { useEffect, useState } from 'react'

import type { Logo } from '@/lib/edit/logo'
import { loadLetters, type Typeface } from '@/lib/edit/typefaces'

/**
 * Returns the logo once its letters can be drawn on a canvas.
 * The object is new after every load, so that a drawing which depends on it is updated.
 */
export function useLoadedLogo(logo: Logo, typeface: Typeface) {
  const [loaded, setLoaded] = useState({ logo })

  useEffect(() => {
    let isCurrent = true
    const letters = typeof logo === 'string' ? loadLetters(typeface, logo) : Promise.resolve()

    letters.then(() => isCurrent && setLoaded({ logo }))

    return () => {
      isCurrent = false
    }
  }, [logo, typeface])

  return loaded
}
