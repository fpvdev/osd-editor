import { DownloadIcon, UsbIcon } from 'lucide-react'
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
import {
  buildPackage,
  cleanName,
  download,
  exportFiles,
  haloOsFiles,
  type ExportTarget,
} from '@/lib/export'
import { toHdzero } from '@/lib/font/convert'
import { HD_TILE, pageCount, type OsdFont } from '@/lib/font/types'
import { canUseUsb } from '@/lib/goggles/usb'
import { osdScreens } from '@/lib/osd'
import { FIRMWARES, hasColorPages, type Firmware } from '@/lib/symbols'

import { useGoggles } from '../hooks/useGoggles'

import { FirmwareSelect } from './FirmwareSelect'
import { OsdPreview } from './OsdPreview'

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

function descriptionOf(goggles: Goggles) {
  if (goggles !== 'haloos') {
    return 'Unpack the ZIP into the root of the goggles SD card.'
  }

  return canUseUsb()
    ? 'Write the font to the goggles over USB, or load the files of the ZIP with the Halo app.'
    : 'Open this page in Chrome or Edge to write the font over USB, or load the files of the ZIP with the Halo app.'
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
  const [error, setError] = useState<string | null>(null)
  const usb = useGoggles()

  const target = goggles === 'wtfos' ? version : goggles
  const preview = useMemo(() => (target === 'hdzero' ? toHdzero(font) : font), [target, font])
  const pages = pageCount(font)
  const files = exportFiles(target, replaced, cleanName(title), pages)

  const colorNote = hasColorPages(replaced, pages)
    ? 'To get message colors, run “set displayport_msp_fonts = 0,1,2,3” in the Betaflight CLI.'
    : null

  const note = {
    walksnail: 'If the card already has fonts, add the new entry to its font_update.ini.',
    hdzero:
      pages > 2
        ? 'HDZero has no translucency and reads two pages, so the other pages are left out.'
        : 'HDZero has no translucency.',
    wtfos: colorNote,
    'wtfos-bin':
      pages > 2 ? 'This version reads two pages, so the other pages are left out.' : null,
    haloos: colorNote,
  }[target]

  const save = () => {
    setIsBuilding(true)
    setError(null)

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
        setError('Could not build the files. Try again or reload the page.')
      }

      setIsBuilding(false)
    }, 50)
  }

  const writeToGoggles = async () => {
    if (await usb.write(replaced, () => haloOsFiles(font, replaced))) {
      onExported(cleanName(title))
    }
  }

  const canWrite = goggles === 'haloos' && canUseUsb()
  const isBusy = isBuilding || usb.isWriting

  return (
    <Dialog open onOpenChange={(open) => !open && !usb.isWriting && onClose()}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-2xl lg:max-w-4xl short:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export for {labelOf(firmware)}</DialogTitle>
          <DialogDescription className="pr-6">{descriptionOf(goggles)}</DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="Goggles"
          value={goggles}
          disabled={usb.isWriting}
          onValueChange={(value) => {
            if (value) {
              setGoggles(value as Goggles)
              usb.reset()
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
        <div className="-mx-4 grid h-160 min-h-0 content-start gap-x-6 gap-y-4 overflow-y-auto px-4 pb-1 sm:h-84 sm:grid-cols-[1fr_15rem] sm:grid-rows-[auto_1fr] lg:h-100 lg:grid-cols-[1fr_18rem] short:h-80 short:grid-cols-[1fr_16rem]">
          <OsdPreview
            font={preview}
            firmware={firmware}
            screen={osdScreens(firmware)[0]}
            isPlaying={false}
          />

          <div className="space-y-4 sm:row-span-2">
            <Field label="Font name">
              <Input
                value={title}
                maxLength={32}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>

            {goggles === 'wtfos' && (
              <Field label="msp-osd version" hint="Before 0.12 it reads BIN files instead of PNG.">
                <Select
                  value={version}
                  onValueChange={(next) => setVersion(next as typeof version)}
                >
                  <SelectTrigger aria-label="msp-osd version" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="wtfos">0.12 or newer</SelectItem>
                    <SelectItem value="wtfos-bin">0.7 – 0.11</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}

            {goggles !== 'walksnail' && (
              <Field
                label="Use for"
                hint="Goggles have a font for each firmware. Choose another one if they show it instead."
              >
                <FirmwareSelect
                  value={replaced}
                  disabled={usb.isWriting}
                  onChange={(next) => {
                    setReplaced(next)
                    usb.reset()
                  }}
                  className="w-full"
                />
              </Field>
            )}

            {canWrite && (
              <div className="space-y-2">
                <h3 className="font-medium">Before writing</h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-pretty text-muted-foreground">
                  <li>Update HaloOS to 0.9.147 or newer</li>
                  <li>Choose a mode with ADB under HaloOS › USB Mode</li>
                  <li>Connect the goggles with a USB cable</li>
                  <li>Close DJI Assistant 2</li>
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

        {usb.written && (
          <p role="status" className="text-pretty text-primary">
            The font is on the goggles. Choose Custom for {labelOf(usb.written)} there under
            Settings › Display › OSD font.
          </p>
        )}
        {(error ?? usb.error) && (
          <p role="alert" className="text-pretty text-destructive">
            {error ?? usb.error}
          </p>
        )}

        {/* The key stops the buttons from fading between their styles. */}
        <DialogFooter key={canWrite ? 'usb' : 'zip'}>
          <Button
            variant="outline"
            disabled={usb.isWriting}
            onClick={onClose}
            className="max-sm:hidden"
          >
            Close
          </Button>
          <Button variant={canWrite ? 'outline' : 'default'} disabled={isBusy} onClick={save}>
            {isBuilding ? <Spinner /> : <DownloadIcon />}
            Download ZIP
          </Button>
          {canWrite && (
            <Button disabled={isBusy} onClick={() => void writeToGoggles()}>
              {usb.isWriting ? <Spinner /> : <UsbIcon />}
              Write to goggles
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
