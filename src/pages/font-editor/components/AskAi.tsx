import { CheckIcon, CopyIcon, SparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { FileDrop } from '@/components/FileDrop'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { buildPrompt, readAnswer, type AiTask } from '@/lib/edit/askAi'
import { FontError } from '@/lib/font/types'

const MAX_WISH_LENGTH = 500

interface AskAiProps<Drawing> {
  task: AiTask<Drawing>
  onDraw: (drawing: Drawing) => void
}

function AskAiContent<Drawing>({ task, onDraw }: AskAiProps<Drawing>) {
  const [guide, setGuide] = useState<string | null>(null)
  const [wish, setWish] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const prompt = guide === null ? '' : buildPrompt(task, guide, wish)

  useEffect(() => {
    let isCurrent = true

    task.guide().then(
      (text) => isCurrent && setGuide(text),
      () => isCurrent && setError('Could not load the examples. Try again.'),
    )

    return () => {
      isCurrent = false
    }
  }, [task])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(prompt)
    } catch {
      promptRef.current?.select()
      setError('Could not copy. The prompt is selected, so copy it with the keyboard.')
    }
  }

  const read = (text: string) => {
    try {
      onDraw(readAnswer(task, text))
    } catch (cause) {
      const reason = cause instanceof FontError ? cause.message : 'Could not read the answer.'

      setError(`${reason} Ask the AI to fix it and try again.`)
    }
  }

  return (
    <DialogContent
      className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl"
      onPaste={(event) => {
        if (event.target instanceof HTMLInputElement) {
          return
        }

        const [file] = event.clipboardData.files

        if (file) {
          void file.text().then(read)
        } else {
          read(event.clipboardData.getData('text/plain'))
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>Ask AI for your own {task.title}</DialogTitle>
        <DialogDescription>
          Give the prompt to ChatGPT, Claude or another assistant, then open the file it makes.
        </DialogDescription>
      </DialogHeader>

      <label className="space-y-2">
        <span className="text-sm font-medium">What should it look like?</span>
        <Input
          className="mt-2"
          maxLength={MAX_WISH_LENGTH}
          placeholder={task.wish}
          value={wish}
          onChange={(event) => setWish(event.target.value)}
        />
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Prompt</span>
          <Button size="sm" disabled={!prompt} onClick={copy}>
            {prompt && copied === prompt ? <CheckIcon /> : <CopyIcon />}
            {prompt && copied === prompt ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <Textarea
          ref={promptRef}
          readOnly
          aria-label="Prompt"
          value={prompt}
          className="field-sizing-fixed h-40 resize-none text-xs text-muted-foreground md:text-xs"
        />
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">Answer</span>
        <FileDrop
          accept=".json,.txt,.md,application/json,text/plain"
          hint="JSON or TXT. You can also paste the answer here"
          className="mt-2 py-6"
          onFiles={([file]) => file && void file.text().then(read)}
        >
          Choose the file from the AI or drop it here
        </FileDrop>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </DialogContent>
  )
}

export function AskAi<Drawing>({ task, onDraw }: AskAiProps<Drawing>) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        size="xs"
        className="text-muted-foreground"
        onClick={() => setIsOpen(true)}
      >
        <SparklesIcon />
        Ask AI
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <AskAiContent
          task={task}
          onDraw={(drawing) => {
            setIsOpen(false)
            onDraw(drawing)
          }}
        />
      </Dialog>
    </>
  )
}
