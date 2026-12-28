type FrameType = 'I' | 'P' | 'G' | 'H' | 'S'

export interface Frame {
  type: FrameType
  values: number[]
}

/** How the fields of a kind of frames are written. */
export interface Fields {
  names: string[]
  predictors?: number[]
}

const SIGNED = 0

function writeSigned(value: number) {
  const bytes: number[] = []
  let rest = ((value << 1) ^ (value >> 31)) >>> 0

  while (rest > 127) {
    bytes.push((rest & 127) | 128)
    rest >>>= 7
  }

  return [...bytes, rest]
}

/** Writes a flight the way a flight controller does. All the fields are signed numbers. */
export function writeBlackbox(
  settings: Record<string, string>,
  fields: Partial<Record<FrameType, Fields>>,
  frames: Frame[],
) {
  const header = [
    'Product:Blackbox flight data recorder by Nicholas Sherlock',
    'Data version:2',
    ...Object.entries(fields).flatMap(([type, { names, predictors }]) => [
      `Field ${type} name:${names.join(',')}`,
      `Field ${type} signed:${names.map(() => 1).join(',')}`,
      `Field ${type} predictor:${(predictors ?? names.map(() => 0)).join(',')}`,
      `Field ${type} encoding:${names.map(() => SIGNED).join(',')}`,
    ]),
    ...Object.entries(settings).map(([name, value]) => `${name}:${value}`),
  ]

  const text = header.map((line) => `H ${line}\n`).join('')

  return new Uint8Array([
    ...new TextEncoder().encode(text),
    ...frames.flatMap(({ type, values }) => [type.charCodeAt(0), ...values.flatMap(writeSigned)]),
  ])
}
