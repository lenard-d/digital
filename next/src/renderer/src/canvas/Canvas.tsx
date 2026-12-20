import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { svgCache, useStore, type DocState, type Selection, EMPTY_SEL } from '../store'
import { edit, openPath, rememberElement, run, simCall, toggleSim } from '../actions'
import {
  bodyBox, circuitBox, fitView, GRID, hitConnector, hitElement, hitWire, itemsInBox, normBox, route, snap, snapPt, toWorld, zoomAt,
  type Pt, type View,
} from './geometry'
import { cancelFloating, useInsert, type Floating } from './insert'
import type { ElementInfo, Snapshot, WireInfo } from '../protocol'
import { InputPopover, type EditValue } from './InputPopover'
import { t } from '../../../shared/i18n'
import { dn } from '../api'

/**
 * Feel values. Found by trial on a trackpad and a notched mouse wheel.
 * DRAG_THRESHOLD_PX separates a click from a drag.
 */
const DRAG_THRESHOLD_PX = 4
const PIN_HIT_PX = 9
/**
 * Inside a component, a press counts as "on the pin" only this close to it (world units,
 * a quarter grid step). Anywhere else on the body the press moves the component.
 * Without this, a zoomed-out view turned almost every press into a new wire.
 */
const PIN_INSIDE_WORLD = 5
const WIRE_HIT_PX = 6
const WHEEL_ZOOM_SPEED = 0.0025
const KEY_ZOOM_FACTOR = 1.25

type Gesture =
  | { type: 'none' }
  | { type: 'pan'; sx: number; sy: number; view: View }
  | { type: 'press'; sx: number; sy: number; world: Pt; onPin: Pt | null; wire?: number }
  | { type: 'move'; start: Pt; dx: number; dy: number }
  | { type: 'wire'; points: Pt[]; end: Pt; horizontalFirst: boolean; chained: boolean; lockDir?: boolean }
  | { type: 'marquee'; start: Pt; end: Pt; additive: boolean; base: Selection }
  | { type: 'sim'; sx: number; sy: number; world: Pt; moved: boolean; onElement: boolean; view: View }

function Fragment({ k }: { k: string }): React.JSX.Element {
  return <g dangerouslySetInnerHTML={{ __html: svgCache.get(k) ?? '' }} />
}
const Frag = memo(Fragment)

/** Static part of the drawing; re-renders only when keys change. */
const Layer = memo(function Layer({
  elements, wires, ek, wk, hidden, presentation,
}: {
  elements: ElementInfo[]; wires: WireInfo[]; ek: string[]; wk: string[]; hidden: Set<string>; presentation: boolean
}) {
  return (
    <>
      <g className="wires">
        {wires.map((w, i) => (hidden.has(`w${i}`) ? null : <Frag key={i} k={wk[i] ?? w.k} />))}
      </g>
      <g className="elements">
        {elements.map((e, i) =>
          hidden.has(`e${i}`) || (presentation && e.meta) ? null : <Frag key={i} k={ek[i] ?? e.k} />,
        )}
      </g>
    </>
  )
})

export function Canvas({ doc }: { doc: DocState }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [gesture, setGesture] = useState<Gesture>({ type: 'none' })
  const gRef = useRef<Gesture>(gesture)
  gRef.current = gesture
  const [hover, setHover] = useState<Pt | null>(null)
  const [hoverKind, setHoverKind] = useState<'none' | 'pin' | 'item'>('none')
  const [hoverWire, setHoverWire] = useState(-1)
  const [pointer, setPointer] = useState<Pt | null>(null)
  const [spaceDown, setSpaceDown] = useState(false)
  const [editValue, setEditValue] = useState<EditValue | null>(null)
  const floating = useInsert((s) => s.floating)
  const presentation = useStore((s) => s.presentation)
  const gridSetting = useStore((s) => s.showGrid)
  const setDoc = useStore((s) => s.setDoc)

  const sim = doc.sim
  const elements = sim ? sim.elements : doc.snapshot.elements
  const wires = sim ? sim.wires : doc.snapshot.wires
  const ek = sim ? sim.ek : elements.map((e) => e.k)
  const wk = sim ? sim.wk : wires.map((w) => w.k)
  const view: View = doc.view ?? { x: size.w / 2, y: size.h / 2, scale: 1 }

  const setView = useCallback((v: View) => setDoc(doc.id, () => ({ view: v })), [doc.id, setDoc])

  // Track the canvas size and fit the circuit the first time a document is shown.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!doc.view && size.w > 0) setView(fitView(circuitBox(doc.snapshot.elements, doc.snapshot.wires), size.w, size.h))
  }, [doc.view, size.w, size.h, doc.snapshot, setView])

  // Fit and zoom commands from the menu.
  useEffect(() => {
    const onCmd = (e: Event): void => {
      const id = (e as CustomEvent<string>).detail
      const cx = size.w / 2
      const cy = size.h / 2
      if (id === 'fit') setView(fitView(circuitBox(elements, wires), size.w, size.h))
      else if (id === 'zoomIn') setView(zoomAt(view, KEY_ZOOM_FACTOR, cx, cy))
      else if (id === 'zoomOut') setView(zoomAt(view, 1 / KEY_ZOOM_FACTOR, cx, cy))
      else if (id === 'actualSize') setView(zoomAt(view, 1 / view.scale, cx, cy))
      else if (id === 'focusCanvas') ref.current?.focus()
    }
    window.addEventListener('dn-view', onCmd)
    return () => window.removeEventListener('dn-view', onCmd)
  }, [view, size, elements, wires, setView])

  const local = (e: { clientX: number; clientY: number }): { sx: number; sy: number } => {
    const r = ref.current!.getBoundingClientRect()
    return { sx: e.clientX - r.left, sy: e.clientY - r.top }
  }
  const world = (e: { clientX: number; clientY: number }): Pt => {
    const { sx, sy } = local(e)
    return toWorld(view, sx, sy)
  }

  const selected = useMemo(
    () => ({ e: new Set(doc.selection.elements), w: new Set(doc.selection.wires) }),
    [doc.selection],
  )

  const select = (sel: Selection): void => setDoc(doc.id, () => ({ selection: sel }))

  /** The pin or wire end under the pointer. Inside a component body the radius is small. */
  const connectorAt = (p: Pt): Pt | null => {
    const ei = hitElement(elements, p, 0)
    let r = PIN_HIT_PX / view.scale
    if (ei >= 0) {
      // Inside a part only a small zone around a pin draws a wire; small parts (constants,
      // tunnels) keep most of their body for moving.
      const b = bodyBox(elements[ei])
      r = Math.min(r, PIN_INSIDE_WORLD, 0.3 * Math.min(b[2] - b[0], b[3] - b[1]))
    }
    return hitConnector(elements, wires, p, r)
  }

  /** Nearest grid point on a wire, used to start a branch. */
  const pointOnWire = (wi: number, p: Pt): Pt => {
    const w = wires[wi]
    if (w.y1 === w.y2) return { x: Math.min(Math.max(snap(p.x), Math.min(w.x1, w.x2)), Math.max(w.x1, w.x2)), y: w.y1 }
    if (w.x1 === w.x2) return { x: w.x1, y: Math.min(Math.max(snap(p.y), Math.min(w.y1, w.y2)), Math.max(w.y1, w.y2)) }
    return Math.hypot(p.x - w.x1, p.y - w.y1) < Math.hypot(p.x - w.x2, p.y - w.y2) ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 }
  }

  // ---------- floating insert / paste ----------

  const floatingOrigin = (f: Floating, p: Pt): Pt => {
    if (f.kind === 'element') {
      const b = f.preview.box
      return snapPt({ x: p.x - (b[0] + b[2]) / 2, y: p.y - (b[1] + b[3]) / 2 })
    }
    const xs = [...f.elements.flatMap((e) => [e.box[0], e.box[2]]), ...f.wires.flatMap((w) => [w.x1, w.x2])]
    const ys = [...f.elements.flatMap((e) => [e.box[1], e.box[3]]), ...f.wires.flatMap((w) => [w.y1, w.y2])]
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    return snapPt({ x: p.x - cx, y: p.y - cy })
  }

  const placeFloating = async (p: Pt, keep: boolean): Promise<void> => {
    const f = useInsert.getState().floating
    if (!f) return
    const o = floatingOrigin(f, p)
    if (f.kind === 'element') {
      rememberElement(f.name)
      const s = await edit('doc.insertElement', { name: f.name, x: o.x, y: o.y, rot: f.rot })
      if (s) select({ elements: [s.elements.length - 1], wires: [] })
      if (!keep) cancelFloating()
      else useInsert.getState().set({ ...f, dragging: false })
    } else {
      const before = doc.snapshot
      const s = await edit('doc.paste', { text: f.text, dx: o.x, dy: o.y })
      if (s) select(newItems(before, s))
      cancelFloating()
    }
  }

  // A component dragged out of the palette is placed where the pointer is released.
  useEffect(() => {
    if (!floating || floating.kind !== 'element' || !floating.dragging) return
    const move = (e: PointerEvent): void => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) setPointer(world(e))
      else setPointer(null)
    }
    const up = (e: PointerEvent): void => {
      const r = ref.current?.getBoundingClientRect()
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        run(placeFloating(world(e), false))
        ref.current?.focus()
      } else cancelFloating()
    }
    const cancel = (): void => cancelFloating()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('blur', cancel)
    }
  })

  // ---------- pointer handling ----------

  const onPointerDown = (e: React.PointerEvent): void => {
    ref.current?.focus()
    const { sx, sy } = local(e)
    const p = toWorld(view, sx, sy)
    if (e.button === 1 || (e.button === 0 && spaceDown) || (e.button === 0 && presentation && !sim)) {
      e.currentTarget.setPointerCapture(e.pointerId)
      setGesture({ type: 'pan', sx, sy, view })
      return
    }
    if (e.button !== 0) return
    const f = useInsert.getState().floating
    if (f) {
      run(placeFloating(p, e.altKey))
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)

    if (sim) {
      const onElement = elements.some((el) => el.interactive && p.x >= el.box[0] && p.x <= el.box[2] && p.y >= el.box[1] && p.y <= el.box[3])
      if (onElement) run(simCall('sim.mouse', { type: 'press', x: Math.round(p.x), y: Math.round(p.y), sx: Math.round(e.screenX), sy: Math.round(e.screenY) }))
      setGesture({ type: 'sim', sx, sy, world: p, moved: false, onElement, view })
      return
    }
    if (doc.snapshot.locked) {
      setGesture({ type: 'pan', sx, sy, view })
      return
    }

    const g = gRef.current
    if (g.type === 'wire' && g.chained) {
      finishOrContinueWire(snapPt(p), e.shiftKey)
      return
    }

    const mods = e.shiftKey || e.metaKey
    const ei = hitElement(elements, p)
    const wizard = useStore.getState().pinWizard
    if (wizard !== null) {
      // Pin numbering mode: each click on an input or output gives it the next number.
      const el = ei >= 0 ? elements[ei] : null
      if (el && (el.name === 'In' || el.name === 'Out' || el.name === 'Clock')) {
        run(edit('edit.setPinNumber', { element: ei, pin: String(wizard) }).then(() => useStore.setState({ pinWizard: wizard + 1 })))
      }
      return
    }
    // A selected part always moves; otherwise a press near a pin draws a wire.
    const pin = ei >= 0 && selected.e.has(ei) ? null : connectorAt(p)
    if (pin && !e.altKey && !mods) {
      setGesture({ type: 'press', sx, sy, world: p, onPin: pin })
      return
    }
    if (ei >= 0) {
      if (mods) select(toggle(doc.selection, 'elements', ei))
      else if (!selected.e.has(ei)) select({ elements: [ei], wires: [] })
      setGesture({ type: 'press', sx, sy, world: p, onPin: null })
      return
    }
    const wi = hitWire(wires, p, WIRE_HIT_PX / view.scale)
    if (wi >= 0) {
      if (mods) {
        select(toggle(doc.selection, 'wires', wi))
        setGesture({ type: 'press', sx, sy, world: p, onPin: null })
      } else if (selected.w.has(wi) || e.altKey) {
        // A selected wire (or ⌥) moves.
        if (!selected.w.has(wi)) select({ elements: [], wires: [wi] })
        setGesture({ type: 'press', sx, sy, world: p, onPin: null })
      } else {
        // Dragging from a wire draws a branch; a click only selects the wire.
        setGesture({ type: 'press', sx, sy, world: p, onPin: pointOnWire(wi, p), wire: wi })
      }
      return
    }
    const additive = e.shiftKey || e.metaKey
    if (!additive) select(EMPTY_SEL)
    setGesture({ type: 'marquee', start: p, end: p, additive, base: additive ? doc.selection : EMPTY_SEL })
  }

  const onPointerMove = (e: React.PointerEvent): void => {
    const { sx, sy } = local(e)
    const p = toWorld(view, sx, sy)
    setPointer(p)
    const g = gRef.current
    switch (g.type) {
      case 'pan':
        setView({ ...g.view, x: g.view.x + sx - g.sx, y: g.view.y + sy - g.sy })
        return
      case 'sim': {
        const moved = g.moved || Math.hypot(sx - g.sx, sy - g.sy) > DRAG_THRESHOLD_PX
        if (g.onElement) {
          if (moved) run(simCall('sim.mouse', { type: 'drag', x: Math.round(p.x), y: Math.round(p.y), sx: Math.round(e.screenX), sy: Math.round(e.screenY) }))
        } else if (moved) setView({ ...g.view, x: g.view.x + sx - g.sx, y: g.view.y + sy - g.sy })
        if (moved !== g.moved) setGesture({ ...g, moved })
        return
      }
      case 'press':
        if (Math.hypot(sx - g.sx, sy - g.sy) > DRAG_THRESHOLD_PX) {
          if (g.onPin) {
            // A branch leaves its wire at a right angle, so it does not run along the wire.
            const w = g.wire !== undefined ? wires[g.wire] : null
            const lockDir = !!w && (w.x1 === w.x2 || w.y1 === w.y2)
            setGesture({ type: 'wire', points: [g.onPin], end: snapPt(p), horizontalFirst: w ? w.x1 === w.x2 : true, chained: false, lockDir })
          }
          else setGesture({ type: 'move', start: g.world, dx: 0, dy: 0 })
        }
        return
      case 'move':
        setGesture({ ...g, dx: snap(p.x - g.start.x), dy: snap(p.y - g.start.y) })
        return
      case 'wire': {
        const end = snapPt(p)
        const last = g.points[g.points.length - 1]
        // The first leg follows the direction the user moved first.
        let hf = g.horizontalFirst
        if (!g.lockDir && g.end.x === last.x && g.end.y === last.y) hf = Math.abs(end.x - last.x) >= Math.abs(end.y - last.y)
        setGesture({ ...g, end, horizontalFirst: hf })
        return
      }
      case 'marquee':
        setGesture({ ...g, end: p })
        return
      default:
        if (!sim) {
          const ei = hitElement(elements, p)
          const pin = ei >= 0 && selected.e.has(ei) ? null : connectorAt(p)
          const wi = pin || ei >= 0 ? -1 : hitWire(wires, p, WIRE_HIT_PX / view.scale)
          setHover(pin)
          setHoverWire(wi)
          setHoverKind(pin || (wi >= 0 && !selected.w.has(wi)) ? 'pin' : ei >= 0 || wi >= 0 ? 'item' : 'none')
        } else setHoverKind(elements.some((el) => el.interactive && p.x >= el.box[0] && p.x <= el.box[2] && p.y >= el.box[1] && p.y <= el.box[3]) ? 'item' : 'none')
    }
  }

  const onPointerUp = (e: React.PointerEvent): void => {
    const g = gRef.current
    const p = world(e)
    switch (g.type) {
      case 'sim':
        if (g.onElement) {
          const base = { x: Math.round(p.x), y: Math.round(p.y), sx: Math.round(e.screenX), sy: Math.round(e.screenY) }
          run(
            (async () => {
              await simCall('sim.mouse', { type: 'release', ...base })
              if (!g.moved) {
                const r = (await simCall('sim.mouse', { type: 'click', x: Math.round(g.world.x), y: Math.round(g.world.y), sx: base.sx, sy: base.sy })) as { editValue?: EditValue } | null
                if (r?.editValue) setEditValue(r.editValue)
                const m = (r as { memory?: { element: number } } | null)?.memory
                if (m) useStore.setState({ memoryOf: m.element })
              }
            })(),
          )
        }
        break
      case 'press':
        if (g.wire !== undefined) {
          select({ elements: [], wires: [g.wire] })
          break
        }
        if (g.onPin) {
          // A click on a pin starts a wire that follows the pointer; each click adds a corner.
          setGesture({ type: 'wire', points: [g.onPin], end: g.onPin, horizontalFirst: true, chained: true })
          return
        }
        break
      case 'move':
        if (g.dx !== 0 || g.dy !== 0) run(edit('doc.move', { ...doc.selection, dx: g.dx, dy: g.dy }, doc.selection))
        break
      case 'wire': {
        if (!g.chained) {
          const pts = [...g.points, ...route(g.points[g.points.length - 1], g.end, g.horizontalFirst).slice(1)]
          if (g.end.x !== g.points[0].x || g.end.y !== g.points[0].y) run(edit('doc.insertWires', { points: pts.map((q) => [q.x, q.y]) }))
          break
        }
        return
      }
      case 'marquee': {
        const b = normBox(g.start, g.end)
        const inside = itemsInBox(elements, wires, b)
        select(
          g.additive
            ? { elements: union(g.base.elements, inside.elements), wires: union(g.base.wires, inside.wires) }
            : inside,
        )
        break
      }
    }
    setGesture({ type: 'none' })
  }

  /** True if a wire ending at p connects to a pin or another wire. */
  const wireTarget = (p: Pt): boolean => hitConnector(elements, wires, p, 1) !== null || hitWire(wires, p, 1) >= 0

  const finishOrContinueWire = (p: Pt, forceEnd: boolean): void => {
    const g = gRef.current
    if (g.type !== 'wire') return
    const last = g.points[g.points.length - 1]
    if (p.x === last.x && p.y === last.y) {
      setGesture({ type: 'none' })
      return
    }
    const pts = [...g.points, ...route(last, p, g.horizontalFirst).slice(1)]
    const onTarget = hitConnector(elements, wires, p, 1) !== null || hitWire(wires, p, 1) >= 0
    if (onTarget || forceEnd) {
      run(edit('doc.insertWires', { points: pts.map((q) => [q.x, q.y]) }))
      setGesture({ type: 'none' })
    } else setGesture({ ...g, points: pts, end: p })
  }

  const onDoubleClick = (e: React.MouseEvent): void => {
    if (sim) return
    const p = world(e)
    const g = gRef.current
    if (g.type === 'wire' && g.chained) {
      finishOrContinueWire(snapPt(p), true)
      return
    }
    const i = hitElement(elements, p)
    if (i < 0) return
    const el = elements[i]
    if (el.file) run(openPath(el.file))
    else window.dispatchEvent(new CustomEvent('dn-inspector-focus'))
  }

  // Right click: select what is under the pointer and show the native context menu.
  const onContextMenu = (e: React.MouseEvent): void => {
    e.preventDefault()
    if (sim) return
    const p = world(e)
    const ei = hitElement(elements, p)
    const wi = ei < 0 ? hitWire(wires, p, WIRE_HIT_PX / view.scale) : -1
    let sel = doc.selection
    if (ei >= 0 && !selected.e.has(ei)) sel = { elements: [ei], wires: [] }
    else if (wi >= 0 && !selected.w.has(wi)) sel = { elements: [], wires: [wi] }
    else if (ei < 0 && wi < 0) sel = EMPTY_SEL
    select(sel)
    const has = sel.elements.length + sel.wires.length > 0
    const el = ei >= 0 ? elements[ei] : null
    const items = has
      ? [
          ...(el?.file ? [{ id: 'openPath:' + el.file, label: t('openSubcircuit') }, { id: '-', label: '' }] : []),
          { id: 'rotate', label: t('rotate') },
          { id: 'duplicate', label: t('duplicate') },
          { id: 'copy', label: t('copy') },
          { id: 'cut', label: t('cut') },
          { id: '-', label: '' },
          { id: 'delete', label: t('delete') },
          ...(el && sel.elements.length === 1 ? [{ id: '-', label: '' }, { id: 'help:' + el.name, label: t('help') }] : []),
        ]
      : [
          { id: 'paste', label: t('paste') },
          { id: 'selectAll', label: t('selectAll') },
          { id: '-', label: '' },
          { id: 'circuitSettings', label: t('circuitSettings') },
          { id: 'fit', label: t('fit') },
        ]
    void dn.contextMenu(items)
  }

  const onWheel = (e: React.WheelEvent): void => {
    const { sx, sy } = local(e)
    if (e.ctrlKey || e.metaKey) setView(zoomAt(view, Math.exp(-e.deltaY * WHEEL_ZOOM_SPEED * (e.ctrlKey ? 4 : 1)), sx, sy))
    else setView({ ...view, x: view.x - e.deltaX, y: view.y - e.deltaY })
  }

  const cancelGesture = (): boolean => {
    if (useStore.getState().pinWizard !== null) {
      useStore.setState({ pinWizard: null })
      return true
    }
    if (editValue) {
      setEditValue(null)
      return true
    }
    if (useInsert.getState().floating) {
      cancelFloating()
      return true
    }
    if (gRef.current.type !== 'none') {
      setGesture({ type: 'none' })
      return true
    }
    return false
  }

  // Space: hold and drag to pan, tap to start or stop the simulation. Escape cancels.
  const spacePanned = useRef(false)
  // Set when Space went down on the canvas, so a Space that started elsewhere does not toggle.
  const spaceArmed = useRef(false)
  useEffect(() => {
    const canvasHasFocus = (): boolean => {
      const a = document.activeElement
      return !modalOpen() && (!a || a === document.body || !!ref.current?.contains(a))
    }
    const down = (e: KeyboardEvent): void => {
      if (isTyping(e)) return
      if (e.key === ' ' && !e.metaKey && !e.ctrlKey && canvasHasFocus()) {
        e.preventDefault()
        if (!e.repeat) {
          spaceArmed.current = true
          spacePanned.current = false
          setSpaceDown(true)
        }
      }
      if (e.key === 'Escape' && cancelGesture()) e.preventDefault()
    }
    const up = (e: KeyboardEvent): void => {
      if (e.key !== ' ') return
      setSpaceDown(false)
      const armed = spaceArmed.current
      spaceArmed.current = false
      if (!armed || isTyping(e) || e.metaKey || e.ctrlKey || spacePanned.current || !canvasHasFocus()) return
      run(toggleSim(e.shiftKey))
    }
    // Capture phase: cancelling a gesture comes before the global shortcuts.
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
    }
  })
  useEffect(() => {
    if (gesture.type === 'pan' && spaceDown) spacePanned.current = true
  }, [gesture, spaceDown])

  // In a running simulation, keys can press mapped buttons.
  useEffect(() => {
    if (!sim) return
    const send = (pressed: boolean) => (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.repeat || modalOpen()) return
      if (e.key === ' ' || e.key === 'Escape') return
      run(simCall('sim.key', { code: awtKeyCode(e), pressed }))
    }
    const d = send(true)
    const u = send(false)
    window.addEventListener('keydown', d)
    window.addEventListener('keyup', u)
    return () => {
      window.removeEventListener('keydown', d)
      window.removeEventListener('keyup', u)
    }
  }, [sim])

  // ---------- drawing ----------

  const moving = gesture.type === 'move' ? gesture : null
  const hidden = useMemo(() => {
    const h = new Set<string>()
    if (!moving) return h
    for (const i of doc.selection.elements) h.add(`e${i}`)
    for (const i of doc.selection.wires) h.add(`w${i}`)
    for (const r of rubberWires(elements, wires, doc.selection)) h.add(`w${r.i}`)
    return h
  }, [moving, doc.selection, elements, wires])

  const transform = `translate(${view.x} ${view.y}) scale(${view.scale})`
  const gridSize = GRID * view.scale
  const showGrid = gridSize >= 8 && gridSetting
  const errorSet = doc.error

  const marquee = gesture.type === 'marquee' ? normBox(gesture.start, gesture.end) : null
  const wirePreview =
    gesture.type === 'wire'
      ? [...gesture.points, ...route(gesture.points[gesture.points.length - 1], gesture.end, gesture.horizontalFirst).slice(1)]
      : null

  const empty = elements.length === 0 && wires.length === 0 && !floating

  const cls = [
    'canvas',
    sim ? 'is-sim' : '',
    spaceDown || gesture.type === 'pan' ? 'is-panning' : '',
    floating ? 'is-placing' : '',
    gesture.type === 'move' ? 'is-moving' : '',
    gesture.type === 'wire' || (gesture.type === 'none' && hoverKind === 'pin') ? 'on-pin' : '',
    gesture.type === 'none' && hoverKind === 'item' ? 'on-item' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      ref={ref}
      className={cls}
      tabIndex={0}
      aria-label={t('circuit')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setGesture({ type: 'none' })}
      onLostPointerCapture={() => {
        const g = gRef.current
        if (g.type === 'pan' || g.type === 'marquee') setGesture({ type: 'none' })
      }}
      onPointerLeave={() => {
        setHover(null)
        if (!useInsert.getState().floating) setPointer(null)
      }}
      onDoubleClick={onDoubleClick}
      onWheel={onWheel}
      onContextMenu={onContextMenu}
    >
      <svg className="canvas-svg" width={size.w} height={size.h}>
        <defs>
          <pattern
            id={`grid-${doc.id}`}
            width={gridSize}
            height={gridSize}
            patternUnits="userSpaceOnUse"
            x={view.x % gridSize}
            y={view.y % gridSize}
          >
            <circle cx={0.75} cy={0.75} r={Math.min(1.1, 0.5 + view.scale * 0.4)} className="grid-dot" />
          </pattern>
        </defs>
        {showGrid && !presentation && <rect width="100%" height="100%" fill={`url(#grid-${doc.id})`} />}
        <g transform={transform} className="drawing">
          {errorSet && (
            <g className="error-marks">
              {errorSet.elements.map((i) => elements[i] && <BoxMark key={`e${i}`} b={elements[i].box} pad={8} />)}
              {errorSet.wires.map((i) => wires[i] && <line key={`w${i}`} x1={wires[i].x1} y1={wires[i].y1} x2={wires[i].x2} y2={wires[i].y2} />)}
            </g>
          )}
          <Layer elements={elements} wires={wires} ek={ek} wk={wk} hidden={hidden} presentation={presentation} />
          {!sim && <SelectionMarks elements={elements} wires={wires} sel={doc.selection} hidden={!!moving} />}
          {moving && (
            <MovePreview elements={elements} wires={wires} sel={doc.selection} dx={moving.dx} dy={moving.dy} ek={ek} wk={wk} />
          )}
          {!sim && gesture.type === 'none' && hoverWire >= 0 && wires[hoverWire] && (
            <line className="wire-hover" x1={wires[hoverWire].x1} y1={wires[hoverWire].y1} x2={wires[hoverWire].x2} y2={wires[hoverWire].y2} />
          )}
          {wirePreview && <polyline className="wire-preview" points={wirePreview.map((q) => `${q.x},${q.y}`).join(' ')} />}
          {gesture.type === 'wire' && wireTarget(gesture.end) && <circle className="wire-target" cx={gesture.end.x} cy={gesture.end.y} r={7} />}
          {hover && !sim && gesture.type === 'none' && !floating && <circle className="pin-hover" cx={hover.x} cy={hover.y} r={6} />}
          {marquee && (
            <rect className="marquee" x={marquee[0]} y={marquee[1]} width={marquee[2] - marquee[0]} height={marquee[3] - marquee[1]} />
          )}
          {floating && pointer && <FloatingGhost f={floating} origin={floatingOrigin(floating, pointer)} />}
        </g>
      </svg>
      {empty && !sim && <EmptyState />}
      {editValue && (
        <InputPopover
          value={editValue}
          view={view}
          onClose={() => {
            setEditValue(null)
            ref.current?.focus()
          }}
        />
      )}
    </div>
  )
}

function BoxMark({ b, pad }: { b: [number, number, number, number]; pad: number }): React.JSX.Element {
  return <rect x={b[0] - pad} y={b[1] - pad} width={b[2] - b[0] + pad * 2} height={b[3] - b[1] + pad * 2} rx={6} />
}

function SelectionMarks({ elements, wires, sel, hidden }: { elements: ElementInfo[]; wires: WireInfo[]; sel: Selection; hidden: boolean }): React.JSX.Element | null {
  if (hidden) return null
  return (
    <g className="selection">
      {sel.wires.map((i) => wires[i] && <line key={`w${i}`} x1={wires[i].x1} y1={wires[i].y1} x2={wires[i].x2} y2={wires[i].y2} />)}
      {sel.elements.map((i) => elements[i] && <BoxMark key={`e${i}`} b={bodyBox(elements[i])} pad={5} />)}
    </g>
  )
}

type Rubber = { i: number; x1: number; y1: number; x2: number; y2: number }

/** Unselected wires with an end on a moved pin or wire end. These ends follow the move. */
function rubberWires(elements: ElementInfo[], wires: WireInfo[], sel: Selection): Rubber[] {
  const anchors = new Set<string>()
  for (const i of sel.elements) for (const p of elements[i]?.pins ?? []) anchors.add(`${p[0]},${p[1]}`)
  const selW = new Set(sel.wires)
  for (const i of sel.wires) {
    const w = wires[i]
    if (!w) continue
    anchors.add(`${w.x1},${w.y1}`)
    anchors.add(`${w.x2},${w.y2}`)
  }
  const out: Rubber[] = []
  wires.forEach((w, i) => {
    if (selW.has(i)) return
    const a = anchors.has(`${w.x1},${w.y1}`)
    const b = anchors.has(`${w.x2},${w.y2}`)
    if (a || b) out.push({ i, x1: a ? 1 : 0, y1: 0, x2: b ? 1 : 0, y2: 0 })
  })
  return out
}

function MovePreview({ elements, wires, sel, dx, dy, ek, wk }: { elements: ElementInfo[]; wires: WireInfo[]; sel: Selection; dx: number; dy: number; ek: string[]; wk: string[] }): React.JSX.Element {
  const rubber = rubberWires(elements, wires, sel)
  return (
    <g className="move-preview">
      {rubber.map((r) => {
        const w = wires[r.i]
        return (
          <line
            key={`r${r.i}`}
            className="rubber"
            x1={w.x1 + (r.x1 ? dx : 0)}
            y1={w.y1 + (r.x1 ? dy : 0)}
            x2={w.x2 + (r.x2 ? dx : 0)}
            y2={w.y2 + (r.x2 ? dy : 0)}
          />
        )
      })}
      <g transform={`translate(${dx} ${dy})`}>
        {sel.wires.map((i) => wires[i] && <Frag key={`w${i}`} k={wk[i]} />)}
        {sel.elements.map((i) => elements[i] && <Frag key={`e${i}`} k={ek[i]} />)}
      </g>
    </g>
  )
}

function FloatingGhost({ f, origin }: { f: Floating; origin: Pt }): React.JSX.Element {
  if (f.kind === 'element')
    return (
      <g className="ghost" transform={`translate(${origin.x} ${origin.y})`} dangerouslySetInnerHTML={{ __html: f.preview.svg }} />
    )
  return (
    <g className="ghost" transform={`translate(${origin.x} ${origin.y})`}>
      {f.wires.map((w, i) => <line key={i} className="ghost-wire" x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />)}
      {f.elements.map((e, i) => <g key={i} dangerouslySetInnerHTML={{ __html: e.svg }} />)}
    </g>
  )
}

function EmptyState(): React.JSX.Element {
  const isMac = navigator.platform.toLowerCase().includes('mac')
  return (
    <div className="empty-state">
      <h2>{t('emptyTitle')}</h2>
      <p>{t('emptyBody', isMac ? '⌘K' : 'Ctrl+K')}</p>
      <ul>
        <li>{t('emptyHint1')}</li>
        <li>{t('emptyHint2')}</li>
      </ul>
    </div>
  )
}

function toggle(sel: Selection, kind: 'elements' | 'wires', i: number): Selection {
  const has = sel[kind].includes(i)
  return { ...sel, [kind]: has ? sel[kind].filter((x) => x !== i) : [...sel[kind], i] }
}

function union(a: number[], b: number[]): number[] {
  return [...new Set([...a, ...b])]
}

/** Items added by an edit: indices at the end of the new snapshot. */
function newItems(before: Snapshot, after: Snapshot): Selection {
  const el: number[] = []
  for (let i = before.elements.length; i < after.elements.length; i++) el.push(i)
  return { elements: el, wires: [] }
}

/**
 * True while a modal sheet (truth table, help, memory, ...) is open.
 * Its keys belong to the sheet, not to the circuit behind it.
 */
export function modalOpen(): boolean {
  return document.querySelector('[role="dialog"]') !== null
}

export function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

/** Maps a browser key to the Java AWT key code that Digital uses for button shortcuts. */
function awtKeyCode(e: KeyboardEvent): number {
  if (e.key.length === 1) {
    const c = e.key.toUpperCase().charCodeAt(0)
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90)) return c
  }
  const map: Record<string, number> = { Enter: 10, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Tab: 9, Backspace: 8 }
  return map[e.key] ?? 0
}

