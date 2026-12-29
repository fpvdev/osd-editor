import { useState } from 'react'

import { withoutExtension } from '@/lib/fileName'
import type { Clip } from '@/lib/video/clips'

import type { PartChoice } from '../components/PictureOptions'

import { useLogPlayback, useVideoPlayback } from './usePlayback'

const ALL = 'all'

const optionsOf = (clips: Clip[]) => clips.map(({ label }) => ({ id: label, label }))

/** The files of a video: which of them are open, and how they are played. */
export function useVideoClips(clips: Clip[]) {
  const [name, rename] = useState(() => withoutExtension(clips[0].video.file.name))
  const { playback, player, clip, isAll, openAll, openClip } = useVideoPlayback(clips)

  const parts: PartChoice = {
    label: 'Part of the recording',
    options: [{ id: ALL, label: 'All parts' }, ...optionsOf(clips)],
    value: isAll ? ALL : clip.label,
    onChange: (id) =>
      id === ALL ? openAll() : openClip(clips.findIndex(({ label }) => label === id)),
  }

  return {
    name,
    rename,
    clips,
    clip,
    shownClips: isAll ? clips : [clip],
    parts: clips.length > 1 ? parts : null,
    playback,
    player,
  }
}

/** The parts of an OSD without a video. One of them is open. */
export function useEmptyClips(clips: Clip[], first: Clip, label: string) {
  const [clip, setClip] = useState(first)
  const [chosenName, rename] = useState<string | null>(null)
  const playback = useLogPlayback(clip.video.duration)

  const parts: PartChoice = {
    label,
    options: optionsOf(clips),
    value: clip.label,
    onChange: (id) => {
      setClip(clips.find((option) => option.label === id)!)
      playback.seek(0)
    },
  }

  return {
    name: chosenName ?? withoutExtension(clip.video.file.name),
    rename,
    clips: [clip],
    clip,
    shownClips: [clip],
    parts: clips.length > 1 ? parts : null,
    playback,
    player: null,
  }
}

export type OpenedClips = ReturnType<typeof useVideoClips> | ReturnType<typeof useEmptyClips>
