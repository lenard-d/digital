// Launches the built app, runs a list of steps and writes screenshots.
// Usage: node scripts/shot.mjs <out-dir> <file.dig> [theme]
import { _electron as electron } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const [outDir = 'shots', file, theme = 'light'] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })
const app = await electron.launch({ args: ['.'], env: { ...process.env, DN_THEME: theme } })
const win = await app.firstWindow()
await win.setViewportSize({ width: 1400, height: 860 }).catch(() => {})
await app.evaluate(({ nativeTheme }, th) => { nativeTheme.themeSource = th }, theme)
await win.waitForTimeout(1500)
if (file) {
  await app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'openPath', f), resolve(file))
  await win.waitForTimeout(1500)
}
await win.screenshot({ path: `${outDir}/main-${theme}.png` })
await app.close()
