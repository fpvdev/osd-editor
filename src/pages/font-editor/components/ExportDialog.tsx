import { DownloadIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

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
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { buildPackage, cleanName, download, exportPaths, type ExportTarget } from '@/lib/export'
import { toHdzero } from '@/lib/font/convert'
import { pageCount, type OsdFont } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import { FIRMWARES, hasColorPages, type Firmware } from '@/lib/symbols'

import { OsdPreview } from './OsdPreview'

const TARGETS: { id: ExportTarget; label: string }[] = [
  { id: 'walksnail', label: 'Walksnail Avatar' },
  { id: 'hdzero', label: 'HDZero' },
  { id: 'wtfos', label: 'wtfos / HaloOS' },
]

interface ExportDialogProps {
  name: string
  font: OsdFont
  firmware: Firmware
  onExported: (title: string) => void
  onClose: () => void
}

function targetOf({ format }: OsdFont): ExportTarget {
  if (format === 'hdzero') {
    return 'hdzero'
  }

  return format === 'wtfos-bin' ? 'wtfos' : 'walksnail'
}

export function ExportDialog({ name, font, firmware, onExported, onClose }: ExportDialogProps) {
  const [target, setTarget] = useState(() => targetOf(font))
  const [title, setTitle] = useState(() => cleanName(name))
  const [isBuilding, setIsBuilding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const preview = useMemo(() => (target === 'hdzero' ? toHdzero(font) : font), [target, font])
  const firmwareLabel = FIRMWARES.find(({ id }) => id === firmware)?.label
  const paths = exportPaths(target, firmware, cleanName(title))
  const pages = pageCount(font)

  const notes = {
    walksnail:
      'The ZIP includes a new font_update.ini. If the card already has other fonts, add this entry to the existing file instead of replacing it.',
    hdzero:
      pages > 2
        ? 'HDZero has no translucency and reads two pages, so the other pages are left out. The preview shows the result.'
        : 'HDZero has no translucency. The preview shows the result.',
    wtfos: hasColorPages(firmware, pages)
      ? 'To get message colors, run “set displayport_msp_fonts = 0,1,2,3” in the Betaflight CLI. Needs msp-osd 0.12 or newer.'
      : 'Needs msp-osd 0.12 or newer.',
  }[target]

  const save = () => {
    setIsBuilding(true)
    setError(null)

    setTimeout(() => {
      try {
        const fileName = `${cleanName(title)}_${target}.zip`

        download(
          buildPackage(target, font, firmware, cleanName(title)),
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

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export for {firmwareLabel}</DialogTitle>
          <DialogDescription>
            Unpack the ZIP into the root of the goggles SD card.
          </DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="Goggles"
          value={target}
          onValueChange={(value) => value && setTarget(value as ExportTarget)}
        >
          {TARGETS.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="mx-auto w-full max-w-[max(18rem,(100svh-29rem)*53/30)]">
          <OsdPreview
            font={preview}
            firmware={firmware}
            screen={osdScreens(firmware)[0]}
            isPlaying={false}
          />
        </div>

        <label className="space-y-2">
          <span className="font-medium">Font name</span>
          <Input
            className="mt-2"
            value={title}
            maxLength={32}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <div className="space-y-2">
          <h3 className="font-medium">Files</h3>
          <ul className="space-y-1 font-mono text-xs break-all text-muted-foreground">
            {paths.map((path, i) => (
              <li key={path}>
                {path} <span className="font-sans">({i === 0 ? '720p' : '1080p'})</span>
              </li>
            ))}
            {target === 'walksnail' && <li>userfont/font_update.ini</li>}
          </ul>
          <p className="text-pretty text-muted-foreground">{notes}</p>
        </div>
        {error && <p className="text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={isBuilding} onClick={save}>
            {isBuilding ? <Spinner /> : <DownloadIcon />}
            Download ZIP
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
