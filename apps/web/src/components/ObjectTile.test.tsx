import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import ObjectTile from './ObjectTile'

i18n.addResource('en', 'scene', 'tree.label', 'Tamarind tree, stories')

const baseProps = {
  id: 'tree',
  labelKey: 'scene.tree.label',
  animation: 'leaf-fall',
  position: { x: 6, y: 46 },
  size: { w: 28, h: 34 },
}

describe('ObjectTile', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is a real button with an accessible name translated from labelKey', () => {
    render(<ObjectTile {...baseProps} />)
    const button = screen.getByRole('button', {
      name: 'Tamarind tree, stories',
    })
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveAttribute('data-object', 'tree')
  })

  it('exposes the child minimum hit area from config', () => {
    render(<ObjectTile {...baseProps} />)
    const button = screen.getByRole('button')
    expect(button.className).toContain('var(--hit-min-child)')
    expect(button.className).not.toMatch(/\b\d+px\b/)
  })

  it('positions and sizes itself from manifest data, not literals', () => {
    render(<ObjectTile {...baseProps} />)
    const button = screen.getByRole('button')
    expect(button.style.left).toBe('6%')
    expect(button.style.top).toBe('46%')
    expect(button.style.width).toBe('28%')
    expect(button.style.height).toBe('34%')
  })

  it('plays the data-driven animation once per activation and clears it on end', () => {
    render(<ObjectTile {...baseProps} onActivate={() => {}} />)
    const button = screen.getByRole('button')
    const art = button.querySelector('.object-art')!
    expect(art.className).not.toContain('object-art--')
    fireEvent.click(button)
    expect(art.className).toBe('object-art object-art--leaf-fall')
    fireEvent(art, new AnimationEvent('animationend', { bubbles: true }))
    expect(art.className).toBe('object-art')
  })

  it('calls onActivate on click', () => {
    const onActivate = vi.fn()
    render(<ObjectTile {...baseProps} onActivate={onActivate} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onActivate).toHaveBeenCalledTimes(1)
  })

  it('skips the animation under reduced motion but still activates', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    const onActivate = vi.fn()
    render(<ObjectTile {...baseProps} onActivate={onActivate} />)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(onActivate).toHaveBeenCalledTimes(1)
    const art = button.querySelector('.object-art')!
    expect(art.className).toBe('object-art')
  })

  it('hides the art from assistive tech', () => {
    render(<ObjectTile {...baseProps} art={<svg data-testid="art" />} />)
    expect(screen.getByTestId('art').parentElement).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })
})
