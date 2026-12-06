import { useEffect, useState } from 'react'
import { core } from '../api'
import { useStore, type DocState } from '../store'
import type { Memory } from '../protocol'
import { t } from '../../../shared/i18n'
import { CloseIcon } from './Icon'

/** Number of words per row in the memory view. */
const PER_ROW = 8
/** The view refreshes this often while the simulation runs. */
const REFRESH_MS = 300

/** Live contents of a RAM while the simulation runs. Replaces Digital's data editor window. */
export function MemorySheet({ doc, element }: { doc: DocState; element: number }): React.JSX.Element {
  const close = (): void => useStore.setState({ memoryOf: null })
  const [mem, setMem] = useState<Memory | null>(null)
  useEffect(() => {
    let live = true
    const load = (): void => {
      core<Memory | null>('sim.memory', { docId: doc.id, element })
        .then((m) => live && setMem(m))
        .catch(() => live && close())
    }
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [doc.id, element])
  useEffect(() => {
    if (!doc.sim) close()
  }, [doc.sim])
  const digits = Math.ceil((mem?.dataBits ?? 8) / 4)
  const addrDigits = Math.ceil((mem?.addrBits ?? 8) / 4)
  const rows: string[][] = []
  if (mem) for (let i = 0; i < mem.words.length; i += PER_ROW) rows.push(mem.words.slice(i, i + PER_ROW))
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet memory-sheet" role="dialog" aria-label={t('memoryTitle', mem?.label ?? '')} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('memoryTitle', mem?.label ?? '')}</h2>
          <span className="muted small">{mem && `${mem.size} × ${mem.dataBits} Bit`}</span>
          <span className="spacer" />
          <button type="button" className="icon-button" aria-label={t('close')} onClick={close} autoFocus>
            <CloseIcon />
          </button>
        </header>
        <div className="panel-body">
          <p className="muted small">{t('memoryHint')}</p>
          <table className="data-table memory">
            <thead>
              <tr>
                <th>{t('address')}</th>
                {Array.from({ length: PER_ROW }, (_, i) => <th key={i}>+{i}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <th className="mono">{(i * PER_ROW).toString(16).padStart(addrDigits, '0')}</th>
                  {r.map((w, j) => (
                    <td key={j} className={w === '0' ? 'mono zero' : 'mono'}>{w.padStart(digits, '0')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
