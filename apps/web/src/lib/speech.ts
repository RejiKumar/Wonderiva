/** The browser's own voices: which one reads a language, and whether there is one. */
import { useEffect, useState } from 'react'

export const canSpeak = (): boolean =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof SpeechSynthesisUtterance !== 'undefined'

const normal = (tag: string) => tag.toLowerCase().replace('_', '-')

/** The voice for a language tag such as "ta-IN": the same region first, then any voice for the language. */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  tag: string,
): SpeechSynthesisVoice | null {
  const want = normal(tag)
  const base = want.split('-')[0]
  return (
    voices.find((v) => normal(v.lang) === want) ??
    voices.find((v) => normal(v.lang).split('-')[0] === base) ??
    null
  )
}

export const currentVoice = (tag: string): SpeechSynthesisVoice | null =>
  canSpeak() ? pickVoice(window.speechSynthesis.getVoices(), tag) : null

/** `none`: no speech at all; `checking`: the voices are still being listed; `missing`: none reads this language. */
export type VoiceStatus = 'none' | 'checking' | 'ready' | 'missing'

/** Whether this device has a voice for a language. Browsers list their voices a moment after the page loads. */
export function useVoice(tag: string): VoiceStatus {
  const [, refresh] = useState(0)
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!canSpeak()) return
    const synth = window.speechSynthesis
    const onChange = () => {
      setSettled(true)
      refresh((n) => n + 1)
    }
    synth.addEventListener?.('voiceschanged', onChange)
    const timer = window.setTimeout(onChange, 1500)
    return () => {
      synth.removeEventListener?.('voiceschanged', onChange)
      clearTimeout(timer)
    }
  }, [])
  if (!canSpeak()) return 'none'
  if (currentVoice(tag)) return 'ready'
  return settled ? 'missing' : 'checking'
}

export interface SayOptions {
  rate?: number
  pitch?: number
  onend?: () => void
  onerror?: () => void
}

/** Speaks a text in a language, with the voice for it if there is one. Returns the utterance. */
export function say(
  text: string,
  tag: string,
  { rate = 1, pitch = 1, onend, onerror }: SayOptions = {},
): SpeechSynthesisUtterance {
  const u = new SpeechSynthesisUtterance(text)
  u.lang = tag
  const voice = currentVoice(tag)
  if (voice) u.voice = voice
  u.rate = rate
  u.pitch = pitch
  if (onend) u.onend = onend
  if (onerror) u.onerror = onerror
  window.speechSynthesis.speak(u)
  return u
}

export const stopSpeaking = () => {
  if (canSpeak()) window.speechSynthesis.cancel()
}
