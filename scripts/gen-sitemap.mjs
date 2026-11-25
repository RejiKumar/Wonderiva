// Generates apps/web/public/sitemap.xml + robots.txt (SEO-1).
// Usage: SITE_URL=https://example.org node scripts/gen-sitemap.mjs
// Source of slugs: supabase/seed/catalogue.mjs (sample catalogue). For a live catalogue, regenerate
// from the published rows (see docs/deployment.md "Sitemap").
import { writeFileSync } from 'node:fs'
import { items } from '../supabase/seed/catalogue.mjs'

const site = (process.env.SITE_URL ?? 'https://wonderiva.example').replace(/\/$/, '')
const langs = ['en', 'ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh']
const sectionOf = { story: 'stories', song: 'songs', game: 'games', discovery: 'explore', activity: 'create', memory: 'memories' }
const countries = ['IN', 'JP', 'CN', 'EG', 'KE', 'ES', 'FR', 'MX', 'BR', 'PE', 'AU', 'IS']

const paths = [
  '',
  '/stories',
  '/songs',
  '/games',
  '/explore',
  '/create',
  '/memories',
  '/search',
  '/parents',
  ...countries.map((c) => `/explore/country/${c}`),
  ...items.map((i) => `/${sectionOf[i.type]}/${i.slug}`),
]

const esc = (s) => s.replace(/&/g, '&amp;')
const urls = []
for (const p of paths) {
  for (const l of langs) {
    const alts = [...langs.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${esc(`${site}/${x}${p}`)}"/>`), `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(`${site}/en${p}`)}"/>`].join('')
    urls.push(`<url><loc>${esc(`${site}/${l}${p}`)}</loc>${alts}</url>`)
  }
}
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
writeFileSync(new URL('../apps/web/public/sitemap.xml', import.meta.url), xml)
writeFileSync(
  new URL('../apps/web/public/robots.txt', import.meta.url),
  `User-agent: *\nAllow: /\nDisallow: /*/admin\nDisallow: /parent\nSitemap: ${site}/sitemap.xml\n`,
)
console.log(`sitemap.xml: ${urls.length} urls for ${site}`)
