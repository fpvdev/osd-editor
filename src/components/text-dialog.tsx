import { useMemo, useState } from 'react'
import { CheckField } from '@/components/fields'
import { OsdPreview } from '@/components/osd-preview'
import {
  PreviewColumns,
  PreviewDialogContent,
  PreviewFooter,
  PreviewHeader,
} from '@/components/preview-dialog'
import { TextStyleFields } from '@/components/text-style-fields'
import { TypefaceSelect } from '@/components/typeface-select'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useSteps } from '@/hooks/use-steps'
import { pageColors, type FontDesign } from '@/lib/edit/design'
import { applyChanges, type GlyphChanges } from '@/lib/edit/history'
import {
  DEFAULT_TEXT_STYLE,
  renderText,
  TEXT_GROUPS,
  textGlyphs,
  type TextGroup,
} from '@/lib/edit/text'
import { findTextIcons, recolorPictures, renderTextIcons, toColor } from '@/lib/edit/text-icons'
import { DEFAULT_TYPEFACE, type Typeface } from '@/lib/edit/typefaces'
import { GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import type { Steps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

interface TextDialogProps {
  font: OsdFont
  firmware: Firmware
  onApply: (changes: GlyphChanges, design: FontDesign) => void
  onClose: () => void
}

export function TextDialog({ font, firmware, onApply, onClose }: TextDialogProps) {
  const saved = font.design?.text
  const [typeface, setTypeface] = useState<Typeface>(saved?.typeface ?? DEFAULT_TYPEFACE)
  const [style, setStyle] = useState(saved?.style ?? DEFAULT_TEXT_STYLE)
  const [groups, setGroups] = useState<TextGroup[]>(
    saved?.groups ?? TEXT_GROUPS.map(({ id }) => id),
  )
  const [screenId, setScreenId] = useState('flight')
  const { family, isReady, failed } = useLoadedFamily(typeface)

  const screens = osdScreens(firmware).filter(({ id }) => id === 'flight' || id === 'text')
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]
  const pages = pageCount(font)
  const isColored = hasColorPages(firmware, pages)

  const glyphs = useMemo(
    () => textGlyphs(firmware, font).filter(({ group }) => groups.includes(group)),
    [firmware, font, groups],
  )
  const icons = useMemo(() => findTextIcons(firmware, font), [firmware, font])
  const hasIcons = groups.includes('icons')
  const redrawn = hasIcons ? [...glyphs, ...icons] : glyphs
  const redrawnPages = [
    ...new Set(redrawn.map(({ index }) => Math.floor(index / GLYPHS_PER_PAGE))),
  ].sort()

  const redraw = useMemo(() => {
    if (!family) return null
    const colors = isColored ? style.colors : style.colors.map(() => style.colors[0])
    const textStyle = { ...style, family, colors }
    return function* (): Steps<GlyphChanges> {
      const current = pageColors(font)
      // Icons have a color of their own on the first page only.
      const newPages = [1, 2, 3].filter((page) => isColored && colors[page] !== current[page])
      const pictures: GlyphChanges = new Map(
        newPages.flatMap((page) => [
          ...recolorPictures(font, firmware, page, toColor(current[page]), toColor(colors[page])),
        ]),
      )
      yield
      const words = (hasIcons ? icons : []).map((icon) =>
        newPages.includes(Math.floor(icon.index / GLYPHS_PER_PAGE))
          ? { ...icon, color: null }
          : icon,
      )
      const recolored = applyChanges(font, pictures)
      return new Map([
        ...pictures,
        ...(yield* renderText(font, glyphs, textStyle)),
        ...(yield* renderTextIcons(recolored, firmware, words, textStyle)),
      ])
    }
  }, [font, firmware, glyphs, icons, hasIcons, style, family, isColored])
  const { value: changes, isBusy, finish } = useSteps(redraw)
  const preview = useMemo(() => (changes ? applyChanges(font, changes) : font), [font, changes])

  const apply = () => {
    const finished = finish()
    if (finished) onApply(finished, { text: { typeface, style, groups } })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <PreviewDialogContent>
        <PreviewHeader
          title="Text typeface"
          description="Redraw the characters of this font and the words in its icons. Pictures only follow the colors of the message pages."
        />

        <PreviewColumns
          preview={<OsdPreview font={preview} firmware={firmware} screen={screen} isPlaying />}
          isUpdating={isBusy || (!isReady && !failed)}
        >
          <TypefaceSelect value={typeface} failed={failed} onChange={setTypeface} />
          <fieldset>
            <legend className="mb-2.5 text-sm font-medium">What to redraw</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {TEXT_GROUPS.map(({ id, label }) => (
                <CheckField
                  key={id}
                  checked={groups.includes(id)}
                  onChange={(checked) =>
                    setGroups((current) =>
                      checked ? [...current, id] : current.filter((group) => group !== id),
                    )
                  }
                >
                  {label}
                </CheckField>
              ))}
            </div>
          </fieldset>
          <TextStyleFields
            value={style}
            onChange={setStyle}
            firmware={firmware}
            colorPages={isColored ? pages : null}
            shownPages={redrawnPages}
          />
        </PreviewColumns>

        <PreviewFooter screens={screens} screen={screen} onScreenChange={setScreenId}>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!isReady || redrawn.length === 0} onClick={apply}>
            Apply
          </Button>
        </PreviewFooter>
      </PreviewDialogContent>
    </Dialog>
  )
}
