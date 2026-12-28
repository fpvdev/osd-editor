import type { GlyphSet } from '../font/types'
import { PICTURE } from '../osd/display'
import { osdSize } from '../osd/paint'

import { scaleRect, type Rect, type Size, type VideoFrameLayout } from './frame'
import { createLayerPainter, type OsdScreen } from './layer'

export interface OsdSource {
  font: GlyphSet
  screenOf: (id: number) => OsdScreen
  /** What the OSD shows at a second of the video, or null when the log has nothing. */
  osdAt: (time: number) => { screen: number; logTime: number } | null
}

/** How far a pixel can reach over its edges when the OSD changes its size. */
const BLUR = 4

interface ComposerOptions {
  osd: OsdSource
  layout: VideoFrameLayout
  size: Size
}

function createLayer(font: GlyphSet, screen: OsdScreen) {
  const { width, height } = osdSize(font, screen.display)
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')!
  const paint = createLayerPainter(font, screen)

  return { canvas, display: screen.display, update: (time: number) => paint(context, time) }
}

type Layer = ReturnType<typeof createLayer>

/** Draws the OSD for the frames of a saved video. */
export function createComposer({ osd, layout, size }: ComposerOptions) {
  const layers = new Map<number, Layer>()
  const video = scaleRect(layout.video, size)
  const picture = scaleRect(layout.picture, size)
  const scale = picture.width / PICTURE.width
  const whole: Rect = { left: 0, top: 0, ...size }
  let shown: Layer | null | undefined

  const layerOf = (screen: number) => {
    const layer = layers.get(screen) ?? createLayer(osd.font, osd.screenOf(screen))

    layers.set(screen, layer)

    return layer
  }

  /** Finds what is shown and where the picture has changed. */
  const update = (time: number) => {
    const next = osd.osdAt(time)
    const layer = next && layerOf(next.screen)
    const area = next && layer ? layer.update(next.logTime) : null
    const isSameLayer = layer === shown

    shown = layer

    return { layer, changed: isSameLayer ? area && layer && placeArea(layer, area) : whole }
  }

  const placeOf = ({ display }: Layer) => ({
    left: picture.left + display.left * scale,
    top: picture.top + display.top * scale,
    width: display.columns * display.cellWidth * scale,
    height: display.rows * display.cellHeight * scale,
  })

  /** Finds the pixels that an area of the layer goes to. */
  const placeArea = (layer: Layer, area: Rect): Rect => {
    const place = placeOf(layer)
    const scaleX = place.width / layer.canvas.width
    const scaleY = place.height / layer.canvas.height
    const left = Math.max(0, Math.floor(place.left + area.left * scaleX) - BLUR)
    const top = Math.max(0, Math.floor(place.top + area.top * scaleY) - BLUR)
    const right = Math.ceil(place.left + (area.left + area.width) * scaleX) + BLUR
    const bottom = Math.ceil(place.top + (area.top + area.height) * scaleY) + BLUR

    return {
      left,
      top,
      width: Math.min(size.width, right) - left,
      height: Math.min(size.height, bottom) - top,
    }
  }

  const drawLayer = (context: OffscreenCanvasRenderingContext2D, layer: Layer) => {
    const { left, top, width, height } = placeOf(layer)

    context.imageSmoothingQuality = 'high'
    context.drawImage(layer.canvas, left, top, width, height)
  }

  return {
    /** The OSD over the video. */
    drawOver: (context: OffscreenCanvasRenderingContext2D, frame: VideoFrame, time: number) => {
      const { layer } = update(time)

      context.imageSmoothingQuality = 'high'
      context.fillStyle = 'black'
      context.fillRect(0, 0, size.width, size.height)
      context.drawImage(frame, video.left, video.top, video.width, video.height)

      if (layer) {
        drawLayer(context, layer)
      }
    },
    /** Only the OSD. Returns the area that has changed. */
    drawAlone: (context: OffscreenCanvasRenderingContext2D, time: number) => {
      const { layer, changed } = update(time)

      if (!changed) {
        return null
      }

      const { left, top, width, height } = changed

      context.save()
      context.beginPath()
      context.rect(left, top, width, height)
      context.clip()
      context.clearRect(left, top, width, height)

      if (layer) {
        drawLayer(context, layer)
      }

      context.restore()

      return changed
    },
  }
}

export type Composer = ReturnType<typeof createComposer>
