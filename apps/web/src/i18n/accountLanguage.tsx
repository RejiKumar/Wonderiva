import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { matchPath } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { languageController, requestLanguage, restoreLanguage } from './index'
import type { LanguageRequest } from './controller'
import { detectLanguage } from './languages'
import { readDeviceLanguage, storeDeviceLanguage } from './deviceLanguage'
import {
  AccountLanguageContext,
  type AccountLanguage,
  type ReadState,
  type SaveStatus,
} from './accountLanguageContext'

/**
 * What the screens depend on; replaced as soon as the user changes. What the account holds (`saved`), what the
 * screens are kept on (`hold`) and what is still awaiting the account (`saving`) are separate things: a language
 * on screen is never taken to be a saved one.
 */
interface View {
  userId: string | null
  read: ReadState
  /** The language the account is known to hold as the grown-up's choice. */
  saved: string | null
  /** Keeps the screens on a language during this visit, ahead of what the account says. */
  hold: string | null
  /** Raised when the screen must be put back on `target`, even if its value has not changed. */
  restore: number
  /** The chosen language the account has not answered about yet. */
  saving: string | null
  saveStatus: SaveStatus | null
}

const newView = (userId: string | null, hold: string | null = null): View => ({
  userId,
  read: userId ? 'loading' : 'idle',
  saved: null,
  hold,
  restore: 0,
  saving: null,
  saveStatus: null,
})

/** A choice that is not on screen: still downloading, or its download failed. */
interface Unshown {
  language: string
  request: LanguageRequest
  failed: boolean
}

/** Bookkeeping of one signed-in session; replaced when the user changes. */
interface Session {
  userId: string | null
  /** Number of the latest choice, of the latest save, and of the newest save the account has confirmed. */
  choice: number
  save: number
  kept: number
  /** Saves the account has confirmed: an older read must not undo them. */
  written: number
  /** The latest save has not been answered. */
  saving: boolean
  /** Writes sent and not yet answered, whichever they are. */
  unanswered: number
  /** The language the account is known to hold. */
  confirmed: string | null
  /** A language the account would not keep: no screen is to be held on it. */
  refused: string | null
  unshown: Unshown | null
  /** The grown-up screens have been left since the latest choice. */
  left: boolean
}

const newSession = (userId: string | null): Session => ({
  userId,
  choice: 0,
  save: 0,
  kept: 0,
  written: 0,
  saving: false,
  unanswered: 0,
  confirmed: null,
  refused: null,
  unshown: null,
  left: false,
})

const downloading = ({ unshown }: Session) =>
  !!unshown && !unshown.failed && unshown.request.isLatest()

/** The addresses of the grown-up screens: moving between them, or within one, is not leaving. */
const GROWN_UP = ['/parent', '/parent/reset']
const isGrownUpAddress = (path: string) =>
  GROWN_UP.some((screen) => !!matchPath(screen, path))

/**
 * The interface language of the grown-up account (ACC-4, ACC-10). Reads the saved choice once per sign-in,
 * saves new choices after they are shown, and keeps the device copy. It never writes on its own.
 */
export function AccountLanguageProvider({ children }: { children: ReactNode }) {
  const { status, user, readLanguage, updateLanguage, currentUserId } =
    useAuth()
  const userId = status === 'signedIn' ? (user?.id ?? null) : null
  const [view, setView] = useState<View>(() => newView(null))
  const [copy, setCopy] = useState(readDeviceLanguage)
  const session = useRef<Session>(newSession(null))
  const auth = useRef({ readLanguage, updateLanguage, currentUserId })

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
        if (mine.refused === result.language) mine.refused = null
        remember(result.language)
        patch(mine, { read: 'ready', saved: result.language })
      })
    },
    [patch, remember],
  )

  useLayoutEffect(() => {
    auth.current = { readLanguage, updateLanguage, currentUserId }
  }, [readLanguage, updateLanguage, currentUserId])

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
      const shown = languageController.getState().shown
      // A language the account refused may still be on screen: it is not one to stay on.
      const refused = shown === mine.refused
      mine.left = false
      // A download can end after the reader has gone and before React has taken that in. The browser's address
      // and the signed-in account are the first to know (A-7).
      const address = window.location.pathname
      const stillThere = () =>
        auth.current.currentUserId() === mine.userId &&
        (window.location.pathname === address ||
          isGrownUpAddress(window.location.pathname))
      const unshown: Unshown = {
        language,
        request: requestLanguage(language, stillThere),
        failed: false,
      }
      mine.unshown = unshown
      // The screen stays as it is until the choice arrives, whatever a late read says.
      patch(
        mine,
        refused ? { hold: null } : { hold: shown, saveStatus: null },
        refused,
      )

      const outcome = await unshown.request.done
      if (outcome === 'failed') unshown.failed = true
      else if (mine.unshown === unshown) mine.unshown = null
      // D2: only a language that has been shown is saved.
      if (outcome !== 'applied') {
        // Nobody is there to keep a screen for, or the choice was left before it appeared.
        if (mine.choice === choice && (outcome === 'superseded' || mine.left))
          patch(mine, { hold: null })
        return
      }
      if (session.current !== mine) return

      const save = ++mine.save
      mine.saving = true
      patch(mine, {
        ...(mine.choice === choice ? { hold: language } : {}),
        saving: language,
        saveStatus: null,
      })
      // Sent at once: an earlier write may never be answered, and the database will not store it over this one.
      const overtaking = mine.unanswered > 0
      mine.unanswered++
      const result = await auth.current
        .updateLanguage(language, mine.userId ?? undefined, {
          wanted: () => session.current === mine && mine.save === save,
          overtaking,
        })
        .catch(() => ({ ok: false }))
      mine.unanswered--
      if (session.current !== mine) return
      // Confirmed writes count in the order sent, not in the order answered.
      if (result.ok && save > mine.kept) {
        mine.kept = save
        mine.written++
        mine.confirmed = language
        if (mine.refused === language) mine.refused = null
        remember(language)
        patch(mine, { read: 'ready', saved: language })
      }
      // A newer save is on its way: that one decides what is said.
      if (mine.save !== save) return
      mine.saving = false
      if (result.ok) {
        mine.refused = null
        // Not announced when a newer choice is already on its way.
        patch(
          mine,
          mine.choice === choice
            ? {
                saving: null,
                hold: null,
                saveStatus: { language, result: 'saved' },
              }
            : { saving: null },
        )
        return
      }
      mine.refused = language === mine.confirmed ? null : language
      // ACC-4: the grown-up screen, if it is still there, goes back to what the account holds, or to the
      // fallback when it holds nothing known. No other screen is touched (A-7).
      patch(
        mine,
        {
          saving: null,
          hold: null,
          saveStatus: { language, result: 'failed' },
        },
        true,
      )
    },
    [patch, remember],
  )

  const follow = useCallback(
    (target: string) => {
      const mine = session.current
      const { unshown } = mine
      // Only this user's own latest choice is protected. Anything else is replaced.
      if (mine.userId !== userId || !unshown?.request.isLatest()) {
        requestLanguage(target)
        return
      }
      // It has just appeared, and `choose` is about to take it over.
      if (!unshown.failed && languageController.getState().status === 'idle')
        return
      // A newer choice is downloading or has failed: move the screen, keep the choice and its notice.
      void restoreLanguage(target)
    },
    [userId],
  )

  const retryLanguage = useCallback(
    (language: string) => {
      const { unshown } = session.current
      if (
        unshown?.failed &&
        unshown.language === language &&
        unshown.request.isLatest()
      )
        void choose(language)
      else requestLanguage(language)
    },
    [choose],
  )

  const retryRead = useCallback(() => {
    const mine = session.current
    if (!mine.userId) return
    // Reading again gives up no outstanding choice: one still downloading, or shown and awaiting the account,
    // keeps the screen and goes on saying that it is being saved (I18N-9).
    if (mine.saving || downloading(mine)) patch(mine, { read: 'loading' })
    // Otherwise the screen is free to show what the account holds.
    else patch(mine, { read: 'loading', hold: null, saveStatus: null }, true)
    read(mine)
  }, [patch, read])

  const clearSaveStatus = useCallback(
    () => setView((v) => ({ ...v, saveStatus: null })),
    [],
  )
  const leave = useCallback(() => {
    const mine = session.current
    mine.left = true
    // A choice that has not appeared yet is given up with the screen (A-7). In a browser the address has
    // already changed and the next screen has yet to ask, so a download ending now would still be the latest.
    if (downloading(mine)) requestLanguage(languageController.getState().shown)
    // A save on its way settles the matter itself.
    if (mine.saving) return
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
      saving: view.saving,
      saveStatus: view.saveStatus,
      clearSaveStatus,
      choose,
      retryLanguage,
      follow,
      leave,
    }),
    [
      view.read,
      view.restore,
      view.saving,
      view.saveStatus,
      retryRead,
      target,
      start,
      settled,
      clearSaveStatus,
      choose,
      retryLanguage,
      follow,
      leave,
    ],
  )

  return (
    <AccountLanguageContext.Provider value={value}>
      {children}
    </AccountLanguageContext.Provider>
  )
}
