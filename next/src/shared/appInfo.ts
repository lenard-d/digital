/** What the main process tells the page about the app (IPC "app:info"). */
export type AppInfo = {
  platform: string
  version: string
  recent: string[]
  /** Folder of the bundled examples. Auto save never writes into it. */
  examples: string | null
  theme: 'system' | 'light' | 'dark'
  layout: Record<string, unknown>
  /** Saves circuits and state machines that have a file shortly after each change. */
  autoSave: boolean
  /** Time after the last change before auto save writes. Only automated tests change it. */
  autoSaveDelayMs: number
}
