import type { KeyboardEvent } from 'react'

import type { OsdFont } from '@/lib/font/types'
import { formatHex, glyphTitle, symbolCode, type Firmware } from '@/lib/symbols'
import { cn } from '@/lib/utils'

import { GlyphCanvas } from './GlyphCanvas'

interface GlyphGridProps {
  font: OsdFont
  indices: number[]
  firmware: Firmware
  selected: number
  columns: number
  scale: number
  backdrop: string
  showAxes: boolean
  onSelect: (index: number) => void
}

export function GlyphGrid(props: GlyphGridProps) {
  const { font, indices, firmware, selected, columns, scale, backdrop, showAxes, onSelect } = props
  const tabStop = indices.includes(selected) ? selected : indices[0]

  const arrowSteps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = arrowSteps[event.key]

    if (!step) {
      return
    }

    event.preventDefault()
    const next = indices[indices.indexOf(tabStop) + step]

    if (next === undefined) {
      return
    }

    onSelect(next)
    event.currentTarget.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus()
  }

  const axisClass = 'grid place-items-center font-mono text-[11px] text-muted-foreground'

  return (
    <div
      role="group"
      aria-label="Glyphs"
      onKeyDown={handleKeyDown}
      className="grid w-max gap-px"
      style={{
        gridTemplateColumns: `${showAxes ? '1.75rem ' : ''}repeat(${columns}, max-content)`,
      }}
    >
      {showAxes && <span />}
      {showAxes &&
        Array.from({ length: columns }, (_, column) => (
          <span key={column} aria-hidden className={cn(axisClass, 'h-5')}>
            {column.toString(16).toUpperCase()}
          </span>
        ))}
      {indices.flatMap((index, position) => {
        const code = formatHex(symbolCode(firmware, index))
        const name = glyphTitle(firmware, index)

        const cell = (
          <button
            key={index}
            type="button"
            data-index={index}
            tabIndex={index === tabStop ? 0 : -1}
            aria-pressed={index === selected}
            aria-label={`${name}, 0x${code}`}
            title={`${name} · 0x${code}`}
            onClick={() => onSelect(index)}
            className={cn(
              backdrop,
              'relative scroll-mt-[calc(4rem+var(--toolbar-height,4rem))] scroll-mb-4 cursor-pointer outline-none hover:z-10 hover:ring-2 hover:ring-foreground/60 focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-foreground',
              index === selected && 'z-10 ring-2 ring-primary hover:ring-primary',
            )}
          >
            <GlyphCanvas pixels={font.glyphs[index]} tile={font.tile} scale={scale} />
          </button>
        )

        if (!showAxes || position % columns !== 0) {
          return cell
        }

        return [
          <span key={`row-${index}`} aria-hidden className={axisClass}>
            {code}
          </span>,
          cell,
        ]
      })}
    </div>
  )
}
