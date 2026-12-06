import { useStore } from '../store'
import { allCommands } from '../../../shared/commands'
import { t } from '../../../shared/i18n'
import { formatAccelerator } from './keys'

const CANVAS_KEYS: [string, string][] = [
  ['Drag', 'Move selection / draw wire from a pin'],
  ['⌥ Drag', 'Start a wire on an existing wire'],
  ['Space + Drag', 'Pan'],
  ['⌘ Scroll / Pinch', 'Zoom'],
  ['Arrows', 'Move selection one grid step (⇧: five)'],
  ['L', 'Insert last used component'],
  ['Esc', 'Cancel, clear selection, stop simulation'],
]

/** A sheet with all shortcuts. Opened from Help or with ⌘/. */
export function ShortcutsSheet(): React.JSX.Element {
  const close = (): void => useStore.setState({ shortcutsOpen: false })
  const cmds = allCommands().filter((c) => c.accelerator)
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet shortcuts" role="dialog" aria-label={t('shortcuts')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('shortcuts')}</h2>
          <button type="button" autoFocus onClick={close}>{t('close')}</button>
        </header>
        <div className="shortcut-grid">
          {cmds.map((c) => (
            <div key={c.id} className="shortcut">
              <span>{t(c.label)}</span>
              <kbd>{formatAccelerator(c.accelerator!)}</kbd>
            </div>
          ))}
          {CANVAS_KEYS.map(([k, v]) => (
            <div key={k} className="shortcut">
              <span>{v}</span>
              <kbd>{k}</kbd>
            </div>
          ))}
        </div>
        <p className="muted small">Digital Next · GPL-3.0 · Simulation core: Digital by Helmut Neemann</p>
      </div>
    </div>
  )
}
