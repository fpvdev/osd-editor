import { useEffect, useEffectEvent, useRef, useState, type SyntheticEvent } from 'react'

import { useKeyDown } from '@/hooks/useKeyDown'
import { useMouseFocus } from '@/hooks/useMouseFocus'
import { isPopupOpen } from '@/hooks/useOutsideClick'
import { isTyping } from '@/hooks/useUndoKeys'
import { startOf, type Clip } from '@/lib/video/clips'

const BUTTONS = 'button, a, [role="tab"], [role="combobox"], [role="checkbox"]'

/** The shown time of the log changes as often as that of a video. */
const UPDATE_MS = 250

export interface Playback {
  /** Changes a few times in a second. */
  time: number
  /** The same time, but in the clip that is open. */
  clipTime: number
  isPlaying: boolean
  /** The exact time in the clip. */
  now: () => number
  seek: (time: number) => void
  playFrom: (time: number) => void
  toggle: () => void
  pause: () => void
}

/** The time changes only a few times in a second, but this is right at any moment. */
export const exactTime = ({ time, clipTime, now }: Playback) => time - clipTime + now()

type VideoEvent = SyntheticEvent<HTMLVideoElement>

const isInButton = (target: EventTarget | null) =>
  target instanceof Element && target.closest(BUTTONS) !== null

/** Space starts and stops the playback, unless a button was reached with the Tab key. */
export function useSpaceKey(onPress: () => void) {
  const mouseFocus = useMouseFocus()

  const handleKeyDown = (event: KeyboardEvent) => {
    const isForButton = isInButton(event.target) && !mouseFocus.isClicked()

    if (event.key !== ' ' || isTyping(event.target) || isForButton || isPopupOpen()) {
      return
    }

    event.preventDefault()
    mouseFocus.drop()
    onPress()
  }

  useKeyDown(handleKeyDown, { isFirst: true })
}

/** Plays one of the clips, or all of them in a row. */
export function useVideoPlayback(clips: Clip[]) {
  const ref = useRef<HTMLVideoElement>(null)
  const [isAll, setIsAll] = useState(clips.length > 1)
  /** The time is that of the clip. */
  const [{ index, time: clipTime }, setPosition] = useState({ index: 0, time: 0 })
  const [isPlaying, setIsPlaying] = useState(false)
  const clip = clips[index]
  const next = isAll ? clips[index + 1] : undefined
  const start = isAll ? startOf(clips, index) : 0

  const open = (position: { index: number; time: number }) => {
    setPosition(position)

    if (position.index === index && ref.current) {
      ref.current.currentTime = position.time
    }
  }

  const positionOf = (time: number) => {
    if (!isAll) {
      return { index, time }
    }

    const found = clips.findLastIndex((_, i) => startOf(clips, i) <= time)

    return { index: found, time: time - startOf(clips, found) }
  }

  const play = () => void ref.current?.play().catch(() => setIsPlaying(false))

  const playFrom = (time: number) => {
    const position = positionOf(time)

    open(position)

    if (position.index === index) {
      play()
    } else {
      // The other file goes on when it is open.
      setIsPlaying(true)
    }
  }

  const toggle = () => {
    if (isPlaying) {
      ref.current?.pause()
      setIsPlaying(false)
    } else if (isAll && index > 0 && ref.current?.ended) {
      playFrom(0)
    } else {
      play()
    }
  }

  /** Goes on with a file that has just been opened. */
  const resume = useEffectEvent(() => {
    const video = ref.current

    if (!video || video.readyState < HTMLMediaElement.HAVE_METADATA) {
      return
    }

    // Even a seek to the same time takes a while.
    if (video.currentTime !== clipTime) {
      video.currentTime = clipTime
    }

    if (isPlaying) {
      play()
    }
  })

  useEffect(() => resume(), [index])

  const playback: Playback = {
    time: start + clipTime,
    clipTime,
    isPlaying,
    now: () => {
      const video = ref.current
      const isReady = video && video.readyState >= HTMLMediaElement.HAVE_METADATA

      return isReady ? video.currentTime : clipTime
    },
    seek: (time) => open(positionOf(time)),
    playFrom,
    toggle,
    pause: () => ref.current?.pause(),
  }

  return {
    playback,
    clip,
    isAll,
    openAll: () => setIsAll(true),
    openClip: (nextIndex: number) => {
      setIsAll(false)

      if (nextIndex !== index) {
        open({ index: nextIndex, time: 0 })
      }
    },
    player: {
      ref,
      clip,
      /** It is loaded in advance, so that there is no pause before it. */
      next,
      events: {
        // The video is opened again when another layout is chosen.
        onLoadedMetadata: () => resume(),
        onTimeUpdate: ({ currentTarget: { seeking, currentTime } }: VideoEvent) =>
          setPosition((shown) =>
            seeking || shown.index !== index ? shown : { index, time: currentTime },
          ),
        onPlay: () => setIsPlaying(true),
        onPause: ({ currentTarget }: VideoEvent) => !currentTarget.ended && setIsPlaying(false),
        onEnded: () => {
          if (next) {
            open({ index: index + 1, time: 0 })
          } else {
            setIsPlaying(false)
          }
        },
      },
    },
  }
}

export type VideoPlayer = ReturnType<typeof useVideoPlayback>['player']

/** Plays the log without a video. */
export function useLogPlayback(duration: number): Playback {
  /** The time when the playback began or stopped. */
  const position = useRef({ time: 0, startedAt: 0 })
  const [time, setTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)

  const now = () => {
    const passed = isPlaying ? (performance.now() - position.current.startedAt) / 1000 : 0

    return Math.min(duration, position.current.time + passed)
  }

  const seek = (next: number) => {
    position.current = { time: next, startedAt: performance.now() }
    setTime(next)
  }

  const pause = () => {
    seek(now())
    setIsPlaying(false)
  }

  const playFrom = (next: number) => {
    seek(next)
    setIsPlaying(true)
  }

  const toggle = () => {
    if (isPlaying) {
      pause()
    } else {
      playFrom(now() >= duration ? 0 : now())
    }
  }

  const update = useEffectEvent(() => {
    if (now() >= duration) {
      pause()
    } else {
      setTime(now())
    }
  })

  useEffect(() => {
    if (!isPlaying) {
      return
    }

    const timer = setInterval(() => update(), UPDATE_MS)

    return () => clearInterval(timer)
  }, [isPlaying])

  return { time, clipTime: time, isPlaying, now, seek, playFrom, toggle, pause }
}
