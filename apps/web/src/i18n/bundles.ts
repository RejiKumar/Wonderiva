// English is bundled; every other language is a lazily loaded chunk (NFR-1).
const chunks = import.meta.glob<unknown>(
  ['./locales/*/common.json', '!./locales/en/common.json'],
  { import: 'default' },
)
// The same bundles as plain files, for retrying after a failed import.
const files = import.meta.glob<string>(
  ['./locales/*/common.json', '!./locales/en/common.json'],
  { query: '?url', import: 'default', eager: true },
)

const byCode = <T>(found: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(found).map(([path, value]) => [path.split('/')[2]!, value]),
  )

/**
 * Normally the chunk is imported (precached by the service worker). Some engines remember a failed module
 * import until the page is reloaded, and some make a second import of a module still on its way wait for the
 * first, so after a failure, or beside an import that has not ended, the file is fetched instead (I18N-9 A-5).
 */
export function createBundleSource(
  chunkByCode: Record<string, () => Promise<unknown>>,
  fileByCode: Record<string, string>,
  // Not the HTTP cache: a request for a file already on its way may be made to wait for it.
  fetchFile: (url: string) => Promise<Response> = (url) =>
    fetch(url, { cache: 'no-store' }),
) {
  const failed = new Set<string>()
  const importing = new Set<string>()
  return {
    async load(code: string): Promise<unknown> {
      const chunk = chunkByCode[code]
      const file = fileByCode[code]
      if (!chunk || !file) throw new Error(`no language bundle: ${code}`)
      if (!failed.has(code) && !importing.has(code)) {
        importing.add(code)
        try {
          return await chunk()
        } catch (error) {
          failed.add(code)
          throw error
        } finally {
          importing.delete(code)
        }
      }
      const response = await fetchFile(file)
      if (!response.ok) throw new Error(`language file: ${response.status}`)
      const bundle: unknown = await response.json()
      // A host that answers a missing file with a page must not become an empty interface.
      if (typeof bundle !== 'object' || bundle === null || !('nav' in bundle))
        throw new Error('language file: not a bundle')
      return bundle
    },
  }
}

/** Where the controller gets a language bundle from. Tests replace `load` to control ordering. */
export const bundleSource = createBundleSource(byCode(chunks), byCode(files))
