import { firmwareLabel, type Firmware } from '../symbols'

import type { OsdModel, ScreenState } from './model'

/** Everything that keeps the goggles from showing the screen like the preview. */
export function screenWarnings(
  { labels, symbolSet, symbolsHint, warnings }: OsdModel,
  state: ScreenState,
  fontFirmware: Firmware | null | undefined,
) {
  const { values, measures, isAnalog } = state
  const symbols = symbolSet(values)
  const cut = [...measures].filter(([, { isCut }]) => isCut).map(([id]) => labels[id].toLowerCase())
  const found = warnings(state)

  if (!isAnalog && fontFirmware && fontFirmware !== symbols) {
    found.push(
      `The font of the preview is for ${firmwareLabel(fontFirmware)}, but the flight controller sends ${firmwareLabel(symbols)} symbols. ${symbolsHint}`,
    )
  }

  if (cut.length > 0) {
    found.push(`Does not fit the screen: ${cut.join(', ')}.`)
  }

  return found
}
