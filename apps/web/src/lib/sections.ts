import type { ContentType } from '../content/types'

/** Route segment ⇄ content type. Every visible nav item maps to one of these or a static page (MOD-HOME). */
export const SECTIONS = [
  { path: 'stories', type: 'story', nav: 'stories' },
  { path: 'songs', type: 'song', nav: 'songs' },
  { path: 'games', type: 'game', nav: 'games' },
  { path: 'explore', type: 'discovery', nav: 'explore' },
  { path: 'create', type: 'activity', nav: 'create' },
  { path: 'memories', type: 'memory', nav: 'memories' },
] as const satisfies readonly { path: string; type: ContentType; nav: string }[]

export type SectionPath = (typeof SECTIONS)[number]['path']

export const sectionForType = (type: ContentType) =>
  SECTIONS.find((s) => s.type === type)
export const sectionForPath = (path: string | undefined) =>
  SECTIONS.find((s) => s.path === path)

export const itemPath = (
  ui: string,
  type: ContentType,
  slug: string,
): string => {
  const s = sectionForType(type)
  return `/${ui}/${s ? s.path : 'stories'}/${slug}`
}

/** Regional-indicator flag emoji for an ISO country code. */
export const flagEmoji = (code: string): string =>
  code.length === 2
    ? String.fromCodePoint(
        ...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
      )
    : '🌍'

export function countryName(
  code: string,
  ui: string,
  fallback: string,
): string {
  try {
    return new Intl.DisplayNames([ui], { type: 'region' }).of(code) ?? fallback
  } catch {
    return fallback
  }
}
