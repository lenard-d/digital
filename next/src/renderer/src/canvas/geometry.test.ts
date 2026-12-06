import { describe, expect, it } from 'vitest'
import { bodyBox, fitView, hitConnector, hitElement, itemsInBox, route, segDist, snap, zoomAt } from './geometry'
import type { ElementInfo, WireInfo } from '../protocol'

const el = (box: [number, number, number, number], tbox = box, pins: ElementInfo['pins'] = []): ElementInfo =>
  ({ name: 'X', x: 0, y: 0, rot: 0, box, tbox, k: 'k', pins }) as ElementInfo
const wire = (x1: number, y1: number, x2: number, y2: number): WireInfo => ({ x1, y1, x2, y2, k: 'w' })

describe('geometry', () => {
  it('snaps to the 20 unit grid', () => {
    expect(snap(9)).toBe(0)
    expect(snap(11)).toBe(20)
    expect(snap(-31)).toBe(-40)
  })

  it('routes with one corner and follows the first direction', () => {
    expect(route({ x: 0, y: 0 }, { x: 40, y: 20 }, true)).toEqual([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }])
    expect(route({ x: 0, y: 0 }, { x: 40, y: 20 }, false)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 40, y: 20 }])
    expect(route({ x: 0, y: 0 }, { x: 40, y: 0 }, true)).toHaveLength(2)
  })

  it('uses the text area as body for parts that are only a pin', () => {
    const constant = el([-2, -2, 2, 2], [-18, -12, 2, 12])
    expect(bodyBox(constant)).toEqual([-18, -12, 2, 12])
    expect(hitElement([constant], { x: -10, y: 0 })).toBe(0)
  })

  it('finds the nearest pin within the radius', () => {
    const a = el([0, 0, 60, 60], [0, 0, 60, 60], [[0, 20, 0, 'a'], [60, 20, 1, 'y']])
    expect(hitConnector([a], [], { x: 3, y: 21 }, 5)).toEqual({ x: 0, y: 20 })
    expect(hitConnector([a], [], { x: 30, y: 30 }, 5)).toBeNull()
  })

  it('measures the distance to a wire', () => {
    expect(segDist({ x: 10, y: 5 }, { x: 0, y: 0 }, { x: 20, y: 0 })).toBe(5)
    expect(segDist({ x: 30, y: 0 }, { x: 0, y: 0 }, { x: 20, y: 0 })).toBe(10)
  })

  it('selects parts and wires fully inside a rectangle', () => {
    const r = itemsInBox([el([0, 0, 20, 20]), el([50, 50, 90, 90])], [wire(0, 0, 10, 0), wire(0, 0, 100, 0)], [-5, -5, 30, 30])
    expect(r).toEqual({ elements: [0], wires: [0] })
  })

  it('keeps the point under the cursor when zooming', () => {
    const v = zoomAt({ x: 0, y: 0, scale: 1 }, 2, 100, 50)
    expect((100 - v.x) / v.scale).toBeCloseTo(100)
    expect((50 - v.y) / v.scale).toBeCloseTo(50)
  })

  it('fits a circuit into the view', () => {
    const v = fitView([0, 0, 200, 100], 600, 400, 0)
    expect(v.scale).toBe(2)
  })
})
