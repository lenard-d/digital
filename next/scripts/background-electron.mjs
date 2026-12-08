// Marks an Electron app bundle as a background app (LSUIElement), so automated runs never
// take the focus or show a Dock icon. Default: the development Electron in node_modules.
// Usage: node scripts/background-electron.mjs [path/to/Some.app]
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const bundle = process.argv[2] ?? resolve(import.meta.dirname, '../node_modules/electron/dist/Electron.app')
const plist = join(bundle, 'Contents', 'Info.plist')
try {
  execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Set :LSUIElement true', plist])
} catch {
  execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Add :LSUIElement bool true', plist])
}
execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle])
console.log('background app:', bundle)
