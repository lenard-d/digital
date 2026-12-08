import { useEffect, useRef, useState } from 'react'
import type { DocState } from '../store'
import { run, simCall } from '../actions'
import { t } from '../../../shared/i18n'

/** Terminal output and keyboard input of the running circuit, in place of Digital's extra windows. */
export function IoPanel({ doc }: { doc: DocState }): React.JSX.Element {
  const io = doc.sim?.io ?? []
  return (
    <div className="io-panel">
      {io.map((d) => (d.kind === 'terminal' ? <TerminalView key={`t-${d.label}`} label={d.label} text={d.text} /> : <KeyboardInput key={`k-${d.label}`} label={d.label} queue={d.text} />))}
    </div>
  )
}

function TerminalView({ label, text }: { label: string; text: string }): React.JSX.Element {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [text])
  return (
    <section className="io-device">
      <h4>{label || t('terminal')}</h4>
      <pre ref={ref} className="terminal">{text}</pre>
    </section>
  )
}

function KeyboardInput({ label, queue }: { label: string; queue: string }): React.JSX.Element {
  const [value, setValue] = useState('')
  const send = (text: string): void => {
    if (text) run(simCall('sim.type', { label, text }))
  }
  return (
    <section className="io-device">
      <h4>{label}</h4>
      <input
        value={value}
        placeholder={t('keyboardHint', label)}
        spellCheck={false}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            send(value + '\n')
            setValue('')
          }
          e.stopPropagation()
        }}
      />
      {queue && <p className="muted small">{t('keyboardQueue', JSON.stringify(queue))}</p>}
    </section>
  )
}
