import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { command, launch, quit } from './app'

const activeIndex = (win: Page): Promise<number> =>
  win.evaluate(() => {
    const s = (window as unknown as { __dnState: () => { activeId: number; docs: { id: number }[] } }).__dnState()
    return s.docs.findIndex((d) => d.id === s.activeId)
  })

/** True when the active tab is fully inside the visible part of the tab strip. */
const activeTabVisible = (win: Page): Promise<boolean> =>
  win.evaluate(() => {
    const strip = document.querySelector('.tabs')!.getBoundingClientRect()
    const tab = document.querySelector('.tab.active')!.getBoundingClientRect()
    return tab.left >= strip.left - 1 && tab.right <= strip.right + 1
  })

test('many tabs scroll inside the title bar and ⌥⌘←/→ switch tabs', async () => {
  const { app, win } = await launch()
  const count = 20
  for (let i = 0; i < count; i++) {
    await command(app, 'new')
    await win.locator('.tab').nth(i).waitFor()
  }

  // The window content keeps its width, so nothing moves under the traffic lights or off screen.
  const layout = await win.evaluate(() => ({
    window: window.innerWidth,
    app: document.querySelector('.app')!.scrollWidth,
    stripLeft: document.querySelector('.tabs')!.getBoundingClientRect().left,
    firstTabLeft: document.querySelector('.tab')!.getBoundingClientRect().left,
    toolbarRight: document.querySelector('.toolbar')!.getBoundingClientRect().right,
  }))
  expect(layout.app).toBe(layout.window)
  expect(layout.toolbarRight).toBeLessThanOrEqual(layout.window)
  if (process.platform === 'darwin') expect(layout.stripLeft).toBeGreaterThanOrEqual(80)
  expect(layout.firstTabLeft).toBeLessThan(layout.stripLeft)

  // The newest tab is active and scrolled into view.
  expect(await activeIndex(win)).toBe(count - 1)
  expect(await activeTabVisible(win)).toBe(true)

  // A mouse wheel scrolls the strip sideways.
  const strip = win.locator('.tabs')
  const box = (await strip.boundingBox())!
  await win.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const before = await strip.evaluate((e) => e.scrollLeft)
  await win.mouse.wheel(0, -300)
  await expect.poll(() => strip.evaluate((e) => e.scrollLeft)).toBeLessThan(before)

  // ⌥⌘← and ⌥⌘→ move between tabs and wrap around at the ends.
  await win.keyboard.press('ControlOrMeta+Alt+ArrowLeft')
  await expect.poll(() => activeIndex(win)).toBe(count - 2)
  await win.keyboard.press('ControlOrMeta+Alt+ArrowRight')
  await win.keyboard.press('ControlOrMeta+Alt+ArrowRight')
  await expect.poll(() => activeIndex(win)).toBe(0)
  await expect.poll(() => activeTabVisible(win)).toBe(true)
  await win.keyboard.press('ControlOrMeta+Alt+ArrowLeft')
  await expect.poll(() => activeIndex(win)).toBe(count - 1)
  await expect.poll(() => activeTabVisible(win)).toBe(true)
  await quit(app)
})
