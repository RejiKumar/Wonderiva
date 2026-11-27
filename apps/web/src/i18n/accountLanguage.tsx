import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { languageController, requestLanguage } from './index'
import {
  AccountLanguageContext,
  type AccountLanguage,
  type SaveStatus,
} from './accountLanguageContext'

/** Everything that belongs to one signed-in session; replaced when the user changes. */
interface Session {
  userId: string | null
  /** Number of the latest choice, and of the latest choice that reached the save queue. */
  choice: number
  save: number
  /** One write at a time, in the order chosen. */
  queue: Promise<void>
  /** The language the account is known to hold. */
  confirmed: string | null
  /** What was shown before the first change that is not yet confirmed. */
  baseline: string | null
  failedChoice: string | null
}

const newSession = (userId: string | null): Session => ({
  userId,
  choice: 0,
  save: 0,
  queue: Promise.resolve(),
  confirmed: null,
  baseline: null,
  failedChoice: null,
})

export function AccountLanguageProvider({ children }: { children: ReactNode }) {
  const { user, updateLanguage } = useAuth()
  const userId = user?.id ?? null
  const [status, setStatus] = useState<{
    userId: string | null
    value: SaveStatus
  } | null>(null)
  const session = useRef<Session>(newSession(userId))
  const update = useRef(updateLanguage)

  useEffect(() => {
    update.current = updateLanguage
  }, [updateLanguage])

  useEffect(() => {
    if (session.current.userId !== userId) session.current = newSession(userId)
  }, [userId])

  const choose = useCallback(async (language: string) => {
    const mine = session.current
    const choice = ++mine.choice
    mine.baseline ??= languageController.getState().shown
    mine.failedChoice = null
    setStatus(null)
    const request = requestLanguage(language)
    const outcome = await request.done
    // D2: only a language that has been shown is saved.
    if (outcome !== 'applied') {
      if (outcome === 'failed') mine.failedChoice = language
      return
    }
    if (session.current !== mine) return
    const save = ++mine.save
    mine.queue = mine.queue.then(async () => {
      // A newer save is waiting, or someone else has signed in: do not send this one.
      if (session.current !== mine || mine.save !== save) return
      const result = await update.current(language, mine.userId ?? undefined)
      if (session.current !== mine) return
      if (result.ok) mine.confirmed = language
      if (mine.save !== save) return
      const restore = mine.confirmed ?? mine.baseline
      mine.baseline = null
      if (result.ok) {
        // Not announced when a newer choice is already on its way.
        if (mine.choice === choice)
          setStatus({
            userId: mine.userId,
            value: { language, result: 'saved' },
          })
        return
      }
      setStatus({ userId: mine.userId, value: { language, result: 'failed' } })
      // Restore only while this choice still decides what is shown (A-7).
      if (restore && request.isLatest()) requestLanguage(restore)
    })
    // One unexpected failure must not stop every later save.
    mine.queue = mine.queue.catch(() => undefined)
    await mine.queue
  }, [])

  const retryLanguage = useCallback(
    (language: string) => {
      if (session.current.failedChoice === language) void choose(language)
      else requestLanguage(language)
    },
    [choose],
  )

  const clearSaveStatus = useCallback(() => setStatus(null), [])

  const value = useMemo<AccountLanguage>(
    () => ({
      saveStatus: status && status.userId === userId ? status.value : null,
      clearSaveStatus,
      choose,
      retryLanguage,
    }),
    [status, userId, clearSaveStatus, choose, retryLanguage],
  )

  return (
    <AccountLanguageContext.Provider value={value}>
      {children}
    </AccountLanguageContext.Provider>
  )
}
