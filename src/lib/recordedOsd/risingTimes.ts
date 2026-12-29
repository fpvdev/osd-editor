import { indexAt } from '../log/series'

/** Finds the longest row of times that only go up. Returns their indexes. */
export function risingTimes(times: number[]) {
  /** The lowest time that a row of each length ends with. */
  const ends: number[] = []
  const endIndexes: number[] = []
  const previous: number[] = []

  for (const [i, time] of times.entries()) {
    const found = indexAt(ends, time)
    const place = ends[found] === time ? found : found + 1

    previous.push(endIndexes[place - 1] ?? -1)
    ends[place] = time
    endIndexes[place] = i
  }

  const indexes: number[] = []

  for (let i = endIndexes.at(-1) ?? -1; i !== -1; i = previous[i]) {
    indexes.push(i)
  }

  return indexes.reverse()
}
