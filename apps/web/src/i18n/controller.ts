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

  return {
    request,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
