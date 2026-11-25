// Generates original SVG thumbnails (no third-party art) into apps/web/public/thumbs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { items } from '../supabase/seed/catalogue.mjs'
const dir = new URL('../apps/web/public/thumbs/', import.meta.url)
mkdirSync(dir, { recursive: true })
for (const it of items) {
  const h = it.hue, h2 = (h + 40) % 360
  const stars = Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 220}" r="${1 + (i % 3)}" fill="#fff" opacity=".6"/>`).join('')
  writeFileSync(new URL(`${it.slug}.svg`, dir), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 70% 62%)"/><stop offset="1" stop-color="hsl(${h2} 65% 40%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>${stars}<circle cx="320" cy="70" r="46" fill="#fff" opacity=".18"/><text x="200" y="185" font-size="120" text-anchor="middle" font-family="Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif">${it.emoji}</text></svg>`)
}
console.log(`thumbs: ${items.length}`)
