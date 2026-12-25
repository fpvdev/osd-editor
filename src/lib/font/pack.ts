import type { FontDesign, GraphicsDesign } from '../edit/design'
import type { History } from '../edit/history'
import { loadImage, type ImageSource } from '../edit/picture'
import { BUNDLED_TYPEFACES } from '../edit/typefaces'

import { TILE_SIZES, type FontFormat, type OsdFont } from './types'

/** Images cannot be stored, but their files can. */
interface PackedDesign extends Omit<FontDesign, 'graphics'> {
  graphics?: Omit<GraphicsDesign, 'logo'> & { logo?: string | File }
}

interface PackedStep {
  /** The glyphs that differ from the state before. */
  indexes: number[]
  data: ArrayBuffer
  design?: PackedDesign
}

export interface PackedFont {
  format: FontFormat
  tileWidth: number
  /** Gzipped glyphs, one after another. */
  data: ArrayBuffer
  design?: PackedDesign
}

/** The font is the first state. Without steps it has never been edited. */
export interface PackedHistory extends PackedFont {
  steps?: PackedStep[]
  /** How many of the steps are not undone. */
  position?: number
}

const MAX_STEPS = 50

const pipe = (data: BlobPart, transform: CompressionStream | DecompressionStream) =>
  new Response(new Blob([data]).stream().pipeThrough(transform)).arrayBuffer()

function packGlyphs(glyphs: Uint8ClampedArray[]) {
  const size = glyphs[0]?.length ?? 0
  const pixels = new Uint8Array(size * glyphs.length)

  glyphs.forEach((glyph, index) => pixels.set(glyph, index * size))

  return pipe(pixels, new CompressionStream('gzip'))
}

async function unpackGlyphs(data: ArrayBuffer, size: number) {
  const pixels = new Uint8ClampedArray(await pipe(data, new DecompressionStream('gzip')))

  return Array.from({ length: pixels.length / size }, (_, index) =>
    pixels.slice(index * size, (index + 1) * size),
  )
}

function packDesign(design: FontDesign | undefined): PackedDesign | undefined {
  if (!design?.graphics) {
    return design as PackedDesign | undefined
  }

  const { logo } = design.graphics

  return {
    ...design,
    graphics: { ...design.graphics, logo: typeof logo === 'object' ? logo.file : logo },
  }
}

type LoadLogo = (file: File) => Promise<ImageSource | undefined>

async function unpackDesign({ text, graphics }: PackedDesign, load: LoadLogo): Promise<FontDesign> {
  const logo = graphics?.logo
  // The addresses of the bundled files change between versions of the app.
  const bundled = BUNDLED_TYPEFACES.find(({ family }) => family === text?.typeface.family)

  return {
    text: text && bundled ? { ...text, typeface: bundled } : text,
    graphics: graphics && { ...graphics, logo: typeof logo === 'object' ? await load(logo) : logo },
  }
}

// Every state is packed only once, so saving a long history takes as long as saving one edit.
const packedFonts = new WeakMap<OsdFont, Promise<PackedFont>>()
const packedSteps = new WeakMap<OsdFont, { previous: OsdFont; step: Promise<PackedStep> }>()

export function packFont(font: OsdFont): Promise<PackedFont> {
  const known = packedFonts.get(font)

  if (known) {
    return known
  }

  const packed = packGlyphs(font.glyphs).then((data) => ({
    format: font.format,
    tileWidth: font.tile.width,
    data,
    design: packDesign(font.design),
  }))

  packedFonts.set(font, packed)

  return packed
}

function packStep(previous: OsdFont, font: OsdFont): Promise<PackedStep> {
  const known = packedSteps.get(font)

  if (known?.previous === previous) {
    return known.step
  }

  const indexes = font.glyphs.flatMap((glyph, i) => (glyph === previous.glyphs[i] ? [] : [i]))

  const step = packGlyphs(indexes.map((index) => font.glyphs[index])).then((data) => ({
    indexes,
    data,
    design: packDesign(font.design),
  }))

  packedSteps.set(font, { previous, step })

  return step
}

/** A long history loses the steps after the first state, which is the font as it was opened. */
export async function packHistory({ past, present, future }: History): Promise<PackedHistory> {
  const kept = past.length > MAX_STEPS ? [past[0], ...past.slice(1 - MAX_STEPS)] : past
  const [first, ...states] = [...kept, present, ...future.slice(0, MAX_STEPS)]
  const font = await packFont(first)

  if (states.length === 0) {
    return font
  }

  const steps = await Promise.all(
    states.map((state, index) => packStep(states[index - 1] ?? first, state)),
  )

  return { ...font, steps, position: kept.length }
}

export async function unpackHistory(packed: PackedHistory): Promise<History> {
  const { format, tileWidth, data, design, steps = [], position = 0 } = packed
  const tile = TILE_SIZES.find(({ width }) => width === tileWidth) ?? TILE_SIZES[0]
  const size = tile.width * tile.height * 4
  const logos = new Map<File, ReturnType<LoadLogo>>()

  const loadLogo: LoadLogo = (file) => {
    const logo = logos.get(file) ?? loadImage(file).catch(() => undefined)

    logos.set(file, logo)

    return logo
  }

  const designOf = (stored?: PackedDesign) => stored && unpackDesign(stored, loadLogo)

  const [glyphs, firstDesign, changes] = await Promise.all([
    unpackGlyphs(data, size),
    designOf(design),
    Promise.all(
      steps.map(async (step) => ({
        glyphs: await unpackGlyphs(step.data, size),
        design: await designOf(step.design),
      })),
    ),
  ])

  const first: OsdFont = { format, tile, glyphs, design: firstDesign }

  packedFonts.set(first, Promise.resolve({ format, tileWidth, data, design }))

  const states = [first]

  steps.forEach((step, i) => {
    const previous = states[i]
    const next = [...previous.glyphs]

    step.indexes.forEach((index, offset) => (next[index] = changes[i].glyphs[offset]))
    const state: OsdFont = { ...previous, glyphs: next, design: changes[i].design }

    packedSteps.set(state, { previous, step: Promise.resolve(step) })
    states.push(state)
  })

  return {
    past: states.slice(0, position),
    present: states[position],
    future: states.slice(position + 1),
  }
}
