import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { resolve } from 'node:path'

/** Starts Digital Next in background mode: no Dock icon, no focus change. */
export async function launch(): Promise<{ app: ElectronApplication; win: Page }> {
  const app = await electron.launch({
    ...(process.env.DN_APP ? { executablePath: process.env.DN_APP, args: [] } : { args: [resolve(__dirname, '..')] }),
    env: { ...process.env, DN_BACKGROUND: '1' },
  })
  const win = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1300, 820))
  await win.locator('.app[data-ready="true"]').waitFor()
  return { app, win }
}

export function command(app: ElectronApplication, id: string, arg?: unknown): Promise<void> {
  return app.evaluate(({ BrowserWindow }, [i, a]) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', i, a), [id, arg] as const)
}

/** Screen position of a pin, computed from the document state and the canvas view. */
export async function pin(win: Page, element: number, pinIndex: number): Promise<{ x: number; y: number }> {
  const box = (await win.locator('.canvas').boundingBox())!
  const p = await win.evaluate(
    ([e, i]) => {
      type S = { activeId: number; docs: { id: number; view: { x: number; y: number; scale: number }; snapshot: { elements: { pins: number[][] }[] } }[] }
      const s = (window as unknown as { __dnState: () => S }).__dnState()
      const d = s.docs.find((x) => x.id === s.activeId)!
      const pt = d.snapshot.elements[e].pins[i]
      return { x: pt[0] * d.view.scale + d.view.x, y: pt[1] * d.view.scale + d.view.y }
    },
    [element, pinIndex] as const,
  )
  return { x: box.x + p.x, y: box.y + p.y }
}
export async function drag(win: Page, a: { x: number; y: number }, b: { x: number; y: number }): Promise<void> {
  await win.mouse.move(a.x, a.y)
  await win.mouse.down()
  await win.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
  await win.mouse.move(b.x, b.y, { steps: 4 })
  await win.mouse.up()
}

/** Quits without the unsaved-changes dialog. */
export async function quit(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {})
}
