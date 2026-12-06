import type { Box, ElementInfo, WireInfo } from '../protocol'

/** Digital's grid size. All element positions and wire ends lie on this grid. */
export const GRID = 20

export type Pt = { x: number; y: number }

export const snap = (v: number): number => Math.round(v / GRID) * GRID
export const snapPt = (p: Pt): Pt => ({ x: snap(p.x), y: snap(p.y) })

export function inBox(p: Pt, b: Box, pad = 0): boolean {
  return p.x >= b[0] - pad && p.x <= b[2] + pad && p.y >= b[1] - pad && p.y <= b[3] + pad
}

export function boxInside(inner: Box, outer: Box): boolean {
  return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3]
}

export function normBox(a: Pt, b: Pt): Box {
  return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]
}

/** Distance from p to the segment a-b. */
export function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  const x = a.x + t * dx - p.x
  const y = a.y + t * dy - p.y
  return Math.sqrt(x * x + y * y)
}

/**
 * The area a user sees as the part. Some parts (constants, ground) have almost no shape
 * and show mostly text; for them the text area counts, as in Digital.
 */
export function bodyBox(e: ElementInfo): Box {
  const b = e.box
  return b[2] - b[0] < 10 || b[3] - b[1] < 10 ? e.tbox : b
}

/** Topmost element whose body contains p. Later elements are drawn on top. */
export function hitElement(elements: ElementInfo[], p: Pt, pad = 2): number {
  for (let i = elements.length - 1; i >= 0; i--) if (inBox(p, bodyBox(elements[i]), pad)) return i
  return -1
}

export function hitWire(wires: WireInfo[], p: Pt, radius: number): number {
  let best = -1
  let bestD = radius
  wires.forEach((w, i) => {
    const d = segDist(p, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })
    if (d <= bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

/** Nearest pin or wire end within the radius. */
export function hitConnector(elements: ElementInfo[], wires: WireInfo[], p: Pt, radius: number): Pt | null {
  let best: Pt | null = null
  let bestD = radius
  const check = (x: number, y: number): void => {
    const d = Math.hypot(x - p.x, y - p.y)
    if (d <= bestD) {
      bestD = d
      best = { x, y }
    }
  }
  for (const e of elements) for (const pin of e.pins) check(pin[0], pin[1])
  for (const w of wires) {
    check(w.x1, w.y1)
    check(w.x2, w.y2)
  }
  return best
}

/**
 * Rectilinear route from a to b with one corner.
 * horizontalFirst chooses which leg comes first.
 */
export function route(a: Pt, b: Pt, horizontalFirst: boolean): Pt[] {
  if (a.x === b.x || a.y === b.y) return [a, b]
  const corner = horizontalFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y }
  return [a, corner, b]
}

/** Elements fully inside the box and wires with both ends inside. */
export function itemsInBox(elements: ElementInfo[], wires: WireInfo[], b: Box): { elements: number[]; wires: number[] } {
  const el: number[] = []
  const wi: number[] = []
  elements.forEach((e, i) => {
    if (boxInside(e.box, b)) el.push(i)
  })
  wires.forEach((w, i) => {
    if (inBox({ x: w.x1, y: w.y1 }, b) && inBox({ x: w.x2, y: w.y2 }, b)) wi.push(i)
  })
  return { elements: el, wires: wi }
}

export function unionBox(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const x of boxes) {
    b[0] = Math.min(b[0], x[0])
    b[1] = Math.min(b[1], x[1])
    b[2] = Math.max(b[2], x[2])
    b[3] = Math.max(b[3], x[3])
  }
  return b
}

export function circuitBox(elements: ElementInfo[], wires: WireInfo[]): Box | null {
  return unionBox([
    ...elements.map((e) => e.tbox),
    ...wires.map((w): Box => [Math.min(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.x1, w.x2), Math.max(w.y1, w.y2)]),
  ])
}

export type View = { x: number; y: number; scale: number }

/** Zoom limits. Below 0.1 shapes turn into noise; above 8 one grid cell fills the screen. */
export const MIN_SCALE = 0.1
export const MAX_SCALE = 8

export function fitView(box: Box | null, width: number, height: number, pad = 48): View {
  if (!box || width <= 0 || height <= 0) return { x: width / 2, y: height / 2, scale: 1 }
  const bw = Math.max(box[2] - box[0], GRID * 4)
  const bh = Math.max(box[3] - box[1], GRID * 4)
  const scale = Math.min(Math.max(Math.min((width - pad * 2) / bw, (height - pad * 2) / bh), MIN_SCALE), 2)
  return {
    scale,
    x: width / 2 - ((box[0] + box[2]) / 2) * scale,
    y: height / 2 - ((box[1] + box[3]) / 2) * scale,
  }
}

/** Zooms around a screen point so the point under the cursor stays still. */
export function zoomAt(v: View, factor: number, sx: number, sy: number): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor))
  const f = scale / v.scale
  return { scale, x: sx - (sx - v.x) * f, y: sy - (sy - v.y) * f }
}

export const toWorld = (v: View, sx: number, sy: number): Pt => ({ x: (sx - v.x) / v.scale, y: (sy - v.y) / v.scale })
