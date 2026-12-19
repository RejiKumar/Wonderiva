import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { clearSubscription, startTestSubscription } from '../state/subscription'
import { dataValue, item } from '../test/fakeRepo'
import { asClient, fakeClient } from '../test/fakes'

// SUB-1..SUB-3: a premium item is shut for a device with no subscription, in the card and on its page.
const items = [
  item({ slug: 'free-tale', featured: true }),
  item({ slug: 'plus-tale', featured: true, access: 'premium' }),
]

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <AppStateProvider>
          <DataProvider value={dataValue(items)}>
            <App />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  vi.stubEnv('VITE_BILLING', 'test')
})
afterEach(() => {
  clearSubscription()
  vi.unstubAllEnvs()
})

describe('Wonder Plus lock', () => {
  it('marks only the premium card, as shut', async () => {
    renderAt('/en/stories')
    const badges = await screen.findAllByTestId('plus-badge')
    expect(badges).toHaveLength(1)
    expect(badges[0]).toHaveAttribute('data-locked', 'true')
  })

  it('shows no badge at all while billing is off', async () => {
    vi.stubEnv('VITE_BILLING', '')
    renderAt('/en/stories')
    await screen.findByText('Title plus-tale')
    expect(screen.queryByTestId('plus-badge')).not.toBeInTheDocument()
  })

  it('opens a shut page as "ask a grown-up", with no story, no price and a link to the grown-ups page', async () => {
    renderAt('/en/stories/plus-tale')
    const panel = await screen.findByTestId('locked')
    expect(panel).toHaveTextContent(/grown-up/i)
    expect(panel).not.toHaveTextContent(/\$|€|£|\d+\.\d\d/)
    expect(screen.getByTestId('locked-grownups')).toHaveAttribute(
      'href',
      '/en/parents',
    )
    expect(screen.queryByText('Page one')).not.toBeInTheDocument()
  })

  it('opens a free page as usual', async () => {
    renderAt('/en/stories/free-tale')
    await screen.findByTestId('detail')
    expect(screen.queryByTestId('locked')).not.toBeInTheDocument()
  })

  it('opens the premium page for a subscribed device, and marks the card open', async () => {
    startTestSubscription('plus_monthly')
    renderAt('/en/stories/plus-tale')
    await screen.findByTestId('detail')
    expect(screen.queryByTestId('locked')).not.toBeInTheDocument()
  })

  it('shows the open badge on the card for a subscribed device', async () => {
    startTestSubscription('plus_monthly')
    renderAt('/en/stories')
    const badge = await screen.findByTestId('plus-badge')
    expect(badge).toHaveAttribute('data-locked', 'false')
  })
})
