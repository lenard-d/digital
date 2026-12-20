import { useEffect, useMemo, useState } from 'react'
import { useStore, activeDoc } from '../store'
import { core } from '../api'
import type { LibNode } from '../protocol'
import { flattenLeaves, searchLibrary } from '../palette/search'
import { ElementIcon } from '../palette/Palette'
import { t } from '../../../shared/i18n'

type Help = { title: string; description: string; inputs: { name: string; description: string }[]; outputs: { name: string; description: string }[]; attrs: { name: string; description: string }[] }

/** Reference of all components with their pins and properties. Replaces Digital's HTML help window. */
export function ComponentHelp({ name }: { name: string }): React.JSX.Element {
  const close = (): void => useStore.setState({ helpFor: null })
  const [lib, setLib] = useState<LibNode | null>(activeDoc()?.library ?? null)
  const [q, setQ] = useState('')
  const [current, setCurrent] = useState(name)
  const [help, setHelp] = useState<Help | null>(null)

  useEffect(() => {
    if (!lib) core<LibNode>('lib.tree', { docId: activeDoc()?.id ?? -1 }).then(setLib)
  }, [lib])
  const leaves = useMemo(() => (lib ? flattenLeaves(lib).filter((n) => !n.custom) : []), [lib])
  const shown = useMemo(() => searchLibrary(leaves, q), [leaves, q])

  useEffect(() => {
    const n = current || leaves[0]?.name
    if (!n) return
    core<Help>('lib.help', { name: n, docId: activeDoc()?.id ?? -1 }).then(setHelp).catch(() => setHelp(null))
  }, [current, leaves])

  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet help-sheet" role="dialog" tabIndex={-1} aria-label={t('componentHelp')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('componentHelp')}</h2>
          <button type="button" onClick={close}>{t('close')}</button>
        </header>
        <div className="help-body">
          <div className="help-list">
            <input autoFocus type="search" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="help-items">
              {shown.map((n) => (
                <button key={n.name} type="button" className={n.name === (current || leaves[0]?.name) ? 'active' : ''} onClick={() => setCurrent(n.name)}>
                  <ElementIcon node={n} size={22} />
                  {n.label}
                </button>
              ))}
            </div>
          </div>
          <article className="help-article">
            {help && (
              <>
                <h3>{help.title}</h3>
                <p dangerouslySetInnerHTML={{ __html: help.description }} />
                {help.inputs.length > 0 && <PinList title="Inputs" pins={help.inputs} />}
                {help.outputs.length > 0 && <PinList title="Outputs" pins={help.outputs} />}
                {help.attrs.length > 0 && <PinList title={t('properties')} pins={help.attrs} />}
              </>
            )}
          </article>
        </div>
      </div>
    </div>
  )
}

function PinList({ title, pins }: { title: string; pins: { name: string; description: string }[] }): React.JSX.Element {
  return (
    <>
      <h4>{title}</h4>
      <dl>
        {pins.map((p) => (
          <div key={p.name}>
            <dt>{p.name}</dt>
            <dd>{p.description}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
