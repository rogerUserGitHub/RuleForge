import {
  LEET_SUBS,
  LEET_WARN_LINES,
  everyCombinationCount,
  type CaseOptions,
} from '../../engine/generateRules.ts'
import { applyRule, validateRule } from '../../engine/rules.ts'
import { Badge, Check, Chip, Explain, Hint, Section, Segmented, TextArea } from '../components.tsx'
import { StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'

const CASE_OPTIONS: { key: keyof CaseOptions; rule: string; label: string; hint: string }[] = [
  { key: 'keep', rule: ':', label: 'Keep as is', hint: 'nothing: keep the original word' },
  { key: 'capitalize', rule: 'c', label: 'Capitalise', hint: 'first letter upper, rest lower' },
  { key: 'upper', rule: 'u', label: 'UPPER', hint: 'all upper case' },
  { key: 'lower', rule: 'l', label: 'lower', hint: 'all lower case' },
  { key: 'invert', rule: 'C', label: 'iNVERT capitalise', hint: 'first letter lower, rest upper' },
  { key: 'toggle', rule: 't', label: 'Toggle all', hint: 'swap the case of every letter' },
]

export function StepCase() {
  const { state, update, output } = useStore()
  const c = state.case
  const set = (fn: (d: CaseOptions) => void) => update((d) => fn(d.case))
  const file = output.rules.files.find((f) => f.name === 'case.rule')
  const sample = 'password'
  const customErrors = c.custom
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => [l, validateRule(l)] as const)
    .filter(([, e]) => e !== null)
  const every = everyCombinationCount(c.leet)

  return (
    <>
      <Explain>
        <p>
          <strong>case.rule</strong>: one rule per line; functions on a line run left to right.
          Every line is applied to every word, and later stacked with every suffix rule.
        </p>
      </Explain>

      <Section title="Case" aside={<Badge>{file?.lines.length ?? 0} rules</Badge>}>
        <div className="grid">
          {CASE_OPTIONS.map((o) => (
            <Check
              key={o.key}
              label={o.label}
              code={o.rule}
              hint={`${o.hint} · ${sample} → ${applyRule(sample, o.rule)}`}
              checked={c[o.key] as boolean}
              onChange={(v) => set((d) => void ((d[o.key] as boolean) = v))}
            />
          ))}
        </div>
      </Section>

      <Section title="Leetspeak" aside={c.leet.length > 0 && <Badge>{c.leet.length} picked</Badge>}>
        <div className="chips" role="group" aria-label="Leet substitutions">
          {LEET_SUBS.map((s) => (
            <Chip
              key={s.id}
              on={c.leet.includes(s.id)}
              title={`s${s.from}${s.to}: replace every ${s.from} with ${s.to}`}
              onToggle={() =>
                set((d) => {
                  d.leet = d.leet.includes(s.id)
                    ? d.leet.filter((x) => x !== s.id)
                    : [...d.leet, s.id]
                })
              }
            >
              {s.from}→{s.to}
            </Chip>
          ))}
        </div>
        <Hint>
          <code className="inline">sXY</code> replaces every X with Y:{' '}
          <code className="inline">so0</code> → {applyRule(sample, 'so0')}. Two picks for the same
          letter (a→@ and a→4) never go on the same line.
        </Hint>
        {c.leet.length > 0 && (
          <>
            <Segmented
              label="Combine"
              value={c.leetMode}
              options={[
                { value: 'each', label: 'Each alone' },
                { value: 'eachPlusAll', label: 'Each + all combined' },
                { value: 'every', label: `Every combination (${every})` },
              ]}
              onChange={(v) => set((d) => void (d.leetMode = v))}
              hint={
                c.leetMode === 'every' && every > LEET_WARN_LINES
                  ? `${every} leet lines: the list multiplies by that.`
                  : 'Each + all: one line per substitution, plus one with all of them (P@ssw0rd).'
              }
            />
            <Segmented
              label="Apply leet on top of"
              value={c.leetBase}
              options={[
                { value: 'capitalized', label: 'Capitalised (c …)' },
                { value: 'asIs', label: 'As is' },
                { value: 'both', label: 'Both' },
              ]}
              onChange={(v) => set((d) => void (d.leetBase = v))}
            />
          </>
        )}
      </Section>

      <Section title="Custom rule lines (advanced)">
        <TextArea
          label="Extra rules, one per line"
          rows={3}
          value={c.custom.join('\n')}
          placeholder={'c sa@ so0 se3 si1\nc $!'}
          onChange={(v) => set((d) => void (d.custom = v.split('\n')))}
          hint="Hashcat rule syntax. Supported: : l u c C t TN r d $X ^X sXY @X [ ]"
        />
        {customErrors.length > 0 && (
          <ul className="warnings">
            {customErrors.map(([l, e]) => (
              <li key={l} className="warning danger">
                <span className="warning-icon">!</span>
                <code className="inline">{l}</code>: {e}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <StepCommands step="case" />
    </>
  )
}
