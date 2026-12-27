import { useCallback, useEffect, useRef, useState } from 'react'

import { CommandLine } from '@/lib/device/commandLine'
import { connect as connectTo, reconnect, type Controller } from '@/lib/device/connect'
import { ConnectionError, type Port } from '@/lib/device/connection'
import { toSource, type ParamChange, type Reading, type WriteFailure } from '@/lib/device/reading'
import { FlightController } from '@/lib/mavlink/flightController'
import type { Firmware } from '@/lib/symbols'
import type { Values } from '@/lib/values'

interface UsbPort extends Port {
  getInfo: () => { usbVendorId?: number; usbProductId?: number }
}

interface Serial {
  requestPort: () => Promise<UsbPort>
  getPorts: () => Promise<UsbPort[]>
}

const getSerial = () => (navigator as { serial?: Serial }).serial

export const canConnect = () => getSerial() !== undefined

export const STATUS_LABELS = {
  connecting: 'Connecting',
  reading: 'Reading',
  writing: 'Writing',
  restarting: 'Restarting the flight controller',
}

export interface WriteResult {
  written: number
  failures: WriteFailure[]
  needsRestart: boolean
}

interface State {
  status: 'off' | 'connecting' | 'reading' | 'writing' | 'restarting' | 'ready'
  /** From 0 to 1, or null when it is unknown. */
  progress: number | null
  /** What the flight controller has. */
  reading: Reading | null
  error: string | null
  result: WriteResult | null
}

const OFF: State = { status: 'off', progress: null, reading: null, error: null, result: null }

/** The port of a restarted flight controller can be a new one. */
async function findSamePorts(port: UsbPort) {
  const { usbVendorId, usbProductId } = port.getInfo()
  const ports = (await getSerial()?.getPorts()) ?? []

  return ports.filter((candidate) => {
    const info = candidate.getInfo()

    return info.usbVendorId === usbVendorId && info.usbProductId === usbProductId
  })
}

function checkSaved(changes: ParamChange[], saved: Values) {
  const wrong = changes.filter(({ name, to }) => saved.get(name) !== to)

  if (wrong.length > 0) {
    throw new ConnectionError(
      `The flight controller has restarted with other values of: ${wrong.map(({ name }) => name).join(', ')}.`,
    )
  }
}

export function useFlightController() {
  const [state, setState] = useState(OFF)
  const controller = useRef<Controller | null>(null)
  const port = useRef<UsbPort | null>(null)
  const abort = useRef(new AbortController())

  const update = (changes: Partial<State>) => setState((current) => ({ ...current, ...changes }))

  const cancel = useCallback(() => {
    abort.current.abort()
    void controller.current?.close()
    controller.current = null
    setState(OFF)
  }, [])

  useEffect(() => cancel, [cancel])

  const use = (connected: Controller) => {
    port.current = connected.connection.port as UsbPort
    controller.current = connected

    connected.connection.onLost = () => {
      if (controller.current !== connected) {
        return
      }

      controller.current = null
      setState((current) => ({ ...OFF, error: current.error }))
    }
  }

  const read = async (connected: Controller) => {
    update({ status: 'reading', progress: 0 })
    const reading = await connected.read((progress) => update({ progress }))

    update({ status: 'ready', progress: null, reading })

    return reading
  }

  /** The port disappears during the restart. */
  const returnAfterRestart = async ({ connection, firmware }: Controller, signal: AbortSignal) => {
    update({ status: 'restarting', progress: null })
    connection.onLost = null
    const next = await reconnect(() => findSamePorts(port.current!), [firmware], signal)

    use(next)

    return { next, reading: await read(next) }
  }

  /** Runs one operation. Returns null when it fails, or when the user has canceled it. */
  const run = async <T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    abort.current = new AbortController()
    const { signal } = abort.current

    try {
      return await operation(signal)
    } catch (cause) {
      if (signal.aborted) {
        return null
      }

      const isOpen = controller.current?.connection.isClosed === false

      const error =
        cause instanceof ConnectionError ? cause.message : 'The connection to the port failed.'

      if (!isOpen) {
        controller.current = null
      }

      setState((current) => ({
        ...(isOpen ? current : OFF),
        status: isOpen && current.reading ? 'ready' : 'off',
        progress: null,
        error,
      }))

      return null
    }
  }

  /** Connects to a flight controller with one of the firmwares and reads it. */
  const connect = async (firmwares: readonly Firmware[]): Promise<Reading | null> => {
    update({ error: null, result: null })

    if (!controller.current) {
      // It fails when the user closes the list of ports.
      port.current =
        (await getSerial()
          ?.requestPort()
          .catch(() => null)) ?? null

      if (!port.current) {
        return null
      }
    }

    const reading = await run(async (signal) => {
      if (!controller.current) {
        update({ status: 'connecting' })
        use(await connectTo(port.current!, firmwares, signal))
      }

      return read(controller.current!)
    })

    if (!reading && controller.current instanceof CommandLine) {
      void controller.current.close()
      controller.current = null
    }

    return reading
  }

  const writeParams = async (
    connected: FlightController,
    { params: before, ...reading }: Reading,
    changes: ParamChange[],
    needsRestart: (name: string) => boolean,
    onConfirmed?: (written: Values) => void,
  ) => {
    const params = new Map(before)
    const confirmed = new Map<string, number>()

    const result: WriteResult = {
      written: 0,
      failures: [],
      needsRestart: state.result?.needsRestart ?? false,
    }

    const record = ({ name, to }: ParamChange, failure: WriteFailure | null) => {
      if (failure) {
        result.failures.push(failure)
      } else {
        params.set(name, to)
        confirmed.set(name, to)
        result.written++
        result.needsRestart ||= needsRestart(name)
      }

      update({ progress: (result.written + result.failures.length) / changes.length })
    }

    try {
      await connected.setParams(changes, record)
    } finally {
      if (confirmed.size > 0) {
        onConfirmed?.(confirmed)
      }

      if (!connected.connection.isClosed) {
        const source = toSource(params)

        update({
          status: 'ready',
          progress: null,
          reading: { ...reading, source, params },
          result,
        })
      }
    }

    return result.failures.length === 0
  }

  /** Saving restarts the flight controller, so its values are read again and checked. */
  const writeSettings = async (line: CommandLine, changes: ParamChange[], signal: AbortSignal) => {
    await line.change(changes, (progress) => update({ progress }))
    line.connection.onLost = null
    await line.save()
    const { next, reading } = await returnAfterRestart(line, signal)

    controller.current = null
    await next.close()
    checkSaved(changes, reading.params)
    update({ result: { written: changes.length, failures: [], needsRestart: false } })

    return true
  }

  /** Returns whether all changes are written. Even a failed write gives what was confirmed. */
  const write = (
    changes: ParamChange[],
    needsRestart: (name: string) => boolean,
    onConfirmed?: (written: Values) => void,
  ) =>
    run(async (signal) => {
      const connected = controller.current

      if (!connected || !state.reading) {
        return false
      }

      update({ status: 'writing', progress: 0, error: null, result: null })

      return connected instanceof CommandLine
        ? writeSettings(connected, changes, signal)
        : writeParams(connected, state.reading, changes, needsRestart, onConfirmed)
    })

  const restart = () =>
    run(async (signal) => {
      const connected = controller.current

      if (!(connected instanceof FlightController)) {
        return
      }

      update({ status: 'restarting', progress: null, error: null, result: null })
      connected.connection.onLost = null
      await connected.restart()
      await returnAfterRestart(connected, signal)
    })

  /** An open command line keeps the vehicle from arming, so it must not stay open. */
  const release = () => {
    if (!(controller.current instanceof FlightController)) {
      cancel()
    }
  }

  return {
    ...state,
    params: state.reading?.params ?? null,
    isBusy: state.status !== 'off' && state.status !== 'ready',
    connect,
    cancel,
    release,
    write,
    restart,
  }
}

export type FlightControllerState = ReturnType<typeof useFlightController>
