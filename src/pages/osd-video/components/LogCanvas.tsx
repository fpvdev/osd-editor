import { useEffect, useEffectEvent, useRef } from 'react'

import type { GlyphSet } from '@/lib/font/types'
import { percentOf } from '@/lib/numbers'
import { PICTURE } from '@/lib/osd/display'
import { osdSize } from '@/lib/osd/paint'
import { createLayerPainter, type OsdScreen } from '@/lib/video/layer'

interface LogCanvasProps {
  font: GlyphSet
  screen: OsdScreen
  /** The time of the OSD that is shown now, or null when there is nothing for it. */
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
    const { paint } = createLayerPainter(font, screen)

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
      aria-label="OSD of the flight"
      {...osdSize(font, display)}
      className="absolute"
      style={{
        left: percentOf(display.left, PICTURE.width),
        top: percentOf(display.top, PICTURE.height),
        width: percentOf(display.columns * display.cellWidth, PICTURE.width),
        height: percentOf(display.rows * display.cellHeight, PICTURE.height),
      }}
    />
  )
}
