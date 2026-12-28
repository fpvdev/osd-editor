import { useEffect, useEffectEvent } from 'react'

interface Options {
  /** Handles the key before the focused control does. */
  isFirst?: boolean
}

/** Listens to the keys of the whole page. */
export function useKeyDown(
  onKeyDown: (event: KeyboardEvent) => void,
  { isFirst = false }: Options = {},
) {
  const handleKeyDown = useEffectEvent(onKeyDown)

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)

    window.addEventListener('keydown', listener, isFirst)

    return () => window.removeEventListener('keydown', listener, isFirst)
  }, [isFirst])
}
