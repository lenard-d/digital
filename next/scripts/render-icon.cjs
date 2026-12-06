// Renders build/icon.svg to PNG sizes with Chromium, then builds icon.icns (macOS) and icon.png (Linux).
// Run: npx electron scripts/render-icon.cjs
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')

if (process.platform === 'darwin') app.setActivationPolicy('accessory')
app.whenReady().then(async () => {
  const svg = readFileSync(join(__dirname, '../build/icon.svg'), 'utf8')
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html,' + encodeURIComponent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`))
  await new Promise((r) => setTimeout(r, 300))
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })
  const base = join(__dirname, '../build')
  writeFileSync(join(base, 'icon.png'), img.toPNG())
  const set = join(base, 'icon.iconset')
  mkdirSync(set, { recursive: true })
  for (const s of [16, 32, 128, 256, 512]) {
    writeFileSync(join(set, `icon_${s}x${s}.png`), img.resize({ width: s, quality: 'best' }).toPNG())
    writeFileSync(join(set, `icon_${s}x${s}@2x.png`), img.resize({ width: s * 2, quality: 'best' }).toPNG())
  }
  if (process.platform === 'darwin') execFileSync('iconutil', ['-c', 'icns', set, '-o', join(base, 'icon.icns')])
  app.quit()
})
