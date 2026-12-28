import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStickyHeader } from './useStickyHeader'

// WCAG 1.4.10: the header stays at the top only while it leaves the page room. jsdom lays nothing out, so the
// heights are given; real layouts are in a11y-reflow.spec.
let height = 0
const NOTICE = 100
const observed = new Set<() => void>()

function Page({ notice = false }: { notice?: boolean }) {
  const [header, setHeader] = useState<HTMLElement | null>(null)
  useStickyHeader(header)
  return (
    <>
      <header ref={setHeader} data-testid="header">
        <a href="#x">a link</a>
      </header>
      <button type="button">in the page</button>
      {notice && <div className="wv-failure">a notice</div>}
    </>
  )
}

function size(windowHeight: number, headerHeight: number) {
  height = headerHeight
  window.innerHeight = windowHeight
}
const resize = () => act(() => void window.dispatchEvent(new Event('resize')))
/** The header's own size changes, as its observer reports it. */
const changeHeight = () => act(() => observed.forEach((report) => report()))
const header = () => screen.getByTestId('header')
const padding = () => document.documentElement.style.scrollPaddingTop
const original = window.innerHeight

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      report: () => void
      constructor(report: () => void) {
        this.report = report
      }
      observe() {
        observed.add(this.report)
      }
      disconnect() {
        observed.delete(this.report)
      }
    },
  )
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.className === 'wv-failure' ? NOTICE : height
    },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.innerHeight = original
})

describe('the page header', () => {
  it.each([
    [720, 120, true],
    [720, 224, true],
    [750, 250, true],
    [750, 251, false],
    [844, 320, false],
    [568, 272, false],
    [256, 224, false],
  ])(
    'in a window %i high, a header %i high stays at the top: %s',
    (windowHeight, headerHeight, sticky) => {
      size(windowHeight, headerHeight)
      render(<Page />)
      expect(header().hasAttribute('data-sticky')).toBe(sticky)
      // room for it, and for a focus ring, is left above whatever the browser scrolls to
      expect(padding()).toBe(sticky ? `${headerHeight + 8}px` : '')
      // the same room, for the header's own controls to give back
      expect(header().style.getPropertyValue('--wv-header-room')).toBe(
        `${headerHeight + 8}px`,
      )
    },
  )

  it('follows the window as it changes', () => {
    size(800, 120)
    render(<Page />)
    size(256, 270)
    resize()
    expect(header()).not.toHaveAttribute('data-sticky')
    expect(padding()).toBe('')
    size(800, 120)
    resize()
    expect(header()).toHaveAttribute('data-sticky')
    expect(padding()).toBe('128px')
  })

  it('goes on staying while its own control makes it taller, until the keyboard leaves', () => {
    size(720, 224)
    render(<Page />)
    act(() => screen.getByRole('link', { name: 'a link' }).focus())
    height = 300
    changeHeight()
    expect(header()).toHaveAttribute('data-sticky')
    expect(padding()).toBe('308px')
    act(() => screen.getByRole('button', { name: 'in the page' }).focus())
    expect(header()).not.toHaveAttribute('data-sticky')
    expect(padding()).toBe('')
  })

  it.each([
    [720, 120, true],
    [720, 140, true],
    [720, 141, false],
    [720, 224, false],
  ])(
    'in a window %i high with a failure notice, a header %i high stays: %s',
    (windowHeight, headerHeight, sticky) => {
      size(windowHeight, headerHeight)
      const { rerender } = render(<Page />)
      expect(header()).toHaveAttribute('data-sticky')
      rerender(<Page notice />)
      changeHeight()
      expect(header().hasAttribute('data-sticky')).toBe(sticky)
      // gone again, the header has its room back
      rerender(<Page />)
      changeHeight()
      expect(header()).toHaveAttribute('data-sticky')
    },
  )

  it('brings its focused control back into view when it stops staying', () => {
    const scrolled = vi.fn()
    size(800, 120)
    render(<Page />)
    const link = screen.getByRole('link')
    link.scrollIntoView = scrolled
    link.focus()
    size(256, 270)
    resize()
    expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' })
  })

  it('scrolls a focused control out from under it, also when the browser scrolls a frame late, but leaves later scrolling to the reader', () => {
    size(720, 120)
    render(<Page />)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
      frames.push(run),
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => delete frames[id - 1])
    const frame = () => act(() => frames.splice(0).forEach((run) => run?.(0)))
    // where the control is: partly under the header, as the browser leaves it
    let top = -130
    const scrollBy = vi
      .spyOn(window, 'scrollBy')
      .mockImplementation((options) => {
        top += -(options as ScrollToOptions).top!
      })
    const at = vi.fn(() => header())
    document.elementFromPoint = at
    header().getBoundingClientRect = () => ({ bottom: 120 }) as DOMRect
    const button = screen.getByRole('button', { name: 'in the page' })
    button.getBoundingClientRect = () =>
      ({ top, bottom: top + 358, left: 0, width: 100 }) as DOMRect

    act(() => button.focus())
    frame()
    expect(scrollBy).toHaveBeenCalledTimes(1)
    // asked in the middle of the part of the control that is under the header
    expect(at).toHaveBeenCalledWith(50, 60)
    expect(scrollBy).toHaveBeenLastCalledWith({
      top: -130 - 120 - 8,
      behavior: 'instant',
    })
    expect(top).toBe(128)

    // the browser's own scrolling arrives a frame late and puts it back under the header
    top = -130
    frame()
    expect(scrollBy).toHaveBeenCalledTimes(2)
    expect(top).toBe(128)

    // clear of it, nothing more is done
    frame()
    expect(scrollBy).toHaveBeenCalledTimes(2)

    // the reader scrolls it under the header later: that is theirs
    top = -130
    act(() => void window.dispatchEvent(new Event('scroll')))
    frame()
    expect(scrollBy).toHaveBeenCalledTimes(2)
  })

  it('leaves no padding behind on a page without it', () => {
    size(800, 120)
    const { unmount } = render(<Page />)
    unmount()
    expect(padding()).toBe('')
  })
})
