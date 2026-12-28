import { useEffect } from 'react'

export const isDialogOpen = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"]') !== null

/** What is changed in a popover can be undone while it is open. */
const isBehindDialog = () =>
  document.querySelector(
    '[role="dialog"]:not([data-slot="popover-content"]), [role="alertdialog"]',
  ) !== null

export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement

/** The function must stay the same between renders. */
export function useUndoKeys(onStep: (type: 'undo' | 'redo') => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || isTyping(event.target) || isBehindDialog()) {
        return
      }

      const key = event.key.toLowerCase()

      if (key !== 'z' && key !== 'y') {
        return
      }

      event.preventDefault()
      onStep(key === 'y' || event.shiftKey ? 'redo' : 'undo')
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onStep])
}
