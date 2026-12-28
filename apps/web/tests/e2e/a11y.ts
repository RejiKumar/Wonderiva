import { expect, type Locator, type Page } from '@playwright/test'

/** Shared by the accessibility specs (A11Y-1, A11Y-2; WCAG 1.4.10, 2.4.3, 2.4.7, 2.4.11). */

export const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
        ),
      ),
  )

/** The page in the language of its address, with its content and fonts in. */
export async function ready(page: Page, language: string, content?: Locator) {
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  if (content) await expect(content).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await frames(page)
}

/** How far the page can be scrolled sideways, in CSS pixels (WCAG 1.4.10). */
export const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

/**
 * The WebKit build the suite runs stops on form controls and buttons only: neither Tab nor Option+Tab reaches a
 * link. What the keyboard cannot show there about links is checked by giving them focus from a script, which is
 * not keyboard navigation (docs/accessibility-testing.md).
 */
export const tabReachesLinks = (browserName: string) => browserName !== 'webkit'

/**
 * How many pixels of the focused element's surroundings change, at a contrast of at least 3:1, when focus is taken
 * away and nothing else happens: the focus indicator as it is painted, not as it is declared.
 */
async function indicatorPixels(page: Page) {
  const clip = await page.evaluate(() => {
    const box = document.activeElement!.getBoundingClientRect()
    const margin = 10
    const x = Math.max(Math.floor(box.left - margin), 0)
    const y = Math.max(Math.floor(box.top - margin), 0)
    return {
      x,
      y,
      width: Math.min(Math.ceil(box.right + margin), innerWidth) - x,
      height: Math.min(Math.ceil(box.bottom + margin), innerHeight) - y,
    }
  })
  if (clip.width <= 0 || clip.height <= 0) return 0
  const shot = async () =>
    (
      await page.screenshot({ clip, animations: 'disabled', scale: 'css' })
    ).toString('base64')
  const focused = await shot()
  await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    ;(window as unknown as { held?: HTMLElement }).held = el
    el.blur()
  })
  await frames(page)
  const unfocused = await shot()
  await page.evaluate(() =>
    (window as unknown as { held: HTMLElement }).held.focus({
      preventScroll: true,
    }),
  )
  await frames(page)
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (data: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, canvas.width, canvas.height).data
      }
      const [one, two] = [await pixels(a!), await pixels(b!)]
      const luminance = (d: Uint8ClampedArray, i: number) =>
        [0.2126, 0.7152, 0.0722].reduce((sum, weight, channel) => {
          const c = d[i + channel]! / 255
          return (
            sum +
            weight *
              (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
          )
        }, 0)
      let changed = 0
      for (let i = 0; i < one.length; i += 4) {
        const x = luminance(one, i) + 0.05
        const y = luminance(two, i) + 0.05
        if (Math.max(x, y) / Math.min(x, y) >= 3) changed++
      }
      return changed
    },
    [focused, unfocused],
  )
}

export interface Stop {
  /** Position of the element among all elements of the document. */
  order: number
  name: string
  /** The element's width and height. */
  width: number
  height: number
  onScreen: number
  /** Where things were, for the failure message. */
  where: string
  /** Points of the element, inside the window, with the header or the failure notice painted over it. */
  underHeader: number
  underNotice: number
}

/** What has focus, and what lies over it, sampled on a grid in the page. */
export function focusedStop(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement)
      return null
    if (el.hasAttribute('data-walk-start')) return null
    const header = document.querySelector('.wv-header')
    const notice = document.querySelector('[data-testid="language-load-error"]')
    const box = el.getBoundingClientRect()
    const steps = 8
    let onScreen = 0
    let underHeader = 0
    let underNotice = 0
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const x = box.left + 1 + (Math.max(box.width - 2, 0) * i) / steps
        const y = box.top + 1 + (Math.max(box.height - 2, 0) * j) / steps
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
        onScreen++
        // topmost first: both are at this point, and the other thing is painted above the element. (A point
        // outside the element's rounded corners is not the element's, whatever shows there.)
        const stack = document.elementsFromPoint(x, y)
        const own = stack.findIndex((e) => el.contains(e))
        const above = (other: Element | null) => {
          if (!other || other.contains(el)) return false
          const at = stack.findIndex(
            (e) => other.contains(e) && !el.contains(e),
          )
          return at !== -1 && own > at
        }
        if (above(header)) underHeader++
        if (above(notice)) underNotice++
      }
    return {
      order: [...document.querySelectorAll('*')].indexOf(el),
      name:
        el.getAttribute('data-testid') ??
        `${el.tagName.toLowerCase()} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}`,
      width: box.width,
      height: box.height,
      onScreen,
      where: `element ${Math.round(box.top)} to ${Math.round(box.bottom)}, header to ${Math.round(header?.getBoundingClientRect().bottom ?? 0)}, window ${innerHeight}, scrolled ${Math.round(scrollY)}, header stays: ${header?.hasAttribute('data-sticky')}, scroll padding ${document.documentElement.style.scrollPaddingTop || 'none'}, at the top edge of the element ${document.elementFromPoint?.(box.left + box.width / 2, Math.max(box.top + 1, 0))?.className || '?'}`,
      underHeader,
      underNotice,
    }
  })
}

/**
 * The controls a keyboard should reach: every visible, enabled one, including a native control that has been taken
 * out of the Tab order; of a radio group, one.
 */
function expectedStops(page: Page, links: boolean) {
  return page.evaluate((withLinks) => {
    const all = [...document.querySelectorAll('*')]
    return [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input:not([type=hidden]), select, textarea, summary, audio[controls], video[controls], [tabindex]',
      ),
    ]
      .filter((el) => {
        if (el.matches(':disabled')) return false
        // anything else with a negative tabindex (the page content) is focused by script only
        const native = el.matches('a[href], button, input, select, textarea')
        if (el.tabIndex < 0 && !native) return false
        if (!withLinks && el.matches('a[href]')) return false
        if (el.closest('[inert]')) return false
        if (!el.checkVisibility({ visibilityProperty: true })) return false
        if (el instanceof HTMLInputElement && el.type === 'radio') {
          const group = [
            ...document.querySelectorAll<HTMLInputElement>(
              `input[type=radio][name="${el.name}"]`,
            ),
          ]
          return el === (group.find((r) => r.checked) ?? group[0])
        }
        return true
      })
      .map((el) => all.indexOf(el))
  }, links)
}

/** What is wrong with where the focused element is: outside the window, or under the header or notice. */
function placement(where: string, stop: Stop) {
  const wrong: string[] = []
  if (!stop.onScreen) wrong.push(`${where}: not in the window`)
  if (stop.underHeader)
    wrong.push(
      `${where}: header over ${stop.underHeader} of ${stop.onScreen} points (${stop.where})`,
    )
  if (stop.underNotice)
    wrong.push(
      `${where}: notice over ${stop.underNotice} of ${stop.onScreen} points`,
    )
  return wrong
}

/**
 * NOT keyboard navigation. Gives every visible link focus from a script, in document order or against it, and
 * checks only where it then is. Nothing here shows that a keyboard can reach a link.
 */
async function scriptedLinks(page: Page, backwards: boolean) {
  const count = await page.evaluate((reversed) => {
    const links = [...document.querySelectorAll<HTMLElement>('a[href]')].filter(
      (el) => el.checkVisibility({ visibilityProperty: true }),
    )
    if (reversed) links.reverse()
    ;(window as unknown as { links: HTMLElement[] }).links = links
    return links.length
  }, backwards)
  const wrong: string[] = []
  for (let i = 0; i < count; i++) {
    await page.evaluate(
      (at) =>
        (window as unknown as { links: HTMLElement[] }).links[at]!.focus(),
      i,
    )
    await frames(page)
    const stop = await focusedStop(page)
    if (!stop) wrong.push(`focus by script, link ${i}: did not take focus`)
    else wrong.push(...placement(`focus by script, ${stop.name}`, stop))
  }
  return wrong
}

/**
 * Tabs through the whole page one way and checks every stop: in the window, not under the header or the failure
 * notice (WCAG 2.4.11), with a focus indicator that is really painted (2.4.7, checked when `indicator` is set);
 * every control Tab can reach in this engine is reached, in document order (2.4.3), and focus leaves the page at
 * the end (2.1.2). Where Tab cannot reach links, `scriptedLinks` checks only their placement.
 */
export async function walk(
  page: Page,
  browserName: string,
  { backwards = false, indicator = false } = {},
) {
  const key = backwards ? 'Shift+Tab' : 'Tab'
  const links = tabReachesLinks(browserName)
  // Start from a known place: just before the page, or just after it.
  await page.evaluate((fromEnd) => {
    document.querySelector('[data-walk-start]')?.remove()
    const start = document.createElement('span')
    start.tabIndex = -1
    start.dataset.walkStart = ''
    if (fromEnd) document.body.append(start)
    else document.body.prepend(start)
    start.focus()
  }, backwards)
  await frames(page)
  const expected = await expectedStops(page, links)
  const stops: Stop[] = []
  const wrong: string[] = []
  // How many presses to allow before saying that focus never left: every control the engine MIGHT reach, links
  // included. (Linux WebKit does Tab to links, the macOS engine does not; the expected stops above are the ones that
  // are required, not the most there can be.)
  const limit = (await expectedStops(page, true)).length + 20
  let ended = false
  for (let press = 0; press < limit && !ended; press++) {
    await page.keyboard.press(key)
    await frames(page)
    const stop = await focusedStop(page)
    // out of the page, or round to the start again
    ended =
      stops.length > 0 && (!stop || stops.some((s) => s.order === stop.order))
    if (!stop || ended) continue
    stops.push(stop)
    const where = `${key} to ${stop.name}`
    wrong.push(...placement(where, stop))
    if (indicator && stop.onScreen) {
      // at least as much as a one-pixel line around it, less the rounded corners
      const needed = Math.round(stop.width + stop.height)
      const painted = await indicatorPixels(page)
      if (painted < needed)
        wrong.push(
          `${where}: no visible focus indicator (${painted} pixels change, ${needed} needed)`,
        )
    }
  }
  // the walk's own start point is not part of the page
  await page.evaluate(() =>
    document.querySelector('[data-walk-start]')?.remove(),
  )
  expect(ended, `${key}: focus left the page, or came round again`).toBe(true)
  const visited = stops.map((s) => s.order)
  const missed = expected.filter((order) => !visited.includes(order))
  if (missed.length)
    wrong.push(
      `${key} never reached ${missed.length} controls (document positions ${missed.join(', ')})`,
    )
  const ordered = [...visited].sort((a, b) => (backwards ? b - a : a - b))
  if (visited.join() !== ordered.join())
    wrong.push(
      `${key} did not follow the document order: ${stops.map((s) => `${s.name}#${s.order}`).join(', ')}`,
    )
  if (!links) wrong.push(...(await scriptedLinks(page, backwards)))
  expect(wrong, wrong.join('\n')).toEqual([])
  return stops.map((s) => s.name)
}

/** Interactive elements, by role, that have no accessible name (WCAG 4.1.2). */
export async function unnamedControls(page: Page) {
  const roles = [
    'button',
    'link',
    'textbox',
    'searchbox',
    'combobox',
    'listbox',
    'radio',
    'checkbox',
    'slider',
    'spinbutton',
    'switch',
    'tab',
    'menuitem',
  ] as const
  const unnamed: string[] = []
  let controls = 0
  for (const role of roles) {
    const all = await page.getByRole(role).count()
    const named = await page.getByRole(role, { name: /\S/ }).count()
    controls += all
    if (all !== named) unnamed.push(`${all - named} of ${all} ${role}`)
  }
  return { unnamed, controls }
}
