import { describe, expect, it } from 'vitest'
import { getTimeBucket } from './timeOfDay'

function at(hour: number, minute: number): Date {
  return new Date(2026, 0, 5, hour, minute)
}

describe('getTimeBucket boundaries', () => {
  it.each([
    [4, 59, 'night'],
    [5, 0, 'morning'],
    [10, 59, 'morning'],
    [11, 0, 'day'],
    [16, 59, 'day'],
    [17, 0, 'evening'],
    [19, 59, 'evening'],
    [20, 0, 'night'],
    [23, 59, 'night'],
  ])('%i:%i → %s', (hour, minute, expected) => {
    expect(getTimeBucket(at(hour, minute))).toBe(expected)
  })
})
