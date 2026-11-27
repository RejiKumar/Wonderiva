import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'

// ACC-3: password recovery from sign-in, and the reset-link landing page.
function renderAt(path: string, fake: FakeClient) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fake)}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

/** Real browser history, so that Back behaves as it does for a user. */
function renderInBrowser(path: string, fake: FakeClient) {
  window.history.pushState({}, '', path)
  return render(
    <BrowserRouter>
      <AuthProvider client={asClient(fake)}>
        <App />
      </AuthProvider>
    </BrowserRouter>,
  )
}

function navigate(path: string) {
  act(() => {
    window.history.pushState({}, '', path)
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  })
}

const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const recoverySession = (user = PARENT) => ({ user })

/** Opens the reset page signed out, then delivers the recovery event the email link produces. */
async function openRecovery(fake: FakeClient) {
  await screen.findByTestId('reset-invalid')
  fake.__setSession(recoverySession())
  act(() => fake.__emit('PASSWORD_RECOVERY', recoverySession()))
  return screen.findByTestId('new-password-input')
}

const expectNoResetForm = async () => {
  expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument()
  expect(screen.queryByTestId('new-password-input')).not.toBeInTheDocument()
}

describe('forgot password from the sign-in screen', () => {
  it('requests a reset link and shows a neutral confirmation', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent', fake)
    fireEvent.click(await screen.findByTestId('auth-forgot'))
    expect(screen.queryByTestId('password-input')).not.toBeInTheDocument()
    fireEvent.change(screen.getByTestId('email-input'), {
      target: { value: 'unknown@example.com' },
    })
    fireEvent.click(screen.getByTestId('auth-submit'))
    await waitFor(() =>
      expect(fake.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'unknown@example.com',
        { redirectTo: `${window.location.origin}/parent/reset` },
      ),
    )
    // Same message whether or not the account exists (no enumeration).
    expect(await screen.findByTestId('auth-notice')).toHaveTextContent(
      /If an account exists/i,
    )
  })

  it('shows a validation error for a malformed address', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent', fake)
    fireEvent.click(await screen.findByTestId('auth-forgot'))
    fireEvent.change(screen.getByTestId('email-input'), {
      target: { value: 'nope' },
    })
    fireEvent.submit(screen.getByTestId('auth-submit').closest('form')!)
    expect(await screen.findByTestId('auth-error')).toHaveTextContent(
      /valid email/i,
    )
    expect(fake.auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })
})

describe('reset-link landing page /parent/reset', () => {
  beforeEach(() => window.history.replaceState({}, '', '/'))

  it('reports an invalid or expired link when there is no recovery session', async () => {
    renderAt('/parent/reset', fakeClient({ sessionUser: null }))
    await expectNoResetForm()
  })

  it('offers no reset form to an ordinary signed-in session', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    renderAt('/parent/reset', fake)
    await expectNoResetForm()
    expect(screen.getByRole('link', { name: 'Grown-up area' })).toHaveAttribute(
      'href',
      '/parent',
    )
  })

  it('lets a recovery session set a new password', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    const input = await openRecovery(fake)
    fireEvent.change(input, { target: { value: 'short' } })
    fireEvent.click(screen.getByTestId('reset-submit'))
    expect(await screen.findByTestId('reset-error')).toHaveTextContent(
      /at least 8/i,
    )
    expect(fake.auth.updateUser).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'a-much-longer-password' } })
    fireEvent.click(screen.getByTestId('reset-submit'))
    expect(await screen.findByTestId('reset-done')).toBeInTheDocument()
    // A recovery update does not ask for the forgotten password.
    expect(fake.auth.updateUser).toHaveBeenCalledWith({
      password: 'a-much-longer-password',
    })
    expect(fake.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('ends the recovery state when the password has been saved', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderInBrowser('/parent/reset', fake)
    fireEvent.change(await openRecovery(fake), {
      target: { value: 'a-much-longer-password' },
    })
    fireEvent.click(screen.getByTestId('reset-submit'))
    await screen.findByTestId('reset-done')
    navigate('/parent')
    await screen.findByTestId('parent-area')
    act(() => window.history.back())
    await expectNoResetForm()
  })

  it('removes the form when the session is signed out', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    await openRecovery(fake)
    fake.__setSession(null)
    act(() => fake.__emit('SIGNED_OUT', null))
    await expectNoResetForm()
  })

  it('does not restore the form on browser Back after signing out', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderInBrowser('/parent/reset', fake)
    await openRecovery(fake)
    navigate('/parent') // abandoned without saving
    fireEvent.click(await screen.findByTestId('sign-out'))
    await screen.findByTestId('sign-in')
    act(() => window.history.back())
    await expectNoResetForm()
    expect(window.location.pathname).toBe('/parent/reset')
  })

  it('does not revive the recovery state when the same person signs in again', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderInBrowser('/parent/reset', fake)
    await openRecovery(fake)
    navigate('/parent')
    fireEvent.click(await screen.findByTestId('sign-out'))
    fireEvent.change(await screen.findByTestId('email-input'), {
      target: { value: PARENT.email },
    })
    fireEvent.change(screen.getByTestId('password-input'), {
      target: { value: 'correct-horse-1' },
    })
    fireEvent.click(screen.getByTestId('auth-submit'))
    await screen.findByTestId('parent-area')
    act(() => window.history.back())
    await expectNoResetForm()
  })

  it('drops the recovery state when another account takes over the session', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    await openRecovery(fake)
    const other = recoverySession({ id: 'parent-2', email: 'two@example.com' })
    fake.__setSession(other)
    act(() => fake.__emit('SIGNED_IN', other))
    await expectNoResetForm()
  })

  it('keeps the form through a token refresh of the same recovery session', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    await openRecovery(fake)
    act(() => fake.__emit('TOKEN_REFRESHED', recoverySession()))
    act(() => fake.__emit('SIGNED_IN', recoverySession()))
    expect(screen.getByTestId('new-password-input')).toBeInTheDocument()
  })

  it('drops the recovery state when the page returns from the back/forward cache', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    await openRecovery(fake)
    const restored = new Event('pageshow')
    Object.defineProperty(restored, 'persisted', { value: true })
    act(() => {
      window.dispatchEvent(restored)
    })
    await expectNoResetForm()
  })

  it('refuses to save if the stored session no longer belongs to the recovery user', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    const input = await openRecovery(fake)
    fake.__setSession(null) // signed out elsewhere, event not yet delivered
    fireEvent.change(input, { target: { value: 'a-much-longer-password' } })
    fireEvent.click(screen.getByTestId('reset-submit'))
    await expectNoResetForm()
    expect(fake.auth.updateUser).not.toHaveBeenCalled()
  })
})
