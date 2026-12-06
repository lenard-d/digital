import { useEffect, useRef, useState } from 'react'
import { run, simCall } from '../actions'
import type { View } from './geometry'
import { t } from '../../../shared/i18n'

export type EditValue = { element: number; label: string; bits: number; highZ: boolean; value: string; x: number; y: number }

/**
 * Sets the value of a multi-bit input while the simulation runs.
 * Appears next to the input, so the change happens where the user clicked.
 */
export function InputPopover({ value, view, onClose }: { value: EditValue; view: View; onClose: () => void }): React.JSX.Element {
  const [text, setText] = useState(value.value)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.select()
  }, [])

  const apply = (): void => {
    run(
      simCall('sim.setValue', { element: value.element, value: text })
        .then(onClose)
        .catch((e: Error) => setError(e.message)),
    )
  }

  const x = value.x * view.scale + view.x + 16
  const y = value.y * view.scale + view.y - 18
  const max = value.bits >= 53 ? null : 2 ** value.bits - 1

  return (
    <div className="popover input-popover" style={{ left: x, top: y }} onPointerDown={(e) => e.stopPropagation()}>
      <label htmlFor="dn-input-value">{t('inputValue', value.label || value.bits + ' Bit')}</label>
      <input
        id="dn-input-value"
        ref={input}
        value={text}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value)
          setError(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') apply()
          if (e.key === 'Escape') onClose()
          e.stopPropagation()
        }}
        aria-invalid={!!error}
      />
      <div className={error ? 'hint error' : 'hint'}>
        {error ?? `${t('inputValueHint')}${max !== null ? ` · 0 … ${max}` : ''}`}
      </div>
      <div className="row">
        {value.bits <= 8 && (
          <div className="quick">
            {['0', '1', ...(max !== null && max > 1 ? [String(max)] : []), ...(value.highZ ? ['Z'] : [])].map((q) => (
              <button key={q} type="button" onClick={() => setText(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="primary" onClick={apply}>
          {t('apply')}
        </button>
      </div>
    </div>
  )
}
