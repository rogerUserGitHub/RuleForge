import { useMemo } from 'react'
import { previewWord } from '../engine/count.ts'
import {
  EXACT_COUNT_LIMIT,
  estimateOnline,
  estimateTime,
  formatExact,
  formatHuman,
  formatSpeed,
  hashSpeed,
  type TimeEstimate,
} from '../engine/estimate.ts'
import { policyFilters } from '../engine/policy.ts'
import { buildFileScript, buildPasteScript } from '../output/buildScript.ts'
import { downloadText } from './clipboard.ts'
import { CodeBlock, CopyButton } from './components.tsx'
import { useStore } from './store.tsx'
import { useCounts } from './useCounts.tsx'

const PREVIEW_LIMIT = 600

export function ScriptActions() {
  const { output } = useStore()
  const paste = useMemo(() => buildPasteScript(output.steps), [output.steps])
  return (
    <div className="actions">
      <CopyButton text={paste} label="Copy all" />
      <button
        type="button"
        className="btn btn-small"
        onClick={() =>
          downloadText(
            'ruleforge.sh',
            buildFileScript(output.steps, new Date().toISOString().slice(0, 10)),
          )
        }
      >
        Download ruleforge.sh
      </button>
      <span className="hint">
        <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> copies all
      </span>
    </div>
  )
}

function Preview() {
  const { state, update, output } = useStore()
  const words = output.rules.words.words
  const word = state.previewWord || words[0] || 'bella'
  const filtering = state.attack.ruleMode !== 'onTheFly' || state.attack.target === 'online'
  const policy = filtering && policyFilters(state.policy).length > 0 ? state.policy : null
  const all = useMemo(
    () => previewWord(word, output.rules.files, policy),
    [word, output.rules.files, policy],
  )
  const passing = all.filter((c) => c.passes).length
  // Passing candidates first (they are what gets cracked), then the filtered-out ones.
  const ordered = useMemo(
    () => [...all.filter((c) => c.passes), ...all.filter((c) => !c.passes)],
    [all],
  )
  const shown = (state.hideFailing ? ordered.filter((c) => c.passes) : ordered).slice(
    0,
    PREVIEW_LIMIT,
  )
  return (
    <section className="panel-section" aria-labelledby="preview-h">
      <header className="panel-head">
        <h2 id="preview-h">Preview</h2>
        <span className="hint">
          {policy ? `${passing} of ${all.length} pass the policy` : `${all.length} candidates`}
        </span>
      </header>
      <div className="preview-controls">
        <label className="sr-only" htmlFor="preview-word">
          Preview word
        </label>
        <input
          id="preview-word"
          list="preview-words"
          className="mono"
          value={state.previewWord}
          placeholder={words[0] || 'bella'}
          onChange={(e) => update((d) => void (d.previewWord = e.target.value))}
          spellCheck={false}
          autoComplete="off"
        />
        <datalist id="preview-words">
          {words.slice(0, 200).map((w) => (
            <option key={w} value={w} />
          ))}
        </datalist>
        {policy && (
          <label className="check compact">
            <input
              type="checkbox"
              checked={state.hideFailing}
              onChange={(e) => update((d) => void (d.hideFailing = e.target.checked))}
            />
            <span>Hide failing</span>
          </label>
        )}
      </div>
      <ul className="preview-list" aria-label={`Candidates for ${word}`}>
        {shown.map((c) => (
          <li key={c.text} className={c.passes ? 'pass' : 'fail'}>
            {c.text === '' ? '(empty)' : c.text}
          </li>
        ))}
      </ul>
      {all.length > shown.length && !state.hideFailing && (
        <p className="hint">+ {formatExact(all.length - shown.length)} more</p>
      )}
    </section>
  )
}

function TimeLine({ t, label }: { t: TimeEstimate; label: string }) {
  return (
    <p className={`time ${t.severity}`}>
      <span className="dot" aria-hidden="true" /> {label}: <strong>{t.text}</strong>
    </p>
  )
}

function Size() {
  const { state, output } = useStore()
  const counts = useCounts()
  const { exact, upperBound } = counts
  const offline = state.attack.target === 'offline'
  const speed = hashSpeed(output.hash.mode, state.attack.hardware, state.attack.speedOverride)
  const t = offline ? estimateTime(counts.candidates, speed) : estimateOnline(counts.candidates)
  const ruleLines = output.rules.files.map((f) => f.lines.length)
  return (
    <section className="panel-section" aria-labelledby="size-h">
      <header className="panel-head">
        <h2 id="size-h">Size</h2>
      </header>
      <div aria-live="polite">
        <p className="size-line">
          {formatExact(output.rules.words.words.length)} words ×{' '}
          {ruleLines.map(formatExact).join(' × ')} rules ={' '}
          <strong>{formatHuman(upperBound)}</strong> max
          {state.words.cewl.enabled && <span className="hint"> (excluding CeWL words)</span>}
        </p>
        {exact.status === 'counting' && <p className="hint">Counting…</p>}
        {exact.status === 'done' && (
          <p className="size-line">
            {formatExact(exact.result.unique)} unique
            {counts.filtered && (
              <>
                {' '}
                → <strong>{formatExact(exact.result.passing)}</strong> after policy
              </>
            )}
          </p>
        )}
        {exact.status === 'tooBig' && (
          <p className="hint">
            Over {formatHuman(EXACT_COUNT_LIMIT)}: showing the upper bound only.
          </p>
        )}
        {exact.status === 'error' && <p className="hint">Count failed: {exact.error}</p>}
        <TimeLine
          t={t}
          label={
            offline
              ? `≈ time at ${formatSpeed(speed)} (-m ${output.hash.mode})`
              : '≈ time online, per user'
          }
        />
      </div>
    </section>
  )
}

function FullScript() {
  const { state, update, output } = useStore()
  const paste = useMemo(() => buildPasteScript(output.steps), [output.steps])
  return (
    <section className="panel-section" aria-labelledby="script-h">
      <header className="panel-head">
        <h2 id="script-h">Commands</h2>
        <span className="segmented small" role="radiogroup" aria-label="Output mode">
          {(['steps', 'script'] as const).map((m) => (
            <label key={m} className={state.outputMode === m ? 'on' : ''}>
              <input
                type="radio"
                name="output-mode"
                checked={state.outputMode === m}
                onChange={() => update((d) => void (d.outputMode = m))}
              />
              {m === 'steps' ? 'Steps' : 'One script'}
            </label>
          ))}
        </span>
      </header>
      <ScriptActions />
      {state.outputMode === 'script' ? (
        <CodeBlock
          title="Paste into bash or zsh"
          code={paste.trimEnd()}
          note="Runs in a subshell with set -euo pipefail, so an error can't close your terminal."
        />
      ) : (
        <ol className="step-index">
          {output.steps.map((s, i) => (
            <li key={s.id}>
              <span className="step-num">{i + 1}</span> {s.title}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function OutputPanel() {
  const { state } = useStore()
  return (
    <aside className="output-panel" aria-label="Output">
      {state.mode === 'wordlist' && (
        <>
          <Preview />
          <Size />
        </>
      )}
      <FullScript />
    </aside>
  )
}
