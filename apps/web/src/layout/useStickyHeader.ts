import { useLayoutEffect } from 'react'

/**
 * The header stays at the top of the window only while it, together with a language failure notice at the bottom,
 * takes at most this share of the window's height.
 */
export const STICKY_SHARE = 1 / 3
/** Room left between the header and a focused element, for its focus ring. */
const GAP = 8
/** Frames, after focus moves, in which a focused control is looked at: the browser may scroll for it a frame late. */
const LOOKS = 3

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
      // Only if the header is what lies over it, in the middle of the part of it that is under the header: the skip
      // link, for one, lies over the header, and there that point is its own.
      const over = document.elementFromPoint?.(
        box.left + box.width / 2,
        (Math.max(box.top, 0) + Math.min(box.bottom, bottom)) / 2,
      )
      if (over && header.contains(over))
        window.scrollBy({ top: box.top - bottom - GAP, behavior: 'instant' })
    }

    // After the browser has done its own scrolling for the new focus, which on a slow machine may come a frame or two
    // late. Only these frames: what the reader scrolls later is theirs.
    function schedule() {
      cancelAnimationFrame(frame)
      let left = LOOKS
      const look = () => {
        clear()
        if (--left > 0) frame = requestAnimationFrame(look)
      }
      frame = requestAnimationFrame(look)
    }
    const press = () => {
      pressed = true
    }
    const release = () => {
      pressed = false
    }
    const windowResized = () => fit(true)
    const headerResized = () => fit(false)
    const focusMoved = (event: FocusEvent) => {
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
      sizes?.disconnect()
      page.style.scrollPaddingTop = ''
    }
  }, [header])
}
