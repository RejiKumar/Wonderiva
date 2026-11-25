/** Pure game logic (MOD-GAME) — separated from React so it is unit-testable. */

export type Rng = () => number

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/* ───────── memory match ───────── */
export interface MemoryState {
  cards: string[]
  open: number[] // currently face-up, unmatched (max 2)
  matched: Set<number>
  moves: number
}

export function newMemory(
  pairs: string[],
  rng: Rng = Math.random,
): MemoryState {
  return {
    cards: shuffle([...pairs, ...pairs], rng),
    open: [],
    matched: new Set(),
    moves: 0,
  }
}

/** Flip a card. Returns the same state if the move is illegal (already open/matched or two already open). */
export function flipCard(s: MemoryState, index: number): MemoryState {
  if (index < 0 || index >= s.cards.length) return s
  if (s.matched.has(index) || s.open.includes(index) || s.open.length >= 2)
    return s
  const open = [...s.open, index]
  if (open.length < 2) return { ...s, open }
  const [a, b] = open as [number, number]
  const moves = s.moves + 1
  if (s.cards[a] === s.cards[b])
    return { ...s, open: [], matched: new Set([...s.matched, a, b]), moves }
  return { ...s, open, moves }
}

/** After a mismatch is shown, turn both cards face-down. */
export const closeMismatch = (s: MemoryState): MemoryState =>
  s.open.length === 2 ? { ...s, open: [] } : s
export const isMemoryWon = (s: MemoryState): boolean =>
  s.matched.size === s.cards.length && s.cards.length > 0

/* ───────── colour sequence ───────── */
export interface SequenceState {
  sequence: number[]
  input: number[]
  buttons: number
  target: number
  status: 'watching' | 'input' | 'won' | 'failed'
}

export function newSequence(
  buttons: number,
  target: number,
  rng: Rng = Math.random,
): SequenceState {
  return {
    sequence: [Math.floor(rng() * buttons)],
    input: [],
    buttons,
    target,
    status: 'watching',
  }
}

export function pressSequence(
  s: SequenceState,
  button: number,
  rng: Rng = Math.random,
): SequenceState {
  if (s.status !== 'input') return s
  const input = [...s.input, button]
  if (input[input.length - 1] !== s.sequence[input.length - 1])
    return { ...s, input: [], status: 'failed' }
  if (input.length < s.sequence.length) return { ...s, input }
  if (s.sequence.length >= s.target) return { ...s, input, status: 'won' }
  return {
    ...s,
    sequence: [...s.sequence, Math.floor(rng() * s.buttons)],
    input: [],
    status: 'watching',
  }
}

/* ───────── counting ───────── */
export interface CountingRound {
  answer: number
  options: number[]
}

export function newCountingRound(
  max: number,
  rng: Rng = Math.random,
): CountingRound {
  const answer = 1 + Math.floor(rng() * max)
  // Distractors: prefer numbers close to the answer, then any other number in range. Always terminates.
  const others = Array.from({ length: max }, (_, i) => i + 1).filter(
    (n) => n !== answer,
  )
  const near = shuffle(
    others.filter((n) => Math.abs(n - answer) <= 3),
    rng,
  )
  const far = shuffle(
    others.filter((n) => Math.abs(n - answer) > 3),
    rng,
  )
  const wrong = [...near, ...far].slice(0, Math.min(3, others.length))
  return { answer, options: shuffle([answer, ...wrong], rng) }
}
