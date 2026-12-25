import type { Adb } from '@yume-chan/adb'

import { GogglesError } from './haloOs'

const DJI = 0x2ca3
const CONNECT_MS = 8000

const NO_ANSWER =
  'The goggles do not answer. Close DJI Assistant 2, plug the cable in again and try once more. On Windows the USB driver has to be installed first.'

export const canUseUsb = () => 'usb' in navigator

/** Asks for the goggles. Returns null when the list is closed without a choice. */
export async function chooseGoggles(): Promise<USBDevice | null> {
  try {
    return await navigator.usb.requestDevice({ filters: [{ vendorId: DJI }] })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') {
      return null
    }

    throw error
  }
}

const noKeys = {
  generateKey: () => {
    throw new GogglesError('The goggles do not let this browser in: their ADB is locked.')
  },
  iterateKeys: () => [],
}

async function connect(device: USBDevice): Promise<Adb> {
  // Only this feature needs the library.
  const [{ Adb, AdbDaemonTransport }, { AdbDaemonWebUsbDevice, AdbDaemonWebUsbDeviceManager }] =
    await Promise.all([import('@yume-chan/adb'), import('@yume-chan/adb-daemon-webusb')])

  const devices = await new AdbDaemonWebUsbDeviceManager(navigator.usb).getDevices()
  const goggles = devices.find(({ raw }) => raw === device)

  if (!goggles) {
    throw new GogglesError(
      'The goggles do not offer ADB. Choose a mode with it in the goggles under HaloOS › USB Mode.',
    )
  }

  try {
    const connection = await goggles.connect()

    return new Adb(
      await AdbDaemonTransport.authenticate({
        serial: goggles.serial,
        connection,
        credentialStore: noKeys,
      }),
    )
  } catch (error) {
    if (error instanceof AdbDaemonWebUsbDevice.DeviceBusyError) {
      throw new GogglesError(
        'Another program uses the goggles. Close DJI Assistant 2 and other tabs, and stop the adb server.',
      )
    }

    throw error
  }
}

/** Without a driver Windows never answers, so the wait has a limit. */
function limitTime<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>

  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GogglesError(NO_ANSWER)), CONNECT_MS)
  })

  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

export async function withGoggles(device: USBDevice, work: (adb: Adb) => Promise<void>) {
  try {
    const adb = await limitTime(connect(device))

    await work(adb).finally(() => adb.close().catch(() => {}))
  } finally {
    await device.close().catch(() => {})
  }
}
