import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import type { Localized } from '../content/localize'
import { resetLanguage } from '../test/bundles'
import { item } from '../test/fakeRepo'
import {
  forgetVoiceManifest,
  loadVoiceManifest,
  setNarrator,
} from '../lib/voiceClips'
import { SongView, StoryView } from './views'

/** A voice that says nothing aloud: it keeps what it was asked to say, and ends an utterance when told to. */
interface Said {
  text: string
  lang: string
  rate: number
  pitch: number
  voice: { lang: string } | null
  onend: (() => void) | null
  onerror: (() => void) | null
}
let said: Said[] = []
let voices: { lang: string; name: string }[] = []
let cancelled = 0
const notes: ((i: number) => void)[] = []
const finishes: (() => void)[] = []

vi.mock('../lib/melody', () => ({
  canSynth: () => true,
  playMelody: (_m: unknown, onNote: (i: number) => void) => {
    notes.push(onNote)
    let end!: () => void
    const done = new Promise<void>((r) => (end = r))
    finishes.push(end)
    return { done, stop: end }
  },
}))
vi.mock('../state/DataContext', () => ({
  useData: () => ({ repo: { get: async () => undefined } }),
}))
vi.mock('../state/AppState', () => ({
  useAppState: () => ({
    progress: { playlist: [], games: {}, reading: {} },
    togglePlaylist: () => {},
    setReadingPage: () => {},
  }),
}))

/** Recordings: what each `Audio` was asked to play, and a way to end or stop one. */
let played: {
  src: string
  paused: boolean
  end: () => void
  tick: (seconds: number) => void
  fail: () => void
}[] = []
const voicesOf = (build: (g: string) => object) => ({
  woman: build('woman'),
  man: build('man'),
})
const manifest = (lang: string) => ({
  clips: {
    tale: {
      [lang]: voicesOf((g) => ({
        pages: [0, 1, 2].map((i) => ({
          src: `voice/tale/${lang}/${g}/${i}.mp3`,
          hash: 'x',
          seconds: 3,
        })),
      })),
    },
    tune: {
      [lang]: voicesOf((g) => ({
        song: {
          src: `voice/tune/${lang}/${g}/song.mp3`,
          hash: 'x',
          seconds: 8,
          lines: [
            { start: 0.4, end: 4 },
            { start: 4, end: 8 },
          ],
        },
      })),
    },
  },
})
function recordings(lang: string) {
  forgetVoiceManifest()
  played = []
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify(manifest(lang)), { status: 200 }),
  )
  class Recording {
    src: string
    paused = false
    currentTime = 0
    readyState = 4
    ended = false
    onended: (() => void) | null = null
    onerror: (() => void) | null = null
    ontimeupdate: (() => void) | null = null
    constructor(src: string) {
      this.src = src
      const entry = {
        src,
        paused: false,
        end: () => this.onended?.(),
        fail: () => this.onerror?.(),
        tick: (t: number) => {
          this.currentTime = t
          this.ontimeupdate?.()
        },
      }
      Object.defineProperty(entry, 'paused', { get: () => this.paused })
      played.push(entry)
    }
    play() {
      return Promise.resolve()
    }
    pause() {
      this.paused = true
    }
  }
  vi.stubGlobal('Audio', Recording)
}

beforeEach(async () => {
  forgetVoiceManifest()
  setNarrator('woman')
  await resetLanguage()
  said = []
  cancelled = 0
  notes.length = 0
  finishes.length = 0
  voices = [
    { lang: 'en-US', name: 'English' },
    { lang: 'ta-IN', name: 'Tamil' },
  ]
  class Utterance {
    text: string
    lang = ''
    rate = 1
    pitch = 1
    voice: { lang: string } | null = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(text: string) {
      this.text = text
    }
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', {
    speak: (u: Said) => said.push(u),
    cancel: () => void cancelled++,
    getVoices: () => voices,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  Object.defineProperty(window, 'speechSynthesis', {
    value: globalThis.speechSynthesis,
    configurable: true,
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const story = (language = 'en', pages = ['One.', 'Two.', 'Three.']) =>
  render(
    <StoryView
      item={item({ slug: 'tale', thumbnailUrl: '' })}
      loc={
        {
          language,
          title: 'Tale',
          body: { pages: pages.map((text) => ({ text })) },
        } as unknown as Localized
      }
    />,
  )
const finish = (n: number) => act(() => said[n]!.onend?.())

describe('a story read aloud', () => {
  it('reads every page in order, turning each page when it is read, and ends at the end', async () => {
    story()
    fireEvent.click(await screen.findByTestId('read-aloud'))
    expect(said.map((s) => s.text)).toEqual(['One.'])
    finish(0)
    expect(screen.getByTestId('story-text')).toHaveTextContent('Two.')
    finish(1)
    expect(screen.getByTestId('story-text')).toHaveTextContent('Three.')
    finish(2)
    expect(said.map((s) => s.text)).toEqual(['One.', 'Two.', 'Three.'])
    expect(screen.getByTestId('story-end')).toBeInTheDocument()
    expect(screen.queryByTestId('read-stop')).toBeNull()
  })

  it('says each page in the language of the story, in the voice for it', async () => {
    story('ta', ['வணக்கம்'])
    fireEvent.click(await screen.findByTestId('read-aloud'))
    expect(said[0]).toMatchObject({ lang: 'ta-IN', voice: { lang: 'ta-IN' } })
  })

  it('stops at Stop, and the page that was being read does not turn', async () => {
    story()
    fireEvent.click(await screen.findByTestId('read-aloud'))
    fireEvent.click(screen.getByTestId('read-stop'))
    finish(0)
    expect(said).toHaveLength(1)
    expect(screen.getByTestId('story-text')).toHaveTextContent('One.')
    expect(screen.getByTestId('read-aloud')).toBeInTheDocument()
  })

  it('stops when a page is turned by hand', async () => {
    story()
    fireEvent.click(await screen.findByTestId('read-aloud'))
    fireEvent.click(screen.getByTestId('story-next'))
    finish(0)
    expect(said).toHaveLength(1)
    expect(screen.getByTestId('story-text')).toHaveTextContent('Two.')
  })

  it('stops when the page is left', async () => {
    const view = story()
    fireEvent.click(await screen.findByTestId('read-aloud'))
    view.unmount()
    finish(0)
    expect(said).toHaveLength(1)
    expect(cancelled).toBeGreaterThan(0)
  })

  it('starts from the page that is showing', async () => {
    story()
    fireEvent.click(screen.getByTestId('story-next'))
    fireEvent.click(await screen.findByTestId('read-aloud'))
    expect(said.map((s) => s.text)).toEqual(['Two.'])
  })

  it('never offers a voice and then takes it back while the device is still listing its voices', async () => {
    voices = []
    story('ta', ['வணக்கம்'])
    // not offered while it is not known: it would vanish when no voice turned up
    expect(screen.queryByTestId('read-aloud')).toBeNull()
    expect(screen.queryByTestId('no-voice')).toBeNull()
    expect(await screen.findByTestId('no-voice')).toBeInTheDocument()
    expect(screen.queryByTestId('read-aloud')).toBeNull()
  })

  it('says that it cannot, instead of offering a voice the device lacks', async () => {
    voices = [{ lang: 'en-US', name: 'English' }]
    story('ta', ['வணக்கம்'])
    // the voices are listed first; with none for the language, the notice follows
    expect(await screen.findByTestId('no-voice')).toBeInTheDocument()
    expect(screen.queryByTestId('read-aloud')).toBeNull()
    expect(said).toHaveLength(0)
  })
})

const song = (language = 'en') =>
  render(
    <SongView
      item={item({ slug: 'tune', contentType: 'song', thumbnailUrl: '' })}
      loc={
        {
          language,
          title: 'Tune',
          body: {
            lyrics: ['Line one', 'Line two'],
            melody: {
              tempo: 60,
              notes: [
                [60, 1],
                [62, 1],
                [72, 1],
                [74, 1],
              ],
            },
          },
        } as unknown as Localized
      }
    />,
  )

describe('a song sung', () => {
  it('says each line as its notes begin, higher where the tune is higher', () => {
    song()
    fireEvent.click(screen.getByTestId('song-play'))
    const note = notes[0]!
    act(() => note(0))
    act(() => note(1))
    expect(said.map((s) => s.text)).toEqual(['Line one'])
    act(() => note(2))
    act(() => note(3))
    expect(said.map((s) => s.text)).toEqual(['Line one', 'Line two'])
    expect(said[1]!.pitch).toBeGreaterThan(said[0]!.pitch)
    expect(said[0]).toMatchObject({ lang: 'en-US', voice: { lang: 'en-US' } })
  })

  it('stops the words with the tune', () => {
    song()
    fireEvent.click(screen.getByTestId('song-play'))
    act(() => notes[0]!(0))
    const before = cancelled
    fireEvent.click(screen.getByTestId('song-stop'))
    expect(cancelled).toBeGreaterThan(before)
  })

  it('plays the tune alone, and says so, where the device has no voice for the language', async () => {
    voices = [{ lang: 'en-US', name: 'English' }]
    song('ta')
    fireEvent.click(screen.getByTestId('song-play'))
    act(() => notes[0]!(0))
    expect(said).toHaveLength(0)
    expect(await screen.findByTestId('no-voice')).toBeInTheDocument()
    expect(screen.getByTestId('song-stop')).toBeInTheDocument()
  })
})

describe('recordings', () => {
  it('play page by page in place of the browser voice, and end at the end', async () => {
    recordings('en')
    story()
    await act(async () => void (await loadVoiceManifest()))
    fireEvent.click(screen.getByTestId('read-aloud'))
    expect(played.map((p) => p.src)).toEqual(['/voice/tale/en/woman/0.mp3'])
    act(() => played[0]!.end())
    expect(screen.getByTestId('story-text')).toHaveTextContent('Two.')
    act(() => played[1]!.end())
    act(() => played[2]!.end())
    expect(played.map((p) => p.src)).toEqual([
      '/voice/tale/en/woman/0.mp3',
      '/voice/tale/en/woman/1.mp3',
      '/voice/tale/en/woman/2.mp3',
    ])
    expect(screen.getByTestId('story-end')).toBeInTheDocument()
    expect(said).toHaveLength(0)
  })

  it('read a language the device has no voice for, without the notice', async () => {
    recordings('ta')
    voices = [{ lang: 'en-US', name: 'English' }]
    story('ta', ['ஒன்று', 'இரண்டு', 'மூன்று'])
    await act(async () => void (await loadVoiceManifest()))
    expect(screen.queryByTestId('no-voice')).toBeNull()
    fireEvent.click(screen.getByTestId('read-aloud'))
    expect(played[0]!.src).toBe('/voice/tale/ta/woman/0.mp3')
  })

  it('stop with Stop', async () => {
    recordings('en')
    story()
    await act(async () => void (await loadVoiceManifest()))
    fireEvent.click(screen.getByTestId('read-aloud'))
    fireEvent.click(screen.getByTestId('read-stop'))
    expect(played[0]!.paused).toBe(true)
    act(() => played[0]!.end())
    expect(played).toHaveLength(1)
  })

  it('sing a song: the recording plays, and the line being sung is lit', async () => {
    recordings('en')
    song()
    await act(async () => void (await loadVoiceManifest()))
    fireEvent.click(screen.getByTestId('song-play'))
    await vi.waitFor(() => expect(played).toHaveLength(1))
    expect(played[0]!.src).toBe('/voice/tune/en/woman/song.mp3')
    act(() => played[0]!.tick(1))
    expect(screen.getByText('Line one')).toHaveAttribute('aria-current', 'true')
    act(() => played[0]!.tick(5))
    expect(screen.getByText('Line two')).toHaveAttribute('aria-current', 'true')
    fireEvent.click(screen.getByTestId('song-stop'))
    expect(played[0]!.paused).toBe(true)
    expect(screen.getByTestId('song-play')).toBeInTheDocument()
  })
  it('offer a woman or a man, the woman first, and play the one chosen', async () => {
    recordings('en')
    story()
    await act(async () => void (await loadVoiceManifest()))
    expect(screen.getByTestId('voice-woman')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('voice-man')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    fireEvent.click(screen.getByTestId('voice-man'))
    expect(screen.getByTestId('voice-man')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(screen.getByTestId('read-aloud'))
    expect(played[0]!.src).toBe('/voice/tale/en/man/0.mp3')
  })

  it('stop what is playing when the other voice is chosen, and remember the choice', async () => {
    recordings('en')
    story()
    await act(async () => void (await loadVoiceManifest()))
    fireEvent.click(screen.getByTestId('read-aloud'))
    fireEvent.click(screen.getByTestId('voice-man'))
    expect(played[0]!.paused).toBe(true)
    expect(screen.getByTestId('read-aloud')).toBeInTheDocument()
    expect(window.localStorage.getItem('wonder.narrator')).toBe('man')
  })

  it('sing a song in the voice chosen', async () => {
    recordings('en')
    song()
    await act(async () => void (await loadVoiceManifest()))
    fireEvent.click(screen.getByTestId('voice-man'))
    fireEvent.click(screen.getByTestId('song-play'))
    await vi.waitFor(() => expect(played).toHaveLength(1))
    expect(played[0]!.src).toBe('/voice/tune/en/man/song.mp3')
  })

  it('offer no choice where there is only one voice', async () => {
    forgetVoiceManifest()
    played = []
    vi.stubGlobal(
      'fetch',
      async () => new Response('{"clips":{}}', { status: 200 }),
    )
    story()
    await act(async () => void (await loadVoiceManifest()))
    expect(screen.queryByTestId('voice-choice')).toBeNull()
  })
  it('keep playing a song when the sound output reports an error but the recording goes on', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      recordings('en')
      song()
      await act(async () => void (await loadVoiceManifest()))
      fireEvent.click(screen.getByTestId('song-play'))
      await vi.waitFor(() => expect(played).toHaveLength(1))
      act(() => played[0]!.tick(1))
      act(() => played[0]!.fail())
      act(() => played[0]!.tick(2))
      act(() => void vi.advanceTimersByTime(1000))
      expect(screen.getByTestId('song-stop')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('end a song when the recording cannot be played at all', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      recordings('en')
      song()
      await act(async () => void (await loadVoiceManifest()))
      fireEvent.click(screen.getByTestId('song-play'))
      await vi.waitFor(() => expect(played).toHaveLength(1))
      act(() => played[0]!.fail())
      await act(async () => void vi.advanceTimersByTime(1000))
      expect(screen.getByTestId('song-play')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keep reading a story when the sound output reports an error but the recording goes on', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      recordings('en')
      story()
      await act(async () => void (await loadVoiceManifest()))
      fireEvent.click(screen.getByTestId('read-aloud'))
      act(() => played[0]!.tick(1))
      act(() => played[0]!.fail())
      act(() => played[0]!.tick(2))
      act(() => void vi.advanceTimersByTime(1000))
      expect(screen.getByTestId('read-stop')).toBeInTheDocument()
      act(() => played[0]!.end())
      expect(played).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
