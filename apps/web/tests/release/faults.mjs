// Test support only, loaded with `node --import` into the release script: makes it die, throw or meet a
// cross-device rename at a chosen point, so that interrupted runs can be checked without timing.
import { createRequire, syncBuiltinESMExports } from 'node:module'

const require = createRequire(import.meta.url)
const childProcess = require('node:child_process')
const fs = require('node:fs')
const fault = process.env.RELEASE_TEST_FAULT ?? ''

const spawnSync = childProcess.spawnSync
let steps = 0
childProcess.spawnSync = (...args) => {
  const result = spawnSync(...args)
  steps += 1
  // step 1 is the build, step 2 the weight budget
  if (fault === `die-after-step-${steps}`) process.kill(process.pid, 'SIGKILL')
  if (fault === `throw-after-step-${steps}`) throw new Error('injected fault')
  // something else writes to the output while the release is being checked
  if (fault === 'foreign-output-after-checks' && steps === 2)
    foreignOutput({ 'index.html': 'unchecked' })
  if (fault === 'sources-appear-after-checks' && steps === 2)
    foreignOutput({ 'package.json': '{}' })
  return result
}
function foreignOutput(files) {
  const out = process.env.RELEASE_TEST_OUT
  fs.mkdirSync(`${out}/assets`, { recursive: true })
  for (const [name, text] of Object.entries({
    ...files,
    'assets/foreign.js': 'unchecked',
  }))
    fs.writeFileSync(`${out}/${name}`, text)
}

const renameSync = fs.renameSync
let renamed = false
fs.renameSync = (...args) => {
  if (fault.startsWith('cross-device') && !renamed) {
    renamed = true
    // the output appears between its removal and the copy
    if (fault === 'cross-device-foreign-output') foreignOutput({})
    throw Object.assign(new Error('injected EXDEV'), { code: 'EXDEV' })
  }
  return renameSync(...args)
}
const copyFileSync = fs.copyFileSync
fs.copyFileSync = (...args) => {
  // the fallback copy has done everything but index.html
  if (
    fault === 'cross-device-die-before-index' &&
    String(args[1]).endsWith('index.html.partial')
  )
    process.kill(process.pid, 'SIGKILL')
  return copyFileSync(...args)
}
syncBuiltinESMExports()
