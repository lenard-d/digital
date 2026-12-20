import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CloseIcon, PlusIcon } from './Icon'
import { useShallow } from 'zustand/react/shallow'
import { useStore } from '../store'
import { closeDoc, docTitle, run } from '../actions'
import { closeMachine, machineTitle } from '../fsm/machines'
import { runCommand } from '../commands'
import { t } from '../../../shared/i18n'

type Edges = { left: boolean; right: boolean }

/** What a tab shows, for circuits and state machines alike. */
type Tab = { id: number; title: string; tooltip: string; modified: boolean; running: boolean; close: () => void }

/** The open circuits and state machines in tab bar order. */
function useTabs(): Tab[] {
  const { docs, machines, tabOrder } = useStore(useShallow((s) => ({ docs: s.docs, machines: s.machines, tabOrder: s.tabOrder })))
  return tabOrder.flatMap((id): Tab[] => {
    const d = docs.find((x) => x.id === id)
    if (d) return [{ id, title: docTitle(d), tooltip: d.snapshot.file ?? docTitle(d), modified: d.snapshot.modified, running: !!d.sim, close: () => run(closeDoc(d)) }]
    const m = machines.find((x) => x.id === id)
    if (m) return [{ id, title: machineTitle(m), tooltip: m.fsm.file ?? machineTitle(m), modified: m.fsm.modified, running: false, close: () => run(closeMachine(m)) }]
    return []
  })
}

/**
 * The document tabs in the title bar. When the tabs do not fit, the strip scrolls
 * sideways (trackpad, or mouse wheel) and fades out at the side with hidden tabs.
 * The active tab always scrolls into view.
 */
export function TabStrip(): React.JSX.Element {
  const tabs = useTabs()
  const activeId = useStore((s) => s.activeId)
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

  useLayoutEffect(measure, [tabs])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    ref.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, tabs.length])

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
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.id === activeId}
            className={['tab', tab.id === activeId ? 'active' : '', tab.modified ? 'modified' : ''].join(' ')}
            title={tab.tooltip}
            onPointerDown={(e) => {
              if (e.button === 0) set({ activeId: tab.id })
              if (e.button === 1) tab.close()
            }}
          >
            {tab.running && <span className="tab-sim" aria-label={t('running')} />}
            <span className="tab-title">{tab.title}</span>
            <button
              type="button"
              className="tab-close"
              aria-label={t('closeTab')}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={tab.close}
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
