import { useEffect, useState } from 'react'
import { dn } from '../api'
import { runCommand } from '../commands'
import { t } from '../../../shared/i18n'

type Info = { recent: string[]; examples: string | null }

/** First screen when no circuit is open: start a circuit, open a file or pick a recent one. */
export function Welcome(): React.JSX.Element {
  const [info, setInfo] = useState<Info | null>(null)
  useEffect(() => {
    dn.info().then((i: Info) => setInfo(i))
  }, [])
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const mod = isMac ? '⌘' : 'Ctrl+'
  return (
    <div className="welcome">
      <div className="welcome-inner">
        <h1>{t('welcomeTitle')}</h1>
        <p className="lead">{t('welcomeBody')}</p>
        <div className="welcome-actions">
          <button type="button" className="primary big" onClick={() => runCommand('new')} autoFocus>
            {t('welcomeNew')} <kbd>{mod}N</kbd>
          </button>
          <button type="button" className="big" onClick={() => runCommand('open')}>
            {t('welcomeOpen')} <kbd>{mod}O</kbd>
          </button>
        </div>
        <section>
          <h2>{t('welcomeRecent')}</h2>
          {info && info.recent.length === 0 && <p className="muted">{t('welcomeNoRecent')}</p>}
          <ul className="recent">
            {info?.recent.map((p) => (
              <li key={p}>
                <button type="button" onClick={() => runCommand('openPath', p)} title={p}>
                  <span className="name">{p.split(/[\\/]/).pop()}</span>
                  <span className="dir">{p.split(/[\\/]/).slice(-3, -1).join('/')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {info?.examples && (
          <section>
            <h2>{t('welcomeExamples')}</h2>
            <button
              type="button"
              className="link"
              onClick={async () => {
                const r = (await dn.openDialog({ defaultPath: info.examples })) as string[]
                for (const p of r) runCommand('openPath', p)
              }}
            >
              {t('exampleFolder')}
            </button>
          </section>
        )}
      </div>
    </div>
  )
}
