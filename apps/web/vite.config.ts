import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { buildInfo } from './scripts/build-info.mjs'
import {
  e2eFileValues,
  planBuild,
  RELEASE_COMMAND_ONLY,
  writesInto,
} from './scripts/release-env.mjs'

const appDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(({ command, mode }) => {
  // OPS-3: no build reads a .env file; a deployable build takes only the checked release variables.
  const plan = planBuild({ command, mode, env: process.env })
  if (plan.e2e) Object.assign(process.env, e2eFileValues(appDir, process.env))
  if (command === 'build' && !plan.e2e && !plan.release)
    console.warn(
      '[wonder] plain build: no .env file and no VITE_ variable is read, so the app has no data source. ' +
        'Deployable builds: npm run build:release.',
    )
  return {
    ...(plan.readEnvFiles ? {} : { envDir: false as const }),
    envPrefix: 'VITE_',
    server: {
      fs: {
        // repo-root content/ and supabase/ (migrations + seed used by the local data source) sit outside the Vite root
        allow: [
          fileURLToPath(new URL('../../content', import.meta.url)),
          fileURLToPath(new URL('../../supabase', import.meta.url)),
          // the in-browser database's engine and data files (PGlite), which `npm run dev` fetches by path
          fileURLToPath(new URL('../../node_modules', import.meta.url)),
        ],
      },
    },
    plugins: [
      {
        name: 'wonder-output-guard',
        apply: 'build',
        configResolved(config) {
          const out = resolve(config.root, config.build.outDir)
          const intoDist = [config.root, appDir].some((dir) =>
            writesInto(out, resolve(dir, 'dist')),
          )
          // The test build ships the in-browser database: it must not land where releases are taken from.
          if (plan.e2e && intoDist)
            throw new Error(
              'The e2e build must not write to "dist" or below it. Use --outDir dist-e2e.',
            )
          // A release build writes only where npm run build:release will check it before publishing.
          const staging = process.env.WONDER_RELEASE_OUTDIR
          if (
            plan.release &&
            (!staging || out !== resolve(staging) || intoDist)
          )
            throw new Error(RELEASE_COMMAND_ONLY)
        },
      },
      buildInfo({ env: process.env, release: plan.release }),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
        manifest: {
          name: 'WONDER',
          short_name: 'WONDER',
          description:
            'A safe, magical, multilingual universe of stories, songs, games and discoveries for children.',
          start_url: '/',
          display: 'standalone',
          background_color: '#120f33',
          theme_color: '#120f33',
          lang: 'en',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
          navigateFallbackDenylist: [
            /^\/sitemap\.xml$/,
            /^\/robots\.txt$/,
            // Opened in a browser, these must show the served file, not the cached app (OPS-4).
            /^\/health\.json$/,
            /^\/version\.json$/,
          ],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
      }),
    ],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
    },
  }
})
