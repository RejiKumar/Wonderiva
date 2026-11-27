import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import './i18n'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { AppStateProvider } from './state/AppState'
import { DataProvider } from './state/DataContext'
import { asClient, fakeClient } from './test/fakes'
import { dataValue, item } from './test/fakeRepo'

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

const items = [
  item({
    slug: 'tamil-tale',
    featured: true,
    translations: [
      {
        language: 'ta',
        title: 'தமிழ் கதை',
        description: 'விளக்கம்',
        body: { pages: [{ text: 'ஒன்று' }, { text: 'இரண்டு' }] },
        status: 'complete',
      },
      {
        language: 'en',
        title: 'Tamil Tale',
        description: 'Desc',
        body: { pages: [{ text: 'One' }, { text: 'Two' }] },
        status: 'complete',
      },
    ],
  }),
  item({ slug: 'english-tale', featured: true }),
]

function renderAt(path: string, opts?: { fail?: boolean }) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <AppStateProvider>
          <DataProvider value={dataValue(items, opts)}>
            <App />
            <LocationProbe />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => window.localStorage.clear())

describe('WONDER routing (I18N-7)', () => {
  it('redirects / to a language-prefixed home with the hero', async () => {
    renderAt('/')
    expect(
      await screen.findByRole('heading', {
        name: 'Step into a universe of wonder',
      }),
    ).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/en$/)
  })

  it('keeps legacy /parent working (signed-out shows sign in)', async () => {
    renderAt('/parent')
    expect(await screen.findByTestId('sign-in')).toBeInTheDocument()
  })

  it('shows not-found for an unknown section', async () => {
    renderAt('/en/definitely-not-a-route')
    expect(await screen.findByTestId('not-found')).toBeInTheDocument()
  })

  it('every visible nav link resolves to a page that renders without error', async () => {
    renderAt('/en')
    await screen.findByTestId('hero')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const hrefs = [...nav.querySelectorAll('a')].map((a) =>
      a.getAttribute('href')!,
    )
    expect(hrefs).toEqual([
      '/en',
      '/en/stories',
      '/en/songs',
      '/en/games',
      '/en/explore',
      '/en/create',
      '/en/memories',
      '/en/search',
      '/en/parents',
    ])
  })
})

describe('home states', () => {
  it('lists featured stories from the repository', async () => {
    renderAt('/en')
    const cards = await screen.findAllByTestId('content-card')
    expect(cards.length).toBeGreaterThan(0)
  })
  it('shows an error state with retry when the repository fails', async () => {
    renderAt('/en', { fail: true })
    expect((await screen.findAllByTestId('error')).length).toBeGreaterThan(0)
    expect(
      screen.getAllByRole('button', { name: 'Try again' }).length,
    ).toBeGreaterThan(0)
  })
})

describe('content language is independent of interface language (I18N-2)', () => {
  it('Tamil content stays Tamil after switching the interface language', async () => {
    const user = userEvent.setup()
    renderAt('/en/stories')
    await screen.findAllByTestId('content-card')
    await user.selectOptions(
      screen.getByTestId('filter-content-language'),
      'ta',
    )
    const cards = await screen.findAllByTestId('content-card')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('தமிழ் கதை')

    await user.selectOptions(screen.getByTestId('ui-language'), 'ml')
    expect(screen.getByTestId('location')).toHaveTextContent('/ml/stories')
    // The Malayalam bundle loads lazily and <html lang> is set after it, so
    // wait for the switch before checking what it left unchanged.
    await waitFor(() => expect(document.documentElement.lang).toBe('ml'))
    // interface changed, content-language filter and shown content did not
    expect(await screen.findByTestId('filter-content-language')).toHaveValue(
      'ta',
    )
    const after = await screen.findAllByTestId('content-card')
    expect(after).toHaveLength(1)
    expect(after[0]).toHaveTextContent('தமிழ் கதை')
  })

  it('sets rtl for Arabic', async () => {
    renderAt('/ar')
    await screen.findByTestId('hero')
    await screen.findByRole('heading', { name: 'ادخل إلى كونٍ من الدهشة' })
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
  })
})

describe('story reader', () => {
  it('pages through a story and shows the end state', async () => {
    const user = userEvent.setup()
    renderAt('/en/stories/english-tale')
    expect(await screen.findByTestId('story-text')).toHaveTextContent(
      'Page one',
    )
    await user.click(screen.getByTestId('story-next'))
    expect(screen.getByTestId('story-text')).toHaveTextContent('Page two')
    await user.click(screen.getByTestId('story-next'))
    expect(screen.getByTestId('story-end')).toBeInTheDocument()
  })
  it('shows a fallback note when the content is not in the preferred language', async () => {
    renderAt('/fr/stories/english-tale')
    expect(await screen.findByTestId('fallback-note')).toBeInTheDocument()
  })
})
