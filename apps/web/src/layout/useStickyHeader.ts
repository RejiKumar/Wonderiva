import { useLayoutEffect } from 'react'

/**
 * The header stays at the top of the window only while it, together with a language failure notice at the bottom,
 * takes at most this share of the window's height.
 */
export const STICKY_SHARE = 1 / 3
/** Room left between the header and a focused element, for its focus ring. */
const GAP = 8
/** How long after focus moves the browser's own scrolling for it may still arrive, on a slow machine. */
const SETTLE_MS = 300

/**
 * Keeps the page header at the top of the window only while it leaves the page room: at 400% zoom, in a small
 * window or with enlarged text it would cover most or all of the screen (WCAG 1.4.10), so it then scrolls away
 * with the page like any other content; it also does so while the language failure notice would leave too little
 * between the two for the notice to stay in sight (I18N-9 A-4). Measured rather than set by window size, because
 * its height depends on the language, the fonts and the text size. While the keyboard is inside a header that
 * stays, and the window keeps its size, it goes on staying (its own button may make it taller), so nothing jumps
 * under the reader.
 *
 * While it does stay, it must not cover what has focus (WCAG 2.4.11): the document's `scroll-padding-top` keeps
 * the browser's own scrolling clear of it, and whatever still ends up under it is scrolled out.
 */
export function useStickyHeader(header: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!header) return
    const page = document.documentElement
    let pressed = false
    let frame = 0
    let settlesAt = 0

    function fit(windowChanged: boolean) {
      if (!header) return
      const height = header.offsetHeight
      const was = header.hasAttribute('data-sticky')
      const inUse = header.contains(document.activeElement)
      const notice = document.querySelector<HTMLElement>('.wv-failure')
      const sticky =
        height + (notice?.offsetHeight ?? 0) <=
          window.innerHeight * STICKY_SHARE ||
        (was && inUse && !windowChanged)
      header.toggleAttribute('data-sticky', sticky)
      const room = `${height + GAP}px`
      page.style.scrollPaddingTop = sticky ? room : ''
      // the header's own controls give that room back (wonderiva.css)
      header.style.setProperty('--wv-header-room', room)
      // It has just gone back to the top of the page: do not leave a focused control of its own behind.
      if (was && !sticky && inUse)
        document.activeElement!.scrollIntoView({ block: 'nearest' })
    }

    function clear() {
      if (!header || pressed || !header.hasAttribute('data-sticky')) return
      const focused = document.activeElement as HTMLElement | null
      if (!focused || focused === document.body) return
      // A region given focus to be read from its start (the page content) is left to the browser.
      if (header.contains(focused) || focused.tabIndex < 0) return
      const box = focused.getBoundingClientRect()
      const bottom = header.getBoundingClientRect().bottom
      if (box.top >= bottom) return
      // Only if the header is what lies over its top edge: the skip link, for one, lies over the header.
      const over = document.elementFromPoint?.(
        box.left + box.width / 2,
        Math.max(box.top + 1, 0),
      )
      if (over && header.contains(over))
        window.scrollBy({ top: box.top - bottom - GAP, behavior: 'instant' })
    }

    // After the browser has done its own scrolling for the new focus.
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(clear)
    }
    const press = () => {
      pressed = true
    }
    const release = () => {
      pressed = false
    }
    const windowResized = () => fit(true)
    const headerResized = () => fit(false)
    // The browser may scroll for the new focus after the frame above (a slow machine): look again, then only.
    const scrolled = () => {
      if (performance.now() < settlesAt) schedule()
    }
    const focusMoved = (event: FocusEvent) => {
      settlesAt = performance.now() + SETTLE_MS
      // The keyboard is elsewhere: a header grown too tall meanwhile stops staying.
      if (!header.contains(event.target as Node)) headerResized()
      schedule()
    }

    fit(true)
    document.addEventListener('focusin', focusMoved)
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    document.addEventListener('keydown', release, true)
    window.addEventListener('resize', windowResized)
    window.addEventListener('scroll', scrolled, { passive: true })
    const sizes =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(headerResized)
    sizes?.observe(header)
    // the page grows and shrinks as the notice comes and goes
    sizes?.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', focusMoved)
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      document.removeEventListener('keydown', release, true)
      window.removeEventListener('resize', windowResized)
      window.removeEventListener('scroll', scrolled)
      sizes?.disconnect()
      page.style.scrollPaddingTop = ''
    }
  }, [header])
}
