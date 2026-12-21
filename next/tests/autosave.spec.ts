import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { command, launch, quit } from './app'

const EXAMPLE = resolve(__dirname, '../../src/main/dig/nmos/inverterNmos.dig')
/** Long enough that only a flush (focus loss, closing) can save within a test. */
const NEVER = { DN_AUTO_SAVE_DELAY_MS: '600000' }

/** A copy of a small example in a new temporary folder. */
function tempCircuit(): string {
  const file = join(mkdtempSync(join(tmpdir(), 'dn-autosave-')), 'Inverter.dig')
  copyFileSync(EXAMPLE, file)
  return file
}

async function open(app: ElectronApplication, win: Page, path: string): Promise<void> {
  await command(app, 'openPath', path)
  await expect(win.locator('.tab.active')).toHaveAttribute('title', path)
}

/** Changes the active circuit: select all, rotate. */
async function edit(app: ElectronApplication): Promise<void> {
  await command(app, 'selectAll')
  await command(app, 'rotate')
}

const read = (file: string): string => readFileSync(file, 'utf8')
const tab = (win: Page) => win.locator('.tab.active')
const autoSaveChecked = (app: ElectronApplication): Promise<boolean | undefined> =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('autoSave')?.checked)

test('auto save writes a changed file and can be turned off', async () => {
  const file = tempCircuit()
  const original = read(file)
  const { app, win } = await launch()
  await expect.poll(() => autoSaveChecked(app)).toBe(true)
  await open(app, win, file)

  // On: the file gets the change and the tab is clean.
  await edit(app)
  await expect.poll(() => read(file)).not.toBe(original)
  await expect(tab(win)).not.toHaveClass(/modified/)
  const saved = read(file)

  // Off: the change stays unsaved.
  await command(app, 'autoSave')
  await expect.poll(() => autoSaveChecked(app)).toBe(false)
  await edit(app)
  await expect(tab(win)).toHaveClass(/modified/)
  await win.waitForTimeout(2000)
  await expect(tab(win)).toHaveClass(/modified/)
  expect(read(file)).toBe(saved)

  // On again: the waiting change is saved.
  await command(app, 'autoSave')
  await expect.poll(() => read(file)).not.toBe(saved)
  await expect(tab(win)).not.toHaveClass(/modified/)
  await quit(app)
})

test('auto save saves at once when the window loses the focus or the tab closes', async () => {
  const file = tempCircuit()
  const original = read(file)
  const { app, win } = await launch(NEVER)
  await open(app, win, file)

  await edit(app)
  await expect(tab(win)).toHaveClass(/modified/)
  await win.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect.poll(() => read(file)).not.toBe(original)
  await expect(tab(win)).not.toHaveClass(/modified/)

  // Closing saves without the unsaved-changes question (which would block this test).
  const saved = read(file)
  await edit(app)
  await expect(tab(win)).toHaveClass(/modified/)
  await command(app, 'closeTab')
  await expect(win.locator('.tab')).toHaveCount(0)
  expect(read(file)).not.toBe(saved)
  await quit(app)
})

test('auto save waits while the circuit simulates', async () => {
  const file = tempCircuit()
  const original = read(file)
  const { app, win } = await launch()
  await open(app, win, file)
  await command(app, 'autoSave')
  await edit(app)
  await expect(tab(win)).toHaveClass(/modified/)
  await command(app, 'simStart')
  await expect(win.locator('.simbar')).toBeVisible()
  await command(app, 'autoSave')
  await win.waitForTimeout(2000)
  expect(read(file)).toBe(original)

  await command(app, 'simStop')
  await expect.poll(() => read(file)).not.toBe(original)
  await expect(tab(win)).not.toHaveClass(/modified/)
  await quit(app)
})

test('auto save does not overwrite a change made by another program', async () => {
  const file = tempCircuit()
  const { app, win } = await launch()
  await open(app, win, file)

  const external = read(file).replace('</circuit>', '<!-- other program --></circuit>')
  writeFileSync(file, external)
  const later = new Date(Date.now() + 5000)
  utimesSync(file, later, later)

  await edit(app)
  await expect(win.locator('.toast.error')).toBeVisible()
  await expect(tab(win)).toHaveClass(/modified/)
  // Further changes do not try again.
  await edit(app)
  await win.waitForTimeout(1500)
  await expect(win.locator('.toast.error')).toHaveCount(1)
  expect(read(file)).toBe(external)

  // "Save" overwrites it on purpose.
  await command(app, 'save')
  await expect(tab(win)).not.toHaveClass(/modified/)
  expect(read(file)).not.toBe(external)
  await quit(app)
})

test('auto save never writes into the bundled examples', async () => {
  const stamp = statSync(EXAMPLE).mtimeMs
  const { app, win } = await launch()
  await open(app, win, EXAMPLE)
  await edit(app)
  await expect(tab(win)).toHaveClass(/modified/)
  await win.waitForTimeout(2000)
  await expect(tab(win)).toHaveClass(/modified/)
  expect(statSync(EXAMPLE).mtimeMs).toBe(stamp)
  await quit(app)
})

const revertEnabled = (app: ElectronApplication): Promise<boolean | undefined> =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('revertToOpened')?.enabled)

test('revert to the opened version after auto save, and undo it', async () => {
  const file = tempCircuit()
  const { app, win } = await launch()
  // A file in the current format: Digital Next writes older formats in the current one.
  const example = read(file)
  await open(app, win, file)
  await edit(app)
  await expect.poll(() => read(file)).not.toBe(example)
  await command(app, 'closeTab')
  await expect(win.locator('.tab')).toHaveCount(0)
  const original = read(file)
  await open(app, win, file)
  await expect.poll(() => revertEnabled(app)).toBe(false)

  await edit(app)
  await expect.poll(() => read(file)).not.toBe(original)
  const edited = read(file)
  await expect.poll(() => revertEnabled(app)).toBe(true)

  // The opened version comes back and auto save writes it.
  await command(app, 'revertToOpened')
  await expect(win.locator('.toast.info')).toBeVisible()
  await expect.poll(() => read(file)).toBe(original)

  // Undo brings the change back.
  await command(app, 'undo')
  await expect.poll(() => read(file)).toBe(edited)
  await quit(app)
})
