import { useId, useState, type ReactNode } from 'react'
import type { Warning } from '../output/buildSteps.ts'
import { copyText } from './clipboard.ts'

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')
  return (
    <button
      type="button"
      className="btn btn-small"
      onClick={async () => {
        setState((await copyText(text)) ? 'ok' : 'fail')
        setTimeout(() => setState('idle'), 1500)
      }}
    >
      {state === 'ok' ? 'Copied ✓' : state === 'fail' ? 'Copy failed' : label}
    </button>
  )
}

// ─────────────────────────────── code ───────────────────────────────

export function CodeBlock({ code, title, note }: { code: string; title?: string; note?: string }) {
  return (
    <figure className="code-card">
      <figcaption className="code-head">
        <span className="code-title">{title}</span>
        <CopyButton text={code + '\n'} />
      </figcaption>
      <pre className="code" tabIndex={0}>
        <code>{code}</code>
      </pre>
      {note && <p className="code-note">{note}</p>}
    </figure>
  )
}

// ─────────────────────────────── form controls ───────────────────────────────

export function Hint({ children }: { children: ReactNode }) {
  return <span className="hint">{children}</span>
}

export function Check({
  label,
  hint,
  checked,
  onChange,
  code,
  disabled,
}: {
  label: ReactNode
  hint?: ReactNode
  checked: boolean
  onChange: (v: boolean) => void
  code?: string
  disabled?: boolean
}) {
  return (
    <label className={`check${disabled ? ' disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="check-text">
        <span className="check-label">
          {label}
          {code !== undefined && <code className="inline">{code}</code>}
        </span>
        {hint && <Hint>{hint}</Hint>}
      </span>
    </label>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  disabled,
  placeholder,
}: {
  label: ReactNode
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  hint?: ReactNode
  disabled?: boolean
  placeholder?: string
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value === '' ? 0 : Number(e.target.value)
          if (Number.isFinite(v)) onChange(v)
        }}
      />
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  placeholder,
  mono,
  maxLength,
}: {
  label: ReactNode
  value: string
  onChange: (v: string) => void
  hint?: ReactNode
  placeholder?: string
  mono?: boolean
  maxLength?: number
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        className={mono ? 'mono' : undefined}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  placeholder,
  rows = 6,
}: {
  label: ReactNode
  value: string
  onChange: (v: string) => void
  hint?: ReactNode
  placeholder?: string
  rows?: number
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="mono"
        rows={rows}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: ReactNode
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  hint?: ReactNode
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value)
          if (o) onChange(o.value)
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <Hint>{hint}</Hint>}
    </div>
  )
}

/** Radio group shown as a segmented control. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: ReactNode
  value: T
  options: readonly { value: T; label: string; title?: string }[]
  onChange: (v: T) => void
  hint?: ReactNode
}) {
  const name = useId()
  return (
    <fieldset className="field segmented-field">
      <legend>{label}</legend>
      <div className="segmented" role="radiogroup">
        {options.map((o) => (
          <label key={o.value} className={value === o.value ? 'on' : ''} title={o.title}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <Hint>{hint}</Hint>}
    </fieldset>
  )
}

export function Chip({
  on,
  onToggle,
  children,
  title,
}: {
  on: boolean
  onToggle: () => void
  children: ReactNode
  title?: string
}) {
  return (
    <button
      type="button"
      className={`chip${on ? ' on' : ''}`}
      aria-pressed={on}
      title={title}
      onClick={onToggle}
    >
      {children}
    </button>
  )
}

// ─────────────────────────────── layout / feedback ───────────────────────────────

export function Section({
  title,
  children,
  aside,
}: {
  title: ReactNode
  children: ReactNode
  aside?: ReactNode
}) {
  return (
    <section className="section">
      <header className="section-head">
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  )
}

export function Explain({ children }: { children: ReactNode }) {
  return <div className="explain">{children}</div>
}

export function Warnings({ items }: { items: readonly Warning[] }) {
  if (items.length === 0) return null
  return (
    <ul className="warnings">
      {items.map((w, i) => (
        <li key={i} className={`warning ${w.level}`}>
          <span className="warning-icon" aria-hidden="true">
            {w.level === 'info' ? 'i' : '!'}
          </span>
          {w.text}
        </li>
      ))}
    </ul>
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'bad'
}) {
  return <span className={`badge ${tone}`}>{children}</span>
}
