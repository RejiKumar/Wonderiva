import type { Env, Release } from './release-env.mjs'

export function verifyBundle(input: {
  distDir: string
  release: Release
  env?: Env
}): string[]
