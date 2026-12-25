import { FIRMWARES, type Firmware } from '../symbols'

import type { ElementId } from './draw'
import { gridLabel, isDisplayPort, RESOLUTIONS, resolutionOf, symbolSet } from './goggles'
import { ELEMENT_LABELS } from './labels'
import type { Measures } from './layout'
import type { Params } from './params'

interface ScreenState {
  params: Params
  screen: number
  measures: Measures
  /** Whether the goggles can show the resolution of the screen. */
  isSupported: boolean
}

const nameOf = (firmware: Firmware) => FIRMWARES.find(({ id }) => id === firmware)?.label

const listNames = (ids: ElementId[]) => ids.map((id) => ELEMENT_LABELS[id].toLowerCase()).join(', ')

const gridOf = (resolution: number) => RESOLUTIONS[resolution] ?? RESOLUTIONS[0]

/** Everything that keeps the goggles from showing the screen like the preview. */
export function screenWarnings(state: ScreenState, fontFirmware: Firmware | null | undefined) {
  const { params, screen, measures, isSupported } = state
  const symbols = symbolSet(params)
  const cut = [...measures].filter(([, { isCut }]) => isCut).map(([id]) => id)
  const warnings: string[] = []

  if (!isSupported) {
    warnings.push(
      `These goggles do not support OSD${screen}_TXT_RES ${resolutionOf(params, screen)}.`,
    )
  }

  if (!isDisplayPort(params)) {
    warnings.push('OSD_TYPE in this file is not 5, so HD goggles will not show these screens.')
  }

  if (fontFirmware && fontFirmware !== symbols) {
    warnings.push(
      `The font of the preview is for ${nameOf(fontFirmware)}, but the flight controller sends ${nameOf(symbols)} symbols. Change the symbols in Settings or choose another font.`,
    )
  }

  if (cut.length > 0) {
    warnings.push(`Does not fit the screen of the goggles: ${listNames(cut)}.`)
  }

  return warnings
}

/** ArduPilot 4.8 no longer sends what is outside of OSDn_TXT_RES. */
export function nextVersionNote({ params, screen, measures, isSupported }: ScreenState) {
  const resolution = resolutionOf(params, screen)
  const grid = gridOf(resolution)

  const outside = [...measures]
    .filter(([, { area, isCut }]) => {
      const isInside = area.x + area.columns <= grid.columns && area.y + area.rows <= grid.rows

      return !isCut && !isInside
    })
    .map(([id]) => id)

  if (!isSupported || outside.length === 0) {
    return null
  }

  return `ArduPilot 4.8 and later will cut everything outside ${gridLabel(grid)}, which is OSD${screen}_TXT_RES ${resolution}: ${listNames(outside)}. With that version choose a larger grid in the screen options.`
}
