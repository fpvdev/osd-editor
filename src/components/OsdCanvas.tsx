import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'

import { pageCount, type GlyphSet } from '@/lib/font/types'
import { cameraWidth, PICTURE, type CameraId, type Cell } from '@/lib/osd/display'
import { createPainter, osdSize } from '@/lib/osd/paint'
import { horizonBackground, type Scene } from '@/lib/osd/scene'

const FRAMES_PER_SECOND = 10
const START_TIME = 3

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`

/** Makes the glyphs of the picture clickable. */
export interface GlyphLinks {
  titleOf: (glyph: number) => string
  onOpen: (glyph: number) => void
}

interface OsdCanvasProps {
  font: GlyphSet
  scene: Scene
  label: string
  isPlaying: boolean
  camera?: CameraId
  glyphLinks?: GlyphLinks
  /** Covers the simulated horizon. */
  picture?: ReactNode
}

/** The picture in the goggles: the camera and the OSD over it. */
export function OsdCanvas(props: OsdCanvasProps) {
  const { font, scene, label, isPlaying, camera = 'wide', glyphLinks, picture } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cameraRef = useRef<HTMLDivElement>(null)
  const cellsRef = useRef(new Map<number, Cell>())
  const timeRef = useRef(START_TIME)
  const { glyphs } = font
  const { display, blinkPeriod } = scene
  const { columns, rows } = display
  const width = cameraWidth(camera)
  /** Analog video has nothing outside of the camera image. */
  const sideBar = display.video ? (PICTURE.width - width) / 2 : 0

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d')
    const background = cameraRef.current

    if (!context || !background) {
      return
    }

    const paint = createPainter(font, display)
    const drawFrame = scene.start(timeRef.current, pageCount(font))

    const drawCamera = () => {
      background.style.background = horizonBackground(
        display,
        width,
        scene.horizonAt(timeRef.current),
      )
    }

    const drawOsd = () => {
      const time = timeRef.current
      const isBlinkHidden = isPlaying && time % blinkPeriod < blinkPeriod / 2

      cellsRef.current = drawFrame(time, isBlinkHidden)
      paint(context, cellsRef.current)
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
  }, [font, scene, display, blinkPeriod, width, isPlaying])

  const glyphAt = (event: MouseEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = Math.floor(((event.clientX - bounds.left) / bounds.width) * columns)
    const y = Math.floor(((event.clientY - bounds.top) / bounds.height) * rows)
    const cell = cellsRef.current.get(y * columns + x)

    return cell && glyphs[cell.glyph] ? cell.glyph : null
  }

  const showLink = (event: MouseEvent<HTMLCanvasElement>, { titleOf }: GlyphLinks) => {
    const glyph = glyphAt(event)

    event.currentTarget.style.cursor = glyph === null ? '' : 'pointer'
    event.currentTarget.title = glyph === null ? '' : titleOf(glyph)
  }

  const openLink = (event: MouseEvent<HTMLCanvasElement>, { onOpen }: GlyphLinks) => {
    const glyph = glyphAt(event)

    if (glyph !== null) {
      onOpen(glyph)
    }
  }

  return (
    <div className="absolute inset-0 overflow-hidden rounded-lg bg-black">
      <div
        ref={cameraRef}
        className="absolute inset-y-0 left-1/2 -translate-x-1/2"
        style={{ width: percent(width, PICTURE.width) }}
      >
        {picture}
      </div>
      <div
        className="absolute inset-0"
        style={{ clipPath: `inset(0 ${percent(sideBar, PICTURE.width)})` }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={label}
          {...osdSize(font, display)}
          className="absolute"
          onMouseMove={glyphLinks && ((event) => showLink(event, glyphLinks))}
          onClick={glyphLinks && ((event) => openLink(event, glyphLinks))}
          style={{
            left: percent(display.left, PICTURE.width),
            top: percent(display.top, PICTURE.height),
            width: percent(columns * display.cellWidth, PICTURE.width),
            height: percent(rows * display.cellHeight, PICTURE.height),
          }}
        />
      </div>
    </div>
  )
}
