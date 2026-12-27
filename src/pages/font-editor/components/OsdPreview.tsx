import { useMemo } from 'react'

import { OsdCanvas } from '@/components/OsdCanvas'
import type { OsdFont } from '@/lib/font/types'
import type { Preview } from '@/lib/osd/previews'
import { FIRMWARES, glyphTitle, type Firmware } from '@/lib/symbols'

interface OsdPreviewProps {
  font: OsdFont
  firmware: Firmware
  preview: Preview
  isPlaying: boolean
  onSelect?: (index: number) => void
}

/** The OSD in flight. A click on a glyph leads to its place in the font. */
export function OsdPreview({ font, firmware, preview, isPlaying, onSelect }: OsdPreviewProps) {
  const firmwareLabel = FIRMWARES.find(({ id }) => id === firmware)?.label

  const glyphLinks = useMemo(
    () => onSelect && { titleOf: (index: number) => glyphTitle(firmware, index), onOpen: onSelect },
    [firmware, onSelect],
  )

  return (
    <div className="space-y-3">
      <div className="relative aspect-video">
        <OsdCanvas
          font={font}
          scene={preview.scene}
          label={`${firmwareLabel} ${preview.label} screen drawn with this font`}
          isPlaying={isPlaying}
          glyphLinks={glyphLinks}
        />
      </div>
      {onSelect && (
        <p className="text-sm text-muted-foreground">
          Together these screens show every {firmwareLabel} symbol. Click one to find it in the
          glyph table.
        </p>
      )}
    </div>
  )
}
