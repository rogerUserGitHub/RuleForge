import { POLICY_PRESETS, type PolicyOptions } from '../../engine/policy.ts'
import { Check, Explain, NumberField, Section, Select } from '../components.tsx'
import { StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'

type PresetKey = keyof typeof POLICY_PRESETS

function matchingPreset(p: PolicyOptions): PresetKey | 'custom' {
  for (const [k, v] of Object.entries(POLICY_PRESETS)) {
    if (JSON.stringify(v.policy) === JSON.stringify(p)) return k as PresetKey
  }
  return 'custom'
}

export function StepPolicy() {
  const { state, update } = useStore()
  const p = state.policy
  const set = (fn: (d: PolicyOptions) => void) => update((d) => fn(d.policy))
  const preset = matchingPreset(p)
  return (
    <>
      <Explain>
        <p>
          hashcat has no "policy" flag for wordlist attacks: generate every candidate with{' '}
          <code className="inline">--stdout</code>, then keep only the ones the password policy
          allows. A smaller list cracks faster and, online, costs fewer lockout attempts.
        </p>
        <p>
          Find the policy with{' '}
          <code className="inline">nxc smb TARGET -u USER -p PASS --pass-pol</code> or from the
          app's sign-up / change-password page.
        </p>
      </Explain>

      <Section title="Password policy">
        <Select
          label="Preset"
          value={preset}
          options={[
            ...Object.entries(POLICY_PRESETS).map(([k, v]) => ({
              value: k as PresetKey | 'custom',
              label: v.label,
            })),
            ...(preset === 'custom' ? [{ value: 'custom' as const, label: 'Custom' }] : []),
          ]}
          onChange={(v) =>
            v !== 'custom' && update((d) => void (d.policy = { ...POLICY_PRESETS[v].policy }))
          }
        />
        <div className="grid">
          <NumberField
            label="Min length"
            value={p.minLength}
            min={0}
            onChange={(v) => set((d) => void (d.minLength = Math.max(0, v)))}
            hint="0 = off · grep -E '^.{N,}$'"
          />
          <NumberField
            label="Max length"
            value={p.maxLength}
            min={0}
            onChange={(v) => set((d) => void (d.maxLength = Math.max(0, v)))}
            hint="0 = off · merged with min"
          />
          <Check
            label="Uppercase"
            code="[A-Z]"
            checked={p.upper}
            onChange={(v) => set((d) => void (d.upper = v))}
          />
          <Check
            label="Lowercase"
            code="[a-z]"
            checked={p.lower}
            onChange={(v) => set((d) => void (d.lower = v))}
          />
          <Check
            label="Digit"
            code="[0-9]"
            checked={p.digit}
            onChange={(v) => set((d) => void (d.digit = v))}
          />
          <Check
            label="Symbol"
            code="[^A-Za-z0-9]"
            checked={p.symbol}
            onChange={(v) => set((d) => void (d.symbol = v))}
          />
          <NumberField
            label="Min digits"
            value={p.minDigits}
            min={0}
            onChange={(v) => set((d) => void (d.minDigits = Math.max(0, v)))}
            hint="2 or more adds a filter"
          />
          <Check
            label="Any 3 of 4 classes"
            hint="Windows complexity: upper / lower / digit / symbol (awk)"
            checked={p.threeOfFour}
            onChange={(v) => set((d) => void (d.threeOfFour = v))}
          />
        </div>
      </Section>

      <StepCommands step="policy" />
    </>
  )
}
