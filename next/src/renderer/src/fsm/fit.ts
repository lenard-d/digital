import type { Fsm } from '../protocol'

export type MachineView = { x: number; y: number; scale: number }

/** Space around the diagram, in screen pixels. Transition labels sit next to their handles. */
const MARGIN = 60

/**
 * View that shows all states and transition handles of a machine in an area of
 * width × height pixels, centered, never zoomed in beyond 100 %. Null for an empty machine.
 */
export function fitView(fsm: Pick<Fsm, 'states' | 'transitions'>, width: number, height: number): MachineView | null {
  if (fsm.states.length === 0 || width <= 0 || height <= 0) return null
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const add = (x: number, y: number, r: number): void => {
    x0 = Math.min(x0, x - r)
    y0 = Math.min(y0, y - r)
    x1 = Math.max(x1, x + r)
    y1 = Math.max(y1, y + r)
  }
  for (const s of fsm.states) add(s.x, s.y, s.r)
  for (const t of fsm.transitions) add(t.x, t.y, 0)
  const scale = Math.max(0.1, Math.min(1, (width - 2 * MARGIN) / (x1 - x0), (height - 2 * MARGIN) / (y1 - y0)))
  return { x: width / 2 - ((x0 + x1) / 2) * scale, y: height / 2 - ((y0 + y1) / 2) * scale, scale }
}
