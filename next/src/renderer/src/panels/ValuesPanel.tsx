import type { DocState } from '../store'
import { useValues } from './values'
import { Timing } from './Timing'
import { t } from '../../../shared/i18n'

/** Live values of named signals and their timing diagram while the simulation runs. */
export function ValuesPanel({ doc }: { doc: DocState }): React.JSX.Element {
  const v = useValues(doc.id)
  if (!v || v.names.length === 0) return <p className="panel-empty muted">{t('noMeasurements')}</p>
  const last = v.rows[v.rows.length - 1]
  return (
    <div className="values">
      <table className="data-table current">
        <tbody>
          {v.names.map((n, i) => (
            <tr key={n}>
              <th>{n}</th>
              <td className="mono">{last?.[i] ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Timing names={v.names} bits={v.bits} rows={v.rows} />
    </div>
  )
}
