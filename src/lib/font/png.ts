import { convertIndexedToRgb, decode } from 'fast-png'

import { FontError, type RgbaImage } from './types'

/** Decodes without a canvas, which would premultiply alpha and alter translucent pixels. */
export function decodePng(bytes: Uint8Array): RgbaImage {
  const png = decode(bytes)
  const { width, height } = png

  if (!png.palette && png.depth < 8) {
    throw new FontError('Grayscale PNG files with less than 8 bits per pixel are not supported.')
  }

  const source = png.palette ? convertIndexedToRgb(png) : png.data
  const channels = png.palette ? png.palette[0].length : png.channels
  const shift = png.depth === 16 ? 8 : 0
  const isGray = channels < 3
  const hasAlpha = channels === 2 || channels === 4

  const data = new Uint8ClampedArray(width * height * 4)

  for (let i = 0; i < width * height; i++) {
    const at = (channel: number) => source[i * channels + channel] >> shift

    data[i * 4] = at(0)
    data[i * 4 + 1] = at(isGray ? 0 : 1)
    data[i * 4 + 2] = at(isGray ? 0 : 2)
    data[i * 4 + 3] = hasAlpha ? at(channels - 1) : 255
  }

  return { width, height, data }
}
