import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { UpdateStatus } from '../shared/update'
import type { AppInfo } from '../shared/appInfo'

type Listener = (...args: unknown[]) => void

function on(channel: string, cb: Listener): () => void {
  const handler = (_e: Electron.IpcRendererEvent, ...args: unknown[]): void => cb(...args)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

/** The only bridge between the web interface and the system. */
const api = {
  request: (method: string, params?: unknown) => ipcRenderer.invoke('sidecar:request', method, params),
  onSidecarEvent: (cb: (name: string, params: unknown) => void) => on('sidecar:event', cb as Listener),
  onMenuCommand: (cb: (id: string, arg?: unknown) => void) => on('menu:command', cb as Listener),
  onCloseRequest: (cb: () => void) => on('app:close-request', cb),
  closeOk: () => ipcRenderer.invoke('app:close-ok'),
  closeCancelled: () => ipcRenderer.invoke('app:close-cancelled'),
  info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),
  openManual: (lang: string) => ipcRenderer.invoke('app:manual', lang),
  pendingFiles: () => ipcRenderer.invoke('app:pending-files'),
  addRecent: (path: string) => ipcRenderer.invoke('app:add-recent', path),
  setAutoSave: (on: boolean) => ipcRenderer.invoke('app:set-auto-save', on),
  saveLayout: (layout: Record<string, unknown>) => ipcRenderer.invoke('app:save-layout', layout),
  setLanguage: (lang: string) => ipcRenderer.invoke('app:set-language', lang),
  setMenuState: (s: { enabled: Record<string, boolean>; checked: Record<string, boolean> }) => ipcRenderer.invoke('menu:state', s),
  openDialog: (opts?: unknown) => ipcRenderer.invoke('dialog:open', opts),
  saveDialog: (opts?: unknown) => ipcRenderer.invoke('dialog:save', opts),
  unsavedDialog: (name: string) => ipcRenderer.invoke('dialog:unsaved', name),
  contextMenu: (items: { id: string; label: string; enabled?: boolean }[]) => ipcRenderer.invoke('menu:context', items),
  editText: (cmd: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll') => ipcRenderer.invoke('edit:text', cmd),
  openSettings: (page?: 'general' | 'svg') => ipcRenderer.invoke('settings:open', page),
  settingsChanged: () => ipcRenderer.invoke('settings:changed'),
  onSettingsChanged: (cb: () => void) => on('settings:changed', cb),
  onSettingsPage: (cb: (page: string) => void) => on('settings:page', cb as Listener),
  onFullScreen: (cb: (full: boolean) => void) => on('app:fullscreen', cb as Listener),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  reveal: (path: string) => ipcRenderer.invoke('shell:reveal', path),
  openPath: (path: string) => ipcRenderer.invoke('shell:open', path),
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  updateStatus: (): Promise<UpdateStatus | null> => ipcRenderer.invoke('update:status'),
  onUpdateStatus: (cb: (s: UpdateStatus) => void) => on('update:status', cb as Listener),
  /** Opens the download page, or restarts to install a downloaded update. */
  updateAct: () => ipcRenderer.invoke('update:act'),
}

// Apply the theme before the first paint, then follow changes.
const themeArg = process.argv.find((a) => a.startsWith('--dn-theme='))
/** Runs f now if the document element exists, else as soon as it does. */
function onRoot(f: (root: HTMLElement) => void): void {
  if (document.documentElement) f(document.documentElement)
  else document.addEventListener('readystatechange', () => document.documentElement && f(document.documentElement), { once: true })
}
const applyTheme = (t: string): void => onRoot((r) => (r.dataset.theme = t))
if (themeArg) applyTheme(themeArg.split('=')[1])
// Off-screen rendering has no window material behind the page, so paint an opaque background.
if (process.argv.includes('--dn-opaque')) onRoot((r) => (r.dataset.opaque = 'true'))
ipcRenderer.on('app:theme', (_e, t: string) => applyTheme(t))

contextBridge.exposeInMainWorld('dn', api)

export type DnApi = typeof api
