import { DownloadIcon, TimerIcon, TypeIcon } from 'lucide-react'
import { useMemo, useState, type MouseEvent } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { ElementPanel } from '@/components/ElementPanel'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { ScreenStage } from '@/components/ScreenStage'
import { ViewFontDialog } from '@/components/ViewFontDialog'
import { Button } from '@/components/ui/button'
import { useElementKeys } from '@/hooks/useElementKeys'
import { useElements } from '@/hooks/useElements'
import { useViewFont } from '@/hooks/useViewFont'
import { gridLabel } from '@/lib/osd/model'
import {
  arrangeRecordings,
  USUAL_FIRMWARE,
  type ArrangedRecording,
} from '@/lib/recordedOsd/arrangeRecordings'
import { placeRecordings, type OpenedRecording } from '@/lib/recordedOsd/placeRecordings'
import { createRecordedModel, recordedValues } from '@/lib/recordedOsd/recordedModel'
import { createRecordedScreen, recordedFrameAt } from '@/lib/recordedOsd/recordedScreen'
import { SECTIONS } from '@/lib/sections'
import { firmwareLabel, type Firmware } from '@/lib/symbols'
import type { Values } from '@/lib/values'
import { startOf, type Clip } from '@/lib/video/clips'
import { layoutFrame } from '@/lib/video/frame'

import { useChosenPlayback } from '../hooks/useChosenPlayback'
import { useChosenTime } from '../hooks/useChosenTime'
import { useFrameChoice } from '../hooks/useFrameChoice'
import type { OpenedClips } from '../hooks/useOpenedClips'
import { useOsdOptions } from '../hooks/useOsdOptions'
import { useRecordingEdits } from '../hooks/useRecordingEdits'
import { useSeekKeys } from '../hooks/useSeekKeys'
import { useSpaceKey } from '../hooks/useSpaceKey'

import { CropDialog } from './CropDialog'
import { EditorColumns } from './EditorColumns'
import { LogCanvas } from './LogCanvas'
import { PictureOptions } from './PictureOptions'
import { PlaybackBar } from './PlaybackBar'
import { SaveVideoDialog } from './SaveVideoDialog'
import { formatShift, ShiftFields } from './ShiftFields'
import { SlidingBlock } from './SlidingBlock'
import { VideoPicture } from './VideoPicture'

/** The video leaves a place for the player under it. */
const SPACE_BELOW = '11.25rem'
const SPACE_BELOW_WITH_SHIFT = '17rem'

/** Quick shifts are one step of the history. */
const SHIFT = 'shift'

/** Tells why the icons can be wrong. */
function fontNote(recorded: Firmware | null, font: Firmware | null) {
  if (!recorded) {
    return 'The OSD file does not tell its flight controller. If the icons are wrong, choose another font'
  }

  return font && font !== recorded
    ? `The OSD has ${firmwareLabel(recorded)} symbols, but the font is for ${firmwareLabel(font)}`
    : null
}

/** Tells why no OSD is shown. */
const emptyNote = (hasRecording: boolean) =>
  hasRecording
    ? 'The OSD file has nothing for this moment'
    : 'No .osd file has the name of this video'

/** The elements of all recordings where they were recorded. */
const valuesOf = (recordings: ArrangedRecording[]): Values =>
  new Map(
    recordings.flatMap(({ screens, display }) =>
      screens.flatMap(({ elements }) => [...recordedValues(elements, display.columns)]),
    ),
  )

type OpenDialog = 'font' | 'crop' | 'save'

interface RecordingWorkspaceProps {
  opened: OpenedClips
  recordings: OpenedRecording[]
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD that the goggles recorded. Its elements can be moved and hidden. */
export function RecordingWorkspace({ opened, recordings, onLeave }: RecordingWorkspaceProps) {
  const { name, rename, clips, clip, shownClips, parts, player } = opened
  const arranged = useMemo(() => arrangeRecordings(recordings), [recordings])
  const edits = useRecordingEdits(useMemo(() => valuesOf(arranged), [arranged]))
  const { values, videoSettings, apply, step, canUndo, canRedo } = edits
  const chosenTime = useChosenTime(shownClips, opened.playback, edits)
  const playback = useChosenPlayback(opened.playback, chosenTime)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [hasGrid, showGrid] = useState(false)
  const [hasCenter, showCenter] = useState(false)
  const [hasTimeShift, showTimeShift] = useState(false)

  const size = clip.video.video
  const options = useOsdOptions(false, videoSettings)
  const frameChoice = useFrameChoice(size, videoSettings)
  const duration = startOf(shownClips, shownClips.length)
  const shift = edits.timing?.shift ?? 0

  const places = useMemo(() => placeRecordings(clips, recordings), [clips, recordings])
  const osdAt = (shownClip: Clip, time: number) => places.osdAt(shownClip, time - shift)

  const recording = arranged[Math.max(0, places.indexOf(clip))]
  const { firmware, display } = recording
  const symbols = firmware ?? USUAL_FIRMWARE
  const viewFont = useViewFont(symbols, symbols, edits.font)
  const { font } = viewFont

  const shownMoment = osdAt(clip, playback.clipTime)
  const screen = recording.screenOf(recordedFrameAt(recording, shownMoment?.logTime ?? 0))
  const model = useMemo(
    () => createRecordedModel(recording.screens[screen].elements, display),
    [recording, screen, display],
  )
  const elements = useElements({ model, values, screen, display }, apply, edits.steppedFrom)
  const { shownValues, selection } = elements

  const shownScreen = useMemo(
    () => createRecordedScreen(recording, shownValues),
    [recording, shownValues],
  )

  const frame = layoutFrame({
    id: player ? frameChoice.id : 'video',
    size,
    margin: options.margin / 100,
    crop: frameChoice.crop,
  })

  useElementKeys(elements)
  useSpaceKey(playback.toggle)
  useSeekKeys(playback, duration, selection.size === 0)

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
        <HeaderButton
          label="Font"
          icon={<TypeIcon />}
          note={fontNote(firmware, viewFont.firmware)}
          onClick={() => openDialog('font')}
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
        panel={<ElementPanel model={model} screen={screen} elements={elements} />}
      >
        <VideoPicture layout={frame} player={player}>
          <ScreenStage
            display={display}
            hasGrid={hasGrid}
            hasCenter={hasCenter}
            labels={model.labels}
            elements={elements}
          >
            {font && (
              <LogCanvas
                font={font}
                screen={shownScreen}
                picture={frame.picture}
                getTime={() => osdAt(clip, playback.now())?.logTime ?? null}
              />
            )}
          </ScreenStage>
        </VideoPicture>
        <PlaybackBar playback={playback} duration={duration} modes={[]} chosenTime={chosenTime} />
        <div>
          <PictureOptions
            parts={parts}
            frame={player && frameChoice}
            options={options}
            screens={null}
            guides={{ hasGrid, hasCenter, showGrid, showCenter }}
            chosenTime={chosenTime}
            duration={duration}
            emptyNote={shownMoment ? null : emptyNote(places.indexOf(clip) !== -1)}
            timeButton={
              player && (
                <Button
                  variant="outline"
                  className="tabular-nums"
                  aria-expanded={hasTimeShift}
                  onClick={() => showTimeShift(!hasTimeShift)}
                >
                  <TimerIcon />
                  Shift {formatShift(shift)} s
                </Button>
              )
            }
            onCrop={() => openDialog('crop')}
          />
          <SlidingBlock isOpen={hasTimeShift}>
            <section
              aria-label="Sync the OSD with the video"
              className="space-y-2 rounded-lg border p-3 text-sm"
            >
              <p className="text-pretty text-muted-foreground">
                They begin together. Shift the OSD if it is early or late.
              </p>
              <ShiftFields
                shift={shift}
                maxShift={clip.video.duration}
                onShift={(next) => edits.setTiming({ shift: next, drift: 0 }, SHIFT)}
              />
            </section>
          </SlidingBlock>
        </div>
      </EditorColumns>

      {dialog === 'font' && (
        <ViewFontDialog
          current={viewFont.name}
          onChoose={(next) => !viewFont.isShown(next) && edits.chooseFont(next)}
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
          isSyncing={false}
          layout={frame}
          osd={{ font, screenOf: (index) => createRecordedScreen(arranged[index], values), osdAt }}
          chosenRange={chosenTime.isChosen ? chosenTime.range : null}
          logEndIn={null}
          onClose={closeDialog}
        />
      )}
    </>
  )
}
