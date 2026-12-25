import { ClipboardPasteIcon, CopyIcon, EyeOffIcon } from 'lucide-react'

import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuShortcut,
} from '@/components/ui/context-menu'
import { IS_MAC } from '@/lib/utils'

import type { Elements } from '../hooks/useElements'

const shortcut = (key: string) => (IS_MAC ? `⌘${key}` : `Ctrl+${key}`)

export function ElementMenu({ elements }: { elements: Elements }) {
  const hasSelection = elements.selection.size > 0

  return (
    <ContextMenuContent>
      <ContextMenuItem disabled={!hasSelection} onSelect={elements.copy}>
        <CopyIcon />
        Copy
        <ContextMenuShortcut>{shortcut('C')}</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem disabled={!elements.canPaste} onSelect={elements.paste}>
        <ClipboardPasteIcon />
        Paste
        <ContextMenuShortcut>{shortcut('V')}</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem disabled={!hasSelection} onSelect={elements.hide}>
        <EyeOffIcon />
        Hide
        <ContextMenuShortcut>{IS_MAC ? '⌫' : 'Del'}</ContextMenuShortcut>
      </ContextMenuItem>
    </ContextMenuContent>
  )
}
