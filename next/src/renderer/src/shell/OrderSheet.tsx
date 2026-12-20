import { useEffect, useState } from 'react'
import { core } from '../api'
import { edit, run } from '../actions'
import { useStore, type DocState } from '../store'
import { t } from '../../../shared/i18n'
import { CloseIcon } from './Icon'

/** Puts inputs, outputs or measured values into an order. Replaces Digital's order dialog. */
export function OrderSheet({ doc, kind }: { doc: DocState; kind: 'inputs' | 'outputs' | 'measurements' }): React.JSX.Element {
  const close = (): void => useStore.setState({ orderKind: null })
  const [names, setNames] = useState<string[] | null>(null)
  const [active, setActive] = useState(0)
  const [dragFrom, setDragFrom] = useState<number | null>(null)

  useEffect(() => {
    core<{ names: string[] }>('edit.order', { docId: doc.id, kind }).then((r) => setNames(r.names))
  }, [doc.id, kind])

  const move = (from: number, to: number): void => {
    if (!names || to < 0 || to >= names.length || from === to) return
    const next = [...names]
    const [x] = next.splice(from, 1)
    next.splice(to, 0, x)
    setNames(next)
    setActive(to)
  }

  const apply = (): void => {
    if (names) run(edit('edit.setOrder', { kind, names }).then(close))
  }

  const title = t(kind === 'inputs' ? 'orderInputs' : kind === 'outputs' ? 'orderOutputs' : 'orderMeasurements').replace(/\s*…$/, '')
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet order-sheet" role="dialog" tabIndex={-1} aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <span className="spacer" />
          <button type="button" className="icon-button" aria-label={t('close')} onClick={close}>
            <CloseIcon />
          </button>
        </header>
        <div className="order-body">
          <p className="muted small">{t('orderHint')}</p>
          {names && names.length === 0 && <p className="muted">{t('orderEmpty')}</p>}
          <ol
            className="order-list"
            tabIndex={0}
            onKeyDown={(e) => {
              if (!names) return
              if (e.key === 'ArrowDown' && e.altKey) move(active, active + 1)
              else if (e.key === 'ArrowUp' && e.altKey) move(active, active - 1)
              else if (e.key === 'ArrowDown') setActive(Math.min(names.length - 1, active + 1))
              else if (e.key === 'ArrowUp') setActive(Math.max(0, active - 1))
              else if (e.key === 'Enter') apply()
              else return
              e.preventDefault()
            }}
          >
            {names?.map((n, i) => (
              <li
                key={n}
                className={i === active ? 'active' : undefined}
                draggable
                onDragStart={() => setDragFrom(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragFrom !== null) move(dragFrom, i)
                  setDragFrom(null)
                }}
                onClick={() => setActive(i)}
              >
                <span className="pos">{i + 1}</span>
                <span className="name">{n}</span>
                <button type="button" aria-label={t('moveUp')} onClick={() => move(i, i - 1)} disabled={i === 0}>↑</button>
                <button type="button" aria-label={t('moveDown')} onClick={() => move(i, i + 1)} disabled={i === names.length - 1}>↓</button>
              </li>
            ))}
          </ol>
          <div className="sheet-actions">
            <button type="button" onClick={close}>{t('cancel')}</button>
            <button type="button" className="primary" onClick={apply} disabled={!names || names.length === 0}>{t('apply')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
