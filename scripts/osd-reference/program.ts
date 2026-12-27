import { spawnSync } from 'node:child_process'

import { describeFrame } from '../../src/lib/osd/__tests__/frame.ts'

export function run(
  command: string,
  args: string[],
  options: { input?: string; cwd?: string; env?: Record<string, string> } = {},
) {
  const result = spawnSync(command, args, {
    ...options,
    env: { ...process.env, ...options.env },
    encoding: 'latin1',
    maxBuffer: 2 ** 30,
  })

  if (result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr)
  }

  return result.stdout
}

/** Draws with the original code and returns a description of every frame. */
export function drawFrames(program: string, lines: string[]) {
  return run(program, [], { input: `${lines.join('\n')}\n` })
    .split('end\n')
    .slice(0, -1)
    .map((frame) =>
      describeFrame(
        frame
          .split('\n')
          .filter(Boolean)
          .map((line) => line.split(' ').map(Number))
          .map(([x, y, glyph, blink]) => ({ x, y, glyph, isBlinking: blink === 1 })),
      ),
    )
}

export const define = (names: string[]) => names.map((name) => `-D${name}=`)
