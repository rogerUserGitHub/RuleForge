import { HARDWARE_PROFILES } from '../../data/speeds.ts'
import { formatSpeed, hashSpeed } from '../../engine/estimate.ts'
import { sprayWarning } from '../../output/buildSteps.ts'
import { sprayTool, type AttackOptions, type OnlineOptions, type Protocol } from '../../state.ts'
import {
  Check,
  Explain,
  NumberField,
  Section,
  Segmented,
  Select,
  TextArea,
  TextField,
} from '../components.tsx'
import { StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'
import { useCounts } from '../useCounts.tsx'

const PROTOCOLS: { value: Protocol; label: string }[] = [
  { value: 'smb', label: 'SMB (nxc)' },
  { value: 'winrm', label: 'WinRM (nxc)' },
  { value: 'rdp', label: 'RDP (nxc)' },
  { value: 'mssql', label: 'MSSQL (nxc)' },
  { value: 'ssh', label: 'SSH' },
  { value: 'ftp', label: 'FTP' },
  { value: 'http-post-form', label: 'Web login form (hydra)' },
]

export function StepAttack() {
  const { state } = useStore()
  return state.attack.target === 'offline' ? <Offline /> : <Online />
}

function Offline() {
  const { state, update } = useStore()
  const a = state.attack
  const set = (fn: (d: AttackOptions) => void) => update((d) => fn(d.attack))
  return (
    <>
      <Explain>
        <p>
          <code className="inline">-a 0</code> = dictionary attack on the filtered list. Cracked
          passwords end up in the potfile; <code className="inline">--show</code> prints them later.
        </p>
      </Explain>

      <Section title="How to apply the rules">
        <Segmented
          label="Rule mode"
          value={a.ruleMode}
          options={[
            { value: 'pregenerate', label: 'Pre-generate list (recommended)' },
            { value: 'onTheFly', label: 'On the fly (-r)' },
          ]}
          onChange={(v) => set((d) => void (d.ruleMode = v))}
          hint={
            a.ruleMode === 'pregenerate'
              ? '--stdout → filter → crack. You can check the candidates and the policy filter applies.'
              : 'hashcat applies the rules itself: no file, but no policy filter either.'
          }
        />
      </Section>

      <HashcatOptions />
      <SpeedOptions />

      <StepCommands step="attack" />
    </>
  )
}

function Online() {
  const { state, update } = useStore()
  const o = state.attack.online
  const set = (fn: (d: OnlineOptions) => void) => update((d) => fn(d.attack.online))
  const tool = sprayTool(o)
  const counts = useCounts()
  return (
    <>
      <div className="banner danger" role="alert">
        <strong>Lockouts.</strong> {sprayWarning(counts.candidates, o.host.trim())}
      </div>
      <Explain>
        <p>
          Online guessing is slow (~10 tries/s or less) and noisy. Spray a few likely passwords
          across many users rather than many passwords at one user.
        </p>
      </Explain>

      <Section title="Target service">
        <div className="grid">
          <Select
            label="Protocol"
            value={o.protocol}
            options={PROTOCOLS}
            onChange={(v) => set((d) => void (d.protocol = v))}
          />
          {(o.protocol === 'ssh' || o.protocol === 'ftp') && (
            <Segmented
              label="Tool"
              value={o.tool}
              options={[
                { value: 'nxc', label: 'nxc' },
                { value: 'hydra', label: 'hydra' },
              ]}
              onChange={(v) => set((d) => void (d.tool = v))}
            />
          )}
          <TextField
            label="Host"
            value={o.host}
            placeholder="10.10.10.5"
            mono
            onChange={(v) => set((d) => void (d.host = v))}
          />
        </div>
        {o.protocol === 'http-post-form' && (
          <div className="grid">
            <TextField
              label="Path"
              value={o.formPath}
              mono
              onChange={(v) => set((d) => void (d.formPath = v))}
            />
            <TextField
              label="Parameters"
              value={o.formParams}
              mono
              onChange={(v) => set((d) => void (d.formParams = v))}
              hint="POST body with ^USER^ and ^PASS^ placeholders (copy it from Burp / devtools)."
            />
            <TextField
              label="Failure text"
              value={o.failString}
              onChange={(v) => set((d) => void (d.failString = v))}
              hint="Text that appears on a failed login (F=…)."
            />
          </div>
        )}
      </Section>

      <Section title="Users">
        <Segmented
          label="Users"
          value={o.userMode}
          options={[
            { value: 'file', label: 'List (users.txt)' },
            { value: 'single', label: 'Single user' },
          ]}
          onChange={(v) => set((d) => void (d.userMode = v))}
        />
        {o.userMode === 'single' ? (
          <TextField
            label="Username"
            value={o.user}
            mono
            onChange={(v) => set((d) => void (d.user = v))}
          />
        ) : (
          <TextArea
            label="Usernames (optional)"
            rows={4}
            value={o.usersText}
            placeholder={'administrator\njsmith'}
            onChange={(v) => set((d) => void (d.usersText = v))}
            hint="Written to users.txt. Leave empty to use an existing users.txt."
          />
        )}
        <p className="hint">
          {tool === 'nxc'
            ? 'nxc adds --continue-on-success so it keeps going after the first valid login.'
            : 'hydra runs with -t 4 (four parallel tasks).'}
        </p>
      </Section>

      <StepCommands step="attack" />
    </>
  )
}

export function HashcatOptions() {
  const { state, update } = useStore()
  const a = state.attack
  const set = (fn: (d: AttackOptions) => void) => update((d) => fn(d.attack))
  return (
    <Section title="hashcat options">
      <div className="grid">
        <Check
          label="Optimized kernels"
          code="-O"
          hint="Faster, but limits password length (~31)."
          checked={a.optimized}
          onChange={(v) => set((d) => void (d.optimized = v))}
        />
        <Select
          label="Workload -w"
          value={a.workload}
          options={[
            { value: 0, label: 'Default (2)' },
            { value: 1, label: '1 · low' },
            { value: 2, label: '2 · default' },
            { value: 3, label: '3 · high' },
            { value: 4, label: '4 · nightmare' },
          ]}
          onChange={(v) => set((d) => void (d.workload = v))}
          hint="Higher = faster, less responsive desktop."
        />
        <Check
          label="--force"
          hint="Only on VMs where hashcat refuses to start. Skips safety checks; can give wrong results."
          checked={a.force}
          onChange={(v) => set((d) => void (d.force = v))}
        />
        <Check
          label="Save results"
          code="-o cracked.txt"
          checked={a.outfile}
          onChange={(v) => set((d) => void (d.outfile = v))}
        />
        <Check
          label="Live status"
          code="--status"
          checked={a.status}
          onChange={(v) => set((d) => void (d.status = v))}
        />
        <Check
          label="--potfile-disable"
          hint="Don't use or save the potfile cache (re-cracks known hashes)."
          checked={a.potfileDisable}
          onChange={(v) => set((d) => void (d.potfileDisable = v))}
        />
      </div>
    </Section>
  )
}

export function SpeedOptions() {
  const { state, update, output } = useStore()
  const a = state.attack
  const set = (fn: (d: AttackOptions) => void) => update((d) => fn(d.attack))
  const speed = hashSpeed(output.hash.mode, a.hardware, a.speedOverride)
  return (
    <Section title="Speed for the time estimate">
      <div className="grid">
        <Select
          label="Hardware"
          value={a.hardware}
          options={HARDWARE_PROFILES.map((p) => ({ value: p.id, label: p.label }))}
          onChange={(v) => set((d) => void (d.hardware = v))}
        />
        <NumberField
          label="Your benchmark (H/s)"
          value={a.speedOverride ?? 0}
          min={0}
          placeholder="from hashcat -b"
          onChange={(v) => set((d) => void (d.speedOverride = v > 0 ? v : null))}
          hint={`Rough: ${formatSpeed(speed)} for -m ${output.hash.mode}. Measure: hashcat -b -m ${output.hash.mode}`}
        />
      </div>
    </Section>
  )
}
