import { contextBridge, ipcRenderer, webUtils } from 'electron'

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
  info: () => ipcRenderer.invoke('app:info'),
  pendingFiles: () => ipcRenderer.invoke('app:pending-files'),
  addRecent: (path: string) => ipcRenderer.invoke('app:add-recent', path),
  saveLayout: (layout: Record<string, unknown>) => ipcRenderer.invoke('app:save-layout', layout),
  setLanguage: (lang: string) => ipcRenderer.invoke('app:set-language', lang),
  setMenuState: (s: { enabled: Record<string, boolean>; checked: Record<string, boolean> }) => ipcRenderer.invoke('menu:state', s),
  openDialog: (opts?: unknown) => ipcRenderer.invoke('dialog:open', opts),
  saveDialog: (opts?: unknown) => ipcRenderer.invoke('dialog:save', opts),
  unsavedDialog: (name: string) => ipcRenderer.invoke('dialog:unsaved', name),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  reveal: (path: string) => ipcRenderer.invoke('shell:reveal', path),
  openPath: (path: string) => ipcRenderer.invoke('shell:open', path),
  pathForFile: (file: File) => webUtils.getPathForFile(file),
}

contextBridge.exposeInMainWorld('dn', api)

export type DnApi = typeof api
