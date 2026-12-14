import { Explain, Section, Segmented, TextField } from '../components.tsx'
import { HashInput, StepCommands } from '../shared.tsx'
import { useStore } from '../store.tsx'

export function StepTarget() {
  const { state, update } = useStore()
  const offline = state.attack.target === 'offline'
  return (
    <>
      <Explain>
        <p>
          When rockyou fails, build a list around <strong>the target</strong>: company name, city,
          pets, kids, hobbies, the season and year, words from their website. Users meet a password
          policy in predictable ways: <code className="inline">Password</code> →{' '}
          <code className="inline">Password2024</code> →{' '}
          <code className="inline">P@ssw0rd2024!</code>.
        </p>
        <p>
          RuleForge walks you through it and gives you commands to paste into your attacker machine
          (bash or zsh).
        </p>
      </Explain>

      <Section title="What are you attacking?">
        <Segmented
          label="Target"
          value={state.attack.target}
          options={[
            { value: 'offline', label: 'A hash (offline, hashcat)' },
            { value: 'online', label: 'A login (online spray)' },
          ]}
          onChange={(v) => update((d) => void (d.attack.target = v))}
          hint={
            offline
              ? 'You found a hash (database dump, /etc/shadow, SAM, Responder…). Fast and safe: no lockouts.'
              : 'Guess against a live login with hydra / nxc. Slow, noisy, and accounts lock out: keep the list short.'
          }
        />
      </Section>

      {offline && (
        <Section title="Identify the hash">
          <HashInput />
        </Section>
      )}

      <Section title="Work folder">
        <TextField
          label="Folder name"
          value={state.workdir}
          onChange={(v) => update((d) => void (d.workdir = v))}
          hint="mkdir -p … && cd …: every file is created in here."
          mono
        />
      </Section>

      <StepCommands step="target" />
    </>
  )
}
