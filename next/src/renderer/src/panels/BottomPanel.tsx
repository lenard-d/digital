import { useStore, type DocState } from '../store'
import { CloseIcon } from '../shell/Icon'
import { TestPanel } from './TestPanel'
import { ValuesPanel } from './ValuesPanel'
import { IoPanel } from './IoPanel'
import { DisplayPanel } from './DisplayPanel'
import { t } from '../../../shared/i18n'

/** Panel below the canvas: test results and measured values. */
export function BottomPanel({ doc }: { doc: DocState }): React.JSX.Element {
  const tab = useStore((s) => s.panelTab)
  const set = useStore((s) => s.set)
  return (
    <section className="bottom-panel">
      <header role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'tests'} onClick={() => set({ panelTab: 'tests' })}>
          {t('tests')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'values'} onClick={() => set({ panelTab: 'values' })}>
          {t('measurements')}
        </button>
        {doc.sim?.io && doc.sim.io.length > 0 && (
          <button type="button" role="tab" aria-selected={tab === 'io'} onClick={() => set({ panelTab: 'io' })}>
            {t('terminal')}
          </button>
        )}
        {doc.sim?.displays && Object.keys(doc.sim.displays).length > 0 && (
          <button type="button" role="tab" aria-selected={tab === 'displays'} onClick={() => set({ panelTab: 'displays' })}>
            {t('displays')}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="icon-button" aria-label={t('close')} onClick={() => set({ panelOpen: false })}>
          <CloseIcon />
        </button>
      </header>
      <div className="panel-body">
        {tab === 'tests' ? <TestPanel doc={doc} /> : tab === 'io' ? <IoPanel doc={doc} /> : tab === 'displays' ? <DisplayPanel doc={doc} /> : <ValuesPanel doc={doc} />}
      </div>
    </section>
  )
}
