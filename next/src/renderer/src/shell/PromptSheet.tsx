import { useState } from 'react'
import { useStore } from '../store'
import { t } from '../../../shared/i18n'

/** A small sheet that asks for one line of text. */
export function PromptSheet(): React.JSX.Element | null {
  const prompt = useStore((s) => s.prompt)
  const [value, setValue] = useState(prompt?.value ?? '')
  if (!prompt) return null
  const close = (): void => useStore.setState({ prompt: null })
  const submit = (): void => {
    close()
    prompt.onSubmit(value)
  }
  return (
    <div className="sheet-backdrop" onPointerDown={close}>
      <div className="sheet prompt-sheet" role="dialog" tabIndex={-1} aria-label={prompt.title} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{prompt.title}</h2>
        </header>
        <div className="order-body">
          <label htmlFor="dn-prompt">{prompt.label}</label>
          <input
            id="dn-prompt"
            autoFocus
            value={value}
            spellCheck={false}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              if (e.key === 'Escape') close()
              e.stopPropagation()
            }}
          />
          <div className="sheet-actions">
            <button type="button" onClick={close}>{t('cancel')}</button>
            <button type="button" className="primary" onClick={submit}>{t('apply')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
