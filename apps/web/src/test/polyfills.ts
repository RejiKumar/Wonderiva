/** jsdom does not implement AnimationEvent; React 19 needs it to dispatch
 *  synthetic onAnimationEnd. Imported first by setup.ts so it runs before
 *  React DOM initialises. */
class AnimationEventPolyfill extends Event {
  readonly animationName: string
  readonly elapsedTime: number
  readonly pseudoElement: string

  constructor(
    type: string,
    init: EventInit & {
      animationName?: string
      elapsedTime?: number
      pseudoElement?: string
    } = {},
  ) {
    super(type, init)
    this.animationName = init.animationName ?? ''
    this.elapsedTime = init.elapsedTime ?? 0
    this.pseudoElement = init.pseudoElement ?? ''
  }
}

if (typeof window !== 'undefined' && !('AnimationEvent' in window)) {
  Object.defineProperty(window, 'AnimationEvent', {
    value: AnimationEventPolyfill,
    writable: true,
    configurable: true,
  })
}

export {}
