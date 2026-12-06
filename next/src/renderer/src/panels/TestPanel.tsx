import { useState } from 'react'
import type { DocState } from '../store'
import { runCommand } from '../commands'
import { t } from '../../../shared/i18n'

/** Test results: a summary line, then one block per test case with its rows. */
export function TestPanel({ doc }: { doc: DocState }): React.JSX.Element {
  const [onlyFailed, setOnlyFailed] = useState(true)
  const [openCase, setOpenCase] = useState<string | null>(null)
  const res = doc.tests
  if (!res)
    return (
      <div className="panel-empty">
        <button type="button" className="primary" onClick={() => runCommand('runTests')}>
          {t('runTests')}
        </button>
      </div>
    )
  if (res.cases.length === 0) return <p className="panel-empty muted">{t('testsNone')}</p>
  const passed = res.cases.filter((c) => c.passed).length
  return (
    <div className="tests">
      <div className={`test-summary ${passed === res.cases.length ? 'ok' : 'fail'}`}>
        <strong>{t('testsPassed', passed, res.cases.length)}</strong>
        <span className="spacer" />
        <div className="segmented small" role="radiogroup">
          <button type="button" role="radio" aria-checked={onlyFailed} onClick={() => setOnlyFailed(true)}>
            {t('testShowFailed')}
          </button>
          <button type="button" role="radio" aria-checked={!onlyFailed} onClick={() => setOnlyFailed(false)}>
            {t('testShowAll')}
          </button>
        </div>
        <button type="button" onClick={() => runCommand('runTests')}>
          {t('runTests')}
        </button>
      </div>
      {res.cases.map((c) => {
        const open = openCase === c.name || (openCase === null && !c.passed)
        const rows = onlyFailed ? c.rows.filter((r) => !r.ok) : c.rows
        return (
          <section key={c.name} className={`test-case ${c.passed ? 'ok' : 'fail'}`}>
            <button type="button" className="test-head" aria-expanded={open} onClick={() => setOpenCase(open ? '' : c.name)}>
              <span className="badge-dot" aria-hidden />
              <span className="name">{c.name}</span>
              <span className="muted">
                {c.passed ? t('testPassed') : t('testErrors', c.failed)} · {t('testRows', c.total)}
              </span>
            </button>
            {c.error && <p className="test-error">{c.error}</p>}
            {open && rows.length > 0 && (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {c.names.map((n) => (
                        <th key={n}>{n}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className={r.ok ? '' : 'fail'}>
                        {r.cells.map((cell, j) => (
                          <td key={j} className={cell.ok ? (cell.exp !== undefined ? 'pass' : '') : 'fail'}>
                            {cell.ok ? (
                              cell.v
                            ) : (
                              <>
                                <span className="found">{cell.v}</span>
                                <span className="exp">
                                  {t('expected')} {cell.exp}
                                </span>
                              </>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
