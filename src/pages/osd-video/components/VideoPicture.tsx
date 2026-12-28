import { useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { percentRect, type VideoFrameLayout } from '@/lib/video/frame'

import type { VideoPlayer } from '../hooks/usePlayback'

interface PlayedVideoProps {
  file: File
  layout: VideoFrameLayout
  player: VideoPlayer
  /** Otherwise it is only loaded. */
  isShown: boolean
}

function PlayedVideo({ file, layout, player, isShown }: PlayedVideoProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [hasFailed, setHasFailed] = useState(false)

  useImperativeHandle(isShown ? player.ref : null, () => video.current!)

  useEffect(() => {
    const url = URL.createObjectURL(file)

    video.current!.src = url

    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (!isShown) {
      video.current!.pause()
      video.current!.currentTime = 0
    }
  }, [isShown])

  return (
    <>
      <video
        ref={video}
        playsInline
        preload="auto"
        onError={() => setHasFailed(true)}
        className={cn('absolute max-w-none', !isShown && 'invisible')}
        style={percentRect(layout.video)}
        {...(isShown && player.events)}
      />
      {isShown && hasFailed && (
        <p className="absolute inset-x-8 top-1/3 z-10 rounded-lg bg-black/80 p-4 text-center text-sm text-pretty text-white">
          This browser cannot play the video. Air units record H.265, which plays in Chrome, Edge
          and Safari on most computers.
        </p>
      )}
    </>
  )
}

interface VideoPictureProps {
  layout: VideoFrameLayout
  /** Without a video the OSD has a transparent background. */
  player: VideoPlayer | null
  /** The picture in the goggles. */
  children: ReactNode
}

/** The frame that will be saved. */
export function VideoPicture({ layout, player, children }: VideoPictureProps) {
  return (
    <div
      className={cn(
        'relative mx-auto w-full max-w-(--picture) overflow-hidden rounded-lg',
        player ? 'bg-black' : 'backdrop-checker',
      )}
      style={{ aspectRatio: layout.aspect }}
    >
      {player &&
        [player.clip, player.next].map(
          (clip) =>
            clip && (
              <PlayedVideo
                key={clip.label}
                file={clip.video.file}
                layout={layout}
                player={player}
                isShown={clip === player.clip}
              />
            ),
        )}
      <div className="absolute" style={percentRect(layout.picture)}>
        {children}
      </div>
    </div>
  )
}
