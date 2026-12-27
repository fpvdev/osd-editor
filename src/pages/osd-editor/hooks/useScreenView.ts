import { useState } from 'react'

import { usePlaying } from '@/hooks/usePlaying'
import { GOGGLES } from '@/lib/ardupilot/goggles'
import { CAMERAS } from '@/lib/osd/display'
import type { SceneId } from '@/lib/osd/scenes'

import { useStoredChoice, useStoredText } from './useStoredChoice'

/** How the preview looks. It does not change the layout. */
export function useScreenView() {
  const [scene, setScene] = useState<SceneId>('flight')
  const [goggles, setGoggles] = useStoredChoice('goggles', GOGGLES, 'dji')
  const [camera, setCamera] = useStoredChoice('camera', CAMERAS, 'wide')
  const [grid, setGrid] = useStoredText('grid')
  const [center, setCenter] = useStoredText('center')

  return {
    ...usePlaying(),
    scene,
    setScene,
    goggles,
    setGoggles,
    camera,
    setCamera,
    hasGrid: grid !== null,
    showGrid: (isShown: boolean) => setGrid(isShown ? 'shown' : null),
    hasCenter: center !== null,
    showCenter: (isShown: boolean) => setCenter(isShown ? 'shown' : null),
  }
}

export type ScreenView = ReturnType<typeof useScreenView>
