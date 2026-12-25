import { useSyncExternalStore } from 'react'

const query = window.matchMedia('(max-width: 639px)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

export const useCompact = () => useSyncExternalStore(subscribe, () => query.matches)
