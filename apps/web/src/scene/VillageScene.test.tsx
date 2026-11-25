import { fireEvent, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import VillageScene from './VillageScene'

function renderAt(now: Date) {
  vi.useFakeTimers({ now })
  return render(<VillageScene />)
}

describe('VillageScene', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    [new Date(2026, 0, 5, 9, 0), 'morning'],
    [new Date(2026, 0, 5, 13, 0), 'day'],
    [new Date(2026, 0, 5, 19, 0), 'evening'],
    [new Date(2026, 0, 5, 23, 0), 'night'],
  ] as const)('maps the fixed clock %s to data-time="%s"', (clock, bucket) => {
    renderAt(clock)
    expect(document.querySelector('[data-scene="village"]')).toHaveAttribute(
      'data-time',
      bucket,
    )
  })

  it('layers sky, hills and ground with token-driven fills only', () => {
    renderAt(new Date(2026, 0, 5, 13, 0))
    const scene = document.querySelector('[data-scene="village"]')!
    expect(scene.querySelector('[data-layer="sky"]')).toHaveAttribute(
      'fill',
      'var(--scene-sky)',
    )
    expect(scene.querySelector('[data-layer="hills-far"]')).toHaveAttribute(
      'fill',
      'var(--scene-light)',
    )
    expect(scene.querySelector('[data-layer="hills-near"]')).toHaveAttribute(
      'fill',
      'var(--scene-light)',
    )
    expect(scene.querySelector('[data-layer="ground"]')).toHaveAttribute(
      'fill',
      'var(--scene-ground)',
    )
    const fills = Array.from(scene.querySelectorAll('[data-layer]')).map((el) =>
      el.getAttribute('fill'),
    )
    expect(fills.every((f) => f?.startsWith('var(--'))).toBe(true)
  })

  it('lets an explicit bucket override the device clock', () => {
    render(<VillageScene timeBucket="night" />)
    expect(document.querySelector('[data-scene="village"]')).toHaveAttribute(
      'data-time',
      'night',
    )
  })

  it('renders children above the background', () => {
    const { container } = render(
      <VillageScene>
        <button type="button">child</button>
      </VillageScene>,
    )
    expect(
      container.querySelector('[data-scene="village"] button'),
    ).toBeTruthy()
  })

  it('plays one rain moment and removes the layer on animationend', () => {
    renderAt(new Date(2026, 0, 5, 13, 0))
    const rain = document.querySelector('[data-rain]')
    expect(rain).toBeTruthy()
    expect(rain?.querySelectorAll('rect').length).toBeGreaterThan(0)
    fireEvent(rain!, new AnimationEvent('animationend', { bubbles: true }))
    expect(document.querySelector('[data-rain]')).toBeNull()
  })

  it('declares the rain animation as a single run in scene.css', () => {
    const css = readFileSync(
      join(process.cwd(), 'src', 'scene', 'scene.css'),
      'utf8',
    )
    expect(css).toMatch(/\.scene-rain\s*{[^}]*animation-iteration-count:\s*1/s)
    expect(css).not.toMatch(/animation[^;]*infinite/)
  })

  it('skips the rain entirely under reduced motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    renderAt(new Date(2026, 0, 5, 13, 0))
    expect(document.querySelector('[data-rain]')).toBeNull()
    expect(document.querySelector('[data-scene="village"]')).toBeTruthy()
  })
})
