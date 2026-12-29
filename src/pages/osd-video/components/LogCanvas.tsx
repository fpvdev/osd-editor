import { useEffect, useEffectEvent, useMemo, useRef } from 'react'

import type { GlyphSet } from '@/lib/font/types'
import { percentOf } from '@/lib/numbers'
import { PICTURE } from '@/lib/osd/display'
import type { Rect } from '@/lib/video/frame'
import {
  cellsInFrame,
  createLayerPainter,
  layerPlace,
  layerSize,
  type OsdScreen,
} from '@/lib/video/layer'

interface LogCanvasProps {
  font: GlyphSet
  screen: OsdScreen
  /** The part of the frame that the OSD belongs to. */
  picture: Rect
  /** The time of the OSD that is shown now, or null when there is nothing for it. */
  getTime: () => number | null
}

/** The OSD at the moment that is played. */
export function LogCanvas({ font, screen, picture, getTime }: LogCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { x, y, columns, rows } = cellsInFrame(screen.display, picture)
  const area = useMemo(() => ({ x, y, columns, rows }), [x, y, columns, rows])
  const place = layerPlace(screen.display, area)
  const readTime = useEffectEvent(getTime)

  useEffect(() => {
    const context = ref.current?.getContext('2d')

    if (!context) {
      return
    }

    const { width, height } = context.canvas
    const { paint } = createLayerPainter(font, screen, area)

    let request = 0

    const animate = () => {
      paint(context, readTime())
      request = requestAnimationFrame(animate)
    }

    // The new picture comes at once, so that the canvas is never seen empty.
    context.clearRect(0, 0, width, height)
    animate()

    return () => cancelAnimationFrame(request)
  }, [font, screen, area])

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="OSD of the flight"
      {...layerSize(font, screen.display, area)}
      className="absolute"
      style={{
        left: percentOf(place.left, PICTURE.width),
        top: percentOf(place.top, PICTURE.height),
        width: percentOf(place.width, PICTURE.width),
        height: percentOf(place.height, PICTURE.height),
      }}
    />
  )
}
