import { FontError, type RgbaImage } from './types'

const BI_RGB = 0
const BI_BITFIELDS = 3

export function decodeBmp(bytes: Uint8Array): RgbaImage {
  if (bytes.length < 54) {
    throw new FontError('The BMP file is truncated.')
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const pixelOffset = view.getUint32(10, true)
  const width = view.getInt32(18, true)
  const rawHeight = view.getInt32(22, true)
  const bitsPerPixel = view.getUint16(28, true)
  const compression = view.getUint32(30, true)

  const isPlainRgb = compression === BI_RGB && (bitsPerPixel === 24 || bitsPerPixel === 32)
  const isBitfields = compression === BI_BITFIELDS && bitsPerPixel === 32

  if (!isPlainRgb && !isBitfields) {
    throw new FontError('Only uncompressed 24-bit and 32-bit BMP files are supported.')
  }

  const height = Math.abs(rawHeight)
  const bytesPerPixel = bitsPerPixel / 8
  const stride = Math.ceil((width * bytesPerPixel) / 4) * 4

  if (width <= 0 || height === 0 || pixelOffset + stride * height > bytes.length) {
    throw new FontError('The BMP file is truncated or has an invalid header.')
  }

  const channelOffset = (maskPosition: number) =>
    Math.floor((31 - Math.clz32(view.getUint32(maskPosition, true))) / 8)

  const [r, g, b] = isBitfields ? [54, 58, 62].map(channelOffset) : [2, 1, 0]

  const data = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    const sourceRow = rawHeight > 0 ? height - 1 - y : y

    for (let x = 0; x < width; x++) {
      const source = pixelOffset + sourceRow * stride + x * bytesPerPixel
      const target = (y * width + x) * 4

      data[target] = bytes[source + r]
      data[target + 1] = bytes[source + g]
      data[target + 2] = bytes[source + b]
      data[target + 3] = 255
    }
  }

  return { width, height, data }
}
