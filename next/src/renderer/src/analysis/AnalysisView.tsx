import { useEffect, useState } from 'react'
import { core } from '../api'
import { applySnapshot, run } from '../actions'
import { useStore, type DocState } from '../store'
import type { KMap, Snapshot, TruthTableResult } from '../protocol'
import { t } from '../../../shared/i18n'
import { KMapView } from './KMapView'

type Tab = 'table' | 'kmap'

/**
 * Truth table, minimized expressions and K-maps of the current circuit,
 * computed by Digital's own analyser. Opens as a sheet over the editor.
 */
export function AnalysisView({ doc }: { doc: DocState }): React.JSX.Element {
  const close = (): void => useStore.setState({ analysisOpen: false })
  const [data, setData] = useState<TruthTableResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('table')
  const [kmapOut, setKmapOut] = useState(0)

  useEffect(() => {
    core<TruthTableResult>('analyse.run', { docId: doc.id })
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [doc.id, doc.snapshot.version])

  const create = (mode: string): void =>
    run(
      (async () => {
        const s = await core<Snapshot>('analyse.createCircuit', { docId: doc.id, mode })
        applySnapshot(s)
        useStore.getState().addDoc(s)
        const lib = await core('lib.tree', { docId: s.docId })
        useStore.getState().setDoc(s.docId, () => ({ library: lib as DocState['library'] }))
        close()
      })(),
    )

  const kmaps: KMap[] = data?.kmaps ?? []
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet analysis" role="dialog" aria-label={t('analysisTitle')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('analysisTitle')}</h2>
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'table'} onClick={() => setTab('table')}>
              {t('truthTable').replace(/\s*…$/, '')}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'kmap'} onClick={() => setTab('kmap')}>
              {t('kmap')}
            </button>
          </div>
          <span className="spacer" />
          <button type="button" autoFocus onClick={close}>
            {t('close')}
          </button>
        </header>
        {error && <p className="analysis-error" role="alert">{error}</p>}
        {data && (
          <div className="analysis-body">
            <section className="expressions">
              <h3>{t('expressions')}</h3>
              {data.exprError && <p className="analysis-error inline">{data.exprError}</p>}
              {data.expressions.map((e, i) => (
                <p key={i} className="expr">
                  <span className="mono">{e.name}</span> = <span className="mono">{e.expr}</span>
                </p>
              ))}
              {!data.exprError && <div className="create-row">
                <button type="button" className="primary" onClick={() => create('normal')}>
                  {t('createCircuit')}
                </button>
                <button type="button" onClick={() => create('nand')}>{t('createCircuitNand')}</button>
                <button type="button" onClick={() => create('nor')}>{t('createCircuitNor')}</button>
                <button type="button" onClick={() => create('two')}>{t('createCircuitTwoInput')}</button>
              </div>}
              <p className="muted small">{t('tableRows', data.rows.length, data.rowsTotal)}</p>
            </section>
            {tab === 'table' ? (
              <div className="table-scroll truth">
                <table className="data-table">
                  <thead>
                    <tr>
                      {data.inputs.map((n) => (
                        <th key={n} className="in">{n}</th>
                      ))}
                      {data.outputs.map((n) => (
                        <th key={n} className="out">{n}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j} className={j === data.inputs.length ? 'first-out mono' : 'mono'}>
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : kmaps.length === 0 ? (
              <p className="muted">{t('noKmap')}</p>
            ) : (
              <div className="kmaps">
                {kmaps.length > 1 && (
                  <div className="segmented small">
                    {kmaps.map((k, i) => (
                      <button key={k.output} type="button" aria-pressed={i === kmapOut} onClick={() => setKmapOut(i)}>
                        {k.output}
                      </button>
                    ))}
                  </div>
                )}
                <KMapView map={kmaps[Math.min(kmapOut, kmaps.length - 1)]} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
