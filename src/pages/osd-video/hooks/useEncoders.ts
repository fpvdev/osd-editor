import { useEffect, useState } from 'react'

import { canEncode, findEncoders, type EncoderFormat } from '@/lib/video/encoder'

/** The formats that the browser can write with the settings. Null until they are known. */
export function useEncoders(width: number, height: number, bitrate: number, framerate: number) {
  const [formats, setFormats] = useState<EncoderFormat[] | null>(null)

  useEffect(() => {
    let isCurrent = true

    if (canEncode) {
      void findEncoders({ width, height, bitrate, framerate }).then(
        (found) => isCurrent && setFormats(found),
      )
    }

    return () => {
      isCurrent = false
    }
  }, [width, height, bitrate, framerate])

  return formats
}
