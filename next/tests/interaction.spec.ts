import { expect, test } from '@playwright/test'
import { clickElement, command, drag, elementIndex, launch, pin, quit } from './app'
import type { Page } from '@playwright/test'

type Doc = { selection: { elements: number[]; wires: number[] }; view: { scale: number }; snapshot: { elements: { x: number; y: number; name: string; box: number[] }[]; wires: unknown[]; canUndo: boolean } }

async function doc(win: Page): Promise<Doc> {
  return win.evaluate(() => {
    const s = (window as unknown as { __dnState: () => { activeId: number; docs: (Doc & { id: number })[] } }).__dnState()
    return s.docs.find((d) => d.id === s.activeId)!
  })
}

async function center(win: Page, i: number): Promise<{ x: number; y: number }> {
  const b = (await win.locator('.elements > g').nth(i).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function place(win: Page, query: string, x: number, y: number): Promise<void> {
  const box = (await win.locator('.canvas').boundingBox())!
  await win.locator('#dn-palette-search').fill(query)
  await win.locator('.palette-item').first().click()
  await win.mouse.move(box.x + x, box.y + y)
  await win.mouse.click(box.x + x, box.y + y)
  await expect(win.locator('.ghost')).toHaveCount(0)
}

test('dragging a part moves it, also when zoomed out', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await place(win, 'Und', 400, 300)
  await place(win, 'Oder', 400, 450)
  for (let i = 0; i < 4; i++) await command(app, 'zoomOut')
  expect((await doc(win)).view.scale).toBeLessThan(0.5)
  const before = (await doc(win)).snapshot.elements[0]
  const c = await center(win, 0)
  await drag(win, c, { x: c.x + 60, y: c.y + 40 })
  await expect.poll(async () => (await doc(win)).snapshot.elements[0].x).not.toBe(before.x)
  const after = await doc(win)
  expect(after.snapshot.wires).toHaveLength(0)

  // ⇧-click adds the second part to the selection
  await clickElement(win, 0)
  await win.keyboard.down('Shift')
  await clickElement(win, 1)
  await win.keyboard.up('Shift')
  expect((await doc(win)).selection.elements.sort()).toEqual([0, 1])

  // ⌘Z undoes the move
  await win.keyboard.press('Meta+z')
  await expect.poll(async () => (await doc(win)).snapshot.elements[0].x).toBe(before.x)
  await win.keyboard.press('Meta+Shift+z')
  await expect.poll(async () => (await doc(win)).snapshot.elements[0].x).toBe(after.snapshot.elements[0].x)
  await quit(app)
})

test('a wire around a corner connects both ends', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await place(win, 'Eingang', 200, 200)
  await place(win, 'Ausgang', 520, 360)
  await drag(win, await pin(win, 0, 0), await pin(win, 1, 0))
  await expect.poll(async () => (await doc(win)).snapshot.wires.length).toBe(2)
  await command(app, 'simStart')
  await expect(win.locator('.simbar')).toBeVisible()
  await clickElement(win, await elementIndex(win, 'In'))
  // both legs of the L turn high, so the corner is connected
  await expect.poll(() => win.locator('.wires [style*="wire-high"]').count()).toBe(2)
  await quit(app)
})

test('truth table: type outputs, see the expression, create the circuit', async () => {
  const { app, win } = await launch()
  await command(app, 'tableEditor')
  const table = win.locator('.analysis .table-scroll')
  await expect(table.locator('tbody tr')).toHaveCount(8)
  // rows 3, 5, 6, 7 → majority function
  await table.locator('tbody tr').nth(0).locator('td.cell').click()
  await table.focus()
  for (const v of ['0', '0', '0', '1', '0', '1', '1', '1']) await win.keyboard.press(v)
  await expect(win.locator('.analysis .expr')).toContainText('∨')
  await expect(table.locator('tbody td.cell')).toHaveText(['0', '0', '0', '1', '0', '1', '1', '1'])
  await win.screenshot({ path: 'test-results/table-editor.png' })
  await win.locator('.analysis .create-row button.primary').click()
  await expect(win.locator('.analysis')).toHaveCount(0)
  await expect(win.locator('.tab')).toHaveCount(1)
  await expect.poll(() => win.locator('.elements > g').count()).toBeGreaterThan(4)

  await command(app, 'expression')
  await expect(win.locator('.expr-input input')).toBeFocused()
  await win.keyboard.type('Y = A B + !C')
  await win.keyboard.press('Enter')
  await expect(win.locator('.tab')).toHaveCount(2)
  await quit(app)
})
