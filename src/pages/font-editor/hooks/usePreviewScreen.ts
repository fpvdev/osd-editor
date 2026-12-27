import { useState } from 'react'

import type { Preview } from '@/lib/osd/previews'

const MAIN_SCREEN = 'flight'

export function usePreviewScreen(screens: Preview[]) {
  const [screenId, setScreenId] = useState(MAIN_SCREEN)
  const logoScreen = screens.find(({ hasLogo }) => hasLogo)

  /** Wraps the changes that the logo screen does not show. */
  const leaveLogo =
    <T>(change: (value: T) => void) =>
    (value: T) => {
      if (screenId === logoScreen?.id) {
        setScreenId(MAIN_SCREEN)
      }

      change(value)
    }

  return { screenId, setScreenId, logoScreen, leaveLogo }
}
