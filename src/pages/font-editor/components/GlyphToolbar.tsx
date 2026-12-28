import { SearchIcon } from 'lucide-react'

import { Hint } from '@/components/Hint'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { pageLabel, type Firmware } from '@/lib/symbols'
import { cn } from '@/lib/utils'

import { BACKDROPS, SCALES, type GlyphTableState } from '../hooks/useGlyphTable'

interface GlyphToolbarProps {
  table: GlyphTableState
  firmware: Firmware
  /** The number of pages in the font. */
  pages: number
}

export function GlyphToolbar({ table, firmware, pages }: GlyphToolbarProps) {
  return (
    <>
      {pages > 1 && (
        <Tabs value={String(table.page)} onValueChange={(value) => table.changePage(Number(value))}>
          <TabsList aria-label="Font page">
            {Array.from({ length: pages }, (_, index) => (
              <TabsTrigger key={index} value={String(index)} className="px-2.5">
                {pageLabel(firmware, index, pages)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      <div className="relative w-full sm:w-40 lg:w-56">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search glyphs"
          placeholder="Battery or 0x90"
          value={table.query}
          onChange={(event) => table.setQuery(event.target.value)}
          className="pl-8"
        />
      </div>

      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        aria-label="Zoom"
        value={String(table.scale)}
        onValueChange={(value) => value && table.setScale(Number(value))}
      >
        {SCALES.map((value) => (
          <ToggleGroupItem key={value} value={String(value)}>
            {value}×
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <ToggleGroup
        type="single"
        spacing={1}
        aria-label="Background"
        className="bg-muted/50"
        value={table.backdrop}
        onValueChange={(value) => value && table.setBackdrop(value)}
      >
        {BACKDROPS.map(({ className, label }) => (
          <Hint key={className} text={label}>
            <ToggleGroupItem value={className} aria-label={label} className="aria-checked:bg-muted">
              <span className={cn(className, 'size-4 rounded-sm')} />
            </ToggleGroupItem>
          </Hint>
        ))}
      </ToggleGroup>
    </>
  )
}
