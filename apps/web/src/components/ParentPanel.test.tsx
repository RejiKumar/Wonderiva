import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ParentPanel from './ParentPanel'

describe('ParentPanel', () => {
  it('renders the title as a level-2 heading', () => {
    render(<ParentPanel title="Child profiles">rows</ParentPanel>)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Child profiles' }),
    ).toBeTruthy()
  })

  it('uses the paper surface, hairline border and at most shadow-2', () => {
    render(<ParentPanel title="Language">x</ParentPanel>)
    const section = screen.getByRole('heading').closest('section')!
    expect(section.className).toContain('var(--color-paper)')
    expect(section.className).toContain('var(--color-hairline)')
    expect(section.className).toContain('var(--shadow-2)')
    expect(section.className).not.toContain('--shadow-1')
  })

  it('renders its children', () => {
    render(
      <ParentPanel title="Danger zone">
        <button type="button">Delete</button>
      </ParentPanel>,
    )
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
  })
})
