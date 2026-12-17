import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import type { Localized } from '../content/localize'
import { resetLanguage } from '../test/bundles'
import { item } from '../test/fakeRepo'
import { CountingGame } from '../games/Games'
import { SongView } from './views'

const melody = { tempo: 100, notes: [[60, 1]] }
const songs = ['one', 'two'].map((slug) => ({
  slug,
  id: slug,
  translations: [
    { language: 'en', title: slug, body: { melody, lyrics: ['la'] } },
  ],
}))
/** Every playback asked for, each still running until it is ended or stopped. */
const played: { end: () => void }[] = []

vi.mock('../lib/melody', () => ({
  canSynth: () => true,
  playMelody: () => {
    let end!: () => void
    const done = new Promise<void>((r) => (end = r))
    played.push({ end })
    return { done, stop: end }
  },
}))
vi.mock('../state/DataContext', () => ({
  useData: () => ({
    repo: { get: async (s: string) => songs.find((x) => x.slug === s) },
  }),
}))
vi.mock('../state/AppState', () => ({
  useAppState: () => ({
    progress: { playlist: ['one', 'two'], games: {}, reading: {} },
    togglePlaylist: () => {},
  }),
}))

beforeEach(async () => {
  await resetLanguage()
  played.length = 0
})
afterEach(() => {
  vi.useRealTimers()
})

async function playAll() {
  const view = render(
    <SongView
      item={item({ slug: 'one', contentType: 'song', media: [] })}
      loc={
        {
          language: 'en',
          title: 'One',
          body: { melody, lyrics: ['la'] },
        } as unknown as Localized
      }
    />,
  )
  await screen.findByText('two')
  fireEvent.click(screen.getByRole('button', { name: 'Play all' }))
  await vi.waitFor(() => expect(played).toHaveLength(1))
  return view
}
const settle = () => act(async () => {})

describe('playing the whole playlist', () => {
  it('goes on to the next song when one ends', async () => {
    await playAll()
    act(() => played[0]!.end())
    await vi.waitFor(() => expect(played).toHaveLength(2))
  })

  it('ends at Stop instead of starting the next song', async () => {
    await playAll()
    fireEvent.click(screen.getByTestId('song-stop'))
    await settle()
    expect(played).toHaveLength(1)
    expect(screen.queryByTestId('song-stop')).toBeNull()
  })

  it('ends when the page is left', async () => {
    const view = await playAll()
    view.unmount()
    await settle()
    expect(played).toHaveLength(1)
  })
})

describe('the counting game', () => {
  it('counts a right answer once, however often it is tapped', () => {
    vi.useFakeTimers()
    render(<CountingGame config={{ rounds: 5 }} onComplete={() => {}} />)
    const answer = screen.getByRole('img').dataset.answer!
    const right = screen.getByRole('button', { name: answer })
    fireEvent.click(right)
    fireEvent.click(right)
    act(() => void vi.advanceTimersByTime(2000))
    expect(screen.getByText(/Round 2 of 5/)).toBeInTheDocument()
  })
})
