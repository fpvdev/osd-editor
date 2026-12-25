import { memo, useEffect, useRef } from 'react'

import type { TileSize } from '@/lib/font/types'

interface GlyphCanvasProps {
  pixels: Uint8ClampedArray
  tile: TileSize
  scale: number
}

export const GlyphCanvas = memo(function GlyphCanvas({ pixels, tile, scale }: GlyphCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const image = new ImageData(new Uint8ClampedArray(pixels), tile.width, tile.height)

    ref.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [pixels, tile])

  return (
    <canvas
      ref={ref}
      width={tile.width}
      height={tile.height}
      className="pixelated block"
      style={{ width: tile.width * scale, height: tile.height * scale }}
    />
  )
})
