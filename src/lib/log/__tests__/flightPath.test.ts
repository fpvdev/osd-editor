import { expect, it } from 'vitest'

import { flownSpan, readPath } from '../flightPath'
import { readPositions } from '../positions'

const table = (times: number[], latitude: number[], longitude: number[]) => ({
  table: { times, numbers: { latitude, longitude }, texts: {} },
  latitude: 'latitude',
  longitude: 'longitude',
})

/** 1e-7 degrees at the equator. */
const HUNDRED_METERS = 100 / 0.011131884502145034

it('follows the flight during the video, in meters', () => {
  const north = [0, 0, HUNDRED_METERS, 2 * HUNDRED_METERS, 9 * HUNDRED_METERS]
  const east = [0, 5, 5, 5, 5]
  const positions = readPositions(table([0, 10, 20, 30, 40], north, east), table([5], [0], [5]))!

  const missionAt = (time: number, number: number) => ({
    time,
    waypoints: [{ number, latitude: HUNDRED_METERS, longitude: 5 }],
  })

  const missions = [missionAt(0, 1), missionAt(20, 2), missionAt(30, 3)]
  const flights = [{ armed: 10, takeoff: null, disarmed: 30 }]
  const { points, home, waypoints, pointAt } = readPath(
    positions,
    missions,
    flownSpan({ flights }, { from: 0, to: 25 }),
  )

  expect(points.map(({ time }) => time)).toEqual([10, 20, 25])
  expect(points.map((point) => Math.round(point.north))).toEqual([0, 100, 150])
  expect(home).toEqual({ north: 0, east: 0 })
  expect(waypoints).toMatchObject([{ number: 2, east: 0 }])
  expect(pointAt(15).north).toBeCloseTo(50)
  expect(pointAt(35)).toEqual(pointAt(25))
})
