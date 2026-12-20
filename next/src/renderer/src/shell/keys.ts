const isMac = navigator.platform.toLowerCase().includes('mac')

/** Formats an Electron accelerator for display: "CmdOrCtrl+Shift+S" becomes "⇧⌘S" on macOS. */
export function formatAccelerator(acc: string): string {
  const parts = acc.split('+')
  const key = parts.pop()!
  const names: Record<string, string> = isMac
    ? { CmdOrCtrl: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃' }
    : { CmdOrCtrl: 'Ctrl+', Shift: 'Shift+', Alt: 'Alt+', Ctrl: 'Ctrl+' }
  const order = isMac ? ['Ctrl', 'Alt', 'Shift', 'CmdOrCtrl'] : ['CmdOrCtrl', 'Alt', 'Shift', 'Ctrl']
  const mods = order.filter((m) => parts.includes(m)).map((m) => names[m]).join('')
  const keyNames: Record<string, string> = { Plus: '+', Space: isMac ? 'Leertaste' : 'Space', Backspace: '⌫', Escape: 'Esc', Left: '←', Right: '→' }
  return mods + (keyNames[key] ?? key)
}
