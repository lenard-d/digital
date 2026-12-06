import { memo, useMemo, useRef, useState } from 'react'
import { ChevronIcon } from '../shell/Icon'
import type { LibNode } from '../protocol'
import { useStore, type DocState } from '../store'
import { beginInsert } from '../canvas/insert'
import { run } from '../actions'
import { t } from '../../../shared/i18n'
import { searchLibrary, flattenLeaves } from './search'

/** Movement that turns a press on a palette item into a drag onto the canvas. */
const DRAG_START_PX = 4

export const ElementIcon = memo(function ElementIcon({ node, size = 28 }: { node: LibNode; size?: number }) {
  if (!node.icon) return <span className="icon-placeholder" style={{ width: size, height: size }} />
  const b = node.icon.tbox
  const pad = 6
  const w = b[2] - b[0] + pad * 2
  const h = b[3] - b[1] + pad * 2
  return (
    <svg
      className="element-icon"
      width={size}
      height={size}
      viewBox={`${b[0] - pad} ${b[1] - pad} ${w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      dangerouslySetInnerHTML={{ __html: node.icon.svg }}
      aria-hidden
    />
  )
})

export function Palette({ doc }: { doc: DocState }): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [cursor, setCursor] = useState(0)
  const recent = useStore((s) => s.recentElements)
  const lib = doc.library
  const listRef = useRef<HTMLDivElement>(null)

  const leaves = useMemo(() => (lib ? flattenLeaves(lib) : []), [lib])
  const results = useMemo(() => (query.trim() ? searchLibrary(leaves, query) : null), [leaves, query])
  const recentNodes = useMemo(
    () => recent.map((n) => leaves.find((l) => l.name === n)).filter((n): n is LibNode => !!n),
    [recent, leaves],
  )

  const insert = (n: LibNode): void => run(beginInsert(n.name))

  const onSearchKey = (e: React.KeyboardEvent): void => {
    if (!results) return
    if (e.key === 'ArrowDown') {
      setCursor((c) => Math.min(c + 1, results.length - 1))
      e.preventDefault()
    } else if (e.key === 'ArrowUp') {
      setCursor((c) => Math.max(c - 1, 0))
      e.preventDefault()
    } else if (e.key === 'Enter' && results[cursor]) {
      insert(results[cursor])
      window.dispatchEvent(new CustomEvent('dn-view', { detail: 'focusCanvas' }))
    } else if (e.key === 'Escape') {
      setQuery('')
    }
  }

  return (
    <aside className="palette" aria-label={t('components')}>
      <div className="palette-search">
        <input
          type="search"
          id="dn-palette-search"
          placeholder={t('search')}
          value={query}
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value)
            setCursor(0)
          }}
          onKeyDown={onSearchKey}
          aria-controls="dn-palette-list"
        />
      </div>
      <div className="palette-list" id="dn-palette-list" ref={listRef} role="listbox">
        {!lib && <div className="palette-loading" />}
        {results &&
          (results.length === 0 ? (
            <p className="palette-empty">{t('noResults', query)}</p>
          ) : (
            results.map((n, i) => <Item key={`${n.name}-${i}`} node={n} active={i === cursor} onInsert={insert} showPath />)
          ))}
        {!results && lib && (
          <>
            {recentNodes.length > 0 && (
              <section className="palette-group">
                <h3>{t('paletteRecent')}</h3>
                <div className="palette-grid">
                  {recentNodes.map((n) => (
                    <Item key={n.name} node={n} onInsert={insert} compact />
                  ))}
                </div>
              </section>
            )}
            {lib.children?.map((c) => (
              <Folder key={c.name} node={c} depth={0} expanded={expanded} setExpanded={setExpanded} onInsert={insert} />
            ))}
          </>
        )}
      </div>
    </aside>
  )
}

function Folder({
  node, depth, expanded, setExpanded, onInsert,
}: {
  node: LibNode
  depth: number
  expanded: Record<string, boolean>
  setExpanded: (f: (e: Record<string, boolean>) => Record<string, boolean>) => void
  onInsert: (n: LibNode) => void
}): React.JSX.Element | null {
  const children = node.children?.filter((c) => !c.hidden) ?? []
  if (children.length === 0) return null
  const key = `${depth}:${node.name}`
  const open = expanded[key] ?? depth === 0
  const leaves = children.filter((c) => c.leaf)
  const folders = children.filter((c) => !c.leaf)
  return (
    <section className="palette-group" style={{ paddingLeft: depth * 8 }}>
      <button
        type="button"
        className="palette-folder"
        aria-expanded={open}
        onClick={() => setExpanded((e) => ({ ...e, [key]: !open }))}
      >
        <ChevronIcon open={open} />
        {node.label}
      </button>
      {open && (
        <>
          {leaves.length > 0 && (
            <div className="palette-grid">
              {leaves.map((n) => (
                <Item key={n.name} node={n} onInsert={onInsert} compact />
              ))}
            </div>
          )}
          {folders.map((f) => (
            <Folder key={f.name} node={f} depth={depth + 1} expanded={expanded} setExpanded={setExpanded} onInsert={onInsert} />
          ))}
        </>
      )}
    </section>
  )
}

function Item({
  node, onInsert, active, compact, showPath,
}: {
  node: LibNode
  onInsert: (n: LibNode) => void
  active?: boolean
  compact?: boolean
  showPath?: boolean
}): React.JSX.Element {
  const start = useRef<{ x: number; y: number } | null>(null)
  const dragging = useRef(false)
  const setHelp = useStore((s) => s.set)
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      // Tab skips the long list: the search field and ⌘K reach every part.
      tabIndex={-1}
      className={['palette-item', compact ? 'compact' : '', active ? 'active' : ''].join(' ')}
      title={node.description ? `${node.label}\n\n${stripHtml(node.description)}` : node.label}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        start.current = { x: e.clientX, y: e.clientY }
        dragging.current = false
      }}
      onPointerMove={(e) => {
        if (!start.current || dragging.current) return
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > DRAG_START_PX) {
          dragging.current = true
          ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
          run(beginInsert(node.name, true))
        }
      }}
      onPointerUp={() => {
        start.current = null
      }}
      onClick={() => {
        if (!dragging.current) onInsert(node)
        dragging.current = false
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        setHelp({ helpFor: node.name })
      }}
    >
      <ElementIcon node={node} size={compact ? 30 : 26} />
      <span className="label">{node.label}</span>
      {showPath && node.custom && <span className="path">{t('customComponents')}</span>}
    </button>
  )
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, '')
}
