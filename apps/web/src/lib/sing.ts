import type { Melody } from './melody'

/** One line of a song: where in the tune it starts and how it should sound to fit its part of the tune. */
export interface SungLine {
  text: string
  /** index of the first note of the line */
  from: number
  seconds: number
  /** speech pitch, higher where the tune is higher */
  pitch: number
  /** speech rate that fits the line into its part of the tune */
  rate: number
}

/** A voice starts a little after its note and needs a little over its time: a line aims at this share of its notes. */
const FIT = 0.85

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n))

/** Characters of a language that are spoken in a second at the normal rate. */
const perSecond = (tag: string) => (/^(ja|zh)/i.test(tag) ? 5 : 13)

/**
 * Shares the notes of a tune between the lines of a song, and sets the pitch of each line from its notes and the
 * rate from how long its notes last, so that the words are spoken in time with the tune.
 */
export function planSinging(
  melody: Melody,
  lines: readonly string[],
  tag: string,
): SungLine[] {
  const notes = melody.notes
  if (!lines.length || !notes.length) return []
  const beat = 60 / melody.tempo
  return lines.map((text, k) => {
    const from = Math.min(
      notes.length - 1,
      Math.round((k * notes.length) / lines.length),
    )
    const to = Math.max(
      from + 1,
      Math.round(((k + 1) * notes.length) / lines.length),
    )
    const part = notes.slice(from, to)
    if (!part.length) part.push(notes[notes.length - 1]!)
    const seconds = part.reduce((sum, [, beats]) => sum + beats * beat, 0)
    const middle = part.reduce((sum, [midi]) => sum + midi, 0) / part.length
    return {
      text,
      from,
      seconds,
      pitch: clamp(1 + (middle - 67) / 20, 0.8, 1.7),
      rate: clamp(
        text.length / (perSecond(tag) * Math.max(seconds, 0.5) * FIT),
        0.6,
        1.6,
      ),
    }
  })
}

/** The line that is being sung while a note plays. */
export function lineAt(plan: readonly SungLine[], note: number): number {
  let line = 0
  plan.forEach((l, k) => {
    if (l.from <= note) line = k
  })
  return line
}
