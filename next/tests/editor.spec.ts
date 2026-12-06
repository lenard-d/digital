import { expect, test } from '@playwright/test'
import { command, drag, launch, pin, quit } from './app'

test('build an AND circuit, simulate it and undo', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  const canvas = win.locator('.canvas')
  await expect(canvas).toBeVisible()
  await expect(win.locator('.empty-state')).toBeVisible()
  const box = (await canvas.boundingBox())!

  // insert two inputs, an AND gate and an output from the palette search
  const place = async (query: string, x: number, y: number): Promise<void> => {
    await win.locator('#dn-palette-search').fill(query)
    await win.locator('.palette-item').first().click()
    await win.mouse.move(box.x + x, box.y + y)
    await win.mouse.click(box.x + x, box.y + y)
    await expect(win.locator('.ghost')).toHaveCount(0)
  }
  await place('Eingang', 200, 200)
  await place('Eingang', 200, 320)
  await place('Und', 420, 260)
  await place('Ausgang', 650, 260)
  await expect(win.locator('.elements > g')).toHaveCount(4)
  await expect(win.locator('.empty-state')).toHaveCount(0)

  // wires: drag from each pin to the matching pin
  await drag(win, await pin(win, 0, 0), await pin(win, 2, 0))
  await drag(win, await pin(win, 1, 0), await pin(win, 2, 1))
  await drag(win, await pin(win, 2, 2), await pin(win, 3, 0))
  await expect(win.locator('.wires > g')).not.toHaveCount(0)

  // simulate: click both inputs, the output wire turns high
  await command(app, 'simStart')
  await expect(win.locator('.simbar')).toBeVisible()
  for (const i of [0, 1]) {
    const b = (await win.locator('.elements > g').nth(i).boundingBox())!
    await win.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  }
  // A horizontal line has no height, so check the count instead of visibility.
  await expect.poll(() => win.locator('.wires [style*="wire-high"]').count()).toBeGreaterThan(2)
  await win.screenshot({ path: 'test-results/editor-sim.png' })
  await command(app, 'simStop')
  await expect(win.locator('.simbar')).toHaveCount(0)

  // undo removes the last wire
  const wires = await win.locator('.wires > g').count()
  await command(app, 'undo')
  await expect(win.locator('.wires > g')).toHaveCount(wires - 1)
  await quit(app)
})
