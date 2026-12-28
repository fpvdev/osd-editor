import { useSyncExternalStore } from 'react'
import { navigate, type useHashLocation } from 'wouter/use-hash-location'

const readPath = () => `/${window.location.hash.replace(/^#?\/?/, '')}`

const listeners = new Set<() => void>()
/** The address of the browser changes before the app agrees to leave the page. */
let path = readPath()
let guard: ((next: string) => void) | null = null

function update() {
  const next = readPath()

  if (guard && next !== path) {
    navigate(path)
    guard(next)
  } else {
    path = next
    listeners.forEach((listener) => listener())
  }
}

// Browsers skip hashchange when the query changes together with the hash.
window.addEventListener('popstate', update)
window.addEventListener('hashchange', update)

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

export function useHashRoute(): ReturnType<typeof useHashLocation> {
  return [useSyncExternalStore(subscribe, () => path), navigate]
}

/** Links open without the query of the page, as after a click. */
useHashRoute.hrefs = (href: string) => `./#${href.replace(/\?$/, '')}`

/** Stays on the page and tells where it was asked to go. */
export function guardRoute(onLeave: (next: string) => void) {
  guard = onLeave

  return () => {
    guard = null
  }
}
