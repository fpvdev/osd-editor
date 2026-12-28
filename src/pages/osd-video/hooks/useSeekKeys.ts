import { useKeyDown } from '@/hooks/useKeyDown'
import { useMouseFocus } from '@/hooks/useMouseFocus'
import { isPopupOpen } from '@/hooks/useOutsideClick'
import { isTyping } from '@/hooks/useUndoKeys'

import { exactTime, type Playback } from './usePlayback'

/** In seconds. */
const STEP = 5

const STEPS: Record<string, number> = { ArrowLeft: -STEP, ArrowRight: STEP }

/** The left and the right arrow go back and forward. */
export function useSeekKeys(playback: Playback, duration: number, isEnabled: boolean) {
  const mouseFocus = useMouseFocus()

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    const hasModifier = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
    const isTrimming = event.target instanceof Element && event.target.matches('[data-trim-handle]')
    const isBusy = isTyping(event.target) || isTrimming || isPopupOpen()

    if (!step || !isEnabled || hasModifier || isBusy) {
      return
    }

    event.preventDefault()
    mouseFocus.drop()
    playback.seek(Math.min(duration, Math.max(0, exactTime(playback) + step)))
  }

  // The slider would move by its own small step.
  useKeyDown(handleKeyDown, { isFirst: true })
}
