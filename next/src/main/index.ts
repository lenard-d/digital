import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, shell, type MenuItemConstructorOptions } from 'electron'
import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { Sidecar } from './sidecar'
import { Updater } from './updater'
import { MENUS, HELP_ITEMS, type CommandSpec, type CommandId } from '../shared/commands'
import { setLanguage, t } from '../shared/i18n'
import type { AppInfo } from '../shared/appInfo'

const isMac = process.platform === 'darwin'
/**
 * Background mode for automated tests and screenshots: no Dock icon, and the
 * window never takes the focus from the app the user works in.
 */
const background = process.env.DN_BACKGROUND === '1'
if (background && isMac) app.setActivationPolicy('accessory')
// Automated runs use their own data folder: they never touch the user's recent files or
// window state, and they run next to an open Digital Next.
if (background) app.setPath('userData', join(app.getPath('temp'), `digital-next-test-${process.pid}`))
let mainWindow: BrowserWindow | null = null
let quitting = false
/** Files the system asked us to open before the window was ready. */
const pendingFiles: string[] = []

const sidecar = new Sidecar((name, params) => {
  mainWindow?.webContents.send('sidecar:event', name, params)
})

const updater = new Updater((s) => mainWindow?.webContents.send('update:status', s), background)
/** Set by "Restart" in the update notice: the normal close flow (with its save questions) installs the update. */
let installOnClose = false

// ---------- persistent app state (window bounds, recent files, theme) ----------

type AppState = {
  bounds?: { x: number; y: number; width: number; height: number }
  maximized?: boolean
  recent: string[]
  theme: 'system' | 'light' | 'dark'
  layout?: Record<string, unknown>
  /** On unless the user turned it off, also for installs from before auto save existed. */
  autoSave?: boolean
}

const statePath = (): string => join(app.getPath('userData'), 'state.json')

function loadState(): AppState {
  try {
    return { recent: [], theme: 'system', ...JSON.parse(readFileSync(statePath(), 'utf8')) }
  } catch {
    return { recent: [], theme: 'system' }
  }
}

let state: AppState

function saveState(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(statePath(), JSON.stringify(state, null, 2))
  } catch {
    // state is a convenience; ignore write errors
  }
}

function addRecent(path: string): void {
  state.recent = [path, ...state.recent.filter((p) => p !== path)].slice(0, 12)
  app.addRecentDocument(path)
  saveState()
  buildMenu()
}

// ---------- window ----------

function createWindow(): void {
  const b = state.bounds
  const win = new BrowserWindow({
    width: b?.width ?? 1320,
    height: b?.height ?? 840,
    x: b?.x,
    y: b?.y,
    minWidth: 760,
    minHeight: 480,
    show: false,
    title: t('appName'),
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 16, y: 15 } : undefined,
    vibrancy: isMac && !background ? 'sidebar' : undefined,
    visualEffectState: 'followWindow',
    backgroundColor: isMac ? '#00000000' : nativeTheme.shouldUseDarkColors ? '#1e1e1f' : '#f5f5f4',
    webPreferences: {
      // Background mode renders off screen: no native window appears at all.
      offscreen: background,
      additionalArguments: [`--dn-theme=${nativeTheme.shouldUseDarkColors ? 'dark' : 'light'}`, ...(background ? ['--dn-opaque'] : [])],
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })
  mainWindow = win
  if (state.maximized) win.maximize()

  // Show the window only after the first frame has real content.
  if (!background) win.once('ready-to-show', () => win.show())

  const remember = (): void => {
    if (win.isDestroyed()) return
    state.maximized = win.isMaximized()
    if (!win.isMaximized() && !win.isFullScreen()) state.bounds = win.getBounds()
    saveState()
  }
  win.on('resize', remember)
  win.on('move', remember)

  win.on('close', (e) => {
    if (win.isDestroyed() || (win as BrowserWindow & { closeConfirmed?: boolean }).closeConfirmed) return
    e.preventDefault()
    win.webContents.send('app:close-request')
  })
  win.on('closed', () => {
    mainWindow = null
    settingsWindow?.close()
  })
  // In full screen the traffic lights are gone; the title bar drops their space.
  win.on('enter-full-screen', () => win.webContents.send('app:fullscreen', true))
  win.on('leave-full-screen', () => win.webContents.send('app:fullscreen', false))

  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
}

// ---------- settings window ----------

let settingsWindow: BrowserWindow | null = null

/** Settings live in their own window, like other Mac apps. */
function openSettings(page: 'general' | 'svg'): void {
  if (settingsWindow) {
    settingsWindow.webContents.send('settings:page', page)
    settingsWindow.focus()
    return
  }
  const win = new BrowserWindow({
    width: 560,
    height: 640,
    minWidth: 460,
    minHeight: 400,
    show: false,
    title: t('settings').replace(/\s*…$/, ''),
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 16, y: 15 } : undefined,
    vibrancy: isMac && !background ? 'sidebar' : undefined,
    backgroundColor: isMac ? '#00000000' : nativeTheme.shouldUseDarkColors ? '#1e1e1f' : '#f5f5f4',
    fullscreenable: false,
    webPreferences: {
      offscreen: background,
      additionalArguments: [`--dn-theme=${nativeTheme.shouldUseDarkColors ? 'dark' : 'light'}`, ...(background ? ['--dn-opaque'] : [])],
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
    },
  })
  settingsWindow = win
  if (!background) win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    settingsWindow = null
  })
  const hash = `settings-${page}`
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
}

// ---------- menu ----------

let menuState: { enabled: Record<string, boolean>; checked: Record<string, boolean> } = { enabled: {}, checked: {} }

function send(id: CommandId | string, arg?: unknown): void {
  mainWindow?.webContents.send('menu:command', id, arg)
}

function item(c: CommandSpec): MenuItemConstructorOptions {
  const checked = menuState.checked[c.id]
  return {
    id: c.id,
    label: t(c.label),
    accelerator: c.accelerator,
    // The renderer handles all command shortcuts (see installShortcuts), so they work the
    // same in tests and do not depend on the menu's enabled state. The menu only shows them.
    registerAccelerator: false,
    enabled: menuState.enabled[c.id] ?? true,
    type: checked === undefined ? 'normal' : 'checkbox',
    checked: checked ?? false,
    // macOS ignores registerAccelerator and fires the item for keys the page did not handle,
    // for example Space typed into a text field. Single keys belong to the renderer only.
    click: (_item, _window, e) => {
      if (c.displayOnly && e.triggeredByAccelerator) return
      send(c.id)
    },
  }
}

function buildMenu(): void {
  const template: MenuItemConstructorOptions[] = []
  if (isMac)
    template.push({
      label: t('appName'),
      submenu: [
        { label: t('about'), click: () => send('about') },
        { label: t('checkUpdates'), click: () => void updater.checkNow(mainWindow) },
        { type: 'separator' },
        { label: t('settings'), accelerator: 'CmdOrCtrl+,', click: () => openSettings('general') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    })
  for (const m of MENUS) {
    const submenu: MenuItemConstructorOptions[] = []
    for (const it of m.items) {
      if (it === 'separator') submenu.push({ type: 'separator' })
      else if ('submenu' in it) submenu.push({ label: t(it.submenu), submenu: it.items.map(item) })
      else submenu.push(item(it))
      if (m.label === 'menuFile' && it !== 'separator' && 'id' in it && it.id === 'open') {
        submenu.push({
          label: t('openRecent'),
          submenu: [
            ...state.recent.filter(existsSync).map((p) => ({ label: basename(p), click: () => send('openPath', p) })),
            ...(isMac ? [{ type: 'separator' as const }, { role: 'clearRecentDocuments' as const }] : []),
          ],
        })
      }
    }
    if (m.label === 'menuView') {
      submenu.push({ type: 'separator' })
      submenu.push({
        label: t('theme'),
        submenu: (['system', 'light', 'dark'] as const).map((th) => ({
          label: t(th === 'system' ? 'themeSystem' : th === 'light' ? 'themeLight' : 'themeDark'),
          type: 'radio' as const,
          checked: state.theme === th,
          click: () => setTheme(th),
        })),
      })
      submenu.push({ role: 'togglefullscreen' })
      if (!app.isPackaged) submenu.push({ role: 'toggleDevTools' })
    }
    if (!isMac && m.label === 'menuEdit') {
      submenu.push({ type: 'separator' }, { label: t('settings'), accelerator: 'CmdOrCtrl+,', click: () => openSettings('general') })
    }
    template.push({ label: t(m.label), submenu })
  }
  template.push({ role: 'windowMenu', label: t('menuWindow') })
  const help: MenuItemConstructorOptions[] = HELP_ITEMS.map(item)
  if (!isMac) help.push({ type: 'separator' }, { label: t('checkUpdates'), click: () => void updater.checkNow(mainWindow) })
  template.push({ role: 'help', label: t('menuHelp'), submenu: help })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/** Tells the renderer which palette to use. Follows the system unless the user chose one. */
function sendTheme(): void {
  for (const w of [mainWindow, settingsWindow]) w?.webContents.send('app:theme', nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
}
nativeTheme.on('updated', sendTheme)

function setTheme(th: AppState['theme']): void {
  state.theme = th
  nativeTheme.themeSource = th
  saveState()
  buildMenu()
}

// ---------- IPC ----------

function registerIpc(): void {
  ipcMain.handle('sidecar:request', async (_e, method: string, params: unknown) => {
    try {
      return { ok: true, result: await sidecar.request(method, params) }
    } catch (err) {
      const e = err as Error & { detail?: string }
      return { ok: false, error: { message: e.message, detail: e.detail ?? '' } }
    }
  })

  ipcMain.handle('app:manual', async (_e, lang: string) => {
    const dir = app.isPackaged ? join(process.resourcesPath, 'docu') : join(app.getAppPath(), '..', 'target', 'docu')
    const file = [join(dir, `Documentation_${lang}.pdf`), join(dir, 'Documentation_en.pdf')].find(existsSync)
    if (!file) return false
    await shell.openPath(file)
    return true
  })

  ipcMain.handle('app:info', (): AppInfo => ({
    platform: process.platform,
    version: app.getVersion(),
    recent: state.recent.filter(existsSync),
    examples: examplesPath(),
    theme: state.theme,
    layout: state.layout ?? {},
    autoSave: state.autoSave ?? true,
    autoSaveDelayMs: (background && Number(process.env.DN_AUTO_SAVE_DELAY_MS)) || 1000,
  }))

  ipcMain.handle('app:pending-files', () => pendingFiles.splice(0))

  ipcMain.handle('app:add-recent', (_e, path: string) => addRecent(path))

  ipcMain.handle('app:save-layout', (_e, layout: Record<string, unknown>) => {
    state.layout = layout
    saveState()
  })

  ipcMain.handle('app:set-auto-save', (_e, on: boolean) => {
    state.autoSave = on
    saveState()
  })

  ipcMain.handle('app:set-language', (_e, lang: string) => {
    setLanguage(lang)
    buildMenu()
  })

  ipcMain.handle('menu:state', (_e, s: typeof menuState) => {
    menuState = s
    const menu = Menu.getApplicationMenu()
    if (!menu) return
    for (const [id, enabled] of Object.entries(s.enabled)) {
      const mi = menu.getMenuItemById(id)
      if (mi) mi.enabled = enabled
    }
    for (const [id, checked] of Object.entries(s.checked)) {
      const mi = menu.getMenuItemById(id)
      if (mi) mi.checked = checked
    }
  })

  ipcMain.handle('dialog:open', async (_e, opts: { title?: string; filters?: Electron.FileFilter[]; defaultPath?: string; directory?: boolean }) => {
    const r = await dialog.showOpenDialog(mainWindow!, {
      title: opts?.title,
      defaultPath: opts?.defaultPath,
      properties: opts?.directory ? ['openDirectory'] : ['openFile', 'multiSelections'],
      filters: opts?.filters ?? [{ name: 'Digital', extensions: ['dig', 'fsm', 'tru'] }],
    })
    return r.canceled ? [] : r.filePaths
  })

  ipcMain.handle('dialog:save', async (_e, opts: { defaultPath?: string; filters?: Electron.FileFilter[] }) => {
    const r = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: opts?.defaultPath,
      filters: opts?.filters ?? [{ name: 'Digital', extensions: ['dig'] }],
    })
    return r.canceled ? null : r.filePath
  })

  ipcMain.handle('dialog:unsaved', async (_e, name: string) => {
    const r = await dialog.showMessageBox(mainWindow!, {
      type: 'warning',
      message: t('unsavedTitle', name),
      detail: t('unsavedBody'),
      buttons: [t('unsavedSave'), t('cancel'), t('unsavedDiscard')],
      defaultId: 0,
      cancelId: 1,
    })
    return (['save', 'cancel', 'discard'] as const)[r.response]
  })

  // Native context menu for the canvas. Items are command ids; the renderer runs the chosen one.
  ipcMain.handle('menu:context', (_e, items: { id: string; label: string; enabled?: boolean }[]) => {
    const menu = Menu.buildFromTemplate(
      items.map((it) => (it.id === '-' ? { type: 'separator' as const } : { label: it.label, enabled: it.enabled ?? true, click: () => send(it.id) })),
    )
    if (mainWindow) menu.popup({ window: mainWindow })
  })

  // Text editing in input fields (copy, paste, undo ...). On macOS these normally come from
  // the Edit menu roles; the renderer calls them directly because it owns all shortcuts.
  ipcMain.handle('edit:text', (e, cmd: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll') => {
    const wc = e.sender
    if (['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(cmd)) wc[cmd]()
  })

  ipcMain.handle('settings:open', (_e, page: 'general' | 'svg') => openSettings(page ?? 'general'))
  // A change in the settings window reaches the editor, which applies colors and grid.
  ipcMain.handle('settings:changed', () => mainWindow?.webContents.send('settings:changed'))

  ipcMain.handle('clipboard:read', () => clipboard.readText())
  ipcMain.handle('clipboard:write', (_e, text: string) => clipboard.writeText(text))
  ipcMain.handle('shell:reveal', (_e, path: string) => shell.showItemInFolder(path))
  ipcMain.handle('shell:open', (_e, path: string) => shell.openPath(path))

  ipcMain.handle('app:close-ok', () => {
    if (!mainWindow) return
    ;(mainWindow as BrowserWindow & { closeConfirmed?: boolean }).closeConfirmed = true
    mainWindow.close()
    if (installOnClose) updater.installAndRestart()
    else if (quitting || !isMac) app.quit()
  })
  // The user kept the window open: a later close must not quit or install the update.
  ipcMain.handle('app:close-cancelled', () => {
    installOnClose = false
    quitting = false
  })

  ipcMain.handle('update:status', () => updater.current())
  ipcMain.handle('update:act', () => {
    if (updater.current()?.state !== 'ready') return updater.openDownloadPage()
    installOnClose = true
    mainWindow?.close()
  })
}

function examplesPath(): string | null {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'examples')]
    : [join(app.getAppPath(), '..', 'src', 'main', 'dig')]
  return candidates.find(existsSync) ?? null
}

// ---------- files from the system ----------

function openFromSystem(path: string): void {
  if (!/\.(dig|fsm|tru)$/i.test(path)) return
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    send('openPath', path)
    if (!background) mainWindow.show()
  } else pendingFiles.push(path)
}

app.on('open-file', (e, path) => {
  e.preventDefault()
  openFromSystem(path)
})

const gotLock = background || app.requestSingleInstanceLock()
if (!gotLock) app.quit()
app.on('second-instance', (_e, argv) => {
  for (const a of argv.slice(1)) openFromSystem(a)
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
})

app.on('before-quit', () => {
  quitting = true
})

app.whenReady().then(() => {
  state = loadState()
  nativeTheme.themeSource = state.theme
  setLanguage(app.getPreferredSystemLanguages()[0] ?? app.getLocale())
  if (!isMac) for (const a of process.argv.slice(app.isPackaged ? 1 : 2)) if (a.endsWith('.dig')) pendingFiles.push(a)
  registerIpc()
  buildMenu()
  sidecar.start()
  createWindow()
  updater.start()
  if (process.env.DN_SMOKE_TEST === '1') void smokeTest()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

/**
 * Start test for installed packages (scripts/start-test.mjs): passes when the Java core
 * answers and the window has loaded, then quits. Writes its result lines to stdout and,
 * because a Windows GUI app has no console, to the file DN_SMOKE_OUT.
 */
async function smokeTest(): Promise<void> {
  const report = (line: string): void => {
    console.log(line)
    if (process.env.DN_SMOKE_OUT) appendFileSync(process.env.DN_SMOKE_OUT, line + '\n')
  }
  const fail = (why: string): void => {
    report(`DN_SMOKE_FAIL ${why}`)
    app.exit(1)
  }
  const timer = setTimeout(() => fail('timeout'), 120_000)
  try {
    const hello = (await sidecar.request('app.hello', {})) as { language?: string }
    for (;;) {
      const ready = await mainWindow?.webContents.executeJavaScript(`document.querySelector('.app[data-ready="true"]') !== null`).catch(() => false)
      if (ready) break
      await new Promise((r) => setTimeout(r, 500))
    }
    // With a test feed, also wait for the update check (first check after 10 s).
    while (process.env.DN_UPDATE_URL && !updater.current()) await new Promise((r) => setTimeout(r, 500))
    const u = updater.current()
    if (u) report(`DN_SMOKE_UPDATE ${updater.mode} ${u.state} ${u.version}`)
    clearTimeout(timer)
    report(`DN_SMOKE_OK ${app.getVersion()} ${hello.language ?? ''}`)
    app.exit(0)
  } catch (e) {
    fail(String((e as Error).message ?? e))
  }
}

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})

app.on('will-quit', () => sidecar.stop())
