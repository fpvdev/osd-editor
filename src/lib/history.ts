export interface History<T> {
  past: T[]
  present: T
  future: T[]
}

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] })

export const mapHistory = <T, U>(
  { past, present, future }: History<T>,
  change: (state: T) => U,
): History<U> => ({
  past: past.map(change),
  present: change(present),
  future: future.map(change),
})

export const pushState = <T>({ past, present }: History<T>, next: T): History<T> => ({
  past: [...past, present],
  present: next,
  future: [],
})

export function undo<T>(history: History<T>): History<T> {
  const { past, present, future } = history

  if (past.length === 0) {
    return history
  }

  return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] }
}

export function redo<T>(history: History<T>): History<T> {
  const { past, present, future } = history

  if (future.length === 0) {
    return history
  }

  return { past: [...past, present], present: future[0], future: future.slice(1) }
}
