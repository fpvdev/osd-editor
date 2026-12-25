import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  CopyIcon,
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  Redo2Icon,
  SearchIcon,
  ShapesIcon,
  TypeIcon,
  Undo2Icon,
} from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { CopyDialog } from '@/components/copy-dialog'
import { ExportDialog } from '@/components/export-dialog'
import { FirmwareSelect } from '@/components/firmware-select'
import { GlyphGrid } from '@/components/glyph-grid'
import { GlyphInspector } from '@/components/glyph-inspector'
import { GraphicsDialog } from '@/components/graphics-dialog'
import { OsdPreview } from '@/components/osd-preview'
import { PictureDialog } from '@/components/picture-dialog'
import { TextDialog } from '@/components/text-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useCompact } from '@/hooks/use-compact'
import { useFontHistory } from '@/hooks/use-font-history'
import type { FontDesign } from '@/lib/edit/design'
import type { GlyphChanges } from '@/lib/edit/history'
import { cleanName } from '@/lib/export'
import type { FontDocument } from '@/lib/font/recent'
import { GLYPHS_PER_PAGE, pageCount, type FontFormat } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import { SECTIONS } from '@/lib/sections'
import { glyphSymbols, pageLabel, symbolCode, symbolName, type Firmware } from '@/lib/symbols'
import { cn } from '@/lib/utils'

const BACKDROPS = [
  { className: 'backdrop-checker', label: 'Checkerboard' },
  { className: 'backdrop-sky', label: 'Sky' },
  { className: 'backdrop-field', label: 'Grass' },
  { className: 'backdrop-black', label: 'Black' },
]

const SCALES = [1, 1.5, 2, 3]
const PAGE_MAX_WIDTH = 1280
const SPACE_AROUND_GRID = 300
const SPACE_AROUND_COMPACT_GRID = 72

const gridColumns = (isCompact: boolean) => (isCompact ? 8 : 16)

function largestFittingScale(tileWidth: number, isCompact: boolean) {
  const available =
    Math.min(window.innerWidth, PAGE_MAX_WIDTH) -
    (isCompact ? SPACE_AROUND_COMPACT_GRID : SPACE_AROUND_GRID)
  const rowWidth = tileWidth * gridColumns(isCompact)
  return SCALES.findLast((scale) => scale * rowWidth <= available) ?? available / rowWidth
}

const FIRST_LETTER = 0x41

const FORMAT_LABELS: Record<FontFormat, string> = {
  new: 'New font',
  avatar: 'Walksnail / wtfos PNG',
  hdzero: 'HDZero BMP',
  'wtfos-bin': 'wtfos BIN (legacy)',
}

type OpenDialog = 'text' | 'graphics' | 'picture' | 'copy' | 'copy-glyph' | 'export'

interface HeaderButtonProps {
  label: string
  icon: ReactNode
  variant?: 'default' | 'outline'
  onClick: () => void
}

function HeaderButton({ label, icon, variant = 'outline', onClick }: HeaderButtonProps) {
  return (
    <Button variant={variant} size="sm" aria-label={label} title={label} onClick={onClick}>
      {icon}
      <span className="hidden lg:inline">{label}</span>
    </Button>
  )
}

export type SaveState = 'saving' | 'saved' | 'failed'

interface FontEditorProps extends FontDocument {
  /** Shown above the editor. */
  children?: ReactNode
  saveState: SaveState
  onChange: (font: FontDocument) => void
  onRename: (name: string) => void
  onHome: () => void
  /** Called with true while leaving the font would lose something. */
  onRiskChange: (isAtRisk: boolean) => void
}

export function FontEditor(props: FontEditorProps) {
  const { name, children, saveState, onChange, onRename, onHome, onRiskChange } = props
  const { history, font, canUndo, canRedo, dispatch } = useFontHistory(props.history)
  const original = history.past[0] ?? font
  // A created font has no file until it is exported.
  const [exported, setExported] = useState(font.format === 'new' ? null : font)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const isCompact = useCompact()
  const [firmware, setFirmware] = useState<Firmware>(props.firmware)
  const [view, setView] = useState('preview')
  const [screenId, setScreenId] = useState('flight')
  const [isPlaying, setIsPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [selected, setSelected] = useState(FIRST_LETTER)
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [backdrop, setBackdrop] = useState(BACKDROPS[0].className)
  const [chosenScale, setChosenScale] = useState<number | null>(null)
  const scale = chosenScale ?? largestFittingScale(font.tile.width, isCompact)

  const viewerRef = useRef<HTMLElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const toolbar = toolbarRef.current
    if (!toolbar) return
    const observer = new ResizeObserver(() => {
      viewerRef.current?.style.setProperty('--toolbar-height', `${toolbar.offsetHeight}px`)
    })
    observer.observe(toolbar)
    return () => observer.disconnect()
  }, [])

  useEffect(() => onChange({ name, firmware, history }), [name, firmware, history, onChange])

  const isUnsaved = font !== exported && saveState !== 'saved'
  const isAtRisk = isUnsaved && saveState === 'failed'
  useEffect(() => onRiskChange(isAtRisk), [isAtRisk, onRiskChange])
  useEffect(() => {
    if (!isUnsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isUnsaved])

  const apply = (changes: GlyphChanges, design?: FontDesign) => {
    dispatch({ type: 'apply', changes, design })
    setDialog(null)
  }
  const dialogProps = { font, firmware, onApply: apply, onClose: () => setDialog(null) }

  const screens = osdScreens(firmware)
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]
  const pages = pageCount(font)
  const search = query.trim().toLowerCase()

  const indices = useMemo(() => {
    const all = font.glyphs.map((_, index) => index)
    const onPage = all.slice(page * GLYPHS_PER_PAGE, (page + 1) * GLYPHS_PER_PAGE)
    if (!search) return onPage
    const code = search.match(/^0x([0-9a-f]{1,3})$/)
    return (firmware === 'inav' ? all : onPage).filter((index) =>
      code
        ? symbolCode(firmware, index) === parseInt(code[1], 16)
        : [symbolName(firmware, index), ...glyphSymbols(firmware, index).map((s) => s.constant)]
            .join(' ')
            .toLowerCase()
            .includes(search),
    )
  }, [font, firmware, page, search])

  const changePage = (next: number) => {
    setPage(next)
    setSelected((index) => next * GLYPHS_PER_PAGE + (index % GLYPHS_PER_PAGE))
  }

  const select = (index: number) => {
    setSelected(index)
    setPage(Math.floor(index / GLYPHS_PER_PAGE))
  }

  const openGlyph = (index: number) => {
    flushSync(() => {
      select(index)
      setQuery('')
      setView('glyphs')
    })
    const glyph = viewerRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)
    glyph?.scrollIntoView({ block: 'center', inline: 'nearest' })
    glyph?.focus({ preventScroll: true })
  }

  return (
    <>
      <AppHeader
        section={SECTIONS.font.label}
        title={name}
        badge={FORMAT_LABELS[font.format]}
        onRename={onRename}
        onHome={onHome}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Undo"
          title="Undo"
          disabled={!canUndo}
          onClick={() => dispatch({ type: 'undo' })}
        >
          <Undo2Icon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Redo"
          title="Redo"
          disabled={!canRedo}
          onClick={() => dispatch({ type: 'redo' })}
        >
          <Redo2Icon />
        </Button>
        <HeaderButton label="Typeface" icon={<TypeIcon />} onClick={() => setDialog('text')} />
        <HeaderButton
          label="Graphics"
          icon={<ShapesIcon />}
          onClick={() => setDialog('graphics')}
        />
        <HeaderButton
          label="Copy from font"
          icon={<CopyIcon />}
          onClick={() => setDialog('copy')}
        />
        <HeaderButton
          label="Export"
          icon={<DownloadIcon />}
          variant="default"
          onClick={() => setDialog('export')}
        />
      </AppHeader>
      <main ref={viewerRef} className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        {children}
        <div
          ref={toolbarRef}
          className="z-30 -mx-1 flex flex-wrap items-center gap-3 bg-background px-1 pb-4 md:tall:sticky md:top-14 md:-mt-4 md:pt-4"
        >
          <FirmwareSelect value={firmware} onChange={setFirmware} />

          <Tabs value={view} onValueChange={setView}>
            <TabsList aria-label="View">
              <TabsTrigger value="preview" className="px-2.5">
                OSD preview
              </TabsTrigger>
              <TabsTrigger value="glyphs" className="px-2.5">
                Glyphs
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {view === 'preview' ? (
            <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">
              <Button
                variant="outline"
                size="icon"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause' : 'Play'}
                onClick={() => setIsPlaying(!isPlaying)}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </Button>
              {isCompact ? (
                <Select value={screen.id} onValueChange={setScreenId}>
                  <SelectTrigger aria-label="OSD screen" className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {screens.map(({ id, label }) => (
                      <SelectItem key={id} value={id}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Tabs value={screen.id} onValueChange={setScreenId}>
                  <TabsList aria-label="OSD screen">
                    {screens.map(({ id, label }) => (
                      <TabsTrigger key={id} value={id} className="px-2.5">
                        {label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              )}
            </div>
          ) : (
            <>
              {pages > 1 && (
                <Tabs value={String(page)} onValueChange={(value) => changePage(Number(value))}>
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
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="pl-8"
                />
              </div>

              <ToggleGroup
                type="single"
                variant="outline"
                spacing={0}
                aria-label="Zoom"
                value={String(scale)}
                onValueChange={(value) => value && setChosenScale(Number(value))}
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
                value={backdrop}
                onValueChange={(value) => value && setBackdrop(value)}
              >
                {BACKDROPS.map(({ className, label }) => (
                  <ToggleGroupItem
                    key={className}
                    value={className}
                    aria-label={label}
                    title={label}
                  >
                    <span className={cn(className, 'size-4 rounded-sm')} />
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </>
          )}
        </div>

        {view === 'preview' ? (
          <OsdPreview
            font={font}
            firmware={firmware}
            screen={screen}
            isPlaying={isPlaying}
            onSelect={openGlyph}
          />
        ) : (
          <div className="flex flex-col gap-2 sm:gap-6 md:flex-row-reverse md:items-start md:justify-end">
            <div className="sticky top-14 z-20 -mx-1 bg-background px-1 py-3 sm:static sm:z-auto sm:p-0 md:sticky md:top-18 md:tall:top-[calc(3.5rem+var(--toolbar-height,4rem))] md:min-w-44 md:flex-1">
              <GlyphInspector
                font={font}
                original={original}
                index={selected}
                firmware={firmware}
                backdrop={backdrop}
                isCompact={isCompact}
                onReplace={() => setDialog('picture')}
                onCopy={() => setDialog('copy-glyph')}
                onApply={apply}
              />
            </div>
            <div className="min-w-0 overflow-x-auto p-0.5">
              {indices.length > 0 ? (
                <GlyphGrid
                  font={font}
                  indices={indices}
                  firmware={firmware}
                  selected={selected}
                  columns={gridColumns(isCompact)}
                  scale={scale}
                  backdrop={backdrop}
                  showAxes={!search}
                  onSelect={select}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No glyphs match “{query.trim()}”.</p>
              )}
            </div>
          </div>
        )}
        {dialog === 'text' && <TextDialog {...dialogProps} />}
        {dialog === 'graphics' && <GraphicsDialog {...dialogProps} />}
        {dialog === 'picture' && <PictureDialog {...dialogProps} index={selected} />}
        {(dialog === 'copy' || dialog === 'copy-glyph') && (
          <CopyDialog
            {...dialogProps}
            selected={selected}
            initialMode={dialog === 'copy' ? 'groups' : 'one'}
          />
        )}
        {dialog === 'export' && (
          <ExportDialog
            {...dialogProps}
            name={name}
            onExported={(title) => {
              setExported(font)
              if (font.format === 'new' && title !== cleanName(name)) onRename(title)
            }}
          />
        )}
      </main>
    </>
  )
}
