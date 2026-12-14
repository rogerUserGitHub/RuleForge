import { stepCode } from '../../output/buildSteps.ts'
import { CodeBlock, Explain, Warnings } from '../components.tsx'
import { ScriptActions } from '../OutputPanel.tsx'
import { useStore } from '../store.tsx'

export function StepRun() {
  const { output } = useStore()
  return (
    <>
      <Explain>
        <p>
          Paste the steps one by one into your attacker machine, or use <strong>Copy all</strong> to
          paste everything at once. Pasting is safe in bash and zsh: files are written with quoted
          heredocs, so <code className="inline">$</code>, <code className="inline">!</code> and
          backslashes stay literal.
        </p>
        <p>
          <strong>Exam tip:</strong> exam hashes crack in minutes. Running for hours = wrong mode,
          wrong hash or wrong path. Every cracked password: spray it everywhere (SSH, su, SMB,
          WinRM, web logins).
        </p>
      </Explain>
      <ScriptActions />
      <Warnings items={output.warnings} />
      <ol className="run-list">
        {output.steps.map((s, i) => (
          <li key={s.id}>
            <CodeBlock title={`${i + 1}. ${s.title}`} code={stepCode(s)} note={s.note} />
          </li>
        ))}
      </ol>
    </>
  )
}
