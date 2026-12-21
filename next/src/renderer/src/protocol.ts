/** Types of the messages the Java sidecar sends. They mirror de.neemann.digital.next. */

export type Box = [number, number, number, number]
/** x, y, direction (0 input, 1 output, 2 both), name */
export type PinInfo = [number, number, number, string]

export type ElementInfo = {
  name: string
  x: number
  y: number
  rot: number
  box: Box
  tbox: Box
  /** Content key of the SVG fragment. */
  k: string
  /** Present only the first time a key is sent. */
  svg?: string
  pins: PinInfo[]
  label?: string
  meta?: boolean
  interactive?: boolean
  error?: boolean
  file?: string
  missing?: boolean
}

export type WireInfo = { x1: number; y1: number; x2: number; y2: number; k: string; svg?: string }

export type Snapshot = {
  docId: number
  version: number
  file: string | null
  modified: boolean
  canUndo: boolean
  canRedo: boolean
  /** Opened from a file and changed since: "Revert to Opened Version" can restore it. */
  canRevert: boolean
  undoLabel?: string
  redoLabel?: string
  locked: boolean
  elements: ElementInfo[]
  wires: WireInfo[]
}

export type SimFrame = {
  docId: number
  elements?: ElementInfo[]
  wires?: WireInfo[]
  ek?: string[]
  wk?: string[]
  svgs?: Record<string, string>
  running: boolean
  micro: boolean
  realTime: boolean
  canStep: boolean
  canRunToBreak: boolean
  clocks: number
  status?: string
  /** Sent with the first frame: the recorded signals. */
  signals?: { names: string[]; bits: number[] }
  /** Values recorded since the last frame, one row per step. */
  rows?: string[][]
  /** Text of Terminal components and pending keys of Keyboard components. */
  io?: IoDevice[]
  /** Pictures written while a GIF recording runs. */
  gifFrames?: number
  /** Displays that changed since the last frame. */
  displays?: Display[]
}

export type IoDevice = { kind: 'terminal' | 'keyboard'; label: string; text: string }

export type Display =
  | { id: number; kind: 'ledmatrix'; label: string; rows: number; data: string[]; color: string; persist: boolean; lastCol: number }
  | { id: number; kind: 'image'; label: string; png: string; width: number; height: number }
  | { id: number; kind: 'scope'; label: string; names: string[]; rows: string[][] }

export type FolderTestFile = { name: string; path: string; status: 'unknown' | 'passed' | 'failed' | 'error'; message: string }

export type Memory = { element: number; label: string; dataBits: number; addrBits: number; size: number; words: string[] }

export type SimError = { docId?: number; error: string; errorElements: number[]; errorWires: number[] }

export type LibNode = {
  name: string
  label: string
  leaf?: boolean
  custom?: boolean
  hidden?: boolean
  file?: string
  description?: string
  icon?: { svg: string; box: Box; tbox: Box; pins: PinInfo[] }
  children?: LibNode[]
}

export type Preview = { svg: string; box: Box; tbox: Box; x: number; y: number; rot: number; pins: PinInfo[] }

export type AttrType =
  | 'bool' | 'int' | 'long' | 'string' | 'text' | 'invalue' | 'color' | 'file' | 'rotation'
  | 'enum' | 'data' | 'testcase' | 'inverter' | 'colorscheme' | 'unsupported'

export type AttrInfo = {
  key: string
  name: string
  description: string
  secondary: boolean
  panel: string | null
  dependsOn?: string
  enabled: boolean
  type: AttrType
  value: unknown
  options?: ({ value: string; label: string } | string)[]
  suggestions?: number[]
  min?: number
  max?: number
  directory?: boolean
  isDefault?: boolean
  default?: string
}

export type AttrsResult = { title: string; name?: string; help?: string; attrs: AttrInfo[] }

export type TestRow = { cells: { v: string; exp?: string; ok: boolean }[]; ok: boolean; desc?: string }
export type TestCaseResult = {
  name: string
  passed: boolean
  error?: string
  names: string[]
  rows: TestRow[]
  total: number
  failed: number
  truncated?: boolean
}
export type TestResults = { cases: TestCaseResult[] }

export type TruthTableResult = {
  inputs: string[]
  outputs: string[]
  rows: string[][]
  expressions: { name: string; expr: string; latex?: string }[]
  kmaps: KMap[]
  rowsTotal: number
  exprError?: string
}

export type KMap = {
  output: string
  vars: string[]
  width: number
  height: number
  cells: { row: number; col: number; value: string }[]
  headerTop: string[]
  headerLeft: string[]
  covers: { row: number; col: number; w: number; h: number; color: number }[]
}

/** A state of a state machine (.fsm), as the sidecar describes it. */
export type FsmState = { name: string; number: number; values: string; initial: boolean; defaultDC: boolean; x: number; y: number; r: number }
/** A transition between two states; x and y is the handle of its curve. */
export type FsmTransition = { from: number; to: number; condition: string; values: string; x: number; y: number }
/** A state machine open in the sidecar. */
export type Fsm = {
  fsmId: number
  file: string | null
  modified: boolean
  canUndo: boolean
  canRedo: boolean
  canRevert: boolean
  states: FsmState[]
  transitions: FsmTransition[]
}
