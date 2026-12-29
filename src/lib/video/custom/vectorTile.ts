/** Reads the parts of a map as https://github.com/mapbox/vector-tile-spec describes them. */

/** The width and the height of a tile in its own units. */
export const EXTENT = 4096

export type Shape = 'point' | 'line' | 'polygon'

export interface Feature {
  layer: string
  shape: Shape
  /** Such as class: motorway. Only the texts are kept. */
  texts: Map<string, string>
  /** Steps of a pen, from the corner of the tile. */
  steps: number[]
}

const SHAPES: Shape[] = ['point', 'line', 'polygon']

const NO_BYTES = new Uint8Array()

/** A field of a protobuf message has a number or bytes. */
interface Field {
  id: number
  value: number
  bytes: Uint8Array
}

function createReader(bytes: Uint8Array) {
  let at = 0

  const readNumber = () => {
    let value = 0
    let scale = 1
    let byte: number

    do {
      byte = bytes[at++]
      value += (byte & 0x7f) * scale
      scale *= 0x80
    } while (byte & 0x80)

    return value
  }

  const readBytes = (length: number) => bytes.subarray(at, (at += length))

  return { isDone: () => at >= bytes.length, readNumber, readBytes }
}

function* readFields(bytes: Uint8Array): Generator<Field> {
  const { isDone, readNumber, readBytes } = createReader(bytes)

  while (!isDone()) {
    const tag = readNumber()
    const id = tag >> 3
    const type = tag & 7

    if (type === 0) {
      yield { id, value: readNumber(), bytes: NO_BYTES }
    } else if (type === 1) {
      readBytes(8)
    } else if (type === 2) {
      yield { id, value: 0, bytes: readBytes(readNumber()) }
    } else {
      readBytes(4)
    }
  }
}

function readNumbers(bytes: Uint8Array) {
  const { isDone, readNumber } = createReader(bytes)
  const numbers: number[] = []

  while (!isDone()) {
    numbers.push(readNumber())
  }

  return numbers
}

const decoder = new TextDecoder()

const TEXT = 1

/** Null when the value is not a text. */
function readText(bytes: Uint8Array) {
  const text = [...readFields(bytes)].find(({ id }) => id === TEXT)

  return text ? decoder.decode(text.bytes) : null
}

const FEATURE = { tags: 2, shape: 3, steps: 4 }
const LAYER = { name: 1, feature: 2, key: 3, value: 4 }
const TILE_LAYER = 3

function readLayer(bytes: Uint8Array): Feature[] {
  const fields = [...readFields(bytes)]
  const all = (id: number) => fields.filter((field) => field.id === id).map((field) => field.bytes)

  const layer = decoder.decode(all(LAYER.name)[0])
  const keys = all(LAYER.key).map((key) => decoder.decode(key))
  const values = all(LAYER.value).map(readText)

  return all(LAYER.feature).map((feature) => {
    const parts = new Map([...readFields(feature)].map((field) => [field.id, field]))
    const tags = readNumbers(parts.get(FEATURE.tags)?.bytes ?? NO_BYTES)
    const texts = new Map<string, string>()

    for (let i = 0; i < tags.length; i += 2) {
      const text = values[tags[i + 1]]

      if (text) {
        texts.set(keys[tags[i]], text)
      }
    }

    return {
      layer,
      shape: SHAPES[(parts.get(FEATURE.shape)?.value ?? 1) - 1],
      texts,
      steps: readNumbers(parts.get(FEATURE.steps)?.bytes ?? NO_BYTES),
    }
  })
}

export const readVectorTile = (bytes: Uint8Array): Feature[] =>
  [...readFields(bytes)]
    .filter(({ id }) => id === TILE_LAYER)
    .flatMap((layer) => readLayer(layer.bytes))

const MOVE = 1
const CLOSE = 7

/** Small negative numbers are written as small positive ones. */
const signed = (value: number) => (value >> 1) ^ -(value & 1)

/** Adds the lines of a feature to a path. */
export function trace(
  { steps }: Pick<Feature, 'steps'>,
  path: Pick<Path2D, 'moveTo' | 'lineTo' | 'closePath'>,
) {
  let i = 0
  let x = 0
  let y = 0

  while (i < steps.length) {
    const command = steps[i] & 7
    const count = steps[i] >> 3

    i++

    if (command === CLOSE) {
      path.closePath()
      continue
    }

    for (let step = 0; step < count; step++) {
      x += signed(steps[i++])
      y += signed(steps[i++])

      if (command === MOVE) {
        path.moveTo(x, y)
      } else {
        path.lineTo(x, y)
      }
    }
  }
}
