/** Eager build-time registry for scene object art. No runtime fetch:
 *  `import.meta.glob` resolves at build, so art ships in the bundle and
 *  works offline. Raw markup is inlined by consumers, which is what lets
 *  the SVGs reference CSS token variables. */
const artModules = import.meta.glob<string>('./art/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
})

const byFile = new Map<string, string>()
for (const [path, raw] of Object.entries(artModules)) {
  byFile.set(path.split('/').pop() ?? path, raw)
}

/** `art` filename from the manifest (e.g. "tree.svg") → raw SVG markup. */
export function getSceneArt(file: string): string | undefined {
  return byFile.get(file)
}
