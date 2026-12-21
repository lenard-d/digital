import { core, CoreError, dn } from './api'
import { activeDoc, applyFrame, autoSaves, cacheItems, EMPTY_SEL, toast, useStore, type DocState, type Selection } from './store'
import type { LibNode, SimError, SimFrame, Snapshot, TestResults } from './protocol'
import { t } from '../../shared/i18n'
import { confirmCloseMachine, openMachine } from './fsm/machines'

function fileName(path: string | null): string {
  if (!path) return t('untitled')
  // The tab shows the name without ".dig"; the full path is in the tooltip.
  return (path.split(/[\\/]/).pop() ?? path).replace(/\.dig$/i, '')
}

export const docTitle = (d: DocState): string => fileName(d.snapshot.file)

function report(e: unknown): void {
  const msg = e instanceof CoreError || e instanceof Error ? e.message : String(e)
  toast(msg, 'error')
  if (e instanceof CoreError && e.detail) console.warn(e.detail)
}

const pending = new Set<Promise<unknown>>()

/** Runs an async action and reports errors as a toast. */
export function run(p: Promise<unknown>): void {
  pending.add(p)
  p.catch(report).finally(() => pending.delete(p))
}

/** Resolves when every action started with run() has finished and the result is drawn. */
export async function settled(): Promise<void> {
  while (pending.size) await Promise.allSettled([...pending])
  await new Promise((r) => requestAnimationFrame(r))
}

async function loadLibrary(docId: number): Promise<void> {
  const library = await core<LibNode>('lib.tree', { docId })
  useStore.getState().setDoc(docId, () => ({ library }))
}

export async function newDoc(): Promise<void> {
  const s = await core<Snapshot>('doc.new')
  useStore.getState().addDoc(s)
  useStore.setState({ panelOpen: false })
  await loadLibrary(s.docId)
}

export async function openPath(path: string): Promise<void> {
  const lower = path.toLowerCase()
  if (lower.endsWith('.fsm')) return openMachine(path)
  if (lower.endsWith('.tru')) {
    const table = await core<NonNullable<ReturnType<typeof useStore.getState>['analysisTable']>>('table.open', { path })
    useStore.setState({ analysisOpen: 'table', analysisTable: table })
    return
  }
  const existing = useStore.getState().docs.find((d) => d.snapshot.file === path)
  if (existing) {
    useStore.setState({ activeId: existing.id })
    return
  }
  const s = await core<Snapshot>('doc.open', { path })
  useStore.getState().addDoc(s)
  await dn.addRecent(path)
  await loadLibrary(s.docId)
}

export async function openDialog(): Promise<void> {
  const paths = (await dn.openDialog()) as string[]
  for (const p of paths) await openPath(p)
}

/** Replaces the snapshot of a document after an edit. */
export function applySnapshot(s: Snapshot, selection?: Selection): void {
  cacheItems(s.elements)
  cacheItems(s.wires)
  useStore.getState().setDoc(s.docId, (d) => ({
    snapshot: s,
    selection: selection ?? clampSelection(d.selection, s),
    error: null,
  }))
}

function clampSelection(sel: Selection, s: Snapshot): Selection {
  return {
    elements: sel.elements.filter((i) => i < s.elements.length),
    wires: sel.wires.filter((i) => i < s.wires.length),
  }
}

/** Sends an edit to the core and shows the result. */
export async function edit(method: string, params: Record<string, unknown>, selection?: Selection): Promise<Snapshot | null> {
  const d = activeDoc()
  if (!d) return null
  if (d.sim) {
    toast(t('editLocked'))
    return null
  }
  const s = await core<Snapshot>(method, { docId: d.id, ...params })
  applySnapshot(s, selection)
  return s
}

export async function save(d: DocState | undefined = activeDoc(), as = false): Promise<boolean> {
  if (!d) return false
  let path = d.snapshot.file
  if (!path || as) {
    path = (await dn.saveDialog({ defaultPath: d.snapshot.file ?? `${t('untitled')}.dig` })) as string | null
    if (!path) return false
    if (!path.toLowerCase().endsWith('.dig')) path += '.dig'
  }
  const s = await core<Snapshot>('doc.save', { docId: d.id, path })
  applySnapshot(s)
  await dn.addRecent(path)
  toast(t('savedTo', fileName(path)))
  if (as) await loadLibrary(d.id)
  return true
}

/**
 * Saves a document to its own file without a dialog or message. Used by auto save.
 * Returns 'conflict' and writes nothing if another program changed or deleted the file.
 */
export async function writeDoc(d: DocState): Promise<'saved' | 'conflict'> {
  if (!d.snapshot.file) throw new Error(t('untitled'))
  const r = await core<Snapshot | { conflict: true }>('doc.save', { docId: d.id, path: d.snapshot.file, ifUnchanged: true })
  if ('conflict' in r) return 'conflict'
  applySnapshot(r)
  return 'saved'
}

/**
 * Asks to save unsaved changes. Returns false if the user cancels.
 * With auto save on, a file is saved without the question; if that fails, the question comes.
 */
export async function confirmClose(d: DocState): Promise<boolean> {
  if (!d.snapshot.modified) return true
  if (!d.sim && autoSaves(d.snapshot.file) && (await writeDoc(d).catch(() => null)) === 'saved') return true
  useStore.setState({ activeId: d.id })
  const answer = (await dn.unsavedDialog(docTitle(d))) as 'save' | 'cancel' | 'discard'
  if (answer === 'cancel') return false
  if (answer === 'save') return save(d)
  return true
}

export async function closeDoc(d: DocState | undefined = activeDoc()): Promise<void> {
  if (!d) return
  if (!(await confirmClose(d))) return
  await core('doc.close', { docId: d.id })
  useStore.getState().removeDoc(d.id)
}

export async function closeAll(): Promise<boolean> {
  const { docs, machines } = useStore.getState()
  for (const d of docs) if (!(await confirmClose(d))) return false
  for (const m of machines) if (!(await confirmCloseMachine(m))) return false
  return true
}

/**
 * Restores the circuit as it was on disk when it was opened. It is an edit like any
 * other, so undo brings the changes back and auto save writes it.
 */
export async function revertToOpened(): Promise<void> {
  if (!activeDoc()?.snapshot.canRevert) return
  if (await edit('doc.revert', { label: t('revertToOpened') })) toast(t('reverted'))
}

export async function undo(): Promise<void> {
  await edit('doc.undo', {}, EMPTY_SEL)
}

export async function redo(): Promise<void> {
  await edit('doc.redo', {}, EMPTY_SEL)
}

export async function deleteSelection(): Promise<void> {
  const d = activeDoc()
  if (!d || (d.selection.elements.length === 0 && d.selection.wires.length === 0)) return
  await edit('doc.delete', d.selection, EMPTY_SEL)
}

export async function rotateSelection(): Promise<void> {
  const d = activeDoc()
  if (!d || (d.selection.elements.length === 0 && d.selection.wires.length === 0)) return
  await edit('doc.move', { ...d.selection, dx: 0, dy: 0, rot: 1 }, d.selection)
}

export async function nudgeSelection(dx: number, dy: number): Promise<void> {
  const d = activeDoc()
  if (!d || (d.selection.elements.length === 0 && d.selection.wires.length === 0)) return
  await edit('doc.move', { ...d.selection, dx, dy }, d.selection)
}

export async function copySelection(cut = false): Promise<void> {
  const d = activeDoc()
  if (!d || (d.selection.elements.length === 0 && d.selection.wires.length === 0)) return
  const r = await core<{ text: string | null }>('doc.copy', { docId: d.id, ...d.selection })
  if (r.text) await dn.writeClipboard(r.text)
  if (cut) await deleteSelection()
  else toast(t('copied'))
}

export function selectAll(): void {
  const d = activeDoc()
  if (!d) return
  useStore.getState().setDoc(d.id, () => ({
    selection: { elements: d.snapshot.elements.map((_, i) => i), wires: d.snapshot.wires.map((_, i) => i) },
  }))
}

// ---------- simulation ----------

export async function startSim(micro = false): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const r = await core<SimFrame | SimError>('sim.start', { docId: d.id, micro })
  if ('error' in r) {
    showSimError(d.id, r)
    return
  }
  useStore.getState().setDoc(d.id, () => ({ selection: EMPTY_SEL, error: null }))
  applyFrame(r)
  // Circuits with a terminal or keyboard show their panel right away.
  if (r.io && r.io.length > 0) useStore.setState({ panelOpen: true, panelTab: 'io' })
  else if (r.displays && r.displays.length > 0) useStore.setState({ panelOpen: true, panelTab: 'displays' })
}

export async function stopSim(docId = activeDoc()?.id): Promise<void> {
  if (docId === undefined) return
  const d = useStore.getState().docs.find((x) => x.id === docId)
  if (!d?.sim) return
  const s = await core<Snapshot>('sim.stop', { docId })
  useStore.getState().setDoc(docId, () => ({ sim: null }))
  applySnapshot(s)
}

export function showSimError(docId: number, e: SimError): void {
  useStore.getState().setDoc(docId, () => ({
    error: { message: e.error, elements: e.errorElements, wires: e.errorWires },
  }))
}

export async function toggleSim(micro = false): Promise<void> {
  const d = activeDoc()
  if (!d) return
  if (d.sim) await stopSim(d.id)
  else await startSim(micro)
}

export async function simCall(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
  const d = activeDoc()
  if (!d?.sim) return null
  const r = await core<unknown>(method, { docId: d.id, ...params })
  if (r && typeof r === 'object' && 'docId' in (r as object)) applyFrame(r as SimFrame)
  return r
}

// ---------- tests ----------

export async function runTests(): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const tests = await core<TestResults>('test.run', { docId: d.id })
  useStore.getState().setDoc(d.id, () => ({ tests }))
  useStore.setState({ panelOpen: true, panelTab: 'tests' })
}

export function rememberElement(name: string): void {
  useStore.setState((s) => ({ recentElements: [name, ...s.recentElements.filter((n) => n !== name)].slice(0, 8) }))
}

/** Reloads documents whose file changed on disk and that have no unsaved changes. */
export async function refreshFromDisk(): Promise<void> {
  for (const d of useStore.getState().docs) {
    if (!d.snapshot.file || d.snapshot.modified || d.sim) continue
    const s = await core<Snapshot | null>('doc.refresh', { docId: d.id })
    if (s) applySnapshot(s, EMPTY_SEL)
  }
}
