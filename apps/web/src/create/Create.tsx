import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Palette values live in tokens.css; swatches read them at runtime so no colour literals are needed here. */
const SWATCHES = [
  { key: 'red', css: '--wv-coral' },
  { key: 'yellow', css: '--wv-sun' },
  { key: 'green', css: '--wv-aurora' },
  { key: 'blue', css: '--wv-violet' },
  { key: 'purple', css: '--wv-surface-2' },
  { key: 'black', css: '--wv-ink' },
] as const

const cssColour = (v: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(v).trim() ||
  'currentColor'

function Swatches({
  value,
  onChange,
}: {
  value: string
  onChange: (k: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div
      className="wv-swatches"
      role="group"
      aria-label={t('create.pickColour')}
    >
      {SWATCHES.map((s) => (
        <button
          key={s.key}
          type="button"
          className="wv-swatch"
          aria-pressed={value === s.key}
          aria-label={t(`create.${s.key}`)}
          style={{ background: `var(${s.css})` }}
          onClick={() => onChange(s.key)}
        />
      ))}
    </div>
  )
}

/** Drawing board. Pointer events (mouse/touch/pen). Pictures never leave the device (SEC-2). */
export function DrawingBoard() {
  const { t } = useTranslation()
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const history = useRef<ImageData[]>([])
  const [colour, setColour] = useState('blue')
  const [size, setSize] = useState(8)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = cssColour('--wv-text')
    ctx.fillRect(0, 0, c.width, c.height)
  }, [])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    }
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget
    const ctx = c.getContext('2d')
    if (!ctx) return
    history.current.push(ctx.getImageData(0, 0, c.width, c.height))
    if (history.current.length > 20) history.current.shift()
    drawing.current = true
    c.setPointerCapture(e.pointerId)
    const { x, y } = pos(e)
    ctx.strokeStyle = cssColour(SWATCHES.find((s) => s.key === colour)!.css)
    ctx.lineWidth = size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.01, y)
    ctx.stroke()
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const ctx = e.currentTarget.getContext('2d')
    const { x, y } = pos(e)
    ctx?.lineTo(x, y)
    ctx?.stroke()
  }
  const up = () => {
    drawing.current = false
  }
  function undo() {
    const c = ref.current
    const prev = history.current.pop()
    if (c && prev) c.getContext('2d')?.putImageData(prev, 0, 0)
  }
  function clear() {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    history.current.push(ctx.getImageData(0, 0, c.width, c.height))
    ctx.fillStyle = cssColour('--wv-text')
    ctx.fillRect(0, 0, c.width, c.height)
  }
  function download() {
    const c = ref.current
    if (!c) return
    const a = document.createElement('a')
    a.download = 'my-wonderiva-picture.png'
    a.href = c.toDataURL('image/png')
    a.click()
    setSaved(true)
  }
  return (
    <div data-testid="drawing-board">
      <canvas
        ref={ref}
        width={800}
        height={600}
        className="wv-canvas"
        role="img"
        aria-label={t('create.canvas')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="wv-controls" style={{ marginBlock: '0.8rem' }}>
        <Swatches value={colour} onChange={setColour} />
        <label className="wv-field">
          {t('create.brush')}
          <input
            type="range"
            min={2}
            max={40}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          />
        </label>
        <button className="wv-btn wv-btn--ghost wv-btn--small" onClick={undo}>
          {t('create.undo')}
        </button>
        <button className="wv-btn wv-btn--ghost wv-btn--small" onClick={clear}>
          {t('create.clear')}
        </button>
        <button className="wv-btn wv-btn--small" onClick={download}>
          {t('create.download')}
        </button>
      </div>
      <p className="wv-lead" role="status">
        {saved ? t('create.saved') : t('create.onDevice')}
      </p>
    </div>
  )
}

const REGIONS = 12
/** Colouring page: a floral pattern of regions; tap/Enter fills a region with the chosen colour. */
export function ColouringPage() {
  const { t } = useTranslation()
  const [colour, setColour] = useState('yellow')
  const [fills, setFills] = useState<Record<number, string>>({})
  const css = (key: string) =>
    `var(${SWATCHES.find((s) => s.key === key)!.css})`
  const petals = Array.from({ length: REGIONS - 1 }, (_, i) => i)
  return (
    <div data-testid="colouring-page">
      <svg
        className="wv-colour-svg"
        viewBox="-110 -110 220 220"
        role="group"
        aria-label={t('create.colourArea')}
      >
        {petals.map((i) => (
          <ellipse
            key={i}
            data-region={i}
            tabIndex={0}
            role="button"
            aria-label={`${t('create.colourArea')} ${i + 1}`}
            cx="0"
            cy="-55"
            rx="22"
            ry="45"
            transform={`rotate(${(360 / petals.length) * i})`}
            fill={fills[i] ? css(fills[i]!) : 'transparent'}
            onClick={() => setFills((f) => ({ ...f, [i]: colour }))}
            onKeyDown={(e) =>
              (e.key === 'Enter' || e.key === ' ') &&
              (e.preventDefault(), setFills((f) => ({ ...f, [i]: colour })))
            }
          />
        ))}
        <circle
          data-region="centre"
          tabIndex={0}
          role="button"
          aria-label={`${t('create.colourArea')} ${REGIONS}`}
          r="26"
          fill={fills[99] ? css(fills[99]!) : 'transparent'}
          onClick={() => setFills((f) => ({ ...f, 99: colour }))}
          onKeyDown={(e) =>
            (e.key === 'Enter' || e.key === ' ') &&
            (e.preventDefault(), setFills((f) => ({ ...f, 99: colour })))
          }
        />
      </svg>
      <div className="wv-controls">
        <Swatches value={colour} onChange={setColour} />
        <button
          className="wv-btn wv-btn--ghost wv-btn--small"
          onClick={() => setFills({})}
        >
          {t('create.clear')}
        </button>
      </div>
    </div>
  )
}

export function StoryStarter({
  prompts,
}: {
  prompts: { who: string[]; where: string[]; what: string[] }
}) {
  const { t } = useTranslation()
  const [idea, setIdea] = useState<{
    who: string
    where: string
    what: string
  } | null>(null)
  const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)] ?? ''
  return (
    <div data-testid="story-starter">
      <p className="wv-controls">
        <button
          className="wv-btn"
          onClick={() =>
            setIdea({
              who: pick(prompts.who),
              where: pick(prompts.where),
              what: pick(prompts.what),
            })
          }
        >
          {t('create.spin')}
        </button>
      </p>
      {idea ? (
        <dl className="wv-panel" aria-live="polite" data-testid="story-idea">
          <dt>{t('create.who')}</dt>
          <dd>{idea.who}</dd>
          <dt>{t('create.where')}</dt>
          <dd>{idea.where}</dd>
          <dt>{t('create.what')}</dt>
          <dd>{idea.what}</dd>
        </dl>
      ) : null}
    </div>
  )
}
