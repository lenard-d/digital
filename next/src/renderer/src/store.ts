import { create } from 'zustand'
import type { Fsm, TruthTableResult, Display, FolderTestFile, ElementInfo, IoDevice, LibNode, SimFrame, Snapshot, TestResults, WireInfo } from './protocol'
import type { View } from './canvas/geometry'
import { appendValues, resetValues } from './panels/values'
import type { MachineView } from './fsm/fit'

/** Cache of SVG fragments by content key. Shared by all documents. */
export const svgCache = new Map<string, string>()

export function cacheItems(items: { k: string; svg?: string }[] | undefined): void {
  if (!items) return
  for (const it of items) if (it.svg !== undefined) svgCache.set(it.k, it.svg)
}

export type Selection = { elements: number[]; wires: number[] }
export const EMPTY_SEL: Selection = { elements: [], wires: [] }

export type SimState = {
  micro: boolean
  running: boolean
  canStep: boolean
  canRunToBreak: boolean
  realTime: boolean
  clocks: number
  status?: string
  /** Geometry while running; differs from the snapshot for generic circuits. */
  elements: ElementInfo[]
  wires: WireInfo[]
  ek: string[]
  wk: string[]
  io?: IoDevice[]
  displays?: Record<number, Display>
  gifFrames?: number
}

export type DocState = {
  id: number
  snapshot: Snapshot
  selection: Selection
  view: View | null
  sim: SimState | null
  error: { message: string; elements: number[]; wires: number[] } | null
  tests: TestResults | null
  library: LibNode | null
}

/** A state machine (.fsm) open in its own tab. Its tab id is negative, so it never equals a circuit's docId. */
export type MachineTab = {
  id: number
  fsm: Fsm
  /** Pan and zoom of the editor, kept while other tabs are shown. */
  view: MachineView
  /** Fit the view to the diagram when the editor is laid out next (after opening a file, or ⌘0). */
  fit?: boolean
}

export type PanelTab = 'tests' | 'values' | 'io' | 'displays'

export type Toast = { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void } }

type Store = {
  docs: DocState[]
  machines: MachineTab[]
  /** Tab ids (circuit docIds and machine ids) in the order of the tab bar. */
  tabOrder: number[]
  activeId: number | null
  paletteOpen: boolean
  inspectorOpen: boolean
  panelOpen: boolean
  panelTab: PanelTab
  presentation: boolean
  commandOpen: boolean
  /** Truth table sheet: of the current circuit, a new table, or with the expression field focused. */
  analysisOpen: 'circuit' | 'new' | 'expression' | 'table' | null
  /** Table shown when analysisOpen is 'table', for example from a state machine or a .tru file. */
  analysisTable: (TruthTableResult & { tableId: number }) | null
  shortcutsOpen: boolean
  statsOpen: boolean
  showGrid: boolean
  /** A one-line question in a sheet, for example the prefix to add. */
  prompt: { title: string; label: string; value: string; onSubmit: (v: string) => void } | null
  orderKind: 'inputs' | 'outputs' | 'measurements' | null
  /** Next pin number while the pin numbering mode is active. */
  pinWizard: number | null
  fixtureRows: number
  /** RAM element shown in the memory view while the simulation runs. */
  memoryOf: number | null
  folderTests: { folder: string; files: FolderTestFile[] | null } | null
  helpFor: string | null
  toasts: Toast[]
  recentElements: string[]
  language: string
  /** Saves files shortly after each change; see shell/autoSave.ts. */
  autoSave: boolean
  autoSaveDelayMs: number
  /** Folder of the bundled examples. Auto save never writes into it. */
  examplesFolder: string | null
  setDoc: (id: number, f: (d: DocState) => Partial<DocState>) => void
  addDoc: (s: Snapshot) => void
  removeDoc: (id: number) => void
  addMachine: (m: MachineTab) => void
  setMachine: (id: number, f: (m: MachineTab) => Partial<MachineTab>) => void
  removeMachine: (id: number) => void
  set: (p: Partial<Store>) => void
}

export const useStore = create<Store>((set) => ({
  docs: [],
  machines: [],
  tabOrder: [],
  activeId: null,
  paletteOpen: true,
  inspectorOpen: true,
  panelOpen: false,
  panelTab: 'tests',
  presentation: false,
  commandOpen: false,
  analysisOpen: null,
  analysisTable: null,
  shortcutsOpen: false,
  statsOpen: false,
  showGrid: true,
  prompt: null,
  orderKind: null,
  pinWizard: null,
  fixtureRows: 0,
  memoryOf: null,
  folderTests: null,
  helpFor: null,
  toasts: [],
  recentElements: [],
  language: 'de',
  autoSave: false,
  autoSaveDelayMs: 1000,
  examplesFolder: null,
  setDoc: (id, f) =>
    set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...f(d) } : d)) })),
  addDoc: (snapshot) => {
    cacheItems(snapshot.elements)
    cacheItems(snapshot.wires)
    set((s) => ({
      docs: [
        ...s.docs,
        { id: snapshot.docId, snapshot, selection: EMPTY_SEL, view: null, sim: null, error: null, tests: null, library: null },
      ],
      tabOrder: [...s.tabOrder, snapshot.docId],
      activeId: snapshot.docId,
    }))
  },
  removeDoc: (id) => set((s) => ({ docs: s.docs.filter((d) => d.id !== id), ...withoutTab(s, id) })),
  addMachine: (m) => set((s) => ({ machines: [...s.machines, m], tabOrder: [...s.tabOrder, m.id], activeId: m.id })),
  setMachine: (id, f) => set((s) => ({ machines: s.machines.map((m) => (m.id === id ? { ...m, ...f(m) } : m)) })),
  removeMachine: (id) => set((s) => ({ machines: s.machines.filter((m) => m.id !== id), ...withoutTab(s, id) })),
  set: (p) => set(p),
}))

/** Removes a tab from the order; if it was active, its neighbor becomes active. */
function withoutTab(s: { tabOrder: number[]; activeId: number | null }, id: number): { tabOrder: number[]; activeId: number | null } {
  const i = s.tabOrder.indexOf(id)
  const tabOrder = s.tabOrder.filter((x) => x !== id)
  if (s.activeId !== id) return { tabOrder, activeId: s.activeId }
  return { tabOrder, activeId: tabOrder[Math.min(i, tabOrder.length - 1)] ?? null }
}

export const activeMachine = (): MachineTab | undefined => {
  const s = useStore.getState()
  return s.machines.find((m) => m.id === s.activeId)
}

export function useActiveMachine(): MachineTab | undefined {
  return useStore((s) => s.machines.find((m) => m.id === s.activeId))
}

export const activeDoc = (): DocState | undefined => {
  const s = useStore.getState()
  return s.docs.find((d) => d.id === s.activeId)
}

export function useActiveDoc(): DocState | undefined {
  return useStore((s) => s.docs.find((d) => d.id === s.activeId))
}

/** Applies a simulation frame to the document. */
export function applyFrame(f: SimFrame): void {
  const st = useStore.getState()
  const doc = st.docs.find((d) => d.id === f.docId)
  if (!doc) return
  if (f.elements) cacheItems(f.elements)
  if (f.wires) cacheItems(f.wires)
  if (f.svgs) for (const [k, v] of Object.entries(f.svgs)) svgCache.set(k, v)
  if (f.signals) resetValues(f.docId, f.signals.names, f.signals.bits)
  if (f.rows) appendValues(f.docId, f.rows)
  const prev = doc.sim
  const elements = f.elements ?? prev?.elements ?? doc.snapshot.elements
  const wires = f.wires ?? prev?.wires ?? doc.snapshot.wires
  st.setDoc(f.docId, () => ({
    sim: {
      micro: f.micro,
      running: f.running,
      canStep: f.canStep,
      canRunToBreak: f.canRunToBreak,
      realTime: f.realTime,
      clocks: f.clocks,
      status: f.status,
      elements,
      wires,
      ek: f.ek ?? elements.map((e) => e.k),
      wk: f.wk ?? wires.map((w) => w.k),
      io: f.io ?? prev?.io,
      gifFrames: f.gifFrames,
      displays: f.displays ? { ...(prev?.displays ?? {}), ...Object.fromEntries(f.displays.map((x) => [x.id, x])) } : prev?.displays,
    },
  }))
}

/**
 * True if auto save may write this file: it has a path and is not one of the bundled examples.
 * Untitled documents still ask for a name with "Save". The file systems of macOS and Windows
 * ignore case by default, so the comparison does too.
 */
export function isAutoSaveFile(file: string | null, examplesFolder: string | null, ignoreCase: boolean): file is string {
  if (!file) return false
  if (!examplesFolder) return true
  const norm = (p: string): string => {
    const n = p.replace(/\\/g, '/').replace(/\/+$/, '')
    return ignoreCase ? n.toLowerCase() : n
  }
  return !norm(file).startsWith(norm(examplesFolder) + '/')
}

const caseInsensitiveFs = /mac|win/i.test(globalThis.navigator?.platform ?? '')

/** True if auto save is on and may write this file. */
export function autoSaves(file: string | null): boolean {
  const { autoSave, examplesFolder } = useStore.getState()
  return autoSave && isAutoSaveFile(file, examplesFolder, caseInsensitiveFs)
}

let toastId = 1
/** Shows a short message near the status bar. Errors stay longer. */
export function toast(text: string, tone: Toast['tone'] = 'info', action?: Toast['action']): void {
  const id = toastId++
  useStore.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone, action }] }))
  setTimeout(() => useStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'error' ? 8000 : 2600)
}
