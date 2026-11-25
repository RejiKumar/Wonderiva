import { useCallback, useEffect, useState } from 'react'

export interface AsyncState<T> {
  data: T | null
  error: boolean
  /** true only while there is no data yet for the current key */
  loading: boolean
  /** true while re-fetching after reload(); previous data stays visible (stale-while-revalidate) */
  refreshing: boolean
  reload: () => void
}

/** Runs `fn` when `key` changes; exposes loading / error / data for explicit UI states. */
export function useAsync<T>(fn: () => Promise<T>, key: string): AsyncState<T> {
  const [nonce, setNonce] = useState(0)
  const [settled, setSettled] = useState<{
    key: string
    id: string
    data: T | null
    error: boolean
  } | null>(null)
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const id = `${key}#${nonce}`

  useEffect(() => {
    let cancelled = false
    fn().then(
      (data) => !cancelled && setSettled({ key, id, data, error: false }),
      () => !cancelled && setSettled({ key, id, data: null, error: true }),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const sameKey = settled?.key === key ? settled : null
  return {
    data: sameKey?.data ?? null,
    error: sameKey?.error ?? false,
    loading: sameKey === null,
    refreshing: sameKey !== null && sameKey.id !== id,
    reload,
  }
}
