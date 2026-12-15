import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AsyncState } from '../state/useAsync'
import { AsyncBoundary } from './Status'

const state = (data: string[] | null): AsyncState<string[]> => ({
  data,
  error: false,
  loading: false,
  refreshing: false,
  reload: () => {},
})

describe('AsyncBoundary empty state', () => {
  it('puts a block given as `empty` in a div, never inside a paragraph', () => {
    const { container } = render(
      <AsyncBoundary
        state={state([])}
        empty={
          <section>
            <h1>Gone</h1>
            <p>No such page.</p>
          </section>
        }
      >
        {() => null}
      </AsyncBoundary>,
    )
    expect(screen.getByTestId('empty').tagName).toBe('DIV')
    // a heading, paragraph or block inside a paragraph is invalid HTML and React reports it as a hydration error
    expect(container.querySelector('p h1, p p, p section, p div')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Gone' })).toBeInTheDocument()
  })

  it('keeps the plain sentence in a paragraph when no block is given', () => {
    render(<AsyncBoundary state={state([])}>{() => null}</AsyncBoundary>)
    expect(screen.getByTestId('empty').tagName).toBe('P')
  })
})
