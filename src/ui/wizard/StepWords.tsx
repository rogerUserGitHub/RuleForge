import { useState } from 'react'
import {
  COMMON_GROUPS,
  MONTHS_SHORT,
  SEASONS,
  groupCoverage,
  parseWordText,
  toggleGroup,
} from '../../engine/wordlist.ts'
import {
  Badge,
  Check,
  Chip,
  Explain,
  NumberField,
  Section,
  Segmented,
  TextArea,
  TextField,
} from '../components.tsx'
import { StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'

export function StepWords() {
  const { state, update, output } = useStore()
  const w = state.words
  const count = output.rules.words.words.length
  const perBase = output.rules.files.reduce((n, f) => n * f.lines.length, 1)
  const [cewlOpen, setCewlOpen] = useState(w.cewl.enabled)
  const set = (fn: (d: typeof w) => void) => update((d) => fn(d.words))
  return (
    <>
      <Explain>
        <p>
          Base words are what the rules mutate. Use what you found during enumeration: names, pets,
          city, company, products, hobbies, sports teams. One per line (commas work too).
        </p>
      </Explain>

      <Section
        title="Your words"
        aside={
          <Badge tone={count ? 'ok' : 'warn'}>
            {count} word{count === 1 ? '' : 's'}
          </Badge>
        }
      >
        <TextArea
          label="OSINT words"
          rows={8}
          value={w.text}
          placeholder={'bella\nlondon\nacme\nchelsea'}
          onChange={(v) => set((d) => void (d.text = v))}
          hint="Trimmed, empty lines dropped, duplicates removed."
        />
        <Check
          label="Lowercase all"
          code="tr 'A-Z' 'a-z'"
          hint="Recommended: the case rules (c, u …) create the capitalised versions."
          checked={w.lowercase}
          onChange={(v) => set((d) => void (d.lowercase = v))}
        />
      </Section>

      <Section title="Add common bases">
        <Check
          label="Seasons"
          hint={SEASONS.join(' ')}
          checked={w.seasons}
          onChange={(v) => set((d) => void (d.seasons = v))}
        />
        <div className="row">
          <Check
            label="Months"
            hint={w.monthFormat === 'full' ? 'january … december' : MONTHS_SHORT.join(' ')}
            checked={w.months}
            onChange={(v) => set((d) => void (d.months = v))}
          />
          {w.months && (
            <Segmented
              label="Format"
              value={w.monthFormat}
              options={[
                { value: 'full', label: 'january' },
                { value: 'short', label: 'jan' },
              ]}
              onChange={(v) => set((d) => void (d.monthFormat = v))}
            />
          )}
        </div>
        <Check
          label="Common passwords"
          hint="Generic bases people build passwords from. Pick groups below, then edit the list freely."
          checked={w.common}
          onChange={(v) => set((d) => void (d.common = v))}
        />
        {w.common && (
          <>
            <ul className="group-list">
              {COMMON_GROUPS.map((g) => {
                const cov = groupCoverage(w.commonText, g)
                return (
                  <li key={g.id} className="group-item">
                    <Chip
                      on={cov === 'all'}
                      onToggle={() =>
                        set((d) => void (d.commonText = toggleGroup(d.commonText, g)))
                      }
                    >
                      {cov === 'all' ? '✓ ' : cov === 'some' ? '◐ ' : '+ '}
                      {g.label} ({g.words.length})
                    </Chip>
                    <span className="hint">
                      {g.hint} <span className="mono">{g.words.join(' ')}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
            <TextArea
              label={`Common bases (${parseWordText(w.commonText).length})`}
              rows={6}
              value={w.commonText}
              onChange={(v) => set((d) => void (d.commonText = v))}
              hint={`Each base goes through every rule: with your current rules that is up to ${perBase.toLocaleString('en-US')} candidates per base. Fine offline; keep it short for an online spray.`}
            />
          </>
        )}
      </Section>

      <details
        className="section collapsible"
        open={cewlOpen}
        onToggle={(e) => setCewlOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary>
          <h3>Spider a website (CeWL)</h3>
        </summary>
        <Check
          label="Use CeWL"
          hint="Adds the cewl command and merges cewl.list + your words into words.list. Needs network access to the target from your machine."
          checked={w.cewl.enabled}
          onChange={(v) => set((d) => void (d.cewl.enabled = v))}
        />
        {w.cewl.enabled && (
          <div className="grid">
            <TextField
              label="URL"
              value={w.cewl.url}
              placeholder="http://target.htb"
              mono
              onChange={(v) => set((d) => void (d.cewl.url = v))}
            />
            <NumberField
              label="Depth -d"
              value={w.cewl.depth}
              min={0}
              max={10}
              onChange={(v) => set((d) => void (d.cewl.depth = v))}
              hint="How many links deep to follow."
            />
            <NumberField
              label="Min length -m"
              value={w.cewl.minLength}
              min={1}
              max={20}
              onChange={(v) => set((d) => void (d.cewl.minLength = v))}
              hint="Shortest word to keep."
            />
            <Check
              label="--lowercase"
              checked={w.cewl.lowercase}
              onChange={(v) => set((d) => void (d.cewl.lowercase = v))}
            />
            <Check
              label="--with-numbers"
              hint="Keep words that contain digits."
              checked={w.cewl.withNumbers}
              onChange={(v) => set((d) => void (d.cewl.withNumbers = v))}
            />
            <Check
              label="Collect emails (-e)"
              hint="Writes emails.list: handy for building a users list."
              checked={w.cewl.emails}
              onChange={(v) => set((d) => void (d.cewl.emails = v))}
            />
          </div>
        )}
      </details>

      <StepCommands step="words" />
    </>
  )
}
