import type { KMap } from '../protocol'

const CELL = 44
const HEAD = 56

/** A Karnaugh map with the prime implicant covers drawn as rounded outlines. */
export function KMapView({ map }: { map: KMap }): React.JSX.Element {
  const w = HEAD + map.width * CELL + 24
  const h = HEAD + map.height * CELL + 24
  return (
    <svg className="kmap" width={w} height={h} role="img" aria-label={`K-map ${map.output}`}>
      <text x={8} y={18} className="kmap-title">{map.output}</text>
      {map.headerTop.map((s, i) => (
        <text key={`t${i}`} x={HEAD + i * CELL + CELL / 2} y={HEAD - 10} className="kmap-head">{s}</text>
      ))}
      {map.headerLeft.map((s, i) => (
        <text key={`l${i}`} x={HEAD - 10} y={HEAD + i * CELL + CELL / 2 + 5} className="kmap-head end">{s}</text>
      ))}
      {map.cells.map((c) => (
        <g key={`${c.row}-${c.col}`}>
          <rect x={HEAD + c.col * CELL} y={HEAD + c.row * CELL} width={CELL} height={CELL} className="kmap-cell" />
          <text x={HEAD + c.col * CELL + CELL / 2} y={HEAD + c.row * CELL + CELL / 2 + 5} className="kmap-value">
            {c.value}
          </text>
        </g>
      ))}
      {map.covers.map((c, i) => (
        <rect
          key={`c${i}`}
          x={HEAD + c.col * CELL + 4 + (c.color % 3)}
          y={HEAD + c.row * CELL + 4 + (c.color % 3)}
          width={c.w * CELL - 8 - 2 * (c.color % 3)}
          height={c.h * CELL - 8 - 2 * (c.color % 3)}
          rx={12}
          className={`kmap-cover c${c.color % 6}`}
        />
      ))}
    </svg>
  )
}
