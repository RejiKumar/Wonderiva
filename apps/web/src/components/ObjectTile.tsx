import { useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toI18nKey } from '../i18n/translateKey'
import { useReducedMotion } from '../lib/useReducedMotion'

export interface ObjectTileProps {
  id: string
  /** Full locale key, e.g. "scene.tree.label" (namespace prefix before the dot). */
  labelKey: string
  /** Animation name from the manifest; data-driven, applied once per activation. */
  animation: string
  /** Position/size in scene viewBox units (% of the scene container). */
  position: { x: number; y: number }
  size: { w: number; h: number }
  art?: ReactNode
  onActivate?: () => void
}

export default function ObjectTile({
  id,
  labelKey,
  animation,
  position,
  size,
  art,
  onActivate,
}: ObjectTileProps) {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [playing, setPlaying] = useState<string | null>(null)

  const name = t(toI18nKey(labelKey))

  function activate() {
    if (!reduceMotion && !playing) setPlaying(animation)
    onActivate?.()
  }

  const style: CSSProperties = {
    left: `${position.x}%`,
    top: `${position.y}%`,
    width: `${size.w}%`,
    height: `${size.h}%`,
  }

  return (
    <button
      type="button"
      data-object={id}
      aria-label={name}
      onClick={activate}
      style={style}
      className="absolute flex min-h-[var(--hit-min-child)] min-w-[var(--hit-min-child)] items-center justify-center bg-transparent p-0"
    >
      <span
        aria-hidden="true"
        onAnimationEnd={() => setPlaying(null)}
        className={playing ? `object-art object-art--${playing}` : 'object-art'}
      >
        {art}
      </span>
    </button>
  )
}
