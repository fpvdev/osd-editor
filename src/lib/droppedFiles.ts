type Receiver = (files: File[]) => void

/** The last one is on top of the page, as in a dialog. */
const receivers: Receiver[] = []

const hasFiles = ({ dataTransfer }: DragEvent) => dataTransfer?.types.includes('Files') ?? false

/** The styles of the page show where files can be dropped. */
const setDragging = (isDragging: boolean) =>
  document.documentElement.toggleAttribute('data-dragging', isDragging)

function dragOver(event: DragEvent) {
  if (hasFiles(event)) {
    event.preventDefault()
    setDragging(true)
  }
}

function dragLeave({ relatedTarget }: DragEvent) {
  // Between the elements of the page there is always the next one.
  if (relatedTarget === null) {
    setDragging(false)
  }
}

function drop(event: DragEvent) {
  setDragging(false)

  if (!hasFiles(event)) {
    return
  }

  event.preventDefault()
  const files = [...event.dataTransfer!.files]

  if (files.length > 0) {
    receivers.at(-1)?.(files)
  }
}

/** Lets files be dropped anywhere. Without it the browser would leave the page to show them. */
export function watchDrops() {
  window.addEventListener('dragover', dragOver)
  window.addEventListener('dragleave', dragLeave)
  window.addEventListener('drop', drop)

  return () => {
    window.removeEventListener('dragover', dragOver)
    window.removeEventListener('dragleave', dragLeave)
    window.removeEventListener('drop', drop)
  }
}

export function receiveDrops(receiver: Receiver) {
  receivers.push(receiver)

  return () => {
    receivers.splice(receivers.indexOf(receiver), 1)
  }
}
