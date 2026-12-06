import { useEffect, useState } from 'react'
import { core } from '../api'
import { useStore, toast } from '../store'
import type { AttrsResult } from '../protocol'
import { AttrEditor } from '../inspector/editors'
import { t } from '../../../shared/i18n'
import { applyUiSettings } from './uiSettings'

/** Digital's settings (language, symbols, tool paths ...), stored in ~/.digitalnext.cfg. */
export function SettingsSheet({ kind = 'settings' }: { kind?: 'settings' | 'svgSettings' }): React.JSX.Element {
  const close = (): void => useStore.setState({ settingsOpen: false, svgSettingsOpen: false })
  const [data, setData] = useState<AttrsResult | null>(null)
  const load = (): void => {
    core<AttrsResult>(`${kind}.get`).then(setData)
  }
  useEffect(load, [])
  const apply = async (key: string, value: unknown): Promise<void> => {
    const r = await core<{ restart: boolean }>(`${kind}.set`, { values: { [key]: value } })
    if (r.restart) toast(t('settingsRestart'))
    await applyUiSettings()
    load()
  }
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet settings" role="dialog" aria-label={t('settings')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{data?.title ?? t('settings')}</h2>
          <span className="spacer" />
          <button type="button" autoFocus onClick={close}>{t('close')}</button>
        </header>
        <div className="settings-body attr-list">
          {data?.attrs.map((a) => (
            <div key={a.key} className={['attr', a.type === 'bool' ? 'inline' : '', a.enabled ? '' : 'disabled'].join(' ')} title={a.description}>
              {a.type !== 'bool' && <label htmlFor={`s-${a.key}`}>{a.name}</label>}
              <AttrEditor id={`s-${a.key}`} a={a} onChange={(v) => void apply(a.key, v).catch((e: Error) => toast(e.message, 'error'))} />
              {a.type === 'bool' && <label htmlFor={`s-${a.key}`}>{a.name}</label>}
              <p className="attr-help">{a.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
