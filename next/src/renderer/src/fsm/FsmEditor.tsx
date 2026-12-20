import { useEffect, useRef, useState } from 'react'
import { core, dn } from '../api'
import { run } from '../actions'
import { toast, useStore } from '../store'
import { t } from '../../../shared/i18n'
import { CloseIcon } from '../shell/Icon'
import type { TruthTableResult } from '../protocol'

type FState = { name: string; number: number; values: string; initial: boolean; defaultDC: boolean; x: number; y: number; r: number }
type FTrans = { from: number; to: number; condition: string; values: string; x: number; y: number }
type Fsm = { fsmId: number; file: string | null; modified: boolean; canUndo: boolean; canRedo: boolean; states: FState[]; transitions: FTrans[] }
type P = { x: number; y: number }
type Sel = { kind: 'state' | 'trans'; i: number } | null

/** Radius of a new state, as in Digital (State.DEFAULT_RAD). */
const STATE_R = 70
/** Movement that turns a press into a drag. */
const DRAG_PX = 4
/** Outer part of a state's circle that starts a transition instead of moving the state. */
const RIM = 0.72

type Gesture =
  | { type: 'none' }
  | { type: 'pan'; sx: number; sy: number; ox: number; oy: number }
  | { type: 'press'; sx: number; sy: number; target: Sel; rim: boolean; start: P }
  | { type: 'moveState'; i: number; dx: number; dy: number; start: P }
  | { type: 'moveTrans'; i: number; p: P }
  | { type: 'connect'; from: number; p: P }

/**
 * Editor for finite state machines. States, transitions, conditions and outputs are edited
 * here; the transition table and the circuit come from Digital's own FSM code.
 */
export function FsmEditor({ path }: { path: string | null }): React.JSX.Element {
  const close = (): void => {
    if (fsm) void core('fsm.close', { fsmId: fsm.fsmId })
    useStore.setState({ fsmOpen: null })
  }
  const [fsm, setFsm] = useState<Fsm | null>(null)
  const [sel, setSel] = useState<Sel>(null)
  /** Index of the state added last; its name field gets the focus. */
  const [added, setAdded] = useState<number | null>(null)
  const [g, setG] = useState<Gesture>({ type: 'none' })
  const [offset, setOffset] = useState<P>({ x: 400, y: 300 })
  const [scale, setScale] = useState(0.8)
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const load = path ? core<Fsm>('fsm.open', { path }) : core<Fsm>('fsm.new')
    load.then(setFsm).catch((e: Error) => toast(e.message, 'error'))
  }, [path])

  const id = fsm?.fsmId
  const editOp = (op: string, params: Record<string, unknown>): void => run(core<Fsm>('fsm.edit', { fsmId: id, op, ...params }).then(setFsm))

  /** Adds a state at p and selects it, so its name can be typed at once. */
  const addState = (p: P): void => {
    if (!fsm) return
    editOp('addState', { x: p.x, y: p.y })
    setSel({ kind: 'state', i: fsm.states.length })
    setAdded(fsm.states.length)
  }

  /** Free place for a new state: the middle of the visible area, or the nearest free spot around it. */
  const freeSpot = (): P => {
    const r = svgRef.current!.getBoundingClientRect()
    const center = { x: (r.width / 2 - offset.x) / scale, y: (r.height / 2 - offset.y) / scale }
    const states = fsm?.states ?? []
    const gap = 2.5 * (states[0]?.r ?? STATE_R)
    const free = (p: P): boolean => states.every((s) => Math.hypot(p.x - s.x, p.y - s.y) >= gap)
    for (let ring = 0; ring < 12; ring++)
      for (let k = 0; k < Math.max(1, ring * 6); k++) {
        const a = (2 * Math.PI * k) / Math.max(1, ring * 6)
        const p = { x: center.x + ring * gap * Math.cos(a), y: center.y + ring * gap * Math.sin(a) }
        if (free(p)) return p
      }
    return center
  }

  const world = (e: { clientX: number; clientY: number }): P => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left - offset.x) / scale, y: (e.clientY - r.top - offset.y) / scale }
  }

  const stateAt = (p: P): { i: number; rim: boolean } | null => {
    if (!fsm) return null
    for (let i = fsm.states.length - 1; i >= 0; i--) {
      const s = fsm.states[i]
      const d = Math.hypot(p.x - s.x, p.y - s.y)
      if (d <= s.r * 1.12) return { i, rim: d > s.r * RIM }
    }
    return null
  }
  const transAt = (p: P): number => (fsm ? fsm.transitions.findIndex((tr) => Math.hypot(p.x - tr.x, p.y - tr.y) < 18) : -1)

  const onDown = (e: React.PointerEvent): void => {
    if (!fsm) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    setAdded(null)
    const p = world(e)
    if (e.button === 1 || e.altKey) {
      setG({ type: 'pan', sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y })
      return
    }
    const ti = transAt(p)
    if (ti >= 0) {
      setSel({ kind: 'trans', i: ti })
      setG({ type: 'press', sx: e.clientX, sy: e.clientY, target: { kind: 'trans', i: ti }, rim: false, start: p })
      return
    }
    const st = stateAt(p)
    if (st) {
      setSel({ kind: 'state', i: st.i })
      setG({ type: 'press', sx: e.clientX, sy: e.clientY, target: { kind: 'state', i: st.i }, rim: st.rim, start: p })
      return
    }
    setSel(null)
    setG({ type: 'pan', sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y })
  }

  const onMove = (e: React.PointerEvent): void => {
    const p = world(e)
    if (g.type === 'pan') setOffset({ x: g.ox + e.clientX - g.sx, y: g.oy + e.clientY - g.sy })
    else if (g.type === 'press' && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > DRAG_PX && g.target) {
      if (g.target.kind === 'trans') setG({ type: 'moveTrans', i: g.target.i, p })
      else if (g.rim) setG({ type: 'connect', from: g.target.i, p })
      else setG({ type: 'moveState', i: g.target.i, dx: 0, dy: 0, start: g.start })
    } else if (g.type === 'moveState') setG({ ...g, dx: p.x - g.start.x, dy: p.y - g.start.y })
    else if (g.type === 'moveTrans') setG({ ...g, p })
    else if (g.type === 'connect') setG({ ...g, p })
  }

  const onUp = (e: React.PointerEvent): void => {
    if (!fsm) return
    const p = world(e)
    if (g.type === 'moveState') {
      const s = fsm.states[g.i]
      editOp('moveState', { index: g.i, x: s.x + g.dx, y: s.y + g.dy })
    } else if (g.type === 'moveTrans') editOp('moveTransition', { index: g.i, x: g.p.x, y: g.p.y })
    else if (g.type === 'connect') {
      const st = stateAt(p)
      if (st) {
        editOp('addTransition', { from: g.from, to: st.i, condition: '' })
        setSel({ kind: 'trans', i: fsm.transitions.length })
      }
    }
    setG({ type: 'none' })
  }

  const onKey = (e: React.KeyboardEvent): void => {
    const typing = (e.target as HTMLElement).tagName === 'INPUT'
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'z' && !typing) {
      run(core<Fsm>(e.shiftKey ? 'fsm.redo' : 'fsm.undo', { fsmId: id }).then(setFsm))
      setSel(null)
    } else if (mod && e.key.toLowerCase() === 's') {
      void save(false)
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && !typing && sel) {
      editOp(sel.kind === 'state' ? 'removeState' : 'removeTransition', { index: sel.i })
      setSel(null)
    } else if (e.key === 'Escape') {
      if (g.type !== 'none') setG({ type: 'none' })
      else close()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const save = async (as: boolean): Promise<void> => {
    if (!fsm) return
    let p = fsm.file
    if (!p || as) {
      p = (await dn.saveDialog({ defaultPath: fsm.file ?? `${t('fsmUntitled')}.fsm`, filters: [{ name: 'FSM', extensions: ['fsm'] }] })) as string | null
      if (!p) return
    }
    run(core<Fsm>('fsm.save', { fsmId: id, path: p }).then((r) => {
      setFsm(r)
      toast(t('savedTo', p!.split(/[\\/]/).pop()!))
    }))
  }

  const openTable = (): void =>
    run(
      core<TruthTableResult & { tableId: number }>('fsm.table', { fsmId: id }).then((table) =>
        useStore.setState({ analysisOpen: 'table', analysisTable: table }),
      ),
    )

  const states = fsm?.states ?? []
  const shown = (i: number): FState => {
    const s = states[i]
    return g.type === 'moveState' && g.i === i ? { ...s, x: s.x + g.dx, y: s.y + g.dy } : s
  }
  const selState = sel?.kind === 'state' ? states[sel.i] : null
  const selTrans = sel?.kind === 'trans' ? fsm?.transitions[sel.i] : null

  return (
    <div className="sheet-backdrop fsm-backdrop" onKeyDown={onKey}>
      <div className="sheet fsm-sheet" role="dialog" aria-label={t('fsmTitle')} tabIndex={-1}>
        <header>
          <h2>{t('fsmTitle')}{fsm?.file ? ` · ${fsm.file.split(/[\\/]/).pop()}` : ''}{fsm?.modified ? ' •' : ''}</h2>
          <span className="spacer" />
          <button type="button" onClick={() => addState(freeSpot())} disabled={!fsm}>{t('fsmAddState')}</button>
          <button type="button" onClick={() => run(core<Fsm>('fsm.undo', { fsmId: id }).then(setFsm))} disabled={!fsm?.canUndo}>{t('undo')}</button>
          <button type="button" onClick={() => void save(false)}>{t('save')}</button>
          <button type="button" onClick={() => void save(true)}>{t('saveAs')}</button>
          <button type="button" className="primary" onClick={openTable} disabled={states.length === 0}>{t('fsmToTable')}</button>
          <button type="button" className="icon-button" aria-label={t('close')} onClick={close}>
            <CloseIcon />
          </button>
        </header>
        <div className="fsm-body">
          <div className="fsm-canvas-wrap">
            <svg
              ref={svgRef}
              className="fsm-canvas"
              tabIndex={0}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onDoubleClick={(e) => {
                const p = world(e)
                if (!stateAt(p) && transAt(p) < 0) addState(p)
              }}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  const r = svgRef.current!.getBoundingClientRect()
                  const f = Math.exp(-e.deltaY * 0.01)
                  const ns = Math.min(3, Math.max(0.2, scale * f))
                  const sx = e.clientX - r.left
                  const sy = e.clientY - r.top
                  setOffset({ x: sx - ((sx - offset.x) * ns) / scale, y: sy - ((sy - offset.y) * ns) / scale })
                  setScale(ns)
                } else setOffset({ x: offset.x - e.deltaX, y: offset.y - e.deltaY })
              }}
            >
              <defs>
                <marker id="fsm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" className="fsm-arrowhead" />
                </marker>
              </defs>
              <g transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}>
                {fsm?.transitions.map((tr, i) => {
                  const a = shown(tr.from)
                  const b = shown(tr.to)
                  const c = g.type === 'moveTrans' && g.i === i ? g.p : { x: tr.x, y: tr.y }
                  return (
                    <g key={i} className={sel?.kind === 'trans' && sel.i === i ? 'fsm-trans selected' : 'fsm-trans'}>
                      <path d={transPath(a, b, c)} markerEnd="url(#fsm-arrow)" />
                      <circle cx={c.x} cy={c.y} r={5} className="fsm-handle" />
                      <text x={c.x} y={c.y - 10} className="fsm-label">
                        {tr.condition || '—'}
                        {tr.values ? ` / ${tr.values}` : ''}
                      </text>
                    </g>
                  )
                })}
                {g.type === 'connect' && (
                  <line className="fsm-connect" x1={shown(g.from).x} y1={shown(g.from).y} x2={g.p.x} y2={g.p.y} markerEnd="url(#fsm-arrow)" />
                )}
                {states.map((_, i) => {
                  const s = shown(i)
                  return (
                    <g key={i} className={sel?.kind === 'state' && sel.i === i ? 'fsm-state selected' : 'fsm-state'}>
                      {s.initial && <line className="fsm-initial" x1={s.x - s.r * 2} y1={s.y - s.r * 1.4} x2={s.x - s.r * 0.75} y2={s.y - s.r * 0.6} markerEnd="url(#fsm-arrow)" />}
                      <circle cx={s.x} cy={s.y} r={s.r} className="fsm-circle" />
                      <circle cx={s.x} cy={s.y} r={s.r * RIM} className="fsm-rim" />
                      <text x={s.x} y={s.y - 8} className="fsm-name">{s.name}</text>
                      <text x={s.x} y={s.y + 12} className="fsm-number">{s.number}</text>
                      {s.values && <text x={s.x} y={s.y + s.r + 18} className="fsm-values">{s.values}</text>}
                    </g>
                  )
                })}
              </g>
            </svg>
            {states.length === 0 && (
              <div className="empty-state">
                <h2>{t('fsmEmptyTitle')}</h2>
                <p>{t('fsmEmptyBody')}</p>
              </div>
            )}
            <p className="fsm-hint muted small">{t('fsmHint')}</p>
          </div>
          <aside className="fsm-props">
            {selState && sel && (
              <StateProps key={`s${sel.i}`} s={selState} isNew={sel.i === added} onChange={(v) => editOp('updateState', { index: sel.i, ...v })} />
            )}
            {selTrans && sel && (
              <TransProps
                key={`t${sel.i}-${fsm?.transitions.length}`}
                tr={selTrans}
                names={states.map((s) => s.name)}
                onChange={(v) => editOp('updateTransition', { index: sel.i, ...v })}
              />
            )}
            {!sel && <p className="inspector-note">{t('fsmNoSelection')}</p>}
          </aside>
        </div>
      </div>
    </div>
  )
}

/** Curve from state a to state b through the control point c, ending on the circles. */
function transPath(a: FState, b: FState, c: P): string {
  if (a === b || (a.x === b.x && a.y === b.y)) {
    // loop: leave and enter the state on both sides of the control point
    const ang = Math.atan2(c.y - a.y, c.x - a.x)
    const p0 = { x: a.x + a.r * Math.cos(ang - 0.45), y: a.y + a.r * Math.sin(ang - 0.45) }
    const p1 = { x: a.x + a.r * Math.cos(ang + 0.45), y: a.y + a.r * Math.sin(ang + 0.45) }
    const k = 1.35
    return `M${p0.x},${p0.y} C${c.x + (p0.x - a.x) * k},${c.y + (p0.y - a.y) * k} ${c.x + (p1.x - a.x) * k},${c.y + (p1.y - a.y) * k} ${p1.x},${p1.y}`
  }
  const start = toward(a, c)
  const end = toward(b, c)
  // quadratic control point so the curve passes through c
  const q = { x: 2 * c.x - (start.x + end.x) / 2, y: 2 * c.y - (start.y + end.y) / 2 }
  return `M${start.x},${start.y} Q${q.x},${q.y} ${end.x},${end.y}`
}

function toward(s: FState, c: P): P {
  const dx = c.x - s.x
  const dy = c.y - s.y
  const l = Math.hypot(dx, dy) || 1
  return { x: s.x + (dx / l) * s.r, y: s.y + (dy / l) * s.r }
}

function Field({ label, value, onCommit, mono, autoFocus }: { label: string; value: string; onCommit: (v: string) => void; mono?: boolean; autoFocus?: boolean }): React.JSX.Element {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <div className="attr">
      <label>{label}</label>
      <input
        className={mono ? 'mono' : undefined}
        value={v}
        spellCheck={false}
        autoFocus={autoFocus}
        onFocus={(e) => autoFocus && e.target.select()}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== value && onCommit(v)}
        onKeyDown={(e) => e.key === 'Enter' && v !== value && onCommit(v)}
      />
    </div>
  )
}

function StateProps({ s, isNew, onChange }: { s: FState; isNew: boolean; onChange: (v: Record<string, unknown>) => void }): React.JSX.Element {
  return (
    <div className="attr-list">
      <h3>{t('fsmState')}</h3>
      <Field label={t('fsmName')} value={s.name} onCommit={(name) => onChange({ name })} autoFocus={isNew} />
      <Field label={t('fsmNumber')} value={String(s.number)} onCommit={(n) => Number.isFinite(Number(n)) && onChange({ number: Number(n) })} />
      <Field label={t('fsmOutputs')} value={s.values} onCommit={(values) => onChange({ values })} mono />
      <p className="attr-help">{t('fsmOutputsHint')}</p>
      <div className="attr inline">
        <input id="fsm-initial" type="checkbox" className="switch" checked={s.initial} onChange={() => !s.initial && onChange({ initial: true })} />
        <label htmlFor="fsm-initial">{t('fsmInitial')}</label>
      </div>
      <div className="attr inline">
        <input id="fsm-dc" type="checkbox" className="switch" checked={s.defaultDC} onChange={(e) => onChange({ defaultDC: e.target.checked })} />
        <label htmlFor="fsm-dc">{t('fsmDefaultDC')}</label>
      </div>
    </div>
  )
}

function TransProps({ tr, names, onChange }: { tr: FTrans; names: string[]; onChange: (v: Record<string, unknown>) => void }): React.JSX.Element {
  return (
    <div className="attr-list">
      <h3>{t('fsmTransition')}</h3>
      <p className="muted small">{names[tr.from]} → {names[tr.to]}</p>
      <Field label={t('fsmCondition')} value={tr.condition} onCommit={(condition) => onChange({ condition })} mono />
      <p className="attr-help">{t('fsmConditionHint')}</p>
      <Field label={t('fsmTransOutputs')} value={tr.values} onCommit={(values) => onChange({ values })} mono />
    </div>
  )
}
