import { useState } from 'react'

import { GogglesError, installFont, type GogglesFile } from '@/lib/goggles/haloOs'
import { chooseGoggles, withGoggles } from '@/lib/goggles/usb'
import type { Firmware } from '@/lib/symbols'

/** Writes fonts to goggles with HaloOS over USB. */
export function useGoggles() {
  const [isWriting, setIsWriting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The firmware that the last written font is for. */
  const [written, setWritten] = useState<Firmware | null>(null)

  const reset = () => {
    setError(null)
    setWritten(null)
  }

  const write = async (firmware: Firmware, createFiles: () => GogglesFile[]) => {
    reset()

    try {
      const device = await chooseGoggles()

      if (!device) {
        return false
      }

      setIsWriting(true)
      await withGoggles(device, (adb) => installFont(adb, firmware, createFiles()))
      setWritten(firmware)

      return true
    } catch (cause) {
      setError(
        cause instanceof GogglesError
          ? cause.message
          : 'The connection to the goggles was lost. Plug the cable in again and try once more.',
      )

      return false
    } finally {
      setIsWriting(false)
    }
  }

  return { isWriting, error, written, write, reset }
}
