import { useEffect, useEffectEvent } from 'react'

/** Clicks on the elements with this attribute are not outside. */
export const INSIDE = { 'data-inside': '' }

const POPUPS = '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]'

export const isPopupOpen = () => document.querySelector(POPUPS) !== null

/** A click that only closes a menu or a dialog does not count. */
const isOutside = ({ target }: Event) =>
  !isPopupOpen() && target instanceof Element && target.closest('[data-inside]') === null

export function useOutsideClick(onClick: () => void) {
  const handleClick = useEffectEvent(onClick)

  useEffect(() => {
    // A drag that ends outside has begun inside, and a popup is closed before the click.
    let hasStartedOutside = false

    const start = (event: PointerEvent) => {
      hasStartedOutside = isOutside(event)
    }

    const finish = () => {
      if (hasStartedOutside) {
        hasStartedOutside = false
        handleClick()
      }
    }

    window.addEventListener('pointerdown', start, true)
    window.addEventListener('click', finish, true)

    return () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('click', finish, true)
    }
  }, [])
}
