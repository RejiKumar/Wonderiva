import { describe, expect, it } from 'vitest'
import { lineAt, planSinging } from './sing'

const tune = {
  tempo: 60,
  notes: [
    [60, 1],
    [62, 1],
    [72, 1],
    [74, 1],
  ] as [number, number][],
}

describe('planSinging', () => {
  it('shares the notes between the lines in order', () => {
    const plan = planSinging(tune, ['one', 'two'], 'en-US')
    expect(plan.map((l) => l.from)).toEqual([0, 2])
    expect(plan.map((l) => l.seconds)).toEqual([2, 2])
  })

  it('sings a line higher where its notes are higher', () => {
    const [low, high] = planSinging(tune, ['one', 'two'], 'en-US')
    expect(high!.pitch).toBeGreaterThan(low!.pitch)
  })

  it('keeps pitch and rate where speech can use them', () => {
    const plan = planSinging(
      {
        tempo: 300,
        notes: [
          [20, 0.1],
          [120, 0.1],
        ],
      },
      ['a very very very very long line of words to fit into a moment', 'x'],
      'en-US',
    )
    for (const l of plan) {
      expect(l.pitch).toBeGreaterThanOrEqual(0.8)
      expect(l.pitch).toBeLessThanOrEqual(1.7)
      expect(l.rate).toBeGreaterThanOrEqual(0.6)
      expect(l.rate).toBeLessThanOrEqual(1.6)
    }
  })

  it('gives a line every note when there are more lines than notes', () => {
    const plan = planSinging(
      { tempo: 60, notes: [[60, 1]] },
      ['a', 'b', 'c'],
      'en',
    )
    expect(plan).toHaveLength(3)
    expect(plan.every((l) => l.seconds > 0)).toBe(true)
  })

  it('plans nothing without words or notes', () => {
    expect(planSinging(tune, [], 'en')).toEqual([])
    expect(planSinging({ tempo: 60, notes: [] }, ['a'], 'en')).toEqual([])
  })
})

describe('lineAt', () => {
  it('names the line that a note belongs to', () => {
    const plan = planSinging(tune, ['one', 'two'], 'en')
    expect([0, 1, 2, 3].map((n) => lineAt(plan, n))).toEqual([0, 0, 1, 1])
  })
})
