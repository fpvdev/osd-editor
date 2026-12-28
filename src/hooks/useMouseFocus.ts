import { useEffect, useEffectEvent, useRef } from 'react'

/** Browsers outline what was clicked as soon as any key is pressed. */
export function useMouseFocus() {
  const isClicked = useRef(false)
  const lastKey = useRef('')

  /** Takes the focus from what was clicked, for the keys that belong to the whole page. */
  const drop = () => {
    if (isClicked.current && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }

  /** A menu that is closed with Esc gives the focus back to its button. */
  const handleFocus = useEffectEvent(() => {
    if (lastKey.current === 'Escape') {
      drop()
    }
  })

  useEffect(() => {
    const handleKeyDown = ({ key }: KeyboardEvent) => {
      lastKey.current = key

      if (key === 'Tab') {
        isClicked.current = false
      }
    }

    const handlePointerDown = () => {
      lastKey.current = ''
      isClicked.current = true
    }

    const listener = () => handleFocus()

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('focusin', listener)

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('focusin', listener)
    }
  }, [])

  return {
    /** Whether the focus came from a click and not from the Tab key. */
    isClicked: () => isClicked.current,
    drop,
  }
}
