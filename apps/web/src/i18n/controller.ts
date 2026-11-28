/**
 * I18N-9: the single owner of the interface language. Every screen asks here; only the most recent request
 * may change what is shown, whatever order the downloads finish in.
 */
export type LanguageOutcome = 'applied' | 'superseded' | 'failed'

export interface LanguageState {
  /** What was asked for last. */
  requested: string
  /** What the interface is showing: always a language whose bundle is loaded. */
  shown: string
  status: 'idle' | 'loading' | 'failed'
}

export interface LanguageRequest {
  /** Never rejects: a failed download is an outcome. */
  done: Promise<LanguageOutcome>
  /** False once a newer request has replaced this one. */
  isLatest: () => boolean
}

export interface LanguageHost {
  isLoaded: (code: string) => boolean
  load: (code: string) => Promise<unknown>
  add: (code: string, bundle: unknown) => void
  /** Switches text, document language, direction and font together. */
  show: (code: string) => void
}

export function createLanguageController(host: LanguageHost, initial: string) {
  let state: LanguageState = {
    requested: initial,
    shown: initial,
    status: 'idle',
  }
  let latest = 0
  let current: { code: string; request: LanguageRequest } | null = null
  /** Counts what requests have put on screen, so an older fallback cannot cover it. */
  let appearances = 0
  let fallbacks = 0
  const downloads = new Map<string, Promise<void>>()
  const listeners = new Set<() => void>()

  function set(next: LanguageState) {
    state = next
    listeners.forEach((listener) => listener())
  }

  /** One download per language at a time. A failure is forgotten, so it can be tried again. */
  function download(code: string): Promise<void> {
    let running = downloads.get(code)
    if (!running) {
      running = host
        .load(code)
        .then((bundle) => host.add(code, bundle))
        .finally(() => downloads.delete(code))
      downloads.set(code, running)
    }
    return running
  }

  function request(code: string): LanguageRequest {
    // Asking again for what is already on its way, or already shown, is not a new request.
    const repeated =
      current?.code === code &&
      (state.status === 'loading' ||
        (state.status === 'idle' && host.isLoaded(code)))
    if (repeated) return current!.request

    const ticket = ++latest
    const isLatest = () => ticket === latest
    const show = (): LanguageOutcome => {
      host.show(code)
      appearances++
      set({ requested: code, shown: code, status: 'idle' })
      return 'applied'
    }

    let done: Promise<LanguageOutcome>
    if (host.isLoaded(code)) done = Promise.resolve(show())
    else {
      set({ requested: code, shown: state.shown, status: 'loading' })
      done = download(code).then(
        () => (isLatest() ? show() : 'superseded'),
        () => {
          if (!isLatest()) return 'superseded'
          set({ requested: code, shown: state.shown, status: 'failed' })
          return 'failed'
        },
      )
    }
    const next = { done, isLatest }
    current = { code, request: next }
    return next
  }

  /**
   * Puts a fallback back on screen (A-8). It is not a new request: a newer download keeps going and its
   * failure stays reported. It gives way to any later fallback and to anything a request has shown since.
   */
  function restore(code: string): Promise<LanguageOutcome> {
    const asked = latest
    const turn = ++fallbacks
    const seen = appearances
    const stale = () =>
      asked !== latest || turn !== fallbacks || seen !== appearances
    /** Nothing newer is waiting to be shown or reported. */
    const settled = () =>
      state.status === 'idle' ||
      (state.status === 'failed' && state.requested === code)

    const apply = (): LanguageOutcome => {
      if (stale()) return 'superseded'
      if (state.shown !== code) host.show(code)
      if (!settled()) set({ ...state, shown: code })
      else {
        current = null
        set({ requested: code, shown: code, status: 'idle' })
      }
      return 'applied'
    }

    if (host.isLoaded(code)) return Promise.resolve(apply())
    return download(code).then(apply, () => {
      if (stale()) return 'superseded'
      if (settled()) {
        current = null
        set({ requested: code, shown: state.shown, status: 'failed' })
      }
      return 'failed'
    })
  }

  return {
    request,
    restore,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
