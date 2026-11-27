import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { languageController, requestLanguage } from './index'
import type { LanguageRequest } from './controller'
import { detectLanguage } from './languages'
import { readDeviceLanguage, storeDeviceLanguage } from './deviceLanguage'
import {
  AccountLanguageContext,
  type AccountLanguage,
  type ReadState,
  type SaveStatus,
} from './accountLanguageContext'

/** What the screens depend on; replaced as soon as the user changes. */
interface View {
  userId: string | null
  read: ReadState
  /** The language the account holds as the grown-up's choice, once known. */
  saved: string | null
  /** Keeps the screens on a language during this visit, ahead of what the account says. */
  hold: string | null
  /** Raised when the screen must be put back on `target`, even if its value has not changed. */
  restore: number
  saveStatus: SaveStatus | null
}

const newView = (userId: string | null, hold: string | null = null): View => ({
  userId,
  read: userId ? 'loading' : 'idle',
  saved: null,
  hold,
  restore: 0,
  saveStatus: null,
})

/** Bookkeeping of one signed-in session; replaced when the user changes. */
interface Session {
  userId: string | null
  /** Number of the latest choice, and of the latest choice that reached the save queue. */
  choice: number
  save: number
  /** Saves the account has confirmed: an older read must not undo them. */
  written: number
  saving: number
  /** One write at a time, in the order chosen. */
  queue: Promise<void>
  /** The language the account is known to hold. */
  confirmed: string | null
  /** What was shown before the first change that is not yet confirmed. */
  baseline: string | null
  pending: LanguageRequest | null
  failedChoice: string | null
  /** The screen was put back to a stand-in because the account had not answered yet. */
  standIn: boolean
  /** The grown-up screens have been left since the latest choice. */
  left: boolean
  /** A save failed while a newer choice was downloading, so the screen has still to be put back. */
  owed: boolean
}

const newSession = (userId: string | null): Session => ({
  userId,
  choice: 0,
  save: 0,
  written: 0,
  saving: 0,
  queue: Promise.resolve(),
  confirmed: null,
  baseline: null,
  pending: null,
  failedChoice: null,
  standIn: false,
  left: false,
  owed: false,
})

/**
 * The interface language of the grown-up account (ACC-4, ACC-10). Reads the saved choice once per sign-in,
 * saves new choices after they are shown, and keeps the device copy. It never writes on its own.
 */
export function AccountLanguageProvider({ children }: { children: ReactNode }) {
  const { status, user, readLanguage, updateLanguage } = useAuth()
  const userId = status === 'signedIn' ? (user?.id ?? null) : null
  const [view, setView] = useState<View>(() => newView(null))
  const [copy, setCopy] = useState(readDeviceLanguage)
  const session = useRef<Session>(newSession(null))
  const auth = useRef({ readLanguage, updateLanguage })

  // Adjusted while rendering, so no screen ever sees the previous account's state.
  if (status !== 'loading' && view.userId !== userId) {
    // At sign-out the screens keep the language they are showing (D6).
    setView(
      userId
        ? newView(userId)
        : newView(null, languageController.getState().shown),
    )
    if (view.userId !== null) setCopy(null)
  }
  if (status === 'signedOut' && copy !== null) setCopy(null)

  const patch = useCallback(
    (mine: Session, change: Partial<View>, putBack = false) => {
      if (session.current !== mine) return
      setView((v) =>
        v.userId === mine.userId
          ? { ...v, ...change, restore: v.restore + (putBack ? 1 : 0) }
          : v,
      )
    },
    [],
  )

  const remember = useCallback((language: string | null) => {
    storeDeviceLanguage(language)
    setCopy(language)
  }, [])

  const read = useCallback(
    (mine: Session) => {
      const written = mine.written
      void auth.current.readLanguage(mine.userId!).then((result) => {
        // Another user by now, or a save that is newer than this answer.
        if (session.current !== mine || mine.written !== written) return
        if (!result.ok) return patch(mine, { read: 'failed' })
        mine.confirmed = result.language
        remember(result.language)
        // The account's own answer replaces a stand-in put back after a failed save.
        const replace = mine.standIn
        mine.standIn = false
        patch(
          mine,
          {
            read: 'ready',
            saved: result.language,
            ...(replace ? { hold: null } : {}),
          },
          replace,
        )
      })
    },
    [patch, remember],
  )

  useLayoutEffect(() => {
    auth.current = { readLanguage, updateLanguage }
  }, [readLanguage, updateLanguage])

  // One read per user per sign-in: keyed on the user, so token refreshes do nothing.
  useLayoutEffect(() => {
    if (status === 'loading') return
    if (status === 'signedOut') storeDeviceLanguage(null)
    const previous = session.current.userId
    if (previous === userId) return
    if (previous !== null) storeDeviceLanguage(null)
    session.current = newSession(userId)
    if (userId) read(session.current)
  }, [status, userId, read])

  const choose = useCallback(
    async (language: string) => {
      const mine = session.current
      const choice = ++mine.choice
      const before = languageController.getState().shown
      mine.baseline ??= before
      mine.failedChoice = null
      mine.standIn = false
      mine.left = false
      const request = requestLanguage(language)
      mine.pending = request
      // The screen stays as it is until the choice arrives, whatever a late read says.
      patch(mine, { hold: before, saveStatus: null })

      const outcome = await request.done
      if (mine.pending === request) mine.pending = null
      // D2: only a language that has been shown is saved.
      if (outcome !== 'applied') {
        if (outcome === 'failed') mine.failedChoice = language
        if (mine.choice !== choice) return
        // Nobody is there to keep a screen for, or the choice was left before it appeared.
        if (outcome === 'superseded' || mine.left) patch(mine, { hold: null })
        // This choice will not appear, so an earlier one that was never saved must not stay (A-8).
        else if (mine.owed) {
          mine.owed = false
          patch(mine, {}, true)
        }
        return
      }
      if (session.current !== mine) return
      mine.owed = false
      if (mine.choice === choice) patch(mine, { hold: language })

      const save = ++mine.save
      mine.saving++
      mine.queue = mine.queue
        .then(async () => {
          // A newer save is waiting, or someone else has signed in: do not send this one.
          if (session.current !== mine || mine.save !== save) return
          const result = await auth.current.updateLanguage(
            language,
            mine.userId ?? undefined,
          )
          if (session.current !== mine) return
          if (result.ok) {
            mine.written++
            mine.confirmed = language
            remember(language)
            patch(mine, { read: 'ready', saved: language })
          }
          if (mine.save !== save) return
          const restore = mine.confirmed ?? mine.baseline
          mine.baseline = null
          if (result.ok) {
            // Not announced when a newer choice is already on its way.
            if (mine.choice === choice)
              patch(mine, {
                hold: null,
                saveStatus: { language, result: 'saved' },
              })
            return
          }
          mine.standIn = !mine.confirmed
          mine.owed = !!mine.pending?.isLatest()
          // The grown-up screen, if it is still there, follows this back. No other screen is touched (A-7).
          patch(
            mine,
            {
              hold: mine.confirmed ? null : restore,
              saveStatus: { language, result: 'failed' },
            },
            true,
          )
        })
        // One unexpected failure must not stop every later save.
        .catch(() => undefined)
        .finally(() => {
          mine.saving--
        })
      await mine.queue
    },
    [patch, remember],
  )

  const retryLanguage = useCallback(
    (language: string) => {
      if (session.current.failedChoice === language) void choose(language)
      else requestLanguage(language)
    },
    [choose],
  )

  const retryRead = useCallback(() => {
    const mine = session.current
    if (!mine.userId) return
    mine.baseline = null
    patch(mine, { read: 'loading', hold: null, saveStatus: null }, true)
    read(mine)
  }, [patch, read])

  const clearSaveStatus = useCallback(
    () => setView((v) => ({ ...v, saveStatus: null })),
    [],
  )
  const isChoosing = useCallback(
    () => !!session.current.pending?.isLatest(),
    [],
  )
  const leave = useCallback(() => {
    const mine = session.current
    mine.left = true
    // A choice still downloading or saving settles the matter itself.
    if (mine.saving > 0 || mine.pending?.isLatest()) return
    mine.baseline = null
    setView((v) => ({ ...v, hold: null }))
  }, [])

  const signedOut = status === 'signedOut'
  const detected = detectLanguage()
  const known = view.hold ?? view.saved ?? copy ?? detected
  const target = signedOut ? (view.hold ?? detected) : known
  const start = signedOut ? detected : known
  const settled = status !== 'loading' && view.read !== 'loading'

  const value = useMemo<AccountLanguage>(
    () => ({
      read: view.read,
      retryRead,
      target,
      restore: view.restore,
      start,
      settled,
      saveStatus: view.saveStatus,
      clearSaveStatus,
      choose,
      retryLanguage,
      isChoosing,
      leave,
    }),
    [
      view.read,
      view.restore,
      view.saveStatus,
      retryRead,
      target,
      start,
      settled,
      clearSaveStatus,
      choose,
      retryLanguage,
      isChoosing,
      leave,
    ],
  )

  return (
    <AccountLanguageContext.Provider value={value}>
      {children}
    </AccountLanguageContext.Provider>
  )
}
