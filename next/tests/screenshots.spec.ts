import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { clickElement, command, elementIndex, launch, quit } from './app'

/**
 * The "after" screenshots for docs/screenshots. Same flows and circuit as the
 * original Digital shots (scripts/original-shots). Run with SHOTS=1.
 */
const OUT = resolve(__dirname, '../../docs/screenshots/after')
const DEMO = resolve(__dirname, '../../docs/demo/Mehrheit.dig')

for (const theme of ['light', 'dark'] as const) {
  test(`flows in ${theme} mode`, async () => {
    test.skip(!process.env.SHOTS, 'set SHOTS=1 to write screenshots')
    const { app, win } = await launch()
    await app.evaluate(({ nativeTheme }, th) => {
      nativeTheme.themeSource = th
    }, theme)
    const suffix = theme === 'dark' ? '-dark' : ''

    await command(app, 'welcome')
    await win.waitForTimeout(300)
    await win.screenshot({ path: `${OUT}/0-start${suffix}.png` })

    await command(app, 'openPath', DEMO)
    await expect(win.locator('.elements > g')).not.toHaveCount(0)
    // select the AND gate in the middle, so the inspector shows its properties
    await clickElement(win, await elementIndex(win, 'And'))
    await win.waitForTimeout(400)
    await win.screenshot({ path: `${OUT}/1-build${suffix}.png` })

    await command(app, 'simStart')
    await expect(win.locator('.simbar')).toBeVisible()
    for (const label of ['A', 'B']) {
      await clickElement(win, await elementIndex(win, 'In', label))
      await win.waitForTimeout(150)
    }
    await command(app, 'values')
    await win.waitForTimeout(500)
    await win.screenshot({ path: `${OUT}/2-simulate${suffix}.png` })
    await command(app, 'simStop')

    await command(app, 'runTests')
    await expect(win.locator('.test-summary')).toBeVisible()
    await win.locator('.segmented [role="radio"]').nth(1).click()
    await win.locator('.test-head').first().click()
    await win.waitForTimeout(300)
    await win.screenshot({ path: `${OUT}/3-test${suffix}.png` })

    await command(app, 'truthTable')
    await expect(win.locator('.analysis .data-table')).toBeVisible()
    await win.screenshot({ path: `${OUT}/4-truthtable${suffix}.png` })
    await win.locator('.analysis [role="tab"]').nth(1).click()
    await win.waitForTimeout(300)
    await win.screenshot({ path: `${OUT}/4-kmap${suffix}.png` })
    await win.keyboard.press('Escape')
    await expect(win.locator('.analysis')).toHaveCount(0)

    await command(app, 'commandPalette')
    await win.keyboard.type('Export')
    await win.waitForTimeout(300)
    await win.screenshot({ path: `${OUT}/5-export${suffix}.png` })
    await quit(app)
  })
}
