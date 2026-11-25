import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Toast from './Toast'
import { uiConfig } from '../config/ui.config'

vi.mock('../config/ui.config', () => ({
  uiConfig: {
    noteDurationMs: 1200,
    throttleWindowMs: 400,
    minHitChildPx: 56,
    minHitParentPx: 44,
  },
  applyUiConfigCssVars: () => {},
}))

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('announces politely with role=status', () => {
    render(<Toast message="Hello" onDismiss={() => {}} />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Hello')
  })

  it('auto-dismisses using uiConfig.noteDurationMs — config drives behaviour', () => {
    const onDismiss = vi.fn()
    render(<Toast message="Note" onDismiss={onDismiss} />)
    expect(uiConfig.noteDurationMs).toBe(1200)
    act(() => {
      vi.advanceTimersByTime(uiConfig.noteDurationMs - 1)
    })
    expect(onDismiss).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('an explicit durationMs overrides the configured default', () => {
    const onDismiss = vi.fn()
    render(<Toast message="Note" durationMs={500} onDismiss={onDismiss} />)
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('clears the timer when unmounted', () => {
    const onDismiss = vi.fn()
    const { unmount } = render(<Toast message="Note" onDismiss={onDismiss} />)
    unmount()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('renders an anchored bubble when anchor is set, bottom strip otherwise', () => {
    const { rerender } = render(
      <Toast message="Near" anchor="tree" onDismiss={() => {}} />,
    )
    const bubble = screen.getByRole('status')
    expect(bubble).toHaveAttribute('data-anchor', 'tree')
    expect(bubble.className).toContain('rounded-[var(--radius-organic)]')
    rerender(<Toast message="Strip" onDismiss={() => {}} />)
    const strip = screen.getByRole('status')
    expect(strip.hasAttribute('data-anchor')).toBe(false)
    expect(strip.className).toContain('bg-[var(--color-slate)]')
  })
})
