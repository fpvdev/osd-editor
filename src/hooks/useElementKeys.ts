import type { Elements } from '@/hooks/useElements'
import { useKeyDown } from '@/hooks/useKeyDown'
import { useMouseFocus } from '@/hooks/useMouseFocus'
import { useOutsideClick } from '@/hooks/useOutsideClick'
import { isDialogOpen, isTyping } from '@/hooks/useUndoKeys'

const NUDGES: Record<string, [columns: number, rows: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** They use the keys on their own. */
const CONTROLS = '[role="tab"], [role="combobox"], [role="listbox"], [role="menu"]'

const isInControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest(CONTROLS) !== null

/** Changes the selected elements with the keys. Esc and a click outside deselect them. */
export function useElementKeys(elements: Elements) {
  const { selection, canPaste } = elements
  const mouseFocus = useMouseFocus()

  const handleShortcut = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase()
    const hasText = !window.getSelection()?.isCollapsed

    if (key === 'a') {
      elements.selectAll()
    } else if (key === 'c' && selection.size > 0 && !hasText) {
      elements.copy()
    } else if (key === 'v' && canPaste) {
      elements.paste()
    } else {
      return
    }

    event.preventDefault()
  }

  const handleSelectionKey = (event: KeyboardEvent) => {
    const direction = NUDGES[event.key]

    if (direction) {
      const distance = event.shiftKey ? 5 : 1

      event.preventDefault()
      mouseFocus.drop()
      elements.nudge([direction[0] * distance, direction[1] * distance])
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      mouseFocus.drop()
      elements.hide()
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isTyping(event.target) || isDialogOpen()) {
      return
    }

    if (event.metaKey || event.ctrlKey) {
      handleShortcut(event)
    } else if (event.key === 'Escape') {
      mouseFocus.drop()
      elements.cancelDrag()
      elements.selectNone()
    } else if (!event.altKey && !isInControl(event.target) && selection.size > 0) {
      handleSelectionKey(event)
    }
  }

  useKeyDown(handleKeyDown)
  useOutsideClick(elements.selectNone)
}
