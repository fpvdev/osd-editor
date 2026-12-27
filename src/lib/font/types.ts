import type { FontDesign } from '../edit/design'

export const GLYPHS_PER_PAGE = 256
export const MAX_PAGES = 4

export type FontFormat = 'new' | 'avatar' | 'hdzero' | 'wtfos-bin'

export interface TileSize {
  width: number
  height: number
}

export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Glyphs are straight-alpha RGBA tiles indexed by page * 256 + character code. */
export interface GlyphSet {
  tile: TileSize
  glyphs: Uint8ClampedArray[]
}

export interface OsdFont extends GlyphSet {
  format: FontFormat
  /** Font files do not have it. */
  design?: FontDesign
}

export class FontError extends Error {}

export const HD_TILE: TileSize = { width: 24, height: 36 }
export const FHD_TILE: TileSize = { width: 36, height: 54 }
export const TILE_SIZES = [HD_TILE, FHD_TILE]

/** Of the OSD chips for analog video. */
export const ANALOG_TILE: TileSize = { width: 12, height: 18 }

export const pageCount = (font: GlyphSet) => Math.ceil(font.glyphs.length / GLYPHS_PER_PAGE)
