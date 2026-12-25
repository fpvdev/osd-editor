import { describe, expect, it } from 'vitest'

import { buildPrompt, CROSSHAIR_TASK, HORIZON_TASK, ICONS_TASK, readAnswer } from '../askAi'
import { loadIconPack } from '../iconPacks'

describe('answers of an assistant', () => {
  it('are found inside other text', () => {
    const answer = `Here is the picture:
\`\`\`svg
<svg><style>path{fill:none}</style></svg>
\`\`\`
The first version:
\`\`\`json
{"dot":5}
\`\`\`
And the final one:
\`\`\`json
{"lines":"M19 18H29","dot":2}
\`\`\`
Enjoy {it}!`

    expect(() => readAnswer(CROSSHAIR_TASK, 'I cannot do it')).toThrow('no JSON')

    expect(readAnswer(CROSSHAIR_TASK, answer)).toEqual({
      lines: 'M19 18H29',
      thickness: 2,
      fill: '',
      dot: 2,
    })
  })

  it('cannot bring anything but valid drawings', () => {
    const read = (data: unknown) => () => readAnswer(CROSSHAIR_TASK, JSON.stringify(data))

    expect(read({ lines: 'M0 0"/><script>' })).toThrow('not an SVG path')
    expect(read({ lines: 5 })).toThrow('not an SVG path')
    expect(read({ something: 1 })).toThrow('no crosshair')

    expect(readAnswer(HORIZON_TASK, '{"bars":[[90,-3]],"thickness":99}')).toMatchObject({
      bars: [[-3, 14]],
      thickness: 8,
    })
  })

  it('may leave out icons, which then come from the outline pack', async () => {
    const guide = await ICONS_TASK.guide()

    expect(buildPrompt(ICONS_TASK, guide, 'round')).toContain('"satellite"')
    const house = [{ path: 'M4 4h16v16H4Z', color: '#f80' }]
    const answer = { look: 'bold', icons: { house, other: [{}], 'battery-level-3': house } }
    const pack = await loadIconPack(readAnswer(ICONS_TASK, JSON.stringify(answer)))

    expect(pack.look).toBe('bold')
    expect(pack.icons.house).toEqual([{ path: 'M4 4h16v16H4Z', color: '#ff8800' }])
    expect(pack.icons.wifi).toEqual((await loadIconPack('outline')).icons.wifi)
    expect(pack.icons.other).toBeUndefined()
    expect(Object.keys(pack.shapes ?? {})).toEqual(['battery-level-3'])
  })
})
