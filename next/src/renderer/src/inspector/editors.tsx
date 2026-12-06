import { useEffect, useState } from 'react'
import type { AttrInfo } from '../protocol'
import { dn } from '../api'
import { t } from '../../../shared/i18n'

type Props = { id: string; a: AttrInfo; onChange: (v: unknown) => void }

/** Keeps typed text local until the user commits it, so one edit is one undo step. */
function useDraft<T>(value: T): [T, (v: T) => void, boolean] {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return [draft, setDraft, draft !== value]
}

export function AttrEditor({ id, a, onChange }: Props): React.JSX.Element {
  switch (a.type) {
    case 'bool':
      return <input id={id} type="checkbox" className="switch" checked={!!a.value} onChange={(e) => onChange(e.target.checked)} disabled={!a.enabled} />
    case 'enum':
      return (
        <select id={id} value={String(a.value)} onChange={(e) => onChange(e.target.value)} disabled={!a.enabled}>
          {a.options?.map((o) =>
            typeof o === 'string' ? null : (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ),
          )}
        </select>
      )
    case 'rotation':
      return (
        <div className="segmented" role="radiogroup" id={id}>
          {[0, 1, 2, 3].map((r) => (
            <button key={r} type="button" role="radio" aria-checked={a.value === r} onClick={() => onChange(r)} disabled={!a.enabled}>
              {r * 90}°
            </button>
          ))}
        </div>
      )
    case 'int':
    case 'long':
      return <NumberEditor id={id} a={a} onChange={onChange} />
    case 'string':
    case 'invalue':
      return <TextEditor id={id} a={a} onChange={onChange} />
    case 'text':
      return <AreaEditor id={id} a={a} onChange={onChange} rows={4} />
    case 'testcase':
      return <AreaEditor id={id} a={a} onChange={onChange} rows={12} code />
    case 'data':
      return <DataEditor id={id} a={a} onChange={onChange} />
    case 'color':
      return <ColorEditor id={id} a={a} onChange={onChange} />
    case 'file':
      return <FileEditor id={id} a={a} onChange={onChange} />
    case 'inverter':
      return <InverterEditor id={id} a={a} onChange={onChange} />
    case 'colorscheme':
      return <SchemeEditor id={id} a={a} onChange={onChange} />
    default:
      return <input id={id} value={String(a.value ?? '')} readOnly className="readonly" />
  }
}

function NumberEditor({ id, a, onChange }: Props): React.JSX.Element {
  const [draft, setDraft, dirty] = useDraft(String(a.value))
  const commit = (): void => {
    if (!dirty) return
    const n = Number(draft)
    if (Number.isFinite(n)) onChange(Math.round(n))
    else setDraft(String(a.value))
  }
  const listId = a.suggestions ? `${id}-list` : undefined
  return (
    <>
      <input
        id={id}
        type="number"
        value={draft}
        min={a.min}
        max={a.max}
        list={listId}
        disabled={!a.enabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setDraft(String(a.value))
        }}
      />
      {a.suggestions && (
        <datalist id={listId}>
          {a.suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </>
  )
}

function TextEditor({ id, a, onChange }: Props): React.JSX.Element {
  const [draft, setDraft, dirty] = useDraft(String(a.value ?? ''))
  const commit = (): void => {
    if (dirty) onChange(draft)
  }
  return (
    <input
      id={id}
      value={draft}
      spellCheck={false}
      disabled={!a.enabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') setDraft(String(a.value ?? ''))
      }}
    />
  )
}

function AreaEditor({ id, a, onChange, rows, code }: Props & { rows: number; code?: boolean }): React.JSX.Element {
  const [draft, setDraft, dirty] = useDraft(String(a.value ?? ''))
  return (
    <textarea
      id={id}
      className={code ? 'code' : undefined}
      rows={rows}
      value={draft}
      spellCheck={false}
      disabled={!a.enabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => dirty && onChange(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) dirty && onChange(draft)
        if (e.key === 'Tab' && code) {
          e.preventDefault()
          const el = e.currentTarget
          const s = el.selectionStart
          setDraft(draft.slice(0, s) + '\t' + draft.slice(el.selectionEnd))
          requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1))
        }
      }}
    />
  )
}

function DataEditor({ id, a, onChange }: Props): React.JSX.Element {
  const words = (a.value as string[]) ?? []
  const [draft, setDraft, dirty] = useDraft(words.join(' '))
  const [error, setError] = useState(false)
  const commit = (): void => {
    if (!dirty) return
    const parts = draft.split(/[\s,]+/).filter(Boolean)
    if (parts.some((p) => !/^[0-9a-fA-F]+$/.test(p))) {
      setError(true)
      return
    }
    setError(false)
    onChange(parts)
  }
  return (
    <textarea
      id={id}
      className="code"
      rows={6}
      value={draft}
      aria-invalid={error}
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
    />
  )
}

/**
 * Color picker. A part background that keeps Digital's default shows "Standard",
 * because the canvas draws it in the theme color, not in the stored yellow.
 */
function ColorEditor({ id, a, onChange }: Props): React.JSX.Element {
  const v = String(a.value ?? '#000000ff')
  const themed = a.key === 'backgroundColor' && a.isDefault
  return (
    <div className="color-editor">
      <input
        id={id}
        type="color"
        className={themed ? 'themed' : undefined}
        value={v.slice(0, 7)}
        disabled={!a.enabled}
        onChange={(e) => onChange(e.target.value + 'ff')}
      />
      {themed ? (
        <span className="muted small">{t('colorStandard')}</span>
      ) : (
        a.default && !a.isDefault && (
          <button type="button" className="link small" onClick={() => onChange(a.default)}>
            {t('colorReset')}
          </button>
        )
      )}
    </div>
  )
}

function FileEditor({ id, a, onChange }: Props): React.JSX.Element {
  const [draft, setDraft, dirty] = useDraft(String(a.value ?? ''))
  return (
    <div className="file-editor">
      <input id={id} value={draft} spellCheck={false} onChange={(e) => setDraft(e.target.value)} onBlur={() => dirty && onChange(draft)} />
      <button
        type="button"
        onClick={async () => {
          const r = (await dn.openDialog({ filters: [{ name: '*', extensions: ['*'] }] })) as string[]
          if (r[0]) onChange(r[0])
        }}
      >
        …
      </button>
    </div>
  )
}

function InverterEditor({ id, a, onChange }: Props): React.JSX.Element {
  const inverted = new Set((a.value as string[]) ?? [])
  const options = (a.options ?? []) as string[]
  return (
    <div className="checks" id={id}>
      {options.map((name) => (
        <label key={name}>
          <input
            type="checkbox"
            checked={inverted.has(name)}
            onChange={(e) => {
              const next = new Set(inverted)
              if (e.target.checked) next.add(name)
              else next.delete(name)
              onChange([...next])
            }}
          />
          {name}
        </label>
      ))}
    </div>
  )
}

/** All colors of a custom color scheme, one picker per color key. */
function SchemeEditor({ id, a, onChange }: Props): React.JSX.Element {
  const colors = (a.value as Record<string, string>) ?? {}
  return (
    <div className="scheme-editor" id={id}>
      {Object.entries(colors).map(([k, v]) => (
        <label key={k} className="scheme-row">
          <input
            type="color"
            value={v.slice(0, 7)}
            disabled={!a.enabled}
            onChange={(e) => onChange({ ...colors, [k]: e.target.value + v.slice(7, 9) })}
          />
          <span className="mono small">{k.toLowerCase().replace(/_/g, ' ')}</span>
        </label>
      ))}
    </div>
  )
}
