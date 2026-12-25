import { memo, useEffect, useRef, useState } from 'react'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { GLYPHS_PER_PAGE, type OsdFont } from '@/lib/font/types'
import { pageLabel, type Firmware } from '@/lib/symbols'

const ROW_GLYPHS = 16
const ROWS = GLYPHS_PER_PAGE / ROW_GLYPHS

const range = (length: number) => Array.from({ length }, (_, index) => index)

interface GlyphRowProps {
  font: OsdFont
  /** The index of the first glyph. */
  start: number
}

const GlyphRow = memo(function GlyphRow({ font, start }: GlyphRowProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { tile, glyphs } = font

  useEffect(() => {
    const context = ref.current?.getContext('2d')

    context?.clearRect(0, 0, context.canvas.width, context.canvas.height)

    glyphs.slice(start, start + ROW_GLYPHS).forEach((pixels, column) => {
      const image = new ImageData(new Uint8ClampedArray(pixels), tile.width, tile.height)

      context?.putImageData(image, column * tile.width, 0)
    })
  }, [glyphs, start, tile])

  return (
    <canvas
      ref={ref}
      width={ROW_GLYPHS * tile.width}
      height={tile.height}
      className="block h-auto w-full"
    />
  )
})

interface FontSheetProps {
  font: OsdFont
  firmware: Firmware
  /** The number of pages to show. */
  pages: number
}

/** The glyphs of a font, one page at a time. */
export function FontSheet({ font, firmware, pages }: FontSheetProps) {
  const [chosen, setChosen] = useState(0)
  /** Other goggles can read fewer pages. */
  const page = Math.min(chosen, pages - 1)

  return (
    <div className="space-y-3">
      {pages > 1 && (
        <Tabs value={String(page)} onValueChange={(value) => setChosen(Number(value))}>
          <TabsList aria-label="Font page">
            {range(pages).map((index) => (
              <TabsTrigger key={index} value={String(index)} className="px-2.5">
                {pageLabel(firmware, index, pages)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      {/* Wide dialogs show the whole page. In others the frame keeps its height and scrolls. */}
      <div className="relative aspect-21/9 lg:aspect-auto short:aspect-21/9">
        <div
          key={page}
          role="group"
          aria-label="Glyphs to export"
          tabIndex={0}
          className="absolute inset-0 overflow-y-auto rounded-lg lg:static short:absolute"
        >
          <div className="backdrop-checker grid lg:grid-cols-2 short:grid-cols-1">
            {range(ROWS).map((row) => (
              <GlyphRow key={row} font={font} start={page * GLYPHS_PER_PAGE + row * ROW_GLYPHS} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
