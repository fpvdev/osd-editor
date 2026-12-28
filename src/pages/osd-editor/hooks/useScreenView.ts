import { useState } from 'react'

import { useLayoutGoggles } from '@/hooks/useGoggles'
import { usePlaying } from '@/hooks/usePlaying'
import { useStoredChoice, useStoredText } from '@/hooks/useStoredChoice'
import { CAMERAS } from '@/lib/osd/display'
import type { GogglesOptions } from '@/lib/osd/model'
import type { SceneId } from '@/lib/osd/scenes'
import type { Changes, Values } from '@/lib/values'

/** How the preview looks. */
export function useScreenView(
  gogglesOptions: GogglesOptions,
  values: Values,
  apply: (changes: Changes) => void,
) {
  const [scene, setScene] = useState<SceneId>('flight')
  const [goggles, setGoggles] = useLayoutGoggles(gogglesOptions, values, apply)
  const [camera, setCamera] = useStoredChoice('camera', CAMERAS, 'wide')
  const [analogCamera, setAnalogCamera] = useStoredChoice('analog-camera', CAMERAS, 'standard')
  const [grid, setGrid] = useStoredText('grid')
  const [center, setCenter] = useStoredText('center')
  const isAnalog = gogglesOptions.isAnalog(goggles)

  return {
    ...usePlaying(),
    scene,
    setScene,
    goggles,
    setGoggles,
    isAnalog,
    camera: isAnalog ? analogCamera : camera,
    setCamera: isAnalog ? setAnalogCamera : setCamera,
    hasGrid: grid !== null,
    showGrid: (isShown: boolean) => setGrid(isShown ? 'shown' : null),
    hasCenter: center !== null,
    showCenter: (isShown: boolean) => setCenter(isShown ? 'shown' : null),
  }
}

export type ScreenView = ReturnType<typeof useScreenView>
