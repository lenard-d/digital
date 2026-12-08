// Launches the built app and runs steps. Used for screenshots and smoke checks.
// Usage: node scripts/shot.mjs <out-dir> step...
//   open:<file>  cmd:<command-id>  wait:<ms>  shot:<name>  theme:<light|dark>
//   click:<x>,<y>  dblclick:<x>,<y>  drag:<x1>,<y1>,<x2>,<y2>  key:<key>  type:<text>  size:<w>x<h>
import { _electron as electron } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const [outDir = 'shots', ...steps] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })
const app = await electron.launch({
  ...(process.env.DN_APP ? { executablePath: process.env.DN_APP, args: [] } : { args: ['.'] }), env: { ...process.env, DN_BACKGROUND: '1' } })
const win = await app.firstWindow()
app.process().stderr?.on('data', (d) => process.env.DN_DEBUG && process.stderr.write(d))
win.on('console', (m) => process.env.DN_DEBUG && console.log('[renderer]', m.text()))
await win.waitForTimeout(1200)
const send = (id, arg) =>
  app.evaluate(({ BrowserWindow }, [i, a]) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', i, a), [id, arg])
for (const step of steps) {
  const [op, ...rest] = step.split(':')
  const arg = rest.join(':')
  const nums = arg.split(',').map(Number)
  switch (op) {
    case 'open': await send('openPath', resolve('..', arg)); await win.waitForTimeout(1200); break
    case 'cmd': await send(arg); await win.waitForTimeout(500); break
    case 'wait': await win.waitForTimeout(Number(arg)); break
    case 'theme': await app.evaluate(({ nativeTheme }, th) => { nativeTheme.themeSource = th }, arg); await win.waitForTimeout(300); break
    case 'size': {
      const [w, h] = arg.split('x').map(Number)
      await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [w, h])
      await win.waitForTimeout(400)
      break
    }
    case 'click': await win.mouse.click(nums[0], nums[1]); await win.waitForTimeout(300); break
    case 'dblclick': await win.mouse.dblclick(nums[0], nums[1]); await win.waitForTimeout(300); break
    case 'drag':
      await win.mouse.move(nums[0], nums[1])
      await win.mouse.down()
      await win.mouse.move((nums[0] + nums[2]) / 2, (nums[1] + nums[3]) / 2, { steps: 5 })
      await win.mouse.move(nums[2], nums[3], { steps: 5 })
      await win.mouse.up()
      await win.waitForTimeout(400)
      break
    case 'key': await win.keyboard.press(arg); await win.waitForTimeout(300); break
    case 'type': await win.keyboard.type(arg); await win.waitForTimeout(300); break
    case 'shot': await win.screenshot({ path: `${outDir}/${arg}.png` }); break
  }
}
await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {})
