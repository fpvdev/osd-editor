import { readSlice } from './readSlice'
import { encodeSlice } from './slice'
import type { SliceJob } from './slicePool'

addEventListener('message', ({ data: { patch, slices } }: MessageEvent<SliceJob>) => {
  const encoded = slices.map((slice) => encodeSlice(readSlice(patch, slice)))

  postMessage(encoded, { transfer: encoded.map(({ buffer }) => buffer) })
})
