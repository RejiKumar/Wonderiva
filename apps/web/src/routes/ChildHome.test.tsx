import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import manifest from '../../../../content/scene.manifest.json'
import '../i18n'
import { AuthProvider } from '../auth/AuthContext'
import { getSceneManifest } from '../scene/getSceneManifest'
import type { SceneObject } from '../scene/sceneSchema'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import ChildHome from './ChildHome'

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderHome(
  objects?: SceneObject[],
  fake: FakeClient = fakeClient({ sessionUser: null }),
) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider client={asClient(fake)}>
        <ChildHome objects={objects} />
        <LocationProbe />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const fourObjects: SceneObject[] = [
  ...(manifest.objects as SceneObject[]),
  {
    id: 'mango',
    labelKey: 'scene.kolam.label',
    noteKey: 'scene.kolam.note',
    animation: 'kolam-glow',
    art: 'kolam.svg',
    position: { x: 80, y: 20 },
    size: { w: 18, h: 18 },
    target: null,
  },
]

describe('ChildHome scene interactions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('renders one operable, named button per manifest object', () => {
    renderHome()
    const names = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(['Tamarind tree', 'Kolam', 'Pond'])
  })

  it('shows each object its own exact note, disappearing within 2-4s', () => {
    renderHome()

    fireEvent.click(screen.getByRole('button', { name: 'Tamarind tree' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Stories are growing here. Come back soon!',
    )
    act(() => {
      vi.advanceTimersByTime(3500)
    })
    expect(screen.queryByRole('status')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Kolam' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Games are getting ready. Come back soon!',
    )
    act(() => {
      vi.advanceTimersByTime(3500)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Rhymes are on their way. Come back soon!',
    )
  })

  it('announces the note through a polite live region', () => {
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
  })

  it('does not navigate or fetch on tap', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Tamarind tree' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kolam' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('never shows more than one note across ten rapid taps', () => {
    renderHome()
    const buttons = [
      screen.getByRole('button', { name: 'Tamarind tree' }),
      screen.getByRole('button', { name: 'Kolam' }),
      screen.getByRole('button', { name: 'Pond' }),
    ]
    for (let i = 0; i < 10; i++) {
      fireEvent.click(buttons[i % buttons.length]!)
      expect(screen.queryAllByRole('status').length).toBeLessThanOrEqual(1)
    }
  })

  it('replaces the note when a later tap lands outside the throttle window', () => {
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Tamarind tree' }))
    act(() => {
      vi.advanceTimersByTime(500)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Rhymes are on their way. Come back soon!',
    )
  })

  it('shows the note without object animation under reduced motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Kolam' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Games are getting ready. Come back soon!',
    )
    const art = document.querySelector('.object-art')
    expect(art?.className).not.toContain('object-art--')
  })

  it('renders a valid fourth manifest entry with no component change', () => {
    renderHome(fourObjects)
    const names = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'))
    expect(names).toHaveLength(4)
    expect(names[3]).toBe('Kolam')
  })

  it('renders only the valid objects when production drops a bad entry', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bad = JSON.parse(JSON.stringify(manifest)) as {
      objects: Record<string, unknown>[]
    }
    delete bad.objects[0]!.noteKey
    const objects = getSceneManifest({ raw: bad, isDev: false })
    renderHome(objects)
    const names = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(['Kolam', 'Pond'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('keeps the calm signed-out state and reachable grown-up link', async () => {
    renderHome()
    await act(async () => {})
    expect(screen.getByTestId('need-parent')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Grown-up area' })).toHaveAttribute(
      'href',
      '/parent',
    )
    expect(screen.queryByRole('button', { name: 'Mila' })).toBeNull()
  })
})
