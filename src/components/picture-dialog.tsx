import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckField, ColorField, EffectField, SliderField } from '@/components/fields'
import { FileDrop } from '@/components/file-drop'
import { IconPicker } from '@/components/icon-picker'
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
import { useMark } from '@/hooks/use-mark'
import { pageColors, type FontDesign } from '@/lib/edit/design'
import type { GlyphChanges } from '@/lib/edit/history'
import type { IconStyle } from '@/lib/edit/icon-packs'
import {
  loadImage,
  pictureArea,
  placePicture,
  placeSet,
  type PictureSource,
  type PictureStyle,
} from '@/lib/edit/picture'
import { markSet } from '@/lib/edit/redraw-graphics'
import { DEFAULT_EFFECT } from '@/lib/edit/render'
import { FontError, GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import { glyphSet, glyphTitle, hasColorPages, symbolCode, type Firmware } from '@/lib/symbols'
import { formatPercent } from '@/lib/utils'

const SET_NAMES = { arrow: 'direction arrows', battery: 'battery levels' }
const pageOf = (index: number) => Math.floor(index / GLYPHS_PER_PAGE)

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

interface AreaCanvasProps {
  font: OsdFont
  indexes: number[]
  columns: number
  changes: GlyphChanges
}

/** Shows the edited glyphs side by side with lines between them. */
function AreaCanvas({ font, indexes, columns, changes }: AreaCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = font.tile
  const rows = Math.ceil(indexes.length / columns)

  useEffect(() => {
    const context = ref.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    for (const [offset, index] of indexes.entries()) {
      const pixels = changes.get(index) ?? font.glyphs[index]
      if (!pixels) continue
      const image = new ImageData(new Uint8ClampedArray(pixels), width, height)
      context.putImageData(image, (offset % columns) * width, Math.floor(offset / columns) * height)
    }
  }, [font, changes, indexes, columns, width, height])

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

/** Sets are shown in one row, or in two when they are long. */
const setColumns = (count: number) => (count > 9 ? Math.ceil(count / 2) : count)

type SourceTab = 'mark' | 'image' | 'icons'

interface PictureDialogProps {
  font: OsdFont
  firmware: Firmware
  index: number
  onApply: (changes: GlyphChanges, design?: FontDesign) => void
  onClose: () => void
}

export function PictureDialog({ font, firmware, index, onApply, onClose }: PictureDialogProps) {
  const [area, setArea] = useState(() => pictureArea(firmware, index))
  const [source, setSource] = useState<PictureSource | null>(null)
  const [style, setStyle] = useState(IMAGE_STYLE)
  const drawnStyle = font.design?.graphics?.icons?.id
  const [iconStyle, setIconStyle] = useState<IconStyle>(drawnStyle ?? 'outline')
  const [onAllPages, setOnAllPages] = useState(true)
  const [onWholeSet, setOnWholeSet] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const hasPages = hasColorPages(firmware, pageCount(font))
  const ownColor = hasPages && pageOf(index) > 0 ? pageColors(font)[pageOf(index)] : '#ffffff'
  const set = useMemo(() => glyphSet(firmware, index), [firmware, index])
  const marks = useMemo(() => markSet(font, firmware, index), [font, firmware, index])
  const [tab, setTab] = useState<SourceTab>(marks ? 'mark' : set ? 'icons' : 'image')
  const mark = useMark(font, firmware, index, marks)
  const { redraw } = mark
  const isMark = tab === 'mark'

  const isSingle = area.columns === 1 && area.rows === 1
  const states = source?.kind === 'icon' && isSingle ? source.states : undefined
  const iconAt = set && states?.kind === set.kind ? states.at : undefined
  const everyPage = hasPages && onAllPages
  const pictureChanges = useMemo<GlyphChanges>(() => {
    if (!source) return new Map()
    if (set && iconAt && onWholeSet) return placeSet(font, iconAt, set, style, everyPage)
    return placePicture(font, source, area, style, everyPage)
  }, [font, source, area, style, everyPage, iconAt, onWholeSet, set])
  const markChanges = useMemo<GlyphChanges>(() => {
    if (!isMark || !redraw) return new Map()
    return redraw((other) => {
      const isOnPage = !hasPages || onAllPages || pageOf(other) === pageOf(index)
      const isChosen = symbolCode(firmware, other) === symbolCode(firmware, index)
      return isOnPage && (onWholeSet || isChosen)
    })
  }, [isMark, redraw, hasPages, onAllPages, onWholeSet, firmware, index])
  const changes = isMark ? markChanges : pictureChanges

  const wholeSet = isMark ? marks?.indexes : iconAt && set?.glyphs.map((glyph) => glyph.index)
  const setName = isMark ? `glyphs of the ${marks?.part}` : set && SET_NAMES[set.kind]
  const shown = useMemo(() => {
    if (wholeSet && onWholeSet) return { indexes: wholeSet, columns: setColumns(wholeSet.length) }
    if (isMark) return { indexes: [index], columns: 1 }
    const { first, columns, rows } = area
    return { indexes: Array.from({ length: columns * rows }, (_, i) => first + i), columns }
  }, [wholeSet, onWholeSet, isMark, index, area])

  const apply = () => {
    const isEverywhere = onWholeSet && (!hasPages || onAllPages)
    onApply(changes, isMark && isEverywhere ? mark.design : undefined)
  }

  const update = (patch: Partial<PictureStyle>) => setStyle((current) => ({ ...current, ...patch }))
  const choose = (next: PictureSource) => {
    if (next.kind !== source?.kind)
      setStyle(next.kind === 'icon' ? { ...ICON_STYLE, color: ownColor } : IMAGE_STYLE)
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

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {isMark && onWholeSet
              ? `Replace the ${marks?.part}`
              : `Replace ${glyphTitle(firmware, isMark ? index : area.first)}`}
          </DialogTitle>
          <DialogDescription>
            {wholeSet && onWholeSet
              ? `${isMark ? `The ${marks?.part}` : 'This set'} is made of ${wholeSet.length} glyphs.`
              : isSingle || isMark
                ? `One glyph is ${font.tile.width} × ${font.tile.height} px.`
                : `This picture is made of ${area.columns} × ${area.rows} glyphs, ${area.columns * font.tile.width} × ${area.rows * font.tile.height} px.`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <AreaCanvas font={font} {...shown} changes={changes} />
            <Tabs value={tab} onValueChange={(value) => setTab(value as SourceTab)}>
              <TabsList aria-label="Picture source" className="mb-2">
                {marks && (
                  <TabsTrigger value="mark" className="px-2.5 capitalize">
                    {marks.part}
                  </TabsTrigger>
                )}
                <TabsTrigger value="image" className="px-2.5">
                  Your image
                </TabsTrigger>
                <TabsTrigger value="icons" className="px-2.5">
                  Icon library
                </TabsTrigger>
              </TabsList>
              {marks && <TabsContent value="mark">{mark.field}</TabsContent>}
              <TabsContent value="image" className="space-y-2">
                <FileDrop accept="image/*,.svg" hint="PNG, SVG, JPEG or WebP" onFiles={upload}>
                  {source?.kind === 'image' ? source.name : 'Choose an image or drop it here'}
                </FileDrop>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </TabsContent>
              <TabsContent value="icons">
                <IconPicker
                  selected={source?.kind === 'icon' ? source.name : null}
                  drawn={typeof drawnStyle === 'object' ? drawnStyle : null}
                  style={iconStyle}
                  first={set?.kind}
                  onStyleChange={setIconStyle}
                  onSelect={(icon) => choose({ kind: 'icon', ...icon })}
                />
              </TabsContent>
            </Tabs>
          </div>

          <fieldset
            disabled={isMark ? !redraw : !source}
            className="min-w-0 space-y-5 disabled:opacity-50"
          >
            {!isMark && (
              <>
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
              </>
            )}
            <EffectField
              value={isMark ? mark.effect : style.effect}
              onChange={isMark ? mark.setEffect : (effect) => update({ effect })}
            />
            {!isMark && (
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
            )}
            {wholeSet && (
              <CheckField checked={onWholeSet} onChange={setOnWholeSet}>
                Replace all {wholeSet.length} {setName}
              </CheckField>
            )}
            {hasPages && (
              <CheckField checked={onAllPages} onChange={setOnAllPages}>
                Replace on all four color pages
              </CheckField>
            )}
            {!isMark && (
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
            )}
          </fieldset>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={changes.size === 0} onClick={apply}>
            Replace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
