const wave = (time: number, period: number) => Math.sin((2 * Math.PI * time) / period)
const radians = (degrees: number) => (degrees * Math.PI) / 180

const FLIGHT_SECONDS = 60

/** A repeatable one-minute flight that sweeps every value through its range. */
export function simulate(time: number) {
  const battery = 1 - (time % FLIGHT_SECONDS) / FLIGHT_SECONDS
  const heading = (time * 9) % 360
  const throttle = 45 + 30 * wave(time, 13)
  const roll = radians(62) * wave(time, 24) ** 3
  const seconds = Math.floor(time)

  return {
    roll,
    /** Degrees, positive with the nose up. */
    pitch: 5 * wave(time, 9),
    heading,
    distance: 420 + 260 * wave(time, 40),
    altitude: 90 + 35 * wave(time, 30),
    climb: 7 * wave(time + 7.5, 30),
    speed: 85 + 25 * wave(time, 17),
    throttle,
    battery,
    voltage: 12.8 + 4 * battery,
    current: throttle * 0.6,
    drawn: 1300 * (1 - battery),
    load: 1 / Math.cos(roll),
    latitude: 47.3769012 + time * 0.0000131,
    longitude: 8.541731 + time * 0.0000173,
    flightTime: 165 + seconds,
    clock: 14 * 3600 + 26 * 60 + seconds,
    /** Steps through `count` states, holding each for `hold` seconds. */
    cycle: (count: number, hold = 1) => Math.floor(time / hold) % count,
    wave: (period: number) => wave(time, period),
  }
}
