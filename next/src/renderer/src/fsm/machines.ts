import { core, dn } from '../api'
import { autoSaves, toast, useStore, type MachineTab } from '../store'
import type { Fsm, TruthTableResult } from '../protocol'
import { t } from '../../../shared/i18n'

/**
 * State machines (.fsm) in their own tabs: open, edit, save and close.
 * The editor view is in FsmEditor; the FSM model lives in the sidecar.
 */

let nextTabId = -1

/** Tab title: the file name with its ".fsm" ending, so machines and circuits are easy to tell apart. */
export function machineTitle(m: MachineTab): string {
  return m.fsm.file ? (m.fsm.file.split(/[\\/]/).pop() ?? m.fsm.file) : `${t('fsmUntitled')}.fsm`
}

/** Opens a state machine file in a new tab, or a new empty machine for null. An open file only gets activated. */
export async function openMachine(path: string | null): Promise<void> {
  const st = useStore.getState()
  const open = path && st.machines.find((m) => m.fsm.file === path)
  if (open) return st.set({ activeId: open.id })
  const fsm = await core<Fsm>(path ? 'fsm.open' : 'fsm.new', path ? { path } : {})
  st.addMachine({ id: nextTabId--, fsm, view: { x: 400, y: 300, scale: 0.8 }, fit: !!path })
  if (path) await dn.addRecent(path)
}

/** Runs a sidecar call on the machine and shows the result. */
export async function machineCall(m: MachineTab, method: string, params: Record<string, unknown> = {}): Promise<void> {
  const fsm = await core<Fsm>(method, { fsmId: m.fsm.fsmId, ...params })
  useStore.getState().setMachine(m.id, () => ({ fsm }))
}

export const machineEdit = (m: MachineTab, op: string, params: Record<string, unknown>): Promise<void> =>
  machineCall(m, 'fsm.edit', { op, ...params })

export async function saveMachine(m: MachineTab, as = false): Promise<boolean> {
  let path = m.fsm.file
  if (!path || as) {
    path = (await dn.saveDialog({ defaultPath: path ?? `${t('fsmUntitled')}.fsm`, filters: [{ name: 'FSM', extensions: ['fsm'] }] })) as string | null
    if (!path) return false
    if (!path.toLowerCase().endsWith('.fsm')) path += '.fsm'
  }
  await machineCall(m, 'fsm.save', { path })
  await dn.addRecent(path)
  toast(t('savedTo', path.split(/[\\/]/).pop()!))
  return true
}

/**
 * Saves a state machine to its own file without a dialog or message. Used by auto save.
 * Returns 'conflict' and writes nothing if another program changed or deleted the file.
 */
export async function writeMachine(m: MachineTab): Promise<'saved' | 'conflict'> {
  if (!m.fsm.file) throw new Error(t('fsmUntitled'))
  const r = await core<Fsm | { conflict: true }>('fsm.save', { fsmId: m.fsm.fsmId, path: m.fsm.file, ifUnchanged: true })
  if ('conflict' in r) return 'conflict'
  useStore.getState().setMachine(m.id, () => ({ fsm: r }))
  return 'saved'
}

/**
 * Asks to save unsaved changes. Returns false if the user cancels.
 * With auto save on, a file is saved without the question; if that fails, the question comes.
 */
export async function confirmCloseMachine(m: MachineTab): Promise<boolean> {
  if (!m.fsm.modified) return true
  if (autoSaves(m.fsm.file) && (await writeMachine(m).catch(() => null)) === 'saved') return true
  useStore.setState({ activeId: m.id })
  const answer = (await dn.unsavedDialog(machineTitle(m))) as 'save' | 'cancel' | 'discard'
  if (answer === 'cancel') return false
  if (answer === 'save') return saveMachine(m)
  return true
}

export async function closeMachine(m: MachineTab): Promise<void> {
  if (!(await confirmCloseMachine(m))) return
  await core('fsm.close', { fsmId: m.fsm.fsmId })
  useStore.getState().removeMachine(m.id)
}

/** Shows the transition table; from there the circuit can be created. */
export async function machineToTable(m: MachineTab): Promise<void> {
  const table = await core<TruthTableResult & { tableId: number }>('fsm.table', { fsmId: m.fsm.fsmId })
  useStore.setState({ analysisOpen: 'table', analysisTable: table })
}

/** Asks the visible editor to add a state in a free spot; only it knows the visible area. */
export function requestAddState(): void {
  window.dispatchEvent(new CustomEvent('dn-fsm-add-state'))
}
