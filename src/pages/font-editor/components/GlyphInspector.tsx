import { CopyIcon, DownloadIcon, EraserIcon, ImageIcon, RotateCcwIcon } from 'lucide-react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { download } from '@/lib/download'
import type { GlyphChanges } from '@/lib/edit/history'
import { encodeGlyph } from '@/lib/font/encode'
import { GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import {
  formatHex,
  glyphSymbols,
  glyphTitle,
  pageLabel,
  symbolCode,
  type Firmware,
} from '@/lib/symbols'
import { cn } from '@/lib/utils'

import { GlyphCanvas } from './GlyphCanvas'

const PREVIEW_WIDTH = 144
const COMPACT_PREVIEW_WIDTH = 60

interface GlyphInspectorProps {
  font: OsdFont
  original: OsdFont
  index: number
  firmware: Firmware
  backdrop: string
  isCompact: boolean
  onReplace: () => void
  onCopy: () => void
  onApply: (changes: GlyphChanges) => void
}

export function GlyphInspector(props: GlyphInspectorProps) {
  const { font, original, index, firmware, backdrop, isCompact } = props
  const previewWidth = isCompact ? COMPACT_PREVIEW_WIDTH : PREVIEW_WIDTH
  const { tile } = font
  const code = symbolCode(firmware, index)
  const page = Math.floor(index / GLYPHS_PER_PAGE)
  const pixels = font.glyphs[index]
  const isBlank = !pixels.some((value, i) => i % 4 === 3 && value > 0)

  const actions = [
    { label: 'Replace', icon: <ImageIcon />, onClick: props.onReplace },
    { label: 'Copy from font', icon: <CopyIcon />, onClick: props.onCopy },
    {
      label: 'Clear',
      icon: <EraserIcon />,
      disabled: isBlank,
      onClick: () => props.onApply(new Map([[index, new Uint8ClampedArray(pixels.length)]])),
    },
    {
      label: 'Reset',
      icon: <RotateCcwIcon />,
      disabled: pixels === original.glyphs[index],
      onClick: () => props.onApply(new Map([[index, original.glyphs[index]]])),
    },
    {
      label: 'Save PNG',
      icon: <DownloadIcon />,
      onClick: () =>
        download(encodeGlyph(pixels, tile), `glyph_${page}_0x${formatHex(code)}.png`, 'image/png'),
    },
  ]

  const details = [
    ['Code', `0x${formatHex(code)} (${code})`],
    ['Page', pageLabel(firmware, page, pageCount(font))],
    ['Size', `${tile.width} × ${tile.height} px`],
  ]

  return (
    <aside aria-label="Selected glyph" className="flex gap-4 md:flex-col">
      <div className={cn(backdrop, 'w-max self-start overflow-hidden rounded-md')}>
        <GlyphCanvas pixels={pixels} tile={tile} scale={previewWidth / tile.width} />
      </div>
      <div className="min-w-0 space-y-1 sm:space-y-3">
        <div aria-live="polite">
          <h2 className="font-medium text-balance">{glyphTitle(firmware, index)}</h2>
          {glyphSymbols(firmware, index).map(({ constant }) => (
            <p key={constant} className="font-mono text-xs break-words text-muted-foreground">
              {constant}
            </p>
          ))}
          {isBlank && <p className="text-sm text-muted-foreground">This glyph is blank</p>}
        </div>
        <dl className="flex flex-wrap gap-x-3 gap-y-1 text-sm sm:grid sm:grid-cols-[auto_1fr] sm:gap-x-4">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="sr-only text-muted-foreground sm:not-sr-only">{label}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-1.5 pt-1 md:max-w-44 md:flex-col md:items-stretch">
          {actions.map(({ label, icon, disabled, onClick }) => (
            <Hint key={label} text={label} className={cn(!isCompact && 'hidden')}>
              <Button
                variant="outline"
                size={isCompact ? 'icon-sm' : 'sm'}
                aria-label={label}
                disabled={disabled}
                onClick={onClick}
                className="md:justify-start"
              >
                {icon}
                {!isCompact && label}
              </Button>
            </Hint>
          ))}
        </div>
      </div>
    </aside>
  )
}
