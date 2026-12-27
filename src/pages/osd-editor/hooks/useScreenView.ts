import { useState } from 'react'

import { usePlaying } from '@/hooks/usePlaying'
import { isAnalog } from '@/lib/ardupilot/goggles'
import type { Params } from '@/lib/ardupilot/params'
import { CAMERAS } from '@/lib/osd/display'
import type { SceneId } from '@/lib/osd/scenes'

import { useLayoutGoggles } from './useGoggles'
import { useStoredChoice, useStoredText } from './useStoredChoice'

/** How the preview looks. It does not change the layout. */
export function useScreenView(params: Params) {
  const [scene, setScene] = useState<SceneId>('flight')
  const [goggles, setGoggles] = useLayoutGoggles(params)
  const [camera, setCamera] = useStoredChoice('camera', CAMERAS, 'wide')
  const [analogCamera, setAnalogCamera] = useStoredChoice('analog-camera', CAMERAS, 'standard')
  const [grid, setGrid] = useStoredText('grid')
  const [center, setCenter] = useStoredText('center')
  const isShownAnalog = isAnalog(goggles)

  return {
    ...usePlaying(),
    scene,
    setScene,
    goggles,
    setGoggles,
    isAnalog: isShownAnalog,
    camera: isShownAnalog ? analogCamera : camera,
    setCamera: isShownAnalog ? setAnalogCamera : setCamera,
    hasGrid: grid !== null,
    showGrid: (isShown: boolean) => setGrid(isShown ? 'shown' : null),
    hasCenter: center !== null,
    showCenter: (isShown: boolean) => setCenter(isShown ? 'shown' : null),
  }
}

export type ScreenView = ReturnType<typeof useScreenView>
