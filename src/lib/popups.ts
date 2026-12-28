const DIALOGS = '[role="dialog"], [role="alertdialog"]'
const POPUPS = `${DIALOGS}, [role="listbox"], [role="menu"]`

/** Popovers are dialogs for screen readers, but the page behind them can be used. */
const BLOCKING_DIALOGS = '[role="dialog"]:not([data-slot="popover-content"]), [role="alertdialog"]'

const exists = (selector: string) => document.querySelector(selector) !== null

export const isDialogOpen = () => exists(DIALOGS)
export const isPopupOpen = () => exists(POPUPS)
export const isBehindDialog = () => exists(BLOCKING_DIALOGS)

export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
