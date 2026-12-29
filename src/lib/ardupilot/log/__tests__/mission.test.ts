import { expect, it } from 'vitest'

import type { LogSource } from '../logSource'
import { readMissions } from '../readers/mission'

const HOME = [0, 16, 1, 1]
const TAKEOFF = [1, 22, 2, 2]
const WAYPOINT = [2, 16, 3, 3]
const JUMP = [3, 177, 0, 0]
const RETURN = [4, 20, 0, 0]
const LANDING = [5, 21, 4, 4]

it('finds the places of a mission, and the next mission after an upload', () => {
  const commands = [HOME, TAKEOFF, WAYPOINT, JUMP, RETURN, LANDING, WAYPOINT, HOME, WAYPOINT]

  const [CNum, CId, Lat, Lng] = [0, 1, 2, 3].map((column) =>
    commands.map((command) => command[column]),
  )

  const table = () => ({
    times: commands.map((_, i) => i),
    numbers: { CNum, CId, Lat, Lng },
    texts: {},
  })

  expect(readMissions({ table } as unknown as LogSource)).toEqual([
    {
      time: 0,
      waypoints: [
        { number: 2, latitude: 3, longitude: 3 },
        { number: 5, latitude: 4, longitude: 4 },
      ],
    },
    { time: 7, waypoints: [{ number: 2, latitude: 3, longitude: 3 }] },
  ])
})
