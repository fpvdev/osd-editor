/** Flight controllers update their counters about this often. */
export const STEP = 0.1

/** Goes through the log with a state, as the counters of a flight controller do. */
export function carry<State>(
  start: number,
  end: number,
  initial: State,
  next: (state: State, time: number) => State,
) {
  const states: State[] = []
  let state = initial

  for (let i = 0; start + i * STEP <= end; i++) {
    state = next(state, start + i * STEP)
    states.push(state)
  }

  return (time: number) => {
    const index = Math.max(0, Math.floor((time - start) / STEP))

    return states[Math.min(states.length - 1, index)] ?? initial
  }
}

/** Moves a smoothed value towards a new one. The delay is in seconds. */
export const follow = (value: number, target: number, delay: number) =>
  value + ((target - value) * STEP) / (STEP + delay)
