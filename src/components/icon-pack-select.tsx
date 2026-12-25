import { useEffect, useRef, type ReactNode } from 'react'
import { TileSelect } from '@/components/tile-select'
import { useIconPack } from '@/hooks/use-icon-pack'
import { drawPackIcon, ICON_PACKS, type IconPackId } from '@/lib/edit/icon-packs'

const SAMPLES = ['house', 'satellite']
const SAMPLE_SIZE = 20
const SAMPLE_GAP = 4
const PIXEL_RATIO = 3

function PackSamples({ id }: { id: IconPackId }) {
  const { pack } = useIconPack(id)
  const canvas = useRef<HTMLCanvasElement>(null)
  const width = SAMPLES.length * (SAMPLE_SIZE + SAMPLE_GAP) - SAMPLE_GAP

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context || !pack) return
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

const OPTIONS = ICON_PACKS.map(({ id, label }) => ({
  id,
  label,
  content: (
    <>
      <PackSamples id={id} />
      <span className="max-sm:hidden short:hidden">{label}</span>
    </>
  ),
}))

interface IconPackSelectProps {
  title?: ReactNode
  value: IconPackId | null
  onChange: (id: IconPackId) => void
}

export function IconPackSelect(props: IconPackSelectProps) {
  return <TileSelect label="Icon style" options={OPTIONS} className="grid-cols-4" {...props} />
}
