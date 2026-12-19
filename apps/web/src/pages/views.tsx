import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CountingGame, MemoryGame, SequenceGame } from '../games/Games'
import { ColouringPage, DrawingBoard, StoryStarter } from '../create/Create'
import { mediaFor, type Localized } from '../content/localize'
import type { ContentItem } from '../content/types'
import { languageInfo } from '../i18n/languages'
import {
  canSynth,
  playMelody,
  type Melody,
  type MelodyHandle,
} from '../lib/melody'
import { lineAt, planSinging } from '../lib/sing'
import { currentVoice, say, stopSpeaking, useVoice } from '../lib/speech'
import {
  clipUrl,
  getNarrator,
  loadVoiceManifest,
  pickClips,
  playSongClip,
  setNarrator,
  useClips,
  whenFailed,
  type SongClip,
} from '../lib/voiceClips'
import { VoiceChoice } from '../ui/VoiceChoice'
import { useAppState } from '../state/AppState'
import { useAccess } from '../state/subscription'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'

interface ViewProps {
  item: ContentItem
  loc: Localized
}

/* ───────────── stories ───────────── */
export function StoryView({ item, loc }: ViewProps) {
  const { t } = useTranslation()
  const { progress, setReadingPage } = useAppState()
  const pages: { text: string }[] = loc.body?.pages ?? []
  const saved = progress.reading[item.slug] ?? 0
  const [page, setPage] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const narration = mediaFor(item, 'audio', loc.language)[0]
  const speech = languageInfo(loc.language).speech
  const browserVoice = useVoice(speech)
  const clips = useClips(item.slug, loc.language)
  // A recording of every page is played; otherwise the browser's own voice reads, where it has one for the language.
  const recorded = clips.pages?.length === pages.length ? clips.pages : null
  const voice =
    recorded !== null
      ? 'ready'
      : clips.status === 'loading'
        ? 'checking'
        : browserVoice
  const player = useRef<HTMLAudioElement | null>(null)
  const silence = useCallback(() => {
    stopSpeaking()
    player.current?.pause()
    player.current = null
  }, [])
  // Each reading has a number. Pressing Stop, turning the page or leaving moves it on, which ends that reading.
  const reading = useRef(0)

  useEffect(
    () => () => {
      reading.current++
      silence()
    },
    [silence],
  )

  const go = useCallback(
    (n: number) => {
      const next = Math.max(0, Math.min(pages.length, n))
      reading.current++
      setPage(next)
      setReadingPage(item.slug, next)
      silence()
      setSpeaking(false)
    },
    [pages.length, item.slug, setReadingPage, silence],
  )

  /** Reads from this page on, turning each page when it has been read, and ends at "The end". */
  function readFrom(first: number) {
    const mine = ++reading.current
    silence()
    const readPage = (n: number) => {
      if (reading.current !== mine) return
      if (n >= pages.length) {
        setPage(pages.length)
        setReadingPage(item.slug, pages.length)
        setSpeaking(false)
        return
      }
      setPage(n)
      setReadingPage(item.slug, n)
      const fallback = () => {
        if (reading.current !== mine) return
        if (browserVoice === 'ready')
          say(pages[n]!.text, speech, {
            onend: () => readPage(n + 1),
            onerror: () => reading.current === mine && setSpeaking(false),
          })
        else setSpeaking(false)
      }
      if (recorded) {
        const audio = new Audio(clipUrl(recorded[n]!.src))
        player.current = audio
        audio.onended = () => readPage(n + 1)
        whenFailed(audio, fallback)
        audio.play().catch(fallback)
      } else fallback()
    }
    setSpeaking(true)
    readPage(first)
  }
  function stopSpeak() {
    reading.current++
    silence()
    setSpeaking(false)
  }

  if (!pages.length) return <p className="wv-status">{t('common.empty')}</p>
  const atEnd = page >= pages.length
  return (
    <section
      className="wv-panel"
      aria-label={loc.title}
      data-testid="story-reader"
    >
      {page === 0 && saved > 0 && saved < pages.length ? (
        <p className="wv-note">
          <button className="wv-btn wv-btn--small" onClick={() => go(saved)}>
            {t('story.resume', { n: saved + 1 })}
          </button>
        </p>
      ) : null}
      {narration ? (
        <audio
          controls
          src={narration.url}
          aria-label={t('story.listen')}
          style={{ width: '100%' }}
        />
      ) : null}
      <div
        className="wv-reader"
        lang={loc.language}
        dir={languageInfo(loc.language).dir}
      >
        {atEnd ? (
          <>
            <p className="wv-h2" data-testid="story-end">
              {t('story.theEnd')} 🌟
            </p>
            <p>
              <button className="wv-btn" onClick={() => go(0)}>
                {t('story.readAgain')}
              </button>
            </p>
          </>
        ) : (
          <>
            {item.thumbnailUrl ? (
              <img
                src={item.thumbnailUrl}
                alt=""
                className="wv-card__img"
                style={{
                  maxWidth: '20rem',
                  marginInline: 'auto',
                  borderRadius: 'var(--radius-md)',
                }}
              />
            ) : null}
            <p data-testid="story-text">{pages[page]!.text}</p>
          </>
        )}
      </div>
      <div
        className="wv-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={pages.length}
        aria-valuenow={Math.min(page + 1, pages.length)}
        aria-label={t('story.page', {
          n: Math.min(page + 1, pages.length),
          total: pages.length,
        })}
      >
        <span
          style={{
            width: `${(Math.min(page + 1, pages.length) / pages.length) * 100}%`,
          }}
        />
      </div>
      <p className="wv-lead" style={{ textAlign: 'center' }}>
        {t('story.page', {
          n: Math.min(page + 1, pages.length),
          total: pages.length,
        })}
      </p>
      <VoiceChoice
        voices={clips.voices}
        voice={clips.voice}
        onChoose={(n) => {
          stopSpeak()
          setNarrator(n)
        }}
      />
      <div className="wv-controls">
        <button
          className="wv-btn wv-btn--ghost"
          disabled={page === 0}
          onClick={() => go(page - 1)}
        >
          {t('common.previous')}
        </button>
        {/* nothing until it is known whether there is a voice: a control that is offered and then taken back moves
            the keyboard's place, so it is only ever shown once it is certain */}
        {!atEnd &&
          voice !== 'checking' &&
          (voice === 'none' || voice === 'missing' ? (
            <span className="wv-lead" data-testid="no-voice">
              {t('story.noVoice')}
            </span>
          ) : speaking ? (
            <button
              className="wv-btn wv-btn--ghost"
              onClick={stopSpeak}
              data-testid="read-stop"
            >
              {t('story.stopListening')}
            </button>
          ) : (
            <button
              className="wv-btn wv-btn--ghost"
              onClick={() => readFrom(page)}
              data-testid="read-aloud"
            >
              {t('story.listen')}
            </button>
          ))}
        <button
          className="wv-btn"
          disabled={atEnd}
          onClick={() => go(page + 1)}
          data-testid="story-next"
        >
          {t('common.next')}
        </button>
      </div>
    </section>
  )
}

/* ───────────── songs ───────────── */
export function SongView({ item, loc }: ViewProps) {
  const { t } = useTranslation()
  const { progress, togglePlaylist } = useAppState()
  const { repo } = useData()
  const lyrics: string[] = loc.body?.lyrics ?? []
  const melody: Melody | undefined = loc.body?.melody
  const [playing, setPlaying] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [line, setLine] = useState(-1)
  const [now, setNow] = useState<string | null>(null)
  const handle = useRef<MelodyHandle | null>(null)
  const repeatRef = useRef(repeat)
  useEffect(() => {
    repeatRef.current = repeat
  }, [repeat])
  const video = mediaFor(item, 'video', loc.language)[0]
  const audio = mediaFor(item, 'audio', loc.language)[0]
  const inList = progress.playlist.includes(item.slug)

  const speech = languageInfo(loc.language).speech
  const browserVoice = useVoice(speech)
  const clips = useClips(item.slug, loc.language)
  // a recording sings, or the tune plays with the browser's voice where it has one for the language
  const voice =
    clips.song || clips.status === 'loading' ? 'ready' : browserVoice

  const stop = useCallback(() => {
    handle.current?.stop()
    handle.current = null
    stopSpeaking()
    setPlaying(false)
    setLine(-1)
    setNow(null)
  }, [])
  // Each "Play all" has a number. A newer one, "Stop" or leaving the page moves it on, which ends that queue.
  const queue = useRef(0)
  const { locked } = useAccess()
  const halt = useCallback(() => {
    queue.current++
    stop()
  }, [stop])
  useEffect(() => halt, [halt])

  const play = useCallback(
    async (
      m: Melody | undefined,
      ls: string[],
      label: string,
      tag: string,
      clip?: SongClip,
    ) => {
      handle.current?.stop()
      setPlaying(true)
      setNow(label)
      do {
        if (clip) {
          const h = playSongClip(clip, setLine)
          handle.current = h
          await h.done
          if (handle.current !== h) return
          continue
        }
        if (!m) break
        // the words are spoken in time with the tune, in the voice of the song's language where the device has one
        const plan = planSinging(m, ls, tag)
        const sing = currentVoice(tag) !== null
        let sung = -1
        const h = playMelody(m, (i) => {
          const k = lineAt(plan, i)
          setLine(k)
          if (sing && k !== sung && plan[k]) {
            sung = k
            stopSpeaking()
            say(plan[k].text, tag, { rate: plan[k].rate, pitch: plan[k].pitch })
          }
        })
        handle.current = h
        await h.done
        if (handle.current !== h) return
      } while (repeatRef.current)
      stop()
    },
    [stop],
  )

  const list = useAsync(
    async () => {
      if (!repo) return []
      const all = await Promise.all(progress.playlist.map((s) => repo.get(s)))
      return all.filter((x): x is ContentItem => !!x)
    },
    `pl|${progress.playlist.join(',')}|${repo ? 1 : 0}`,
  )

  async function playAll() {
    const mine = ++queue.current
    for (const s of list.data ?? []) {
      if (queue.current !== mine) return
      // a song that has closed since it was added (the subscription ended) is left out
      if (locked(s)) continue
      const tr =
        s.translations.find((x) => x.language === loc.language) ??
        s.translations.find((x) => x.language === 'en') ??
        s.translations[0]
      const m = tr?.body?.melody as Melody | undefined
      const recorded = pickClips(
        await loadVoiceManifest(),
        s.slug,
        tr?.language ?? loc.language,
        getNarrator(),
      ).clips?.song
      if (!m && !recorded) continue
      await play(
        m,
        tr?.body?.lyrics ?? [],
        tr?.title ?? s.slug,
        languageInfo(tr?.language ?? loc.language).speech,
        recorded,
      )
    }
  }

  return (
    <section
      className="wv-panel"
      data-testid="song-player"
      aria-label={loc.title}
    >
      {video ? (
        <video controls src={video.url} style={{ width: '100%' }} />
      ) : null}
      {audio ? (
        <audio
          controls
          loop={repeat}
          src={audio.url}
          style={{ width: '100%' }}
        />
      ) : null}
      <VoiceChoice
        voices={clips.voices}
        voice={clips.voice}
        onChoose={(n) => {
          halt()
          setNarrator(n)
        }}
      />
      <div className="wv-controls">
        {(melody && canSynth()) || clips.song ? (
          playing ? (
            <button className="wv-btn" onClick={halt} data-testid="song-stop">
              {t('song.stop')}
            </button>
          ) : (
            <button
              className="wv-btn"
              onClick={() =>
                void play(melody, lyrics, loc.title, speech, clips.song)
              }
              data-testid="song-play"
            >
              {t('song.play')}
            </button>
          )
        ) : null}
        <button
          className="wv-btn wv-btn--ghost"
          aria-pressed={repeat}
          onClick={() => setRepeat((r) => !r)}
          data-testid="song-repeat"
        >
          {t('song.repeat')}
        </button>
        <button
          className="wv-btn wv-btn--ghost"
          onClick={() => togglePlaylist(item.slug)}
          data-testid="song-playlist-toggle"
        >
          {inList ? t('song.removePlaylist') : t('song.addPlaylist')}
        </button>
      </div>
      {melody && !clips.song && (voice === 'none' || voice === 'missing') ? (
        <p className="wv-lead" data-testid="no-voice">
          {t('song.noVoice')}
        </p>
      ) : null}
      {now ? (
        <p role="status" aria-live="polite">
          {t('song.nowPlaying')}: {now}
        </p>
      ) : null}
      <h2>{t('song.lyrics')}</h2>
      <ol className="wv-lyrics" lang={loc.language} data-testid="lyrics">
        {lyrics.map((l, i) => (
          <li key={i} aria-current={line === i}>
            {l}
          </li>
        ))}
      </ol>
      <h2>{t('song.playlist')}</h2>
      {progress.playlist.length === 0 ? (
        <p className="wv-lead" data-testid="playlist-empty">
          {t('song.playlistEmpty')}
        </p>
      ) : (
        <>
          <ul data-testid="playlist">
            {(list.data ?? []).map((s) => (
              <li key={s.id}>
                {s.translations.find((x) => x.language === loc.language)
                  ?.title ??
                  s.translations.find((x) => x.language === 'en')?.title ??
                  s.slug}
              </li>
            ))}
          </ul>
          <button
            className="wv-btn wv-btn--small"
            onClick={() => void playAll()}
          >
            {t('song.playAll')}
          </button>
        </>
      )}
    </section>
  )
}

/* ───────────── games ───────────── */
export function GameView({ item, loc }: ViewProps) {
  const { t } = useTranslation()
  const { progress, setGameResult } = useAppState()
  const [playing, setPlaying] = useState(false)
  const instructions: string[] = loc.body?.instructions ?? []
  const config = loc.body?.config ?? {}
  const result = progress.games[item.slug]
  const complete = useCallback(
    (r: { best?: number }) =>
      setGameResult(item.slug, { completed: true, best: r.best }),
    [item.slug, setGameResult],
  )
  return (
    <section className="wv-panel" data-testid="game-view">
      <h2>{t('game.instructions')}</h2>
      <ol className="wv-steps">
        {instructions.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {result?.completed ? (
        <p className="wv-chip" data-testid="game-completed">
          ✓ {t('game.completed')}
          {result.best !== undefined && item.gameKind === 'memory'
            ? ` · ${t('game.moves', { count: result.best })}`
            : ''}
        </p>
      ) : null}
      {!playing ? (
        <p className="wv-controls">
          <button
            className="wv-btn"
            onClick={() => setPlaying(true)}
            data-testid="game-start"
          >
            {t('game.start')}
          </button>
        </p>
      ) : item.gameKind === 'memory' ? (
        <MemoryGame config={config} onComplete={complete} />
      ) : item.gameKind === 'sequence' ? (
        <SequenceGame config={config} onComplete={complete} />
      ) : item.gameKind === 'counting' ? (
        <CountingGame config={config} onComplete={complete} />
      ) : null}
    </section>
  )
}

/* ───────────── discoveries & memories (fact lists) ───────────── */
export function FactsView({ loc }: ViewProps) {
  const { t } = useTranslation()
  const facts: string[] = loc.body?.facts ?? loc.body?.sections ?? []
  return (
    <section className="wv-panel" lang={loc.language} data-testid="facts">
      <h2>{t('explore.facts')}</h2>
      <ul className="wv-steps">
        {facts.map((f, i) => (
          <li key={i}>{f}</li>
        ))}
      </ul>
    </section>
  )
}

/* ───────────── activities ───────────── */
export function ActivityView({ loc }: ViewProps) {
  const { t } = useTranslation()
  const kind: string = loc.body?.kind ?? 'challenge'
  const steps: string[] = loc.body?.steps ?? []
  return (
    <>
      <section className="wv-panel">
        {kind === 'draw' ? (
          <DrawingBoard />
        ) : kind === 'colour' ? (
          <ColouringPage />
        ) : kind === 'story-starter' && loc.body?.prompts ? (
          <StoryStarter prompts={loc.body.prompts} />
        ) : null}
      </section>
      {steps.length ? (
        <section
          className="wv-panel"
          lang={loc.language}
          dir={languageInfo(loc.language).dir}
        >
          <h2>{t('create.steps')}</h2>
          <ol className="wv-steps">
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  )
}
