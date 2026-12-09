import { useLayoutEffect } from 'react'

/** Room left between a focused element and the overlay, for its focus ring. */
const GAP = 8

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom

/** An overlay cut short by a small window scrolls inside: shows the whole of its focused button. */
function showWithin(overlay: HTMLElement, focused: HTMLElement) {
  const box = focused.getBoundingClientRect()
  const frame = overlay.getBoundingClientRect()
  if (box.bottom + GAP > frame.bottom)
    overlay.scrollTop += box.bottom + GAP - frame.bottom
  else if (box.top - GAP < frame.top)
    overlay.scrollTop -= frame.top - (box.top - GAP)
}

/**
 * WCAG 2.4.11 for something that lies over the bottom of the window: it must never lie over what has focus. When
 * focus moves, or the overlay or the page changes size, the page is scrolled until the focused element is above
 * the overlay. Where scrolling cannot do that (the element does not move with the page, or the window is too
 * short for both), the overlay leaves the window's edge for its own place after the content until focus moves on.
 *
 * Nothing is moved while a pointer is down, so a press never lands somewhere else than where it began, and a
 * reader who has scrolled by wheel or touch is not pulled back when sizes change. Any `scroll-padding-top` on the
 * document is left free above the element.
 */
export function useFocusKeptClear(overlay: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!overlay) return
    let pressed = false
    let scrolled = false
    let frame = 0

    function clear() {
      if (!overlay || pressed) return
      // Measured, and left, where it normally lies.
      overlay.style.position = ''
      const focused = document.activeElement as HTMLElement | null
      if (!focused || focused === document.body) return
      // Firefox also stops on a box that scrolls, which is then left where it is.
      if (focused === overlay) return
      if (overlay.contains(focused)) return showWithin(overlay, focused)
      let box = focused.getBoundingClientRect()
      let over = overlay.getBoundingClientRect()
      // A region given focus to be read from its start (the page content) only has to begin in view.
      const region = focused.tabIndex < 0
      const free =
        parseFloat(
          getComputedStyle(document.documentElement).scrollPaddingTop,
        ) || 0
      // Having scrolled for one control can leave the one before it just above the window, and Firefox does not
      // scroll to what is still in view by a pixel: bring it back.
      const cutOff =
        box.top < free && box.bottom > free && box.bottom < over.top
      if (!region && cutOff && box.height + GAP <= over.top - free) {
        window.scrollBy({
          top: box.bottom + GAP - over.top,
          behavior: 'instant',
        })
        box = focused.getBoundingClientRect()
        over = overlay.getBoundingClientRect()
      }
      if (!overlaps(box, over)) return
      if (region && box.top < over.top) return
      const wanted = region ? box.top - free : box.bottom + GAP - over.top
      const up = Math.max(0, Math.min(wanted, box.top - free))
      if (up > 0) window.scrollBy({ top: up, behavior: 'instant' })
      box = focused.getBoundingClientRect()
      over = overlay.getBoundingClientRect()
      if (!region && overlaps(box, over)) overlay.style.position = 'static'
    }

    // After the browser has done its own scrolling for the new focus, and once more in case it was late.
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        clear()
        frame = requestAnimationFrame(clear)
      })
    }
    const press = () => {
      pressed = true
    }
    const release = () => {
      pressed = false
    }
    const key = () => {
      pressed = false
      scrolled = false
    }
    const scroll = () => {
      scrolled = true
    }
    const focus = () => {
      scrolled = false
      schedule()
    }
    const resized = () => {
      if (!scrolled) schedule()
    }

    document.addEventListener('focusin', focus)
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    document.addEventListener('keydown', key, true)
    document.addEventListener('wheel', scroll, { passive: true })
    document.addEventListener('touchmove', scroll, { passive: true })
    window.addEventListener('resize', resized)
    const sizes =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resized)
    sizes?.observe(overlay)
    sizes?.observe(document.body)
    // It may have appeared over what already had focus.
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('wheel', scroll)
      document.removeEventListener('touchmove', scroll)
      window.removeEventListener('resize', resized)
      sizes?.disconnect()
    }
  }, [overlay])
}
