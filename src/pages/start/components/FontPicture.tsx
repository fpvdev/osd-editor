import { cn } from '@/lib/utils'

import picture from './fontPicture.svg'

const GLYPHS = 40
const SELECTED = 11

/** A part of the glyph table. The glyphs are a ready picture, because drawing a font takes time. */
export function FontPicture() {
  return (
    <>
      <div className="grid size-full grid-cols-10 gap-px">
        {Array.from({ length: GLYPHS }, (_, position) => (
          <span
            key={position}
            className={cn('bg-muted', position === SELECTED && 'ring-2 ring-primary ring-inset')}
          />
        ))}
      </div>
      <img src={picture} alt="" className="absolute inset-0 size-full" />
    </>
  )
}
