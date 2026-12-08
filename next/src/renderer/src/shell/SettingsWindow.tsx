import { useEffect, useState } from 'react'
import { core, dn } from '../api'
import type { AttrsResult } from '../protocol'
import { AttrEditor } from '../inspector/editors'
import { setLanguage, t } from '../../../shared/i18n'

type Page = 'general' | 'svg'

/**
 * Settings that only change Digital's classic window; Digital Next has the palette,
 * native gestures and hover marks instead. They stay in the file but are not shown.
 */
const HIDDEN = new Set(['defTreeSelect', 'wireToolTips', 'macMouse'])

/**
 * Settings in their own window: Digital's settings and the SVG export settings.
 * Each change is saved at once; the editor window applies it.
 */
export function SettingsWindow({ page: first }: { page: Page }): React.JSX.Element {
  const [page, setPage] = useState<Page>(first)
  const [data, setData] = useState<AttrsResult | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const kind = page === 'svg' ? 'svgSettings' : 'settings'

  useEffect(() => {
    core<{ language: string }>('app.hello').then((h) => {
      setLanguage(h.language)
      document.documentElement.lang = h.language
      document.title = t('settings').replace(/\s*…$/, '')
    })
    const offs = [dn.onSettingsPage((p) => setPage(p === 'svg' ? 'svg' : 'general'))]
    const key = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w') {
        e.preventDefault()
        window.close()
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      offs.forEach((o) => o())
      window.removeEventListener('keydown', key)
    }
  }, [])

  useEffect(() => {
    setData(null)
    core<AttrsResult>(`${kind}.get`).then(setData)
  }, [kind])

  const apply = async (key: string, value: unknown): Promise<void> => {
    try {
      const r = await core<{ restart: boolean }>(`${kind}.set`, { values: { [key]: value } })
      setNote(r.restart ? t('settingsRestart') : null)
      setData(await core<AttrsResult>(`${kind}.get`))
      await dn.settingsChanged()
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  return (
    <div className="settings-window">
      <header className="settings-titlebar">
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={page === 'general'} onClick={() => setPage('general')}>
            {t('settingsGeneral')}
          </button>
          <button type="button" role="tab" aria-selected={page === 'svg'} onClick={() => setPage('svg')}>
            {t('settingsSvg')}
          </button>
        </div>
      </header>
      <div className="settings-list">
        {data?.attrs.filter((a) => a.enabled && !HIDDEN.has(a.key)).map((a) => (
          <div key={a.key} className={['setting', a.type === 'bool' ? 'bool' : '', a.enabled ? '' : 'disabled'].join(' ')} title={a.description}>
            {a.type === 'bool' ? (
              <>
                <AttrEditor id={`s-${a.key}`} a={a} onChange={(v) => void apply(a.key, v)} />
                <label htmlFor={`s-${a.key}`}>{a.name}</label>
              </>
            ) : (
              <>
                <label htmlFor={`s-${a.key}`}>{a.name}</label>
                <AttrEditor id={`s-${a.key}`} a={a} onChange={(v) => void apply(a.key, v)} />
              </>
            )}
          </div>
        ))}
      </div>
      {note && <p className="settings-note">{note}</p>}
    </div>
  )
}
