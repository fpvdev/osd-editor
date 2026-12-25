import { SearchIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { loadIconLibrary, type IconLibrary, type LibraryIcon } from '@/lib/edit/iconLibrary'
import {
  ICON_PACKS,
  type IconDrawings,
  type IconPackId,
  type IconStyle,
} from '@/lib/edit/iconPacks'
import type { GlyphSet } from '@/lib/symbols'
import { cn } from '@/lib/utils'

const MAX_RESULTS = 150
const CUSTOM = 'custom'
const IMAGE_SIZE = 24
const PIXEL_RATIO = 2

function IconImage({ icon }: { icon: LibraryIcon }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const context = canvas.current?.getContext('2d')

    if (!context) {
      return
    }

    const { width, height, draw } = icon
    const size = IMAGE_SIZE * PIXEL_RATIO
    const scale = size / Math.max(width, height)

    context.reset()
    context.translate((size - width * scale) / 2, (size - height * scale) / 2)
    context.scale(scale, scale)
    context.fillStyle = '#ffffff'
    context.strokeStyle = '#ffffff'
    draw(context, true)
  }, [icon])

  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={IMAGE_SIZE * PIXEL_RATIO}
      height={IMAGE_SIZE * PIXEL_RATIO}
      className="size-6"
    />
  )
}

interface IconPickerProps {
  style: IconStyle
  /** Icons of this font that an assistant has drawn. */
  drawn: IconDrawings | null
  /** Name of the icon. */
  selected: string | null
  /** Icons that are shown before the others. */
  first?: GlyphSet['kind']
  onStyleChange: (style: IconStyle) => void
  onSelect: (icon: LibraryIcon) => void
}

export function IconPicker(props: IconPickerProps) {
  const { style, drawn, selected, first, onStyleChange, onSelect } = props
  const [library, setLibrary] = useState<IconLibrary | null>(null)
  const [failed, setFailed] = useState<IconStyle | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let isCurrent = true

    loadIconLibrary(style).then(
      (loaded) => isCurrent && setLibrary(loaded),
      () => isCurrent && setFailed(style),
    )

    return () => {
      isCurrent = false
    }
  }, [style])

  /** Keeps the chosen icon when the new style has it too. */
  const changeStyle = async (id: string) => {
    const next = id === CUSTOM && drawn ? drawn : (id as IconPackId)

    onStyleChange(next)

    if (!selected) {
      return
    }

    const loaded = await loadIconLibrary(next).catch(() => null)
    const same = loaded?.all.find(({ name }) => name === selected)

    if (same) {
      onSelect(same)
    }
  }

  const rank = ({ states }: LibraryIcon) => Number(first !== undefined && states?.kind === first)
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)

  const icons =
    words.length === 0
      ? library?.suggested.toSorted((a, b) => rank(b) - rank(a))
      : library?.all
          .filter(({ name }) => words.every((word) => name.includes(word)))
          .slice(0, MAX_RESULTS)

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search icons"
            placeholder="Search icons"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={typeof style === 'object' ? CUSTOM : style} onValueChange={changeStyle}>
          <SelectTrigger aria-label="Icon style" className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ICON_PACKS.map(({ id, label }) => (
              <SelectItem key={id} value={id}>
                {label}
              </SelectItem>
            ))}
            {drawn && <SelectItem value={CUSTOM}>From AI</SelectItem>}
          </SelectContent>
        </Select>
      </div>
      <div className="grid h-44 auto-rows-max grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1 overflow-y-auto p-0.5">
        {icons?.map((icon) => (
          <button
            key={icon.name}
            type="button"
            title={icon.name}
            aria-label={icon.name}
            aria-pressed={icon.name === selected}
            onClick={() => onSelect(icon)}
            className={cn(
              'grid h-9 cursor-pointer place-items-center rounded-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
              icon.name === selected && 'bg-muted ring-1 ring-primary',
            )}
          >
            <IconImage icon={icon} />
          </button>
        ))}
        {icons?.length === 0 && (
          <p className="col-span-full text-sm text-muted-foreground">
            No icons match “{query.trim()}”.
            {style !== 'outline' && ' The Outline style has many more.'}
          </p>
        )}
      </div>
      {failed === style && (
        <p className="text-sm text-destructive">Could not load the icon library.</p>
      )}
    </div>
  )
}
