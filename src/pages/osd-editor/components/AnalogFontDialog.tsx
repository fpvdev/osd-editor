import { RadioGroup } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'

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
import { ANALOG_TILE, FontError } from '@/lib/font/types'
import type { AnalogFonts } from '@/lib/osd/model'

import type { AnalogFont } from '../hooks/useAnalogFont'

const SAMPLE = 'ABC 123'

function FontSample({ id, load }: { id: number; load: AnalogFonts['load'] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { width, height } = ANALOG_TILE

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d')

    load(id)
      .then(({ glyphs }) =>
        [...SAMPLE].forEach((character, i) => {
          const pixels = new Uint8ClampedArray(glyphs[character.charCodeAt(0)])

          context?.putImageData(new ImageData(pixels, width, height), i * width, 0)
        }),
      )
      .catch(() => null)
  }, [id, load, width, height])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      width={SAMPLE.length * width}
      height={height}
      className="h-9 rounded bg-[oklch(0.5_0.05_140)] [image-rendering:pixelated]"
    />
  )
}

interface AnalogFontDialogProps {
  fonts: AnalogFonts
  font: AnalogFont
  selected: number
  onSelect: (id: number) => void
  onClose: () => void
}

export function AnalogFontDialog(props: AnalogFontDialogProps) {
  const { fonts, font, selected, onSelect, onClose } = props
  const [error, setError] = useState<string | null>(null)

  const open = (file: File | undefined) => {
    if (!file) {
      return
    }

    font
      .open(file)
      .then(onClose)
      .catch((cause) =>
        setError(cause instanceof FontError ? cause.message : 'The file could not be read.'),
      )
  }

  const select = (id: number) => {
    font.close()
    onSelect(id)
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Font of the analog OSD</DialogTitle>
          <DialogDescription>{fonts.description}</DialogDescription>
        </DialogHeader>
        <RadioGroup.Root
          aria-label="Font"
          value={font.name ? '' : String(selected)}
          onValueChange={(id) => select(Number(id))}
          className="space-y-2"
        >
          {fonts.options.map(({ id, label }) => (
            <RadioGroup.Item
              key={id}
              value={String(id)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left font-medium outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/5"
            >
              {label}
              <FontSample id={id} load={fonts.load} />
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        {error && <p className="text-destructive">{error}</p>}
        <FileDrop
          accept=".bin,.mcm"
          hint={fonts.fileHint}
          className="py-5"
          onFiles={([file]) => open(file)}
        >
          Preview with your own font
        </FileDrop>
        <DialogFooter className="items-center">
          {font.name && (
            <p className="mr-auto min-w-0 truncate text-muted-foreground">Now: {font.name}</p>
          )}
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
