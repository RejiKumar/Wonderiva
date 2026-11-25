import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TextField from './TextField'

describe('TextField', () => {
  it('associates a visible label with the input', () => {
    render(<TextField label="Nickname" />)
    const input = screen.getByLabelText('Nickname')
    expect(input.tagName).toBe('INPUT')
  })

  it('uses the parent minimum hit area from config', () => {
    render(<TextField label="Email" />)
    expect(screen.getByLabelText('Email').className).toContain(
      'var(--hit-min-parent)',
    )
  })

  it('renders no error slot by default', () => {
    render(<TextField label="Email" />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('wires the error slot: alert, testid, aria-invalid and description', () => {
    render(
      <TextField label="Email" error="Required" errorTestId="auth-error" />,
    )
    const input = screen.getByLabelText('Email')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Required')
    expect(alert).toHaveAttribute('data-testid', 'auth-error')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
  })

  it('forwards value, onChange, type and native props', () => {
    const onChange = vi.fn()
    render(
      <TextField
        label="Email"
        type="email"
        required
        autoComplete="email"
        data-testid="email-input"
        value="a@b.c"
        onChange={onChange}
      />,
    )
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('type', 'email')
    expect(input).toHaveAttribute('required')
    expect(input).toHaveAttribute('autocomplete', 'email')
    expect(input).toHaveAttribute('data-testid', 'email-input')
    expect(input).toHaveValue('a@b.c')
    fireEvent.change(input, { target: { value: 'x' } })
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
