import { useSyncExternalStore } from 'react'
import { navigate, type useHashLocation } from 'wouter/use-hash-location'

const subscribe = (callback: () => void) => {
  // Browsers skip hashchange when the query changes together with the hash.
  window.addEventListener('popstate', callback)
  window.addEventListener('hashchange', callback)

  return () => {
    window.removeEventListener('popstate', callback)
    window.removeEventListener('hashchange', callback)
  }
}

const currentPath = () => `/${window.location.hash.replace(/^#?\/?/, '')}`

export function useHashRoute(): ReturnType<typeof useHashLocation> {
  return [useSyncExternalStore(subscribe, currentPath), navigate]
}

/** Links open without the query of the page, as after a click. */
useHashRoute.hrefs = (href: string) => `./#${href.replace(/\?$/, '')}`
