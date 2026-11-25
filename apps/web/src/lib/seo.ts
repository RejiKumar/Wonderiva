import { useEffect } from 'react'
import { LANGUAGES } from '../i18n/languages'

export interface SeoInput {
  title: string
  description?: string
  /** path WITHOUT the language prefix, e.g. "/stories/the-crow" */
  path: string
  ui: string
  jsonLd?: Record<string, unknown>
  noindex?: boolean
}

function upsert(
  selector: string,
  create: () => HTMLElement,
  set: (el: HTMLElement) => void,
): void {
  let el = document.head.querySelector<HTMLElement>(selector)
  if (!el) {
    el = create()
    document.head.appendChild(el)
  }
  set(el)
}

/** Client-side SEO (SEO-1): title, description, canonical, hreflang, JSON-LD, robots. */
export function applySeo(
  { title, description, path, ui, jsonLd, noindex }: SeoInput,
  origin = window.location.origin,
): void {
  document.title = `${title} · WONDERIVA`
  upsert(
    'meta[name="description"]',
    () =>
      Object.assign(document.createElement('meta'), { name: 'description' }),
    (el) => el.setAttribute('content', description ?? ''),
  )
  upsert(
    'meta[name="robots"]',
    () => Object.assign(document.createElement('meta'), { name: 'robots' }),
    (el) => el.setAttribute('content', noindex ? 'noindex' : 'index,follow'),
  )
  upsert(
    'link[rel="canonical"]',
    () => Object.assign(document.createElement('link'), { rel: 'canonical' }),
    (el) => el.setAttribute('href', `${origin}/${ui}${path}`),
  )
  document.head
    .querySelectorAll('link[rel="alternate"][data-wv]')
    .forEach((n) => n.remove())
  for (const l of [...LANGUAGES.map((x) => x.code), 'x-default']) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.setAttribute('hreflang', l)
    link.setAttribute(
      'href',
      `${origin}/${l === 'x-default' ? 'en' : l}${path}`,
    )
    link.dataset.wv = '1'
    document.head.appendChild(link)
  }
  document.head.querySelector('script[data-wv-jsonld]')?.remove()
  if (jsonLd) {
    const s = document.createElement('script')
    s.type = 'application/ld+json'
    s.dataset.wvJsonld = '1'
    s.textContent = JSON.stringify(jsonLd)
    document.head.appendChild(s)
  }
}

export function useSeo(input: SeoInput): void {
  const { title, description, path, ui, noindex } = input
  const ld = input.jsonLd ? JSON.stringify(input.jsonLd) : ''
  useEffect(() => {
    applySeo({
      title,
      description,
      path,
      ui,
      noindex,
      jsonLd: ld ? (JSON.parse(ld) as Record<string, unknown>) : undefined,
    })
  }, [title, description, path, ui, noindex, ld])
}
