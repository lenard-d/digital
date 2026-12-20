import { useEffect, useRef, useState } from 'react'
import { core, dn } from '../api'
import { run } from '../actions'
import { toast, useStore, type DocState } from '../store'
import type { KMap, Snapshot, TruthTableResult } from '../protocol'
import { t } from '../../../shared/i18n'
import { KMapView } from './KMapView'
import { CloseIcon } from '../shell/Icon'

type Tab = 'table' | 'kmap'
export type SheetMode = 'circuit' | 'new' | 'expression' | 'table'
type Table = TruthTableResult & { tableId: number }

/**
 * Truth table sheet. Shows the table of the current circuit, or a new empty table, and
 * lets the user edit the outputs: click a cell or type 0, 1 or x. Expressions and K-maps
 * follow every change. Replaces Digital's truth table, expression and synthesis windows.
 */
export function AnalysisView({ doc, mode }: { doc: DocState | undefined; mode: SheetMode }): React.JSX.Element {
  const close = (): void => useStore.setState({ analysisOpen: null, analysisTable: null })
  const [data, setData] = useState<Table | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('table')
  const [kmapOut, setKmapOut] = useState(0)
  const [cursor, setCursorState] = useState<{ row: number; out: number }>({ row: 0, out: 0 })
  // Keys can arrive faster than React renders; the ref always holds the latest position.
  const cursorRef = useRef(cursor)
  const setCursor = (c: { row: number; out: number }): void => {
    cursorRef.current = c
    setCursorState(c)
  }
  const [expr, setExpr] = useState('')
  const exprRef = useRef<HTMLInputElement>(null)
  const tableId = data?.tableId

  useEffect(() => {
    const given = useStore.getState().analysisTable
    const load =
      mode === 'table' && given
        ? Promise.resolve(given)
        : mode === 'circuit' && doc
          ? core<Table>('table.fromCircuit', { docId: doc.id })
          : core<Table>('table.new', { inputs: 3, outputs: 1 })
    load.then(setData).catch((e: Error) => setError(e.message))
    if (mode === 'expression') setTimeout(() => exprRef.current?.focus(), 0)
  }, [doc?.id, doc?.snapshot.version, mode])

  useEffect(
    () => () => {
      if (tableId !== undefined) void core('table.close', { tableId })
    },
    [tableId],
  )

  const call = (method: string, params: Record<string, unknown> = {}): void =>
    run(
      core<Table>(method, { tableId, ...params }).then((r) => {
        setData(r)
        setError(null)
      }),
    )

  const openNewDoc = async (s: Snapshot): Promise<void> => {
    useStore.getState().addDoc(s)
    const lib = await core('lib.tree', { docId: s.docId })
    useStore.getState().setDoc(s.docId, () => ({ library: lib as DocState['library'] }))
    close()
  }

  const create = (circuitMode: string): void => run(core<Snapshot>('table.createCircuit', { tableId, mode: circuitMode }).then(openNewDoc))

  const fromExpression = (): void => {
    if (!expr.trim()) return
    run(
      core<Snapshot>('expr.createCircuit', { text: expr })
        .then(openNewDoc)
        .catch((e: Error) => setError(e.message)),
    )
  }

  const nIn = data?.inputs.length ?? 0
  const nOut = data?.outputs.length ?? 0
  const cycle = (v: string): string => (v === '0' ? '1' : v === '1' ? 'x' : '0')

  const onTableKey = (e: React.KeyboardEvent): void => {
    if (!data) return
    const rows = data.rows.length
    let { row, out } = cursorRef.current
    if (e.key === 'ArrowDown') row = Math.min(rows - 1, row + 1)
    else if (e.key === 'ArrowUp') row = Math.max(0, row - 1)
    else if (e.key === 'ArrowRight') out = Math.min(nOut - 1, out + 1)
    else if (e.key === 'ArrowLeft') out = Math.max(0, out - 1)
    else if (['0', '1', 'x', 'X'].includes(e.key)) {
      call('table.set', { row, output: out, value: e.key.toLowerCase() })
      row = Math.min(rows - 1, row + 1)
    } else if (e.key === ' ') {
      call('table.set', { row, output: out, value: cycle(data.rows[row][nIn + out]) })
    } else return
    e.preventDefault()
    setCursor({ row, out })
  }

  const kmaps: KMap[] = data?.kmaps ?? []
  const title = mode === 'circuit' ? t('analysisTitle') : t('tableTitle')
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet analysis" role="dialog" tabIndex={-1} aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'table'} onClick={() => setTab('table')}>
              {t('truthTableShort')}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'kmap'} onClick={() => setTab('kmap')}>
              {t('kmap')}
            </button>
          </div>
          <span className="spacer" />
          <button
            type="button"
            onClick={async () => {
              const formats = [
                { f: 'testcase', ext: 'txt', label: t('exportTestcase') },
                { f: 'csv', ext: 'csv', label: 'CSV' },
                { f: 'latex', ext: 'tex', label: 'LaTeX' },
                { f: 'hex', ext: 'hex', label: t('exportHex') },
              ]
              const choice = await new Promise<string | null>((resolve) => {
                const pick = (e: Event): void => {
                  window.removeEventListener('dn-table-export', pick)
                  resolve((e as CustomEvent<string>).detail)
                }
                window.addEventListener('dn-table-export', pick)
                void dn.contextMenu(formats.map((x) => ({ id: `tableExport:${x.f}`, label: x.label })))
                setTimeout(() => {
                  window.removeEventListener('dn-table-export', pick)
                  resolve(null)
                }, 20000)
              })
              const fmt = formats.find((x) => x.f === choice)
              if (!fmt) return
              const p = (await dn.saveDialog({ defaultPath: `Tabelle.${fmt.ext}`, filters: [{ name: fmt.label, extensions: [fmt.ext] }] })) as string | null
              if (p) run(core('table.export', { tableId, format: fmt.f, path: p }).then(() => toast(t('exported', p.split(/[\\/]/).pop()!))))
            }}
          >
            {t('export')}
          </button>
          <button
            type="button"
            onClick={async () => {
              const p = (await dn.saveDialog({ defaultPath: 'Tabelle.tru', filters: [{ name: 'Truth table', extensions: ['tru'] }] })) as string | null
              if (p) run(core('table.save', { tableId, path: p }).then(() => toast(t('savedTo', p.split(/[\\/]/).pop()!))))
            }}
          >
            {t('save')}
          </button>
          <button type="button" className="icon-button" aria-label={t('close')} onClick={close}>
            <CloseIcon />
          </button>
        </header>
        {error && <p className="analysis-error" role="alert">{error}</p>}
        <div className="analysis-body">
          <section className="expressions">
            <h3>{t('expressions')}</h3>
            {data?.exprError && <p className="analysis-error inline">{data.exprError}</p>}
            {data?.expressions.map((e, i) => (
              <p key={i} className="expr">
                <span className="mono">{e.name}</span> = <span className="mono">{e.expr}</span>
              </p>
            ))}
            {data && !data.exprError && (
              <div className="create-row">
                <button type="button" className="primary" onClick={() => create('normal')}>
                  {t('createCircuit')}
                </button>
                <button type="button" onClick={() => create('nand')}>{t('createCircuitNand')}</button>
                <button type="button" onClick={() => create('nor')}>{t('createCircuitNor')}</button>
                <button type="button" onClick={() => create('two')}>{t('createCircuitTwoInput')}</button>
                <button type="button" onClick={() => create('three')}>{t('createCircuitThreeInput')}</button>
                <button type="button" onClick={() => create('jk')} title={t('createCircuitJKHint')}>{t('createCircuitJK')}</button>
                <button type="button" onClick={() => create('lut')}>{t('createCircuitLUT')}</button>
              </div>
            )}
            <h3 className="spaced">{t('fromExpression')}</h3>
            <div className="expr-input">
              <input
                ref={exprRef}
                value={expr}
                spellCheck={false}
                placeholder="Y = A B + !C"
                onChange={(e) => setExpr(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') fromExpression()
                  e.stopPropagation()
                }}
              />
              <button type="button" onClick={fromExpression}>{t('createCircuit')}</button>
            </div>
            <p className="muted small">{t('exprHint')}</p>
          </section>
          {data && tab === 'table' && (
            <div className="table-pane">
              <div className="table-tools">
                <span className="muted small">{t('inputs')}</span>
                <button type="button" onClick={() => call('table.removeInput')} disabled={nIn <= 1} aria-label={t('removeInput')}>−</button>
                <button type="button" onClick={() => call('table.addInput')} disabled={nIn >= 10} aria-label={t('addInput')}>+</button>
                <span className="muted small">{t('outputs')}</span>
                <button type="button" onClick={() => call('table.removeOutput', { output: cursor.out })} disabled={nOut <= 1} aria-label={t('removeOutput')}>−</button>
                <button type="button" onClick={() => call('table.addOutput')} aria-label={t('addOutput')}>+</button>
                <span className="spacer" />
                <span className="muted small">{t('tableKeys')}</span>
              </div>
              <div className="table-scroll truth" tabIndex={0} onKeyDown={onTableKey} aria-label={t('truthTableShort')}>
                <table className="data-table editable">
                  <thead>
                    <tr>
                      {[...data.inputs, ...data.outputs].map((n, i) => (
                        <th key={i} className={i < nIn ? 'in' : 'out'}>
                          <ColumnName name={n} onRename={(name) => call('table.rename', { column: i, name })} />
                          {i >= nIn && (
                            <span className="col-fill">
                              {['0', '1', 'x'].map((v) => (
                                <button key={v} type="button" title={t('fillColumn', v)} onClick={() => call('table.setColumn', { output: i - nIn, value: v })}>
                                  {v}
                                </button>
                              ))}
                            </span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, row) => (
                      <tr key={row}>
                        {r.map((c, j) =>
                          j < nIn ? (
                            <td key={j} className="mono in">{c}</td>
                          ) : (
                            <td
                              key={j}
                              className={['mono', 'cell', j === nIn ? 'first-out' : '', cursor.row === row && cursor.out === j - nIn ? 'cursor' : '', c === '1' ? 'one' : c === 'x' ? 'dc' : ''].join(' ')}
                              onClick={() => {
                                setCursor({ row, out: j - nIn })
                                call('table.set', { row, output: j - nIn, value: cycle(c) })
                              }}
                            >
                              {c}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">{t('tableRows', data.rows.length, data.rowsTotal)}</p>
            </div>
          )}
          {data && tab === 'kmap' &&
            (kmaps.length === 0 ? (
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
            ))}
        </div>
      </div>
    </div>
  )
}

/** Column name; double click to rename. */
function ColumnName({ name, onRename }: { name: string; onRename: (n: string) => void }): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  if (!editing)
    return (
      <span className="col-name" onDoubleClick={() => { setValue(name); setEditing(true) }} title={t('renameHint')}>
        {name}
      </span>
    )
  return (
    <input
      className="col-input"
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        setEditing(false)
        if (value !== name) onRename(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') setEditing(false)
        e.stopPropagation()
      }}
    />
  )
}
