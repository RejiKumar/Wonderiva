import {
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'

/** Keys that open the list of a closed select: what is picked from the open list is a deliberate choice. */
const opensList = (event: KeyboardEvent) =>
  event.key === 'Enter' ||
  event.key === ' ' ||
  event.key === 'F4' ||
  (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp'))

/**
 * A native select that never acts just because a key moved it to another option (WCAG 3.2.2). Used by both
 * language selectors: the header's and the account's.
 *
 * A change made while the list is closed, by a key (arrows, Home, End, Page keys, typing a name), is only held:
 * Enter or the button beside the selector applies it; Escape, or leaving the selector, puts the value in use
 * back. Every other change is applied at once: a pick from the open list, a click or touch, and a value set by
 * assistive technology. A key's own change arrives before the key is released and before the browser does
 * anything else, which is how it is told apart. Both end the watch: a release can be followed by another change
 * before any timer runs, and an open list may keep the release to itself.
 *
 * Spread `group` on an element holding the select and the button, `select` on the select, and `button` on the
 * button, which is shown while `held` is set.
 */
export function useHeldChoice(
  current: string,
  onChoose: (value: string) => void,
) {
  /** Moved to with the keyboard, and not applied yet. */
  const [held, setHeld] = useState<string | null>(null)
  if (held !== null && held === current) setHeld(null)
  const select = useRef<HTMLSelectElement>(null)
  /** True while the browser is handling a key that moves a closed select. */
  const keyMoving = useRef(false)
  const keyDone = useRef<number>(undefined)

  function forget() {
    keyMoving.current = false
  }

  function watch(event: KeyboardEvent) {
    keyMoving.current = !opensList(event)
    window.clearTimeout(keyDone.current)
    keyDone.current = window.setTimeout(forget)
  }

  function apply(next: string) {
    setHeld(null)
    onChoose(next)
  }

  return {
    held,
    group: {
      onBlur(event: FocusEvent<HTMLElement>) {
        const group = event.currentTarget
        if (group.contains(event.relatedTarget)) return
        // The window lost focus, not the selector.
        if (group.contains(document.activeElement)) return
        setHeld(null)
      },
    },
    select: {
      ref: select,
      value: held ?? current,
      onKeyDown(event: KeyboardEvent) {
        if (held !== null && event.key === 'Enter') {
          event.preventDefault()
          apply(held)
        } else if (held !== null && event.key === 'Escape') {
          event.preventDefault()
          setHeld(null)
        } else watch(event)
      },
      // Typing a name moves the select on this second event, which some browsers send separately.
      onKeyPress: watch,
      onKeyUp(event: KeyboardEvent<HTMLSelectElement>) {
        // WebKit sends no change event when a key moves the select back to the option it last reported, as it
        // does after Escape or after leaving: the select would show a value that nothing offers to apply.
        const { value } = event.currentTarget
        if (!opensList(event) && value !== (held ?? current)) setHeld(value)
        forget()
      },
      onPointerDown: forget,
      onChange(event: ChangeEvent<HTMLSelectElement>) {
        const next = event.target.value
        if (keyMoving.current) setHeld(next)
        else apply(next)
      },
    },
    button: {
      // A press must not take focus from the select first, which would drop the choice being applied.
      onMouseDown(event: { preventDefault: () => void }) {
        event.preventDefault()
      },
      onClick() {
        // The button goes away: focus stays on the selector unless the page changes.
        select.current?.focus()
        if (held !== null) apply(held)
      },
    },
  }
}
