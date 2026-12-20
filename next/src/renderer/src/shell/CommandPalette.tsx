import { useMemo, useRef, useState, useEffect } from 'react'
import { allCommands } from '../../../shared/commands'
import { t } from '../../../shared/i18n'
import { activeDoc, useStore } from '../store'
import { runCommand } from '../commands'
import { flattenLeaves, searchLibrary } from '../palette/search'
import { beginInsert } from '../canvas/insert'
import { run } from '../actions'
import { ElementIcon } from '../palette/Palette'
import type { LibNode } from '../protocol'
import { formatAccelerator } from './keys'

type Entry =
  | { kind: 'cmd'; id: string; label: string; keys?: string }
  | { kind: 'insert'; node: LibNode }
  | { kind: 'label'; index: number; label: string; type: string }

/** One search field for commands, components to insert and named parts of the circuit. */
export function CommandPalette(): React.JSX.Element {
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const close = (): void => useStore.setState({ commandOpen: false })
  const doc = activeDoc()
  const listRef = useRef<HTMLDivElement>(null)

  const entries = useMemo<Entry[]>(() => {
    const query = q.trim().toLowerCase()
    const cmds: Entry[] = allCommands()
      .map((c) => ({ kind: 'cmd' as const, id: c.id, label: t(c.label), keys: c.accelerator ? formatAccelerator(c.accelerator) : undefined }))
      .filter((c) => !query || c.label.toLowerCase().includes(query))
    const leaves = doc?.library ? flattenLeaves(doc.library) : []
    const inserts: Entry[] = (query ? searchLibrary(leaves, query) : []).slice(0, 12).map((node) => ({ kind: 'insert', node }))
    const labels: Entry[] = query
      ? (doc?.snapshot.elements ?? [])
          .map((e, index) => ({ kind: 'label' as const, index, label: e.label ?? '', type: e.name }))
          .filter((e) => e.label && e.label.toLowerCase().includes(query))
          .slice(0, 8)
      : []
    return [...labels, ...inserts, ...cmds]
  }, [q, doc])

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  const choose = (e: Entry): void => {
    close()
    if (e.kind === 'cmd') runCommand(e.id)
    else if (e.kind === 'insert') run(beginInsert(e.node.name))
    else if (doc) {
      useStore.getState().setDoc(doc.id, () => ({ selection: { elements: [e.index], wires: [] } }))
    }
    window.dispatchEvent(new CustomEvent('dn-view', { detail: 'focusCanvas' }))
  }

  let lastKind = ''
  return (
    <div className="sheet-backdrop" onPointerDown={close}>
      <div className="command-palette" role="dialog" tabIndex={-1} aria-label={t('commandPalette')} onPointerDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          placeholder={t('cmdPlaceholder')}
          spellCheck={false}
          onChange={(e) => {
            setQ(e.target.value)
            setCursor(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setCursor((c) => Math.min(c + 1, entries.length - 1))
            else if (e.key === 'ArrowUp') setCursor((c) => Math.max(c - 1, 0))
            else if (e.key === 'Enter' && entries[cursor]) choose(entries[cursor])
            else if (e.key === 'Escape') close()
            else return
            e.preventDefault()
            e.stopPropagation()
          }}
          role="combobox"
          aria-expanded
          aria-controls="dn-cmd-list"
        />
        <div className="cmd-list" id="dn-cmd-list" role="listbox" ref={listRef}>
          {entries.map((e, i) => {
            const header = e.kind !== lastKind ? (e.kind === 'cmd' ? t('cmdActions') : e.kind === 'insert' ? t('cmdInsert') : t('cmdLabels')) : null
            lastKind = e.kind
            return (
              <div key={`${e.kind}-${i}`}>
                {header && <div className="cmd-header">{header}</div>}
                <div
                  role="option"
                  aria-selected={i === cursor}
                  className="cmd-item"
                  onPointerMove={() => setCursor(i)}
                  onClick={() => choose(e)}
                >
                  {e.kind === 'insert' && <ElementIcon node={e.node} size={22} />}
                  <span className="cmd-label">{e.kind === 'insert' ? e.node.label : e.label}</span>
                  {e.kind === 'cmd' && e.keys && <kbd>{e.keys}</kbd>}
                  {e.kind === 'label' && <span className="muted">{e.type}</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
