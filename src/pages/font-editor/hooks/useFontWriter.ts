import { useState } from 'react'

import { encodeFiles, haloOsFiles, type ExportTarget } from '@/lib/export'
import type { OsdFont } from '@/lib/font/types'
import { chooseCard, installOnCard, isGogglesCard, type CardTarget } from '@/lib/goggles/card'
import type { WriteWay } from '@/lib/goggles/guide'
import { installHaloOsFont } from '@/lib/goggles/haloOs'
import { GogglesError } from '@/lib/goggles/types'
import { chooseGoggles, withGoggles } from '@/lib/goggles/usb'
import { installWtfosFont } from '@/lib/goggles/wtfos'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

import type { ExportResult } from '../components/ResultAlert'

const PUT_CARD = 'Eject the card and put it into the goggles'
const RESTART = 'Restart the goggles'

const AFTER_CARD: Record<CardTarget, string[]> = {
  walksnail: [PUT_CARD, 'Open Settings › Display › Font Update', 'Choose the custom font'],
  hdzero: [PUT_CARD, RESTART],
  wtfos: [PUT_CARD, RESTART],
  'wtfos-bin': [PUT_CARD, RESTART],
}

interface DoubtfulCard {
  card: FileSystemDirectoryHandle
  target: CardTarget
}

interface FontWriterOptions {
  font: OsdFont
  name: string
  /** The firmware whose font is replaced in the goggles. */
  firmware: Firmware
  onResult: (result: ExportResult | null) => void
  onWritten: () => void
}

/** Writes a font to the goggles or to their card. */
export function useFontWriter({ font, name, firmware, onResult, onWritten }: FontWriterOptions) {
  /** Null when nothing is being written. */
  const [writingWay, setWritingWay] = useState<WriteWay | null>(null)
  /** A chosen folder that does not look like the card of the goggles. */
  const [doubtful, setDoubtful] = useState<DoubtfulCard | null>(null)

  /** The task returns null when the user changes their mind. */
  const run = async (way: WriteWay, task: () => Promise<ExportResult | null>) => {
    onResult(null)
    setDoubtful(null)
    setWritingWay(way)

    try {
      const result = await task()

      onResult(result)

      if (result) {
        onWritten()
      }
    } catch (error) {
      onResult({
        title: 'The font was not written',
        details: error instanceof GogglesError ? error.message : 'Something went wrong. Try again.',
      })
    } finally {
      setWritingWay(null)
    }
  }

  const installOverUsb = async (target: 'wtfos' | 'haloos'): Promise<string[] | null> => {
    const device = await chooseGoggles()

    if (!device) {
      return null
    }

    if (target === 'haloos') {
      await withGoggles(device, target, (adb) =>
        installHaloOsFont(adb, firmware, haloOsFiles(font, firmware)),
      )

      const label = FIRMWARES.find(({ id }) => id === firmware)?.label

      return ['Open Settings › Display › OSD font', `Choose Custom for ${label}`]
    }

    const covering = await withGoggles(device, target, (adb) =>
      installWtfosFont(adb, firmware, encodeFiles(target, font, firmware, name)),
    )

    return covering.length > 0
      ? [
          `Delete ${covering.join(' and ')} from the SD card, or the goggles use them instead`,
          RESTART,
        ]
      : [RESTART]
  }

  const writeOverUsb = async (target: 'wtfos' | 'haloos') => {
    const details = await installOverUsb(target)

    return details && { title: 'The font is on the goggles', details }
  }

  const writeToCard = async ({ card, target }: DoubtfulCard) => {
    await installOnCard(card, target, name, encodeFiles(target, font, firmware, name))

    return { title: 'The font is on the card', details: AFTER_CARD[target] }
  }

  const chooseAndWrite = async (target: CardTarget) => {
    const card = await chooseCard()

    if (!card) {
      return null
    }

    if (!(await isGogglesCard(card, target))) {
      setDoubtful({ card, target })

      return null
    }

    return writeToCard({ card, target })
  }

  const write = (way: WriteWay, target: ExportTarget) =>
    run(way, async () => {
      if (way === 'usb') {
        return writeOverUsb(target === 'haloos' ? target : 'wtfos')
      }

      return target === 'haloos' ? null : chooseAndWrite(target)
    })

  return {
    writingWay,
    write,
    doubtful,
    writeAnyway: () => doubtful && run('card', () => writeToCard(doubtful)),
    forgetCard: () => setDoubtful(null),
  }
}
