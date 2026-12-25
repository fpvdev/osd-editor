import { useEffect, useRef, type MouseEvent } from 'react'

import { pageCount, type OsdFont } from '@/lib/font/types'
import { COLUMNS, horizonBackground, renderScreen, ROWS, type Cell } from '@/lib/osd'
import type { Screen } from '@/lib/osd/screen'
import { FIRMWARES, glyphTitle, type Firmware } from '@/lib/symbols'

const OSD_FRAMES_PER_SECOND = 12

interface OsdPreviewProps {
  font: OsdFont
  firmware: Firmware
  screen: Screen
  isPlaying: boolean
  onSelect?: (index: number) => void
}

export function OsdPreview({ font, firmware, screen, isPlaying, onSelect }: OsdPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const backgroundRef = useRef<HTMLDivElement>(null)
  const cellsRef = useRef<Cell[]>([])
  const timeRef = useRef(3)
  const { tile, glyphs } = font
  const firmwareLabel = FIRMWARES.find(({ id }) => id === firmware)?.label

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d')
    const background = backgroundRef.current

    if (!context || !background) {
      return
    }

    const pages = pageCount(font)
    const images = new Map<number, ImageData>()

    const imageOf = (index: number) => {
      let image = images.get(index)

      if (!image) {
        image = new ImageData(new Uint8ClampedArray(glyphs[index]), tile.width, tile.height)
        images.set(index, image)
      }

      return image
    }

    const drawBackground = () => {
      background.style.background = horizonBackground(screen.hasHorizon ? timeRef.current : 0)
    }

    const drawOsd = () => {
      cellsRef.current = renderScreen(firmware, screen, pages, timeRef.current).filter(
        ({ index }) => glyphs[index],
      )

      context.clearRect(0, 0, context.canvas.width, context.canvas.height)

      for (const { x, y, index } of cellsRef.current) {
        context.putImageData(imageOf(index), x * tile.width, y * tile.height)
      }
    }

    drawBackground()
    drawOsd()

    if (!isPlaying) {
      return
    }

    let previous = performance.now()
    let osdFrame = -1

    let request = requestAnimationFrame(function animate(now) {
      timeRef.current += Math.min(0.1, Math.max(0, now - previous) / 1000)
      previous = now
      drawBackground()
      const nextFrame = Math.floor(timeRef.current * OSD_FRAMES_PER_SECOND)

      if (nextFrame !== osdFrame) {
        osdFrame = nextFrame
        drawOsd()
      }

      request = requestAnimationFrame(animate)
    })

    return () => cancelAnimationFrame(request)
  }, [font, firmware, screen, isPlaying, glyphs, tile])

  const cellAt = (event: MouseEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = Math.floor(((event.clientX - bounds.left) / bounds.width) * COLUMNS)
    const y = Math.floor(((event.clientY - bounds.top) / bounds.height) * ROWS)

    return cellsRef.current.find((cell) => cell.x === x && cell.y === y)
  }

  const handleMove = (event: MouseEvent<HTMLCanvasElement>) => {
    const cell = cellAt(event)

    event.currentTarget.style.cursor = cell && onSelect ? 'pointer' : ''
    event.currentTarget.title = cell ? glyphTitle(firmware, cell.index) : ''
  }

  const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const cell = cellAt(event)

    if (cell) {
      onSelect?.(cell.index)
    }
  }

  return (
    <div className="space-y-3">
      <div ref={backgroundRef} className="overflow-hidden rounded-lg">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${firmwareLabel} ${screen.label} screen drawn with this font`}
          width={COLUMNS * tile.width}
          height={ROWS * tile.height}
          onMouseMove={handleMove}
          onClick={handleClick}
          className="block h-auto w-full"
        />
      </div>
      {onSelect && (
        <p className="text-sm text-muted-foreground">
          Together these screens show every {firmwareLabel} symbol. Click one to find it in the
          glyph table.
        </p>
      )}
    </div>
  )
}
