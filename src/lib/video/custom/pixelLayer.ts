import type { OsdContext } from '../../osd/paint'

interface Area {
  left: number
  top: number
  width: number
  height: number
}

/** A canvas for a part of a picture. Both have the same pixels, so what it keeps stays sharp. */
export function createPixelLayer({ left, top, width, height }: Area) {
  const canvas = new OffscreenCanvas(1, 1)
  const layer = canvas.getContext('2d')!
  let fitted = ''

  const placeOn = (picture: OsdContext) => {
    const { a: scaleX, d: scaleY, e: x, f: y } = picture.getTransform()
    const pixelLeft = Math.floor(x + left * scaleX)
    const pixelTop = Math.floor(y + top * scaleY)

    return {
      pixelLeft,
      pixelTop,
      transform: [scaleX, 0, 0, scaleY, x - pixelLeft, y - pixelTop] as const,
    }
  }

  return {
    context: layer,
    clear: () => layer.clearRect(left, top, width, height),
    /** Returns true when the canvas had to be made anew, so it is empty. */
    fit: (picture: OsdContext) => {
      const { transform } = placeOn(picture)
      const [scaleX, , , scaleY] = transform

      if (transform.join() === fitted) {
        return false
      }

      fitted = transform.join()
      canvas.width = Math.ceil(width * scaleX) + 1
      canvas.height = Math.ceil(height * scaleY) + 1
      layer.setTransform(...transform)

      return true
    },
    drawOn: (picture: OsdContext) => {
      const { pixelLeft, pixelTop } = placeOn(picture)

      picture.save()
      picture.resetTransform()
      picture.drawImage(canvas, pixelLeft, pixelTop)
      picture.restore()
    },
  }
}
