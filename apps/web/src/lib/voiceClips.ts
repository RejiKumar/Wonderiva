/**
 * Recordings of the stories and songs, made with neural voices (`scripts/gen-voice.mjs`) and shipped as plain files.
 * `voice/manifest.json` says which exist. Where a story or song has no recording for a language, the app falls back
 * to the browser's own voice and tune.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { MelodyHandle } from './melody'

export interface PageClip {
  src: string
  hash: string
  seconds: number
}
export interface SongClip extends PageClip {
  /** where each line of the lyrics is sung, in seconds from the start */
  lines: { start: number; end: number }[]
}
export interface Clips {
  pages?: PageClip[]
  song?: SongClip
}
/** Whose voice is heard: the recordings are made in a woman's and a man's. */
export type Narrator = 'woman' | 'man'
export const NARRATORS: readonly Narrator[] = ['woman', 'man']

export interface VoiceManifest {
  clips: Record<string, Record<string, Partial<Record<Narrator, Clips>>>>
}

export const clipUrl = (src: string) => `${import.meta.env.BASE_URL}${src}`

let loading: Promise<VoiceManifest | null> | null = null

/** The list of recordings, fetched once. `null` where there is none (an old build, or no network). */
export function loadVoiceManifest(): Promise<VoiceManifest | null> {
  loading ??= (async () => {
    try {
      const r = await fetch(clipUrl('voice/manifest.json'))
      if (!r.ok) return null
      const m = (await r.json()) as VoiceManifest
      return m && typeof m.clips === 'object' ? m : null
    } catch {
      return null
    }
  })()
  return loading
}

/** Starts again the next time it is asked, as after a failed fetch. */
export const forgetVoiceManifest = () => {
  loading = null
}

// ───── the voice that is chosen, kept on the device only ─────

const KEY = 'wonder.narrator'
const listeners = new Set<() => void>()

export function getNarrator(): Narrator {
  try {
    return localStorage.getItem(KEY) === 'man' ? 'man' : 'woman'
  } catch {
    return 'woman'
  }
}

export function setNarrator(n: Narrator) {
  try {
    localStorage.setItem(KEY, n)
  } catch {
    // no storage (private browsing): the choice holds until the page is left
    memory = n
  }
  listeners.forEach((l) => l())
}
let memory: Narrator | null = null

const current = (): Narrator => memory ?? getNarrator()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** The recordings to use for a story or song in a language: the chosen voice, or the other where it has none. */
export function pickClips(
  manifest: VoiceManifest | null | undefined,
  slug: string,
  language: string,
  narrator: Narrator = current(),
): { clips: Clips | undefined; voice: Narrator | null; voices: Narrator[] } {
  const by = manifest?.clips[slug]?.[language]
  const voices = NARRATORS.filter((n) => by?.[n])
  const voice = by?.[narrator] ? narrator : (voices[0] ?? null)
  return { clips: voice ? by?.[voice] : undefined, voice, voices }
}

export type ClipsState = Clips & {
  status: 'loading' | 'ready'
  /** the voice that is heard, and the voices that have a recording of this */
  voice: Narrator | null
  voices: Narrator[]
}

/** The recordings of one story or song in one language, in the voice that is chosen. */
export function useClips(slug: string, language: string): ClipsState {
  const narrator = useSyncExternalStore(
    subscribe,
    current,
    (): Narrator => 'woman',
  )
  const [manifest, setManifest] = useState<VoiceManifest | null | undefined>(
    undefined,
  )
  useEffect(() => {
    let current = true
    void loadVoiceManifest().then((m) => current && setManifest(m))
    return () => {
      current = false
    }
  }, [])
  if (manifest === undefined)
    return { status: 'loading', voice: null, voices: [] }
  const { clips, voice, voices } = pickClips(manifest, slug, language, narrator)
  return { status: 'ready', voice, voices, ...clips }
}

/** The line of a song that is being sung at a time in the recording. */
export function lineAtTime(lines: SongClip['lines'], seconds: number): number {
  let line = 0
  lines.forEach((l, k) => {
    if (l.start <= seconds) line = k
  })
  return line
}

/** Plays a recorded song. Resolves when it ends, or is stopped, or cannot be played. */
/**
 * Says that a recording could not be played, if it could not. A browser with no sound device (a test machine, a
 * phone with no output) may report an error from its sound output and go on playing all the same, so an error
 * counts only if, a moment after it, nothing is playing.
 */
export function whenFailed(audio: HTMLAudioElement, onFail: () => void) {
  audio.onerror = () => {
    const at = audio.currentTime
    setTimeout(() => {
      if (audio.ended) return
      if (audio.readyState === 0 || audio.paused || audio.currentTime === at)
        onFail()
    }, 800)
  }
}

export function playSongClip(
  clip: SongClip,
  onLine: (line: number) => void,
): MelodyHandle {
  const audio = new Audio(clipUrl(clip.src))
  let finish!: () => void
  const done = new Promise<void>((r) => (finish = r))
  audio.ontimeupdate = () => onLine(lineAtTime(clip.lines, audio.currentTime))
  audio.onended = finish
  whenFailed(audio, finish)
  audio.play().catch(finish)
  return {
    done,
    stop: () => {
      audio.pause()
      finish()
    },
  }
}
