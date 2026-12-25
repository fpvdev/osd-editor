import { DownloadIcon, HardDriveDownloadIcon, UsbIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { buildPackage, cleanName, download, exportFiles, type ExportTarget } from '@/lib/export'
import { toHdzero } from '@/lib/font/convert'
import { HD_TILE, pageCount, type OsdFont } from '@/lib/font/types'
import { CARD_SIGNS } from '@/lib/goggles/card'
import { describeExport, stepsBefore, waysFor, type WriteWay } from '@/lib/goggles/guide'
import { FIRMWARES, hasColorPages, type Firmware } from '@/lib/symbols'

import { useFontWriter } from '../hooks/useFontWriter'

import { CardAlert } from './CardAlert'
import { FirmwareSelect } from './FirmwareSelect'
import { FontSheet } from './FontSheet'
import { ResultAlert, type ExportResult } from './ResultAlert'

type Goggles = Exclude<ExportTarget, 'wtfos-bin'>

const GOGGLES: { id: Goggles; label: string }[] = [
  { id: 'walksnail', label: 'Walksnail' },
  { id: 'hdzero', label: 'HDZero' },
  { id: 'wtfos', label: 'wtfos' },
  { id: 'haloos', label: 'HaloOS' },
]

interface ExportDialogProps {
  name: string
  font: OsdFont
  firmware: Firmware
  onExported: (title: string) => void
  onClose: () => void
}

const labelOf = (firmware: Firmware) => FIRMWARES.find(({ id }) => id === firmware)?.label

function gogglesOf({ format }: OsdFont): Goggles {
  if (format === 'hdzero') {
    return 'hdzero'
  }

  return format === 'wtfos-bin' ? 'wtfos' : 'walksnail'
}

const WRITE_BUTTONS: Record<WriteWay, { label: string; icon: ReactNode }> = {
  usb: { label: 'Write to goggles', icon: <UsbIcon /> },
  card: { label: 'Write to card', icon: <HardDriveDownloadIcon /> },
}

interface FieldProps {
  label: string
  hint?: string
  children: ReactNode
}

function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="space-y-2">
      <label className="block space-y-2">
        <span className="block font-medium">{label}</span>
        {children}
      </label>
      {hint && <p className="text-xs text-pretty text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function ExportDialog({ name, font, firmware, onExported, onClose }: ExportDialogProps) {
  const [goggles, setGoggles] = useState(() => gogglesOf(font))
  /** The version of msp-osd on wtfos. */
  const [version, setVersion] = useState<'wtfos' | 'wtfos-bin'>('wtfos')
  const [title, setTitle] = useState(() => cleanName(name))
  /** The firmware whose font is replaced in the goggles. */
  const [replaced, setReplaced] = useState(firmware)
  const [isBuilding, setIsBuilding] = useState(false)
  const [result, setResult] = useState<ExportResult | null>(null)

  const target = goggles === 'wtfos' ? version : goggles
  const exported = useMemo(() => (target === 'hdzero' ? toHdzero(font) : font), [target, font])
  const pages = pageCount(font)
  const hasTwoPages = target === 'hdzero' || target === 'wtfos-bin'
  const exportedPages = hasTwoPages ? Math.min(pages, 2) : pages
  const files = exportFiles(target, replaced, cleanName(title), pages)

  const ways = waysFor(target)
  const steps = stepsBefore(target, ways)

  const { writingWay, write, doubtful, writeAnyway, forgetCard } = useFontWriter({
    font,
    name: cleanName(title),
    firmware: replaced,
    onResult: setResult,
    onWritten: () => onExported(cleanName(title)),
  })

  const colorNote = hasColorPages(replaced, pages)
    ? 'To get message colors, run “set displayport_msp_fonts = 0,1,2,3” in the Betaflight CLI.'
    : null

  const note = {
    walksnail: ways.includes('card')
      ? 'Writing keeps the other fonts on the card. The ZIP has only this one in its font_update.ini.'
      : 'If the card already has fonts, add the new entry to its font_update.ini.',
    hdzero: [
      pages > 2 && 'HDZero reads two pages, so the other pages are left out.',
      'HDZero cannot show half-transparent pixels, so soft edges and shadows look sharper.',
      `The files replace the ${labelOf(replaced)} font on the card.`,
    ]
      .filter(Boolean)
      .join(' '),
    wtfos: colorNote,
    'wtfos-bin':
      pages > 2 ? 'This version reads two pages, so the other pages are left out.' : null,
    haloos: colorNote,
  }[target]

  const save = () => {
    setIsBuilding(true)

    setTimeout(() => {
      try {
        const fileName = `${cleanName(title)}_${goggles}.zip`

        download(
          buildPackage(target, font, replaced, cleanName(title)),
          fileName,
          'application/zip',
        )

        onExported(cleanName(title))
      } catch {
        setResult({ title: 'The ZIP was not made', details: 'Try again or reload the page.' })
      }

      setIsBuilding(false)
    }, 50)
  }

  const isWriting = writingWay !== null
  const isBusy = isBuilding || isWriting

  return (
    <Dialog open onOpenChange={(open) => !open && !isWriting && onClose()}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-2xl lg:max-w-4xl short:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export for {labelOf(firmware)}</DialogTitle>
          <DialogDescription className="pr-6">{describeExport(target, ways)}</DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="Goggles"
          value={goggles}
          disabled={isWriting}
          onValueChange={(value) => {
            if (value) {
              setGoggles(value as Goggles)
            }
          }}
          className="w-full"
        >
          {GOGGLES.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id} className="flex-1">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {/* The height is fixed, so the dialog does not jump between the goggles. */}
        <div className="-mx-4 grid h-160 min-h-0 content-start gap-x-6 gap-y-4 overflow-y-auto px-4 pb-1 sm:h-90 sm:grid-cols-[1fr_15rem] sm:grid-rows-[auto_1fr] lg:grid-cols-[1fr_18rem] short:grid-cols-[1fr_16rem]">
          <FontSheet font={exported} firmware={firmware} pages={exportedPages} />

          <div className="space-y-4 sm:row-span-2">
            <Field label="Font name">
              <Input
                value={title}
                maxLength={32}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>

            {goggles === 'wtfos' && (
              <Field label="msp-osd version">
                <Select
                  value={version}
                  disabled={isWriting}
                  onValueChange={(next) => setVersion(next as typeof version)}
                >
                  <SelectTrigger aria-label="msp-osd version" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="wtfos">0.12 or newer (PNG)</SelectItem>
                    <SelectItem value="wtfos-bin">0.7 – 0.11 (BIN)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}

            {goggles !== 'walksnail' && (
              <Field label="Use for" hint="Which font in the goggles to replace.">
                <FirmwareSelect
                  value={replaced}
                  disabled={isWriting}
                  onChange={setReplaced}
                  className="w-full"
                />
              </Field>
            )}

            {steps.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-medium">Before writing</h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-pretty text-muted-foreground">
                  {steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs text-muted-foreground">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono break-all">
              {files.map(({ path, tile }) => (
                <li key={path}>
                  {path} <span className="font-sans">({tile === HD_TILE ? '720p' : '1080p'})</span>
                </li>
              ))}
              {target === 'walksnail' && <li>userfont/font_update.ini</li>}
            </ul>
            {note && <p className="text-pretty">{note}</p>}
          </div>
        </div>

        {/* The key stops the buttons from fading between their styles. */}
        <DialogFooter key={ways.join()}>
          <Button
            variant="outline"
            disabled={isWriting}
            onClick={onClose}
            className="max-sm:hidden"
          >
            Close
          </Button>
          <Button
            variant={ways.length > 0 ? 'outline' : 'default'}
            disabled={isBusy}
            onClick={save}
          >
            {isBuilding ? <Spinner /> : <DownloadIcon />}
            Download ZIP
          </Button>
          {ways.map((way, index) => (
            <Button
              key={way}
              variant={index === ways.length - 1 ? 'default' : 'outline'}
              disabled={isBusy}
              onClick={() => void write(way, target)}
            >
              {way === writingWay ? <Spinner /> : WRITE_BUTTONS[way].icon}
              {WRITE_BUTTONS[way].label}
            </Button>
          ))}
        </DialogFooter>

        {result && <ResultAlert result={result} onClose={() => setResult(null)} />}

        {doubtful && (
          <CardAlert
            name={doubtful.card.name}
            missing={CARD_SIGNS[doubtful.target]}
            onChooseAgain={() => void write('card', doubtful.target)}
            onWrite={() => void writeAnyway()}
            onClose={forgetCard}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
