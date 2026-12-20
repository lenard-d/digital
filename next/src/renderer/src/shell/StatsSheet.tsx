import { useEffect, useState } from 'react'
import { core } from '../api'
import { useStore, type DocState } from '../store'
import { t } from '../../../shared/i18n'

type Stats = { head: string[]; rows: string[][] }

/** Number of parts by type, from Digital's statistics. */
export function StatsSheet({ doc }: { doc: DocState }): React.JSX.Element {
  const close = (): void => useStore.setState({ statsOpen: false })
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    core<Stats>('analyse.stats', { docId: doc.id }).then(setStats).catch((e: Error) => setError(e.message))
  }, [doc.id])
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet stats" role="dialog" tabIndex={-1} aria-label={t('statsTitle')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('statsTitle')}</h2>
          <span className="spacer" />
          <button type="button" autoFocus onClick={close}>{t('close')}</button>
        </header>
        <div className="panel-body">
          {error && <p className="analysis-error">{error}</p>}
          {stats && (
            <table className="data-table">
              <thead>
                <tr>{stats.head.map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {stats.rows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
