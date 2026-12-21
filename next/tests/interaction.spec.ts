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
  await place(win, 'And', 400, 300)
  await place(win, 'Or', 400, 450)
  for (let i = 0; i < 4; i++) await command(app, 'zoomOut')
  // command() returns when the message is sent, so wait for the last zoom step to land
  await expect.poll(async () => (await doc(win)).view.scale).toBeLessThan(0.5)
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
  await win.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await doc(win)).snapshot.elements[0].x).toBe(before.x)
  await win.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(async () => (await doc(win)).snapshot.elements[0].x).toBe(after.snapshot.elements[0].x)
  await quit(app)
})

test('a wire around a corner connects both ends', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await place(win, 'In', 200, 200)
  await place(win, 'Out', 520, 360)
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

test('keys in an open sheet do not reach the circuit behind it', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await place(win, 'In', 200, 200)
  await clickElement(win, 0)
  await command(app, 'tableEditor')
  // A click on the K-map leaves no focused control, so the keys go to the page.
  await win.locator('.analysis .segmented button').nth(1).click()
  await win.locator('.analysis').click({ position: { x: 300, y: 300 } })
  for (const k of [' ', 'Backspace', 'r']) await win.keyboard.press(k)
  await win.waitForTimeout(300)
  await expect(win.locator('.simbar')).toHaveCount(0)
  expect((await doc(win)).snapshot.elements.length).toBe(1)

  await win.keyboard.press('Escape')
  await expect(win.locator('.analysis')).toHaveCount(0)
  await win.keyboard.press(' ')
  await expect(win.locator('.simbar')).toBeVisible()
  await quit(app)
})

test('single-key menu shortcuts only run from a menu click, not from typed keys', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await expect.poll(() => app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('simStart')!.enabled)).toBe(true)
  // On macOS the menu gets keys the page did not handle, such as Space typed into a text field.
  const clickSimStart = (triggeredByAccelerator: boolean): Promise<void> =>
    app.evaluate(({ Menu, BrowserWindow }, byKey) => {
      Menu.getApplicationMenu()!.getMenuItemById('simStart')!.click({ triggeredByAccelerator: byKey }, BrowserWindow.getAllWindows()[0])
    }, triggeredByAccelerator)
  await clickSimStart(false)
  await expect(win.locator('.simbar')).toBeVisible()
  await command(app, 'simStop')
  await expect(win.locator('.simbar')).toHaveCount(0)
  await clickSimStart(true)
  // the simulation starts within this time when the shortcut is not ignored
  await win.waitForTimeout(1500)
  await expect(win.locator('.simbar')).toHaveCount(0)
  await quit(app)
})

test('wires: drag from a wire makes a branch; small parts move', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  await place(win, 'In', 200, 200)
  await place(win, 'Out', 600, 200)
  await drag(win, await pin(win, 0, 0), await pin(win, 1, 0))
  await expect.poll(async () => (await doc(win)).snapshot.wires.length).toBe(1)
  await place(win, 'Out', 600, 360)
  // press in the middle of the wire and drag down to the new output's pin
  const a = await pin(win, 0, 0)
  const b = await pin(win, 1, 0)
  await drag(win, { x: (a.x + b.x) / 2, y: a.y }, await pin(win, 2, 0))
  await expect.poll(async () => (await doc(win)).snapshot.wires.length).toBeGreaterThan(2)
  await command(app, 'simStart')
  await expect(win.locator('.simbar')).toBeVisible()
  await clickElement(win, await elementIndex(win, 'In'))
  // all wire pieces carry the high value, so the branch is connected
  await expect.poll(() => win.locator('.wires > g:not(:has([style*="wire-high"]))').count()).toBe(0)
  await command(app, 'simStop')

  // a constant is small; dragging its body moves it
  await place(win, 'Const', 300, 500)
  const ci = await elementIndex(win, 'Const')
  const before = (await doc(win)).snapshot.elements[ci].x
  const c = await center(win, ci)
  const wiresBefore = (await doc(win)).snapshot.wires.length
  await drag(win, c, { x: c.x + 80, y: c.y })
  await expect.poll(async () => (await doc(win)).snapshot.elements[ci].x).not.toBe(before)
  expect((await doc(win)).snapshot.wires.length).toBe(wiresBefore)
  await quit(app)
})

test('keyboard: ⌘A selects text in the search field, Tab moves between property fields', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  const search = win.locator('#dn-palette-search')
  await search.fill('abc')
  await search.focus()
  await win.keyboard.press('ControlOrMeta+a')
  await win.keyboard.type('x')
  await expect(search).toHaveValue('x')
  await search.fill('')
  await place(win, 'And', 400, 300)
  const inputs = win.locator('.inspector input:not([type="checkbox"])')
  await inputs.first().focus()
  await win.keyboard.press('Tab')
  await expect(inputs.nth(1)).toBeFocused()
  await quit(app)
})

test('state machine: add states, connect them, create the truth table', async () => {
  const { app, win } = await launch()
  await command(app, 'fsm')
  const svg = win.locator('.fsm-canvas')
  await expect(svg).toBeVisible()
  const b = (await svg.boundingBox())!
  await win.mouse.dblclick(b.x + 300, b.y + 300)
  await expect(win.locator('.fsm-state')).toHaveCount(1)
  await win.mouse.dblclick(b.x + 600, b.y + 300)
  await expect(win.locator('.fsm-state')).toHaveCount(2)
  // drag from the rim of the first state to the second
  const c0 = (await win.locator('.fsm-state .fsm-circle').nth(0).boundingBox())!
  const c1 = (await win.locator('.fsm-state .fsm-circle').nth(1).boundingBox())!
  await drag(win, { x: c0.x + c0.width - 4, y: c0.y + c0.height / 2 }, { x: c1.x + c1.width / 2, y: c1.y + c1.height / 2 })
  await expect(win.locator('.fsm-trans')).toHaveCount(1)
  // condition and Moore output in the properties
  await win.locator('.fsm-props input').first().fill('A')
  await win.locator('.fsm-props input').first().press('Enter')
  await expect(win.locator('.fsm-label')).toContainText('A')
  await win.locator('.fsm-state .fsm-circle').nth(1).click()
  await win.locator('.fsm-props input').nth(2).fill('Y=1')
  await win.locator('.fsm-props input').nth(2).press('Enter')
  await expect(win.locator('.fsm-values')).toContainText('Y=1')
  await win.screenshot({ path: 'test-results/fsm.png' })
  await win.locator('.titlebar .toolbar button.primary').click()
  await expect(win.locator('.analysis .data-table')).toBeVisible()
  await expect(win.locator('.analysis')).toContainText('Y')
  await quit(app)
})

test('state machine file: the add button places a free state and focuses its name', async () => {
  const { app, win } = await launch()
  await command(app, 'openPath', require('node:path').resolve(__dirname, '../../src/main/fsm/rotDecoderMoore.fsm'))
  await expect(win.locator('.fsm-state')).toHaveCount(11)
  await win.locator('.titlebar .toolbar button', { hasText: /Zustand hinzufügen|Add State/ }).click()
  await expect(win.locator('.fsm-state')).toHaveCount(12)
  // the new state does not cover another one
  const circles = await win.locator('.fsm-state .fsm-circle').evaluateAll((cs) =>
    cs.map((c) => ({ x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')), r: Number(c.getAttribute('r')) })),
  )
  const added = circles[circles.length - 1]
  for (const c of circles.slice(0, -1)) expect(Math.hypot(added.x - c.x, added.y - c.y)).toBeGreaterThanOrEqual(c.r + added.r)
  // its name can be typed at once
  const name = win.locator('.fsm-props input').first()
  await expect(name).toBeFocused()
  await win.keyboard.type('neu')
  await win.keyboard.press('Enter')
  await expect(win.locator('.fsm-name').last()).toHaveText('neu')
  await quit(app)
})

test('state machine files open in their own tabs next to circuits', async () => {
  const { app, win } = await launch()
  await command(app, 'new')
  const file = require('node:path').resolve(__dirname, '../../src/main/fsm/rotDecoderMoore.fsm')
  await command(app, 'openPath', file)
  await expect(win.locator('.tab')).toHaveCount(2)
  await expect(win.locator('.tab.active')).toContainText('rotDecoderMoore.fsm')
  await expect(win.locator('.fsm-state')).toHaveCount(11)
  // the view fits the whole diagram
  await win.screenshot({ path: 'test-results/fsm-fit.png' })
  const area = (await win.locator('.fsm-canvas').boundingBox())!
  for (const b of await win.locator('.fsm-state .fsm-circle').evaluateAll((cs) => cs.map((c) => c.getBoundingClientRect().toJSON()))) {
    expect(b.left).toBeGreaterThanOrEqual(area.x)
    expect(b.top).toBeGreaterThanOrEqual(area.y)
    expect(b.right).toBeLessThanOrEqual(area.x + area.width)
    expect(b.bottom).toBeLessThanOrEqual(area.y + area.height)
  }
  // no sheet over the window: the circuit tab is one click away
  await win.locator('.tab').first().click()
  await expect(win.locator('.canvas')).toBeVisible()
  await expect(win.locator('.fsm-editor')).toHaveCount(0)
  await win.keyboard.press('ControlOrMeta+Alt+ArrowRight')
  await expect(win.locator('.fsm-state')).toHaveCount(11)
  // opening the same file again shows the open tab
  await command(app, 'openPath', file)
  await expect(win.locator('.tab')).toHaveCount(2)
  // ⌘W closes the unchanged machine and shows the circuit again
  await win.keyboard.press('ControlOrMeta+w')
  await expect(win.locator('.tab')).toHaveCount(1)
  await expect(win.locator('.canvas')).toBeVisible()
  // an edit marks the tab as changed, ⌘Z undoes it
  await command(app, 'openPath', file)
  await win.locator('.titlebar .toolbar button', { hasText: /Zustand hinzufügen|Add State/ }).click()
  await expect(win.locator('.fsm-state')).toHaveCount(12)
  await expect(win.locator('.tab.active')).toHaveClass(/modified/)
  await win.locator('.fsm-canvas').click({ position: { x: 5, y: 5 } })
  await win.keyboard.press('ControlOrMeta+z')
  await expect(win.locator('.fsm-state')).toHaveCount(11)
  // back at the saved state, the tab is unchanged and ⌘W closes it without a question
  await expect(win.locator('.tab.active')).not.toHaveClass(/modified/)
  await win.keyboard.press('ControlOrMeta+w')
  await expect(win.locator('.tab')).toHaveCount(1)
  await quit(app)
})

test('settings open in their own window; custom parts have symbols; ⌘W closes an empty window', async () => {
  const { app, win } = await launch()
  await command(app, 'openPath', require('node:path').resolve(__dirname, '../../src/main/dig/combinatorial/Adder8bit.dig'))
  await expect(win.locator('.elements > g')).not.toHaveCount(0)
  // custom components from the folder show their symbol in the palette
  const custom = win.locator('.palette-item', { hasText: 'Comp7485' }).first()
  await custom.scrollIntoViewIfNeeded()
  await expect(custom.locator('svg.element-icon')).toHaveCount(1)
  await win.screenshot({ path: 'test-results/palette-custom.png' })

  const settingsPromise = app.waitForEvent('window')
  await command(app, 'settings')
  const settings = await settingsPromise
  await settings.locator('.settings-list .setting').first().waitFor()
  await expect(settings.locator('#s-Language option')).not.toHaveCount(0)
  await settings.screenshot({ path: 'test-results/settings-window.png' })

  await command(app, 'closeTab')
  await expect(win.locator('.tab')).toHaveCount(0)
  await quit(app)
})
