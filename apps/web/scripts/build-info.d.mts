import type { Plugin } from 'vite'
import type { Env, Release, ReleaseTarget } from './release-env.mjs'

export function decideCommit(input: {
  declared: string | null
  head: string | null
  dirty: boolean | null
  target: ReleaseTarget | null
  files?: string[]
}): { commit: string; uncommittedChanges: boolean | null }
export function readTree(
  root: string,
  env: Env,
): { head: string | null; files: string[] | null; unreadable: boolean }
export function readCommit(
  root: string,
  env: Env,
  target: ReleaseTarget | null,
): {
  commit: string
  uncommittedChanges: boolean | null
  files: string[]
  listed: string
}
export function buildInfo(input: { env: Env; release: Release | null }): Plugin
