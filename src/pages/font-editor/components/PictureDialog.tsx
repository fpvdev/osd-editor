import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { CheckField, EffectField } from '@/components/Fields'
import { FileDrop } from '@/components/FileDrop'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { pageColors, type FontDesign } from '@/lib/edit/design'
import type { GlyphChanges } from '@/lib/edit/history'
import type { IconStyle } from '@/lib/edit/iconPacks'
import {
  loadImage,
  pictureArea,
  placePicture,
  placeSet,
  type PictureArea,
  type PictureSource,
  type PictureStyle,
} from '@/lib/edit/picture'
import { markSet, type MarkSet } from '@/lib/edit/redrawGraphics'
import { DEFAULT_EFFECT } from '@/lib/edit/render'
import {
  FontError,
  GLYPHS_PER_PAGE,
  pageCount,
  type OsdFont,
  type TileSize,
} from '@/lib/font/types'
import {
  glyphSet,
  glyphTitle,
  hasColorPages,
  symbolCode,
  type Firmware,
  type GlyphSet,
} from '@/lib/symbols'

import { useMark } from '../hooks/useMark'

import { IconPicker } from './IconPicker'
import { PictureFields } from './PictureFields'

const SET_NAMES = { arrow: 'direction arrows', battery: 'battery levels' }
const pageOf = (index: number) => Math.floor(index / GLYPHS_PER_PAGE)

const ONE_GLYPH: PictureArea = { first: 0, columns: 1, rows: 1 }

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

    if (!context) {
      return
    }

    context.clearRect(0, 0, context.canvas.width, context.canvas.height)

    for (const [offset, index] of indexes.entries()) {
      const pixels = changes.get(index) ?? font.glyphs[index]

      if (!pixels) {
        continue
      }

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

function firstTab(marks: MarkSet | null, set: GlyphSet | null): SourceTab {
  if (marks) {
    return 'mark'
  }

  return set ? 'icons' : 'image'
}

const isSingle = ({ columns, rows }: PictureArea) => columns === 1 && rows === 1

/** Some icons can draw every glyph of a set, such as an arrow that turns. */
function iconForSet(source: PictureSource | null, set: GlyphSet | null) {
  if (source?.kind !== 'icon' || !set) {
    return undefined
  }

  return source.states?.kind === set.kind ? source.states.at : undefined
}

function describeArea(area: PictureArea, { width, height }: TileSize) {
  if (isSingle(area)) {
    return `One glyph is ${width} × ${height} px.`
  }

  const { columns, rows } = area
  const size = `${columns * width} × ${rows * height} px`

  return `This picture is made of ${columns} × ${rows} glyphs, ${size}.`
}

interface ReplaceHeaderProps {
  /** The mark that the glyph belongs to, such as the horizon. */
  part?: string
  /** The number of glyphs when all of them are replaced. */
  setSize?: number
  glyph: string
  area: PictureArea
  tile: TileSize
}

function ReplaceHeader({ part, setSize, glyph, area, tile }: ReplaceHeaderProps) {
  const setName = part ? `The ${part}` : 'This set'

  return (
    <DialogHeader>
      <DialogTitle>Replace {part && setSize ? `the ${part}` : glyph}</DialogTitle>
      <DialogDescription>
        {setSize ? `${setName} is made of ${setSize} glyphs.` : describeArea(area, tile)}
      </DialogDescription>
    </DialogHeader>
  )
}

interface SourceTabsProps {
  tab: SourceTab
  onTabChange: (tab: SourceTab) => void
  source: PictureSource | null
  onChoose: (source: PictureSource) => void
  marks: MarkSet | null
  markField: ReactNode
  set: GlyphSet | null
  /** The icons that the font has now. */
  drawnStyle?: IconStyle
}

function SourceTabs(props: SourceTabsProps) {
  const { tab, onTabChange, source, onChoose, marks, markField, set, drawnStyle } = props
  const [iconStyle, setIconStyle] = useState<IconStyle>(drawnStyle ?? 'outline')
  const [error, setError] = useState<string | null>(null)

  const upload = async ([file]: File[]) => {
    if (!file) {
      return
    }

    setError(null)

    try {
      onChoose(await loadImage(file))
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'Could not read the image.')
    }
  }

  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(value as SourceTab)}>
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
      {marks && <TabsContent value="mark">{markField}</TabsContent>}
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
          onSelect={(icon) => onChoose({ kind: 'icon', ...icon })}
        />
      </TabsContent>
    </Tabs>
  )
}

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
  const [onAllPages, setOnAllPages] = useState(true)
  const [onWholeSet, setOnWholeSet] = useState(true)

  const hasPages = hasColorPages(firmware, pageCount(font))
  const ownColor = hasPages && pageOf(index) > 0 ? pageColors(font)[pageOf(index)] : '#ffffff'
  const set = useMemo(() => glyphSet(firmware, index), [firmware, index])
  const marks = useMemo(() => markSet(font, firmware, index), [font, firmware, index])
  const [tab, setTab] = useState(() => firstTab(marks, set))
  const mark = useMark(font, firmware, index, marks)
  const { redraw } = mark
  const isMark = tab === 'mark'

  const iconAt = isSingle(area) ? iconForSet(source, set) : undefined
  const onOtherPages = hasPages && onAllPages
  const isEveryPage = !hasPages || onAllPages

  const pictureChanges = useMemo<GlyphChanges>(() => {
    if (!source) {
      return new Map()
    }

    if (set && iconAt && onWholeSet) {
      return placeSet(font, iconAt, set, style, onOtherPages)
    }

    return placePicture(font, source, area, style, onOtherPages)
  }, [font, source, area, style, onOtherPages, iconAt, onWholeSet, set])

  const markChanges = useMemo<GlyphChanges>(() => {
    if (!isMark || !redraw) {
      return new Map()
    }

    return redraw((other) => {
      const isOnPage = isEveryPage || pageOf(other) === pageOf(index)
      const isChosen = symbolCode(firmware, other) === symbolCode(firmware, index)

      return isOnPage && (onWholeSet || isChosen)
    })
  }, [isMark, redraw, isEveryPage, onWholeSet, firmware, index])

  const changes = isMark ? markChanges : pictureChanges

  const wholeSet = isMark ? marks?.indexes : iconAt && set?.glyphs.map((glyph) => glyph.index)
  const setName = isMark ? `glyphs of the ${marks?.part}` : set && SET_NAMES[set.kind]

  const shown = useMemo(() => {
    if (wholeSet && onWholeSet) {
      return { indexes: wholeSet, columns: setColumns(wholeSet.length) }
    }

    if (isMark) {
      return { indexes: [index], columns: 1 }
    }

    const { first, columns, rows } = area

    return { indexes: Array.from({ length: columns * rows }, (_, i) => first + i), columns }
  }, [wholeSet, onWholeSet, isMark, index, area])

  const apply = () => {
    onApply(changes, isMark && onWholeSet && isEveryPage ? mark.design : undefined)
  }

  const update = (patch: Partial<PictureStyle>) => setStyle((current) => ({ ...current, ...patch }))

  const choose = (next: PictureSource) => {
    if (next.kind !== source?.kind) {
      setStyle(next.kind === 'icon' ? { ...ICON_STYLE, color: ownColor } : IMAGE_STYLE)
    }

    setSource(next)
  }

  const resize = (size: Partial<PictureArea>) => {
    const next = { ...area, ...size }
    const lastOnPage = (Math.floor(area.first / GLYPHS_PER_PAGE) + 1) * GLYPHS_PER_PAGE
    const limit = firmware === 'inav' ? font.glyphs.length : lastOnPage

    if (next.first + next.columns * next.rows <= limit) {
      setArea(next)
    }
  }

  const scopeFields = (
    <>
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
    </>
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <ReplaceHeader
          part={isMark ? marks?.part : undefined}
          setSize={onWholeSet ? wholeSet?.length : undefined}
          glyph={glyphTitle(firmware, isMark ? index : area.first)}
          area={isMark ? ONE_GLYPH : area}
          tile={font.tile}
        />

        <div className="grid gap-6 md:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <AreaCanvas font={font} {...shown} changes={changes} />
            <SourceTabs
              tab={tab}
              onTabChange={setTab}
              source={source}
              onChoose={choose}
              marks={marks}
              markField={mark.field}
              set={set}
              drawnStyle={font.design?.graphics?.icons?.id}
            />
          </div>

          <fieldset
            disabled={isMark ? !redraw : !source}
            className="min-w-0 space-y-5 disabled:opacity-50"
          >
            {isMark ? (
              <>
                <EffectField value={mark.effect} onChange={mark.setEffect} />
                {scopeFields}
              </>
            ) : (
              <PictureFields
                kind={source?.kind}
                style={style}
                area={area}
                onChange={update}
                onResize={resize}
              >
                {scopeFields}
              </PictureFields>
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
