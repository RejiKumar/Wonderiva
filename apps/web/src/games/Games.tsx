import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  closeMismatch,
  flipCard,
  isMemoryWon,
  newCountingRound,
  newMemory,
  newSequence,
  pressSequence,
  type CountingRound,
  type MemoryState,
  type SequenceState,
} from './logic'

export interface GameProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: Record<string, any>
  onComplete: (result: { best?: number }) => void
}

const MISMATCH_MS = 900

export function MemoryGame({ config, onComplete }: GameProps) {
  const { t } = useTranslation()
  const pairs: string[] = config.pairs ?? ['🍎', '🍌']
  const [s, setS] = useState<MemoryState>(() => newMemory(pairs))
  const won = isMemoryWon(s)
  const reported = useRef(false)

  useEffect(() => {
    if (s.open.length !== 2) return
    const id = window.setTimeout(
      () => setS((x) => closeMismatch(x)),
      MISMATCH_MS,
    )
    return () => clearTimeout(id)
  }, [s.open])

  useEffect(() => {
    if (won && !reported.current) {
      reported.current = true
      onComplete({ best: s.moves })
    }
  }, [won, s.moves, onComplete])

  function restart() {
    reported.current = false
    setS(newMemory(pairs))
  }
  return (
    <div data-testid="game-memory">
      <p role="status" aria-live="polite">
        {won ? t('game.won') : t('game.moves', { count: s.moves })}
      </p>
      <div
        className="wv-memory"
        style={{
          gridTemplateColumns: `repeat(${pairs.length > 4 ? 4 : 2 + (pairs.length > 2 ? 2 : 0)}, minmax(0,1fr))`,
        }}
      >
        {s.cards.map((c, i) => {
          const isOpen = s.open.includes(i) || s.matched.has(i)
          return (
            <button
              key={i}
              className="wv-memory__card"
              data-open={isOpen}
              data-matched={s.matched.has(i)}
              data-testid="memory-card"
              aria-label={
                isOpen
                  ? `${t('game.card')} ${i + 1}: ${c}${s.matched.has(i) ? ` (${t('game.matched')})` : ''}`
                  : `${t('game.card')} ${i + 1}, ${t('game.faceDown')}`
              }
              onClick={() => setS((x) => flipCard(x, i))}
            >
              {isOpen ? c : '❔'}
            </button>
          )
        })}
      </div>
      {won ? (
        <p className="wv-controls">
          <button className="wv-btn" onClick={restart}>
            {t('game.playAgain')}
          </button>
        </p>
      ) : null}
    </div>
  )
}

const PAD_LABEL_MS = 600

export function SequenceGame({ config, onComplete }: GameProps) {
  const { t } = useTranslation()
  const buttons: string[] = config.buttons ?? ['🔴', '🟡', '🟢', '🔵']
  const target: number = config.target ?? 5
  // begins when the game is opened: the page's own "Start" has already been pressed (no second one)
  const [s, setS] = useState<SequenceState | null>(() =>
    newSequence(buttons.length, target),
  )
  const [lit, setLit] = useState<number | null>(null)
  const done = useRef(false)

  // play back the sequence whenever a new "watching" round begins
  useEffect(() => {
    if (!s || s.status !== 'watching') return
    let cancelled = false
    const timers: number[] = []
    s.sequence.forEach((b, i) => {
      timers.push(
        window.setTimeout(
          () => !cancelled && setLit(b),
          500 + i * PAD_LABEL_MS * 1.5,
        ),
      )
      timers.push(
        window.setTimeout(
          () => !cancelled && setLit(null),
          500 + i * PAD_LABEL_MS * 1.5 + PAD_LABEL_MS,
        ),
      )
    })
    timers.push(
      window.setTimeout(
        () =>
          !cancelled &&
          setS((x) =>
            x && x.status === 'watching' ? { ...x, status: 'input' } : x,
          ),
        500 + s.sequence.length * PAD_LABEL_MS * 1.5,
      ),
    )
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [s])

  useEffect(() => {
    if (s?.status === 'won' && !done.current) {
      done.current = true
      onComplete({ best: s.sequence.length })
    }
  }, [s, onComplete])

  const start = () => {
    done.current = false
    setS(newSequence(buttons.length, target))
  }
  return (
    <div data-testid="game-sequence">
      {s ? (
        <>
          <p role="status" aria-live="polite">
            {s.status === 'watching'
              ? t('game.watch')
              : s.status === 'input'
                ? t('game.yourTurn')
                : s.status === 'won'
                  ? t('game.won')
                  : t('game.tryAgain')}
            {' · '}
            {t('game.round', { n: s.sequence.length, total: s.target })}
          </p>
          <div className="wv-pads">
            {buttons.map((b, i) => (
              <button
                key={i}
                className="wv-pad"
                data-testid="seq-pad"
                data-lit={lit === i}
                disabled={s.status !== 'input'}
                aria-label={`${b} ${i + 1}`}
                onClick={() => setS((x) => (x ? pressSequence(x, i) : x))}
              >
                {b}
              </button>
            ))}
          </div>
          {s.status === 'won' || s.status === 'failed' ? (
            <p className="wv-controls">
              <button className="wv-btn" onClick={start}>
                {t('game.playAgain')}
              </button>
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export function CountingGame({ config, onComplete }: GameProps) {
  const { t } = useTranslation()
  const rounds: number = config.rounds ?? 5
  const max: number = config.max ?? 9
  const icon: string = config.icon ?? '⭐'
  const [n, setN] = useState(1)
  const [round, setRound] = useState<CountingRound>(() => newCountingRound(max))
  const [feedback, setFeedback] = useState<'ok' | 'no' | null>(null)
  const [score, setScore] = useState(0)
  const finished = n > rounds

  const answer = useCallback(
    (v: number) => {
      // the next round is already on its way: a second tap must not count, nor skip a round
      if (feedback === 'ok') return
      if (v === round.answer) {
        setFeedback('ok')
        setScore((x) => x + 1)
        window.setTimeout(() => {
          setFeedback(null)
          if (n >= rounds) onComplete({ best: undefined })
          setN((x) => x + 1)
          setRound(newCountingRound(max))
        }, 700)
      } else setFeedback('no')
    },
    [feedback, round, n, rounds, max, onComplete],
  )
  function restart() {
    setN(1)
    setScore(0)
    setRound(newCountingRound(max))
  }
  if (finished)
    return (
      <div data-testid="game-counting">
        <p role="status">
          {t('game.won')} ({score}/{rounds})
        </p>
        <p className="wv-controls">
          <button className="wv-btn" onClick={restart}>
            {t('game.playAgain')}
          </button>
        </p>
      </div>
    )
  return (
    <div data-testid="game-counting">
      <p>{t('game.round', { n, total: rounds })}</p>
      <p
        className="wv-count-icons"
        role="img"
        aria-label={t('game.howMany')}
        data-answer={round.answer}
      >
        {icon.repeat(round.answer)}
      </p>
      <p role="status" aria-live="polite">
        {feedback === 'ok'
          ? t('game.correct')
          : feedback === 'no'
            ? t('game.tryAgain')
            : t('game.howMany')}
      </p>
      <div className="wv-numbers">
        {round.options.map((o) => (
          <button
            key={o}
            className="wv-btn"
            data-testid="count-option"
            onClick={() => answer(o)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}
