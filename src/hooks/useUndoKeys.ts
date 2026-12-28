import { useKeyDown } from '@/hooks/useKeyDown'
import { isBehindDialog, isTyping } from '@/lib/popups'

export function useUndoKeys(onStep: (type: 'undo' | 'redo') => void) {
  useKeyDown((event) => {
    if (!(event.metaKey || event.ctrlKey) || isTyping(event.target) || isBehindDialog()) {
      return
    }

    const key = event.key.toLowerCase()

    if (key !== 'z' && key !== 'y') {
      return
    }

    event.preventDefault()
    onStep(key === 'y' || event.shiftKey ? 'redo' : 'undo')
  })
}
