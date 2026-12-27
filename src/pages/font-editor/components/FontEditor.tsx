import { CopyIcon, DownloadIcon, ShapesIcon, TypeIcon } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { AppHeader } from '@/components/AppHeader'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePlaying } from '@/hooks/usePlaying'
import { useCloseWarning } from '@/hooks/useUnsavedWarning'
import type { FontDesign } from '@/lib/edit/design'
import type { GlyphChanges } from '@/lib/edit/history'
import { cleanName } from '@/lib/export'
import type { FontDocument } from '@/lib/font/recent'
import { pageCount, type FontFormat } from '@/lib/font/types'
import { osdPreviews } from '@/lib/osd/previews'
import { SECTIONS } from '@/lib/sections'
import type { Firmware } from '@/lib/symbols'

import { useFontHistory } from '../hooks/useFontHistory'
import { useGlyphTable } from '../hooks/useGlyphTable'

import { CopyDialog } from './CopyDialog'
import { ExportDialog } from './ExportDialog'
import { FirmwareSelect } from './FirmwareSelect'
import { GlyphInspector } from './GlyphInspector'
import { GlyphTable } from './GlyphTable'
import { GlyphToolbar } from './GlyphToolbar'
import { GraphicsDialog } from './GraphicsDialog'
import { OsdPreview } from './OsdPreview'
import { PictureDialog } from './PictureDialog'
import { PreviewToolbar } from './PreviewToolbar'
import { TextDialog } from './TextDialog'

const FORMAT_LABELS: Record<FontFormat, string> = {
  new: 'New font',
  avatar: 'Walksnail / wtfos PNG',
  hdzero: 'HDZero BMP',
  'wtfos-bin': 'wtfos BIN (legacy)',
}

type OpenDialog = 'text' | 'graphics' | 'picture' | 'copy' | 'copy-glyph' | 'export'

export type SaveState = 'saving' | 'saved' | 'failed'

interface FontEditorProps extends FontDocument {
  /** Shown above the editor. */
  children?: ReactNode
  saveState: SaveState
  onChange: (font: FontDocument) => void
  onRename: (name: string) => void
  /** Called before a link of the header leaves the page. */
  onLeave: (event: MouseEvent, path: string) => void
  /** Called with true while leaving the font would lose something. */
  onRiskChange: (isAtRisk: boolean) => void
}

/** Keeps the height of the toolbar in a variable of the viewer, so that others stick below it. */
function useToolbarHeight() {
  const viewer = useRef<HTMLElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = toolbar.current

    if (!element) {
      return
    }

    const observer = new ResizeObserver(() => {
      viewer.current?.style.setProperty('--toolbar-height', `${element.offsetHeight}px`)
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return { viewer, toolbar }
}

export function FontEditor(props: FontEditorProps) {
  const { name, children, saveState, onChange, onRename, onLeave, onRiskChange } = props
  const { history, font, canUndo, canRedo, dispatch } = useFontHistory(props.history)
  // A created font has no file until it is exported.
  const [exported, setExported] = useState(font.format === 'new' ? null : font)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [firmware, setFirmware] = useState<Firmware>(props.firmware)
  const [view, setView] = useState('preview')
  const [screenId, setScreenId] = useState('flight')
  const { isPlaying, togglePlaying } = usePlaying()
  const table = useGlyphTable(font, firmware)
  const { viewer, toolbar } = useToolbarHeight()

  const screens = osdPreviews(firmware)
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]

  const isUnsaved = font !== exported && saveState !== 'saved'
  const isAtRisk = isUnsaved && saveState === 'failed'

  useEffect(() => onChange({ name, firmware, history }), [name, firmware, history, onChange])
  useEffect(() => onRiskChange(isAtRisk), [isAtRisk, onRiskChange])
  useCloseWarning(isUnsaved)

  const apply = (changes: GlyphChanges, design?: FontDesign) => {
    dispatch({ type: 'apply', changes, design })
    setDialog(null)
  }

  const openGlyph = (index: number) => {
    flushSync(() => {
      table.select(index)
      table.setQuery('')
      setView('glyphs')
    })

    const glyph = viewer.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)

    glyph?.scrollIntoView({ block: 'center', inline: 'nearest' })
    glyph?.focus({ preventScroll: true })
  }

  const finishExport = (title: string) => {
    setExported(font)

    if (font.format === 'new' && title !== cleanName(name)) {
      onRename(title)
    }
  }

  const dialogProps = { font, firmware, onApply: apply, onClose: () => setDialog(null) }

  return (
    <>
      <AppHeader
        section={SECTIONS.font}
        title={name}
        badge={FORMAT_LABELS[font.format]}
        onRename={onRename}
        onLeave={onLeave}
      >
        <UndoButtons canUndo={canUndo} canRedo={canRedo} onStep={(type) => dispatch({ type })} />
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
      <main ref={viewer} className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        {children}
        <div
          ref={toolbar}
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
            <PreviewToolbar
              screens={screens}
              screenId={screen.id}
              isPlaying={isPlaying}
              onScreenChange={setScreenId}
              onTogglePlaying={togglePlaying}
            />
          ) : (
            <GlyphToolbar table={table} firmware={firmware} pages={pageCount(font)} />
          )}
        </div>

        {view === 'preview' ? (
          <OsdPreview
            font={font}
            firmware={firmware}
            preview={screen}
            isPlaying={isPlaying}
            onSelect={openGlyph}
          />
        ) : (
          <GlyphTable table={table} font={font} firmware={firmware}>
            <GlyphInspector
              font={font}
              original={history.past[0] ?? font}
              index={table.selected}
              firmware={firmware}
              backdrop={table.backdrop}
              isCompact={table.isCompact}
              onReplace={() => setDialog('picture')}
              onCopy={() => setDialog('copy-glyph')}
              onApply={apply}
            />
          </GlyphTable>
        )}
        {dialog === 'text' && <TextDialog {...dialogProps} />}
        {dialog === 'graphics' && <GraphicsDialog {...dialogProps} />}
        {dialog === 'picture' && <PictureDialog {...dialogProps} index={table.selected} />}
        {(dialog === 'copy' || dialog === 'copy-glyph') && (
          <CopyDialog
            {...dialogProps}
            selected={table.selected}
            initialMode={dialog === 'copy' ? 'groups' : 'one'}
          />
        )}
        {dialog === 'export' && (
          <ExportDialog {...dialogProps} name={name} onExported={finishExport} />
        )}
      </main>
    </>
  )
}
