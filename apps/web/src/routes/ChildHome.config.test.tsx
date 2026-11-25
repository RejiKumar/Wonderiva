import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { AuthProvider } from '../auth/AuthContext'
import { uiConfig } from '../config/ui.config'
import { asClient, fakeClient } from '../test/fakes'
import ChildHome from './ChildHome'

vi.mock('../config/ui.config', () => ({
  uiConfig: {
    noteDurationMs: 1200,
    throttleWindowMs: 800,
    minHitChildPx: 56,
    minHitParentPx: 44,
  },
  applyUiConfigCssVars: () => {},
}))

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
        <ChildHome />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('ChildHome behaviour comes from ui.config', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the configured note duration', () => {
    expect(uiConfig.noteDurationMs).toBe(1200)
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Tamarind tree' }))
    act(() => {
      vi.advanceTimersByTime(uiConfig.noteDurationMs - 1)
    })
    expect(screen.getByRole('status')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('uses the configured throttle window', () => {
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Tamarind tree' }))
    act(() => {
      vi.advanceTimersByTime(uiConfig.throttleWindowMs - 300)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Stories are growing here. Come back soon!',
    )
    act(() => {
      vi.advanceTimersByTime(400)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Pond' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Rhymes are on their way. Come back soon!',
    )
  })
})
