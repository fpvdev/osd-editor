import { gridLabel, type ScreenState } from '../osd/model'

import { hasOutput, OUTPUT, RESOLUTIONS, resolutionOf } from './goggles'
import { listNames } from './labels'

const gridOf = (resolution: number) => RESOLUTIONS[resolution] ?? RESOLUTIONS[0]

export function screenWarnings({ values: params, screen, isSupported, isAnalog }: ScreenState) {
  const warnings: string[] = []

  if (!isSupported) {
    warnings.push(
      `These goggles do not support OSD${screen}_TXT_RES ${resolutionOf(params, screen)}.`,
    )
  }

  if (isAnalog && !hasOutput(params, OUTPUT.analog)) {
    warnings.push(
      'OSD_TYPE is not 1, so analog video will not have these screens. Change the output in Settings.',
    )
  }

  if (!isAnalog && !hasOutput(params, OUTPUT.displayPort)) {
    warnings.push(
      'OSD_TYPE is not 5, so HD goggles will not show these screens. Change the output in Settings.',
    )
  }

  return warnings
}

/** ArduPilot 4.8 no longer sends what is outside of OSDn_TXT_RES. */
export function nextVersionNote(state: ScreenState) {
  const { values: params, screen, measures, isSupported, isAnalog } = state
  const resolution = resolutionOf(params, screen)
  const grid = gridOf(resolution)

  const outside = [...measures]
    .filter(([, { area, isCut }]) => {
      const isInside = area.x + area.columns <= grid.columns && area.y + area.rows <= grid.rows

      return !isCut && !isInside
    })
    .map(([id]) => id)

  if (isAnalog || !isSupported || outside.length === 0) {
    return null
  }

  return `ArduPilot 4.8 and later will cut everything outside ${gridLabel(grid)}, which is OSD${screen}_TXT_RES ${resolution}: ${listNames(outside)}. With that version choose a larger grid in the screen options.`
}
