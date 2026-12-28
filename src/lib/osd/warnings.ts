import { firmwareLabel, type Firmware } from '../symbols'

import type { OsdModel, ScreenState } from './model'

/** Everything that keeps the goggles from showing the screen like the preview. */
export function screenWarnings(
  { symbolSet, symbolsHint, warnings }: OsdModel,
  state: ScreenState,
  fontFirmware: Firmware | null | undefined,
) {
  const { values, isAnalog } = state
  const symbols = symbolSet(values)
  const found = warnings(state)

  if (!isAnalog && fontFirmware && fontFirmware !== symbols) {
    found.push(
      `The font of the preview is for ${firmwareLabel(fontFirmware)}, but the flight controller sends ${firmwareLabel(symbols)} symbols. ${symbolsHint}`,
    )
  }

  return found
}
