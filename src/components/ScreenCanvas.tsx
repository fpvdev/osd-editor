import { useEffect, useRef } from 'react'

import { drawScreen } from '@/lib/ardupilot/draw'
import { sensorsAt, type SceneId } from '@/lib/ardupilot/flight'
import { CAMERAS, PICTURE, type CameraId, type Display } from '@/lib/ardupilot/goggles'
import { placeGlyphs, startMemory } from '@/lib/ardupilot/layout'
import { elementOf, type Params } from '@/lib/ardupilot/params'
import type { Sensors } from '@/lib/ardupilot/sensors'
import type { OsdFont } from '@/lib/font/types'

const FRAMES_PER_SECOND = 10
const BLINK_SECONDS = 1
const START_TIME = 3
const PITCH_DEGREES_PER_ROW = 5

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

/** A sky and ground split that continues the line of the artificial horizon. */
function horizonBackground(
  { left, top, cellWidth, cellHeight }: Display,
  center: { x: number; y: number },
  width: number,
  sensors: Sensors,
) {
  const angle = Math.PI - sensors.roll
  const [x, y] = [Math.sin(angle), -Math.cos(angle)]
  const { height } = PICTURE
  const pitchRows = (sensors.pitch * 180) / Math.PI / PITCH_DEGREES_PER_ROW
  const fromCenterX = left + (center.x + 0.5) * cellWidth - PICTURE.width / 2
  const fromCenterY = top + (center.y + 0.5 + pitchRows) * cellHeight - height / 2
  const length = Math.abs(width * x) + Math.abs(height * y)
  const split = 50 + ((fromCenterX * x + fromCenterY * y) / length) * 100

  return `linear-gradient(${angle.toFixed(4)}rad, oklch(0.55 0.1 250), oklch(0.8 0.05 230) ${split.toFixed(2)}%, oklch(0.5 0.05 140) ${(split + 0.3).toFixed(2)}%, oklch(0.36 0.05 130))`
}

interface ScreenCanvasProps {
  font: OsdFont
  params: Params
  screen: number
  scene: SceneId
  display: Display
  camera: CameraId
  isPlaying: boolean
}

/** The picture in the goggles: the camera and the OSD over it. */
export function ScreenCanvas(props: ScreenCanvasProps) {
  const { font, params, screen, scene, display, camera, isPlaying } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cameraRef = useRef<HTMLDivElement>(null)
  const timeRef = useRef(START_TIME)
  const { tile, glyphs } = font
  const { columns, rows } = display
  const { width } = CAMERAS.find(({ id }) => id === camera)!

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d')
    const background = cameraRef.current

    if (!context || !background) {
      return
    }

    const horizon = elementOf(params, screen, 'HORIZON')
    const hasHorizon = horizon.isEnabled && !display.isStretched
    const center = hasHorizon ? horizon : { x: (columns - 1) / 2, y: (rows - 1) / 2 }
    const memory = startMemory(sensorsAt(timeRef.current, scene, params), params)

    const drawCamera = () => {
      const sensors = sensorsAt(timeRef.current, scene, params)

      background.style.background = horizonBackground(display, center, width, sensors)
    }

    const drawOsd = () => {
      const time = timeRef.current
      const isBlinkHidden = isPlaying && time % BLINK_SECONDS < BLINK_SECONDS / 2
      const sensors = sensorsAt(time, scene, params)
      const drawn = drawScreen(params, screen, sensors, memory, isBlinkHidden)

      context.clearRect(0, 0, context.canvas.width, context.canvas.height)

      for (const [position, { glyph }] of placeGlyphs(drawn, display)) {
        if (!glyphs[glyph]) {
          continue
        }

        const image = new ImageData(new Uint8ClampedArray(glyphs[glyph]), tile.width, tile.height)
        const row = Math.floor(position / columns)

        context.putImageData(image, (position % columns) * tile.width, row * tile.height)
      }
    }

    drawCamera()
    drawOsd()

    if (!isPlaying) {
      return
    }

    let previous = performance.now()
    let drawnFrame = -1

    let request = requestAnimationFrame(function animate(now) {
      timeRef.current += Math.min(0.1, Math.max(0, now - previous) / 1000)
      previous = now
      drawCamera()
      const frame = Math.floor(timeRef.current * FRAMES_PER_SECOND)

      if (frame !== drawnFrame) {
        drawnFrame = frame
        drawOsd()
      }

      request = requestAnimationFrame(animate)
    })

    return () => cancelAnimationFrame(request)
  }, [glyphs, tile, params, screen, scene, display, columns, rows, width, isPlaying])

  return (
    <div className="absolute inset-0 overflow-hidden rounded-lg bg-black">
      <div
        ref={cameraRef}
        className="absolute inset-y-0 left-1/2 -translate-x-1/2"
        style={{ width: percent(width, PICTURE.width) }}
      />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`OSD screen ${screen}`}
        width={columns * tile.width}
        height={rows * tile.height}
        className="absolute"
        style={{
          left: percent(display.left, PICTURE.width),
          top: percent(display.top, PICTURE.height),
          width: percent(columns * display.cellWidth, PICTURE.width),
          height: percent(rows * display.cellHeight, PICTURE.height),
        }}
      />
    </div>
  )
}
