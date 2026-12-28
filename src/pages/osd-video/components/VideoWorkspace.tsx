import { DownloadIcon, LayoutDashboardIcon, TypeIcon } from 'lucide-react'
import { useMemo, useState, type MouseEvent } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { ElementPanel } from '@/components/ElementPanel'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { ScreenNotes } from '@/components/ScreenNotes'
import { ScreenStage } from '@/components/ScreenStage'
import { ViewFontDialog } from '@/components/ViewFontDialog'
import { useElementKeys } from '@/hooks/useElementKeys'
import { useElements } from '@/hooks/useElements'
import { useLayoutGoggles } from '@/hooks/useGoggles'
import { createModel, OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import { gridLabel } from '@/lib/osd/model'
import { screenWarnings } from '@/lib/osd/warnings'
import { SECTIONS } from '@/lib/sections'
import { modesInClips } from '@/lib/video/clipModes'
import { startOf, type Clip } from '@/lib/video/clips'
import { missingElements, withCustomElements } from '@/lib/video/customElements'
import { layoutFrame } from '@/lib/video/frame'
import { placeRecording, type Timing } from '@/lib/video/recording'

import { useChosenPlayback } from '../hooks/useChosenPlayback'
import { useChosenTime } from '../hooks/useChosenTime'
import { useFirstLayout } from '../hooks/useFirstLayout'
import { useFlightFont } from '../hooks/useFlightFont'
import { useFrameChoice } from '../hooks/useFrameChoice'
import { useLogScreens } from '../hooks/useLogScreens'
import type { MatchState, MotionMatch } from '../hooks/useMotionMatch'
import { unsavedNote, useOpenedLayout } from '../hooks/useOpenedLayout'
import { useOsdOptions } from '../hooks/useOsdOptions'
import type { Playback, VideoPlayer } from '../hooks/usePlayback'
import { useSeekKeys } from '../hooks/useSeekKeys'
import { useSpaceKey } from '../hooks/useSpaceKey'
import { useVideoEdits } from '../hooks/useVideoEdits'
import type { OpenedLog } from '../hooks/useVideoFiles'

import { CropDialog } from './CropDialog'
import { LayoutDialog } from './LayoutDialog'
import { LogCanvas } from './LogCanvas'
import { PictureOptions, type PartChoice } from './PictureOptions'
import { PlaybackBar } from './PlaybackBar'
import { SaveVideoDialog } from './SaveVideoDialog'
import { TimeShift } from './TimeShift'
import { VideoPicture } from './VideoPicture'

/** The video leaves a place for the player and the time shift under it. */
const SPACE_BELOW = '19.5rem'
/** There is no time shift without a video. */
const SPACE_BELOW_LOG = '12rem'

/** Controls next to a tall picture need more place than the picture. */
const MIN_COLUMN = '28rem'

/** Quick shifts are one step of the history. */
const SHIFT = 'shift'
const MATCH_TOLERANCE = 0.001

type OpenDialog = 'font' | 'layout' | 'crop' | 'save'

interface VideoWorkspaceProps {
  name: string
  clips: Clip[]
  /** The one that is played now. */
  clip: Clip
  /** They are played in a row. */
  shownClips: Clip[]
  /** Chooses the shown clips. */
  parts: PartChoice | null
  playback: Playback
  /** Without it only the OSD is shown. */
  video: { player: VideoPlayer; match: MotionMatch } | null
  log: OpenedLog
  /** The time of the log when the first clip is expected to begin. */
  expectedStart: number
  /** It was found by the video, and is used until another one is chosen. */
  matchedTiming: Timing
  onRename: (name: string) => void
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD of the log and changes its elements. */
export function VideoWorkspace(props: VideoWorkspaceProps) {
  const { name, clips, clip, shownClips, parts, video } = props
  const { log, expectedStart, matchedTiming, onRename, onLeave } = props
  const { flight } = log
  const firstLayout = useFirstLayout(log)
  const edits = useVideoEdits(firstLayout, OSD_FIRMWARES[flight.firmware].format)
  const { layout, params, videoSettings, apply, setTiming, step, canUndo, canRedo } = edits
  const chosenTime = useChosenTime(shownClips, props.playback, edits)
  const playback = useChosenPlayback(props.playback, chosenTime)
  const model = useMemo(() => createModel(layout.source), [layout.source])
  const openedLayout = useOpenedLayout(firstLayout, model, edits)
  const timing = edits.timing ?? matchedTiming
  const { shift, drift } = timing

  const [dialog, setDialog] = useState<OpenDialog | null>(flight.layout === null ? 'layout' : null)
  const [hasGrid, showGrid] = useState(false)
  const [hasCenter, showCenter] = useState(false)
  const size = clip.video.video
  const options = useOsdOptions(model.isInFeet(params), videoSettings)
  const frameChoice = useFrameChoice(size, videoSettings)
  const [goggles] = useLayoutGoggles(model.goggles, params, apply)
  const isAnalog = model.goggles.isAnalog(goggles)
  const { font, viewFont, values, choose: chooseFont } = useFlightFont(model, edits, isAnalog)

  const recordingStart = expectedStart - shift
  const recording = placeRecording(recordingStart, flight.clockRate * (1 + drift))

  const logTime = recording.logTimeOf(clip, playback.clipTime)
  const duration = startOf(shownClips, shownClips.length)
  const modes = modesInClips(shownClips, flight.modes, recording.clipTimeOf)

  const screens = useLogScreens({
    flight,
    model,
    source: layout.source,
    values,
    goggles,
    options,
    screen: edits.screen,
    onChoose: edits.chooseScreen,
  })
  const { screenAt, supportedDisplay, createScreen } = screens
  const screen = screenAt(logTime)
  const supported = useMemo(() => supportedDisplay(screen), [supportedDisplay, screen])
  const display = supported ?? FALLBACK_DISPLAY
  const videoModel = useMemo(() => withCustomElements(model, display), [model, display])
  const missing = useMemo(() => missingElements(flight), [flight])
  const elements = useElements(
    { model: videoModel, values, screen, display, missing },
    apply,
    edits.steppedFrom,
  )
  const { measures, shownValues, selection } = elements

  const shownScreen = useMemo(
    () => createScreen(screen, shownValues),
    [createScreen, screen, shownValues],
  )

  useElementKeys(elements)
  useSpaceKey(playback.toggle)
  useSeekKeys(playback, duration, selection.size === 0)

  /** Null when the log has nothing for the moment. */
  const logTimeIn = (shownClip: Clip, time: number) => {
    const shown = recording.logTimeOf(shownClip, time)

    return shown < flight.start || shown > flight.end ? null : shown
  }

  const osdAt = (shownClip: Clip, time: number) => {
    const shown = logTimeIn(shownClip, time)

    return shown === null ? null : { screen: screenAt(shown), logTime: shown }
  }

  const warnings = screenWarnings(
    model,
    { values, screen, measures, isSupported: supported !== null, isAnalog },
    viewFont.firmware,
  )

  const frame = layoutFrame({
    id: video ? frameChoice.id : 'video',
    size,
    margin: options.margin / 100,
    crop: frameChoice.crop,
  })

  // The time can be changed after a match, also by an undo.
  const isOutdated = (state: MatchState) =>
    state.status === 'found' && Math.abs(state.recordingStart - recordingStart) > MATCH_TOLERANCE

  const moveOsd = (next: number) => setTiming({ shift: next, drift }, SHIFT)
  const closeDialog = () => setDialog(null)

  const openDialog = (next: OpenDialog) => {
    playback.pause()
    setDialog(next)
  }

  return (
    <>
      <AppHeader
        section={SECTIONS.video}
        title={name}
        badge={gridLabel(display)}
        onRename={onRename}
        onLeave={onLeave}
        isWide
      >
        <UndoButtons canUndo={canUndo} canRedo={canRedo} onStep={step} />
        <HeaderButton label="Font" icon={<TypeIcon />} onClick={() => openDialog('font')} />
        <HeaderButton
          label="Layout"
          icon={<LayoutDashboardIcon />}
          note={unsavedNote(openedLayout.saved, openedLayout.content)}
          onClick={() => openDialog('layout')}
        />
        <HeaderButton
          label={video ? 'Save video' : 'Save OSD'}
          icon={<DownloadIcon />}
          variant="default"
          onClick={() => openDialog('save')}
        />
      </AppHeader>

      <main
        className="mx-auto px-4 py-4 sm:px-6 lg:max-w-[calc(var(--column)+38.5rem)]"
        style={
          {
            '--picture': `max(${MIN_COLUMN} * ${Math.min(1, frame.aspect)}, (100svh - ${video ? SPACE_BELOW : SPACE_BELOW_LOG}) * ${frame.aspect})`,
            '--column': `max(${MIN_COLUMN}, var(--picture))`,
          } as React.CSSProperties
        }
      >
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,var(--column))_minmax(19rem,1fr)] lg:items-start lg:gap-6">
          <div className="space-y-3">
            <VideoPicture layout={frame} player={video?.player ?? null}>
              <ScreenStage
                display={display}
                hasGrid={hasGrid}
                hasCenter={hasCenter}
                labels={videoModel.labels}
                elements={elements}
              >
                {font && (
                  <LogCanvas
                    font={font}
                    screen={shownScreen}
                    getTime={() => logTimeIn(clip, playback.now())}
                  />
                )}
              </ScreenStage>
            </VideoPicture>
            <PlaybackBar
              playback={playback}
              duration={duration}
              modes={modes}
              chosenTime={chosenTime}
            />
            <PictureOptions
              parts={parts}
              frame={video && frameChoice}
              options={options}
              screens={screens}
              guides={{ hasGrid, hasCenter, showGrid, showCenter }}
              chosenTime={chosenTime}
              duration={duration}
              isInLog={logTimeIn(clip, playback.clipTime) !== null}
              onCrop={() => openDialog('crop')}
            />
            {video && (
              <TimeShift
                log={flight}
                shift={shift}
                maxShift={flight.end - flight.start}
                state={isOutdated(video.match.state) ? { status: 'idle' } : video.match.state}
                onMatch={() =>
                  video.match.start(clip, (found) =>
                    setTiming({ shift: expectedStart - found.recordingStart, drift: found.drift }),
                  )
                }
                onCancel={video.match.cancel}
                onShift={moveOsd}
                onMoment={(time) => moveOsd(shift + logTime - time)}
              />
            )}
            <ScreenNotes warnings={warnings} note={null} />
          </div>

          <div className="lg:sticky lg:top-18 lg:flex lg:h-[calc(100svh-5.5rem-1px)] lg:flex-col [&>*]:lg:h-full">
            <ElementPanel
              model={videoModel}
              screen={screen}
              elements={elements}
              missing={missing}
            />
          </div>
        </div>
      </main>

      {dialog === 'font' && (
        <ViewFontDialog current={viewFont.name} onChoose={chooseFont} onClose={closeDialog} />
      )}
      {dialog === 'layout' && (
        <LayoutDialog
          flight={flight}
          logName={log.name}
          content={openedLayout.content}
          saved={openedLayout.saved}
          onSave={openedLayout.save}
          onChoose={(next, id) => {
            elements.selectNone()
            openedLayout.open(next, id)
          }}
          onClose={closeDialog}
        />
      )}
      {dialog === 'crop' && video && (
        <CropDialog
          video={video.player.ref}
          size={size}
          crop={frameChoice.crop}
          onChoose={(crop) => {
            frameChoice.chooseCrop(crop)
            closeDialog()
          }}
          onClose={closeDialog}
        />
      )}
      {dialog === 'save' && font && (
        <SaveVideoDialog
          name={name}
          clips={clips}
          clip={clip}
          isAll={shownClips.length > 1}
          hasVideo={video !== null}
          isMatching={video?.match.state.status === 'comparing'}
          layout={frame}
          osd={{ font, screenOf: (id) => createScreen(id, values), osdAt }}
          chosenRange={chosenTime.isChosen ? chosenTime.range : null}
          onClose={closeDialog}
        />
      )}
    </>
  )
}
