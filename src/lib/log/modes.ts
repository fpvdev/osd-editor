/** What a mode does, whichever firmware has it. */
export type ModeKind =
  | 'manual'
  | 'assisted'
  | 'altitude'
  | 'position'
  | 'cruise'
  | 'mission'
  | 'return'
  | 'landing'
  | 'tuning'
  | 'other'

export interface ModeSpan {
  name: string
  kind: ModeKind
  from: number
  to: number
}

/** The names of modes by what they do. */
export type ModeKinds = Partial<Record<ModeKind, string[]>>

interface ModeChange {
  name: string
  time: number
}

/** Tells which modes follow each other. The changes are in the order of time. */
export function modeSpans(changes: ModeChange[], kinds: ModeKinds, start: number, end: number) {
  const kindOf = (name: string) =>
    Object.entries(kinds).find(([, names]) => names.includes(name))?.[0] as ModeKind | undefined

  const real = changes.filter(({ name }, i) => name !== changes[i - 1]?.name)

  return real.map(({ name, time }, i): ModeSpan => ({
    name,
    kind: kindOf(name) ?? 'other',
    from: i === 0 ? start : time,
    to: real[i + 1]?.time ?? end,
  }))
}
