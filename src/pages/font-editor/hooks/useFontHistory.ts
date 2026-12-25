import { useCallback, useReducer } from 'react'

import { useUndoKeys } from '@/hooks/useUndoKeys'
import { historyReducer, type History } from '@/lib/edit/history'

export function useFontHistory(initial: History) {
  const [history, dispatch] = useReducer(historyReducer, initial)

  useUndoKeys(useCallback((type) => dispatch({ type }), []))

  return {
    history,
    font: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    dispatch,
  }
}
