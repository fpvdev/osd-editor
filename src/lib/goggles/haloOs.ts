import type { Adb } from '@yume-chan/adb'

import type { Firmware } from '../symbols'

export class GogglesError extends Error {}

export interface GogglesFile {
  name: string
  bytes: Uint8Array
}

const FOLDER = '/blackbox/halo'
const OLDEST_VERSION = '0.9.147'
const UPLOAD = 'upload_'
const DONE = 'DONE'

/** The goggles have a font of their own for every firmware. */
const FONT_FOLDERS: Record<Firmware, string> = {
  betaflight: `${FOLDER}/fonts/bf_custom`,
  inav: `${FOLDER}/fonts/inav_custom`,
  ardupilot: `${FOLDER}/fonts/ardu_custom`,
}

/** Tells whether HaloOS reads fonts from PNG files. */
export function readsPng(version: string) {
  const [parts, oldest] = [version, OLDEST_VERSION].map((text) => text.split('.').map(Number))
  const different = oldest.findIndex((part, i) => part !== (parts[i] ?? 0))

  return different === -1 || (parts[different] ?? 0) > oldest[different]
}

async function checkVersion(adb: Adb) {
  const answer = await adb.createSocketAndWait(`shell:cat ${FOLDER}/.halo_version 2>/dev/null`)
  const version = /\d+(\.\d+)+/.exec(answer)?.[0]

  if (!version) {
    throw new GogglesError('HaloOS was not found on these goggles.')
  }

  if (!readsPng(version)) {
    throw new GogglesError(
      `The goggles have HaloOS ${version}, and this needs ${OLDEST_VERSION} or newer. Update HaloOS and try again.`,
    )
  }
}

async function run(adb: Adb, commands: string[]) {
  const answer = await adb.createSocketAndWait(
    `shell:${[...commands, `echo ${DONE}`].join(' && ')}`,
  )

  if (!answer.includes(DONE)) {
    throw new GogglesError('The goggles did not accept the font. Restart them and try again.')
  }
}

async function upload(adb: Adb, folder: string, files: GogglesFile[]) {
  const { ReadableStream } = await import('@yume-chan/stream-extra')
  const sync = await adb.sync()

  try {
    for (const { name, bytes } of files) {
      const filename = `${folder}/${UPLOAD}${name}`

      const file = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes)
          controller.close()
        },
      })

      await sync.write({ filename, file, permission: 0o644 })
      const { size } = await sync.lstat(filename)

      if (Number(size) !== bytes.length) {
        throw new GogglesError('The font did not reach the goggles completely. Try again.')
      }
    }
  } finally {
    await sync.dispose()
  }
}

/** The old font stays until the new one is on the goggles completely. */
export async function installFont(adb: Adb, firmware: Firmware, files: GogglesFile[]) {
  const folder = FONT_FOLDERS[firmware]

  await checkVersion(adb)
  await run(adb, [`mkdir -p ${folder}`, `rm -f ${folder}/${UPLOAD}*`])
  await upload(adb, folder, files)

  await run(adb, [
    `rm -f ${folder}/font_*`,
    ...files.map(({ name }) => `mv ${folder}/${UPLOAD}${name} ${folder}/${name}`),
    'sync',
  ])
}
