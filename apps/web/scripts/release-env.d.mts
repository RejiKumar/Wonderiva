export type ReleaseTarget = 'staging' | 'production'
export interface Release {
  target: ReleaseTarget
  projectRef: string
  url: string
  anonKey: string
}
export type Env = Record<string, string | undefined>
export const RELEASE_TARGETS: ReleaseTarget[]
export const RELEASE_VARIABLES: string[]
export const PROJECT_REF_RE: RegExp
export class BuildEnvError extends Error {}
export function viteVariableNames(env: Env): string[]
export function jwtClaims(token: string): Record<string, unknown> | null
export function publicKeyProblem(value: string, ref: string): string | null
export function validateReleaseEnv(env: Env): {
  errors: string[]
  release: Release | null
}
export function releaseErrorText(errors: string[]): string
export const MIGRATION_VARIABLE: string
export function newestMigration(directory: string): string | null
export function migrationProblem(env: Env, newest: string | null): string | null
export const RELEASE_COMMAND_ONLY: string
export function comparablePath(path: string): string
export function writesInto(outDir: string, directory: string): boolean
export function planBuild(input: {
  command: 'build' | 'serve'
  mode: string
  env: Env
}): { readEnvFiles: boolean; e2e: boolean; release: Release | null }
export function e2eFileValues(appDir: string, env: Env): Record<string, string>
