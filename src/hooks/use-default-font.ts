import { useMemo } from 'react'
import { useIconPack } from '@/hooks/use-icon-pack'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useSteps } from '@/hooks/use-steps'
import { createPictures, writeWords } from '@/lib/edit/create'
import { DEFAULT_TEXT_STYLE } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import { FHD_TILE, type OsdFont } from '@/lib/font/types'
import type { Steps } from '@/lib/steps'
import type { Firmware } from '@/lib/symbols'

/** Draws the font that is used until another one is chosen. */
export function useDefaultFont(firmware: Firmware): OsdFont | null {
  const { family } = useLoadedFamily(DEFAULT_TYPEFACE)
  const { pack } = useIconPack('outline')
  const draw = useMemo(
    () =>
      family && pack
        ? function* (): Steps<{ firmware: Firmware; font: OsdFont }> {
            const style = { ...DEFAULT_TEXT_STYLE, family }
            const pictures = yield* createPictures(firmware, FHD_TILE, style, pack, style.colors[0])
            return { firmware, font: yield* writeWords(pictures, firmware, style, false) }
          }
        : null,
    [firmware, family, pack],
  )
  const { value } = useSteps(draw)
  return value?.firmware === firmware ? value.font : null
}
