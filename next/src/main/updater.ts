import { app, dialog, shell, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { t } from '../shared/i18n'
import { updateMode, type UpdateMode, type UpdateStatus } from '../shared/update'

/** The newest published release. The packages read their update files from its downloads. */
const RELEASE_PAGE = 'https://github.com/lenard-d/digital-next/releases/latest'
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
const FIRST_CHECK_MS = 10_000

/**
 * Checks for new versions on start and every 6 hours. Automatic checks stay quiet when
 * offline; only "Check for Updates" in the menu reports errors.
 */
export class Updater {
  readonly mode: UpdateMode
  private status: UpdateStatus | null = null

  constructor(
    private readonly publish: (s: UpdateStatus) => void,
    background: boolean,
  ) {
    // A test feed (DN_UPDATE_URL) also works in background mode, so tests never show a window.
    const testFeed = !!process.env.DN_UPDATE_URL
    this.mode = updateMode({ platform: process.platform, packaged: app.isPackaged, appImage: !!process.env.APPIMAGE, background: background && !testFeed })
  }

  start(): void {
    if (this.mode === 'off') return
    autoUpdater.autoDownload = this.mode === 'install'
    autoUpdater.autoInstallOnAppQuit = this.mode === 'install'
    // For local tests of a packaged build against a test feed.
    if (process.env.DN_UPDATE_URL) autoUpdater.setFeedURL({ provider: 'generic', url: process.env.DN_UPDATE_URL })
    autoUpdater.on('update-available', (info) => {
      if (this.mode === 'notify') this.set({ state: 'available', version: info.version })
    })
    autoUpdater.on('update-downloaded', (info) => this.set({ state: 'ready', version: info.version }))
    autoUpdater.on('error', () => {})
    setTimeout(() => this.check(), FIRST_CHECK_MS)
    setInterval(() => this.check(), CHECK_EVERY_MS)
  }

  /** The last result, for a window that loads after the check. */
  current(): UpdateStatus | null {
    return this.status
  }

  /** "Check for Updates" in the menu: always tells the user the result. */
  async checkNow(win: BrowserWindow | null): Promise<void> {
    const box = (message: string, detail?: string): Promise<unknown> =>
      win ? dialog.showMessageBox(win, { message, detail }) : dialog.showMessageBox({ message, detail })
    if (this.mode === 'off') {
      await box(t('updateOff'))
      return
    }
    try {
      const r = await autoUpdater.checkForUpdates()
      if (!r?.isUpdateAvailable) await box(t('updateLatest', app.getVersion()))
      else if (this.mode === 'install') await box(t('updateDownloading', r.updateInfo.version))
      // notify: the notice in the window offers the download
    } catch (e) {
      await box(t('updateFailed'), String((e as Error).message ?? e))
    }
  }

  /** Opens the download page. The ready update is installed by the quit flow instead. */
  openDownloadPage(): void {
    void shell.openExternal(RELEASE_PAGE)
  }

  /** Quits, installs the downloaded update and starts the new version. */
  installAndRestart(): void {
    autoUpdater.quitAndInstall(true, true)
  }

  private check(): void {
    autoUpdater.checkForUpdates().catch(() => {})
  }

  private set(s: UpdateStatus): void {
    this.status = s
    this.publish(s)
  }
}
