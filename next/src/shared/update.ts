/**
 * How Digital Next gets new versions. The main process checks the latest GitHub release;
 * the window shows the result.
 */

/** What the window shows: a version to download, or one that is installed on restart. */
export type UpdateStatus = { state: 'available' | 'ready'; version: string }

/**
 * - install: download in the background and install on quit (Windows, Linux AppImage).
 * - notify: only tell the user and open the download page. macOS needs an Apple
 *   signature to replace the app, and a .deb needs administrator rights.
 * - off: development builds and automated tests.
 */
export type UpdateMode = 'install' | 'notify' | 'off'

export function updateMode(o: { platform: string; packaged: boolean; appImage: boolean; background: boolean }): UpdateMode {
  if (!o.packaged || o.background) return 'off'
  if (o.platform === 'win32') return 'install'
  if (o.platform === 'linux') return o.appImage ? 'install' : 'notify'
  if (o.platform === 'darwin') return 'notify'
  return 'off'
}
