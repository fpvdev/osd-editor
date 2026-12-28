import { useEffect, useEffectEvent, useRef } from 'react'

import type { GlyphSet } from '@/lib/font/types'
import { PICTURE } from '@/lib/osd/display'
import { osdSize } from '@/lib/osd/paint'
import { createLayerPainter, type OsdScreen } from '@/lib/video/layer'

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

interface LogCanvasProps {
  font: GlyphSet
  screen: OsdScreen
  /** The time of the log that is shown now, or null when the log has nothing. */
  getTime: () => number | null
}

/** The OSD at the moment that is played. */
export function LogCanvas({ font, screen, getTime }: LogCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { display } = screen
  const readTime = useEffectEvent(getTime)

  useEffect(() => {
    const context = ref.current?.getContext('2d')

    if (!context) {
      return
    }

    const { width, height } = context.canvas
    const paint = createLayerPainter(font, screen)

    context.clearRect(0, 0, width, height)

    let request = requestAnimationFrame(function animate() {
      paint(context, readTime())
      request = requestAnimationFrame(animate)
    })

    return () => cancelAnimationFrame(request)
  }, [font, screen])

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="OSD from the log"
      {...osdSize(font, display)}
      className="absolute"
      style={{
        left: percent(display.left, PICTURE.width),
        top: percent(display.top, PICTURE.height),
        width: percent(display.columns * display.cellWidth, PICTURE.width),
        height: percent(display.rows * display.cellHeight, PICTURE.height),
      }}
    />
  )
}
