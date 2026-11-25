import { useState, type ReactNode } from 'react'
import { useReducedMotion } from '../lib/useReducedMotion'
import './scene.css'
import { getTimeBucket, type TimeBucket } from './timeOfDay'

export interface VillageSceneProps {
  /** Override the device clock (tests, previews). */
  timeBucket?: TimeBucket
  children?: ReactNode
}

const RAIN_DROPS = [6, 14, 22, 31, 39, 47, 55, 63, 71, 79, 87, 94]

/** Layered village background per D4: sky → hills → ground → rain, plus a
 *  slot for object tiles. `data-time` drives the scene palette vars. */
export default function VillageScene({
  timeBucket,
  children,
}: VillageSceneProps) {
  const [clockBucket] = useState<TimeBucket>(() => getTimeBucket(new Date()))
  const reduceMotion = useReducedMotion()
  const [rainGone, setRainGone] = useState(false)
  const bucket = timeBucket ?? clockBucket
  const showRain = !rainGone && !reduceMotion

  return (
    <div
      data-time={bucket}
      data-scene="village"
      className="relative h-full w-full overflow-hidden"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 60"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <rect
          data-layer="sky"
          x="0"
          y="0"
          width="100"
          height="60"
          fill="var(--scene-sky)"
        />
        <path
          data-layer="hills-far"
          d="M0 34 Q14 24 28 32 Q42 40 56 31 Q72 21 86 30 Q94 35 100 31 L100 60 L0 60 Z"
          fill="var(--scene-light)"
          opacity="0.55"
        />
        <path
          data-layer="hills-near"
          d="M0 40 Q18 32 34 39 Q50 46 66 38 Q84 30 100 39 L100 60 L0 60 Z"
          fill="var(--scene-light)"
          opacity="0.85"
        />
        <rect
          data-layer="ground"
          x="0"
          y="45"
          width="100"
          height="15"
          fill="var(--scene-ground)"
        />
        {showRain ? (
          <g
            data-rain="true"
            className="scene-rain"
            onAnimationEnd={() => setRainGone(true)}
          >
            {RAIN_DROPS.map((x, i) => (
              <rect
                key={x}
                data-drop={i}
                x={x}
                y={i % 2 === 0 ? 2 : -3}
                width={0.6}
                height={7}
                fill="var(--color-paper)"
                opacity={0.75}
              />
            ))}
          </g>
        ) : null}
      </svg>
      {children}
    </div>
  )
}
