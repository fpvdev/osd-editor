export interface EncoderFormat {
  config: VideoEncoderConfig
  label: string
  sample: 'avc1' | 'hvc1'
  settings: 'avcC' | 'hvcC'
}

const FORMATS = [
  { label: 'H.264', sample: 'avc1', settings: 'avcC', codec: 'avc1.640034' },
  { label: 'H.264', sample: 'avc1', settings: 'avcC', codec: 'avc1.64003E' },
  { label: 'H.265', sample: 'hvc1', settings: 'hvcC', codec: 'hvc1.1.6.L183.B0' },
] as const

export const CODEC_LABELS = ['H.265', 'H.264']

export const canEncode = 'VideoEncoder' in window && 'VideoDecoder' in window

interface EncoderOptions {
  width: number
  height: number
  bitrate: number
  framerate: number
}

export const codecLabel = (codec: string) => (codec.startsWith('avc') ? 'H.264' : 'H.265')

async function findFormat(options: EncoderOptions, wanted: string) {
  for (const { label, sample, settings, codec } of FORMATS) {
    if (label !== wanted) {
      continue
    }

    const config: VideoEncoderConfig = {
      ...options,
      codec,
      latencyMode: 'quality',
      ...(sample === 'avc1' && { avc: { format: 'avc' } }),
    }

    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({
      supported: false,
    }))

    if (supported) {
      return { config, label, sample, settings }
    }
  }

  return null
}

/** Returns the formats that the browser can write, one for a codec. */
export async function findEncoders(options: EncoderOptions): Promise<EncoderFormat[]> {
  const found = await Promise.all(CODEC_LABELS.map((label) => findFormat(options, label)))

  return found.filter((format) => format !== null)
}
