import { useEffect, useMemo, useRef, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { CheckField, ColorField, EffectField, SliderField } from '@/components/fields'
import { FileDrop } from '@/components/file-drop'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { GlyphChanges } from '@/lib/edit/history'
import { loadIcons, type IconNode, type IconSet } from '@/lib/edit/icons'
import {
  loadImage,
  pictureArea,
  placePicture,
  type PictureArea,
  type PictureSource,
  type PictureStyle,
} from '@/lib/edit/picture'
import { DEFAULT_EFFECT } from '@/lib/edit/render'
import { FontError, GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import { glyphTitle, hasColorPages, type Firmware } from '@/lib/symbols'
import { cn, formatPercent } from '@/lib/utils'

const SUGGESTED_ICONS =
  'battery battery-full battery-low battery-charging zap plug wifi signal antenna radio-tower satellite house map-pin navigation compass route flag mountain gauge fan drone plane wind thermometer clock timer hourglass video camera circle-dot crosshair triangle-exclamation-point skull rocket heart star shield lock power cpu hard-drive activity arrow-up arrow-down move-vertical rotate-cw rotate-ccw'.split(
    ' ',
  )
const MAX_RESULTS = 150
const MAX_COLUMNS = 24
const MAX_ROWS = 8

const ICON_STYLE: PictureStyle = {
  scale: 0.9,
  offsetX: 0,
  offsetY: 0,
  color: '#ffffff',
  effect: DEFAULT_EFFECT,
}
const IMAGE_STYLE: PictureStyle = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  color: null,
  effect: { ...DEFAULT_EFFECT, size: 0 },
}

function IconImage({ node }: { node: IconNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      {node.map(([Tag, attributes], i) => {
        const Element = Tag as 'path'
        return <Element key={i} {...attributes} />
      })}
    </svg>
  )
}

interface IconPickerProps {
  selected: string | null
  onSelect: (name: string, node: IconNode) => void
}

function IconPicker({ selected, onSelect }: IconPickerProps) {
  const [icons, setIcons] = useState<IconSet | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let isCurrent = true
    loadIcons().then(
      (set) => isCurrent && setIcons(set),
      () => isCurrent && setFailed(true),
    )
    return () => {
      isCurrent = false
    }
  }, [])

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const names = !icons
    ? []
    : words.length === 0
      ? SUGGESTED_ICONS.filter((name) => icons[name])
      : Object.keys(icons)
          .filter((name) => words.every((word) => name.includes(word)))
          .slice(0, MAX_RESULTS)

  return (
    <div className="space-y-3">
      <div className="relative">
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
      <div className="grid h-44 auto-rows-max grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1 overflow-y-auto">
        {icons &&
          names.map((name) => (
            <button
              key={name}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={name === selected}
              onClick={() => onSelect(name, icons[name])}
              className={cn(
                'grid h-9 cursor-pointer place-items-center rounded-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                name === selected && 'bg-muted text-primary ring-1 ring-primary',
              )}
            >
              <IconImage node={icons[name]} />
            </button>
          ))}
      </div>
      {failed && <p className="text-sm text-destructive">Could not load the icon library.</p>}
      {icons && names.length === 0 && (
        <p className="text-sm text-muted-foreground">No icons match “{query.trim()}”.</p>
      )}
    </div>
  )
}

interface AreaCanvasProps {
  font: OsdFont
  area: PictureArea
  changes: GlyphChanges
}

/** Shows the edited glyphs side by side with lines between them. */
function AreaCanvas({ font, area, changes }: AreaCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = font.tile
  const { first, columns, rows } = area

  useEffect(() => {
    const context = ref.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    for (let offset = 0; offset < columns * rows; offset++) {
      const pixels = changes.get(first + offset) ?? font.glyphs[first + offset]
      if (!pixels) continue
      const image = new ImageData(new Uint8ClampedArray(pixels), width, height)
      context.putImageData(image, (offset % columns) * width, Math.floor(offset / columns) * height)
    }
  }, [font, changes, first, columns, rows, width, height])

  return (
    <div className="flex h-56 items-center justify-center rounded-lg bg-muted/40 p-3">
      <div
        className="backdrop-checker relative max-h-full max-w-full"
        style={{
          aspectRatio: `${columns * width} / ${rows * height}`,
          height: columns > rows * 2.4 ? 'auto' : '100%',
          width: columns > rows * 2.4 ? '100%' : 'auto',
        }}
      >
        <canvas
          ref={ref}
          width={columns * width}
          height={rows * height}
          className="pixelated block size-full"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 border-t border-l border-primary/40"
          style={{
            backgroundImage:
              'linear-gradient(to left, color-mix(in oklab, var(--primary) 40%, transparent) 1px, transparent 1px), linear-gradient(to top, color-mix(in oklab, var(--primary) 40%, transparent) 1px, transparent 1px)',
            backgroundSize: `${100 / columns}% ${100 / rows}%`,
          }}
        />
      </div>
    </div>
  )
}

interface PictureDialogProps {
  font: OsdFont
  firmware: Firmware
  index: number
  onApply: (changes: GlyphChanges) => void
  onClose: () => void
}

export function PictureDialog({ font, firmware, index, onApply, onClose }: PictureDialogProps) {
  const [area, setArea] = useState(() => pictureArea(firmware, index))
  const [source, setSource] = useState<PictureSource | null>(null)
  const [style, setStyle] = useState(IMAGE_STYLE)
  const [onAllPages, setOnAllPages] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const hasPages = hasColorPages(firmware, pageCount(font))
  const changes = useMemo<GlyphChanges>(
    () => (source ? placePicture(font, source, area, style, hasPages && onAllPages) : new Map()),
    [font, source, area, style, hasPages, onAllPages],
  )

  const update = (patch: Partial<PictureStyle>) => setStyle((current) => ({ ...current, ...patch }))
  const choose = (next: PictureSource) => {
    if (next.kind !== source?.kind) setStyle(next.kind === 'icon' ? ICON_STYLE : IMAGE_STYLE)
    setSource(next)
  }
  const upload = async ([file]: File[]) => {
    if (!file) return
    setError(null)
    try {
      choose(await loadImage(file))
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'Could not read the image.')
    }
  }
  const resize = (key: 'columns' | 'rows', value: string, max: number) => {
    const count = Math.min(max, Math.max(1, Math.round(Number(value)) || 1))
    const next = { ...area, [key]: count }
    const lastOnPage = (Math.floor(area.first / GLYPHS_PER_PAGE) + 1) * GLYPHS_PER_PAGE
    const limit = firmware === 'inav' ? font.glyphs.length : lastOnPage
    if (next.first + next.columns * next.rows <= limit) setArea(next)
  }

  const isWide = area.columns > 1 || area.rows > 1

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Replace {glyphTitle(firmware, area.first)}</DialogTitle>
          <DialogDescription>
            {isWide
              ? `This picture is made of ${area.columns} × ${area.rows} glyphs, ${area.columns * font.tile.width} × ${area.rows * font.tile.height} px.`
              : `One glyph is ${font.tile.width} × ${font.tile.height} px.`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <AreaCanvas font={font} area={area} changes={changes} />
            <Tabs defaultValue="image">
              <TabsList aria-label="Picture source" className="mb-2">
                <TabsTrigger value="image" className="px-2.5">
                  Your image
                </TabsTrigger>
                <TabsTrigger value="icons" className="px-2.5">
                  Icon library
                </TabsTrigger>
              </TabsList>
              <TabsContent value="image" className="space-y-2">
                <FileDrop accept="image/*,.svg" hint="PNG, SVG, JPEG or WebP" onFiles={upload}>
                  {source?.kind === 'image' ? source.name : 'Choose an image or drop it here'}
                </FileDrop>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </TabsContent>
              <TabsContent value="icons">
                <IconPicker
                  selected={source?.kind === 'icon' ? source.name : null}
                  onSelect={(name, node) => choose({ kind: 'icon', name, node })}
                />
              </TabsContent>
            </Tabs>
          </div>

          <fieldset disabled={!source} className="min-w-0 space-y-5 disabled:opacity-50">
            <SliderField
              label="Size"
              value={style.scale}
              min={0.1}
              max={3}
              step={0.05}
              format={formatPercent}
              onChange={(scale) => update({ scale })}
            />
            <SliderField
              label="Horizontal position"
              value={style.offsetX}
              min={-12 * area.columns}
              max={12 * area.columns}
              step={0.5}
              onChange={(offsetX) => update({ offsetX })}
            />
            <SliderField
              label="Vertical position"
              value={style.offsetY}
              min={-18 * area.rows}
              max={18 * area.rows}
              step={0.5}
              onChange={(offsetY) => update({ offsetY })}
            />
            <EffectField value={style.effect} onChange={(effect) => update({ effect })} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {source?.kind === 'image' && (
                <CheckField
                  checked={style.color !== null}
                  onChange={(checked) => update({ color: checked ? '#ffffff' : null })}
                >
                  Recolor
                </CheckField>
              )}
              {style.color !== null && (
                <ColorField
                  isSmall
                  label="Color"
                  value={style.color}
                  onChange={(color) => update({ color })}
                />
              )}
            </div>
            {hasPages && (
              <CheckField checked={onAllPages} onChange={setOnAllPages}>
                Replace on all four color pages
              </CheckField>
            )}
            <div className="flex items-end gap-2">
              <label className="space-y-1.5 text-sm">
                <span>Glyphs across</span>
                <Input
                  type="number"
                  min={1}
                  max={MAX_COLUMNS}
                  value={area.columns}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => resize('columns', event.target.value, MAX_COLUMNS)}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>Glyphs down</span>
                <Input
                  type="number"
                  min={1}
                  max={MAX_ROWS}
                  value={area.rows}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => resize('rows', event.target.value, MAX_ROWS)}
                />
              </label>
            </div>
          </fieldset>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!source} onClick={() => onApply(changes)}>
            Replace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
