import { describe, expect, it } from 'vitest'
import {
  closeMismatch,
  flipCard,
  isMemoryWon,
  newCountingRound,
  newSequence,
  newMemory,
  pressSequence,
  shuffle,
} from './logic'

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]!
}

describe('shuffle', () => {
  it('keeps every element and does not mutate the input', () => {
    const src = [1, 2, 3, 4, 5]
    const out = shuffle(src, seq([0.1, 0.9, 0.5, 0.3]))
    expect([...out].sort()).toEqual(src)
    expect(src).toEqual([1, 2, 3, 4, 5])
  })
})

describe('memory match', () => {
  const deck = () => newMemory(['A', 'B'], () => 0) // deterministic order
  it('creates a deck of pairs', () => {
    expect(deck().cards.filter((c) => c === 'A')).toHaveLength(2)
  })
  it('matches a pair, counts one move, and wins when all matched', () => {
    let s = deck()
    const a = s.cards.indexOf('A'),
      a2 = s.cards.lastIndexOf('A')
    const b = s.cards.indexOf('B'),
      b2 = s.cards.lastIndexOf('B')
    s = flipCard(flipCard(s, a), a2)
    expect(s.matched.size).toBe(2)
    expect(s.moves).toBe(1)
    expect(isMemoryWon(s)).toBe(false)
    s = flipCard(flipCard(s, b), b2)
    expect(isMemoryWon(s)).toBe(true)
  })
  it('keeps a mismatch open until closed, and ignores a third flip', () => {
    let s = deck()
    const a = s.cards.indexOf('A'),
      b = s.cards.indexOf('B'),
      a2 = s.cards.lastIndexOf('A')
    s = flipCard(flipCard(s, a), b)
    expect(s.open).toEqual([a, b])
    expect(flipCard(s, a2)).toBe(s)
    s = closeMismatch(s)
    expect(s.open).toEqual([])
  })
  it('ignores flipping an already open or out-of-range card', () => {
    const s = flipCard(deck(), 0)
    expect(flipCard(s, 0)).toBe(s)
    expect(flipCard(s, 99)).toBe(s)
  })
})

describe('colour sequence', () => {
  it('grows by one each correct round and wins at target', () => {
    let s = newSequence(4, 2, () => 0) // always button 0
    s = { ...s, status: 'input' }
    s = pressSequence(s, 0, () => 0)
    expect(s.sequence).toHaveLength(2)
    expect(s.status).toBe('watching')
    s = { ...s, status: 'input' }
    s = pressSequence(pressSequence(s, 0), 0)
    expect(s.status).toBe('won')
  })
  it('fails on a wrong press and ignores input while watching', () => {
    const s = { ...newSequence(4, 3, () => 0), status: 'input' as const }
    expect(pressSequence(s, 2).status).toBe('failed')
    expect(pressSequence(newSequence(4, 3), 0).status).toBe('watching')
  })
})

describe('counting', () => {
  it('terminates and stays valid at the edges of the range', () => {
    for (const r of [0, 0.999999]) {
      const round = newCountingRound(9, () => r)
      expect(round.options).toContain(round.answer)
      expect(new Set(round.options).size).toBe(round.options.length)
    }
    expect(newCountingRound(2).options.sort()).toEqual([1, 2])
  })
  it('always includes the answer exactly once and stays in range', () => {
    for (let i = 0; i < 50; i++) {
      const r = newCountingRound(9)
      expect(r.options.filter((o) => o === r.answer)).toHaveLength(1)
      expect(new Set(r.options).size).toBe(r.options.length)
      expect(r.options.every((o) => o >= 1 && o <= 9)).toBe(true)
    }
  })
})
