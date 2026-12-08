import type { DocState } from '../store'
import type { Display } from '../protocol'
import { Timing } from './Timing'
import { t } from '../../../shared/i18n'

/**
 * LED matrices, graphics cards, VGA monitors and triggered scopes of the running circuit.
 * Digital opened a window for each of them; here they share one panel.
 */
export function DisplayPanel({ doc }: { doc: DocState }): React.JSX.Element {
  const displays = Object.values(doc.sim?.displays ?? {})
  return (
    <div className="display-panel">
      {displays.map((d) => (
        <section key={d.id} className="io-device">
          <h4>{d.label || t(d.kind === 'ledmatrix' ? 'displayLed' : d.kind === 'scope' ? 'displayScope' : 'displayImage')}</h4>
          <DisplayView d={d} />
        </section>
      ))}
    </div>
  )
}

function DisplayView({ d }: { d: Display }): React.JSX.Element {
  if (d.kind === 'image')
    return <img className="display-image" src={`data:image/png;base64,${d.png}`} width={Math.min(640, d.width * Math.max(1, Math.floor(320 / d.width)))} alt="" />
  if (d.kind === 'scope') return <Timing names={d.names} bits={d.names.map(() => 1)} rows={d.rows} />
  const cols = d.data.length
  const size = Math.max(6, Math.min(18, Math.floor(320 / Math.max(cols, d.rows))))
  return (
    <svg className="ledmatrix" width={cols * size} height={d.rows * size} role="img" aria-label={d.label}>
      {d.data.map((hex, x) => {
        const v = BigInt('0x' + (hex || '0'))
        return Array.from({ length: d.rows }, (_, y) => {
          const on = (d.persist || x === d.lastCol) && ((v >> BigInt(y)) & 1n) === 1n
          return <circle key={`${x}-${y}`} cx={x * size + size / 2} cy={y * size + size / 2} r={size * 0.38} fill={on ? d.color : 'var(--bg-hover)'} />
        })
      })}
    </svg>
  )
}
