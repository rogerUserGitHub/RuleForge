import { useMemo, useState } from 'react'
import {
  estimateTime,
  formatExact,
  formatHuman,
  formatSpeed,
  hashSpeed,
} from '../../engine/estimate.ts'
import {
  BUILTIN_CLASSES,
  CLASS_LABEL,
  CUSTOM_CLASSES,
  charsetChars,
  keyspace,
  maskFromExample,
  parseMask,
  serializeCharset,
  serializeMask,
  type MaskClass,
  type Slot,
} from '../../engine/mask.ts'
import type { MaskOptions } from '../../state.ts'
import {
  Badge,
  Check,
  Explain,
  Hint,
  NumberField,
  Section,
  Segmented,
  TextArea,
  TextField,
} from '../components.tsx'
import { HashInput, StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'
import { HashcatOptions, SpeedOptions } from '../wizard/StepAttack.tsx'

const DAY = 24 * 3600

function useMaskSlots(): { slots: Slot[] | null; error: string | null } {
  const { state } = useStore()
  return useMemo(() => {
    try {
      return { slots: parseMask(state.mask.mask), error: null }
    } catch (e) {
      return { slots: null, error: (e as Error).message }
    }
  }, [state.mask.mask])
}

/** Total keyspace for what the crack step will run. */
function useMaskKeyspace(): { keyspace: bigint | null; detail: string } {
  const { state, output } = useStore()
  const m = state.mask
  const { slots } = useMaskSlots()
  return useMemo(() => {
    const words = BigInt(Math.max(output.rules.words.words.length, 1))
    const hybrid = m.attack !== 'a3'
    if (m.hcmaskEnabled) {
      let total = 0n
      let n = 0
      for (const line of m.hcmaskText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)) {
        try {
          total += keyspace(parseMask(line), m.charsets, m.increment)
          n++
        } catch {
          /* invalid lines are reported in the output warnings */
        }
      }
      return {
        keyspace: hybrid ? total * words : total,
        detail: `${n} mask${n === 1 ? '' : 's'}${hybrid ? ' × words' : ''}`,
      }
    }
    if (!slots) return { keyspace: null, detail: '' }
    const k = keyspace(slots, m.charsets, m.increment)
    return {
      keyspace: hybrid ? k * words : k,
      detail: hybrid ? `mask × ${words} words` : `${slots.length} positions`,
    }
  }, [m, slots, output.rules.words.words.length])
}

export function MaskEstimate() {
  const { state, output } = useStore()
  const { keyspace: k, detail } = useMaskKeyspace()
  const speed = hashSpeed(output.hash.mode, state.attack.hardware, state.attack.speedOverride)
  if (k === null) return null
  const t = estimateTime(k, speed)
  const tooBig = t.seconds >= DAY
  return (
    <section className="panel-section" aria-labelledby="keyspace-h">
      <header className="panel-head">
        <h2 id="keyspace-h">Keyspace</h2>
        <span className="hint">{detail}</span>
      </header>
      <div aria-live="polite">
        <p className="size-line">
          <strong>{formatHuman(k)}</strong> candidates
        </p>
        <p className="hint mono break">{formatExact(k)}</p>
        <p className={`time ${t.severity}`}>
          <span className="dot" aria-hidden="true" /> ≈ {t.text} at {formatSpeed(speed)} (-m{' '}
          {output.hash.mode})
        </p>
        {tooBig && <p className="time bad">Too big: tighten the mask.</p>}
      </div>
    </section>
  )
}

const CLASS_OPTIONS: MaskClass[] = [...BUILTIN_CLASSES, ...CUSTOM_CLASSES]

function SlotEditor() {
  const { state, update } = useStore()
  const { slots, error } = useMaskSlots()
  const [drag, setDrag] = useState<number | null>(null)
  const setSlots = (next: Slot[]) => update((d) => void (d.mask.mask = serializeMask(next)))

  if (!slots) {
    return (
      <p className="warning danger">
        <span className="warning-icon">!</span>Mask error: {error}. Fix it in the quick-type field
        below.
      </p>
    )
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= slots.length || from === to) return
    const next = [...slots]
    const [s] = next.splice(from, 1)
    next.splice(to, 0, s!)
    setSlots(next)
  }
  return (
    <>
      <ol className="slots" aria-label="Mask positions">
        {slots.map((s, i) => (
          <li
            key={i}
            className={`slot${drag === i ? ' dragging' : ''}`}
            draggable
            onDragStart={(e) => {
              setDrag(i)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              if (drag !== null) move(drag, i)
              setDrag(null)
            }}
            onDragEnd={() => setDrag(null)}
          >
            <span className="slot-num" aria-hidden="true" title="Drag to reorder">
              {i + 1}
            </span>
            <select
              aria-label={`Position ${i + 1}`}
              value={s.kind === 'class' ? s.cls : 'literal'}
              onChange={(e) => {
                const v = e.target.value
                const next = [...slots]
                next[i] =
                  v === 'literal'
                    ? { kind: 'literal', ch: s.kind === 'literal' ? s.ch : 'a' }
                    : { kind: 'class', cls: v as MaskClass }
                setSlots(next)
              }}
            >
              {CLASS_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  ?{c} {CLASS_LABEL[c]}
                </option>
              ))}
              <option value="literal">Literal</option>
            </select>
            {s.kind === 'literal' && (
              <input
                className="slot-literal mono"
                aria-label={`Literal character at position ${i + 1}`}
                maxLength={1}
                value={s.ch}
                onChange={(e) => {
                  const ch = [...e.target.value].slice(-1)[0]
                  if (!ch) return
                  const next = [...slots]
                  next[i] = { kind: 'literal', ch }
                  setSlots(next)
                }}
              />
            )}
            <span className="slot-buttons">
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                aria-label={`Move position ${i + 1} left`}
                onClick={() => move(i, i - 1)}
              >
                ←
              </button>
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                aria-label={`Move position ${i + 1} right`}
                onClick={() => move(i, i + 1)}
              >
                →
              </button>
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                aria-label={`Remove position ${i + 1}`}
                onClick={() => setSlots(slots.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button
          type="button"
          className="btn btn-small"
          onClick={() => setSlots([...slots, { kind: 'class', cls: 'l' }])}
        >
          + slot
        </button>
        <button
          type="button"
          className="btn btn-small"
          disabled={slots.length === 0}
          onClick={() => setSlots([...slots, slots[slots.length - 1]!])}
        >
          Duplicate last
        </button>
        <Hint>
          Literal <code className="inline">?</code> is written <code className="inline">??</code>.
          Mask: <code className="inline">{state.mask.mask || '(empty)'}</code>
        </Hint>
      </div>
    </>
  )
}

function Charsets() {
  const { state, update } = useStore()
  const set = (i: number, fn: (cs: MaskOptions['charsets'][number]) => void) =>
    update((d) => fn(d.mask.charsets[i]!))
  return (
    <div className="charsets">
      {state.mask.charsets.map((cs, i) => {
        const size = charsetChars(cs).size
        return (
          <div key={i} className="charset-row">
            <span className="charset-name">
              <code className="inline">-{i + 1}</code> → <code className="inline">?{i + 1}</code>
            </span>
            {(['l', 'u', 'd', 's'] as const).map((c) => (
              <label key={c} className="check compact">
                <input
                  type="checkbox"
                  checked={cs.classes.includes(c)}
                  onChange={(e) =>
                    set(
                      i,
                      (x) =>
                        void (x.classes = e.target.checked
                          ? [...x.classes, c]
                          : x.classes.filter((y) => y !== c)),
                    )
                  }
                />
                <span>?{c}</span>
              </label>
            ))}
            <input
              className="mono charset-extra"
              aria-label={`Extra characters for charset ${i + 1}`}
              placeholder="extra chars"
              value={cs.extra}
              onChange={(e) => set(i, (x) => void (x.extra = e.target.value))}
            />
            <Badge>{size ? `${size} chars · '${serializeCharset(cs)}'` : 'unused'}</Badge>
          </div>
        )
      })}
    </div>
  )
}

export function MaskBuilder() {
  const { state, update } = useStore()
  const m = state.mask
  const set = (fn: (d: MaskOptions) => void) => update((d) => fn(d.mask))
  const { slots, error } = useMaskSlots()
  return (
    <>
      <Explain>
        <p>
          <strong>Mask attack (-a 3)</strong>: use it when you know the password's shape (e.g. a
          capital, five letters, two digits and a symbol). The mask itself is the policy. Keep masks
          tight: <code className="inline">?a</code> × 8 is far too big for a VM.
        </p>
      </Explain>

      <Section title="Hash">
        <HashInput />
      </Section>

      <Section title="Mask" aside={slots && <Badge>{slots.length} positions</Badge>}>
        <SlotEditor />
        <TextField
          label="Quick type"
          value={m.mask}
          mono
          onChange={(v) => set((d) => void (d.mask = v))}
          hint={
            error
              ? `⚠ ${error}`
              : 'Type a mask directly, e.g. ?u?l?l?l?l?d?d?s. Synced with the slots above.'
          }
        />
        <div className="row from-example">
          <TextField
            label="From an example password"
            value={m.example}
            mono
            placeholder="Summer2024!"
            onChange={(v) => set((d) => void (d.example = v))}
          />
          <button
            type="button"
            className="btn btn-small"
            disabled={!m.example}
            onClick={() => set((d) => void (d.mask = maskFromExample(d.example)))}
          >
            Use {m.example ? maskFromExample(m.example) : 'shape'}
          </button>
          <button
            type="button"
            className="btn btn-small"
            disabled={!m.example}
            onClick={() => set((d) => void (d.mask = maskFromExample(d.example, true)))}
          >
            Keep letters: {m.example ? maskFromExample(m.example, true) : '…'}
          </button>
        </div>
      </Section>

      <Section title="Custom charsets">
        <Hint>Define ?1–?4, e.g. -1 ?l?d = lowercase + digits. Overlaps are counted once.</Hint>
        <Charsets />
      </Section>

      <Section title="Attack">
        <Segmented
          label="Mode"
          value={m.attack}
          options={[
            { value: 'a3', label: '-a 3 mask' },
            { value: 'a6', label: '-a 6 word + mask' },
            { value: 'a7', label: '-a 7 mask + word' },
          ]}
          onChange={(v) => set((d) => void (d.attack = v))}
          hint={
            m.attack === 'a3'
              ? 'Every combination the mask allows.'
              : 'Hybrid: reuses the base words from Wordlist + Rules (bella + ?d?d?d?d = bella2024).'
          }
        />
        <Check
          label="--increment"
          hint="Also try shorter lengths: 1 position, 2, 3 … up to the full mask."
          checked={m.increment.enabled}
          onChange={(v) => set((d) => void (d.increment.enabled = v))}
        />
        {m.increment.enabled && (
          <div className="grid">
            <NumberField
              label="--increment-min"
              value={m.increment.min}
              min={1}
              onChange={(v) => set((d) => void (d.increment.min = v))}
            />
            <NumberField
              label="--increment-max"
              value={m.increment.max}
              min={0}
              onChange={(v) => set((d) => void (d.increment.max = v))}
              hint="0 = mask length"
            />
          </div>
        )}
        <Check
          label="Several masks (masks.hcmask)"
          hint="Write a .hcmask file, e.g. policy-shaped masks of lengths 8–10."
          checked={m.hcmaskEnabled}
          onChange={(v) => set((d) => void (d.hcmaskEnabled = v))}
        />
        {m.hcmaskEnabled && (
          <>
            <TextArea
              label="Masks, one per line"
              rows={4}
              value={m.hcmaskText}
              placeholder={'?u?l?l?l?l?l?d?d\n?u?l?l?l?l?l?l?d?d\n?u?l?l?l?l?l?d?d?s'}
              onChange={(v) => set((d) => void (d.hcmaskText = v))}
              hint="Custom charsets used by a line are written in front of it automatically."
            />
            <button
              type="button"
              className="btn btn-small"
              onClick={() =>
                set(
                  (d) =>
                    void (d.hcmaskText =
                      (d.hcmaskText.trim() ? d.hcmaskText.trimEnd() + '\n' : '') + d.mask),
                )
              }
            >
              + Add current mask
            </button>
          </>
        )}
      </Section>

      <HashcatOptions />
      <SpeedOptions />

      <StepCommands step="mask" />
    </>
  )
}
