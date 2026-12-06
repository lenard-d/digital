import type { CommandId } from '../../shared/commands'
import {
  closeDoc, copySelection, deleteSelection, newDoc, nudgeSelection, openDialog, openPath, redo, rotateSelection, run,
  runTests, save, selectAll, simCall, startSim, stopSim, undo,
} from './actions'
import { activeDoc, toast, useStore } from './store'
import { t } from '../../shared/i18n'
import { beginInsert, beginPaste, rotateFloating, useInsert } from './canvas/insert'
import { core, dn } from './api'
import { exportImage, exportHdl } from './exporting'
import { GRID } from './canvas/geometry'
import { isTyping } from './canvas/Canvas'

const view = (detail: string): void => {
  window.dispatchEvent(new CustomEvent('dn-view', { detail }))
}

/** Runs a command from the menu, the command palette or a shortcut. */
export function runCommand(id: CommandId | string, arg?: unknown): void {
  const st = useStore.getState()
  const d = activeDoc()
  // Context menu items carry an argument after a colon.
  if (id.startsWith('openPath:')) return run(openPath(id.slice(9)))
  if (id.startsWith('help:')) return st.set({ helpFor: id.slice(5) })
  switch (id) {
    case 'new': return run(newDoc())
    case 'open': return run(openDialog())
    case 'openPath': return run(openPath(String(arg)))
    case 'save': return void run(save())
    case 'saveAs': return void run(save(d, true))
    case 'closeTab': return run(closeDoc())
    case 'exportSvg': return run(exportImage('svg'))
    case 'exportPng': return run(exportImage('png'))
    case 'exportPngLarge': return run(exportImage('pngLarge'))
    case 'exportVhdl': return run(exportHdl('vhdl'))
    case 'exportVerilog': return run(exportHdl('verilog'))
    case 'undo':
      if (editingText()) return void document.execCommand('undo')
      return run(undo())
    case 'redo':
      if (editingText()) return void document.execCommand('redo')
      return run(redo())
    case 'cut': return run(copySelection(true))
    case 'copy': return run(copySelection())
    case 'paste':
      return run(
        (async () => {
          const text = (await dn.readClipboard()) as string
          if (text) await beginPaste(text)
        })(),
      )
    case 'duplicate':
      return run(
        (async () => {
          if (!d || (d.selection.elements.length === 0 && d.selection.wires.length === 0)) return
          const r = await core<{ text: string | null }>('doc.copy', { docId: d.id, ...d.selection })
          if (r.text) await beginPaste(r.text)
        })(),
      )
    case 'delete': return run(deleteSelection())
    case 'selectAll': return selectAll()
    case 'rotate':
      if (useInsert.getState().floating) return run(rotateFloating())
      return run(rotateSelection())
    case 'find':
    case 'commandPalette':
      return st.set({ commandOpen: true })
    case 'circuitSettings':
      if (d) st.setDoc(d.id, () => ({ selection: { elements: [], wires: [] } }))
      return st.set({ inspectorOpen: true })
    case 'zoomIn':
    case 'zoomOut':
    case 'fit':
    case 'actualSize':
      return view(id)
    case 'togglePalette': return st.set({ paletteOpen: !st.paletteOpen })
    case 'toggleInspector': return st.set({ inspectorOpen: !st.inspectorOpen })
    case 'togglePanel': return st.set({ panelOpen: !st.panelOpen })
    case 'presentation': return st.set({ presentation: !st.presentation })
    case 'simStart': return run(startSim(false))
    case 'simMicro': return run(startSim(true))
    case 'simStop': return run(stopSim())
    case 'simStep': return void run(simCall('sim.step'))
    case 'simRunToBreak': return void run(simCall('sim.runToBreak'))
    case 'simClock': return void run(simCall('sim.clock'))
    case 'runTests': return run(runTests())
    case 'values': return st.set({ panelOpen: true, panelTab: 'values' })
    case 'graph': return st.set({ panelOpen: true, panelTab: 'values' })
    case 'truthTable': return st.set({ analysisOpen: true })
    case 'stats': return st.set({ statsOpen: true })
    case 'pathLen':
      if (!d) return
      return run(core<{ value: number }>('analyse.pathLen', { docId: d.id }).then((r) => toast(t('pathLenResult', r.value))))
    case 'speedTest':
      if (!d) return
      return run(core<{ value: number }>('analyse.speed', { docId: d.id }).then((r) => toast(t('speedResult', (r.value / 1000).toFixed(1)))))
    case 'fsm': return run(core('classic.open', { mode: 'fsm' }).then(() => toast(t('classicOpened'))))
    case 'tableEditor': return run(core('classic.open', { mode: 'table' }).then(() => toast(t('classicOpened'))))
    case 'openClassic':
      if (!d) return
      return run(core('classic.open', { mode: 'main', ...(d.snapshot.file ? { path: d.snapshot.file } : {}) }).then(() => toast(t('classicOpened'))))
    case 'shortcuts': return st.set({ shortcutsOpen: true })
    case 'componentHelp': return st.set({ helpFor: '' })
    case 'welcome': return st.set({ activeId: null })
    case 'settings': return st.set({ settingsOpen: true })
    case 'about': return st.set({ shortcutsOpen: true })
  }
}

function editingText(): boolean {
  const a = document.activeElement as HTMLElement | null
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)
}

/**
 * Single-key shortcuts. They are handled here and not by the menu,
 * so typing the same letters in a text field works.
 */
export function installShortcuts(): () => void {
  const down = (e: KeyboardEvent): void => {
    if (isTyping(e) || e.defaultPrevented) return
    const d = activeDoc()
    if (!d) return
    const mod = e.metaKey || e.ctrlKey
    const sim = !!d.sim
    if (mod) {
      if (e.key === 'c') runCommand('copy')
      else if (e.key === 'x') runCommand('cut')
      else if (e.key === 'v') runCommand('paste')
      else if (e.key === 'a') runCommand('selectAll')
      else return
      e.preventDefault()
      return
    }
    if (useStore.getState().commandOpen) return
    const key = e.key.toLowerCase()
    if (sim) {
      if (key === 'c') runCommand('simClock')
      else if (key === 'v') runCommand('simStep')
      else if (key === 'b') runCommand('simRunToBreak')
      else if (e.key === 'Escape') runCommand('simStop')
      else return
      e.preventDefault()
      return
    }
    if (e.key === 'Backspace' || e.key === 'Delete') runCommand('delete')
    else if (key === 'r' && !e.repeat) runCommand('rotate')
    else if (key === 'l') {
      const last = useStore.getState().recentElements[0]
      if (last) run(beginInsert(last))
    } else if (e.key.startsWith('Arrow')) {
      const step = e.shiftKey ? GRID * 5 : GRID
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      run(nudgeSelection(dx, dy))
    } else if (e.key === 'Escape') {
      if (d.selection.elements.length || d.selection.wires.length) useStore.getState().setDoc(d.id, () => ({ selection: { elements: [], wires: [] } }))
      else return
    } else return
    e.preventDefault()
  }
  window.addEventListener('keydown', down)
  return () => window.removeEventListener('keydown', down)
}
