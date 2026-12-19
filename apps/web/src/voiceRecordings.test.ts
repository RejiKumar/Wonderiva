import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain script, no declarations
import { items } from '../../../supabase/seed/catalogue.mjs'
import {
  PROVIDERS,
  SONG_CONFIG,
  STORY_PROFILES,
  STORY_PROFILE_BY_CATEGORY,
  songHash,
  songMood,
  storyHash,
  storyProfile,
  // @ts-expect-error plain script, no declarations
} from '../../../scripts/voice-config.mjs'
import type { Narrator, VoiceManifest } from './lib/voiceClips'

/**
 * The recordings of stories and songs (`scripts/gen-voice.mjs`) must hold the words that the catalogue holds now,
 * in a woman's voice and in a man's. When a story or lyric is changed, `node scripts/gen-voice.mjs` records it
 * again; until then, this fails.
 */
const publicDir = resolve(__dirname, '../public')
const manifest = JSON.parse(
  readFileSync(resolve(publicDir, 'voice/manifest.json'), 'utf8'),
) as VoiceManifest
const VOICES: Narrator[] = ['woman', 'man']

interface Item {
  slug: string
  type: string
  tr: Record<
    string,
    {
      pages?: string[]
      lyrics?: string[]
      melody?: { tempo: number; notes: [number, number][] }
    }
  >
}

/** A recording is known by a hash of its voice and words; the voice service that made it is one of the two. */
const isStoryHash = (
  gender: Narrator,
  lang: string,
  text: string,
  hash: string,
) =>
  (PROVIDERS as string[]).some((p) => storyHash(p, gender, lang, text) === hash)
const isSongHash = (
  gender: Narrator,
  lang: string,
  tr: Item['tr'][string],
  hash: string,
) =>
  (PROVIDERS as string[]).some(
    (p) =>
      songHash(p, gender, lang, tr.melody, tr.lyrics, p === 'elevenlabs') ===
      hash,
  )

describe('recordings of stories and songs', () => {
  it('exist for every page of every story, in every language it has, in both voices, and hold its words', () => {
    let pages = 0
    for (const it of items as Item[]) {
      if (it.type !== 'story') continue
      for (const [lang, tr] of Object.entries(it.tr)) {
        for (const gender of VOICES) {
          const clips = manifest.clips[it.slug]?.[lang]?.[gender]?.pages
          expect(clips, `${it.slug} ${lang} ${gender}`).toHaveLength(
            tr.pages!.length,
          )
          tr.pages!.forEach((text, i) => {
            const clip = clips![i]!
            expect(
              isStoryHash(gender, lang, text, clip.hash),
              `${it.slug} ${lang} ${gender} page ${i + 1} holds its words`,
            ).toBe(true)
            expect(existsSync(resolve(publicDir, clip.src))).toBe(true)
            expect(clip.src).toContain(`/${gender}/`)
            expect(clip.seconds).toBeGreaterThan(0.8)
            pages++
          })
        }
      }
    }
    expect(pages).toBeGreaterThan(160)
  })

  it('exist for every song in every language it has, in both voices, with a place for each line', () => {
    let songs = 0
    for (const it of items as Item[]) {
      if (it.type !== 'song') continue
      for (const [lang, tr] of Object.entries(it.tr)) {
        for (const gender of VOICES) {
          const clip = manifest.clips[it.slug]?.[lang]?.[gender]?.song
          expect(clip, `${it.slug} ${lang} ${gender}`).toBeDefined()
          expect(isSongHash(gender, lang, tr, clip!.hash)).toBe(true)
          expect(existsSync(resolve(publicDir, clip!.src))).toBe(true)
          expect(clip!.lines).toHaveLength(tr.lyrics!.length)
          clip!.lines.forEach((l, i) => {
            expect(l.end).toBeGreaterThan(l.start)
            if (i)
              expect(l.start).toBeGreaterThanOrEqual(
                clip!.lines[i - 1]!.end - 0.01,
              )
          })
          songs++
        }
      }
    }
    expect(songs).toBeGreaterThan(14)
  })

  it('are listed only for what the catalogue has', () => {
    for (const [slug, langs] of Object.entries(manifest.clips)) {
      const it = (items as Item[]).find((x) => x.slug === slug)
      expect(it, `${slug} is in the catalogue`).toBeDefined()
      for (const lang of Object.keys(langs))
        expect(it!.tr[lang], `${slug} has ${lang}`).toBeDefined()
    }
  })
})

// Stories (spoken) and songs (sung) have separate configurations, and no speed setting touches either.
describe('separate story and song configurations', () => {
  it('keeps the standard story profile as the recordings were made, with no speed setting', () => {
    expect(STORY_PROFILES.standard).toEqual({
      stability: 0.5,
      similarity_boost: 0.75,
    })
    for (const profile of Object.values(STORY_PROFILES))
      expect(Object.keys(profile as object)).not.toContain('speed')
  })

  it('maps no category yet, so every current recording stays current', () => {
    expect(STORY_PROFILE_BY_CATEGORY).toEqual({})
    expect(storyProfile('bedtime-stories')).toBe('standard')
  })

  it('maps a category only to a profile that exists, and falls back to standard', () => {
    expect(storyProfile('a', { a: 'calm' })).toBe('calm')
    expect(storyProfile('a', { a: 'unheard-of' })).toBe('standard')
    expect(storyProfile('b', { a: 'calm' })).toBe('standard')
  })

  it('does not change the hash for standard, and does for another profile (so only that story is recorded again)', () => {
    const plain = storyHash('elevenlabs', 'woman', 'en', 'Once upon a time')
    expect(
      storyHash('elevenlabs', 'woman', 'en', 'Once upon a time', 'standard'),
    ).toBe(plain)
    expect(
      storyHash('elevenlabs', 'woman', 'en', 'Once upon a time', 'calm'),
    ).not.toBe(plain)
    expect(
      storyHash('elevenlabs', 'woman', 'en', 'Once upon a time', 'calm'),
    ).not.toBe(
      storyHash('elevenlabs', 'woman', 'en', 'Once upon a time', 'lively'),
    )
    // the free voices have no profiles
    expect(storyHash('edge', 'woman', 'en', 'x', 'calm')).toBe(
      storyHash('edge', 'woman', 'en', 'x'),
    )
  })

  it('does not let a story profile change a song, or the reverse', () => {
    const sung = songHash('elevenlabs', 'woman', 'en', null, ['la'], true)
    expect(sung).toBe(songHash('elevenlabs', 'woman', 'en', null, ['la'], true))
    expect(JSON.stringify(SONG_CONFIG)).not.toMatch(
      /stability|similarity|speed/,
    )
  })

  it('gives each kind of song its own mood', () => {
    expect(songMood('lullabies')).toContain('slow')
    expect(songMood('folk-songs')).toContain('folk song')
    expect(songMood('rhymes')).toContain('playful nursery rhyme')
    expect(SONG_CONFIG.model).toBe('music_v1')
  })
})
