import { spaces } from '../../osd/firmware'
import { distance } from '../format'
import type { Readings } from '../readings'
import type { Settings } from '../settings'

import { BOX, BOX2, hasBit, MODE } from './flags'
import {
  isEmergencyLanding,
  isLaunching,
  isMissionDone,
  isOnTheWay,
  isWaypointHeld,
  stateMessage,
} from './navigation'
import { isMissionReturn, type States } from './states'

type Message = NonNullable<Readings['message']>

/** failsafePhase_e. The pilot sees nothing special in the others. */
const FAILSAFE_MESSAGES: Record<number, string> = {
  3: '(RTH)',
  4: '(EMERGENCY LANDING)',
}

export interface MessageFacts {
  states: States
  /** Centimeters to the next waypoint. */
  waypointDistance: number
  waypointCount: number
  /** How long the aircraft still stays at the waypoint. */
  holdSeconds: number
  isLaunched: boolean
  /** The pilot has the throttle during the launch. */
  isLaunchManual: boolean
}

function navigationMessage(facts: MessageFacts, settings: Settings) {
  const { states, waypointDistance, waypointCount, holdSeconds } = facts
  const { navigation, isAirplane, isLanded, waypoint } = states

  if (isMissionDone(navigation)) {
    return isLanded ? 'WP END>LANDED' : 'WP END>HOLDING POSITION'
  }

  if (isOnTheWay(navigation)) {
    return `TO WP ${waypoint}/${waypointCount} (${distance(waypointDistance, settings, 3)})`
  }

  return isWaypointHeld(navigation)
    ? `HOLDING WP FOR ${spaces(holdSeconds, 2)} S`
    : stateMessage(navigation, isAirplane)
}

function returnMessages(facts: MessageFacts, settings: Settings): Message[] {
  const { states } = facts
  const { modes, failsafePhase, isReceiving } = states
  const text = navigationMessage(facts, settings)
  const messages: Message[] = text ? [{ text }] : []

  if (hasBit(modes, MODE.failsafe)) {
    const phase = FAILSAFE_MESSAGES[failsafePhase]
    const canExit = isReceiving && !hasBit(modes, MODE.autoLanding)

    return [
      ...messages,
      ...(phase ? [{ text: phase }] : []),
      { text: canExit ? '!MOVE STICKS TO EXIT FS!' : '!RC RX LINK LOST!', isBlinking: true },
    ]
  }

  return isMissionReturn(states) ? [...messages, { text: 'CANCEL WP TO EXIT RTH' }] : messages
}

function airplaneMessages({ states, isLaunched, isLaunchManual }: MessageFacts) {
  const { modes, boxes, boxes2, navigation } = states

  if (isLaunching(navigation)) {
    return [
      isLaunchManual ? 'AUTOLAUNCH (MANUAL)' : 'AUTOLAUNCH',
      isLaunched ? 'MOVE THE STICKS TO ABORT' : 'READY TO LAUNCH',
    ]
  }

  if (hasBit(modes, MODE.soaring)) {
    return ['(SOARING)']
  }

  if (hasBit(boxes, BOX.autoTune)) {
    return hasBit(modes, MODE.manual) ? ['(AUTOTUNE)', 'SWITCH TO ACRO'] : ['(AUTOTUNE)']
  }

  if (hasBit(boxes, BOX.autoTrim)) {
    return ['(AUTOTRIM)']
  }

  return hasBit(boxes2, BOX2.autoLevel) ? ['(AUTO LEVEL TRIM)'] : []
}

function multirotorMessages({ states }: MessageFacts) {
  const { modes } = states
  const isCourseHeld = hasBit(modes, MODE.courseHold)
  const isAltitudeAlone = hasBit(modes, MODE.altitudeHold) && !hasBit(modes, MODE.positionHold)

  return [
    ...(!isCourseHeld && hasBit(modes, MODE.headFree) ? ['(HEADFREE)'] : []),
    ...(isAltitudeAlone && !isCourseHeld ? ['(ALTITUDE HOLD)'] : []),
  ]
}

/** osdGetSystemMessage() of osd.c for an armed aircraft. */
function messagesOf(facts: MessageFacts, settings: Settings): Message[] {
  const { modes, navigation, isLanded, isAirplane } = facts.states

  const isNavigating =
    [MODE.failsafe, MODE.return, MODE.waypoints].some((mode) => hasBit(modes, mode)) ||
    isEmergencyLanding(navigation)

  if (isNavigating) {
    return returnMessages(facts, settings)
  }

  if (isLanded) {
    return [{ text: 'LANDED' }]
  }

  const texts = isAirplane ? airplaneMessages(facts) : multirotorMessages(facts)

  return texts.map((text) => ({ text }))
}

const LETTERS_IN_SECOND = 15

/** Several messages take turns, and longer ones stay longer. */
export function messageAt(milliseconds: number, facts: MessageFacts, settings: Settings) {
  const messages = messagesOf(facts, settings)
  const longest = Math.max(...messages.map(({ text }) => text.length))
  const cycle = 1000 * Math.max(1, longest / LETTERS_IN_SECOND)

  return messages[Math.floor(milliseconds / cycle) % messages.length] ?? null
}
