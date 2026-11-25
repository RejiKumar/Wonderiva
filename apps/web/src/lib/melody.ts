/** Tiny WebAudio synth that plays a song's melody from data (no audio files shipped; MOD-MUSIC). */

export interface Melody {
  tempo: number
  notes: [number, number][] // [midi, beats]
}

type AudioCtor = typeof AudioContext
const audioCtor = (): AudioCtor | undefined =>
  typeof window === 'undefined'
    ? undefined
    : (window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioCtor })
        .webkitAudioContext)

/** True when the browser can synthesize audio (older Safari exposes only the prefixed constructor). */
export const canSynth = (): boolean => audioCtor() !== undefined

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

export interface MelodyHandle {
  stop: () => void
  /** resolves when playback finished or was stopped */
  done: Promise<void>
}

export function playMelody(
  melody: Melody,
  onNote?: (index: number) => void,
  volume = 0.18,
): MelodyHandle {
  if (!canSynth()) return { stop: () => undefined, done: Promise.resolve() }
  const ctx = new (audioCtor() as AudioCtor)()
  const beat = 60 / melody.tempo
  let t = ctx.currentTime + 0.05
  const timers: number[] = []
  melody.notes.forEach(([midi, beats], i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = midiToHz(midi)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + beats * beat * 0.95)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + beats * beat)
    timers.push(
      window.setTimeout(
        () => onNote?.(i),
        Math.max(0, (t - ctx.currentTime) * 1000),
      ),
    )
    t += beats * beat
  })
  let resolve!: () => void
  const done = new Promise<void>((r) => (resolve = r))
  const end = window.setTimeout(
    () => {
      void ctx.close()
      resolve()
    },
    (t - ctx.currentTime) * 1000 + 100,
  )
  return {
    done,
    stop: () => {
      timers.forEach(clearTimeout)
      clearTimeout(end)
      void ctx.close().catch(() => undefined)
      resolve()
    },
  }
}
