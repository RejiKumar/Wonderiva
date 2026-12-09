import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { resetLanguage } from '../test/bundles'
import { asClient, fakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'

// WCAG 1.4.10 / A11Y-1: under a header that scrolls away, a new page is shown from its beginning. jsdom neither
// lays out nor scrolls, so the header's height is given and the scrolling is watched.
const scrolled = vi.fn()
let height = 0

function Probe() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>probe-back</button>
}

const user = userEvent.setup()
const follow = () => user.click(screen.getByRole('link', { name: 'Search' }))

beforeEach(async () => {
  await resetLanguage()
  scrolled.mockClear()
  HTMLElement.prototype.scrollIntoView = scrolled
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    () => height,
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView
})

function open() {
  render(
    <MemoryRouter initialEntries={['/en/parents']}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <AppStateProvider>
          <DataProvider value={dataValue([item({ slug: 'one' })])}>
            <App />
            <Probe />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('arriving on a new page', () => {
  it('shows it from its beginning when the header does not stay', async () => {
    height = window.innerHeight
    open()
    expect(scrolled).not.toHaveBeenCalled()
    await follow()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(scrolled.mock.contexts).toEqual([screen.getByRole('main')])
    expect(scrolled).toHaveBeenCalledWith({ block: 'start' })
  })

  it('leaves the scrolling to focus under a header that stays', async () => {
    height = 100
    open()
    await follow()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('keeps the restored place on going back', async () => {
    height = window.innerHeight
    open()
    await follow()
    scrolled.mockClear()
    await act(() =>
      user.click(screen.getByRole('button', { name: 'probe-back' })),
    )
    expect(screen.getByRole('main')).toHaveFocus()
    expect(scrolled).not.toHaveBeenCalled()
  })
})
