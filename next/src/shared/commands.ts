import type { StringKey } from './i18n'

/**
 * Every command the menu, the command palette and shortcuts can trigger.
 * The main process builds the native menu from this list; the renderer runs the commands.
 */
export type CommandId =
  | 'new' | 'open' | 'save' | 'saveAs' | 'autoSave' | 'revertToOpened' | 'closeTab'
  | 'exportSvg' | 'exportPng' | 'exportPngLarge' | 'exportVhdl' | 'exportVerilog'
  | 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'duplicate' | 'delete' | 'selectAll' | 'rotate'
  | 'find' | 'circuitSettings'
  | 'zoomIn' | 'zoomOut' | 'fit' | 'actualSize'
  | 'togglePalette' | 'toggleInspector' | 'togglePanel' | 'presentation' | 'commandPalette'
  | 'nextTab' | 'previousTab'
  | 'simStart' | 'simMicro' | 'simStop' | 'simStep' | 'simRunToBreak' | 'simClock'
  | 'runTests' | 'values' | 'graph'
  | 'truthTable' | 'stats' | 'pathLen' | 'speedTest' | 'fsm' | 'tableEditor' | 'expression' | 'openClassic'
  | 'labelPins' | 'addPrefix' | 'removePrefix' | 'removePinNumbers' | 'pinWizard' | 'powerSupply' | 'restoreFuses'
  | 'orderInputs' | 'orderOutputs' | 'orderMeasurements' | 'inputsToDefault' | 'fixtureRow' | 'fixtureDone'
  | 'exportZip' | 'runFolderTests' | 'svgSettings' | 'reloadLibrary' | 'gifStart' | 'gifStop' | 'manual'
  | 'shortcuts' | 'componentHelp' | 'welcome'

export type CommandSpec = {
  id: CommandId
  label: StringKey
  /** Electron accelerator. */
  accelerator?: string
  /**
   * Shortcut shown in the menu but handled by the renderer, so it does not
   * fire while the user types in a text field (single keys like R or Space).
   */
  displayOnly?: boolean
}

export type MenuSpec = { label: StringKey; items: (CommandSpec | 'separator' | { submenu: StringKey; items: CommandSpec[] })[] }

export const MENUS: MenuSpec[] = [
  {
    label: 'menuFile',
    items: [
      { id: 'new', label: 'new', accelerator: 'CmdOrCtrl+N' },
      { id: 'open', label: 'open', accelerator: 'CmdOrCtrl+O' },
      'separator',
      { id: 'closeTab', label: 'closeTab', accelerator: 'CmdOrCtrl+W' },
      { id: 'save', label: 'save', accelerator: 'CmdOrCtrl+S' },
      { id: 'saveAs', label: 'saveAs', accelerator: 'Shift+CmdOrCtrl+S' },
      { id: 'autoSave', label: 'autoSave' },
      { id: 'revertToOpened', label: 'revertToOpened' },
      { id: 'openClassic', label: 'openClassic' },
      'separator',
      {
        submenu: 'export',
        items: [
          { id: 'exportSvg', label: 'exportSvg' },
          { id: 'svgSettings', label: 'svgSettings' },
          { id: 'exportPng', label: 'exportPng' },
          { id: 'exportPngLarge', label: 'exportPngLarge' },
          { id: 'exportVhdl', label: 'exportVhdl' },
          { id: 'exportVerilog', label: 'exportVerilog' },
          { id: 'exportZip', label: 'exportZip' },
        ],
      },
    ],
  },
  {
    label: 'menuEdit',
    items: [
      { id: 'undo', label: 'undo', accelerator: 'CmdOrCtrl+Z' },
      { id: 'redo', label: 'redo', accelerator: 'Shift+CmdOrCtrl+Z' },
      'separator',
      { id: 'cut', label: 'cut', accelerator: 'CmdOrCtrl+X', displayOnly: true },
      { id: 'copy', label: 'copy', accelerator: 'CmdOrCtrl+C', displayOnly: true },
      { id: 'paste', label: 'paste', accelerator: 'CmdOrCtrl+V', displayOnly: true },
      { id: 'duplicate', label: 'duplicate', accelerator: 'CmdOrCtrl+D' },
      { id: 'delete', label: 'delete', accelerator: 'Backspace', displayOnly: true },
      { id: 'selectAll', label: 'selectAll', accelerator: 'CmdOrCtrl+A', displayOnly: true },
      'separator',
      { id: 'rotate', label: 'rotate', accelerator: 'R', displayOnly: true },
      { id: 'find', label: 'find', accelerator: 'CmdOrCtrl+F' },
      'separator',
      { id: 'circuitSettings', label: 'circuitSettings', accelerator: 'CmdOrCtrl+Shift+E' },
      {
        submenu: 'special',
        items: [
          { id: 'labelPins', label: 'labelPins' },
          { id: 'addPrefix', label: 'addPrefix' },
          { id: 'removePrefix', label: 'removePrefix' },
          { id: 'pinWizard', label: 'pinWizard' },
          { id: 'removePinNumbers', label: 'removePinNumbers' },
          { id: 'powerSupply', label: 'powerSupply' },
          { id: 'restoreFuses', label: 'restoreFuses' },
        ],
      },
      {
        submenu: 'order',
        items: [
          { id: 'orderInputs', label: 'orderInputs' },
          { id: 'orderOutputs', label: 'orderOutputs' },
          { id: 'orderMeasurements', label: 'orderMeasurements' },
        ],
      },
    ],
  },
  {
    label: 'menuView',
    items: [
      { id: 'commandPalette', label: 'commandPalette', accelerator: 'CmdOrCtrl+K' },
      'separator',
      { id: 'zoomIn', label: 'zoomIn', accelerator: 'CmdOrCtrl+Plus' },
      { id: 'zoomOut', label: 'zoomOut', accelerator: 'CmdOrCtrl+-' },
      { id: 'fit', label: 'fit', accelerator: 'CmdOrCtrl+0' },
      { id: 'actualSize', label: 'actualSize', accelerator: 'CmdOrCtrl+1' },
      'separator',
      { id: 'togglePalette', label: 'togglePalette', accelerator: 'CmdOrCtrl+Alt+1' },
      { id: 'toggleInspector', label: 'toggleInspector', accelerator: 'CmdOrCtrl+Alt+2' },
      { id: 'togglePanel', label: 'togglePanel', accelerator: 'CmdOrCtrl+J' },
      { id: 'reloadLibrary', label: 'reloadLibrary' },
      { id: 'presentation', label: 'presentation', accelerator: 'CmdOrCtrl+Shift+P' },
      'separator',
      { id: 'nextTab', label: 'nextTab', accelerator: 'CmdOrCtrl+Alt+Right' },
      { id: 'previousTab', label: 'previousTab', accelerator: 'CmdOrCtrl+Alt+Left' },
    ],
  },
  {
    label: 'menuSim',
    items: [
      { id: 'simStart', label: 'simStart', accelerator: 'Space', displayOnly: true },
      { id: 'simMicro', label: 'simMicro', accelerator: 'Shift+Space', displayOnly: true },
      { id: 'simStop', label: 'simStop', accelerator: 'Escape', displayOnly: true },
      'separator',
      { id: 'simStep', label: 'simStep', accelerator: 'V', displayOnly: true },
      { id: 'simRunToBreak', label: 'simRunToBreak', accelerator: 'B', displayOnly: true },
      { id: 'simClock', label: 'simClock', accelerator: 'C', displayOnly: true },
      'separator',
      { id: 'inputsToDefault', label: 'inputsToDefault' },
      { id: 'gifStart', label: 'gifStart' },
      { id: 'fixtureRow', label: 'fixtureRow' },
      { id: 'fixtureDone', label: 'fixtureDone' },
      'separator',
      { id: 'runTests', label: 'runTests', accelerator: 'CmdOrCtrl+T' },
      { id: 'runFolderTests', label: 'runFolderTests', accelerator: 'CmdOrCtrl+Shift+T' },
      { id: 'values', label: 'values', accelerator: 'CmdOrCtrl+Shift+M' },
      { id: 'graph', label: 'graph', accelerator: 'CmdOrCtrl+Shift+G' },
    ],
  },
  {
    label: 'menuAnalysis',
    items: [
      { id: 'truthTable', label: 'truthTable', accelerator: 'CmdOrCtrl+Shift+A' },
      { id: 'stats', label: 'stats' },
      { id: 'pathLen', label: 'pathLen' },
      { id: 'speedTest', label: 'speedTest' },
      'separator',
      { id: 'tableEditor', label: 'tableEditor', accelerator: 'CmdOrCtrl+Alt+T' },
      { id: 'expression', label: 'expression', accelerator: 'CmdOrCtrl+Alt+E' },
      { id: 'fsm', label: 'fsm' },
    ],
  },
]

export const HELP_ITEMS: CommandSpec[] = [
  { id: 'shortcuts', label: 'shortcuts', accelerator: 'CmdOrCtrl+/' },
  { id: 'componentHelp', label: 'componentHelp' },
  { id: 'manual', label: 'manual' },
  { id: 'welcome', label: 'welcome' },
]

/** All commands with labels, used by the command palette. */
export function allCommands(): CommandSpec[] {
  const list: CommandSpec[] = []
  for (const m of MENUS)
    for (const it of m.items) {
      if (it === 'separator') continue
      if ('submenu' in it) list.push(...it.items)
      else list.push(it)
    }
  list.push(...HELP_ITEMS)
  return list
}
