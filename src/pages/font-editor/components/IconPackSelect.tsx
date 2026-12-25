import { useEffect, useRef } from 'react'

import { useIconPack } from '@/hooks/useIconPack'
import { ICONS_TASK } from '@/lib/edit/askAi'
import { drawPackIcon, ICON_PACKS, type IconStyle } from '@/lib/edit/iconPacks'

import { StyleSelect, type StyleFieldProps } from './StyleSelect'

const SAMPLES = ['house', 'satellite']
const SAMPLE_SIZE = 20
const SAMPLE_GAP = 4
const PIXEL_RATIO = 3

function PackSamples({ style }: { style: IconStyle }) {
  const { pack } = useIconPack(style)
  const canvas = useRef<HTMLCanvasElement>(null)
  const width = SAMPLES.length * (SAMPLE_SIZE + SAMPLE_GAP) - SAMPLE_GAP

  useEffect(() => {
    const context = canvas.current?.getContext('2d')

    if (!context || !pack) {
      return
    }

    context.reset()
    context.fillStyle = '#ffffff'
    context.strokeStyle = '#ffffff'

    SAMPLES.forEach((name, i) => {
      const scale = (SAMPLE_SIZE * PIXEL_RATIO) / pack.size
      const x = i * (SAMPLE_SIZE + SAMPLE_GAP) * PIXEL_RATIO

      context.setTransform(scale, 0, 0, scale, x, 0)
      drawPackIcon(context, pack, name, true)
    })
  }, [pack])

  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={width * PIXEL_RATIO}
      height={SAMPLE_SIZE * PIXEL_RATIO}
      style={{ width, height: SAMPLE_SIZE }}
    />
  )
}

const OPTIONS = ICON_PACKS.map(({ id, label }) => ({ id, label }))

export function IconPackSelect(props: StyleFieldProps<IconStyle>) {
  return (
    <StyleSelect
      label="Icon style"
      task={ICONS_TASK}
      options={OPTIONS}
      sample={(style, label) => (
        <>
          <PackSamples style={style} />
          <span className="max-sm:hidden short:hidden">{label}</span>
        </>
      )}
      className="grid-cols-4"
      customClassName="grid-cols-5 gap-1.5 **:data-[slot=toggle-group-item]:text-xs"
      {...props}
    />
  )
}
