import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { resolve } from 'node:path'

/** Starts Digital Next in background mode: no Dock icon, no focus change. `env` adds test settings. */
export async function launch(env: Record<string, string> = {}): Promise<{ app: ElectronApplication; win: Page }> {
  const app = await electron.launch({
    ...(process.env.DN_APP ? { executablePath: process.env.DN_APP, args: [] } : { args: [resolve(__dirname, '..')] }),
    env: { ...process.env, ...env, DN_BACKGROUND: '1' },
  })
  const win = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1300, 820))
  await win.locator('.app[data-ready="true"]').waitFor()
  return { app, win }
}

type CommandCount = { __dnCommandsDone: () => number }

/**
 * Sends a menu command to the editor window, as the application menu does, and waits until the
 * app has finished its work for it. Commands that wait for a system dialog never finish here.
 */
export async function command(app: ElectronApplication, id: string, arg?: unknown): Promise<void> {
  // the editor window is the one without "#settings" in its address
  const win = app.windows().find((w) => !w.url().includes('#settings'))!
  const before = await win.evaluate(() => (window as unknown as CommandCount).__dnCommandsDone())
  await app.evaluate(
    ({ BrowserWindow }, [i, a]) =>
      BrowserWindow.getAllWindows()
        .find((w) => !w.webContents.getURL().includes('#settings'))!
        .webContents.send('menu:command', i, a),
    [id, arg] as const,
  )
  await win.waitForFunction((n) => (window as unknown as CommandCount).__dnCommandsDone() > n, before)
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

/** Index of the first element with the given name and optional label in the active document. */
export async function elementIndex(win: Page, name: string, label?: string): Promise<number> {
  return win.evaluate(
    ([n, l]) => {
      type S = { activeId: number; docs: { id: number; snapshot: { elements: { name: string; label?: string }[] } }[] }
      const s = (window as unknown as { __dnState: () => S }).__dnState()
      const d = s.docs.find((x) => x.id === s.activeId)!
      return d.snapshot.elements.findIndex((e) => e.name === n && (l === undefined || e.label === l))
    },
    [name, label] as const,
  )
}

/** Clicks the center of an element. */
export async function clickElement(win: Page, index: number): Promise<void> {
  const b = (await win.locator('.elements > g').nth(index).boundingBox())!
  await win.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}
