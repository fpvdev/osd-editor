import { openLog as openArdupilotLog } from '../ardupilot/log/flightLog'
import * as betaflight from '../betaflight/log/flightLog'
import { isBlackbox, readBlackbox, readRevision } from '../blackbox/blackbox'
import * as inav from '../inav/log/flightLog'
import { ParamsError } from '../values'

import type { FlightLog } from './flightLog'

const BLACKBOX_READERS = [
  { name: 'INAV', ...inav },
  { name: 'Betaflight', ...betaflight },
]

/** Opens a log of any firmware. */
export function readLog(buffer: ArrayBuffer): FlightLog {
  const bytes = new Uint8Array(buffer)

  if (!isBlackbox(bytes)) {
    return openArdupilotLog(buffer)
  }

  const revision = readRevision(bytes)
  const reader = BLACKBOX_READERS.find(({ name }) => revision.startsWith(name))

  if (!reader) {
    throw new ParamsError(`This log is from ${revision || 'an unknown firmware'}.`)
  }

  return reader.openLog(readBlackbox(bytes, (name) => reader.NEEDED.test(name)))
}
