import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Button from './Button'

describe('Button', () => {
  it('renders a real button with a default parent variant and size', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveAttribute('data-variant', 'parent')
    expect(button).toHaveAttribute('data-size', 'parent')
  })

  it('exposes variant and size hooks and only token-based styling', () => {
    render(
      <Button variant="child" size="child">
        Play
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Play' })
    expect(button).toHaveAttribute('data-variant', 'child')
    expect(button).toHaveAttribute('data-size', 'child')
    expect(button.className).toContain('var(--color-soil)')
    expect(button.className).toContain('var(--hit-min-child)')
    expect(button.className).not.toMatch(/\b\d+px\b/)
    expect(button.className).not.toMatch(/#[0-9a-fA-F]{3,8}/)
  })

  it('uses the danger fill for the danger variant', () => {
    render(<Button variant="danger">Delete</Button>)
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain(
      'var(--color-danger)',
    )
  })

  it('calls onClick when pressed', () => {
    const onPress = vi.fn()
    render(<Button onClick={onPress}>Go</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('does not fire while disabled', () => {
    const onPress = vi.fn()
    render(
      <Button onClick={onPress} disabled>
        Go
      </Button>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onPress).not.toHaveBeenCalled()
  })

  it('forwards data-testid and other native props', () => {
    render(
      <Button data-testid="sign-out" aria-label="Sign out">
        Out
      </Button>,
    )
    expect(screen.getByTestId('sign-out')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
  })

  it('honours an explicit type for form usage', () => {
    render(<Button type="submit">Send</Button>)
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute(
      'type',
      'submit',
    )
  })
})
