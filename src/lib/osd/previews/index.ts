import type { Firmware } from '../../symbols'

import { ardupilot } from './ardupilot'
import { betaflight } from './betaflight'
import { inav } from './inav'
import type { Preview } from './parts'

export type { Preview } from './parts'

const PREVIEWS: Record<Firmware, Preview[]> = { betaflight, inav, ardupilot }

/** Together these screens show every symbol of the firmware. */
export const osdPreviews = (firmware: Firmware) => PREVIEWS[firmware]
