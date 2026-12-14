import { useState } from 'react'
import {
  ALL_SYMBOLS,
  DATE_FORMATS,
  formatDate,
  type SuffixOptions,
} from '../../engine/generateRules.ts'
import {
  Badge,
  Check,
  Chip,
  Explain,
  Hint,
  NumberField,
  Section,
  Segmented,
  TextArea,
} from '../components.tsx'
import { StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'

export function StepSuffix() {
  const { state, update, output } = useStore()
  const o = state.suffix
  const set = (fn: (d: SuffixOptions) => void) => update((d) => fn(d.suffix))
  const [customSymbol, setCustomSymbol] = useState('')
  const lines = output.rules.files.filter((f) => f.name !== 'case.rule')
  const symbols = [
    ...ALL_SYMBOLS,
    ...o.symbols.filter((s) => !(ALL_SYMBOLS as readonly string[]).includes(s)),
  ]

  const addSymbol = () => {
    const ch = customSymbol.trim()
    if (ch.length === 1 && /[\x21-\x7e]/.test(ch)) {
      set((d) => void (d.symbols = d.symbols.includes(ch) ? d.symbols : [...d.symbols, ch]))
      setCustomSymbol('')
    }
  }

  return (
    <>
      <Explain>
        <p>
          <strong>suffix.rule</strong>: what users tack on to meet the policy:{' '}
          <code className="inline">$X</code> appends X, so a year is{' '}
          <code className="inline">$1 $9 $9 $8</code>. Stacked after case.rule: every case rule ×
          every suffix rule.
        </p>
      </Explain>

      <Section
        title="Position"
        aside={lines.map((f) => (
          <Badge key={f.name}>
            {f.name}: {f.lines.length}
          </Badge>
        ))}
      >
        <Segmented
          label="Add at"
          value={o.position}
          options={[
            { value: 'append', label: 'End (append $)' },
            { value: 'prepend', label: 'Start (prepend ^)' },
            { value: 'both', label: 'Both' },
          ]}
          onChange={(v) => set((d) => void (d.position = v))}
          hint={
            o.position === 'append'
              ? 'Most users add things at the end.'
              : '^ inserts at the front, so characters are emitted in reverse: prepend 2024 = ^4 ^2 ^0 ^2.'
          }
        />
        <Check
          label="Also keep the word with nothing added"
          code=":"
          checked={o.includeNothing}
          onChange={(v) => set((d) => void (d.includeNothing = v))}
        />
      </Section>

      <Section title="Symbols">
        <div className="chips" role="group" aria-label="Symbols">
          {symbols.map((s) => (
            <Chip
              key={s}
              on={o.symbols.includes(s)}
              title={`$${s}`}
              onToggle={() =>
                set(
                  (d) =>
                    void (d.symbols = d.symbols.includes(s)
                      ? d.symbols.filter((x) => x !== s)
                      : [...d.symbols, s]),
                )
              }
            >
              {s}
            </Chip>
          ))}
          <span className="chip-add">
            <input
              aria-label="Custom symbol"
              maxLength={1}
              value={customSymbol}
              placeholder="+"
              onChange={(e) => setCustomSymbol(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addSymbol()}
            />
            <button type="button" className="btn btn-small" onClick={addSymbol}>
              Add
            </button>
          </span>
        </div>
      </Section>

      <Section title="Numbers">
        <Check
          label="Numbers"
          hint="1, 12, 123 …"
          checked={o.numbers.enabled}
          onChange={(v) => set((d) => void (d.numbers.enabled = v))}
        />
        {o.numbers.enabled && (
          <div className="grid">
            <NumberField
              label="From"
              value={o.numbers.from}
              min={0}
              onChange={(v) => set((d) => void (d.numbers.from = Math.max(0, v)))}
            />
            <NumberField
              label="To"
              value={o.numbers.to}
              min={0}
              onChange={(v) => set((d) => void (d.numbers.to = Math.max(0, v)))}
            />
            <Segmented
              label="Zero-pad"
              value={o.numbers.pad}
              options={[
                { value: 'none', label: '1' },
                { value: 'padded', label: '01' },
                { value: 'both', label: '1 + 01' },
              ]}
              onChange={(v) => set((d) => void (d.numbers.pad = v))}
            />
            <Check
              label="Number + symbol"
              hint="123! (uses the symbols above)"
              checked={o.numberSymbol}
              onChange={(v) => set((d) => void (d.numberSymbol = v))}
            />
          </div>
        )}
      </Section>

      <Section title="Years">
        <Check
          label="Years"
          hint="1998, 2024 …"
          checked={o.years.enabled}
          onChange={(v) => set((d) => void (d.years.enabled = v))}
        />
        {o.years.enabled && (
          <div className="grid">
            <NumberField
              label="From"
              value={o.years.from}
              min={1900}
              max={2100}
              onChange={(v) => set((d) => void (d.years.from = v))}
            />
            <NumberField
              label="To"
              value={o.years.to}
              min={1900}
              max={2100}
              onChange={(v) => set((d) => void (d.years.to = v))}
            />
            <Segmented
              label="Digits"
              value={o.years.digits}
              options={[
                { value: 'four', label: '1998' },
                { value: 'two', label: '98' },
                { value: 'both', label: '1998 + 98' },
              ]}
              onChange={(v) => set((d) => void (d.years.digits = v))}
            />
            <Check
              label="Year + symbol"
              hint="2024! (uses the symbols above)"
              checked={o.yearSymbol}
              onChange={(v) => set((d) => void (d.yearSymbol = v))}
            />
          </div>
        )}
      </Section>

      <Section title="Dates & birthdays">
        <Hint>
          Birthdays, anniversaries, founding dates you found: one line per format, e.g. 0805 → $0 $8
          $0 $5.
        </Hint>
        {o.dates.map((d, i) => (
          <div key={i} className="date-row">
            <input
              type="date"
              aria-label={`Date ${i + 1}`}
              value={d.date}
              onChange={(e) => set((s) => void (s.dates[i]!.date = e.target.value))}
            />
            <div className="chips" role="group" aria-label={`Formats for date ${i + 1}`}>
              {DATE_FORMATS.map((f) => (
                <Chip
                  key={f}
                  on={d.formats.includes(f)}
                  title={formatDate(d.date, f) ?? f}
                  onToggle={() =>
                    set((s) => {
                      const row = s.dates[i]!
                      row.formats = row.formats.includes(f)
                        ? row.formats.filter((x) => x !== f)
                        : [...row.formats, f]
                    })
                  }
                >
                  {f}
                  {d.formats.includes(f) && formatDate(d.date, f)
                    ? ` ${formatDate(d.date, f)}`
                    : ''}
                </Chip>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              aria-label={`Remove date ${i + 1}`}
              onClick={() => set((s) => void s.dates.splice(i, 1))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-small"
          onClick={() => set((s) => void s.dates.push({ date: '', formats: ['DDMM', 'DDMMYYYY'] }))}
        >
          + Add date
        </button>
      </Section>

      <Section title="Custom strings">
        <TextArea
          label="One per line"
          rows={3}
          value={o.custom.join('\n')}
          placeholder={'123\n007\n!!'}
          onChange={(v) => set((d) => void (d.custom = v.split('\n')))}
          hint="Each becomes one line: every character → $X. Printable ASCII only."
        />
      </Section>

      <StepCommands step="suffix" />
    </>
  )
}
