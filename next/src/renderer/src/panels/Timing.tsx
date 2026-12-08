import { useMemo } from 'react'

/** Width of one step in the timing diagram, in CSS pixels. */
const STEP_PX = 14
const ROW_PX = 26
const LABEL_PX = 90

/**
 * Timing diagram drawn as SVG. One-bit signals are drawn as high/low lines;
 * multi-bit signals as value boxes with the value written inside.
 */
export function Timing({ names, bits, rows }: { names: string[]; bits: number[]; rows: string[][] }): React.JSX.Element {
  const width = LABEL_PX + Math.max(rows.length, 1) * STEP_PX + 20
  const height = names.length * ROW_PX + 8
  const paths = useMemo(
    () =>
      names.map((_, col) => {
        const y0 = col * ROW_PX + 6
        const hi = y0 + 2
        const lo = y0 + ROW_PX - 8
        if (bits[col] === 1) {
          let d = ''
          rows.forEach((r, i) => {
            const v = r[col]
            const y = v === '1' ? hi : v === '0' ? lo : (hi + lo) / 2
            const x = LABEL_PX + i * STEP_PX
            d += i === 0 ? `M${x},${y}` : `L${x},${y}`
            d += `L${x + STEP_PX},${y}`
          })
          return { kind: 'bit' as const, d }
        }
        const boxes: { x: number; w: number; v: string }[] = []
        rows.forEach((r, i) => {
          const v = r[col]
          const last = boxes[boxes.length - 1]
          if (last && last.v === v) last.w += STEP_PX
          else boxes.push({ x: LABEL_PX + i * STEP_PX, w: STEP_PX, v })
        })
        return { kind: 'bus' as const, boxes, hi, lo }
      }),
    [names, bits, rows],
  )
  return (
    <div className="timing-scroll">
      <svg className="timing" width={width} height={height}>
        {names.map((n, i) => (
          <text key={n} x={8} y={i * ROW_PX + 22} className="timing-label">
            {n}
          </text>
        ))}
        {paths.map((p, i) =>
          p.kind === 'bit' ? (
            <path key={i} d={p.d} className="timing-bit" />
          ) : (
            <g key={i}>
              {p.boxes.map((b, j) => (
                <g key={j}>
                  <path
                    className="timing-bus"
                    d={`M${b.x},${(p.hi + p.lo) / 2} L${b.x + 3},${p.hi} L${b.x + b.w - 3},${p.hi} L${b.x + b.w},${(p.hi + p.lo) / 2} L${b.x + b.w - 3},${p.lo} L${b.x + 3},${p.lo} Z`}
                  />
                  {b.w > 24 && (
                    <text x={b.x + b.w / 2} y={(p.hi + p.lo) / 2 + 4} className="timing-value">
                      {b.v}
                    </text>
                  )}
                </g>
              ))}
            </g>
          ),
        )}
      </svg>
    </div>
  )
}
