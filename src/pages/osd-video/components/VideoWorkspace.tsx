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
import {
  creditOf,
  loadOverlays,
  missingElements,
  withCustomElements,
} from '@/lib/video/customElements'
import { layoutFrame } from '@/lib/video/frame'
import { cutClips, type ClipCut } from '@/lib/video/pieces'
import { placeRecording, spanOf, type Timing } from '@/lib/video/recording'

import { useChosenPlayback } from '../hooks/useChosenPlayback'
import { useChosenTime } from '../hooks/useChosenTime'
import { useFirstLayout } from '../hooks/useFirstLayout'
import { useFlightFont } from '../hooks/useFlightFont'
import { useFrameChoice } from '../hooks/useFrameChoice'
import { useLogScreens } from '../hooks/useLogScreens'
import type { OpenedClips } from '../hooks/useOpenedClips'
import { unsavedNote, useOpenedLayout } from '../hooks/useOpenedLayout'
import { useOsdOptions } from '../hooks/useOsdOptions'
import { useSeekKeys } from '../hooks/useSeekKeys'
import { useSpaceKey } from '../hooks/useSpaceKey'
import { useSyncBlock } from '../hooks/useSyncBlock'
import { useVideoEdits } from '../hooks/useVideoEdits'
import type { OpenedLog } from '../hooks/useVideoFiles'
import type { VideoSync } from '../hooks/useVideoSync'

import { CropDialog } from './CropDialog'
import { EditorColumns } from './EditorColumns'
import { LayoutDialog } from './LayoutDialog'
import { LogCanvas } from './LogCanvas'
import { PictureOptions } from './PictureOptions'
import { PlaybackBar } from './PlaybackBar'
import { SaveVideoDialog } from './SaveVideoDialog'
import { SlidingBlock } from './SlidingBlock'
import { SyncButton } from './SyncButton'
import { TimeShift } from './TimeShift'
import { VideoPicture } from './VideoPicture'

/** The video leaves a place for the player under it. */
const SPACE_BELOW = '12rem'
const SPACE_BELOW_WITH_SHIFT = '18rem'

/** Quick shifts are one step of the history. */
const SHIFT = 'shift'
const SYNC_TOLERANCE = 0.001

type OpenDialog = 'font' | 'layout' | 'crop' | 'save'

interface VideoWorkspaceProps {
  opened: OpenedClips
  /** Null without a video. */
  sync: VideoSync | null
  log: OpenedLog
  /** The time of the log when the first clip is expected to begin. */
  expectedStart: number
  /** It was found by the video, and is used until another one is chosen. */
  syncedTiming: Timing
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD of the log and changes its elements. */
export function VideoWorkspace(props: VideoWorkspaceProps) {
  const { opened, sync, log, expectedStart, syncedTiming, onLeave } = props
  const { name, rename, clips, clip, shownClips, parts, player } = opened
  const { flight } = log
  const firstLayout = useFirstLayout(log)
  const edits = useVideoEdits(firstLayout, OSD_FIRMWARES[flight.firmware].format)
  const { layout, params, videoSettings, apply, setTiming, step, canUndo, canRedo } = edits
  const chosenTime = useChosenTime(shownClips, opened.playback, edits)
  const playback = useChosenPlayback(opened.playback, chosenTime)
  const model = useMemo(() => createModel(layout.source), [layout.source])
  const openedLayout = useOpenedLayout(firstLayout, model, edits)
  const timing = edits.timing ?? syncedTiming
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
  const videoModel = useMemo(
    () => withCustomElements(model, display, flight),
    [model, display, flight],
  )
  const missing = useMemo(() => missingElements(flight), [flight])
  const elements = useElements(
    { model: videoModel, values, screen, display, missing },
    apply,
    edits.steppedFrom,
  )
  const { measures, shownValues, selection } = elements

  const { from, to } = spanOf(recording, cutClips(shownClips, chosenTime.range))

  const shownScreen = useMemo(
    () => createScreen(screen, shownValues, { from, to }),
    [createScreen, screen, shownValues, from, to],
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

  const createSavedScreen = (id: number, cuts: ClipCut[]) =>
    createScreen(id, values, spanOf(recording, cuts))

  const warnings = screenWarnings(
    model,
    { values, screen, measures, isSupported: supported !== null, isAnalog },
    viewFont.firmware,
  )

  const frame = layoutFrame({
    id: player ? frameChoice.id : 'video',
    size,
    margin: options.margin / 100,
    crop: frameChoice.crop,
  })

  const syncBlock = useSyncBlock(sync?.state ?? null)
  const hasTimeShift = sync !== null && syncBlock.isOpen
  const syncedShift = sync?.lastFound ? expectedStart - sync.lastFound.recordingStart : 0
  // The time can be changed by hand, and also by an undo.
  const isManual =
    sync?.state.status !== 'comparing' && Math.abs(shift - syncedShift) > SYNC_TOLERANCE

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
        onRename={rename}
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
          label={player ? 'Save video' : 'Save OSD'}
          icon={<DownloadIcon />}
          variant="default"
          onClick={() => openDialog('save')}
        />
      </AppHeader>

      <EditorColumns
        aspect={frame.aspect}
        spaceBelow={hasTimeShift ? SPACE_BELOW_WITH_SHIFT : SPACE_BELOW}
        panel={
          <ElementPanel model={videoModel} screen={screen} elements={elements} missing={missing} />
        }
      >
        <VideoPicture layout={frame} player={player}>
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
                picture={frame.picture}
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
        <div>
          <PictureOptions
            parts={parts}
            frame={player && frameChoice}
            options={options}
            screens={screens}
            guides={{ hasGrid, hasCenter, showGrid, showCenter }}
            chosenTime={chosenTime}
            duration={duration}
            emptyNote={
              logTimeIn(clip, playback.clipTime) === null
                ? 'The log has nothing for this moment'
                : null
            }
            timeButton={
              sync && (
                <SyncButton
                  status={isManual ? { status: 'manual' } : sync.state}
                  isOpen={syncBlock.isOpen}
                  onClick={syncBlock.toggle}
                />
              )
            }
            onCrop={() => openDialog('crop')}
          />
          <SlidingBlock isOpen={hasTimeShift}>
            {sync && (
              <TimeShift
                log={flight}
                shift={shift}
                maxShift={flight.end - flight.start}
                status={isManual ? { status: 'manual' } : sync.state}
                onSync={() =>
                  sync.start(clip, (found) =>
                    setTiming({ shift: expectedStart - found.recordingStart, drift: found.drift }),
                  )
                }
                onCancel={sync.cancel}
                onShift={moveOsd}
                onMoment={(time) => moveOsd(shift + logTime - time)}
              />
            )}
          </SlidingBlock>
        </div>
        <ScreenNotes warnings={warnings} note={null} />
      </EditorColumns>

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
      {dialog === 'crop' && player && (
        <CropDialog
          video={player.ref}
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
          hasVideo={player !== null}
          isSyncing={sync?.state.status === 'comparing'}
          layout={frame}
          osd={{
            font,
            screenOf: createSavedScreen,
            osdAt,
            // They are the same on all screens.
            load: (cuts, signal) => loadOverlays(createSavedScreen(screen, cuts).overlays, signal),
          }}
          credit={creditOf(values, flight)}
          chosenRange={chosenTime.isChosen ? chosenTime.range : null}
          logEndIn={player && ((shownClip) => recording.clipTimeOf(shownClip, flight.end))}
          onClose={closeDialog}
        />
      )}
    </>
  )
}
