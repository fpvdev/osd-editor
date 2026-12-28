import { useSyncExternalStore } from 'react'
import type { BaseLocationHook } from 'wouter'

const BASE = import.meta.env.BASE_URL

/** Every page is a folder on the server, so its address ends with a slash. */
function addressOf(to: string) {
  const { pathname, search } = new URL(to, window.location.origin)

  return `${BASE}${pathname.slice(1)}${pathname.endsWith('/') ? '' : '/'}${search}`
}

/** The page that is open, without the folder of the site. */
export const readPath = () => `/${window.location.pathname.slice(BASE.length).replace(/\/$/, '')}`

/** The pages used to be after a hash, and the links to them still have to work. */
function followOldLink() {
  const { hash, search } = window.location
  const oldPath = hash.startsWith('#/') ? hash.slice(1) : readPath()
  // Links to a font could have no page.
  const isFont = oldPath === '/' && new URLSearchParams(search).has('url')

  if (hash.startsWith('#/') || isFont) {
    const address = addressOf(`${isFont ? '/font' : oldPath}${search}`)

    window.history.replaceState(window.history.state, '', address)
  }
}

followOldLink()

const listeners = new Set<() => void>()
/** The address of the browser changes before the app agrees to leave the page. */
let path = readPath()
let guard: ((next: string) => void) | null = null

function update() {
  followOldLink()
  const next = readPath()

  if (guard && next !== path) {
    window.history.pushState(null, '', addressOf(path))
    guard(next)
  } else {
    path = next
    listeners.forEach((listener) => listener())
  }
}

window.addEventListener('popstate', update)
window.addEventListener('hashchange', update)

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

interface NavigateOptions {
  replace?: boolean
  state?: unknown
}

function navigate(to: string, { replace = false, state = null }: NavigateOptions = {}) {
  window.history[replace ? 'replaceState' : 'pushState'](state, '', addressOf(to))
  update()
}

export const usePageRoute: BaseLocationHook = () => [
  useSyncExternalStore(subscribe, () => path),
  navigate,
]

usePageRoute.hrefs = addressOf

/** Stays on the page and tells where it was asked to go. */
export function guardRoute(onLeave: (next: string) => void) {
  guard = onLeave

  return () => {
    guard = null
  }
}
