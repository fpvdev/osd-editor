import { useCallback, useState } from 'react'

import type { ArchivedFont } from '@/lib/font/archive'

interface Question {
  fonts: ArchivedFont[]
  resolve: (font: ArchivedFont | null) => void
}

/** Lets a loader wait until the user picks one of the fonts in an archive. */
export function useFontChoice() {
  const [question, setQuestion] = useState<Question | null>(null)

  const choose = useCallback(
    (fonts: ArchivedFont[]) =>
      new Promise<ArchivedFont | null>((resolve) => setQuestion({ fonts, resolve })),
    [],
  )

  const answer = (font: ArchivedFont | null) => {
    question?.resolve(font)
    setQuestion(null)
  }

  return { choose, fonts: question?.fonts ?? null, answer }
}
