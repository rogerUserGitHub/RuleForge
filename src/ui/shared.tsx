import { useMemo, useState } from 'react'
import { HASH_MODES, findMode } from '../data/hashModes.ts'
import { stepCode, type Step } from '../output/buildSteps.ts'
import type { WizardStep } from '../state.ts'
import { Badge, CodeBlock, Hint, Segmented, TextArea, Warnings } from './components.tsx'
import { useStore } from './store.tsx'

/** The output cards and warnings that belong to one wizard step. */
export function StepCommands({
  step,
  ids,
}: {
  step: WizardStep | 'mask'
  ids?: readonly Step['id'][]
}) {
  const { output } = useStore()
  const steps = output.steps.filter((s) => (ids ? ids.includes(s.id) : s.wizard === step))
  const warnings = output.warnings.filter((w) => w.step === step)
  return (
    <div className="step-commands">
      <Warnings items={warnings} />
      {steps.length > 0 && (
        <>
          <h4 className="commands-title">
            {steps.length === 1 ? "This step's command" : "This step's commands"}
          </h4>
          {steps.map((s) => (
            <CodeBlock
              key={s.id}
              title={`${output.steps.indexOf(s) + 1}. ${s.title}`}
              code={stepCode(s)}
              note={s.note}
            />
          ))}
        </>
      )}
    </div>
  )
}

const FORMAT_LABEL = {
  plain: 'one hash per line',
  username: 'user:hash (→ --username)',
  shadow: '/etc/shadow lines (→ cut to user:hash, --username)',
  secretsdump: 'secretsdump / hashdump (→ NTLM, user:nt, --username)',
} as const

export function HashInput() {
  const { state, update, output } = useStore()
  const a = output.hash.analysis
  return (
    <>
      <TextArea
        label="Hashes (optional)"
        rows={4}
        value={state.attack.hashes}
        placeholder={'5f4dcc3b5aa765d61d8327deb882cf99\nmark:$6$salt$hash...:18000:0:99999:7:::'}
        onChange={(v) => update((d) => void (d.attack.hashes = v))}
        hint="Paste hashes, user:hash, /etc/shadow or secretsdump lines. They are written to hash.txt with a heredoc. Leave empty if hash.txt already exists."
      />
      {a.lines.length > 0 && (
        <p className="detect" aria-live="polite">
          <Badge tone="ok">{a.lines.length} recognised</Badge>{' '}
          <span>{a.format && FORMAT_LABEL[a.format]}</span>
          {a.modes.map((m) => (
            <Badge key={m}>
              {m} · {findMode(m)?.name ?? '?'}
            </Badge>
          ))}
          {a.ambiguous && <Badge tone="warn">32 hex: MD5 or NTLM</Badge>}
        </p>
      )}
      {a.ambiguous && state.attack.modeOverride === null && (
        <Segmented
          label="Where did the 32-hex hash come from?"
          value={String(state.attack.ambiguousMode) as '0' | '1000'}
          options={[
            { value: '0', label: 'Web app database → MD5 (0)' },
            { value: '1000', label: 'SAM / secretsdump → NTLM (1000)' },
          ]}
          onChange={(v) => update((d) => void (d.attack.ambiguousMode = v === '0' ? 0 : 1000))}
          hint="Same length, different algorithm. Decide by where the hash came from."
        />
      )}
      <ModePicker />
    </>
  )
}

export function ModePicker() {
  const { state, update, output } = useStore()
  const [filter, setFilter] = useState('')
  const override = state.attack.modeOverride
  const [open, setOpen] = useState(override !== null)
  const h = output.hash
  const options = useMemo(() => {
    const f = filter.trim().toLowerCase()
    return HASH_MODES.filter(
      (m) =>
        !f ||
        String(m.mode).includes(f) ||
        m.name.toLowerCase().includes(f) ||
        m.source?.toLowerCase().includes(f),
    )
  }, [filter])
  const current = findMode(h.mode)
  const name = current?.name ?? `mode ${h.mode}`
  const setOverride = (v: number | null) => update((d) => void (d.attack.modeOverride = v))

  const verdict =
    h.source === 'manual' ? (
      <>
        You chose <strong>{name}</strong>
      </>
    ) : h.source === 'default' ? (
      <>
        No hash pasted yet, so RuleForge assumes <strong>MD5</strong>. Paste a hash above, or choose
        the type below.
      </>
    ) : (
      <>
        Detected <strong>{name}</strong>
      </>
    )

  return (
    <div className="mode-picker">
      <h4 className="mode-title">Hash type</h4>
      <p className="hint mode-why">
        hashcat has to be told what kind of hash it is cracking, as a number after{' '}
        <code className="inline">-m</code>. RuleForge works it out from the hash you paste. A wrong
        number gives no results and no error, so it matters.
      </p>
      <div className={`mode-result${h.source === 'default' ? ' warn' : ''}`} aria-live="polite">
        <span>{verdict}</span>
        <span className="mode-arrow">→</span>
        <code className="mode-flag">-m {h.mode}</code>
        {current?.slow && <span className="badge warn">slow hash: keep the list small</span>}
        {h.source === 'manual' && (
          <button type="button" className="btn btn-small" onClick={() => setOverride(null)}>
            Back to auto-detect
          </button>
        )}
      </div>

      <details
        className="mode-manual"
        open={open}
        onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary>Wrong type? Choose it yourself</summary>
        <div className="mode-row">
          <div className="field">
            <label htmlFor="mode-filter">Search</label>
            <input
              id="mode-filter"
              type="search"
              placeholder="ntlm, shadow, 1800…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="mode-select">Hash type</label>
            <select
              id="mode-select"
              value={override === null ? 'auto' : String(override)}
              onChange={(e) =>
                setOverride(e.target.value === 'auto' ? null : Number(e.target.value))
              }
            >
              <option value="auto">Auto-detect</option>
              {override !== null && !options.some((m) => m.mode === override) && (
                <option value={String(override)}>
                  {override} · {findMode(override)?.name ?? 'custom'}
                </option>
              )}
              {options.map((m) => (
                <option key={m.mode} value={String(m.mode)}>
                  {m.mode} · {m.name}
                  {m.source ? ` (${m.source})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mode-number">Not listed? -m number</label>
            <input
              id="mode-number"
              type="number"
              min={0}
              placeholder="e.g. 13400"
              value={override !== null && !findMode(override) ? override : ''}
              onChange={(e) =>
                setOverride(
                  e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))),
                )
              }
            />
          </div>
        </div>
        <Hint>
          Not sure? On your attacker machine run{' '}
          <code className="inline">hashcat --identify hash.txt</code>, or look the hash up in{' '}
          <code className="inline">hashcat --example-hashes</code>.
        </Hint>
      </details>
    </div>
  )
}
