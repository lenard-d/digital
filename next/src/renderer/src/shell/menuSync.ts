import { useEffect } from 'react'
import { useStore } from '../store'
import { useInsert } from '../canvas/insert'
import { dn } from '../api'

/** Keeps the native menu's enabled and checked states in line with the app state. */
export function useMenuSync(): void {
  useEffect(() => {
    let last = ''
    const push = (): void => {
      const s = useStore.getState()
      const d = s.docs.find((x) => x.id === s.activeId)
      const m = s.machines.find((x) => x.id === s.activeId)
      const has = !!d
      const sim = !!d?.sim
      const sel = !!d && d.selection.elements.length + d.selection.wires.length > 0
      const editable = has && !sim
      const enabled: Record<string, boolean> = {
        save: has || !!m, saveAs: has || !!m, closeTab: true,
        revertToOpened: (editable && !!d?.snapshot.canRevert) || !!m?.fsm.canRevert,
        nextTab: s.tabOrder.length > (s.activeId === null ? 0 : 1), previousTab: s.tabOrder.length > (s.activeId === null ? 0 : 1),
        exportSvg: has, exportPng: has, exportPngLarge: has, exportVhdl: has, exportVerilog: has,
        undo: (editable && !!d?.snapshot.canUndo) || !!m?.fsm.canUndo, redo: (editable && !!d?.snapshot.canRedo) || !!m?.fsm.canRedo,
        cut: editable && sel, copy: has && sel, paste: editable, duplicate: editable && sel, delete: editable && sel,
        selectAll: editable, rotate: editable && (sel || !!useInsert.getState().floating), find: has,
        circuitSettings: editable,
        zoomIn: has, zoomOut: has, fit: has || !!m, actualSize: has,
        simStart: has && !sim, simMicro: has && !sim, simStop: sim,
        simStep: sim && !!d?.sim?.canStep, simRunToBreak: sim && !!d?.sim?.canRunToBreak, simClock: sim && d?.sim?.clocks === 1,
        runTests: editable, values: has, graph: has, truthTable: editable, stats: editable,
      }
      const checked = { autoSave: s.autoSave, togglePalette: s.paletteOpen, toggleInspector: s.inspectorOpen, togglePanel: s.panelOpen, presentation: s.presentation }
      const key = JSON.stringify([enabled, checked])
      if (key === last) return
      last = key
      dn.setMenuState({ enabled, checked })
    }
    push()
    const a = useStore.subscribe(push)
    const b = useInsert.subscribe(push)
    return () => {
      a()
      b()
    }
  }, [])
}
