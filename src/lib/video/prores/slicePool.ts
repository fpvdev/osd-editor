import type { Patch, Slice } from './readSlice'

/** More do not help, as drawing the frames and writing the file take longer. */
export const THREADS = 3

export interface SliceJob {
  patch: Patch
  slices: Slice[]
}

/** Encodes slices of a patch and takes its pixels away. */
export type EncodeSlices = (patch: Patch, slices: Slice[]) => Promise<Uint8Array[]>

interface Answer {
  resolve: (slices: Uint8Array[]) => void
  reject: (cause: Error) => void
}

function createThread() {
  const worker = new Worker(new URL('./sliceWorker.ts', import.meta.url), { type: 'module' })
  /** The answers come in the order of the jobs. */
  const waiting: Answer[] = []
  let failure: Error | null = null

  worker.onmessage = ({ data }: MessageEvent<Uint8Array[]>) => waiting.shift()?.resolve(data)

  worker.onerror = ({ message }) => {
    const cause = new Error(message || 'A thread could not be started.')

    failure = cause
    waiting.forEach(({ reject }) => reject(cause))
  }

  return {
    send: (job: SliceJob) =>
      new Promise<Uint8Array[]>((resolve, reject) => {
        if (failure) {
          reject(failure)

          return
        }

        waiting.push({ resolve, reject })
        worker.postMessage(job, [job.patch.pixels.buffer])
      }),
    stop: () => worker.terminate(),
  }
}

/** Encodes in several threads, so that the page can draw the next frames meanwhile. */
export function createSlicePool() {
  const threads = Array.from({ length: THREADS }, createThread)
  let next = 0

  const encodeSlices: EncodeSlices = (patch, slices) => {
    const thread = threads[next]

    next = (next + 1) % THREADS

    return thread.send({ patch, slices })
  }

  return { encodeSlices, stop: () => threads.forEach(({ stop }) => stop()) }
}
