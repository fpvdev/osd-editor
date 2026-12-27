import { useMemo, useState } from 'react'

import { CheckField } from '@/components/Fields'
import { FontChoiceDialog } from '@/components/FontChoiceDialog'
import { FontSource } from '@/components/FontSource'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useFontChoice } from '@/hooks/useFontChoice'
import { copyGlyphs, GLYPH_GROUPS, matchGlyphs, type GlyphGroup } from '@/lib/edit/copy'
import { applyChanges, type GlyphChanges } from '@/lib/edit/history'
import { loadFiles, loadUrl, type LoadedFont } from '@/lib/font/load'
import { addRecent, loadRecent } from '@/lib/font/recent'
import { FontError, GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import { osdPreviews } from '@/lib/osd/previews'
import { glyphTitle, guessFirmware, pageLabel, type Firmware } from '@/lib/symbols'

import { useCompact } from '../hooks/useCompact'

import { FirmwareSelect } from './FirmwareSelect'
import { GlyphGrid } from './GlyphGrid'
import { OsdPreview } from './OsdPreview'

interface CopyDialogProps {
  font: OsdFont
  firmware: Firmware
  selected: number
  initialMode: 'one' | 'groups'
  onApply: (changes: GlyphChanges) => void
  onClose: () => void
}

export function CopyDialog(props: CopyDialogProps) {
  const { font, firmware, selected, initialMode, onApply, onClose } = props
  const isCompact = useCompact()
  const [source, setSource] = useState<LoadedFont | null>(null)
  const [sourceFirmware, setSourceFirmware] = useState<Firmware>(firmware)
  const [mode, setMode] = useState<string>(initialMode)
  const [groups, setGroups] = useState<ReadonlySet<GlyphGroup>>(new Set())
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { choose, fonts, answer } = useFontChoice()

  const load = async (promise: Promise<LoadedFont | null>) => {
    setIsLoading(true)
    setError(null)

    try {
      const loaded = await promise

      if (!loaded) {
        return setIsLoading(false)
      }

      addRecent(loaded)
      const guess = loaded.firmware ?? guessFirmware(loaded.name, loaded.font)

      setSource(loaded)
      setSourceFirmware(guess)

      if (guess === firmware && selected < loaded.font.glyphs.length) {
        setPicked(selected)
        setPage(Math.floor(selected / GLYPHS_PER_PAGE))
      }
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'The file is damaged or not a font.')
    }

    setIsLoading(false)
  }

  const changes = useMemo<GlyphChanges>(() => {
    if (!source) {
      return new Map()
    }

    if (mode === 'groups') {
      const from = { firmware: sourceFirmware, font: source.font }

      return copyGlyphs(font, source.font, matchGlyphs({ firmware, font }, from, groups))
    }

    return copyGlyphs(font, source.font, picked === null ? [] : [[selected, picked]])
  }, [source, mode, firmware, font, sourceFirmware, groups, picked, selected])

  const preview = useMemo(() => applyChanges(font, changes), [font, changes])

  const toggleGroup = (group: GlyphGroup, checked: boolean) =>
    setGroups((current) => {
      const next = new Set(current)

      if (checked) {
        next.add(group)
      } else {
        next.delete(group)
      }

      return next
    })

  const pages = source ? pageCount(source.font) : 0

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Copy from another font</DialogTitle>
          <DialogDescription className="break-all">
            {source ? source.name : 'Open the font you want to take glyphs from.'}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}

        {source ? (
          <>
            <Tabs value={mode} onValueChange={setMode}>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <FirmwareSelect value={sourceFirmware} onChange={setSourceFirmware} />
                <TabsList aria-label="What to copy">
                  <TabsTrigger value="one" className="px-2.5">
                    One glyph
                  </TabsTrigger>
                  <TabsTrigger value="groups" className="px-2.5">
                    Groups
                  </TabsTrigger>
                </TabsList>
                {mode === 'one' && pages > 1 && (
                  <Tabs value={String(page)} onValueChange={(value) => setPage(Number(value))}>
                    <TabsList aria-label="Source font page">
                      {Array.from({ length: pages }, (_, index) => (
                        <TabsTrigger key={index} value={String(index)} className="px-2.5">
                          {pageLabel(sourceFirmware, index, pages)}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                )}
              </div>

              <TabsContent value="one" className="space-y-3">
                <p className="text-muted-foreground">
                  Pick a glyph to put in place of{' '}
                  <span className="text-foreground">{glyphTitle(firmware, selected)}</span>.
                </p>
                <div className="max-h-[50svh] overflow-auto p-0.5">
                  <GlyphGrid
                    font={source.font}
                    indices={Array.from(
                      { length: GLYPHS_PER_PAGE },
                      (_, code) => page * GLYPHS_PER_PAGE + code,
                    )}
                    firmware={sourceFirmware}
                    selected={picked ?? -1}
                    columns={isCompact ? 8 : 16}
                    scale={(isCompact ? 32 : 36) / source.font.tile.width}
                    backdrop="backdrop-checker"
                    showAxes
                    onSelect={setPicked}
                  />
                </div>
              </TabsContent>

              <TabsContent value="groups" className="grid gap-4 md:grid-cols-[1fr_12rem]">
                <OsdPreview
                  font={preview}
                  firmware={firmware}
                  preview={osdPreviews(firmware)[0]}
                  isPlaying
                />
                <div className="space-y-3">
                  {GLYPH_GROUPS.map(({ id, label }) => (
                    <CheckField
                      key={id}
                      checked={groups.has(id)}
                      onChange={(checked) => toggleGroup(id, checked)}
                    >
                      {label}
                    </CheckField>
                  ))}
                  <p className="text-sm text-muted-foreground">
                    {changes.size > 0
                      ? `${changes.size} glyphs will be replaced.`
                      : 'Glyphs are matched by meaning.'}
                  </p>
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter>
              <Button variant="outline" onClick={() => setSource(null)} className="sm:mr-auto">
                Choose another font
              </Button>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button disabled={changes.size === 0} onClick={() => onApply(changes)}>
                Copy
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <FontSource
              disabled={isLoading}
              onFiles={(files) => files.length > 0 && load(loadFiles(files, choose))}
              onUrl={(url) => load(loadUrl(url, choose))}
              onRecent={(id) => load(loadRecent(id))}
            />
            <FontChoiceDialog fonts={fonts} onAnswer={answer} />
            {isLoading && <Spinner aria-label="Loading font" />}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
