import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CloseIcon, PlusIcon } from './Icon'
import { useStore, type DocState } from '../store'
import { closeDoc, docTitle, run } from '../actions'
import { runCommand } from '../commands'
import { t } from '../../../shared/i18n'

type Edges = { left: boolean; right: boolean }

/**
 * The document tabs in the title bar. When the tabs do not fit, the strip scrolls
 * sideways (trackpad, or mouse wheel) and fades out at the side with hidden tabs.
 * The active tab always scrolls into view.
 */
export function TabStrip({ docs, activeId }: { docs: DocState[]; activeId: number | undefined }): React.JSX.Element {
  const set = useStore((s) => s.set)
  const ref = useRef<HTMLElement>(null)
  const [edges, setEdges] = useState<Edges>({ left: false, right: false })

  const measure = (): void => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }))
  }

  useLayoutEffect(measure, [docs])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    ref.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, docs.length])

  return (
    <>
      <nav
        ref={ref}
        className="tabs"
        role="tablist"
        data-more-left={edges.left}
        data-more-right={edges.right}
        onScroll={measure}
        onWheel={(e) => {
          // A mouse wheel only scrolls up and down; turn that into sideways scrolling.
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {docs.map((d) => (
          <div
            key={d.id}
            role="tab"
            aria-selected={d.id === activeId}
            className={['tab', d.id === activeId ? 'active' : '', d.snapshot.modified ? 'modified' : ''].join(' ')}
            title={d.snapshot.file ?? docTitle(d)}
            onPointerDown={(e) => {
              if (e.button === 0) set({ activeId: d.id })
              if (e.button === 1) run(closeDoc(d))
            }}
          >
            {d.sim && <span className="tab-sim" aria-label={t('running')} />}
            <span className="tab-title">{docTitle(d)}</span>
            <button
              type="button"
              className="tab-close"
              aria-label={t('closeTab')}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => run(closeDoc(d))}
            >
              <span className="dot" aria-hidden />
              <span className="x"><CloseIcon /></span>
            </button>
          </div>
        ))}
      </nav>
      <button type="button" className="tab-new" aria-label={t('new')} title={t('new')} onClick={() => runCommand('new')}>
        <PlusIcon />
      </button>
    </>
  )
}
