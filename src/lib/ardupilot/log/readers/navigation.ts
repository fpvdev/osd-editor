import { modeSpans } from '../../../log/modes'
import { filterTable, seriesOf, smoothAt, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'
import { MANUAL, MODE_KINDS, modeName } from '../modes'

export const LAST_NAVIGATION_COMMAND = 95
/** 32000 centidegrees do not fit into the logged number and become negative. */
const NUMBER_RANGE = 65536

/** The flight modes and the way to the next waypoint. */
export function readNavigation({ table, vehicle, isPlane, start, end }: LogSource) {
  const mode = seriesOf(table('MODE'), 'Mode')
  const navigation = table('NTUN')

  // Planes do not send new values to the OSD in the manual mode.
  const steered = filterTable(
    navigation,
    (i) => !isPlane || valueAt(mode, navigation.times[i], MANUAL) !== MANUAL,
  )

  const target = seriesOf(steered, 'TBrg')
  const distance = seriesOf(steered, 'Dist')
  const crosstrack = seriesOf(steered, 'XT')

  const commands = table('MISE')
  const waypoints = filterTable(commands, (i) => commands.numbers.CId[i] <= LAST_NAVIGATION_COMMAND)
  const waypoint = seriesOf(waypoints, 'CNum')

  const navigationAt = (time: number) => {
    const logged = valueAt(target, time, 0)
    const centidegrees = logged < -18000 ? logged + NUMBER_RANGE : logged

    return {
      mode: modeName(vehicle, valueAt(mode, time, MANUAL)),
      waypointNumber: valueAt(waypoint, time, 0),
      waypointDistance: smoothAt(distance, time, 0),
      // The OSD gets whole degrees.
      waypointBearing: Math.trunc(centidegrees / 100) * 100,
      crosstrack: smoothAt(crosstrack, time, 0),
    }
  }

  const changes = mode.times.map((changed, i) => ({
    name: modeName(vehicle, mode.values[i]).trim(),
    time: changed,
  }))

  return {
    navigationAt,
    modes: modeSpans(changes, MODE_KINDS, start, end),
    waypoints: waypoint.times.map((time, i) => ({ number: waypoint.values[i], time })),
  }
}
