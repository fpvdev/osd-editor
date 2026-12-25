import { useEffect, useEffectEvent } from 'react'

import { isDialogOpen, isTyping } from '@/hooks/useUndoKeys'

import type { Elements } from './useElements'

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

export function useElementKeys(elements: Elements) {
  const { selection, canPaste } = elements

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
      elements.nudge([direction[0] * distance, direction[1] * distance])
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      elements.hide()
    } else if (event.key === 'Escape') {
      elements.cancelDrag()
      elements.selectNone()
    }
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || isTyping(event.target) || isDialogOpen()) {
      return
    }

    if (event.metaKey || event.ctrlKey) {
      handleShortcut(event)
    } else if (!event.altKey && !isInControl(event.target) && selection.size > 0) {
      handleSelectionKey(event)
    }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)

    window.addEventListener('keydown', listener)

    return () => window.removeEventListener('keydown', listener)
  }, [])
}
