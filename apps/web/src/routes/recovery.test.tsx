import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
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
  it('reports an invalid or expired link when there is no recovery session', async () => {
    renderAt('/parent/reset', fakeClient({ sessionUser: null }))
    expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument()
    expect(screen.queryByTestId('new-password-input')).not.toBeInTheDocument()
  })

  it('lets a recovery session set a new password', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent/reset', fake)
    await screen.findByTestId('reset-invalid')
    act(() =>
      fake.__emit('PASSWORD_RECOVERY', {
        user: { id: 'parent-1', email: 'parent@example.com' },
      }),
    )
    const input = await screen.findByTestId('new-password-input')
    fireEvent.change(input, { target: { value: 'short' } })
    fireEvent.click(screen.getByTestId('reset-submit'))
    expect(await screen.findByTestId('reset-error')).toHaveTextContent(
      /at least 8/i,
    )
    expect(fake.auth.updateUser).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'a-much-longer-password' } })
    fireEvent.click(screen.getByTestId('reset-submit'))
    expect(await screen.findByTestId('reset-done')).toBeInTheDocument()
    expect(fake.auth.updateUser).toHaveBeenCalledWith({
      password: 'a-much-longer-password',
    })
  })
})
