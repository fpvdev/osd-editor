import { FlightController } from '../mavlink/flightController'
import { AUTOPILOT, FrameReader, readAutopilot, type Message } from '../mavlink/frames'
import { firmwareLabel, type Firmware } from '../symbols'

import { CommandLine } from './commandLine'
import { Connection, ConnectionError, pause, type Port } from './connection'

export type Controller = FlightController | CommandLine

/** USB ignores the speed, and radio modems mostly have the second one. */
const BAUD_RATES = [115200, 57600]
const ANSWER_MS = 3500
const REQUEST_MS = 1000
const RESTART_MS = 40000
const RESTART_PAUSE_MS = 1500

/** Asks for the name of the firmware with the protocol of INAV and Betaflight. */
const VARIANT_REQUEST = new Uint8Array([0x24, 0x4d, 0x3c, 0, 2, 2])
const VARIANT_ANSWER = '$M>\x04\x02'
const VARIANT_LENGTH = 4
/** An open command line repeats what it gets. */
const ECHO = '$M<'

const VARIANTS = new Map<string, Firmware>([
  ['INAV', 'inav'],
  ['BTFL', 'betaflight'],
])

type Found =
  { heartbeat: Message } | { firmware: Firmware } | { isCommandLine: true } | { isUnknown: true }

function findIn(text: string, messages: Message[]): Found | null {
  const heartbeat = messages.find((message) => readAutopilot(message) !== null)

  if (heartbeat) {
    const isKnown = readAutopilot(heartbeat) === AUTOPILOT.ardupilot

    return isKnown ? { heartbeat } : { isUnknown: true }
  }

  const [, variant = ''] = text.split(VARIANT_ANSWER)

  if (variant.length >= VARIANT_LENGTH) {
    const firmware = VARIANTS.get(variant.slice(0, VARIANT_LENGTH))

    return firmware ? { firmware } : { isUnknown: true }
  }

  return text.includes(ECHO) ? { isCommandLine: true } : null
}

/** ArduPilot sends heartbeats on its own, and the others have to be asked. */
async function identify(connection: Connection) {
  const frames = new FrameReader()
  const until = performance.now() + ANSWER_MS
  let text = ''
  let found: Found | null = null

  connection.onData = (data) => {
    text += String.fromCharCode(...data)
    found ??= findIn(text, frames.push(data))
  }

  for (let askedAt = -Infinity; !found && performance.now() < until; await pause(50)) {
    connection.checkOpen()

    if (performance.now() - askedAt > REQUEST_MS) {
      askedAt = performance.now()
      connection.send(VARIANT_REQUEST)
    }
  }

  return found as Found | null
}

function checkFirmware(firmware: Firmware, expected: readonly Firmware[]) {
  if (!expected.includes(firmware)) {
    throw new ConnectionError(
      `This flight controller runs ${firmwareLabel(firmware)}. Connect one with ${expected.map(firmwareLabel).join(', ')}.`,
    )
  }
}

async function start(connection: Connection, found: Found, expected: readonly Firmware[]) {
  if ('isUnknown' in found) {
    throw new ConnectionError('This firmware is not supported.')
  }

  if ('heartbeat' in found) {
    checkFirmware('ardupilot', expected)

    return new FlightController(connection, found.heartbeat)
  }

  // A flight controller that is not needed must not restart, so it is checked before.
  if ('firmware' in found) {
    checkFirmware(found.firmware, expected)
  }

  const line = await CommandLine.open(connection, 'isCommandLine' in found)

  try {
    checkFirmware(line.firmware, expected)
  } catch (cause) {
    await line.close()
    throw cause
  }

  return line
}

/** Finds out what the flight controller runs and starts to talk to it. */
export async function connect(
  port: Port,
  expected: readonly Firmware[],
  signal?: AbortSignal,
): Promise<Controller> {
  for (const baudRate of BAUD_RATES) {
    const connection = await Connection.open(port, baudRate)
    const stop = () => void connection.close()

    signal?.addEventListener('abort', stop)

    try {
      const found = await identify(connection)

      if (found) {
        return await start(connection, found, expected)
      }
    } catch (cause) {
      await connection.close()
      throw cause
    } finally {
      signal?.removeEventListener('abort', stop)
    }

    await connection.close()
    signal?.throwIfAborted()
  }

  throw new ConnectionError(
    'There is no answer. If the flight controller shows two ports, try the other one.',
  )
}

/** Waits for the flight controller after a restart. */
export async function reconnect(
  findPorts: () => Promise<Port[]>,
  expected: readonly Firmware[],
  signal?: AbortSignal,
) {
  const until = performance.now() + RESTART_MS

  while (performance.now() < until) {
    await pause(RESTART_PAUSE_MS)
    signal?.throwIfAborted()

    for (const port of await findPorts()) {
      const controller = await connect(port, expected, signal).catch(() => null)

      if (controller) {
        return controller
      }
    }
  }

  throw new ConnectionError('The flight controller did not come back. Connect it again.')
}
