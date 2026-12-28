import { useKeyDown } from '@/hooks/useKeyDown'
import { useMouseFocus } from '@/hooks/useMouseFocus'
import { isPopupOpen, isTyping } from '@/lib/popups'

const BUTTONS = 'button, a, [role="tab"], [role="combobox"], [role="checkbox"]'

const isInButton = (target: EventTarget | null) =>
  target instanceof Element && target.closest(BUTTONS) !== null

/** Space starts and stops the playback, unless a button was reached with the Tab key. */
export function useSpaceKey(onPress: () => void) {
  const mouseFocus = useMouseFocus()

  const handleKeyDown = (event: KeyboardEvent) => {
    const isForButton = isInButton(event.target) && !mouseFocus.isClicked()

    if (event.key !== ' ' || isTyping(event.target) || isForButton || isPopupOpen()) {
      return
    }

    event.preventDefault()
    mouseFocus.drop()
    onPress()
  }

  useKeyDown(handleKeyDown, { isFirst: true })
}
