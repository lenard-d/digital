import { useEffect, useRef, useState } from 'react'
import { ChevronIcon } from '../shell/Icon'
import { core } from '../api'
import { edit, openPath, run } from '../actions'
import type { AttrInfo, AttrsResult } from '../protocol'
import type { DocState } from '../store'
import { AttrEditor } from './editors'
import { t } from '../../../shared/i18n'

/**
 * Shows and edits the properties of the selected component, or of the circuit when
 * nothing is selected. Every change is applied at once and can be undone.
 */
export function Inspector({ doc }: { doc: DocState }): React.JSX.Element {
  const sel = doc.selection
  const single = sel.elements.length === 1 && sel.wires.length === 0 ? sel.elements[0] : null
  const count = sel.elements.length + sel.wires.length
  const target = single ?? (count === 0 ? -1 : null)
  const [data, setData] = useState<AttrsResult | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const version = doc.snapshot.version

  useEffect(() => {
    let live = true
    if (target === null) {
      setData(null)
      return
    }
    core<AttrsResult>('doc.attrs', { docId: doc.id, element: target })
      .then((r) => live && setData(r))
      .catch(() => live && setData(null))
    return () => {
      live = false
    }
  }, [doc.id, target, version])

  useEffect(() => {
    const focus = (): void => {
      rootRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
    }
    window.addEventListener('dn-inspector-focus', focus)
    return () => window.removeEventListener('dn-inspector-focus', focus)
  }, [])

  const apply = (key: string, value: unknown): void => {
    run(edit('doc.setAttrs', { element: target, values: { [key]: value } }, doc.selection))
  }

  const element = single !== null ? doc.snapshot.elements[single] : null
  const locked = !!doc.sim

  let body: React.ReactNode
  if (target === null) {
    body = <p className="inspector-note">{sel.wires.length === count && count === 1 ? t('wireHint') : t('selectedN', count)}</p>
  } else if (!data) {
    body = null
  } else {
    const main = data.attrs.filter((a) => !a.secondary)
    const adv = data.attrs.filter((a) => a.secondary)
    body = (
      <>
        <fieldset disabled={locked} className="attr-list">
          {main.map((a) => (
            <Row key={a.key} a={a} onChange={apply} />
          ))}
        </fieldset>
        {adv.length > 0 && (
          <>
            <button type="button" className="disclosure" aria-expanded={showAdvanced} onClick={() => setShowAdvanced(!showAdvanced)}>
              <ChevronIcon open={showAdvanced} />
              {t('advanced')}
            </button>
            {showAdvanced && (
              <fieldset disabled={locked} className="attr-list">
                {adv.map((a) => (
                  <Row key={a.key} a={a} onChange={apply} />
                ))}
              </fieldset>
            )}
          </>
        )}
      </>
    )
  }

  return (
    <aside className="inspector" ref={rootRef} aria-label={t('properties')}>
      <header className="inspector-head">
        <h2>{target === -1 ? t('circuit') : (data?.title ?? (target === null ? t('properties') : ''))}</h2>
        {data?.help && (
          <button type="button" className="icon-button" aria-pressed={showHelp} title={t('help')} onClick={() => setShowHelp(!showHelp)}>
            ?
          </button>
        )}
      </header>
      {element?.file && (
        <button type="button" className="secondary-button" onClick={() => run(openPath(element.file!))}>
          {t('openSubcircuit')}
        </button>
      )}
      {showHelp && data?.help && <div className="inspector-help" dangerouslySetInnerHTML={{ __html: data.help }} />}
      {target === -1 && <p className="inspector-note">{t('nothingSelected')}</p>}
      {target === -1 && <SymbolPreview doc={doc} />}
      {body}
    </aside>
  )
}

function Row({ a, onChange }: { a: AttrInfo; onChange: (key: string, value: unknown) => void }): React.JSX.Element {
  const id = `attr-${a.key}`
  const inline = a.type === 'bool'
  return (
    <div className={['attr', inline ? 'inline' : '', a.enabled ? '' : 'disabled'].join(' ')} title={a.description}>
      {!inline && <label htmlFor={id}>{a.name}</label>}
      <AttrEditor id={id} a={a} onChange={(v) => onChange(a.key, v)} />
      {inline && <label htmlFor={id}>{a.name}</label>}
    </div>
  )
}

type Symbol = { svg: string; box: [number, number, number, number] }

/**
 * How this circuit looks when it is used as a part in another circuit.
 * The circuit settings below (width, background color, shape) change this symbol.
 */
function SymbolPreview({ doc }: { doc: DocState }): React.JSX.Element | null {
  const [sym, setSym] = useState<Symbol | null>(null)
  const version = doc.snapshot.version
  useEffect(() => {
    let live = true
    core<Symbol>('doc.symbol', { docId: doc.id })
      .then((r) => live && setSym(r))
      .catch(() => live && setSym(null))
    return () => {
      live = false
    }
  }, [doc.id, version])
  if (!sym) return null
  const pad = 12
  const [x1, y1, x2, y2] = sym.box
  const w = x2 - x1 + pad * 2
  const h = y2 - y1 + pad * 2
  return (
    <figure className="symbol-preview">
      <svg viewBox={`${x1 - pad} ${y1 - pad} ${w} ${h}`} style={{ maxHeight: Math.min(160, h * 0.8) }} dangerouslySetInnerHTML={{ __html: sym.svg }} />
      <figcaption>{t('asPart')}</figcaption>
    </figure>
  )
}
