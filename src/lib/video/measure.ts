import type { SaveJob } from './output'

/** The beginning is slower than the rest. */
const WARM_UP_MS = 300
const MEASURE_MS = 1200

export interface Speed {
  /** Seconds of the video that are saved in a second. */
  rate: number
  /** For a second of the video. */
  bytes: number
}

interface Mark {
  at: number
  part: number
  bytes: number
}

/** Saves a sample to nowhere for a moment. Ends the work with the controller. */
export async function measureSpeed(
  duration: number,
  write: (job: SaveJob) => Promise<void>,
  controller: AbortController,
): Promise<Speed | null> {
  const marks: Mark[] = []
  let bytes = 0
  let isEnough = false

  const onProgress = (part: number) => {
    const at = performance.now()

    marks.push({ at, part, bytes })

    if (at - marks[0].at > WARM_UP_MS + MEASURE_MS) {
      isEnough = true
      controller.abort()
    }
  }

  const output = {
    write: async (data: Uint8Array) => {
      bytes += data.length
    },
    replace: async () => {},
  }

  try {
    await write({ output, onProgress, signal: controller.signal })
  } catch (cause) {
    if (!isEnough) {
      throw cause
    }
  }

  const last = marks.at(-1)
  const first = marks.find(({ at }) => at - marks[0].at > WARM_UP_MS && at !== last?.at) ?? marks[0]

  if (!last || last.part === first.part || last.at === first.at) {
    return null
  }

  const saved = (last.part - first.part) * duration

  return {
    rate: saved / ((last.at - first.at) / 1000),
    bytes: (last.bytes - first.bytes) / saved,
  }
}
