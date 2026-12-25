/** Long work that can be paused at every `yield`, so that the page stays responsive. */
export type Steps<T> = Generator<void, T>

export function finishSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next()

    if (step.done) {
      return step.value
    }
  }
}
