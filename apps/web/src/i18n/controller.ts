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
  let current: {
    code: string
    request: LanguageRequest
    wanted: (() => boolean) | undefined
  } | null = null
  /** Counts what requests have put on screen, so an older fallback cannot cover it. */
  let appearances = 0
  let fallbacks = 0
  const downloads = new Map<string, Promise<void>>()
  const listeners = new Set<() => void>()

  function set(next: LanguageState) {
    state = next
    listeners.forEach((listener) => listener())
  }

  /**
   * The download under way for a language, shared by whoever waits for it. A failure is forgotten, so it can be
   * tried again. A download may also never end (I18N-9 A-5): `again` starts a further attempt beside it.
   * Whichever arrives first serves; the newest attempt decides a failure.
   */
  function download(code: string, again: boolean): Promise<void> {
    const earlier = downloads.get(code)
    if (earlier && !again) return earlier
    const attempt = host.load(code).then((bundle) => host.add(code, bundle))
    const running = earlier
      ? new Promise<void>((resolve, reject) => {
          earlier.then(resolve, () => undefined)
          attempt.then(resolve, reject)
        })
      : attempt
    downloads.set(code, running)
    const forget = () => {
      if (downloads.get(code) === running) downloads.delete(code)
    }
    running.then(forget, forget)
    return running
  }

  /**
   * `wanted` is asked when a download ends: a request nobody wants any more changes nothing (A-7). A request
   * made without it is wanted for as long as it is the latest.
   */
  function request(code: string, wanted?: () => boolean): LanguageRequest {
    // Asking again for what is already on its way, or already shown, is not a new request.
    const repeated =
      current?.code === code &&
      (state.status === 'loading' ||
        (state.status === 'idle' && host.isLoaded(code)))
    if (repeated) {
      // Someone who wants it whatever happens has joined.
      if (!wanted) current!.wanted = undefined
      return current!.request
    }

    const ticket = ++latest
    const isLatest = () => ticket === latest
    const show = (): LanguageOutcome => {
      host.show(code)
      appearances++
      set({ requested: code, shown: code, status: 'idle' })
      return 'applied'
    }

    /** True if this request may no longer say how it ended. One nobody wants any more is withdrawn. */
    const over = () => {
      if (!isLatest()) return true
      const asking = current?.wanted
      if (!asking || asking()) return false
      latest++
      current = null
      set({ requested: state.shown, shown: state.shown, status: 'idle' })
      return true
    }

    let done: Promise<LanguageOutcome>
    if (host.isLoaded(code)) done = Promise.resolve(show())
    else {
      set({ requested: code, shown: state.shown, status: 'loading' })
      done = download(code, true).then(
        () => (over() ? 'superseded' : show()),
        () => {
          if (over()) return 'superseded'
          set({ requested: code, shown: state.shown, status: 'failed' })
          return 'failed'
        },
      )
    }
    const next = { done, isLatest }
    current = { code, request: next, wanted }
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
    return download(code, false).then(apply, () => {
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
