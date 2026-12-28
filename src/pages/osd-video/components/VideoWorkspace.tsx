import { CropIcon, DownloadIcon, Grid3x3Icon, LayoutDashboardIcon, TypeIcon } from 'lucide-react'
import { useCallback, useMemo, useState, type MouseEvent } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { ChoiceSelect } from '@/components/ChoiceSelect'
import { ElementMenu } from '@/components/ElementMenu'
import { ElementPanel } from '@/components/ElementPanel'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { ScreenNotes } from '@/components/ScreenNotes'
import { ScreenStage } from '@/components/ScreenStage'
import { ViewFontDialog } from '@/components/ViewFontDialog'
import { ViewToggle } from '@/components/ViewToggle'
import { Button } from '@/components/ui/button'
import { useAnalogFont } from '@/hooks/useAnalogFont'
import { useElementKeys } from '@/hooks/useElementKeys'
import { useElements } from '@/hooks/useElements'
import { useLayoutGoggles } from '@/hooks/useGoggles'
import { useParamChanges } from '@/hooks/useParamChanges'
import { useViewFont } from '@/hooks/useViewFont'
import { isInFeet } from '@/lib/ardupilot/draw'
import { changeSymbols } from '@/lib/ardupilot/goggles'
import type { FlightLog } from '@/lib/ardupilot/log/flightLog'
import { createLogScene } from '@/lib/ardupilot/log/scene'
import { followScreens } from '@/lib/ardupilot/log/screens'
import { createModel } from '@/lib/ardupilot/model'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import { gridLabel } from '@/lib/osd/model'
import { screenWarnings } from '@/lib/osd/warnings'
import { SECTIONS } from '@/lib/sections'
import type { Values } from '@/lib/values'
import { modesInClips } from '@/lib/video/clipModes'
import { startOf, type Clip } from '@/lib/video/clips'
import { layoutFrame, type FrameId } from '@/lib/video/frame'

import { useChosenPlayback } from '../hooks/useChosenPlayback'
import type { ChosenTime } from '../hooks/useChosenTime'
import { useFrameChoice } from '../hooks/useFrameChoice'
import type { MatchState, MotionMatch } from '../hooks/useMotionMatch'
import type { OpenedLayout, SavedLayout } from '../hooks/useOpenedLayout'
import { useOsdOptions } from '../hooks/useOsdOptions'
import { useSpaceKey, type Playback, type VideoPlayer } from '../hooks/usePlayback'
import { useSeekKeys } from '../hooks/useSeekKeys'
import { useVideoSettings } from '../hooks/useVideoSettings'

import { ChosenTimeFields } from './ChosenTimeFields'
import { CropDialog } from './CropDialog'
import { LayoutDialog } from './LayoutDialog'
import { LogCanvas } from './LogCanvas'
import { OsdOptions } from './OsdOptions'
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

const AS_IN_FLIGHT = 'flight'

/** The time shift is kept next to the parameters, so that both have one history. */
const SHIFT = 'recording shift'
const MATCH_TOLERANCE = 0.001

type OpenDialog = 'font' | 'layout' | 'crop' | 'save'

interface PartChoice {
  label: string
  options: { id: string; label: string }[]
  value: string
  onChange: (id: string) => void
}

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
  chosenTime: ChosenTime
  /** Without it only the OSD is shown. */
  video: { player: VideoPlayer; match: MotionMatch } | null
  flight: FlightLog
  /** The time of the log when the first clip is expected to begin. */
  expectedStart: number
  layout: OpenedLayout
  logName: string
  onRename: (name: string) => void
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD of the log and changes its elements. */
export function VideoWorkspace(props: VideoWorkspaceProps) {
  const { name, clips, clip, shownClips, parts, chosenTime, video } = props
  const { flight, expectedStart, logName, onRename, onLeave } = props
  const { layout, recentId, isFromLog, shift: initialShift, open: openLayout } = props.layout
  const playback = useChosenPlayback(props.playback, chosenTime)
  const size = clip.video.video
  const model = useMemo(() => createModel(layout.source), [layout.source])
  const edited = useParamChanges(layout, model.format)
  const { params, changes, apply, step, canUndo, canRedo } = edited

  const layoutText = (values: Values) =>
    model.format.write(layout.source, values, model.isOsdSetting)

  const [saved, setSaved] = useState<SavedLayout>(() => ({
    id: recentId,
    name: layout.name,
    text: recentId || isFromLog ? layoutText(layout.history.present) : null,
  }))

  const shift = params.get(SHIFT) ?? initialShift
  const recordingStart = expectedStart - shift
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [hasGrid, setHasGrid] = useState(false)
  const [chosenScreen, setChosenScreen] = useState(AS_IN_FLIGHT)
  const videoSettings = useVideoSettings(params, apply)
  const options = useOsdOptions(isInFeet(params), videoSettings)
  const frameChoice = useFrameChoice(size, videoSettings)
  const { isSmooth, altitudeLimit } = options
  const [goggles] = useLayoutGoggles(model.goggles, params, apply)

  const isAnalog = model.goggles.isAnalog(goggles)
  const symbols = model.symbolSet(params)
  const viewFont = useViewFont(symbols, 'ardupilot')
  const fontSymbols = viewFont.firmware ?? symbols

  // The font can be for other symbols than those that were sent in the flight.
  const values = useMemo(
    () => new Map([...params, ...changeSymbols(params, fontSymbols)]),
    [params, fontSymbols],
  )

  const { analogFonts } = model
  const analogFont = useAnalogFont(analogFonts.selected(values), analogFonts.load, 'ardupilot')
  const font = isAnalog ? analogFont.font : viewFont.font

  const rate = clip.rate * flight.clockRate
  const clipStart = recordingStart + clip.start * rate
  const logTime = clipStart + playback.clipTime * rate
  const duration = startOf(shownClips, shownClips.length)
  const modes = modesInClips(
    shownClips,
    flight.modes,
    ({ start, rate: clipRate }, time) =>
      (time - recordingStart) / (clipRate * flight.clockRate) - start,
  )

  const screensOfFlight = useMemo(() => followScreens(flight, values), [flight, values])
  const isFollowing = chosenScreen === AS_IN_FLIGHT

  const screenAt = useCallback(
    (time: number) => (isFollowing ? screensOfFlight(time) : Number(chosenScreen)),
    [isFollowing, screensOfFlight, chosenScreen],
  )

  const logTimeIn = useCallback(
    (shownClip: Clip, time: number) => {
      const shown = recordingStart + (shownClip.start + time) * shownClip.rate * flight.clockRate

      return shown < flight.start || shown > flight.end ? null : shown
    },
    [recordingStart, flight],
  )

  const screen = screenAt(logTime)

  const supported = useMemo(
    () => model.displayOf(goggles, values, screen, 'standard'),
    [model, goggles, values, screen],
  )

  const display = supported ?? FALLBACK_DISPLAY
  const elements = useElements({ model, values, screen, display }, apply)
  const { shownValues, shownMeasures, selection } = elements

  const shownScreen = useMemo(
    () => ({
      display,
      scene: createLogScene({
        log: flight,
        params: shownValues,
        screen,
        display,
        isSmooth,
        altitudeLimit,
      }),
    }),
    [flight, shownValues, screen, display, isSmooth, altitudeLimit],
  )

  useElementKeys(elements)
  useSpaceKey(playback.toggle)
  useSeekKeys(playback, duration, selection.size === 0)

  const screenOf = (id: number) => {
    const ownDisplay = model.displayOf(goggles, values, id, 'standard') ?? FALLBACK_DISPLAY

    return {
      display: ownDisplay,
      scene: createLogScene({
        log: flight,
        params: values,
        screen: id,
        display: ownDisplay,
        isSmooth,
        altitudeLimit,
      }),
    }
  }

  const osdAt = (shownClip: Clip, time: number) => {
    const shown = logTimeIn(shownClip, time)

    return shown === null ? null : { screen: screenAt(shown), logTime: shown }
  }

  const warnings = screenWarnings(
    model,
    { values, screen, measures: elements.measures, isSupported: supported !== null, isAnalog },
    viewFont.firmware,
  )

  const frame = layoutFrame({
    id: video ? frameChoice.id : 'video',
    size,
    margin: options.margin / 100,
    crop: frameChoice.crop,
  })
  const enabledScreens = model.screens.filter(({ id }) => model.isScreenOn(values, id))
  const closeDialog = () => setDialog(null)

  const moveOsd = (next: number) => apply([[SHIFT, next]], SHIFT)
  // The time can be changed after a match, also by an undo.
  const isOutdated = (state: MatchState) =>
    state.status === 'found' && Math.abs(state.recordingStart - recordingStart) > MATCH_TOLERANCE

  const openDialog = (next: OpenDialog) => {
    playback.pause()
    setDialog(next)
  }

  const chooseFrame = (id: FrameId) => {
    if (id === 'crop') {
      openDialog('crop')
    } else {
      frameChoice.choose(id)
    }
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
                hasCenter={false}
                labels={model.labels}
                measures={shownMeasures}
                selection={selection}
                onSelect={elements.select}
                onDrag={elements.drag}
                onDrop={elements.drop}
                onCancel={elements.cancelDrag}
                menu={<ElementMenu elements={elements} />}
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
            <div className="flex flex-wrap items-center gap-2">
              {parts && <ChoiceSelect {...parts} />}
              {video && (
                <ChoiceSelect
                  label="Frame"
                  options={frameChoice.frames}
                  value={frameChoice.id}
                  onChange={chooseFrame}
                />
              )}
              {video && frameChoice.id === 'crop' && (
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Change the crop"
                  title="Change the crop"
                  onClick={() => openDialog('crop')}
                >
                  <CropIcon />
                </Button>
              )}
              <OsdOptions options={options} />
              {enabledScreens.length > 1 && (
                <ChoiceSelect
                  label="Screen"
                  options={[
                    { id: AS_IN_FLIGHT, label: 'Screens as in flight' },
                    ...enabledScreens.map(({ id, label }) => ({ id: String(id), label })),
                  ]}
                  value={chosenScreen}
                  onChange={setChosenScreen}
                />
              )}
              <ViewToggle label="Grid" isOn={hasGrid} onChange={setHasGrid}>
                <Grid3x3Icon />
              </ViewToggle>
              {chosenTime.isChosen && (
                <ChosenTimeFields chosenTime={chosenTime} duration={duration} />
              )}
              {logTimeIn(clip, playback.clipTime) === null && (
                <span className="ml-auto text-sm text-amber-400">
                  The log has nothing for this moment
                </span>
              )}
            </div>
            {video && (
              <TimeShift
                flights={flight.flights}
                shift={shift}
                maxShift={flight.end - flight.start}
                state={isOutdated(video.match.state) ? { status: 'idle' } : video.match.state}
                onMatch={() =>
                  video.match.start(clip, (start) => apply([[SHIFT, expectedStart - start]]))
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
              model={model}
              values={shownValues}
              screen={screen}
              measures={shownMeasures}
              selection={selection}
              onSelect={elements.select}
              onToggle={elements.toggle}
              onNudge={elements.nudge}
              onAlign={elements.align}
              onPlace={elements.place}
              onLook={elements.setLook}
            />
          </div>
        </div>
      </main>

      {dialog === 'font' && (
        <ViewFontDialog current={viewFont.name} onChoose={viewFont.choose} onClose={closeDialog} />
      )}
      {dialog === 'layout' && (
        <LayoutDialog
          logName={logName}
          text={layoutText(changes)}
          saved={saved}
          onSave={setSaved}
          onChoose={(next, id) => openLayout(next, id, shift)}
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
          osd={{ font, screenOf, osdAt }}
          chosenRange={chosenTime.isChosen ? chosenTime.range : null}
          onClose={closeDialog}
        />
      )}
    </>
  )
}
