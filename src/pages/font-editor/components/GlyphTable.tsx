import type { ReactNode } from 'react'

import type { OsdFont } from '@/lib/font/types'
import type { Firmware } from '@/lib/symbols'

import type { GlyphTableState } from '../hooks/useGlyphTable'

import { GlyphGrid } from './GlyphGrid'

interface GlyphTableProps {
  table: GlyphTableState
  font: OsdFont
  firmware: Firmware
  /** Shows the selected glyph next to the table. */
  children: ReactNode
}

export function GlyphTable({ table, font, firmware, children }: GlyphTableProps) {
  return (
    <div className="flex flex-col gap-2 sm:gap-6 md:flex-row-reverse md:items-start md:justify-end">
      <div className="sticky top-14 z-20 -mx-1 bg-background px-1 py-3 sm:static sm:z-auto sm:p-0 md:sticky md:top-18 md:tall:top-[calc(3.5rem+var(--toolbar-height,4rem))] md:min-w-44 md:flex-1">
        {children}
      </div>
      <div className="min-w-0 overflow-x-auto p-0.5">
        {table.indices.length > 0 ? (
          <GlyphGrid
            font={font}
            indices={table.indices}
            firmware={firmware}
            selected={table.selected}
            columns={table.columns}
            scale={table.scale}
            backdrop={table.backdrop}
            showAxes={!table.isSearching}
            onSelect={table.select}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No glyphs match “{table.query.trim()}”.</p>
        )}
      </div>
    </div>
  )
}
