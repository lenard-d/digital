import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { command, launch, quit } from './app'

const EXAMPLE = resolve(__dirname, '../../src/main/dig/nmos/inverterNmos.dig')

/** Opens a file and changes it: select all, rotate. */
async function openAndEdit(app: ElectronApplication, win: Page, path: string): Promise<void> {
  await command(app, 'openPath', path)
  await expect(win.locator('.tab.active')).toHaveAttribute('title', path)
  await editActive(app, win)
}

async function editActive(app: ElectronApplication, win: Page): Promise<void> {
  await command(app, 'selectAll')
  await command(app, 'rotate')
  await expect(win.locator('.tab.active')).toHaveClass(/modified/)
}

const autoSaveChecked = (app: ElectronApplication): Promise<boolean | undefined> =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('autoSave')?.checked)

test('auto save writes a changed file and can be turned off', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dn-autosave-'))
  const file = join(dir, 'Inverter.dig')
  copyFileSync(EXAMPLE, file)
  const original = readFileSync(file, 'utf8')

  const { app, win } = await launch()
  await expect.poll(() => autoSaveChecked(app)).toBe(true)

  // On: the tab becomes clean by itself and the file has the change.
  await openAndEdit(app, win, file)
  await expect(win.locator('.tab.active')).not.toHaveClass(/modified/)
  const saved = readFileSync(file, 'utf8')
  expect(saved).not.toBe(original)

  // Off: the change stays unsaved.
  await command(app, 'autoSave')
  await expect.poll(() => autoSaveChecked(app)).toBe(false)
  await editActive(app, win)
  await win.waitForTimeout(2500)
  await expect(win.locator('.tab.active')).toHaveClass(/modified/)
  expect(readFileSync(file, 'utf8')).toBe(saved)

  // On again: the waiting change is saved.
  await command(app, 'autoSave')
  await expect(win.locator('.tab.active')).not.toHaveClass(/modified/)
  const second = readFileSync(file, 'utf8')
  expect(second).not.toBe(saved)

  // Closing right after a change saves without the unsaved-changes question.
  await editActive(app, win)
  await command(app, 'closeTab')
  await expect(win.locator('.tab')).toHaveCount(0)
  expect(readFileSync(file, 'utf8')).not.toBe(second)
  await quit(app)
})

test('auto save saves at once when the window loses the focus', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'dn-autosave-')), 'Inverter.dig')
  copyFileSync(EXAMPLE, file)
  const original = readFileSync(file, 'utf8')
  const { app, win } = await launch()
  await openAndEdit(app, win, file)
  await win.evaluate(() => window.dispatchEvent(new Event('blur')))
  // Well before the 1 s delay.
  await expect(win.locator('.tab.active')).not.toHaveClass(/modified/, { timeout: 500 })
  expect(readFileSync(file, 'utf8')).not.toBe(original)
  await quit(app)
})

test('auto save does not overwrite a change made by another program', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'dn-autosave-')), 'Inverter.dig')
  copyFileSync(EXAMPLE, file)
  const { app, win } = await launch()
  await command(app, 'openPath', file)
  await expect(win.locator('.tab.active')).toHaveAttribute('title', file)

  const external = readFileSync(file, 'utf8').replace('</circuit>', '<!-- other program --></circuit>')
  writeFileSync(file, external)
  const later = new Date(Date.now() + 5000)
  utimesSync(file, later, later)

  await editActive(app, win)
  await expect(win.locator('.toast.error')).toBeVisible()
  await win.waitForTimeout(1500)
  await expect(win.locator('.tab.active')).toHaveClass(/modified/)
  expect(readFileSync(file, 'utf8')).toBe(external)

  // "Save" overwrites it on purpose.
  await command(app, 'save')
  await expect(win.locator('.tab.active')).not.toHaveClass(/modified/)
  expect(readFileSync(file, 'utf8')).not.toBe(external)
  await quit(app)
})

test('auto save never writes into the bundled examples', async () => {
  const stamp = statSync(EXAMPLE).mtimeMs
  const { app, win } = await launch()
  await openAndEdit(app, win, EXAMPLE)
  await win.waitForTimeout(2500)
  await expect(win.locator('.tab.active')).toHaveClass(/modified/)
  expect(statSync(EXAMPLE).mtimeMs).toBe(stamp)
  await quit(app)
})
