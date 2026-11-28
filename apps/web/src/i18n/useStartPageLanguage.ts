import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAccountLanguage } from './accountLanguageContext'

/** Marks the history entry that `/` created, so its language may still be corrected. */
export const FROM_START = { fromStart: true }
/** Marks that move: it is the same page, not somewhere the reader asked to go. */
export const CORRECTION = { correction: true }

/**
 * `/` opens at once in the best language known. When the account answers, that one entry is moved to the
 * saved language, unless the reader has already gone elsewhere. An address anyone asked for is never changed.
 */
export function useStartPageLanguage(ui: string) {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const { start, settled } = useAccountLanguage()
  const fromStart = !!(state as Partial<typeof FROM_START> | null)?.fromStart

  useEffect(() => {
    if (!fromStart || !settled) return
    const rest = pathname.replace(`/${ui}`, '')
    navigate(`/${start}${rest}${search}`, {
      replace: true,
      state: CORRECTION,
    })
  }, [fromStart, settled, start, ui, pathname, search, navigate])
}
