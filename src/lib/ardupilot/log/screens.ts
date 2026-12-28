import { valueAt, type Series } from '../../log/series'
import { param, SCREENS, type Params } from '../params'

import type { ArdupilotLog } from './flightLog'

const STEP = 0.1
const TOGGLE_CHANGE = 200
const AUTO_SECONDS = 1
const DEFAULT_TRIM = 1500
const METHOD = { range: 1, auto: 2 }

/** Finds which screen the pilot saw, as update_current_screen() of AP_OSD.cpp chooses it. */
export function followScreens(log: ArdupilotLog, params: Params) {
  const enabled = SCREENS.filter((id) => param(params, `OSD${id}_ENABLE`) !== 0)
  const channel = param(params, 'OSD_CHAN')
  const method = param(params, 'OSD_SW_METHOD')
  const trim = log.params.get(`RC${channel}_TRIM`) ?? DEFAULT_TRIM
  const shown: Series = { times: [], values: [] }

  let screen = enabled[0] ?? SCREENS[0]
  let wasArmed = false
  let previousValue = 0
  let previousRange = 0
  let isChangeSeen = false
  let lastSwitch = 0

  const showNext = () => {
    screen = enabled[(enabled.indexOf(screen) + 1) % enabled.length] ?? screen
  }

  const followArming = (isArmed: boolean) => {
    if (isArmed === wasArmed) {
      return
    }

    const wanted = param(params, isArmed ? 'OSD_ARM_SCR' : 'OSD_DSARM_SCR')

    wasArmed = isArmed
    screen = enabled.includes(wanted) ? wanted : screen
  }

  const followRange = (value: number) => {
    const found = enabled.find(
      (id) =>
        param(params, `OSD${id}_CHAN_MIN`) <= value && value < param(params, `OSD${id}_CHAN_MAX`),
    )

    if (found && found !== previousRange) {
      previousRange = found
      screen = found
    }
  }

  const followHigh = (value: number, time: number) => {
    if (value <= trim) {
      lastSwitch = 0
    } else if (time - lastSwitch > AUTO_SECONDS) {
      showNext()
      lastSwitch = time
    }
  }

  /** A change counts when two values in a row have it. */
  const followToggle = (value: number) => {
    previousValue ||= value

    const isChanged = Math.abs(value - previousValue) > TOGGLE_CHANGE

    if (isChanged && isChangeSeen) {
      showNext()
      previousValue = value
    }

    isChangeSeen = isChanged && !isChangeSeen
  }

  const followChannel = (time: number) => {
    const value = log.channelAt(channel, time)

    if (method === METHOD.range) {
      followRange(value)
    } else if (method === METHOD.auto) {
      followHigh(value, time)
    } else {
      followToggle(value)
    }
  }

  for (let i = 0; log.start + i * STEP <= log.end; i++) {
    const time = log.start + i * STEP

    followArming(log.isArmedAt(time))

    if (channel > 0) {
      followChannel(time)
    }

    if (shown.values.at(-1) !== screen) {
      shown.times.push(time)
      shown.values.push(screen)
    }
  }

  return (time: number) => valueAt(shown, time, screen)
}
