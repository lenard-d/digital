import { describe, expect, it } from 'vitest'
import { fitView } from './fit'

const state = (x: number, y: number) => ({ name: '', number: 0, values: '', initial: false, defaultDC: false, x, y, r: 70 })

describe('fitView', () => {
  it('shows every state inside the area, with a margin', () => {
    const fsm = { states: [state(-500, -300), state(900, 700)], transitions: [] }
    const v = fitView(fsm, 800, 600)!
    for (const s of fsm.states) {
      const sx = s.x * v.scale + v.x
      const sy = s.y * v.scale + v.y
      expect(sx - s.r * v.scale).toBeGreaterThanOrEqual(0)
      expect(sx + s.r * v.scale).toBeLessThanOrEqual(800)
      expect(sy - s.r * v.scale).toBeGreaterThanOrEqual(0)
      expect(sy + s.r * v.scale).toBeLessThanOrEqual(600)
    }
  })

  it('does not zoom in on a small machine and centers it', () => {
    const v = fitView({ states: [state(0, 0)], transitions: [] }, 800, 600)!
    expect(v).toEqual({ x: 400, y: 300, scale: 1 })
  })

  it('leaves an empty machine alone', () => {
    expect(fitView({ states: [], transitions: [] }, 800, 600)).toBeNull()
  })
})
